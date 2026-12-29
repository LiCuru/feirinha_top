import { comFoto } from '../helpers/testHelpers';
import { describe, it, expect, beforeAll, afterAll, jest } from '@jest/globals';
import * as emailService from '../../src/services/infra/emailService';
import { MelhorEnvioService } from '../../src/services/marketplace/melhorEnvioService';
import { CompraEmailPostagem } from '../../src/services/marketplace/compraEmailPostagem';
import { EmailAvisoService } from '../../src/services/infra/emailAvisoService';
import { randomUUID } from 'crypto';
import { Request } from 'express';
import { prisma } from '../../src/prismaClient';
import { GrupoService } from '../../src/services/grupo/grupoService';
import { GrupoMemberService } from '../../src/services/grupo/grupoMemberService';
import { GrupoAuthService } from '../../src/services/grupo/grupoAuthService';
import { resolveGrupoContexto, resolveGrupoContextoEntregas } from '../../src/middleware/grupoContexto';
import { CompraService } from '../../src/services/marketplace/compraService';
import { ProdutoArtesanalService } from '../../src/services/produtoArtesanal/produtoArtesanalService';
import { ProducaoGrupoService } from '../../src/services/producao/producaoGrupoService';
import { AtividadeService } from '../../src/services/atividade/atividadeService';
import { GastoService } from '../../src/services/gasto/gastoService';
import { ProdutoVendaService } from '../../src/services/marketplace/produtoVendaService';
import { GrupoVendedorAutorizacaoService } from '../../src/services/marketplace/grupoVendedorAutorizacaoService';
import { GrupoPessoaService } from '../../src/services/grupo/grupoPessoaService';

// ── About this suite ─────────────────────────────────────────────────────────
// The "lens" model: acting as a grupo via the x-grupo-contexto header. Covers
// the authorization matrix (resolveGrupoContexto + hasGrupoGrant), the
// grupo-scoped reads (plantas, finanças) and the strict ledger partition
// (personal data never leaks into the grupo lens and vice-versa).

const TEST_EMAIL = (label: string) =>
    `test-lens-${label}-${Date.now()}-${Math.random().toString(36).slice(2)}@example.com`;

const reqWith = (header?: string): Request =>
    ({ headers: header === undefined ? {} : { 'x-grupo-contexto': header } } as unknown as Request);

let criadorId: string;
let membroVisualizarId: string;
let membroGerenciarId: string;
let estranhoId: string;
let grupoId: string;

async function makeUser(label: string): Promise<string> {
    const u = await prisma.usuario.create({ data: { email: TEST_EMAIL(label), email_validado: true } });
    return u.id;
}

async function grant(targetUserId: string, funcionalidade: string, acesso: string) {
    const [f, a] = await Promise.all([
        prisma.funcionalidade.findFirst({ where: { funcionalidade }, select: { id: true } }),
        prisma.acesso.findFirst({ where: { acesso }, select: { id: true } }),
    ]);
    const created = await GrupoMemberService.grantAccess({
        granterId: criadorId, grupoId,
        targetUserId, funcionalidadeId: f!.id, acessoId: a!.id,
    }) as any;
    // A first grant to a non-member is a pending invitation; further grants to
    // an existing member auto-accept (no convite to accept).
    if (created.pending) await GrupoMemberService.acceptInvite(targetUserId, grupoId);
}

/** Identidade aprovada — pré-requisito da lente (gate testado na suíte própria). */
async function aprovarIdentidade(uid: string) {
    const img = await prisma.imagem.create({ data: { imagem_url: `doc-${uid}`, uploaded_by: uid }, select: { id: true } });
    await prisma.usuarioIdentidade.create({ data: { usuario_id: uid, imagem_id: img.id, status: 'aprovada' } });
}

beforeAll(async () => {
    criadorId = await makeUser('criador');
    membroVisualizarId = await makeUser('membro-ver');
    membroGerenciarId = await makeUser('membro-ger');
    estranhoId = await makeUser('estranho');
    // A lente agora exige identidade APROVADA (usuario_identidade) — o gate
    // tem suíte própria (identidadeService.test.ts); aqui os quatro entram
    // aprovados para a matriz de grants continuar sendo o assunto.
    for (const uid of [criadorId, membroVisualizarId, membroGerenciarId, estranhoId]) await aprovarIdentidade(uid);
    const g = await GrupoService.create(criadorId, { nome: 'Associação Lente', repasse_ciclo: 'semanal', repasse_dia: 5 });
    grupoId = g.id;
    // Anunciar exige endereço do dono da venda — no anúncio grupo-branded, o
    // do grupo: é ele que define a região atendida (entrega local/retirada).
    const endGrupo = await prisma.endereco.create({
        data: { cep: '01310-100', localidade: 'São Paulo', uf: 'SP', ibge_code: '3550308', created_by: criadorId },
        select: { id: true },
    });
    await prisma.grupoEndereco.create({
        data: { grupo_id: grupoId, endereco_id: endGrupo.id, principal: true, created_by: criadorId },
    });
    // Anúncio PESSOAL usa o endereço do próprio usuário — vários membros
    // anunciam em nome próprio nesta suíte, então todos ganham um.
    for (const uid of [criadorId, membroVisualizarId, membroGerenciarId, estranhoId]) {
        const end = await prisma.endereco.create({
            data: { cep: '01310-200', localidade: 'São Paulo', uf: 'SP', ibge_code: '3550308', created_by: uid },
            select: { id: true },
        });
        await prisma.usuarioEndereco.create({
            data: { usuario_id: uid, endereco_id: end.id, modified_by: uid, modification_type: 'CREATE' },
        });
    }
    await grant(membroVisualizarId, 'financeiro', 'visualizar');
    await grant(membroGerenciarId, 'financeiro', 'gerenciar');
});

afterAll(async () => {
    const ids = [criadorId, membroVisualizarId, membroGerenciarId, estranhoId];
    await prisma.atividadeFinanceira.deleteMany({ where: { created_by: { in: ids } } }).catch(() => {});
    await prisma.trabalhoRegistro.deleteMany({ where: { created_by: { in: ids } } }).catch(() => {});
    await prisma.atividade.deleteMany({ where: { created_by: { in: ids } } }).catch(() => {});
    await prisma.produtoVenda.deleteMany({ where: { usuario_vendedor_id: { in: ids } } }).catch(() => {});
    await prisma.produtoUnidade.deleteMany({ where: { created_by: { in: ids } } }).catch(() => {});
    await prisma.produtoArtesanal.deleteMany({ where: { created_by: { in: ids } } }).catch(() => {});
    await prisma.grupoPessoa.deleteMany({ where: { grupo_id: grupoId } }).catch(() => {});
    await prisma.grupoUsuarioFuncionalidadeAcesso.deleteMany({ where: { grupo_id: grupoId } }).catch(() => {});
    await prisma.grupo.deleteMany({ where: { id: grupoId } }).catch(() => {});
    await prisma.usuario.deleteMany({ where: { id: { in: ids } } }).catch(() => {});
});

describe('resolveGrupoContexto — authorization matrix', () => {
    it('no header → personal context (null)', async () => {
        expect(await resolveGrupoContexto(reqWith(), criadorId, 'producao', 'visualizar')).toBeNull();
    });

    it('malformed header → forbidden', async () => {
        await expect(resolveGrupoContexto(reqWith('not-a-uuid'), criadorId, 'producao', 'visualizar'))
            .rejects.toThrow(/inválido/);
    });

    it('unknown grupo → not found', async () => {
        await expect(resolveGrupoContexto(reqWith('00000000-0000-4000-8000-000000000000'), criadorId, 'producao', 'visualizar'))
            .rejects.toThrow(/Grupo/);
    });

    it('stranger (no grant) → forbidden', async () => {
        await expect(resolveGrupoContexto(reqWith(grupoId), estranhoId, 'financeiro', 'visualizar'))
            .rejects.toThrow(/não tem acesso/);
    });

    it('visualizar grant reads but does not write', async () => {
        expect(await resolveGrupoContexto(reqWith(grupoId), membroVisualizarId, 'financeiro', 'visualizar')).toBe(grupoId);
        await expect(resolveGrupoContexto(reqWith(grupoId), membroVisualizarId, 'financeiro', 'gerenciar'))
            .rejects.toThrow(/permissão/);
    });

    it('gerenciar grant satisfies both levels; other funcionalidades stay closed', async () => {
        expect(await resolveGrupoContexto(reqWith(grupoId), membroGerenciarId, 'financeiro', 'visualizar')).toBe(grupoId);
        expect(await resolveGrupoContexto(reqWith(grupoId), membroGerenciarId, 'financeiro', 'gerenciar')).toBe(grupoId);
        // The grant is per-funcionalidade: financeiro/gerenciar buys nothing on plantas.
        await expect(resolveGrupoContexto(reqWith(grupoId), membroGerenciarId, 'producao', 'visualizar'))
            .rejects.toThrow(/não tem acesso/);
    });

    it('creator passes every funcionalidade at every level', async () => {
        for (const f of ['producao', 'produtos', 'financeiro'] as const) {
            expect(await resolveGrupoContexto(reqWith(grupoId), criadorId, f, 'gerenciar')).toBe(grupoId);
        }
    });

    it('a pending (unaccepted) invitation confers nothing', async () => {
        const pendenteId = await makeUser('pendente');
        await aprovarIdentidade(pendenteId);
        try {
            const [f, a] = await Promise.all([
                prisma.funcionalidade.findFirst({ where: { funcionalidade: 'financeiro' }, select: { id: true } }),
                prisma.acesso.findFirst({ where: { acesso: 'visualizar' }, select: { id: true } }),
            ]);
            await GrupoMemberService.grantAccess({
                granterId: criadorId, grupoId,
                targetUserId: pendenteId, funcionalidadeId: f!.id, acessoId: a!.id,
            });
            // No acceptInvite — the invitation stays pending.
            await expect(resolveGrupoContexto(reqWith(grupoId), pendenteId, 'financeiro', 'visualizar'))
                .rejects.toThrow(/não tem acesso/);
        } finally {
            await prisma.grupoUsuarioFuncionalidadeAcesso.deleteMany({ where: { grupo_id: grupoId, usuario_id: pendenteId } });
            await prisma.usuario.deleteMany({ where: { id: pendenteId } });
        }
    });
});

describe('lens reads — produtos', () => {
    it('listForGrupo shows grupo produtos regardless of creator; listMine hides them', async () => {
        const pessoal = await ProdutoArtesanalService.create(criadorId, { nome: 'Pé pessoal' });
        const doGrupo = await ProdutoArtesanalService.create(criadorId, { nome: 'Pé do grupo', grupo_id: grupoId });

        const daLente = await ProdutoArtesanalService.listForGrupo(grupoId);
        expect(daLente.some((p: any) => p.id === doGrupo.id)).toBe(true);
        expect(daLente.some((p: any) => p.id === pessoal.id)).toBe(false);
    });
});

describe('lens finanças — strict ledger partition', () => {
    it('grupo lançamentos live only in the grupo resumo; personal only in the personal one', async () => {
        await GastoService.addAtividade(criadorId, {
            tipo: 'gasto', nome: 'lona da barraca', valor: 40, data_atividade: null,
        }, grupoId);
        await GastoService.addAtividade(criadorId, {
            tipo: 'gasto', nome: 'compra pessoal', valor: 15, data_atividade: null,
        });

        const doGrupo = await GastoService.resumo(criadorId, {}, grupoId) as any;
        expect(doGrupo.atividades.map((a: any) => a.nome)).toContain('lona da barraca');
        expect(doGrupo.atividades.map((a: any) => a.nome)).not.toContain('compra pessoal');

        const pessoal = await GastoService.resumo(criadorId, {}) as any;
        expect(pessoal.atividades.map((a: any) => a.nome)).toContain('compra pessoal');
        expect(pessoal.atividades.map((a: any) => a.nome)).not.toContain('lona da barraca');
    });

    it('lançamentos written through the lens carry grupo_id AND the human author', async () => {
        const criado = await GastoService.addAtividade(membroGerenciarId, {
            tipo: 'ganho', nome: 'venda na feira do grupo', valor: 70, data_atividade: null,
        }, grupoId) as any;
        expect(criado.grupo_id).toBe(grupoId);
        const row = await prisma.atividadeFinanceira.findUnique({
            where: { id: criado.id }, select: { created_by: true, grupo_id: true },
        });
        expect(row?.created_by).toBe(membroGerenciarId);
        expect(row?.grupo_id).toBe(grupoId);
    });
});

describe('lens produção — pertencimento das atividades', () => {
    it('atividade criada sob a lente nasce do grupo; sem lente, pessoal — e listMine particiona estrito', async () => {
        const daLente: any = await AtividadeService.create(criadorId, {
            tipo: 'producao', data: '2026-02-01',
        }, grupoId);
        const pessoal: any = await AtividadeService.create(criadorId, {
            tipo: 'producao', data: '2026-02-02',
        });
        expect(daLente.grupo_id).toBe(grupoId);
        expect(pessoal.grupo_id).toBeNull();

        // Partição estrita: a lente do grupo NÃO mostra as pessoais (a antiga
        // "ponte") e a pessoal não mostra as do grupo.
        const listaGrupo = await AtividadeService.listMine(criadorId, grupoId);
        expect(listaGrupo.map((a: any) => a.id)).toContain(daLente.id);
        expect(listaGrupo.map((a: any) => a.id)).not.toContain(pessoal.id);

        const listaPessoal = await AtividadeService.listMine(criadorId);
        expect(listaPessoal.map((a: any) => a.id)).toContain(pessoal.id);
        expect(listaPessoal.map((a: any) => a.id)).not.toContain(daLente.id);
    });

    it('atividade em produto do grupo herda o grupo e EXIGE a lente (e vice-versa)', async () => {
        const plantaGrupo = await ProdutoArtesanalService.create(criadorId, { nome: 'Pé lente', grupo_id: grupoId });
        const plantaPessoal = await ProdutoArtesanalService.create(criadorId, { nome: 'Pé próprio' });

        // Na lente certa, herda o pertencimento do produto.
        const naLente: any = await AtividadeService.create(criadorId, {
            tipo: 'producao', produto_artesanal_id: plantaGrupo.id,
        }, grupoId);
        expect(naLente.grupo_id).toBe(grupoId);

        // Lente errada é recusada nos dois sentidos — sem misturar ledger.
        await expect(AtividadeService.create(criadorId, {
            tipo: 'producao', produto_artesanal_id: plantaGrupo.id,
        })).rejects.toThrow(/lente do grupo/);
        await expect(AtividadeService.create(criadorId, {
            tipo: 'producao', produto_artesanal_id: plantaPessoal.id,
        }, grupoId)).rejects.toThrow(/fora da lente/);
    });

    it('horas não se ligam à produção (D77): criar com `horas` não grava nada; GastoService.addHoras registra as horas DA PESSOA no ledger do grupo (2026-10-23)', async () => {
        const comHoras: any = await AtividadeService.create(criadorId, {
            tipo: 'producao', horas: 2.5,
        } as any, grupoId);
        // 2026-11-05 (D85): sem espécie, o card das horas é um produto.
        const paLente: any = await ProdutoArtesanalService.create(criadorId, { nome: 'Pé das horas (grupo)', grupo_id: grupoId });
        const paPessoal: any = await ProdutoArtesanalService.create(criadorId, { nome: 'Pé das horas (pessoal)' });
        expect(await prisma.trabalhoRegistro.count({ where: { atividade_id: comHoras.id } })).toBe(0);
        // 2026-10-23: a face "Minhas finanças" da lente registra as horas do
        // membro (created_by) no card do grupo — grupo_id = lente.
        const naLente: any = await GastoService.addHoras(criadorId, { horas: 1, produto_artesanal_id: paLente.id }, grupoId);
        expect(naLente.grupo_id).toBe(grupoId);
        await prisma.trabalhoRegistro.delete({ where: { id: naLente.id } });
        // Na lente pessoal continua funcionando — e também sem produção.
        const pessoal: any = await AtividadeService.create(criadorId, {
            tipo: 'producao', horas: 2.5,
        } as any, null);
        expect(await prisma.trabalhoRegistro.count({ where: { atividade_id: pessoal.id } })).toBe(0);
        const registroPessoal: any = await GastoService.addHoras(criadorId, { horas: 2.5, produto_artesanal_id: paPessoal.id }, null);
        expect(registroPessoal.grupo_id).toBeNull();
        expect(registroPessoal.created_by ?? criadorId).toBe(criadorId);
        await prisma.trabalhoRegistro.delete({ where: { id: registroPessoal.id } });
    });

    it('excluídos das finanças particionam por lente (pessoal não vê os do grupo e vice-versa)', async () => {
        const doGrupo = await GastoService.addAtividade(criadorId, {
            tipo: 'gasto', nome: 'excluído do grupo', valor: 9, data_atividade: null,
        }, grupoId) as any;
        const pessoal = await GastoService.addAtividade(criadorId, {
            tipo: 'gasto', nome: 'excluído pessoal', valor: 7, data_atividade: null,
        }) as any;
        await prisma.atividadeFinanceira.updateMany({
            where: { id: { in: [doGrupo.id, pessoal.id] } },
            data: { deleted: true, deleted_by: criadorId, deleted_at: new Date() },
        });

        const lixoPessoal = await GastoService.listExcluidos(criadorId) as any;
        expect(lixoPessoal.atividades.map((a: any) => a.nome)).toContain('excluído pessoal');
        expect(lixoPessoal.atividades.map((a: any) => a.nome)).not.toContain('excluído do grupo');

        const lixoGrupo = await GastoService.listExcluidos(criadorId, grupoId) as any;
        expect(lixoGrupo.atividades.map((a: any) => a.nome)).toContain('excluído do grupo');
        expect(lixoGrupo.atividades.map((a: any) => a.nome)).not.toContain('excluído pessoal');
    });

    it('produtos excluídos também seguem a lente', async () => {
        const plantaGrupo = await ProdutoArtesanalService.create(criadorId, { nome: 'Pé removido do grupo', grupo_id: grupoId });
        const plantaPessoal = await ProdutoArtesanalService.create(criadorId, { nome: 'Pé removido pessoal' });
        await ProdutoArtesanalService.remove(plantaGrupo.id, criadorId);
        await ProdutoArtesanalService.remove(plantaPessoal.id, criadorId);

        const lixoPessoal = await ProdutoArtesanalService.listDeleted(criadorId);
        expect(lixoPessoal.map((p: any) => p.id)).toContain(plantaPessoal.id);
        expect(lixoPessoal.map((p: any) => p.id)).not.toContain(plantaGrupo.id);

        const lixoGrupo = await ProdutoArtesanalService.listDeleted(criadorId, grupoId);
        expect(lixoGrupo.map((p: any) => p.id)).toContain(plantaGrupo.id);
        expect(lixoGrupo.map((p: any) => p.id)).not.toContain(plantaPessoal.id);
    });
});

describe('lens produção — compartilhar produto com o grupo (2026-09-01)', () => {
    // Quem cadastra nem sempre é quem mantém: o produto pessoal pode ser MOVIDO
    // para a partição do grupo (autoria preservada) e, lá, qualquer membro
    // com producao/gerenciar registra nela. O histórico vai junto.
    beforeAll(async () => {
        if (!(await GrupoAuthService.hasGrupoGrant(membroGerenciarId, grupoId, 'producao', 'gerenciar'))) {
            await grant(membroGerenciarId, 'producao', 'gerenciar');
        }
    });

    // 2026-10-16: quem tem producao/gerenciar edita QUALQUER produção do grupo.
    // O detalhe diz isso em `pode_gerenciar` (o front liga os controles por ele);
    // `is_owner` continua sendo autoria. Estranho ao grupo não gere.
    it('detalhe da produção do grupo: pode_gerenciar true para membro com producao/gerenciar que não cadastrou; update passa', async () => {
        const planta = await ProdutoArtesanalService.create(criadorId, { nome: 'Pé do grupo (edição alheia)' });
        const colheita: any = await AtividadeService.create(criadorId, { tipo: 'producao', produto_artesanal_id: planta.id });
        // Pública para o estranho conseguir ABRIR o detalhe (e ver que não gere).
        await AtividadeService.setVisibility(colheita.id, criadorId, 'public');
        await ProducaoGrupoService.compartilhar('produto_artesanal', planta.id, criadorId, grupoId);

        const comoCriador: any = await AtividadeService.getById(colheita.id, criadorId);
        expect(comoCriador.is_owner).toBe(true);
        expect(comoCriador.pode_gerenciar).toBe(true);

        const comoMembro: any = await AtividadeService.getById(colheita.id, membroGerenciarId);
        expect(comoMembro.is_owner).toBe(false);
        expect(comoMembro.pode_gerenciar).toBe(true);
        await expect(AtividadeService.update(colheita.id, membroGerenciarId, { descricao: 'editada por quem gere' } as any)).resolves.toBeDefined();
        expect((await prisma.atividade.findUnique({ where: { id: colheita.id }, select: { descricao: true } }))?.descricao).toBe('editada por quem gere');

        const comoEstranho: any = await AtividadeService.getById(colheita.id, estranhoId);
        expect(comoEstranho.is_owner).toBe(false);
        expect(comoEstranho.pode_gerenciar).toBe(false);
        await expect(AtividadeService.update(colheita.id, estranhoId, { descricao: 'x' } as any)).rejects.toThrow();
    });

    it('compartilhar move o produto E o histórico (atividades, lançamentos, horas) para o grupo; devolver traz tudo de volta', async () => {
        const planta = await ProdutoArtesanalService.create(criadorId, { nome: 'Pé a compartilhar' });
        const plantio: any = await AtividadeService.create(criadorId, { tipo: 'producao', produto_artesanal_id: planta.id });
        const colheita: any = await AtividadeService.create(criadorId, { tipo: 'producao', produto_artesanal_id: planta.id });
        const gasto = await prisma.atividadeFinanceira.create({
            data: { tipo: 'gasto', nome: 'adubo do pé', valor: 12, produto_artesanal_id: planta.id, created_by: criadorId },
            select: { id: true },
        });

        await ProducaoGrupoService.compartilhar('produto_artesanal', planta.id, criadorId, grupoId);

        const p = await prisma.produtoArtesanal.findUnique({ where: { id: planta.id }, select: { grupo_id: true, created_by: true } });
        expect(p?.grupo_id).toBe(grupoId);
        expect(p?.created_by).toBe(criadorId); // autoria preservada
        for (const aid of [plantio.id, colheita.id]) {
            const a = await prisma.atividade.findUnique({ where: { id: aid }, select: { grupo_id: true } });
            expect(a?.grupo_id).toBe(grupoId);
        }
        expect((await prisma.atividadeFinanceira.findUnique({ where: { id: gasto.id }, select: { grupo_id: true } }))?.grupo_id).toBe(grupoId);

        // Partição estrita continua: saiu da lente pessoal, entrou na do grupo.
        expect((await ProdutoArtesanalService.listMine(criadorId)).map((x: any) => x.id)).not.toContain(planta.id);
        expect((await ProdutoArtesanalService.listForGrupo(grupoId)).map((x: any) => x.id)).toContain(planta.id);
        expect((await AtividadeService.listMine(criadorId)).map((a: any) => a.id)).not.toContain(plantio.id);
        expect((await AtividadeService.listMine(criadorId, grupoId)).map((a: any) => a.id)).toContain(plantio.id);

        // Outro membro com producao/gerenciar registra nela sob a lente (o
        // motivo do compartilhamento) — e essa atividade também pertence à
        // cadeia que volta junto no devolver.
        const doMembro: any = await AtividadeService.create(membroGerenciarId, { tipo: 'producao', produto_artesanal_id: planta.id }, grupoId);
        expect(doMembro.grupo_id).toBe(grupoId);
        expect(doMembro.created_by ?? (await prisma.atividade.findUnique({ where: { id: doMembro.id }, select: { created_by: true } }))?.created_by).toBe(membroGerenciarId);

        await ProducaoGrupoService.devolver('produto_artesanal', planta.id, criadorId);
        expect((await prisma.produtoArtesanal.findUnique({ where: { id: planta.id }, select: { grupo_id: true } }))?.grupo_id).toBeNull();
        for (const aid of [plantio.id, colheita.id, doMembro.id]) {
            expect((await prisma.atividade.findUnique({ where: { id: aid }, select: { grupo_id: true } }))?.grupo_id).toBeNull();
        }
        expect((await prisma.atividadeFinanceira.findUnique({ where: { id: gasto.id }, select: { grupo_id: true } }))?.grupo_id).toBeNull();
        expect((await ProdutoArtesanalService.listMine(criadorId)).map((x: any) => x.id)).toContain(planta.id);
    });

    it('só quem cadastrou move — gestor do grupo edita e registra, mas não compartilha nem devolve o produto alheio', async () => {
        const planta = await ProdutoArtesanalService.create(criadorId, { nome: 'Pé só do criador' });
        await expect(ProducaoGrupoService.compartilhar('produto_artesanal', planta.id, membroGerenciarId, grupoId)).rejects.toThrow(/quem cadastrou/);
        await ProducaoGrupoService.compartilhar('produto_artesanal', planta.id, criadorId, grupoId);
        await expect(ProducaoGrupoService.devolver('produto_artesanal', planta.id, membroGerenciarId)).rejects.toThrow(/quem cadastrou/);
        // Já é do grupo: compartilhar de novo é recusado com orientação.
        await expect(ProducaoGrupoService.compartilhar('produto_artesanal', planta.id, criadorId, grupoId)).rejects.toThrow(/já é do grupo/);
    });

    // Revisão de segurança 2026-10-06 (MED-11): a autoria não basta para tirar
    // do grupo o registro e o histórico — é preciso ainda cuidar da produção
    // dele. Quem saiu não leva embora o que o grupo seguiu registrando.
    it('quem cadastrou mas já não cuida da produção do grupo não devolve', async () => {
        const planta = await ProdutoArtesanalService.create(membroGerenciarId, { nome: 'Pé de quem vai sair' });
        await ProducaoGrupoService.compartilhar('produto_artesanal', planta.id, membroGerenciarId, grupoId);
        const doGrupo: any = await AtividadeService.create(criadorId, { tipo: 'producao', produto_artesanal_id: planta.id }, grupoId);

        // Perde os acessos (saiu/foi removida do grupo).
        const acessos = await prisma.grupoUsuarioFuncionalidadeAcesso.findMany({
            where: { grupo_id: grupoId, usuario_id: membroGerenciarId, deleted_at: null }, select: { id: true },
        });
        await prisma.grupoUsuarioFuncionalidadeAcesso.updateMany({ where: { id: { in: acessos.map((a) => a.id) } }, data: { deleted_at: new Date() } });
        try {
            await expect(ProducaoGrupoService.devolver('produto_artesanal', planta.id, membroGerenciarId)).rejects.toThrow(/ainda cuida da produção/);
            expect((await prisma.produtoArtesanal.findUnique({ where: { id: planta.id }, select: { grupo_id: true } }))?.grupo_id).toBe(grupoId);
            expect((await prisma.atividade.findUnique({ where: { id: doGrupo.id }, select: { grupo_id: true } }))?.grupo_id).toBe(grupoId);
        } finally {
            await prisma.grupoUsuarioFuncionalidadeAcesso.updateMany({ where: { id: { in: acessos.map((a) => a.id) } }, data: { deleted_at: null } });
        }
    });

    it('anúncio do Mercado apontando proveniência para a produção bloqueia mover', async () => {
        const planta = await ProdutoArtesanalService.create(criadorId, { nome: 'Pé anunciado' });
        const colheita: any = await comFoto(await AtividadeService.create(criadorId, { tipo: 'producao', produto_artesanal_id: planta.id }), criadorId);
        await ProdutoVendaService.create(criadorId, {
            titulo: 'Cesta do pé anunciado',
            unidades_tipo: [{ unidade: 'un', quantidade_por_unidade: 1, preco: 5, quantidade_inicial: 1 }],
            atividade_id: colheita.id,
        } as any);
        await expect(ProducaoGrupoService.compartilhar('produto_artesanal', planta.id, criadorId, grupoId)).rejects.toThrow(/anúncio/);
        expect((await prisma.produtoArtesanal.findUnique({ where: { id: planta.id }, select: { grupo_id: true } }))?.grupo_id).toBeNull();
    });

    it('produto artesanal: nasce do grupo sob a lente, fabricação exige a lente, listas não se misturam', async () => {
        const doGrupo = await ProdutoArtesanalService.create(criadorId, { nome: 'Geleia do grupo', grupo_id: grupoId });
        const pessoal = await ProdutoArtesanalService.create(criadorId, { nome: 'Geleia pessoal' });
        expect(doGrupo.grupo_id).toBe(grupoId);
        expect(pessoal.grupo_id).toBeNull();

        const fab: any = await AtividadeService.create(membroGerenciarId, { tipo: 'producao', produto_artesanal_id: doGrupo.id }, grupoId);
        expect(fab.grupo_id).toBe(grupoId);
        await expect(AtividadeService.create(criadorId, { tipo: 'producao', produto_artesanal_id: doGrupo.id }))
            .rejects.toThrow(/lente do grupo/);
        await expect(AtividadeService.create(criadorId, { tipo: 'producao', produto_artesanal_id: pessoal.id }, grupoId))
            .rejects.toThrow(/fora da lente/);

        const lista = (await ProdutoArtesanalService.listMine(criadorId)).map((x: any) => x.id);
        expect(lista).toContain(pessoal.id);
        expect(lista).not.toContain(doGrupo.id);
        const daLente = (await ProdutoArtesanalService.listForGrupo(grupoId)).map((x: any) => x.id);
        expect(daLente).toContain(doGrupo.id);
        expect(daLente).not.toContain(pessoal.id);

        // O membro (não dono) enxerga a fabricação que registrou E as dos outros no produto do grupo.
        const fabs = (await AtividadeService.listByProdutoArtesanal(membroGerenciarId, doGrupo.id)).map((a: any) => a.id);
        expect(fabs).toContain(fab.id);

        // Compartilhar o pessoal move produto + fabricações (e horas presas ao produto).
        const fabPessoal: any = await AtividadeService.create(criadorId, { tipo: 'producao', produto_artesanal_id: pessoal.id });
        // Horas penduram no PRODUTO (D77), não na fabricação — e acompanham o produto.
        const horasPessoal: any = await GastoService.addHoras(criadorId, { horas: 2, produto_artesanal_id: pessoal.id }, null);
        await ProducaoGrupoService.compartilhar('produto_artesanal', pessoal.id, criadorId, grupoId);
        expect((await prisma.produtoArtesanal.findUnique({ where: { id: pessoal.id }, select: { grupo_id: true } }))?.grupo_id).toBe(grupoId);
        expect((await prisma.atividade.findUnique({ where: { id: fabPessoal.id }, select: { grupo_id: true } }))?.grupo_id).toBe(grupoId);
        expect((await prisma.trabalhoRegistro.findUnique({ where: { id: horasPessoal.id }, select: { grupo_id: true } }))?.grupo_id).toBe(grupoId);
        expect((await ProdutoArtesanalService.listMine(criadorId)).map((x: any) => x.id)).not.toContain(pessoal.id);

        // Excluídos também seguem a lente.
        await ProdutoArtesanalService.remove(pessoal.id, membroGerenciarId); // gestor do grupo pode
        expect((await ProdutoArtesanalService.listDeleted(criadorId, grupoId)).map((x: any) => x.id)).toContain(pessoal.id);
        expect((await ProdutoArtesanalService.listDeleted(criadorId)).map((x: any) => x.id)).not.toContain(pessoal.id);
    });
});

describe('lens produção — visibilidade em dois degraus', () => {
    it('public abre para qualquer um (deslogado incluso); private fica na lente', async () => {
        const atividade: any = await AtividadeService.create(criadorId, {
            tipo: 'producao',
        }, grupoId);
        // Privada: estranho e visitante deslogado não abrem.
        await expect(AtividadeService.getById(atividade.id, estranhoId)).rejects.toThrow();
        await expect(AtividadeService.getById(atividade.id, null)).rejects.toThrow();

        const res = await AtividadeService.setVisibility(atividade.id, criadorId, 'public');
        expect(res).toEqual({ visibility: 'public', public: true });
        // Pública: é o degrau que autoriza a proveniência no Mercado — abre
        // para usuário sem vínculo e para o visitante deslogado.
        expect((await AtividadeService.getById(atividade.id, estranhoId)).id).toBe(atividade.id);
        expect((await AtividadeService.getById(atividade.id, null)).id).toBe(atividade.id);
    });

    it('o legado super_public é normalizado para public; valor inventado é recusado', async () => {
        const atividade: any = await AtividadeService.create(criadorId, {
            tipo: 'producao',
        });
        const res = await AtividadeService.setVisibility(atividade.id, criadorId, 'super_public');
        expect(res.visibility).toBe('public');
        await expect(AtividadeService.setVisibility(atividade.id, criadorId, 'amigos'))
            .rejects.toThrow(/inválida/);
    });
});

describe('lens approval flow — anúncios do grupo', () => {
    it('gerenciar does NOT imply aprovar (separation of duties); an aprovar grant does', async () => {
        await grant(membroGerenciarId, 'produtos', 'gerenciar');
        expect(await GrupoAuthService.hasGrupoGrant(membroGerenciarId, grupoId, 'produtos', 'aprovar')).toBe(false);
        const aprovadorId = await makeUser('aprovador');
        try {
            await grant(aprovadorId, 'produtos', 'aprovar');
            expect(await GrupoAuthService.hasGrupoGrant(aprovadorId, grupoId, 'produtos', 'aprovar')).toBe(true);
        } finally {
            await prisma.grupoUsuarioFuncionalidadeAcesso.deleteMany({ where: { grupo_id: grupoId, usuario_id: aprovadorId } });
            await prisma.usuario.deleteMany({ where: { id: aprovadorId } });
        }
    });

    it('a group listing starts pending: hidden from the shelf and storefront until approved', async () => {
        const criado = await ProdutoVendaService.create(membroGerenciarId, {
            titulo: 'Cesta da Associação',
            unidades_tipo: [{ unidade: 'un', quantidade_por_unidade: 1, preco: 12, quantidade_inicial: 4 }],
        } as any, grupoId) as any;

        // Pending: in the approval queue, not on the shelf, not in the storefront.
        const fila = await ProdutoVendaService.listPendentesAprovacao(criadorId, grupoId);
        expect(fila.some((p: any) => p.id === criado.id)).toBe(true);
        const shelf = await ProdutoVendaService.listMine(criadorId, grupoId);
        expect(shelf.some((p: any) => p.id === criado.id)).toBe(false);
        const loja = await ProdutoVendaService.search({});
        expect(loja.items.some((p: any) => p.id === criado.id)).toBe(false);

        // Approve (creator passes the aprovar gate) → visible everywhere.
        await ProdutoVendaService.aprovar(criadorId, grupoId, criado.id);
        const shelfDepois = await ProdutoVendaService.listMine(criadorId, grupoId);
        expect(shelfDepois.some((p: any) => p.id === criado.id)).toBe(true);
        const lojaDepois = await ProdutoVendaService.search({});
        expect(lojaDepois.items.some((p: any) => p.id === criado.id)).toBe(true);

        // Historico carries created + approved, each with its human.
        const hist = await ProdutoVendaService.historico(membroGerenciarId, criado.id, null) as any[];
        const tipos = hist.map((e) => e.tipo);
        expect(tipos).toContain('criado');
        expect(tipos).toContain('aprovado');
        const aprovadoEv = hist.find((e) => e.tipo === 'aprovado');
        expect(aprovadoEv.usuario?.id).toBe(criadorId);
    });

    it('grupoId filters the shelf to one grupo — the profile under the lens lists by id, with or without @', async () => {
        // Perfil do grupo (GrupoPerfil) carrega a prateleira por id, porque o
        // grupo pode ainda não ter definido o @ (grupoSlug não serviria).
        const criado = await ProdutoVendaService.create(membroGerenciarId, {
            titulo: 'Farinha do Perfil',
            unidades_tipo: [{ unidade: 'kg', quantidade_por_unidade: 1, preco: 10, quantidade_inicial: 3 }],
        } as any, grupoId) as any;
        await ProdutoVendaService.aprovar(criadorId, grupoId, criado.id);

        const doGrupo = await ProdutoVendaService.search({ grupoId });
        expect(doGrupo.items.some((p: any) => p.id === criado.id)).toBe(true);
        expect(doGrupo.items.every((p: any) => p.grupo_vendedor?.id === grupoId)).toBe(true);

        // Outro id → nada do grupo aparece.
        const outro = await ProdutoVendaService.search({ grupoId: '00000000-0000-0000-0000-000000000000' });
        expect(outro.items.length).toBe(0);
    });

    it('reprovar takes the listing off the queue and notifies whoever submitted it', async () => {
        const criado = await ProdutoVendaService.create(membroGerenciarId, {
            titulo: 'Geleia sem rótulo',
            unidades_tipo: [{ unidade: 'un', quantidade_por_unidade: 1, preco: 9, quantidade_inicial: 2 }],
        } as any, grupoId) as any;

        expect((await ProdutoVendaService.listPendentesAprovacao(criadorId, grupoId))
            .some((p: any) => p.id === criado.id)).toBe(true);

        await ProdutoVendaService.reprovar(criadorId, grupoId, criado.id, 'Falta o rótulo com ingredientes.');

        // Off the queue — the whole point, so it stops sitting there forever.
        expect((await ProdutoVendaService.listPendentesAprovacao(criadorId, grupoId))
            .some((p: any) => p.id === criado.id)).toBe(false);
        // Still not on the shelf or in the storefront: rejection withholds the
        // grupo's endorsement, it does not publish anything.
        expect((await ProdutoVendaService.listMine(criadorId, grupoId))
            .some((p: any) => p.id === criado.id)).toBe(false);
        expect((await ProdutoVendaService.search({})).items
            .some((p: any) => p.id === criado.id)).toBe(false);

        // The submitter — not the approver — gets told, with the motivo as body.
        const notif = await prisma.notificacao.findFirst({
            where: { usuario_id: membroGerenciarId, tipo: 'anuncio_reprovado', ref_id: criado.id },
            select: { corpo: true, created_by: true },
        });
        expect(notif).not.toBeNull();
        expect(notif!.corpo).toContain('Falta o rótulo com ingredientes.');
        expect(notif!.created_by).toBe(criadorId);

        // Audit trail records it alongside 'criado'.
        const hist = await ProdutoVendaService.historico(membroGerenciarId, criado.id, null) as any[];
        expect(hist.map((e) => e.tipo)).toContain('reprovado');

        // Rejecting twice is refused — the second approver sees it is decided.
        await expect(ProdutoVendaService.reprovar(criadorId, grupoId, criado.id))
            .rejects.toThrow();
    });

    it('editing a reprovado listing sends it back to the queue', async () => {
        const criado = await ProdutoVendaService.create(membroGerenciarId, {
            titulo: 'Doce de leite',
            unidades_tipo: [{ unidade: 'un', quantidade_por_unidade: 1, preco: 11, quantidade_inicial: 3 }],
        } as any, grupoId) as any;
        await ProdutoVendaService.reprovar(criadorId, grupoId, criado.id, 'Foto ilegível.');
        expect((await ProdutoVendaService.listPendentesAprovacao(criadorId, grupoId))
            .some((p: any) => p.id === criado.id)).toBe(false);

        // Fixing what was wrong is the seller's route back — an edit clears the
        // rejection stamp exactly as it clears an approval.
        await ProdutoVendaService.update(criado.id, membroGerenciarId, { titulo: 'Doce de leite artesanal' });

        expect((await ProdutoVendaService.listPendentesAprovacao(criadorId, grupoId))
            .some((p: any) => p.id === criado.id)).toBe(true);
    });

    it('group listings stay out of the personal shelf; personal ones out of the grupo queue', async () => {
        const pessoal = await ProdutoVendaService.create(membroGerenciarId, {
            titulo: 'Ovos do quintal',
            unidades_tipo: [{ unidade: 'dz', quantidade_por_unidade: 1, preco: 15, quantidade_inicial: 2 }],
        } as any) as any;
        const pessoalShelf = await ProdutoVendaService.listMine(membroGerenciarId);
        expect(pessoalShelf.some((p: any) => p.id === pessoal.id)).toBe(true);
        const fila = await ProdutoVendaService.listPendentesAprovacao(criadorId, grupoId);
        expect(fila.some((p: any) => p.id === pessoal.id)).toBe(false);
    });
});

describe('hasGrupoGrant — direct checks', () => {
    it('reflects the grant matrix without the middleware wrapper', async () => {
        expect(await GrupoAuthService.hasGrupoGrant(membroVisualizarId, grupoId, 'financeiro', 'visualizar')).toBe(true);
        expect(await GrupoAuthService.hasGrupoGrant(membroVisualizarId, grupoId, 'financeiro', 'gerenciar')).toBe(false);
        expect(await GrupoAuthService.hasGrupoGrant(membroGerenciarId, grupoId, 'financeiro', 'gerenciar')).toBe(true);
        expect(await GrupoAuthService.hasGrupoGrant(estranhoId, grupoId, 'financeiro', 'visualizar')).toBe(false);
        expect(await GrupoAuthService.hasGrupoGrant(criadorId, grupoId, 'producao', 'gerenciar')).toBe(true);
    });
});

// ── Aba Entregas: grants por método + hand-off delegado ─────────────────────
// A pessoa da entrega recebe `entrega_<metodo> / entregar` e com isso pode
// dar baixa (marcar entregue) nos pedidos DO SEU método — sem enxergar nem
// tocar o resto do workflow do vendedor. `gerenciar` num método implica
// entregar e libera o histórico (quem entregou o quê + total a receber).
describe('lens entregas — hand-off por grant de método', () => {
    let entregadorLocalId: string;      // entrega_local / entregar
    let entregadorCorreiosId: string;   // entrega_correios / entregar
    let gerenteEntregasId: string;      // entrega_retirada / gerenciar
    let compradorId: string;
    let listingId: string;
    let tipoId: string;

    beforeAll(async () => {
        entregadorLocalId = await makeUser('entregador-local');
        entregadorCorreiosId = await makeUser('entregador-correios');
        gerenteEntregasId = await makeUser('gerente-entregas');
        compradorId = await makeUser('comprador-entrega');
        for (const uid of [entregadorLocalId, entregadorCorreiosId, gerenteEntregasId]) await aprovarIdentidade(uid);
        await grant(entregadorLocalId, 'entrega_local', 'entregar');
        await grant(entregadorCorreiosId, 'entrega_correios', 'entregar');
        await grant(gerenteEntregasId, 'entrega_retirada', 'gerenciar');
        // Um anúncio grupo-branded aprovado para as compras referenciarem.
        const criado = await ProdutoVendaService.create(membroGerenciarId, {
            titulo: 'Farinha da Associação',
            unidades_tipo: [{ unidade: 'kg', quantidade_por_unidade: 1, preco: 12, quantidade_inicial: 10 }],
        } as any, grupoId) as any;
        await ProdutoVendaService.aprovar(criadorId, grupoId, criado.id);
        listingId = criado.id;
        tipoId = criado.variantes[0].id;
    });

    afterAll(async () => {
        const ids = [entregadorLocalId, entregadorCorreiosId, gerenteEntregasId, compradorId];
        await prisma.compra.deleteMany({ where: { usuario_comprador_id: compradorId } }).catch(() => {});
        await prisma.grupoUsuarioFuncionalidadeAcesso.deleteMany({ where: { usuario_id: { in: ids } } }).catch(() => {});
        await prisma.notificacao.deleteMany({ where: { usuario_id: { in: ids } } }).catch(() => {});
        await prisma.usuario.deleteMany({ where: { id: { in: ids } } }).catch(() => {});
    });

    /** Compra grupo-branded já paga, pronta para o hand-off. Inserida direto
     *  (o caminho PIX completo já é coberto pela suíte do marketplace). */
    async function compraGrupoPaga(freteMetodo: string, freteValor: number) {
        return prisma.compra.create({
            data: {
                usuario_comprador_id: compradorId,
                grupo_vendedor_id: grupoId,
                status: 'pago',
                paid_at: new Date(),
                total_amount: 12 + freteValor,
                frete_metodo: freteMetodo,
                frete_valor: freteValor,
                frete_servico: freteMetodo,
                itens: {
                    create: [{
                        post_id: listingId,
                        tipo: { connect: { id: tipoId } },
                        quantidade: 1,
                        preco_unitario_snapshot: 12,
                        quantidade_por_unidade_snapshot: 1,
                        titulo_snapshot: 'Farinha da Associação',
                    }],
                },
            },
            select: { id: true },
        });
    }

    it('gerenciar num método implica entregar; entregar não implica gerenciar', async () => {
        expect(await GrupoAuthService.hasGrupoGrant(gerenteEntregasId, grupoId, 'entrega_retirada', 'entregar')).toBe(true);
        expect(await GrupoAuthService.hasGrupoGrant(entregadorLocalId, grupoId, 'entrega_local', 'entregar')).toBe(true);
        expect(await GrupoAuthService.hasGrupoGrant(entregadorLocalId, grupoId, 'entrega_local', 'gerenciar')).toBe(false);
        // O grant é por método: entregar local não compra correios.
        expect(await GrupoAuthService.hasGrupoGrant(entregadorLocalId, grupoId, 'entrega_correios', 'entregar')).toBe(false);
    });

    it('resolveGrupoContextoEntregas: qualquer método libera a fila; o histórico exige gerenciar', async () => {
        expect(await resolveGrupoContextoEntregas(reqWith(), entregadorLocalId, 'entregar')).toBeNull();
        expect(await resolveGrupoContextoEntregas(reqWith(grupoId), entregadorLocalId, 'entregar')).toBe(grupoId);
        await expect(resolveGrupoContextoEntregas(reqWith(grupoId), entregadorLocalId, 'gerenciar')).rejects.toThrow();
        expect(await resolveGrupoContextoEntregas(reqWith(grupoId), gerenteEntregasId, 'gerenciar')).toBe(grupoId);
        await expect(resolveGrupoContextoEntregas(reqWith(grupoId), estranhoId, 'entregar')).rejects.toThrow();
        // produtos/gerenciar já pode marcar entregue hoje (isSellerParty) — a
        // fila e o histórico acompanham.
        expect(await resolveGrupoContextoEntregas(reqWith(grupoId), membroGerenciarId, 'gerenciar')).toBe(grupoId);
    });

    it('o titular do grant do método dá baixa; o de outro método é recusado', async () => {
        const compra = await compraGrupoPaga('local', 8);
        // Correios-only tenta a entrega local → recusado.
        await expect(CompraService.marcarEntregue(compra.id, entregadorCorreiosId)).rejects.toThrow();
        // O entregador local dá baixa, e o evento registra QUEM entregou.
        const entregue = await CompraService.marcarEntregue(compra.id, entregadorLocalId);
        expect(entregue.status).toBe('entregue');
        const ev = await prisma.compraStatusEvento.findFirst({
            where: { compra_id: compra.id, acao: 'entregar' },
            select: { ator_id: true },
        });
        expect(ev?.ator_id).toBe(entregadorLocalId);
        // Os demais passos do workflow continuam fechados para o entregador.
        const outra = await compraGrupoPaga('local', 8);
        await expect(CompraService.marcarSeparado(outra.id, entregadorLocalId)).rejects.toThrow();
    });

    it('2026-12-20: a postagem manda e-mail a quem comprou com os dados do pedido, o código e o link de rastreio', async () => {
        process.env.EMAIL_VERIFY_SECRET = process.env.EMAIL_VERIFY_SECRET || 'segredo-de-teste';
        const send = jest.spyOn(emailService, 'sendPedidoPostadoEmail').mockResolvedValue(undefined);
        try {
            const c = await compraGrupoPaga('correios', 20);
            // Sem código ainda (etiqueta do Melhor Envio): nada sai.
            expect(await CompraEmailPostagem.avisar(c.id)).toBe(0);
            expect(send).not.toHaveBeenCalled();

            await prisma.compra.update({ where: { id: c.id }, data: { frete_rastreio: 'AA123456789BR' } });
            expect(await CompraEmailPostagem.avisar(c.id)).toBe(1);
            const [to, p] = send.mock.calls[0] as any[];
            expect(to).toMatch(/comprador-entrega/);
            expect(p.rastreio).toBe('AA123456789BR');
            expect(p.linkRastreio).toBe('https://rastreamento.correios.com.br/app/index.php?objetos=AA123456789BR');
            expect(p.itens).toEqual([{ titulo: 'Farinha da Associação', quantidade: 1, rotulo: null, subtotal: 12 }]);
            expect(p.frete).toBe(20);
            expect(p.total).toBe(32);
            expect(p.url).toMatch(new RegExp(`/mercado\\?compra=${c.id}$`));
            expect(p.descadastroUrl).toMatch(/\/avisos\/descadastrar\?token=/);

            // Quem se descadastrou da categoria não recebe; pedido que não é de despacho também não.
            await EmailAvisoService.definir(compradorId, 'postagem', false);
            expect(await CompraEmailPostagem.avisar(c.id)).toBe(0);
            await EmailAvisoService.definir(compradorId, 'postagem', true);
            const local = await compraGrupoPaga('local', 6);
            expect(await CompraEmailPostagem.avisar(local.id)).toBe(0);
            expect(send).toHaveBeenCalledTimes(1);
        } finally { send.mockRestore(); }
    });

    it('2026-12-20: a varredura acha o código dos pedidos postados com etiqueta, grava e manda o e-mail uma vez só', async () => {
        process.env.EMAIL_VERIFY_SECRET = process.env.EMAIL_VERIFY_SECRET || 'segredo-de-teste';
        const send = jest.spyOn(emailService, 'sendPedidoPostadoEmail').mockResolvedValue(undefined);
        const rastrear = jest.spyOn(MelhorEnvioService, 'rastrear');
        const O = { sem: randomUUID(), com: randomUUID(), antiga: randomUUID(), quebrada: randomUUID() };
        const postado = async (ordem: string, diasAtras: number) => {
            const c = await compraGrupoPaga('correios', 20);
            await prisma.compra.update({ where: { id: c.id }, data: { status: 'entregue', frete_me_ordem_id: ordem } });
            await prisma.compraStatusEvento.create({ data: { compra_id: c.id, de_status: 'pago', para_status: 'entregue', acao: 'entregar', ator_id: criadorId, criado_em: new Date(Date.now() - diasAtras * 86400000) } });
            return c;
        };
        try {
            const semCodigo = await postado(O.sem, 1);
            const comCodigo = await postado(O.com, 2);
            const antigo = await postado(O.antiga, 40);
            const quebrado = await postado(O.quebrada, 1);
            rastrear.mockImplementation(async (_dono: any, ordem: string) => {
                if (ordem === O.quebrada) throw new Error('Melhor Envio fora do ar');
                return ordem === O.com ? { status: 'posted', rastreio: 'ME123456789BR' } : { status: 'released', rastreio: null };
            });
            const r = await CompraService.buscarRastreiosPendentes();
            expect(r.encontrados).toBe(1);
            const ordens = rastrear.mock.calls.map((c) => c[1]);
            expect(ordens).toEqual(expect.arrayContaining([O.sem, O.com, O.quebrada]));
            // Postado há mais de 15 dias: a varredura desiste.
            expect(ordens).not.toContain(O.antiga);
            const gravado = await prisma.compra.findUnique({ where: { id: comCodigo.id }, select: { frete_rastreio: true, frete_me_status: true } });
            expect(gravado).toEqual({ frete_rastreio: 'ME123456789BR', frete_me_status: 'posted' });
            expect((await prisma.compra.findUnique({ where: { id: semCodigo.id }, select: { frete_rastreio: true } }))?.frete_rastreio).toBeNull();
            expect(send).toHaveBeenCalledTimes(1);
            const [, p] = send.mock.calls[0] as any[];
            expect(p.rastreio).toBe('ME123456789BR');
            // Segunda rodada: o pedido já tem código, não é consultado nem avisado de novo.
            rastrear.mockClear();
            expect((await CompraService.buscarRastreiosPendentes()).encontrados).toBe(0);
            expect(rastrear.mock.calls.map((c) => c[1])).not.toContain(O.com);
            expect(send).toHaveBeenCalledTimes(1);
            await prisma.compra.deleteMany({ where: { id: { in: [semCodigo.id, comCodigo.id, antigo.id, quebrado.id] } } });
        } finally { send.mockRestore(); rastrear.mockRestore(); }
    });

    it('a fila lista pendentes por método e o histórico credita o entregador', async () => {
        const local = await compraGrupoPaga('local', 6);
        const retirada = await compraGrupoPaga('retirada', 0);

        const fila = await CompraService.listEntregas(criadorId, grupoId);
        const ids = fila.map((e) => e.id);
        expect(ids).toContain(local.id);
        expect(ids).toContain(retirada.id);
        // Filtro por método.
        const soLocal = await CompraService.listEntregas(criadorId, grupoId, 'local');
        expect(soLocal.some((e) => e.id === local.id)).toBe(true);
        expect(soLocal.some((e) => e.id === retirada.id)).toBe(false);
        // Enxuta: comprador + endereço, sem pagamento/auditoria.
        expect(fila.find((e) => e.id === local.id)?.comprador?.id).toBe(compradorId);
        // Reembolsar pela fila (2026-12-20): quem gerencia os anúncios do
        // grupo pode; quem só entrega vê a fila sem essa permissão.
        expect(fila.find((e) => e.id === local.id)?.pode_reembolsar).toBe(true);
        const filaDeQuemEntrega = await CompraService.listEntregas(entregadorLocalId, grupoId);
        expect(filaDeQuemEntrega.find((e) => e.id === local.id)?.pode_reembolsar).toBe(false);

        await CompraService.marcarEntregue(local.id, entregadorLocalId);
        const hist = await CompraService.historicoEntregas(criadorId, grupoId);
        const entrega = hist.entregas.find((e) => e.id === local.id);
        expect(entrega?.entregador?.id).toBe(entregadorLocalId);
        // Sai da fila depois da baixa.
        expect((await CompraService.listEntregas(criadorId, grupoId)).some((e) => e.id === local.id)).toBe(false);
        // Só o frete da entrega na cidade conta como "a receber" do entregador.
        const resumo = hist.entregadores.find((r) => (r.entregador as any)?.id === entregadorLocalId);
        expect(resumo).toBeDefined();
        expect(resumo!.a_receber).toBeGreaterThanOrEqual(6);
        expect(resumo!.por_metodo.local).toBeGreaterThanOrEqual(1);
    });
});

describe('lens finanças — grupo lançamentos are managed by financeiro/gerenciar, not by author', () => {
    it('the treasurer edits/removes/restores a co-member\'s grupo entry; a visualizar-only member cannot', async () => {
        // Author = criador (passes everything); treasurer = membroGerenciar
        // (financeiro/gerenciar); membroVisualizar has financeiro/visualizar.
        const criado = await GastoService.addAtividade(criadorId, {
            tipo: 'gasto', nome: 'gelo da barraca', valor: 12, data_atividade: null,
        }, grupoId) as any;

        await expect(GastoService.updateAtividade(membroVisualizarId, criado.id, { nome: 'x' })).rejects.toThrow();
        const editado = await GastoService.updateAtividade(membroGerenciarId, criado.id, { nome: 'gelo da barraca (2 sacos)' }) as any;
        expect(editado.nome).toBe('gelo da barraca (2 sacos)');

        await expect(GastoService.removeAtividade(membroVisualizarId, criado.id)).rejects.toThrow();
        await GastoService.removeAtividade(membroGerenciarId, criado.id);
        await expect(GastoService.restoreAtividade(membroVisualizarId, criado.id)).rejects.toThrow();
        const restaurado = await GastoService.restoreAtividade(membroGerenciarId, criado.id) as any;
        expect(restaurado.id).toBe(criado.id);
    });

    it('a personal entry stays author-only, and a stranger never touches a grupo entry', async () => {
        const pessoal = await GastoService.addAtividade(membroGerenciarId, {
            tipo: 'gasto', nome: 'só meu', valor: 3, data_atividade: null,
        }) as any;
        await expect(GastoService.updateAtividade(criadorId, pessoal.id, { nome: 'x' })).rejects.toThrow();
        const doGrupo = await GastoService.addAtividade(criadorId, {
            tipo: 'gasto', nome: 'do grupo', valor: 3, data_atividade: null,
        }, grupoId) as any;
        await expect(GastoService.updateAtividade(estranhoId, doGrupo.id, { nome: 'x' })).rejects.toThrow();
    });
});

describe('grupo profile — money-side gates', () => {
    it('setComissao is a financeiro/gerenciar decision (creator passes; visualizar and strangers do not)', async () => {
        await expect(GrupoService.setComissao(grupoId, membroVisualizarId, 10)).rejects.toThrow(/finanças/);
        await expect(GrupoService.setComissao(grupoId, estranhoId, 10)).rejects.toThrow();
        const r = await GrupoService.setComissao(grupoId, membroGerenciarId, 12.5) as any;
        expect(r.percentual_grupo).toBe(12.5);
        const r2 = await GrupoService.setComissao(grupoId, criadorId, 10) as any;
        expect(r2.percentual_grupo).toBe(10);
    });

    it('getById hides Pix/CNPJ from members without financeiro, keeps the split visible', async () => {
        await GrupoService.update(grupoId, criadorId, { pix_key: '11999990000', pix_key_type: 'telefone' } as any);
        // A plantas-only member: sees the grupo, not its bank details.
        const plantasOnly = await makeUser('plantas-only');
        try {
            await grant(plantasOnly, 'producao', 'visualizar');
            const semFin = await GrupoService.getById(grupoId, plantasOnly) as any;
            expect(semFin.pode_ver_financeiro).toBe(false);
            expect(semFin.pix_key).toBeNull();
            expect(semFin.cnpj).toBeNull();
            expect(typeof semFin.comissao_percent).toBe('number');
            const comFin = await GrupoService.getById(grupoId, membroVisualizarId) as any;
            expect(comFin.pode_ver_financeiro).toBe(true);
            expect(comFin.pix_key).toBe('+5511999990000'); // 2026-10-26: telefone é salvo com +55 (utils/chavePix.ts)
            const dono = await GrupoService.getById(grupoId, criadorId) as any;
            expect(dono.is_creator).toBe(true);
            expect(comFin.is_creator).toBe(false);
        } finally {
            await prisma.grupoUsuarioFuncionalidadeAcesso.deleteMany({ where: { grupo_id: grupoId, usuario_id: plantasOnly } });
            await prisma.usuario.deleteMany({ where: { id: plantasOnly } });
        }
    });

    it('vendedor-autorização status is members-only', async () => {
        await expect(GrupoVendedorAutorizacaoService.statusDoGrupo(grupoId, estranhoId)).rejects.toThrow();
        const st = await GrupoVendedorAutorizacaoService.statusDoGrupo(grupoId, membroVisualizarId);
        expect(st.pode_solicitar).toBe(false);
        const stDono = await GrupoVendedorAutorizacaoService.statusDoGrupo(grupoId, criadorId);
        expect(stDono.pode_solicitar).toBe(true);
    });
});

describe('approval flow — notifications in both directions', () => {
    it('a new grupo listing notifies approvers (not the submitter); approval notifies the submitter', async () => {
        const aprovadorId = await makeUser('notif-aprovador');
        try {
            await grant(aprovadorId, 'produtos', 'aprovar');
            const quem = await GrupoAuthService.usuariosComGrant(grupoId, 'produtos', 'aprovar');
            expect(quem).toEqual(expect.arrayContaining([criadorId, aprovadorId]));
            expect(quem).not.toContain(membroVisualizarId);

            const before = await prisma.notificacao.count({ where: { tipo: 'anuncio_aguardando_aprovacao' } });
            const criado = await ProdutoVendaService.create(membroGerenciarId, {
                titulo: 'Queijo da Associação',
                unidades_tipo: [{ unidade: 'un', quantidade_por_unidade: 1, preco: 20, quantidade_inicial: 2 }],
            } as any, grupoId) as any;
            const avisos = await prisma.notificacao.findMany({
                where: { tipo: 'anuncio_aguardando_aprovacao', ref_id: criado.id },
                select: { usuario_id: true },
            });
            expect(avisos.length).toBeGreaterThanOrEqual(2);
            const destinos = avisos.map((a) => a.usuario_id);
            expect(destinos).toEqual(expect.arrayContaining([criadorId, aprovadorId]));
            expect(destinos).not.toContain(membroGerenciarId);
            expect(await prisma.notificacao.count({ where: { tipo: 'anuncio_aguardando_aprovacao' } })).toBeGreaterThan(before);

            await ProdutoVendaService.aprovar(aprovadorId, grupoId, criado.id);
            const ok = await prisma.notificacao.findMany({ where: { tipo: 'anuncio_aprovado', ref_id: criado.id } });
            expect(ok.map((n) => n.usuario_id)).toEqual([membroGerenciarId]);
        } finally {
            await prisma.notificacao.deleteMany({ where: { usuario_id: aprovadorId } });
            await prisma.grupoUsuarioFuncionalidadeAcesso.deleteMany({ where: { grupo_id: grupoId, usuario_id: aprovadorId } });
            await prisma.usuario.deleteMany({ where: { id: aprovadorId } });
        }
    });
});

describe('lens produção/finanças — responsável (D42: "de quem é", pessoa do grupo)', () => {
    let cidaId: string;
    let outroGrupoId: string;
    let pessoaDeOutroId: string;

    beforeAll(async () => {
        const cida = await GrupoPessoaService.criar(grupoId, criadorId, { nome: 'Dona Cida' });
        await GrupoPessoaService.garantirParaMembros(grupoId);
        await prisma.grupoPessoa.updateMany({ where: { grupo_id: grupoId }, data: { produtora_autorizada: true } }); // 2026-10-26: anúncio só com produtora marcada
        cidaId = cida.id;
        outroGrupoId = (await GrupoService.create(estranhoId, { nome: 'Outro Grupo Lente', repasse_ciclo: 'semanal', repasse_dia: 5 })).id;
        pessoaDeOutroId = (await GrupoPessoaService.criar(outroGrupoId, estranhoId, { nome: 'Pessoa do Outro' })).id;
    });

    afterAll(async () => {
        await prisma.grupoPessoa.deleteMany({ where: { grupo_id: outroGrupoId } }).catch(() => {});
        await prisma.grupoNome.deleteMany({ where: { grupo_id: outroGrupoId } }).catch(() => {});
        await prisma.grupo.deleteMany({ where: { id: outroGrupoId } }).catch(() => {});
    });

    it('resolverResponsavel: pessoa do grupo passa; de outro grupo ou sem lente falha', async () => {
        await expect(GrupoPessoaService.resolverResponsavel(grupoId, cidaId)).resolves.toBe(cidaId);
        await expect(GrupoPessoaService.resolverResponsavel(grupoId, pessoaDeOutroId)).rejects.toThrow(/pessoa deste grupo/);
        await expect(GrupoPessoaService.resolverResponsavel(null, cidaId)).rejects.toThrow(/lente do grupo/);
    });

    it('planta do grupo nasce "de Dona Cida", com autoria humana; a lista da lente mostra o responsável', async () => {
        const planta: any = await ProdutoArtesanalService.create(criadorId, {
            grupo_id: grupoId, nome: 'Mandioca da Cida',
            responsavel_pessoa_id: await GrupoPessoaService.resolverResponsavel(grupoId, cidaId),
        } as any);
        expect(planta.responsavel?.id).toBe(cidaId);
        expect(planta.responsavel?.nome).toBe('Dona Cida');
        expect(planta.responsavel?.sem_conta).toBe(true);
        expect(planta.created_by).toBe(criadorId);
        const lista = await ProdutoArtesanalService.listForGrupo(grupoId);
        expect(lista.find((p: any) => p.id === planta.id)?.responsavel?.nome).toBe('Dona Cida');
        // Troca: só pela lente do grupo dono; null volta a "do grupo".
        await expect(ProdutoArtesanalService.setResponsavel(planta.id, criadorId, null, cidaId)).rejects.toThrow(/lente do grupo dono/);
        const semResp: any = await ProdutoArtesanalService.setResponsavel(planta.id, criadorId, grupoId, null);
        expect(semResp.responsavel).toBeNull();
        // Planta pessoal não tem responsável.
        const pessoal: any = await ProdutoArtesanalService.create(criadorId, { nome: 'Pé pessoal' });
        await expect(ProdutoArtesanalService.setResponsavel(pessoal.id, criadorId, null, cidaId)).rejects.toThrow(/produção do grupo/);
    });

    it('produto artesanal do grupo: responsável na criação, na lista e na troca', async () => {
        const pa: any = await ProdutoArtesanalService.create(criadorId, {
            grupo_id: grupoId, nome: 'Farinha da Cida', responsavel_pessoa_id: cidaId,
        } as any);
        expect((await ProdutoArtesanalService.listForGrupo(grupoId)).find((p: any) => p.id === pa.id)?.responsavel?.id).toBe(cidaId);
        const detalhe: any = await ProdutoArtesanalService.getById(pa.id, criadorId);
        expect(detalhe.responsavel?.nome).toBe('Dona Cida');
        const trocado: any = await ProdutoArtesanalService.setResponsavel(pa.id, criadorId, grupoId, null);
        expect(trocado.responsavel).toBeNull();
        await expect(ProdutoArtesanalService.setResponsavel(pa.id, criadorId, outroGrupoId, cidaId)).rejects.toThrow(/lente do grupo dono/);
    });

    it('anúncio do grupo herda o responsável da planta vinculada; valor explícito no body prevalece', async () => {
        const planta: any = await ProdutoArtesanalService.create(criadorId, {
            grupo_id: grupoId, nome: 'Mandioca herdada', responsavel_pessoa_id: cidaId,
        } as any);
        const colheita: any = await comFoto(await AtividadeService.create(criadorId, { tipo: 'producao', produto_artesanal_id: planta.id }, grupoId), criadorId);
        const herdado: any = await ProdutoVendaService.create(criadorId, {
            titulo: 'Farinha herdada',
            unidades_tipo: [{ unidade: 'kg', quantidade_por_unidade: 1, preco: 14, quantidade_inicial: 3 }],
            atividade_id: colheita.id,
        } as any, grupoId);
        const row = await prisma.produtoVenda.findUnique({ where: { id: herdado.id }, select: { responsavel_pessoa_id: true, usuario_vendedor_id: true } });
        expect(row?.responsavel_pessoa_id).toBe(cidaId);
        expect(row?.usuario_vendedor_id).toBe(criadorId);
        // null no body não é "do grupo": é automático — aqui a planta tem dona, então herda a Cida (2026-10-20).
        const explicito: any = await ProdutoVendaService.create(criadorId, {
            titulo: 'Farinha do grupo',
            unidades_tipo: [{ unidade: 'kg', quantidade_por_unidade: 1, preco: 14, quantidade_inicial: 3 }],
            atividade_id: colheita.id,
            responsavel_pessoa_id: null,
        } as any, grupoId);
        expect((await prisma.produtoVenda.findUnique({ where: { id: explicito.id }, select: { responsavel_pessoa_id: true } }))?.responsavel_pessoa_id).toBe(cidaId);
        // Sem produção com dona, é de quem anuncia — e limpar na edição volta para quem publicou.
        const criadorPessoaId = (await GrupoPessoaService.listar(grupoId, criadorId)).find((p: any) => p.usuario_id === criadorId)!.id;
        const semProducao: any = await ProdutoVendaService.create(criadorId, {
            titulo: 'Cesta sem produção',
            unidades_tipo: [{ unidade: 'kg', quantidade_por_unidade: 1, preco: 14, quantidade_inicial: 3 }],
        } as any, grupoId);
        expect((await prisma.produtoVenda.findUnique({ where: { id: semProducao.id }, select: { responsavel_pessoa_id: true } }))?.responsavel_pessoa_id).toBe(criadorPessoaId);
        await ProdutoVendaService.update(semProducao.id, criadorId, { responsavel_pessoa_id: cidaId } as any);
        await ProdutoVendaService.update(semProducao.id, criadorId, { responsavel_pessoa_id: null } as any);
        expect((await prisma.produtoVenda.findUnique({ where: { id: semProducao.id }, select: { responsavel_pessoa_id: true } }))?.responsavel_pessoa_id).toBe(criadorPessoaId);
        // Update troca; pessoa de outro grupo é recusada; a lista da lente traz o embed.
        await ProdutoVendaService.update(explicito.id, criadorId, { responsavel_pessoa_id: cidaId } as any);
        expect((await prisma.produtoVenda.findUnique({ where: { id: explicito.id }, select: { responsavel_pessoa_id: true } }))?.responsavel_pessoa_id).toBe(cidaId);
        await expect(ProdutoVendaService.update(explicito.id, criadorId, { responsavel_pessoa_id: pessoaDeOutroId } as any)).rejects.toThrow(/pessoa deste grupo/);
        const fila: any[] = await ProdutoVendaService.listPendentesAprovacao(criadorId, grupoId);
        expect(fila.find((p) => p.id === explicito.id)?.responsavel?.nome).toBe('Dona Cida');
        // Lixeira do grupo (2026-10-20): reprovado cai nela e "recuperar" devolve à fila;
        // excluído recuperado também volta pela fila (carimbo de aprovação zerado).
        await ProdutoVendaService.reprovar(criadorId, grupoId, explicito.id, 'foto ruim');
        expect((await ProdutoVendaService.listPendentesAprovacao(criadorId, grupoId)).some((p) => p.id === explicito.id)).toBe(false);
        const lixo = await ProdutoVendaService.listExcluidos(criadorId, grupoId);
        expect(lixo.find((x: any) => x.id === explicito.id)).toMatchObject({ motivo_lixeira: 'reprovado', reprovado_motivo: 'foto ruim' });
        await ProdutoVendaService.restaurar(explicito.id, criadorId);
        expect((await ProdutoVendaService.listPendentesAprovacao(criadorId, grupoId)).some((p) => p.id === explicito.id)).toBe(true);
        expect((await ProdutoVendaService.listExcluidos(criadorId, grupoId)).some((x: any) => x.id === explicito.id)).toBe(false);
        await ProdutoVendaService.aprovar(criadorId, grupoId, explicito.id);
        await ProdutoVendaService.remove(explicito.id, criadorId);
        expect((await ProdutoVendaService.listExcluidos(criadorId, grupoId)).find((x: any) => x.id === explicito.id)?.motivo_lixeira).toBe('excluido');
        await ProdutoVendaService.restaurar(explicito.id, criadorId);
        const depois = await prisma.produtoVenda.findUnique({ where: { id: explicito.id }, select: { aprovado_em: true, excluido_em: true, ativo: true } });
        expect(depois).toMatchObject({ aprovado_em: null, excluido_em: null, ativo: false });
        expect((await ProdutoVendaService.listPendentesAprovacao(criadorId, grupoId)).some((p) => p.id === explicito.id)).toBe(true);
        // 2026-12-25: anúncio de grupo que estava na lixeira por falta de estoque
        // ou por reprovação e sai dela pela EDIÇÃO ("Recuperar" → "Salvar") deixa
        // a linha "recuperado" no histórico, como o excluído deixa pelo restaurar.
        const recuperados = async () => (await prisma.produtoEvento.findMany({ where: { produto_id: explicito.id, tipo: 'restaurado' }, orderBy: { created_at: 'asc' } })).map((e) => e.detalhe);
        expect(await recuperados()).toEqual([null]); // o restaurar do excluído, acima
        await ProdutoVendaService.aprovar(criadorId, grupoId, explicito.id);
        await prisma.produtoUnidade.deleteMany({ where: { tipo: { produto_id: explicito.id } } });
        expect((await ProdutoVendaService.listExcluidos(criadorId, grupoId)).find((x: any) => x.id === explicito.id)?.motivo_lixeira).toBe('esgotado');
        await ProdutoVendaService.update(explicito.id, criadorId, { titulo: 'Farinha do grupo, de volta' } as any);
        expect((await ProdutoVendaService.listExcluidos(criadorId, grupoId)).some((x: any) => x.id === explicito.id)).toBe(false);
        expect(await recuperados()).toEqual([null, 'estava sem estoque']);
        await ProdutoVendaService.reprovar(criadorId, grupoId, explicito.id, 'sem estoque');
        await ProdutoVendaService.update(explicito.id, criadorId, { descricao: 'corrigido' } as any);
        expect(await recuperados()).toEqual([null, 'estava sem estoque', 'estava reprovado']);
        // Anúncio pessoal com responsável é recusado.
        await expect(ProdutoVendaService.create(criadorId, {
            titulo: 'Pessoal com dona',
            unidades_tipo: [{ unidade: 'un', quantidade_por_unidade: 1, preco: 5, quantidade_inicial: 1 }],
            responsavel_pessoa_id: cidaId,
        } as any)).rejects.toThrow(/lente do grupo/);
    });

    it('lançamento e gasto de produção sob a lente guardam responsável e autor; sem lente recusam', async () => {
        const lanc: any = await GastoService.addAtividade(criadorId, {
            tipo: 'gasto', nome: 'Lenha da Cida', valor: 30, data_atividade: null, responsavel_pessoa_id: cidaId,
        }, grupoId);
        expect(lanc.responsavel?.id).toBe(cidaId);
        const row = await prisma.atividadeFinanceira.findUnique({ where: { id: lanc.id }, select: { created_by: true, responsavel_pessoa_id: true, grupo_id: true } });
        expect(row).toMatchObject({ created_by: criadorId, responsavel_pessoa_id: cidaId, grupo_id: grupoId });
        await expect(GastoService.addAtividade(criadorId, {
            tipo: 'gasto', nome: 'Pessoal com dona', valor: 1, data_atividade: null, responsavel_pessoa_id: cidaId,
        }, null)).rejects.toThrow(/lente do grupo/);
        // Update limpa; resumo do grupo traz o embed no item.
        const limpo: any = await GastoService.updateAtividade(criadorId, lanc.id, { responsavel_pessoa_id: null });
        expect(limpo.responsavel).toBeNull();
        await GastoService.updateAtividade(criadorId, lanc.id, { responsavel_pessoa_id: cidaId });
        const resumo: any = await GastoService.resumo(criadorId, {}, grupoId);
        const item = resumo.atividades.find((a: any) => a.id === lanc.id);
        expect(item?.responsavel?.nome).toBe('Dona Cida');
        // Gasto do card (D75: sem gasto por produção): na lente do grupo aceita a
        // pessoa; na pessoal, responsável é recusado.
        const paCida: any = await ProdutoArtesanalService.create(criadorId, { nome: 'Card da Cida', grupo_id: grupoId });
        const gasto: any = await GastoService.addAtividade(criadorId, { tipo: 'gasto', nome: 'Adubo da Cida', valor: 12, produto_artesanal_id: paCida.id, responsavel_pessoa_id: cidaId }, grupoId);
        expect((await prisma.atividadeFinanceira.findUnique({ where: { id: gasto.id }, select: { responsavel_pessoa_id: true } }))?.responsavel_pessoa_id).toBe(cidaId);
        await expect(GastoService.addAtividade(criadorId, { tipo: 'gasto', nome: 'x', valor: 1, categoria: 'Teste', responsavel_pessoa_id: cidaId })).rejects.toThrow(/lente do grupo/);
        const resumo2: any = await GastoService.resumo(criadorId, {}, grupoId);
        // D67: o gasto cai no card do anúncio que o produto abastece ou, sem
        // anúncio, na linha do produto. Procura o item onde estiver.
        const linha = resumo2.por_especie.find((e: any) => e.atividades.some((a: any) => a.id === gasto.id));
        const itemGasto = linha?.atividades.find((a: any) => a.id === gasto.id);
        expect(itemGasto?.responsavel?.nome).toBe('Dona Cida');
        // 2026-10-13: a linha lista seus donos (sem repetir), para a foto no
        // card — aqui a pessoa sem conta, só com o nome.
        expect(linha?.responsaveis).toEqual(expect.arrayContaining([expect.objectContaining({ id: cidaId, nome: 'Dona Cida', sem_conta: true, usuario: null })]));
    });

    it('a categoria avulsa lista os donos dos seus lançamentos; sem lançamento com dono, nada', async () => {
        const avulsa: any = await GastoService.createAtividadeAvulsa(criadorId, { nome: 'Feira da Cida' }, grupoId);
        await GastoService.addAtividade(criadorId, {
            tipo: 'gasto', nome: 'barraca', valor: 10, data_atividade: null, categoria: 'Feira da Cida', responsavel_pessoa_id: cidaId,
        }, grupoId);
        const resumo: any = await GastoService.resumo(criadorId, {}, grupoId);
        const cat = resumo.atividades_avulsas.find((a: any) => a.id === avulsa.id);
        expect(cat?.responsaveis.map((r: any) => r.nome)).toEqual(['Dona Cida']);
    });
});

// ── Dono nas finanças (2026-10-14) ───────────────────────────────────────────
// Três coisas: (1) a atividade avulsa tem "de quem é" próprio; (2) o resumo
// filtra por dono (pessoa / do grupo / eu), recortando por item e recalculando
// totais; (3) a porta do PRÓPRIO — membro sem grant financeiro lança e edita
// só o que é dele, em nome próprio (a face "Minhas finanças" da lente).
describe('lens finanças — dono: filtro "de quem é" e a porta do próprio (2026-10-14)', () => {
    let cidaId: string;
    let membroProprioId: string;
    let minhaPessoaId: string;
    let pa2Id: string;
    let pa3Id: string;
    const proprio = () => ({ pessoaIds: [minhaPessoaId] });

    beforeAll(async () => {
        const cida = await GrupoPessoaService.criar(grupoId, criadorId, { nome: 'Cida Dona' });
        cidaId = cida.id;
        // Membro com conta, SEM financeiro: só produção/visualizar (vira membro) + identidade.
        membroProprioId = await makeUser('membro-proprio');
        await aprovarIdentidade(membroProprioId);
        await grant(membroProprioId, 'producao', 'visualizar');
        await GrupoPessoaService.garantirParaMembros(grupoId);
        [minhaPessoaId] = await GrupoPessoaService.pessoaIdsDoUsuario(grupoId, membroProprioId);
        expect(minhaPessoaId).toBeTruthy();
        // 2026-11-05 (D85): sem espécie, os cards são produtos do grupo.
        pa2Id = (await ProdutoArtesanalService.create(criadorId, { nome: 'Roça da Cida', grupo_id: grupoId, responsavel_pessoa_id: cidaId } as any) as any).id;
        pa3Id = (await ProdutoArtesanalService.create(criadorId, { nome: 'Roça do membro', grupo_id: grupoId } as any) as any).id;
    });

    afterAll(async () => {
        await prisma.atividadeFinanceira.deleteMany({ where: { created_by: membroProprioId } }).catch(() => {});
        await prisma.atividadeAvulsa.deleteMany({ where: { grupo_id: grupoId } }).catch(() => {});
        await prisma.produtoArtesanal.deleteMany({ where: { created_by: membroProprioId } }).catch(() => {});
        await prisma.produtoArtesanal.deleteMany({ where: { id: { in: [pa2Id, pa3Id] } } }).catch(() => {});
        await prisma.grupoUsuarioFuncionalidadeAcesso.deleteMany({ where: { usuario_id: membroProprioId } }).catch(() => {});
        await prisma.grupoPessoa.deleteMany({ where: { usuario_id: membroProprioId } }).catch(() => {});
        await prisma.usuario.deleteMany({ where: { id: membroProprioId } }).catch(() => {});
    });

    it('resolveGrupoContextoFinanceiro: gestora passa como gestora; membro sem grant entra pela porta do próprio; estranho não entra', async () => {
        const { resolveGrupoContextoFinanceiro } = await import('../../src/middleware/grupoContexto');
        await expect(resolveGrupoContextoFinanceiro(reqWith(), criadorId, 'gerenciar')).resolves.toEqual({ grupoId: null, proprio: false, pessoaIds: [] });
        await expect(resolveGrupoContextoFinanceiro(reqWith(grupoId), membroGerenciarId, 'gerenciar')).resolves.toMatchObject({ grupoId, proprio: false });
        const prop = await resolveGrupoContextoFinanceiro(reqWith(grupoId), membroProprioId, 'gerenciar');
        expect(prop).toEqual({ grupoId, proprio: true, pessoaIds: [minhaPessoaId] });
        await expect(resolveGrupoContextoFinanceiro(reqWith(grupoId), estranhoId, 'visualizar')).rejects.toThrow(/não tem acesso/);
    });

    it('atividade avulsa do grupo tem "de quem é": nasce com dona, troca pela lente do grupo dono, pessoal não tem', async () => {
        const av: any = await GastoService.createAtividadeAvulsa(criadorId, { nome: 'Feira da Cida Dona', responsavel_pessoa_id: cidaId }, grupoId);
        expect(av.responsavel?.id).toBe(cidaId);
        // Criar de novo com o mesmo nome não muda a dona (find-or-create).
        const deNovo: any = await GastoService.createAtividadeAvulsa(criadorId, { nome: 'feira da cida dona', responsavel_pessoa_id: null }, grupoId);
        expect(deNovo.id).toBe(av.id);
        expect(deNovo.responsavel?.id).toBe(cidaId);
        await expect(GastoService.setResponsavelAvulsa(criadorId, av.id, null, cidaId)).rejects.toThrow(/lente do grupo dono/);
        // Quem só visualiza não troca.
        await expect(GastoService.setResponsavelAvulsa(membroVisualizarId, av.id, grupoId, null)).rejects.toThrow();
        const limpa: any = await GastoService.setResponsavelAvulsa(criadorId, av.id, grupoId, null);
        expect(limpa.responsavel).toBeNull();
        await GastoService.setResponsavelAvulsa(criadorId, av.id, grupoId, cidaId);
        const pessoal: any = await GastoService.createAtividadeAvulsa(criadorId, { nome: `Pessoal ${randomUUID().slice(0, 6)}` }, null);
        await expect(GastoService.setResponsavelAvulsa(criadorId, pessoal.id, null, cidaId)).rejects.toThrow(/atividade do grupo/);
        await expect(GastoService.createAtividadeAvulsa(criadorId, { nome: 'Com dona fora da lente', responsavel_pessoa_id: cidaId }, null)).rejects.toThrow(/lente do grupo/);
        // O resumo lista a dona da categoria mesmo sem lançamento.
        const resumo: any = await GastoService.resumo(criadorId, {}, grupoId);
        expect(resumo.atividades_avulsas.find((a: any) => a.id === av.id)?.responsaveis.map((r: any) => r.id)).toEqual([cidaId]);
    });

    it('filtro por dono recorta linhas e itens, recalcula totais e herda o dono da planta / atividade', async () => {
        // Cida: plantação da espécie 2, um gasto no card da espécie em nome dela
        // (D75: o gasto é do card, não da planta) e a categoria "Feira da Cida"
        // com um lançamento sem responsável (herda a dona da categoria).
        // 2026-11-05: a "plantação" da Cida é o produto dela, com uma produção pendurada (herda a dona).
        const ativCida: any = await AtividadeService.create(criadorId, { tipo: 'producao', produto_artesanal_id: pa2Id }, grupoId);
        await GastoService.addAtividade(criadorId, { tipo: 'gasto', nome: 'adubo da Cida', valor: 40, produto_artesanal_id: pa2Id, responsavel_pessoa_id: cidaId }, grupoId);
        await GastoService.addAtividade(criadorId, { tipo: 'ganho', nome: 'barraca', valor: 100, data_atividade: null, categoria: 'Feira da Cida Dona' }, grupoId);
        // Do grupo: categoria "Transporte" sem dona, com um lançamento sem responsável.
        await GastoService.addAtividade(criadorId, { tipo: 'gasto', nome: 'frete coletivo', valor: 7, data_atividade: null, categoria: 'Transporte' }, grupoId);

        const deCida: any = await GastoService.resumo(criadorId, { dono: cidaId }, grupoId);
        expect(deCida.dono).toBe(cidaId);
        const linhaCida = deCida.por_especie.find((e: any) => e.produto_artesanal_id === pa2Id);
        expect(linhaCida?.total).toBe(40);
        expect(linhaCida?.responsaveis.map((r: any) => r.id)).toEqual([cidaId]);
        expect(linhaCida?.atividades_producao).toEqual([expect.objectContaining({ id: ativCida.id, responsavel: expect.objectContaining({ id: cidaId }) })]);
        expect(deCida.atividades_avulsas.map((a: any) => a.nome)).toEqual(['Feira da Cida Dona']);
        expect(deCida.atividades.map((a: any) => a.nome)).toEqual(['barraca']);
        expect(deCida.total_earned).toBe(100);
        expect(deCida.total_geral).toBe(40);
        // Frete do grupo fica fora de qualquer filtro de dono.
        expect(deCida.frete.extrato).toEqual([]);

        const doGrupo: any = await GastoService.resumo(criadorId, { dono: 'grupo' }, grupoId);
        expect(doGrupo.atividades_avulsas.map((a: any) => a.nome)).toContain('Transporte');
        expect(doGrupo.atividades_avulsas.map((a: any) => a.nome)).not.toContain('Feira da Cida Dona');
        expect(doGrupo.por_especie.find((e: any) => e.produto_artesanal_id === pa2Id)).toBeUndefined();
        expect(doGrupo.atividades.map((a: any) => a.nome)).toContain('frete coletivo');
        expect(doGrupo.atividades.map((a: any) => a.nome)).not.toContain('barraca');

        // Sem filtro, tudo.
        const tudo: any = await GastoService.resumo(criadorId, {}, grupoId);
        expect(tudo.dono).toBeNull();
        expect(tudo.atividades.map((a: any) => a.nome)).toEqual(expect.arrayContaining(['barraca', 'frete coletivo']));
        // Pessoa de outro grupo é recusada; fora da lente o filtro é ignorado.
        await expect(GastoService.resumo(criadorId, { dono: randomUUID() }, grupoId)).rejects.toThrow(/pessoa deste grupo/);
        expect((await GastoService.resumo(criadorId, { dono: cidaId }, null) as any).dono).toBeNull();
    });

    it('próprio: o membro sem grant só lança no que é dele, em nome próprio — e só vê a própria fatia', async () => {
        // Nada é dele ainda: o produto 3 é do grupo (sem dona).
        await expect(GastoService.addAtividade(membroProprioId, { tipo: 'gasto', nome: 'x', valor: 1, data_atividade: null, produto_artesanal_id: pa3Id }, grupoId, proprio()))
            .rejects.toThrow(/não é seu/);
        // A gestora atribui o produto 3 a ele; a produção pendurada herda a dona.
        await ProdutoArtesanalService.setResponsavel(pa3Id, criadorId, grupoId, minhaPessoaId);
        const minhaAtiv: any = await AtividadeService.create(criadorId, { tipo: 'producao', produto_artesanal_id: pa3Id }, grupoId);
        const lanc: any = await GastoService.addAtividade(membroProprioId, { tipo: 'gasto', nome: 'semente minha', valor: 12, data_atividade: null, produto_artesanal_id: pa3Id }, grupoId, proprio());
        expect(lanc.responsavel?.id).toBe(minhaPessoaId);
        const row = await prisma.atividadeFinanceira.findUnique({ where: { id: lanc.id }, select: { created_by: true, grupo_id: true } });
        expect(row).toMatchObject({ created_by: membroProprioId, grupo_id: grupoId });
        // Em nome de outra pessoa, não.
        await expect(GastoService.addAtividade(membroProprioId, { tipo: 'gasto', nome: 'x', valor: 1, data_atividade: null, produto_artesanal_id: pa3Id, responsavel_pessoa_id: cidaId }, grupoId, proprio()))
            .rejects.toThrow(/só lança o que é seu/);
        // Na categoria da Cida, não; categoria nova nasce dele.
        await expect(GastoService.addAtividade(membroProprioId, { tipo: 'gasto', nome: 'x', valor: 1, data_atividade: null, categoria: 'Feira da Cida Dona' }, grupoId, proprio()))
            .rejects.toThrow(/não é sua/);
        const minhaAvulsa: any = await GastoService.createAtividadeAvulsa(membroProprioId, { nome: 'Minha feira' }, grupoId, proprio());
        expect(minhaAvulsa.responsavel?.id).toBe(minhaPessoaId);
        await GastoService.addAtividade(membroProprioId, { tipo: 'ganho', nome: 'vendi na feira', valor: 50, data_atividade: null, categoria: 'Minha feira' }, grupoId, proprio());
        // D75: gasto não se liga a produção (nem na face própria); fica no card.
        await expect(GastoService.addAtividade(membroProprioId, { tipo: 'gasto', nome: 'adubo na atividade', valor: 3, data_atividade: null, produto_artesanal_id: pa3Id, atividade_id: minhaAtiv.id }, grupoId, proprio()))
            .rejects.toThrow(/não se liga a uma produção/);
        await GastoService.addAtividade(membroProprioId, { tipo: 'gasto', nome: 'adubo no card', valor: 3, data_atividade: null, produto_artesanal_id: pa3Id }, grupoId, proprio());
        const alvos = await GastoService.listAlvos(membroProprioId, { produtoArtesanalId: pa3Id }, grupoId, proprio());
        expect(alvos.map((a) => a.id)).toEqual([minhaAtiv.id]);

        // A própria fatia: só a linha do produto 3 e a categoria dele.
        const minha: any = await GastoService.resumo(membroProprioId, { dono: 'eu' }, grupoId, proprio());
        expect(minha.dono).toBe('eu');
        expect(minha.por_especie.map((e: any) => e.produto_artesanal_id)).toEqual([pa3Id]);
        expect(minha.por_especie[0].total).toBe(15);
        expect(minha.atividades_avulsas.map((a: any) => a.nome)).toEqual(['Minha feira']);
        expect(minha.total_earned).toBe(50);
        // Pedir outro dono como próprio ainda devolve só o dele.
        const forcado: any = await GastoService.resumo(membroProprioId, { dono: cidaId }, grupoId, proprio());
        expect(forcado.dono).toBe('eu');

        // Edita e apaga o próprio; não repassa a outra pessoa; não toca no da Cida.
        const editado: any = await GastoService.updateAtividade(membroProprioId, lanc.id, { nome: 'semente minha (ed.)' });
        expect(editado.nome).toBe('semente minha (ed.)');
        await expect(GastoService.updateAtividade(membroProprioId, lanc.id, { responsavel_pessoa_id: cidaId })).rejects.toThrow(/só lança o que é seu/);
        await expect(GastoService.updateAtividade(membroProprioId, lanc.id, { responsavel_pessoa_id: null })).rejects.toThrow(/só lança o que é seu/);
        const daCida: any = await GastoService.addAtividade(criadorId, { tipo: 'gasto', nome: 'da cida', valor: 2, data_atividade: null, categoria: 'Feira da Cida Dona', responsavel_pessoa_id: cidaId }, grupoId);
        await expect(GastoService.updateAtividade(membroProprioId, daCida.id, { nome: 'x' })).rejects.toThrow();
        await GastoService.removeAtividade(membroProprioId, lanc.id);
        // Renomeia a própria categoria; a dona dela não troca pela porta do próprio.
        await GastoService.renameAtividadeAvulsa(membroProprioId, minhaAvulsa.id, 'Minha feira 2');
        await expect(GastoService.setResponsavelAvulsa(membroProprioId, minhaAvulsa.id, grupoId, null)).rejects.toThrow();
    });

    it('produção (atividade) tem dona: herda da planta ao nascer, troca pela lente do grupo dono, semeia a linha e leva a dona ao filtro', async () => {
        const planta: any = await ProdutoArtesanalService.create(criadorId, { grupo_id: grupoId, nome: 'Roça herdada', responsavel_pessoa_id: cidaId } as any);
        // Pendurada no produto: herda a dona. Solta (sem produto): sem dona.
        const herdada: any = await AtividadeService.create(criadorId, { tipo: 'producao', produto_artesanal_id: planta.id }, grupoId);
        expect(herdada.responsavel?.id).toBe(cidaId);
        const solta: any = await AtividadeService.create(criadorId, { tipo: 'producao' }, grupoId);
        expect(solta.responsavel).toBeNull();
        // Valor explícito no body prevalece; pessoa de outro grupo é recusada.
        const explicita: any = await AtividadeService.create(criadorId, { tipo: 'producao', produto_artesanal_id: planta.id, responsavel_pessoa_id: minhaPessoaId } as any, grupoId);
        expect(explicita.responsavel?.id).toBe(minhaPessoaId);
        await expect(AtividadeService.create(criadorId, { tipo: 'producao', responsavel_pessoa_id: randomUUID() } as any, grupoId)).rejects.toThrow(/pessoa deste grupo/);
        // Troca: só pela lente do grupo dono; a lista traz o embed.
        await expect(AtividadeService.setResponsavel(solta.id, criadorId, null, cidaId)).rejects.toThrow(/lente do grupo dono/);
        const trocada: any = await AtividadeService.setResponsavel(solta.id, criadorId, grupoId, cidaId);
        expect(trocada.responsavel?.id).toBe(cidaId);
        expect((await AtividadeService.listMine(criadorId, grupoId)).find((a: any) => a.id === solta.id)?.responsavel?.nome).toBe('Cida Dona');
        // Finanças: a linha do produto lista as produções com a dona; um gasto
        // do card em nome dela entra no filtro (D75: sem gasto por produção).
        await GastoService.addAtividade(criadorId, { tipo: 'gasto', nome: 'lenha da fabricação', valor: 9, produto_artesanal_id: planta.id, responsavel_pessoa_id: cidaId }, grupoId);
        const deCida: any = await GastoService.resumo(criadorId, { dono: cidaId }, grupoId);
        const linha = deCida.por_especie.find((e: any) => e.produto_artesanal_id === planta.id);
        // 2026-11-05: a produção pendurada no produto cai na linha do produto; a solta não tem card.
        expect(linha?.atividades_producao.map((a: any) => a.id)).toEqual([herdada.id]);
        expect(linha?.total).toBe(9);
        // Pessoal: sem dona, sem troca.
        const pessoal: any = await AtividadeService.create(criadorId, { tipo: 'producao' }, null);
        await expect(AtividadeService.setResponsavel(pessoal.id, criadorId, null, cidaId)).rejects.toThrow(/produção do grupo/);
        await prisma.atividadeFinanceira.deleteMany({ where: { produto_artesanal_id: planta.id, nome: 'lenha da fabricação' } });
        await prisma.atividade.deleteMany({ where: { id: { in: [herdada.id, solta.id, explicita.id, pessoal.id] } } });
        await prisma.produtoArtesanal.deleteMany({ where: { id: planta.id } });
    });

    it('produto artesanal do grupo: quem gerencia o financeiro lança nele mesmo sem tê-lo cadastrado; a linha dele entra no resumo da lente', async () => {

        const pa: any = await ProdutoArtesanalService.create(criadorId, { grupo_id: grupoId, nome: 'Doce da Cida', responsavel_pessoa_id: cidaId } as any);
        const lanc: any = await GastoService.addAtividade(membroGerenciarId, { tipo: 'ganho', nome: 'encomenda', valor: 30, data_atividade: null, produto_artesanal_id: pa.id }, grupoId);
        expect(lanc.produto_artesanal_id).toBe(pa.id);
        const resumo: any = await GastoService.resumo(membroGerenciarId, { dono: cidaId }, grupoId);
        const linha = resumo.por_especie.find((e: any) => e.produto_artesanal_id === pa.id);
        expect(linha?.earned).toBe(30);
        expect(linha?.responsaveis.map((r: any) => r.id)).toEqual([cidaId]);
        // Fora da lente, o produto do grupo não é alvo.
        await expect(GastoService.addAtividade(criadorId, { tipo: 'ganho', nome: 'x', valor: 1, data_atividade: null, produto_artesanal_id: pa.id }, null)).rejects.toThrow(/Produto artesanal/);
    });
});
