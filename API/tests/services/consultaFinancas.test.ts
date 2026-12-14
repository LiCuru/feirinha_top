import { describe, it, expect, beforeAll, afterAll } from '@jest/globals';
import { Request } from 'express';
import { prisma } from '../../src/prismaClient';
import { GrupoService } from '../../src/services/grupo/grupoService';
import { GrupoMemberService } from '../../src/services/grupo/grupoMemberService';
import { GrupoAuthService } from '../../src/services/grupo/grupoAuthService';
import { GrupoPessoaService } from '../../src/services/grupo/grupoPessoaService';
import { GastoService } from '../../src/services/gasto/gastoService';
import { UserService } from '../../src/services/user/userService';
import { ProdutoArtesanalService } from '../../src/services/produtoArtesanal/produtoArtesanalService';
import { UserProfileService } from '../../src/services/user/userProfileService';
import { resolveGrupoContexto, resolveGrupoContextoConsulta } from '../../src/middleware/grupoContexto';
import { ehGrupoPlataforma } from '../../src/services/grupo/plataforma';

// ── About this suite ─────────────────────────────────────────────────────────
// D79 (2026-11-01): prestação de contas. As finanças do grupo da PLATAFORMA
// (GRUPO_PLATAFORMA_ID) são abertas em "consulta": um nível implícito, sem
// linha de acesso, que só libera o resumo de Finanças mascarado. Desde a
// D128 (2026-12-12) a porta vale só para QUEM VENDE (pessoa aprovada, ou
// alguém de um grupo autorizado a vender); `estranhoId` é uma vendedora
// aprovada que não é do grupo da plataforma. Aqui: a porta (resolver), a máscara, as permissões e o card do
// seletor; e que NADA disso vale para outro grupo nem para as outras rotas
// de `financeiro / visualizar`.

const TEST_EMAIL = (label: string) =>
    `test-consulta-${label}-${Date.now()}-${Math.random().toString(36).slice(2)}@example.com`;
const reqWith = (header?: string): Request =>
    ({ headers: header === undefined ? {} : { 'x-grupo-contexto': header } } as unknown as Request);

let criadorId: string;
let membroId: string;
let estranhoId: string;
let compradoraId: string;
let doGrupoVendedorId: string;
let emAnaliseId: string;
let grupoVendedorId: string;
let plataformaId: string;
let outroGrupoId: string;
let pessoaMembroId: string;
const envAntes = process.env.GRUPO_PLATAFORMA_ID;

async function makeUser(label: string): Promise<string> {
    const u = await prisma.usuario.create({ data: { email: TEST_EMAIL(label), email_validado: true } });
    return u.id;
}
async function aprovarIdentidade(uid: string) {
    const img = await prisma.imagem.create({ data: { imagem_url: `doc-${uid}`, uploaded_by: uid }, select: { id: true } });
    await prisma.usuarioIdentidade.create({ data: { usuario_id: uid, imagem_id: img.id, status: 'aprovada' } });
}

beforeAll(async () => {
    criadorId = await makeUser('criador');
    membroId = await makeUser('membro');
    estranhoId = await makeUser('estranho');
    compradoraId = await makeUser('compradora');
    doGrupoVendedorId = await makeUser('do-grupo-vendedor');
    emAnaliseId = await makeUser('em-analise');
    // D128: a "estranha" é vendedora aprovada; a compradora não pediu nada;
    // a terceira só é de um grupo autorizado a vender; a quarta está na fila.
    await prisma.usuarioVendedorAutorizacao.create({ data: { usuario_id: estranhoId, status: 'aprovada' } });
    await prisma.usuarioVendedorAutorizacao.create({ data: { usuario_id: emAnaliseId, status: 'pendente' } });
    await aprovarIdentidade(criadorId);
    plataformaId = (await GrupoService.create(criadorId, { nome: 'Feirinha de teste' })).id;
    outroGrupoId = (await GrupoService.create(criadorId, { nome: 'Outro grupo' })).id;
    process.env.GRUPO_PLATAFORMA_ID = plataformaId;
    grupoVendedorId = (await GrupoService.create(doGrupoVendedorId, { nome: 'Grupo que vende' })).id;
    await prisma.grupoVendedorAutorizacao.create({ data: { grupo_id: grupoVendedorId, requested_by: doGrupoVendedorId, status: 'aprovada' } });
    // Membro com acesso a produção (sem financeiro) — vira pessoa do grupo.
    const [f, a] = await Promise.all([
        prisma.funcionalidade.findFirst({ where: { funcionalidade: 'producao' }, select: { id: true } }),
        prisma.acesso.findFirst({ where: { acesso: 'visualizar' }, select: { id: true } }),
    ]);
    const created = await GrupoMemberService.grantAccess({ granterId: criadorId, grupoId: plataformaId, targetUserId: membroId, funcionalidadeId: f!.id, acessoId: a!.id }) as any;
    if (created.pending) await GrupoMemberService.acceptInvite(membroId, plataformaId);
    await GrupoPessoaService.garantirParaMembros(plataformaId);
    pessoaMembroId = (await GrupoPessoaService.pessoaIdsDoUsuario(plataformaId, membroId))[0]!;
    // Um gasto "de uma pessoa do grupo" e um gasto do grupo, pela gestora.
    await GastoService.addAtividade(criadorId, { tipo: 'gasto', nome: 'servidor do mês', valor: 150, data_atividade: null }, plataformaId);
    await GastoService.addAtividade(criadorId, { tipo: 'gasto', nome: 'domínio pago pela amiga', valor: 76, data_atividade: null, responsavel_pessoa_id: pessoaMembroId }, plataformaId);
});

afterAll(async () => {
    if (envAntes === undefined) delete process.env.GRUPO_PLATAFORMA_ID; else process.env.GRUPO_PLATAFORMA_ID = envAntes;
    const ids = [criadorId, membroId, estranhoId, compradoraId, doGrupoVendedorId, emAnaliseId];
    await prisma.cardHistorico.deleteMany({ where: { OR: [{ usuario_id: { in: ids } }, { grupo_id: plataformaId }] } }).catch(() => {});
    await prisma.trabalhoRegistro.deleteMany({ where: { created_by: { in: ids } } }).catch(() => {});
    await prisma.produtoArtesanal.deleteMany({ where: { created_by: { in: ids } } }).catch(() => {});
    await prisma.atividadeFinanceira.deleteMany({ where: { created_by: { in: ids } } }).catch(() => {});
    await prisma.atividadeAvulsa.deleteMany({ where: { created_by: { in: ids } } }).catch(() => {});
    await prisma.grupo.deleteMany({ where: { id: { in: [plataformaId, outroGrupoId, grupoVendedorId] } } }).catch(() => {});
    await prisma.usuarioIdentidade.deleteMany({ where: { usuario_id: { in: ids } } }).catch(() => {});
    await prisma.atividadeFinanceiraImagem.deleteMany({ where: { created_by: { in: ids } } }).catch(() => {});
    await prisma.imagem.deleteMany({ where: { uploaded_by: { in: ids } } }).catch(() => {});
    await prisma.usuario.deleteMany({ where: { id: { in: ids } } }).catch(() => {});
});

describe('D79 — a porta da consulta', () => {
    it('quem vende e não é do grupo da plataforma entra em consulta, sem identidade aprovada', async () => {
        await expect(resolveGrupoContextoConsulta(reqWith(plataformaId), estranhoId)).resolves.toEqual({ grupoId: plataformaId, consulta: true });
    });
    it('a gestora entra como gestora (consulta: false)', async () => {
        await expect(resolveGrupoContextoConsulta(reqWith(plataformaId), criadorId)).resolves.toEqual({ grupoId: plataformaId, consulta: false });
    });
    it('membro sem grant de financeiro também só consulta', async () => {
        await expect(resolveGrupoContextoConsulta(reqWith(plataformaId), membroId)).resolves.toEqual({ grupoId: plataformaId, consulta: true });
    });
    it('em qualquer OUTRO grupo a porta continua fechada', async () => {
        await expect(resolveGrupoContextoConsulta(reqWith(outroGrupoId), estranhoId)).rejects.toThrow(/não tem acesso/);
    });
    it('sem lente é o ledger pessoal', async () => {
        await expect(resolveGrupoContextoConsulta(reqWith(), estranhoId)).resolves.toEqual({ grupoId: null, consulta: false });
    });
    it('as outras rotas de financeiro/visualizar (resolveGrupoContexto) seguem fechadas para quem consulta', async () => {
        await expect(resolveGrupoContexto(reqWith(plataformaId), estranhoId, 'financeiro', 'visualizar')).rejects.toThrow();
        expect(await GrupoAuthService.hasGrupoGrant(estranhoId, plataformaId, 'financeiro', 'visualizar')).toBe(false);
    });
    it('sem GRUPO_PLATAFORMA_ID não existe consulta', async () => {
        const salvo = process.env.GRUPO_PLATAFORMA_ID;
        delete process.env.GRUPO_PLATAFORMA_ID;
        try {
            await expect(resolveGrupoContextoConsulta(reqWith(plataformaId), estranhoId)).rejects.toThrow(/não tem acesso/);
            expect(await GrupoService.consultaPublica(estranhoId)).toBeNull();
        } finally { process.env.GRUPO_PLATAFORMA_ID = salvo; }
    });
});

describe('D79 — o resumo em consulta', () => {
    it('traz os mesmos lançamentos da gestora, com o gasto da pessoa mostrado como gasto do grupo', async () => {
        const aberto = await GastoService.resumo(criadorId, {}, plataformaId) as any;
        const consulta = await GastoService.resumo(estranhoId, {}, plataformaId, null, { consulta: true }) as any;
        const nomes = (r: any) => r.atividades.map((a: any) => a.nome).sort();
        expect(nomes(consulta)).toEqual(nomes(aberto));
        expect(nomes(consulta)).toEqual(['domínio pago pela amiga', 'servidor do mês']);
        expect(consulta.total_geral).toBe(aberto.total_geral);
        // A gestora vê de quem é; quem consulta, não.
        const daAmiga = (r: any) => r.atividades.find((a: any) => a.nome === 'domínio pago pela amiga');
        expect(daAmiga(aberto).responsavel?.id).toBe(pessoaMembroId);
        expect(daAmiga(consulta).responsavel).toBeNull();
        expect(daAmiga(consulta).responsavel_pessoa_id ?? null).toBeNull();
        expect(consulta.minha_pessoa_id).toBeNull();
        expect(consulta.dono).toBeNull();
    });
    it('D89: as horas NÃO saem na prestação de contas — nem no resumo, nem no gráfico', async () => {
        // A hora pendura num card do grupo (o banco exige um alvo).
        const card = await ProdutoArtesanalService.create(criadorId, { nome: 'Manter o site', grupo_id: plataformaId }) as any;
        const h = await GastoService.addHoras(criadorId, { horas: 2, nota: 'telefone da amiga 9999', data_trabalho: '2026-11-01', produto_artesanal_id: card.id }, plataformaId) as any;
        const hoje = '2026-11-01';
        // Quem fez a hora a vê (é a face "Minhas finanças" dela no grupo)…
        const minhas = await GastoService.horasPeriodo(criadorId, { de: hoje, ate: hoje }, plataformaId);
        expect(minhas.map((x) => x.id)).toEqual([h.id]);
        expect(minhas[0]).not.toHaveProperty('autor');
        // …e mais ninguém: o gráfico só devolve as horas de quem pede.
        expect(await GastoService.horasPeriodo(estranhoId, { de: hoje, ate: hoje }, plataformaId)).toEqual([]);
        expect(await GastoService.horasPeriodo(membroId, { de: hoje, ate: hoje }, plataformaId)).toEqual([]);
        // No resumo: a dona vê as próprias; a consulta sai sem hora nenhuma,
        // mesmo quando quem consulta é a própria dona das horas.
        const linhas = async (viewer: string, consulta: boolean) => {
            const r = await GastoService.resumo(viewer, {}, plataformaId, null, consulta ? { consulta: true } : {}) as any;
            return r.por_especie as any[];
        };
        const aberto = await linhas(criadorId, false);
        expect(aberto.flatMap((e) => e.registros_horas).map((x: any) => x.id)).toEqual([h.id]);
        expect(aberto.reduce((s, e) => s + e.horas, 0)).toBe(2);
        for (const viewer of [estranhoId, membroId, criadorId]) {
            const consulta = await linhas(viewer, true);
            // O card continua lá (é do grupo); as horas dele, não.
            expect(consulta.some((e) => e.produto_artesanal_id === card.id)).toBe(true);
            for (const e of consulta) { expect(e.horas).toBe(0); expect(e.registros_horas).toEqual([]); expect(e.valor_hora).toBeNull(); }
            expect(JSON.stringify(consulta)).not.toContain('telefone da amiga');
        }
    });
    it('o outro interruptor de Configurações (grupos no perfil) volta no perfil completo', async () => {
        // Faltava em /auth/profile/full: gravava, mas a tela reabria sempre desligado (2026-11-09).
        await UserService.setPerfilMostraGrupos(estranhoId, true);
        expect((await UserProfileService.getFullProfile(estranhoId)).perfil_mostra_grupos).toBe(true);
    });
    it('o filtro "de quem é" é ignorado em consulta', async () => {
        const consulta = await GastoService.resumo(estranhoId, { dono: 'grupo' }, plataformaId, null, { consulta: true }) as any;
        expect(consulta.atividades.map((a: any) => a.nome).sort()).toEqual(['domínio pago pela amiga', 'servidor do mês']);
    });
    it('a máscara apaga pessoas, anotações e horas em qualquer profundidade e mantém o resto (fotos, totais)', () => {
        const mascarado = GastoService.mascararParaConsulta({
            total_geral: 10, minha_pessoa_id: 'p1', dono: 'grupo',
            por_especie: [{ nome: 'mandioca', imagens: ['a.jpg'], imagem_url: 'a.jpg', fotos_editaveis: [{ id: 'i' }], horas: 3, valor_hora: 12.5, registros_horas: [{ id: 'h', nota: 'liguei pra Dona Cida 9999', creator: { id: 'u' } }],
                responsaveis: [{ id: 'p1' }], vendas: [{ cliente: 'Maria', receita: 5, compras: [{ compra_id: 'c', cliente: 'Maria' }] }] }],
            atividades: [{ nome: 'x', valor: 1, responsavel: { id: 'p1' }, responsavel_pessoa_id: 'p1', creator: { id: 'u' }, created_by: 'u', imagens: [{ id: 'img' }] }],
            frete: { recebido_local: 2, extrato: [{ compra_id: 'c' }], pedidos: [{ compra_id: 'c' }] },
            quando: new Date('2026-11-01T00:00:00Z'),
        } as any) as any;
        expect(mascarado.total_geral).toBe(10);
        expect(mascarado.minha_pessoa_id).toBeNull();
        expect(mascarado.dono).toBeNull();
        const e = mascarado.por_especie[0];
        expect(e.nome).toBe('mandioca');
        // Fotos ficam (2026-11-01): são as dos anúncios e da produção, as mesmas da vitrine.
        expect(e.imagens).toEqual(['a.jpg']); expect(e.imagem_url).toBe('a.jpg'); expect(e.fotos_editaveis).toEqual([{ id: 'i' }]);
        // Horas não saem (D89): total zerado, registros vazios, R$/h nulo.
        expect(e.horas).toBe(0); expect(e.registros_horas).toEqual([]); expect(e.valor_hora).toBeNull(); expect(e.responsaveis).toEqual([]);
        expect(e.vendas[0].cliente).toBeNull(); expect(e.vendas[0].receita).toBe(5); expect(e.vendas[0].compras[0].cliente).toBeNull();
        const a = mascarado.atividades[0];
        expect(a.valor).toBe(1); expect(a.responsavel).toBeNull(); expect(a.responsavel_pessoa_id).toBeNull();
        expect(a.creator).toBeNull(); expect(a.created_by).toBeNull(); expect(a.imagens).toEqual([{ id: 'img' }]);
        expect(mascarado.frete).toEqual({ recebido_local: 2, extrato: [], pedidos: [] });
        expect(mascarado.quando).toBeInstanceOf(Date);
    });
});

describe('D79 — permissões e seletor de lente', () => {
    it('minhas-permissoes de quem vende e não é membro do grupo da plataforma: consulta, nível "consultar"', async () => {
        await expect(GrupoService.getOwnPermissions(plataformaId, estranhoId)).resolves.toEqual({
            can_manage: false, is_creator: false, consulta: true,
            permissoes: [{ funcionalidade: 'financeiro', acesso: 'consultar' }],
        });
    });
    it('membro do grupo da plataforma sem financeiro: permissões normais + o nível "consultar" (sem marca de lente de consulta)', async () => {
        const p = await GrupoService.getOwnPermissions(plataformaId, membroId) as any;
        expect(p.consulta).toBeUndefined();
        expect(p.permissoes).toEqual([{ funcionalidade: 'producao', acesso: 'visualizar' }, { funcionalidade: 'financeiro', acesso: 'consultar' }]);
        // A gestora não ganha o nível implícito: ela tem o de verdade.
        const g = await GrupoService.getOwnPermissions(plataformaId, criadorId) as any;
        expect(g.permissoes.some((x: any) => x.acesso === 'consultar')).toBe(false);
    });
    it('outro grupo continua recusando quem não é membro', async () => {
        await expect(GrupoService.getOwnPermissions(outroGrupoId, estranhoId)).rejects.toThrow();
    });
    it('consultaPublica devolve o card do grupo da plataforma e diz se a pessoa já é membro', async () => {
        const card = await GrupoService.consultaPublica(estranhoId);
        expect(card).toMatchObject({ id: plataformaId, nome: 'Feirinha de teste', consulta: true, membro: false });
        expect((await GrupoService.consultaPublica(membroId))?.membro).toBe(true);
        expect((await GrupoService.consultaPublica(criadorId))?.membro).toBe(true);
    });
});

// D128 (2026-12-12): a prestação de contas é para quem vende. Quem só compra
// não vê a entrada no seletor, não recebe o nível "consultar" e é recusada no
// resumo, mesmo mandando o id do grupo da plataforma à mão no cabeçalho.
describe('D128 — só quem vende consulta', () => {
    it('quem só compra: sem card no seletor, sem permissão, recusada no resumo', async () => {
        expect(await GrupoAuthService.podeConsultar(compradoraId, plataformaId)).toBe(false);
        expect(await GrupoService.consultaPublica(compradoraId)).toBeNull();
        await expect(GrupoService.getOwnPermissions(plataformaId, compradoraId)).rejects.toThrow();
        await expect(resolveGrupoContextoConsulta(reqWith(plataformaId), compradoraId)).rejects.toThrow(/não tem acesso/);
    });
    it('pedido de vendedora ainda em análise não abre a porta', async () => {
        expect(await GrupoAuthService.podeConsultar(emAnaliseId, plataformaId)).toBe(false);
        expect(await GrupoService.consultaPublica(emAnaliseId)).toBeNull();
        await expect(resolveGrupoContextoConsulta(reqWith(plataformaId), emAnaliseId)).rejects.toThrow(/não tem acesso/);
    });
    it('quem é de um grupo autorizado a vender consulta, mesmo sem aprovação pessoal', async () => {
        expect(await GrupoAuthService.podeConsultar(doGrupoVendedorId, plataformaId)).toBe(true);
        expect(await GrupoService.consultaPublica(doGrupoVendedorId)).toMatchObject({ id: plataformaId, consulta: true, membro: false });
        await expect(resolveGrupoContextoConsulta(reqWith(plataformaId), doGrupoVendedorId)).resolves.toEqual({ grupoId: plataformaId, consulta: true });
    });
    it('grupo com a autorização revogada deixa de contar: a última solicitação decide', async () => {
        const rev = await prisma.grupoVendedorAutorizacao.create({ data: { grupo_id: grupoVendedorId, requested_by: doGrupoVendedorId, status: 'revogada', submitted_at: new Date(Date.now() + 60_000) } });
        try {
            expect(await GrupoAuthService.podeConsultar(doGrupoVendedorId, plataformaId)).toBe(false);
        } finally { await prisma.grupoVendedorAutorizacao.delete({ where: { id: rev.id } }); }
    });
    it('vendedora com a aprovação revogada perde a consulta', async () => {
        const rev = await prisma.usuarioVendedorAutorizacao.create({ data: { usuario_id: estranhoId, status: 'revogada', submitted_at: new Date(Date.now() + 60_000) } });
        try {
            expect(await GrupoAuthService.podeConsultar(estranhoId, plataformaId)).toBe(false);
            await expect(resolveGrupoContextoConsulta(reqWith(plataformaId), estranhoId)).rejects.toThrow(/não tem acesso/);
        } finally { await prisma.usuarioVendedorAutorizacao.delete({ where: { id: rev.id } }); }
    });
    it('a porta não existe para outro grupo, nem para quem vende', async () => {
        expect(await GrupoAuthService.podeConsultar(estranhoId, outroGrupoId)).toBe(false);
    });
});

// 2026-12-12: comprovante só vê quem é do grupo com acesso a finanças. Em
// consulta as fotos dos lançamentos saem vazias; as dos cards continuam.
describe('comprovantes fora da prestação de contas', () => {
    it('a máscara esvazia as fotos de gasto e de ganho, em qualquer profundidade, e mantém as dos cards', () => {
        const bruto = {
            atividades: [
                { tipo: 'gasto', nome: 'servidor', valor: 150, imagens: [{ id: 'c1', url: 'recibo.jpg', enviado_em: '2026-12-01' }] },
                { tipo: 'ganho', nome: 'Mensalidade de Fulana', valor: 30, imagens: [{ id: 'c2', url: 'pix.jpg' }] },
            ],
            por_especie: [{ nome: 'site', imagens: ['card.jpg'], atividades: [{ tipo: 'gasto', valor: 76, imagens: [{ id: 'c3', url: 'nota.jpg' }] }] }],
        };
        const m = GastoService.mascararParaConsulta(bruto) as any;
        expect(m.atividades[0].imagens).toEqual([]);
        expect(m.atividades[1].imagens).toEqual([]);
        expect(m.por_especie[0].atividades[0].imagens).toEqual([]);
        expect(m.por_especie[0].imagens).toEqual(['card.jpg']);
        expect(JSON.stringify(m)).not.toMatch(/recibo\.jpg|pix\.jpg|nota\.jpg/);
        expect(m.atividades[0].valor).toBe(150);
    });
    it('no resumo de verdade: a gestora vê o comprovante do gasto, quem consulta não recebe a url', async () => {
        const aberto0 = await GastoService.resumo(criadorId, {}, plataformaId) as any;
        const gasto = aberto0.atividades.find((a: any) => a.nome === 'servidor do mês');
        const img = await prisma.imagem.create({ data: { imagem_url: `comprovante-servidor-${Date.now()}.jpg`, uploaded_by: criadorId }, select: { id: true, imagem_url: true } });
        await GastoService.addImagemAtividade(criadorId, gasto.id, img.id);
        const aberto = await GastoService.resumo(criadorId, {}, plataformaId) as any;
        // Desde 2026-12-12 o comprovante mora no cofre: a gestora recebe o caminho do proxy autenticado, nunca a chave do arquivo.
        expect(JSON.stringify(aberto)).toContain(`/auth/gastos/comprovantes/${img.id}/arquivo`);
        expect(JSON.stringify(aberto)).not.toContain(img.imagem_url);
        const consulta = await GastoService.resumo(estranhoId, {}, plataformaId, null, { consulta: true }) as any;
        expect(JSON.stringify(consulta)).not.toContain(img.imagem_url);
        expect(JSON.stringify(consulta)).not.toContain('/auth/gastos/comprovantes/');
        expect(consulta.atividades.find((a: any) => a.nome === 'servidor do mês').imagens).toEqual([]);
        expect(consulta.total_geral).toBe(aberto.total_geral);
    });
    it('quem consulta e quem só compra não anexam, não tiram, não editam e não apagam: o comprovante e o gasto ficam como estavam', async () => {
        const aberto = await GastoService.resumo(criadorId, {}, plataformaId) as any;
        const gasto = aberto.atividades.find((a: any) => a.nome === 'servidor do mês');
        const link = await prisma.atividadeFinanceiraImagem.findFirstOrThrow({ where: { atividade_financeira_id: gasto.id, deleted: false }, select: { id: true } });
        for (const invasor of [estranhoId, compradoraId, emAnaliseId]) {
            // Uma foto DELA mesma, para a recusa não ser "imagem não encontrada".
            const propria = await prisma.imagem.create({ data: { imagem_url: `foto-do-invasor-${invasor}.jpg`, uploaded_by: invasor }, select: { id: true } });
            await expect(GastoService.addImagemAtividade(invasor, gasto.id, propria.id)).rejects.toThrow();
            await expect(GastoService.removeImagemAtividade(invasor, gasto.id, link.id)).rejects.toThrow();
            await expect(GastoService.updateAtividade(invasor, gasto.id, { nome: 'adulterado', valor: 1 } as any)).rejects.toThrow();
            await expect(GastoService.removeAtividade(invasor, gasto.id)).rejects.toThrow();
        }
        const depois = await prisma.atividadeFinanceira.findUniqueOrThrow({ where: { id: gasto.id }, select: { nome: true, valor: true, deleted_at: true } });
        expect(depois.nome).toBe('servidor do mês');
        expect(Number(depois.valor)).toBe(150);
        expect(depois.deleted_at).toBeNull();
        const fotos = await prisma.atividadeFinanceiraImagem.findMany({ where: { atividade_financeira_id: gasto.id, deleted: false }, select: { id: true } });
        expect(fotos.map((f) => f.id)).toEqual([link.id]);
    });
    it('o histórico do card (que registra "Foto anexada") não abre para quem não é do grupo', async () => {
        // A porta da rota (controller) é isMembro; aqui a mesma regra, no serviço de autorização.
        for (const invasor of [estranhoId, compradoraId]) expect(await GrupoAuthService.isMembro(invasor, plataformaId)).toBe(false);
    });
});

// D107 (2026-11-27): a prestação de contas voltou com o serviço pago. Cada
// mensalidade paga vira um lançamento "Mensalidade de <quem pagou>" no livro
// do grupo da plataforma; quem consulta vê o valor, não o nome.
describe('D107 — mensalidades na prestação de contas', () => {
    it('o lançamento da mensalidade aparece sem o nome de quem pagou, e o total não muda', async () => {
        await GastoService.addAtividade(criadorId, { tipo: 'ganho', nome: 'Mensalidade de Maria da Horta', valor: 30, data_atividade: null, categoria: 'Mensalidades' }, plataformaId);
        const aberto = await GastoService.resumo(criadorId, {}, plataformaId) as any;
        const consulta = await GastoService.resumo(estranhoId, {}, plataformaId, null, { consulta: true }) as any;
        expect(JSON.stringify(aberto)).toContain('Mensalidade de Maria da Horta');
        expect(JSON.stringify(consulta)).not.toContain('Maria da Horta');
        expect(JSON.stringify(consulta)).toContain('"Mensalidade"');
        expect(consulta.total_geral).toBe(aberto.total_geral);
    });
    it('a regra vale em qualquer profundidade e não mexe em outros nomes', () => {
        const m = GastoService.mascararParaConsulta({ atividades: [{ nome: 'Mensalidade de Grupo Sol', valor: 60 }, { nome: 'Mensalidade do servidor', valor: 150 }], por_especie: [{ lancamentos: [{ nome: 'mensalidade de João' }] }] } as any) as any;
        expect(m.atividades.map((a: any) => a.nome)).toEqual(['Mensalidade', 'Mensalidade do servidor']);
        expect(m.por_especie[0].lancamentos[0].nome).toBe('Mensalidade');
    });
    it('o grupo da plataforma é só o do GRUPO_PLATAFORMA_ID', () => {
        expect(ehGrupoPlataforma(plataformaId)).toBe(true);
        expect(ehGrupoPlataforma(outroGrupoId)).toBe(false);
        expect(ehGrupoPlataforma(null)).toBe(false);
    });
});
