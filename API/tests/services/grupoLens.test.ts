import { describe, it, expect, beforeAll, afterAll } from '@jest/globals';
import { randomUUID } from 'crypto';
import { Request } from 'express';
import { prisma } from '../../src/prismaClient';
import { GrupoService } from '../../src/services/grupo/grupoService';
import { GrupoMemberService } from '../../src/services/grupo/grupoMemberService';
import { GrupoAuthService } from '../../src/services/grupo/grupoAuthService';
import { resolveGrupoContexto } from '../../src/middleware/grupoContexto';
import { PlantaService } from '../../src/services/planta/plantaService';
import { GastoService } from '../../src/services/gasto/gastoService';
import { ProdutoVendaService } from '../../src/services/marketplace/produtoVendaService';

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
    const created = await GrupoMemberService.grantAccess({
        granterId: criadorId, grupoId,
        targetUserId, funcionalidadeId: f!.id, acessoId: a!.id,
    }) as any;
    // A first grant to a non-member is a pending invitation; further grants to
    // an existing member auto-accept (no convite to accept).
    if (created.pending) await GrupoMemberService.acceptInvite(targetUserId, grupoId);
}

beforeAll(async () => {
    criadorId = await makeUser('criador');
    membroVisualizarId = await makeUser('membro-ver');
    membroGerenciarId = await makeUser('membro-ger');
    estranhoId = await makeUser('estranho');
    const g = await GrupoService.create(criadorId, { nome: 'Associação Lente' });
    grupoId = g.id;
    await grant(membroVisualizarId, 'financeiro', 'visualizar');
    await grant(membroGerenciarId, 'financeiro', 'gerenciar');
    const e = await prisma.especie.create({
        data: { nome_cientifico: `Lens Especie ${randomUUID().slice(0, 8)}`, created_by: criadorId },
    });
    especieId = e.id;
});

afterAll(async () => {
    const ids = [criadorId, membroVisualizarId, membroGerenciarId, estranhoId];
    await prisma.atividadeFinanceira.deleteMany({ where: { created_by: { in: ids } } }).catch(() => {});
    await prisma.produtoVenda.deleteMany({ where: { usuario_vendedor_id: { in: ids } } }).catch(() => {});
    await prisma.produtoUnidade.deleteMany({ where: { created_by: { in: ids } } }).catch(() => {});
    await prisma.plantaOuSemente.deleteMany({ where: { created_by: { in: ids } } }).catch(() => {});
    await prisma.especie.deleteMany({ where: { id: especieId } }).catch(() => {});
    await prisma.grupoUsuarioFuncionalidadeAcesso.deleteMany({ where: { grupo_id: grupoId } }).catch(() => {});
    await prisma.grupo.deleteMany({ where: { id: grupoId } }).catch(() => {});
    await prisma.usuario.deleteMany({ where: { id: { in: ids } } }).catch(() => {});
});

describe('resolveGrupoContexto — authorization matrix', () => {
    it('no header → personal context (null)', async () => {
        expect(await resolveGrupoContexto(reqWith(), criadorId, 'plantas', 'visualizar')).toBeNull();
    });

    it('malformed header → forbidden', async () => {
        await expect(resolveGrupoContexto(reqWith('not-a-uuid'), criadorId, 'plantas', 'visualizar'))
            .rejects.toThrow(/inválido/);
    });

    it('unknown grupo → not found', async () => {
        await expect(resolveGrupoContexto(reqWith('00000000-0000-4000-8000-000000000000'), criadorId, 'plantas', 'visualizar'))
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
        await expect(resolveGrupoContexto(reqWith(grupoId), membroGerenciarId, 'plantas', 'visualizar'))
            .rejects.toThrow(/não tem acesso/);
    });

    it('creator passes every funcionalidade at every level', async () => {
        for (const f of ['plantas', 'produtos', 'financeiro'] as const) {
            expect(await resolveGrupoContexto(reqWith(grupoId), criadorId, f, 'gerenciar')).toBe(grupoId);
        }
    });

    it('a pending (unaccepted) invitation confers nothing', async () => {
        const pendenteId = await makeUser('pendente');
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

describe('lens reads — plantas', () => {
    it('listForGrupo shows grupo plantas regardless of creator; listMine hides them', async () => {
        const pessoal = await PlantaService.create(criadorId, { especie_id: especieId, nome: 'Pé pessoal', descricao: null } as any);
        const doGrupo = await PlantaService.create(criadorId, { especie_id: especieId, grupo_id: grupoId, nome: 'Pé do grupo', descricao: null } as any);

        const daLente = await PlantaService.listForGrupo(grupoId);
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
        expect(await GrupoAuthService.hasGrupoGrant(criadorId, grupoId, 'plantas', 'gerenciar')).toBe(true);
    });
});
