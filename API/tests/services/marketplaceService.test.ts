import { describe, it, expect, beforeAll, beforeEach, afterAll, jest } from '@jest/globals';
import { randomUUID } from 'crypto';
import { prisma } from '../../src/prismaClient';
import { createUserWithPassword } from '../helpers/testHelpers';
import { ProdutoVendaService } from '../../src/services/marketplace/produtoVendaService';
import { CompraService } from '../../src/services/marketplace/compraService';
import { AvaliacaoService } from '../../src/services/marketplace/avaliacaoService';
import { AvaliacaoVendedorService } from '../../src/services/marketplace/avaliacaoVendedorService';
import { EfiPixService } from '../../src/services/marketplace/efiPixService';

// ── About this suite ─────────────────────────────────────────────────────────
// Runs against the real test database. EFI PIX is mocked (no credentials/network)
// so order creation and webhook confirmation can be exercised end-to-end. Test
// users use @example.com so TestSetup cleanup never touches real data.

let vendedor: any;
let comprador: any;

async function cleanMarketplace(ids: string[]): Promise<void> {
    if (!ids.length) return;
    // compra cascades to compra_produto + pagamento_pix; produto_venda cascades to
    // its title/desc/price/imagem/avaliacao history.
    await prisma.compra.deleteMany({
        where: { OR: [{ usuario_comprador_id: { in: ids } }, { usuario_vendedor_id: { in: ids } }] },
    });
    await prisma.produtoVenda.deleteMany({ where: { usuario_vendedor_id: { in: ids } } });
    await prisma.avaliacaoVendedor.deleteMany({
        where: { OR: [{ usuario_vendedor_id: { in: ids } }, { comprador_id: { in: ids } }] },
    });
}

async function novoProduto(extra: Record<string, unknown> = {}) {
    return ProdutoVendaService.create(vendedor.id, {
        titulo: 'Tomate Orgânico',
        descricao: 'Colhido hoje',
        preco: 10.5,
        unidade: 'kg',
        quantidade_disponivel: 5,
        ...extra,
    });
}

beforeAll(async () => {
    vendedor = await createUserWithPassword({ email: `vend-${randomUUID()}@example.com`, senha: 'Senha123!' });
    comprador = await createUserWithPassword({ email: `comp-${randomUUID()}@example.com`, senha: 'Senha123!' });
});

afterAll(async () => {
    await cleanMarketplace([vendedor.id, comprador.id]);
    await prisma.usuario.deleteMany({ where: { id: { in: [vendedor.id, comprador.id] } } });
});

beforeEach(async () => {
    await cleanMarketplace([vendedor.id, comprador.id]);
    // EFI mocked (restoreMocks:true → must re-spy each test).
    jest.spyOn(EfiPixService, 'createCharge').mockImplementation((async (a: any) => ({
        txid: 'tx' + randomUUID().replace(/-/g, ''),
        locId: null,
        pixCopiaCola: '00020126BRPIX' + a.valorCentavos,
        qrcodeImagem: null,
        expiracaoSegundos: 3600,
    })) as any);
    jest.spyOn(EfiPixService, 'isCharguePaid').mockResolvedValue(true as any);
});

describe('ProdutoVendaService', () => {
    it('creates a listing with its title/price and lists it for the seller', async () => {
        const p = await novoProduto();
        expect(p.titulo).toBe('Tomate Orgânico');
        expect(p.preco).toBe(10.5);
        expect(p.unidade).toBe('kg');
        expect(p.quantidade_disponivel).toBe(5);
        expect(p.ativo).toBe(true);
        expect(p.vendedor?.id).toBe(vendedor.id);

        const meus = await ProdutoVendaService.listMine(vendedor.id);
        expect(meus.some((x) => x.id === p.id)).toBe(true);
    });

    it('search returns active listings and honours the text filter', async () => {
        const p = await novoProduto();
        const hit = await ProdutoVendaService.search({ q: 'tomate' });
        expect(hit.items.some((x) => x.id === p.id)).toBe(true);
        const miss = await ProdutoVendaService.search({ q: 'zzz-nao-existe' });
        expect(miss.items.some((x) => x.id === p.id)).toBe(false);
    });

    it('update appends a new price (history) and the latest becomes current', async () => {
        const p = await novoProduto();
        await ProdutoVendaService.update(p.id, vendedor.id, { preco: 12.25 });
        const after = await ProdutoVendaService.getById(p.id);
        expect(after.preco).toBe(12.25);
    });

    it('only the seller may update a listing', async () => {
        const p = await novoProduto();
        await expect(ProdutoVendaService.update(p.id, comprador.id, { preco: 1 })).rejects.toThrow();
    });

    it('remove sets the listing inactive', async () => {
        const p = await novoProduto();
        await ProdutoVendaService.remove(p.id, vendedor.id);
        expect((await ProdutoVendaService.getById(p.id)).ativo).toBe(false);
    });
});

describe('CompraService + PIX', () => {
    it('creates an order with a PIX charge and shows it to buyer and seller', async () => {
        const p = await novoProduto();
        const compra = await CompraService.create(comprador.id, { produto_id: p.id, quantidade: 2 });

        expect(compra.total).toBe(21);
        expect(compra.status).toBe('pending');
        expect(compra.pix?.copia_cola).toContain('BRPIX');
        expect(compra.pix?.qr_code_base64).toMatch(/^data:image\/png;base64,/);

        expect((await CompraService.listMine(comprador.id)).some((c) => c.id === compra.id)).toBe(true);
        expect((await CompraService.listSales(vendedor.id)).some((c) => c.id === compra.id)).toBe(true);
    });

    it('forbids buying your own product', async () => {
        const p = await novoProduto();
        await expect(CompraService.create(vendedor.id, { produto_id: p.id, quantidade: 1 })).rejects.toThrow();
    });

    it('webhook marks the order paid and decrements stock (idempotent)', async () => {
        const p = await novoProduto();
        const compra = await CompraService.create(comprador.id, { produto_id: p.id, quantidade: 2 });
        const txid = compra.pix!.txid!;

        const r1 = await CompraService.handleWebhook({ pix: [{ txid }] });
        expect(r1.confirmados).toBe(1);

        const paid = await CompraService.getById(compra.id, comprador.id);
        expect(paid.status).toBe('pago');
        expect(paid.pix?.status).toBe('paid');
        expect((await ProdutoVendaService.getById(p.id)).quantidade_disponivel).toBe(3);

        // Re-delivery is a no-op.
        const r2 = await CompraService.handleWebhook({ pix: [{ txid }] });
        expect(r2.confirmados).toBe(0);
    });

    it('runs the seller workflow and allows cancelling an unpaid order', async () => {
        const p = await novoProduto();
        const compra = await CompraService.create(comprador.id, { produto_id: p.id, quantidade: 1 });

        expect((await CompraService.marcarSeparado(compra.id, vendedor.id)).status).toBe('separado');
        expect((await CompraService.marcarConferido(compra.id, vendedor.id)).status).toBe('conferido');
        expect((await CompraService.marcarEntregue(compra.id, vendedor.id)).status).toBe('entregue');

        const outra = await CompraService.create(comprador.id, { produto_id: p.id, quantidade: 1 });
        expect((await CompraService.cancelar(outra.id, comprador.id)).status).toBe('cancelado');
    });
});

describe('AvaliacaoService', () => {
    it('records a rating (one per user) and computes the average', async () => {
        const p = await novoProduto();
        const res = await AvaliacaoService.rate(comprador.id, { produto_id: p.id, nota: 5 });
        expect(res.total).toBe(1);
        expect(res.media).toBe(5);

        // Re-rating updates, does not duplicate.
        const res2 = await AvaliacaoService.rate(comprador.id, { produto_id: p.id, nota: 3 });
        expect(res2.total).toBe(1);
        expect(res2.media).toBe(3);
    });

    it('rejects an out-of-range rating', async () => {
        const p = await novoProduto();
        await expect(AvaliacaoService.rate(comprador.id, { produto_id: p.id, nota: 9 })).rejects.toThrow();
    });
});

describe('Search filters & pagination (Phase 1)', () => {
    it('filters by price range and sorts by price', async () => {
        const cheap = await novoProduto({ titulo: 'Alface barata', preco: 3 });
        const pricey = await novoProduto({ titulo: 'Mel caro', preco: 50 });

        const faixa = await ProdutoVendaService.search({ precoMin: 1, precoMax: 10 });
        expect(faixa.items.some((x) => x.id === cheap.id)).toBe(true);
        expect(faixa.items.some((x) => x.id === pricey.id)).toBe(false);

        const asc = await ProdutoVendaService.search({ ordenar: 'preco_asc' });
        const iCheap = asc.items.findIndex((x) => x.id === cheap.id);
        const iPricey = asc.items.findIndex((x) => x.id === pricey.id);
        expect(iCheap).toBeGreaterThanOrEqual(0);
        expect(iCheap).toBeLessThan(iPricey);
    });

    it('paginates the results', async () => {
        for (let i = 0; i < 3; i++) await novoProduto({ titulo: `Item ${i}` });
        const page1 = await ProdutoVendaService.search({ page: 1, pageSize: 2 });
        expect(page1.items.length).toBe(2);
        expect(page1.total).toBeGreaterThanOrEqual(3);
        expect(page1.pageSize).toBe(2);
        const page2 = await ProdutoVendaService.search({ page: 2, pageSize: 2 });
        expect(page2.items.length).toBeGreaterThanOrEqual(1);
    });
});

describe('Seller ratings (Phase 2)', () => {
    it('rates a seller (upsert), blocks self-rating, and surfaces on listings', async () => {
        const p = await novoProduto();

        const agg = await AvaliacaoVendedorService.rate(comprador.id, { vendedorId: vendedor.id, nota: 4 });
        expect(agg.total).toBe(1);
        expect(agg.media).toBe(4);

        const agg2 = await AvaliacaoVendedorService.rate(comprador.id, { vendedorId: vendedor.id, nota: 2 });
        expect(agg2.total).toBe(1); // upsert, not a duplicate
        expect(agg2.media).toBe(2);

        await expect(
            AvaliacaoVendedorService.rate(vendedor.id, { vendedorId: vendedor.id, nota: 5 }),
        ).rejects.toThrow();

        const found = (await ProdutoVendaService.search({})).items.find((x) => x.id === p.id);
        expect(found?.vendedor_avaliacao_count).toBe(1);
        expect(found?.vendedor_avaliacao_media).toBe(2);
    });
});

describe('Commission split (Phase 5)', () => {
    it('stores the seller/platform split from MARKETPLACE_COMMISSION_PCT', async () => {
        const p = await novoProduto({ preco: 100, quantidade_disponivel: 5 });
        process.env.MARKETPLACE_COMMISSION_PCT = '10';
        let compra;
        try {
            compra = await CompraService.create(comprador.id, { produto_id: p.id, quantidade: 1 });
        } finally {
            delete process.env.MARKETPLACE_COMMISSION_PCT;
        }
        const pag = await prisma.pagamentoPix.findUnique({
            where: { compra_id: compra.id },
            select: { seller_amount: true, platform_amount: true, splits: true },
        });
        expect(Number(pag?.platform_amount)).toBe(10);
        expect(Number(pag?.seller_amount)).toBe(90);
        expect((pag?.splits as any)?.commission_pct).toBe(10);
    });
});

describe('Non-delivery dispute (Phase 8)', () => {
    it('lets the buyer flag an item as not delivered after delivery', async () => {
        const p = await novoProduto();
        const compra = await CompraService.create(comprador.id, { produto_id: p.id, quantidade: 1 });
        await CompraService.handleWebhook({ pix: [{ txid: compra.pix!.txid }] });
        await CompraService.marcarSeparado(compra.id, vendedor.id);
        await CompraService.marcarConferido(compra.id, vendedor.id);
        await CompraService.marcarEntregue(compra.id, vendedor.id);

        const full = await CompraService.getById(compra.id, comprador.id);
        const itemId = full.itens[0].id;

        const r = await CompraService.reportarNaoEntregue(compra.id, itemId, comprador.id, 'não chegou');
        expect(r.status).toBe('entregue');
        const item = await prisma.compraProduto.findUnique({ where: { id: itemId }, select: { nao_entregue: true } });
        expect(item?.nao_entregue).toBe(true);

        // Only the buyer may report.
        await expect(CompraService.reportarNaoEntregue(compra.id, itemId, vendedor.id, 'x')).rejects.toThrow();
    });
});
