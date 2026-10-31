import { describe, it, expect, beforeAll, afterAll } from '@jest/globals';
import { randomUUID } from 'crypto';
import { prisma } from '../../src/prismaClient';
import { GrupoService } from '../../src/services/grupo/grupoService';
import { GrupoMemberService } from '../../src/services/grupo/grupoMemberService';
import { PlantaService } from '../../src/services/planta/plantaService';
import { ProdutoArtesanalService } from '../../src/services/produtoArtesanal/produtoArtesanalService';
import { AtividadeService } from '../../src/services/atividade/atividadeService';
import { ProdutoVendaService } from '../../src/services/marketplace/produtoVendaService';
import { ProducaoDoAnuncioService } from '../../src/services/atividade/producaoDoAnuncioService';
import { GrupoPessoaService } from '../../src/services/grupo/grupoPessoaService';
import { MigracaoGrupoService } from '../../src/services/producao/migracaoGrupoService';

// ── Sobre esta suíte ─────────────────────────────────────────────────────────
// Migrar produção e anúncios PESSOAIS para o grupo (2026-10-23): o conjunto
// ligado vai junto (anúncio ↔ proveniência), tudo vira "do grupo" (produção
// com responsável NULL, anúncio com do_grupo e de volta à fila), as permissões
// dependem do que vai, e o "De quem é" do anúncio pelo card não volta à fila.

const TEST_EMAIL = (label: string) =>
    `test-migra-${label}-${Date.now()}-${Math.random().toString(36).slice(2)}@example.com`;

let criadorId: string;      // cria o grupo; gere tudo
let membroId: string;       // membro com producao/gerenciar + produtos/gerenciar — quem migra
let soProducaoId: string;   // membro só com producao/gerenciar
let grupoId: string;
let especieId: string;

async function makeUser(label: string): Promise<string> {
    const u = await prisma.usuario.create({ data: { email: TEST_EMAIL(label), email_validado: true } });
    return u.id;
}
async function grant(targetUserId: string, funcionalidade: string, acesso: string) {
    const [f, a] = await Promise.all([
        prisma.funcionalidade.findFirst({ where: { funcionalidade }, select: { id: true } }),
        prisma.acesso.findFirst({ where: { acesso }, select: { id: true } }),
    ]);
    const created = await GrupoMemberService.grantAccess({ granterId: criadorId, grupoId, targetUserId, funcionalidadeId: f!.id, acessoId: a!.id }) as any;
    if (created.pending) await GrupoMemberService.acceptInvite(targetUserId, grupoId);
}
async function aprovarIdentidade(uid: string) {
    const img = await prisma.imagem.create({ data: { imagem_url: `doc-${uid}`, uploaded_by: uid }, select: { id: true } });
    await prisma.usuarioIdentidade.create({ data: { usuario_id: uid, imagem_id: img.id, status: 'aprovada' } });
}
async function enderecoPessoal(uid: string) {
    const end = await prisma.endereco.create({ data: { cep: '01310-200', localidade: 'São Paulo', uf: 'SP', ibge_code: '3550308', created_by: uid }, select: { id: true } });
    await prisma.usuarioEndereco.create({ data: { usuario_id: uid, endereco_id: end.id, modified_by: uid, modification_type: 'CREATE' } });
}
const anuncioPessoal = (uid: string, titulo: string, atividadeId?: string) =>
    ProdutoVendaService.create(uid, {
        titulo,
        unidades_tipo: [{ unidade: 'un', quantidade_por_unidade: 1, preco: 5, quantidade_inicial: 1 }],
        ...(atividadeId ? { atividade_id: atividadeId } : {}),
    } as any) as Promise<any>;

beforeAll(async () => {
    criadorId = await makeUser('criador');
    membroId = await makeUser('membro');
    soProducaoId = await makeUser('so-producao');
    for (const uid of [criadorId, membroId, soProducaoId]) { await aprovarIdentidade(uid); await enderecoPessoal(uid); }
    const g = await GrupoService.create(criadorId, { nome: 'Associação Migração', repasse_ciclo: 'semanal', repasse_dia: 5 });
    grupoId = g.id;
    const endGrupo = await prisma.endereco.create({ data: { cep: '01310-100', localidade: 'São Paulo', uf: 'SP', ibge_code: '3550308', created_by: criadorId }, select: { id: true } });
    await prisma.grupoEndereco.create({ data: { grupo_id: grupoId, endereco_id: endGrupo.id, principal: true, created_by: criadorId } });
    await grant(membroId, 'producao', 'gerenciar');
    await grant(membroId, 'produtos', 'gerenciar');
    await grant(soProducaoId, 'producao', 'gerenciar');
    const e = await prisma.especie.create({ data: { nome_cientifico: `Migra Especie ${randomUUID().slice(0, 8)}`, created_by: criadorId } });
    especieId = e.id;
});

afterAll(async () => {
    const ids = [criadorId, membroId, soProducaoId];
    await prisma.produtoVendaResponsavelHistorico.deleteMany({ where: { registrado_por: { in: ids } } }).catch(() => {});
    await prisma.atividadeFinanceira.deleteMany({ where: { created_by: { in: ids } } }).catch(() => {});
    await prisma.trabalhoRegistro.deleteMany({ where: { created_by: { in: ids } } }).catch(() => {});
    await prisma.atividade.deleteMany({ where: { created_by: { in: ids } } }).catch(() => {});
    await prisma.produtoVenda.deleteMany({ where: { usuario_vendedor_id: { in: ids } } }).catch(() => {});
    await prisma.produtoUnidade.deleteMany({ where: { created_by: { in: ids } } }).catch(() => {});
    await prisma.plantaOuSemente.deleteMany({ where: { created_by: { in: ids } } }).catch(() => {});
    await prisma.produtoArtesanal.deleteMany({ where: { created_by: { in: ids } } }).catch(() => {});
    await prisma.especie.deleteMany({ where: { id: especieId } }).catch(() => {});
    await prisma.grupoPessoa.deleteMany({ where: { grupo_id: grupoId } }).catch(() => {});
    await prisma.grupoUsuarioFuncionalidadeAcesso.deleteMany({ where: { grupo_id: grupoId } }).catch(() => {});
    await prisma.grupo.deleteMany({ where: { id: grupoId } }).catch(() => {});
    await prisma.usuario.deleteMany({ where: { id: { in: ids } } }).catch(() => {});
});

describe('MigracaoGrupoService — planejar e migrar', () => {
    it('um anúncio leva junto a planta que é a proveniência dele; tudo vira do grupo e o anúncio volta à fila', async () => {
        const planta = await PlantaService.create(membroId, { especie_id: especieId, nome: 'Pé de limão pessoal', descricao: null } as any);
        const colheita: any = await AtividadeService.create(membroId, { tipo: 'producao', planta_ou_semente_id: planta.id, horas: 2 });
        const gasto = await prisma.atividadeFinanceira.create({ data: { tipo: 'gasto', nome: 'adubo', valor: 10, planta_ou_semente_id: planta.id, created_by: membroId }, select: { id: true } });
        const anuncio = await anuncioPessoal(membroId, 'Limões do pé', colheita.id);
        // Um anúncio pessoal SEM ligação fica onde está.
        const avulso = await anuncioPessoal(membroId, 'Geleia avulsa');

        const plano = await MigracaoGrupoService.planejar(membroId, grupoId, { anuncio_id: anuncio.id });
        expect(plano.bloqueios).toEqual([]);
        expect(plano.anuncios.map((a) => a.id)).toEqual([anuncio.id]);
        expect(plano.plantas.map((p) => p.id)).toEqual([planta.id]);
        expect(plano.plantas[0].nome).toBe('Pé de limão pessoal');
        expect(plano.atividades).toBe(1);
        // Planejar não mexe em nada.
        expect((await prisma.produtoVenda.findUnique({ where: { id: anuncio.id }, select: { grupo_vendedor_id: true } }))?.grupo_vendedor_id).toBeNull();

        await MigracaoGrupoService.migrar(membroId, grupoId, { anuncio_id: anuncio.id });

        const pv = await prisma.produtoVenda.findUnique({ where: { id: anuncio.id }, select: { grupo_vendedor_id: true, do_grupo: true, responsavel_pessoa_id: true, aprovado_em: true, usuario_vendedor_id: true } });
        expect(pv?.grupo_vendedor_id).toBe(grupoId);
        expect(pv?.do_grupo).toBe(true);
        expect(pv?.responsavel_pessoa_id).toBeNull();
        expect(pv?.aprovado_em).toBeNull();            // fila de aprovação do grupo
        expect(pv?.usuario_vendedor_id).toBe(membroId); // quem publicou continua registrado
        const p = await prisma.plantaOuSemente.findUnique({ where: { id: planta.id }, select: { grupo_id: true, created_by: true, responsavel_pessoa_id: true } });
        expect(p?.grupo_id).toBe(grupoId);
        expect(p?.created_by).toBe(membroId);
        expect(p?.responsavel_pessoa_id).toBeNull();
        expect((await prisma.atividade.findUnique({ where: { id: colheita.id }, select: { grupo_id: true } }))?.grupo_id).toBe(grupoId);
        expect((await prisma.atividadeFinanceira.findUnique({ where: { id: gasto.id }, select: { grupo_id: true } }))?.grupo_id).toBe(grupoId);
        expect((await prisma.trabalhoRegistro.findFirst({ where: { atividade_id: colheita.id }, select: { grupo_id: true } }))?.grupo_id).toBe(grupoId);
        // Trilha: linha "do grupo" no histórico de responsável + eventos no anúncio.
        const hist = await prisma.produtoVendaResponsavelHistorico.findMany({ where: { produto_id: anuncio.id }, orderBy: { registrado_em: 'desc' } });
        expect(hist[0]?.responsavel_pessoa_id).toBeNull();
        expect(hist[0]?.origem).toBe('edicao');
        const eventos = (await prisma.produtoEvento.findMany({ where: { produto_id: anuncio.id }, select: { tipo: true } })).map((e) => e.tipo);
        expect(eventos).toContain('migrado_para_grupo');
        expect(eventos).toContain('enviado_para_aprovacao');
        // O avulso não foi.
        expect((await prisma.produtoVenda.findUnique({ where: { id: avulso.id }, select: { grupo_vendedor_id: true } }))?.grupo_vendedor_id).toBeNull();
        // Na lente do grupo o anúncio só aparece em Produção depois de aprovado; a planta já é do grupo.
        expect((await ProducaoDoAnuncioService.listarAnuncios(criadorId, grupoId)).some((a) => a.id === anuncio.id)).toBe(false);
        expect((await ProducaoDoAnuncioService.listarAnuncios(membroId, null)).some((a) => a.id === anuncio.id)).toBe(false);
    });

    it('"tudo" leva toda a produção pessoal e todos os anúncios pessoais de quem pede — e só os dela', async () => {
        const pa = await ProdutoArtesanalService.create(soProducaoId, { nome: 'Farinha pessoal', descricao: null } as any) as any;
        const fab: any = await AtividadeService.create(soProducaoId, { tipo: 'producao', produto_artesanal_id: pa.id });
        const plantaDeOutro = await PlantaService.create(criadorId, { especie_id: especieId, nome: 'Pé do criador', descricao: null } as any);

        // Só produção (sem anúncio) exige só producao/gerenciar.
        const plano = await MigracaoGrupoService.planejar(soProducaoId, grupoId, { tudo: true });
        expect(plano.bloqueios).toEqual([]);
        expect(plano.produtos_artesanais.map((p) => p.id)).toEqual([pa.id]);
        expect(plano.anuncios).toEqual([]);
        await MigracaoGrupoService.migrar(soProducaoId, grupoId, { tudo: true });
        expect((await prisma.produtoArtesanal.findUnique({ where: { id: pa.id }, select: { grupo_id: true } }))?.grupo_id).toBe(grupoId);
        expect((await prisma.atividade.findUnique({ where: { id: fab.id }, select: { grupo_id: true } }))?.grupo_id).toBe(grupoId);
        expect((await prisma.plantaOuSemente.findUnique({ where: { id: plantaDeOutro.id }, select: { grupo_id: true } }))?.grupo_id).toBeNull();

        // Sem nada pessoal, migrar de novo é recusado.
        await expect(MigracaoGrupoService.migrar(soProducaoId, grupoId, { tudo: true })).rejects.toThrow(/nada pessoal/);
    });

    it('sem produtos/gerenciar, anúncio no conjunto é bloqueio; produção de outra pessoa ligada também', async () => {
        const anuncio = await anuncioPessoal(soProducaoId, 'Doce sem permissão');
        const plano = await MigracaoGrupoService.planejar(soProducaoId, grupoId, { anuncio_id: anuncio.id });
        expect(plano.bloqueios.some((b) => /Produtos · gerenciar/.test(b))).toBe(true);
        await expect(MigracaoGrupoService.migrar(soProducaoId, grupoId, { anuncio_id: anuncio.id })).rejects.toThrow(/Produtos · gerenciar/);
        // Só quem publicou migra o anúncio; só quem cadastrou migra a planta; anúncio de grupo não migra.
        await expect(MigracaoGrupoService.planejar(membroId, grupoId, { anuncio_id: anuncio.id })).rejects.toThrow(/Só quem publicou/);
        const plantaAlheia = await PlantaService.create(criadorId, { especie_id: especieId, nome: 'Alheia', descricao: null } as any);
        await expect(MigracaoGrupoService.planejar(membroId, grupoId, { planta_id: plantaAlheia.id })).rejects.toThrow(/Só quem cadastrou/);
    });
});

describe('ProdutoVendaService.setResponsavel — "De quem é" do anúncio sem voltar à fila', () => {
    it('atribui a um membro (o repasse passa a seguir a pessoa), devolve ao grupo, e o carimbo de aprovação fica', async () => {
        const anuncio = await anuncioPessoal(membroId, 'Cesta a atribuir');
        await MigracaoGrupoService.migrar(membroId, grupoId, { anuncio_id: anuncio.id });
        await ProdutoVendaService.aprovar(criadorId, grupoId, anuncio.id);
        const aprovadoEm = (await prisma.produtoVenda.findUnique({ where: { id: anuncio.id }, select: { aprovado_em: true } }))?.aprovado_em;
        expect(aprovadoEm).not.toBeNull();

        await GrupoPessoaService.garantirParaMembros(grupoId);
        await prisma.grupoPessoa.updateMany({ where: { grupo_id: grupoId }, data: { produtora_autorizada: true } }); // 2026-10-26: anúncio só com produtora marcada
        const pessoaMembro = await GrupoPessoaService.pessoaIdDoUsuario(grupoId, membroId);
        expect(pessoaMembro).toBeTruthy();

        // Quem gere os anúncios (criador) atribui ao membro.
        const r1 = await ProdutoVendaService.setResponsavel(anuncio.id, criadorId, { responsavel_pessoa_id: pessoaMembro });
        expect(r1.do_grupo).toBe(false);
        expect(r1.responsavel?.id).toBe(pessoaMembro);
        let pv = await prisma.produtoVenda.findUnique({ where: { id: anuncio.id }, select: { do_grupo: true, responsavel_pessoa_id: true, aprovado_em: true } });
        expect(pv?.responsavel_pessoa_id).toBe(pessoaMembro);
        expect(pv?.aprovado_em).toEqual(aprovadoEm); // continua na prateleira
        // Aparece em Produção do grupo com a dona.
        const card = (await ProducaoDoAnuncioService.listarAnuncios(criadorId, grupoId)).find((a) => a.id === anuncio.id) as any;
        expect(card?.do_grupo).toBe(false);
        expect(card?.responsavel?.id).toBe(pessoaMembro);

        // De volta ao grupo: sem produtor.
        const r2 = await ProdutoVendaService.setResponsavel(anuncio.id, criadorId, { do_grupo: true });
        expect(r2.do_grupo).toBe(true);
        expect(r2.responsavel).toBeNull();
        pv = await prisma.produtoVenda.findUnique({ where: { id: anuncio.id }, select: { do_grupo: true, responsavel_pessoa_id: true, aprovado_em: true } });
        expect(pv?.do_grupo).toBe(true);
        expect(pv?.aprovado_em).toEqual(aprovadoEm);

        // Histórico: duas trocas registradas.
        const hist = await prisma.produtoVendaResponsavelHistorico.findMany({ where: { produto_id: anuncio.id, origem: 'edicao' } });
        expect(hist.length).toBeGreaterThanOrEqual(3); // migração + 2 trocas

        // Quem não gere os anúncios do grupo não troca.
        await expect(ProdutoVendaService.setResponsavel(anuncio.id, soProducaoId, { do_grupo: true })).rejects.toThrow();
    });
});
