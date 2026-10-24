import { describe, it, expect, beforeAll, afterAll } from '@jest/globals';
import { prisma } from '../../src/prismaClient';
import { GrupoService } from '../../src/services/grupo/grupoService';
import { GrupoMemberService } from '../../src/services/grupo/grupoMemberService';
import { GrupoPessoaService } from '../../src/services/grupo/grupoPessoaService';
import { GrupoRepasseService } from '../../src/services/marketplace/grupoRepasseService';
import { AssinaturaService } from '../../src/services/marketplace/assinaturaService';
import { AfiliacaoService } from '../../src/services/marketplace/afiliacaoService';
import { ProdutoVendaService } from '../../src/services/marketplace/produtoVendaService';

// ── Sobre esta suíte ─────────────────────────────────────────────────────────
// Afiliação (2026-10-23): a Feirinha vende a própria assinatura pelo grupo da
// plataforma. (1) A indicação pelo link fica na conta/grupo (primeira vale;
// nunca a si mesma); (2) o aceite do contrato é por versão e só membro;
// (3) a assinatura PAGA vira venda interna com o split do grupo congelado —
// quem indicou recebe o quinhão (aqui 1/3), sem indicação é "do grupo";
// (4) o anúncio interno não aparece na vitrine nem tem página.

process.env.IDENTIDADE_EXIGIR = 'false';

const EMAIL = (l: string) => `test-afil-${l}-${Date.now()}-${Math.random().toString(36).slice(2)}@example.com`;
let donaId: string; let amigaId: string; let clienteId: string; let outroId: string;
let grupoId: string;
const amigaSlug = `amiga-vende-${Date.now().toString(36)}`;
let envAntes: string | undefined;

async function makeUser(label: string, extra: Record<string, unknown> = {}): Promise<string> {
    const u = await prisma.usuario.create({ data: { email: EMAIL(label), email_validado: true, ...extra } as any });
    return u.id;
}
async function grant(targetUserId: string, funcionalidade: string, acesso: string) {
    const [f, a] = await Promise.all([
        prisma.funcionalidade.findFirst({ where: { funcionalidade }, select: { id: true } }),
        prisma.acesso.findFirst({ where: { acesso }, select: { id: true } }),
    ]);
    const created = await GrupoMemberService.grantAccess({ granterId: donaId, grupoId, targetUserId, funcionalidadeId: f!.id, acessoId: a!.id }) as any;
    if (created.pending) await GrupoMemberService.acceptInvite(targetUserId, grupoId);
}

beforeAll(async () => {
    envAntes = process.env.GRUPO_PLATAFORMA_ID;
    donaId = await makeUser('dona', { pix_key: 'dona@pix', username_slug: `dona-${Date.now().toString(36)}` });
    amigaId = await makeUser('amiga', { pix_key: 'amiga@pix', username_slug: amigaSlug });
    clienteId = await makeUser('cliente');
    outroId = await makeUser('outro');
    const g = await GrupoService.create(donaId, { nome: 'Feirinha Top (teste)', repasse_ciclo: 'semanal', repasse_dia: 5, pix_key: 'feirinha@pix', pix_key_type: 'email' } as any);
    grupoId = g.id;
    process.env.GRUPO_PLATAFORMA_ID = grupoId;
    // 2/3 ficam com a Feirinha; 1/3 é o quinhão de quem indicou.
    await prisma.grupoCommission.create({ data: { grupo_id: grupoId, commission_percent: 66.67, created_by: donaId } });
    await grant(amigaId, 'producao', 'visualizar'); // membro, sem financeiro
});

afterAll(async () => {
    process.env.GRUPO_PLATAFORMA_ID = envAntes;
    const ids = [donaId, amigaId, clienteId, outroId];
    await prisma.assinatura.deleteMany({ where: { OR: [{ usuario_id: { in: ids } }, { grupo_id: grupoId }] } }).catch(() => {});
    const compras = await prisma.compra.findMany({ where: { grupo_vendedor_id: grupoId }, select: { id: true } });
    const cids = compras.map((c) => c.id);
    await prisma.repasse.deleteMany({ where: { compra_id: { in: cids } } }).catch(() => {});
    await prisma.compraStatusEvento.deleteMany({ where: { compra_id: { in: cids } } }).catch(() => {});
    await prisma.compraProduto.deleteMany({ where: { compra_id: { in: cids } } }).catch(() => {});
    await prisma.pagamentoPix.deleteMany({ where: { compra_id: { in: cids } } }).catch(() => {});
    await prisma.compra.deleteMany({ where: { id: { in: cids } } }).catch(() => {});
    await prisma.notificacao.deleteMany({ where: { usuario_id: { in: ids } } }).catch(() => {});
    await prisma.produtoVenda.deleteMany({ where: { grupo_vendedor_id: grupoId } }).catch(() => {});
    await prisma.afiliacaoAceite.deleteMany({ where: { grupo_id: grupoId } }).catch(() => {});
    await prisma.grupoPessoa.deleteMany({ where: { grupo_id: grupoId } }).catch(() => {});
    await prisma.grupoCommission.deleteMany({ where: { grupo_id: grupoId } }).catch(() => {});
    await prisma.grupoUsuarioFuncionalidadeAcesso.deleteMany({ where: { grupo_id: grupoId } }).catch(() => {});
    await prisma.grupo.deleteMany({ where: { id: grupoId } }).catch(() => {});
    await prisma.usuario.deleteMany({ where: { id: { in: ids } } }).catch(() => {});
});

describe('Afiliação — indicação e aceite', () => {
    it('a indicação pelo link fica na conta: aceita @ ou slug, a primeira vale, nunca a si mesma', async () => {
        expect(await AfiliacaoService.registrarIndicacaoUsuario(clienteId, `@${amigaSlug.toUpperCase()}`)).toBe(amigaId);
        const donaSlug = (await prisma.usuario.findUnique({ where: { id: donaId }, select: { username_slug: true } }))!.username_slug!;
        expect(await AfiliacaoService.registrarIndicacaoUsuario(clienteId, donaSlug)).toBe(amigaId); // a primeira vale: não troca
        expect(await AfiliacaoService.registrarIndicacaoUsuario(amigaId, amigaSlug)).toBeNull();            // a si mesma, não
        expect(await AfiliacaoService.registrarIndicacaoUsuario(outroId, 'slug-que-nao-existe')).toBeNull();
        const c = await prisma.usuario.findUnique({ where: { id: clienteId }, select: { indicado_por_usuario_id: true, indicado_em: true } });
        expect(c?.indicado_por_usuario_id).toBe(amigaId);
        expect(c?.indicado_em).not.toBeNull();
    });

    it('o contrato só existe no grupo da plataforma, só membro aceita, e o aceite fica por versão', async () => {
        await expect(AfiliacaoService.status(outroId, grupoId)).rejects.toThrow(/faz parte/);
        const antes = await AfiliacaoService.status(amigaId, grupoId);
        expect(antes.aceito).toBe(false);
        expect(antes.slug).toBe(amigaSlug);
        expect(antes.texto).toContain('Contrato de afiliação');
        // Sem indicação válida ainda: a amiga não aceitou.
        expect(await AfiliacaoService.pessoaIndicadora({ usuario_id: clienteId, grupo_id: null })).toBeNull();
        const depois = await AfiliacaoService.aceitar(amigaId, grupoId, { ip: '127.0.0.1', userAgent: 'jest' });
        expect(depois.aceito).toBe(true);
        expect(depois.versao).toBe(AfiliacaoService.VERSAO);
        const pessoa = await AfiliacaoService.pessoaIndicadora({ usuario_id: clienteId, grupo_id: null });
        expect(pessoa).toBe(await GrupoPessoaService.pessoaIdDoUsuario(grupoId, amigaId));
        // Fora do grupo da plataforma a rota não existe.
        const outroGrupo = await GrupoService.create(donaId, { nome: 'Outro grupo', repasse_ciclo: 'semanal', repasse_dia: 1 });
        await expect(AfiliacaoService.status(donaId, outroGrupo.id)).rejects.toThrow();
        await prisma.grupo.delete({ where: { id: outroGrupo.id } });
    });
});

describe('Venda interna da assinatura', () => {
    it('assinatura paga de quem foi indicado vira compra paga/entregue no grupo da plataforma com 1/3 para quem indicou', async () => {
        const row: any = await AssinaturaService.registrar({ alvo: { usuarioId: clienteId }, plano: 'individual', tipo: 'paga', meses: 1, valorCentavos: 7500, atorId: clienteId });
        const ass = await prisma.assinatura.findUnique({ where: { id: row.id }, select: { compra_id: true } });
        expect(ass?.compra_id).toBeTruthy();
        const compra = await prisma.compra.findUnique({
            where: { id: ass!.compra_id! },
            select: { status: true, grupo_vendedor_id: true, usuario_comprador_id: true, frete_metodo: true, liberacao_prevista: true, total_amount: true, pagamento: { select: { pix_status: true, splits: true } }, itens: { select: { titulo_snapshot: true, post_id: true } } },
        });
        expect(compra?.status).toBe('entregue');
        expect(compra?.grupo_vendedor_id).toBe(grupoId);
        expect(compra?.usuario_comprador_id).toBe(clienteId);
        expect(compra?.frete_metodo).toBeNull();
        expect(compra?.liberacao_prevista).not.toBeNull();
        expect(Number(compra?.total_amount)).toBe(75);
        expect(compra?.pagamento?.pix_status).toBe('paid');
        expect(compra?.itens[0]?.titulo_snapshot).toBe('Assinatura Feirinha Top');
        const sp: any = compra?.pagamento?.splits;
        const pessoaAmiga = await GrupoPessoaService.pessoaIdDoUsuario(grupoId, amigaId);
        expect(sp.produtores).toHaveLength(1);
        expect(sp.produtores[0].pessoa_id).toBe(pessoaAmiga);
        expect(sp.produtores[0].amount).toBeCloseTo(25, 1);
        expect(sp.grupo.amount).toBeCloseTo(50, 1);
        // Entra nas pendências de repasse do grupo em nome da amiga.
        const pend: any[] = await GrupoRepasseService.pendencias(grupoId, donaId) as any;
        const daAmiga = pend.find((p) => p.pessoa_id === pessoaAmiga);
        expect(daAmiga).toBeDefined();
        expect(daAmiga.total).toBeCloseTo(25, 1);
        // Registrar de novo a mesma assinatura não duplica.
        const { AssinaturaVendaService } = await import('../../src/services/marketplace/assinaturaVendaService');
        const full = await prisma.assinatura.findUnique({ where: { id: row.id } });
        expect(await AssinaturaVendaService.registrar(full as any)).toBe(ass!.compra_id);
    });

    it('sem indicação válida a venda é do grupo (sem quinhão); cortesia não vira venda', async () => {
        const row: any = await AssinaturaService.registrar({ alvo: { usuarioId: outroId }, plano: 'individual', tipo: 'paga', meses: 1, valorCentavos: 7500, atorId: outroId });
        const ass = await prisma.assinatura.findUnique({ where: { id: row.id }, select: { compra_id: true } });
        const pag = await prisma.pagamentoPix.findUnique({ where: { compra_id: ass!.compra_id! }, select: { splits: true } });
        const sp: any = pag?.splits;
        expect(sp.produtores).toHaveLength(0);
        expect(sp.grupo.proprio).toBeCloseTo(75, 1);
        const cortesia: any = await AssinaturaService.registrar({ alvo: { usuarioId: outroId }, plano: 'individual', tipo: 'cortesia', meses: 1, atorId: donaId });
        expect((await prisma.assinatura.findUnique({ where: { id: cortesia.id }, select: { compra_id: true } }))?.compra_id).toBeNull();
    });

    it('o anúncio interno não aparece na vitrine, não tem página e é um só', async () => {
        const internos = await prisma.produtoVenda.findMany({ where: { grupo_vendedor_id: grupoId, interno: true }, select: { id: true } });
        expect(internos).toHaveLength(1);
        const vitrine = await ProdutoVendaService.search({ grupoId });
        expect(vitrine.items.some((p: any) => p.id === internos[0].id)).toBe(false);
        await expect(ProdutoVendaService.getById(internos[0].id, donaId)).rejects.toThrow();
        // Mas Nossos anúncios do grupo o lista (é onde a operadora o vê).
        const meus = await ProdutoVendaService.listMine(donaId, grupoId);
        expect(meus.some((p: any) => p.id === internos[0].id && p.interno === true)).toBe(true);
    });
});
