import { describe, it, expect, beforeAll, beforeEach, afterAll, jest } from '@jest/globals';
import { randomUUID } from 'crypto';
import { prisma } from '../../src/prismaClient';
import { createUserWithPassword } from '../helpers/testHelpers';
import { ProdutoVendaService } from '../../src/services/marketplace/produtoVendaService';
import { CompraService } from '../../src/services/marketplace/compraService';
import { AvaliacaoService } from '../../src/services/marketplace/avaliacaoService';
import { AvaliacaoVendedorService } from '../../src/services/marketplace/avaliacaoVendedorService';
import { NotificacaoService } from '../../src/services/marketplace/notificacaoService';
import { ChatService } from '../../src/services/marketplace/chatService';
import { RealtimeBus } from '../../src/services/marketplace/realtimeBus';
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
    // produto_venda delete cascades produto_imagem, so these are now unreferenced.
    await prisma.imagem.deleteMany({ where: { uploaded_by: { in: ids } } });
    await prisma.usuarioEndereco.deleteMany({ where: { usuario_id: { in: ids } } });
    await prisma.endereco.deleteMany({ where: { created_by: { in: ids } } });
    await prisma.notificacao.deleteMany({ where: { usuario_id: { in: ids } } });
    // conversa cascades mensagem; participants drop when the user does.
    await prisma.conversa.deleteMany({
        where: { OR: [{ usuario_comprador_id: { in: ids } }, { usuario_vendedor_id: { in: ids } }] },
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

    it('adds a comment to a review and lists it (Phase 3)', async () => {
        const p = await novoProduto();
        const res = await AvaliacaoService.rate(comprador.id, { produto_id: p.id, nota: 5 });
        const avaliacaoId = res.avaliacoes[0].id;

        await AvaliacaoService.comment(vendedor.id, avaliacaoId, 'Obrigado pela compra!');

        const list = await AvaliacaoService.listForProduto(p.id);
        expect(list.avaliacoes[0].comentarios.length).toBe(1);
        expect(list.avaliacoes[0].comentarios[0].comentario).toBe('Obrigado pela compra!');
        expect(list.avaliacoes[0].comentarios[0].autor?.id).toBe(vendedor.id);

        await expect(AvaliacaoService.comment(vendedor.id, avaliacaoId, '   ')).rejects.toThrow();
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

describe('Listing images (Phase 4)', () => {
    async function novaImagem() {
        return prisma.imagem.create({ data: { imagem_url: `http://x/${randomUUID()}.jpg`, uploaded_by: vendedor.id } });
    }

    it('creates with images, links, sets principal, unlinks; non-owner blocked', async () => {
        const img1 = await novaImagem();
        const p = await novoProduto({ imagem_ids: [img1.id] });
        expect(p.imagens.length).toBe(1);
        expect(p.imagens[0].principal).toBe(true);
        expect(p.imagens[0].imagem_url).toContain('http');

        const img2 = await novaImagem();
        const after = await ProdutoVendaService.addImagem(p.id, vendedor.id, img2.id);
        expect(after.imagens.length).toBe(2);

        const segundo = after.imagens.find((i: any) => i.imagem_url === img2.imagem_url)!;
        const afterPrincipal = await ProdutoVendaService.setImagemPrincipal(p.id, vendedor.id, segundo.id);
        expect(afterPrincipal.imagens.find((i: any) => i.id === segundo.id)?.principal).toBe(true);

        const afterRemove = await ProdutoVendaService.removeImagem(p.id, vendedor.id, segundo.id);
        expect(afterRemove.imagens.some((i: any) => i.id === segundo.id)).toBe(false);

        const img3 = await novaImagem();
        await expect(ProdutoVendaService.addImagem(p.id, comprador.id, img3.id)).rejects.toThrow();
    });
});

describe('Multi-item cart (Phase 6)', () => {
    it('groups cart items by seller into one order each', async () => {
        const vendedor2 = await createUserWithPassword({ email: `vend2-${randomUUID()}@example.com`, senha: 'Senha123!' });
        try {
            const pA = await ProdutoVendaService.create(vendedor.id, { titulo: 'Alface', preco: 10, unidade: 'kg', quantidade_disponivel: 5 });
            const pB = await ProdutoVendaService.create(vendedor.id, { titulo: 'Beterraba', preco: 5, unidade: 'unidade', quantidade_disponivel: 5 });
            const pC = await ProdutoVendaService.create(vendedor2.id, { titulo: 'Cenoura', preco: 7, unidade: 'unidade', quantidade_disponivel: 5 });

            const compras = await CompraService.createFromCart(comprador.id, [
                { produto_id: pA.id, quantidade: 2 },
                { produto_id: pB.id, quantidade: 1 },
                { produto_id: pC.id, quantidade: 3 },
            ]);

            expect(compras.length).toBe(2);
            const fromV1 = compras.find((c: any) => c.vendedor?.id === vendedor.id)!;
            const fromV2 = compras.find((c: any) => c.vendedor?.id === vendedor2.id)!;
            expect(fromV1.total).toBe(25); // 10*2 + 5*1
            expect(fromV1.itens.length).toBe(2);
            expect(fromV2.total).toBe(21); // 7*3
            expect(fromV2.itens.length).toBe(1);
            expect(fromV1.pix?.copia_cola).toContain('BRPIX');
        } finally {
            await prisma.compra.deleteMany({ where: { OR: [{ usuario_vendedor_id: vendedor2.id }, { usuario_comprador_id: vendedor2.id }] } });
            await prisma.produtoVenda.deleteMany({ where: { usuario_vendedor_id: vendedor2.id } });
            await prisma.usuario.deleteMany({ where: { id: vendedor2.id } });
        }
    });

    it('merges duplicate lines and rejects buying your own product', async () => {
        const p = await novoProduto({ preco: 10, quantidade_disponivel: 5 });
        const compras = await CompraService.createFromCart(comprador.id, [
            { produto_id: p.id, quantidade: 1 },
            { produto_id: p.id, quantidade: 2 },
        ]);
        expect(compras.length).toBe(1);
        expect(compras[0].itens.length).toBe(1);
        expect(compras[0].itens[0].quantidade).toBe(3);
        expect(compras[0].total).toBe(30);

        await expect(CompraService.createFromCart(vendedor.id, [{ produto_id: p.id, quantidade: 1 }])).rejects.toThrow();
    });
});

describe('Delivery address (Phase 7)', () => {
    async function novoEndereco(userId: string) {
        const e = await prisma.endereco.create({ data: { cep: '01310-100', logradouro: 'Av Paulista', created_by: userId } });
        await prisma.usuarioEndereco.create({
            data: { usuario_id: userId, endereco_id: e.id, modified_by: userId, modification_type: 'CREATE' },
        });
        return e;
    }

    it('attaches the buyer address and rejects an address that is not theirs', async () => {
        const p = await novoProduto();
        const meu = await novoEndereco(comprador.id);
        const compra = await CompraService.create(comprador.id, { produto_id: p.id, quantidade: 1, endereco_id: meu.id });
        expect(compra.endereco?.id).toBe(meu.id);

        const alheio = await novoEndereco(vendedor.id);
        await expect(
            CompraService.create(comprador.id, { produto_id: p.id, quantidade: 1, endereco_id: alheio.id }),
        ).rejects.toThrow();
    });
});

describe('Notifications (Phase 11a)', () => {
    it('notifies seller on payment + buyer on delivery; list/count/markRead/markAllRead', async () => {
        const p = await novoProduto();
        const compra = await CompraService.create(comprador.id, { produto_id: p.id, quantidade: 1 });
        await CompraService.handleWebhook({ pix: [{ txid: compra.pix!.txid, endToEndId: 'E1' }] });

        const vend = await NotificacaoService.list(vendedor.id, {});
        expect(vend.some((n: any) => n.tipo === 'pedido_pago')).toBe(true);
        expect(await NotificacaoService.unreadCount(vendedor.id)).toBeGreaterThanOrEqual(1);

        await CompraService.marcarSeparado(compra.id, vendedor.id);
        await CompraService.marcarConferido(compra.id, vendedor.id);
        await CompraService.marcarEntregue(compra.id, vendedor.id);
        const comp = await NotificacaoService.list(comprador.id, {});
        expect(comp.some((n: any) => n.tipo === 'pedido_entregue')).toBe(true);

        // mark one read → drops from the unread list
        const first = comp[0];
        await NotificacaoService.markRead(first.id, comprador.id);
        const unread = await NotificacaoService.list(comprador.id, { onlyUnread: true });
        expect(unread.some((n: any) => n.id === first.id)).toBe(false);

        // can't read someone else's notification
        await expect(NotificacaoService.markRead(vend[0].id, comprador.id)).rejects.toThrow();

        await NotificacaoService.markAllRead(comprador.id);
        expect(await NotificacaoService.unreadCount(comprador.id)).toBe(0);
    });

    it('does not notify a user about their own action', async () => {
        const r = await NotificacaoService.create({ usuarioId: vendedor.id, tipo: 'teste', titulo: 't', createdBy: vendedor.id });
        expect(r).toBeNull();
    });
});

describe('EFI webhook authorization (Phase 10)', () => {
    it('accepts any when no secret is configured, enforces match when set', () => {
        delete process.env.EFI_WEBHOOK_SECRET;
        expect(EfiPixService.isWebhookAuthorized(null)).toBe(true);
        expect(EfiPixService.isWebhookAuthorized('anything')).toBe(true);

        process.env.EFI_WEBHOOK_SECRET = 's3cr3t';
        try {
            expect(EfiPixService.isWebhookAuthorized('s3cr3t')).toBe(true);
            expect(EfiPixService.isWebhookAuthorized('wrong')).toBe(false);
            expect(EfiPixService.isWebhookAuthorized(null)).toBe(false);
        } finally {
            delete process.env.EFI_WEBHOOK_SECRET;
        }
    });
});

describe('Refund (Phase 9)', () => {
    it('refunds a paid order: marks refunded, restocks, seller-only, idempotent', async () => {
        jest.spyOn(EfiPixService, 'refund').mockResolvedValue({ id: 'rf' + randomUUID().replace(/-/g, ''), status: 'DEVOLVIDO' } as any);

        const p = await novoProduto({ quantidade_disponivel: 5 });
        const compra = await CompraService.create(comprador.id, { produto_id: p.id, quantidade: 2 });
        await CompraService.handleWebhook({ pix: [{ txid: compra.pix!.txid, endToEndId: 'E12345678' }] });
        expect((await ProdutoVendaService.getById(p.id)).quantidade_disponivel).toBe(3);

        // Only the seller may refund.
        await expect(CompraService.refund(compra.id, comprador.id)).rejects.toThrow();

        const refunded = await CompraService.refund(compra.id, vendedor.id);
        expect(refunded.status).toBe('reembolsado');
        expect(refunded.pix?.status).toBe('refunded');
        expect((await ProdutoVendaService.getById(p.id)).quantidade_disponivel).toBe(5); // restocked

        // Double-refund is rejected.
        await expect(CompraService.refund(compra.id, vendedor.id)).rejects.toThrow();
    });

    it('rejects refunding an unpaid order', async () => {
        jest.spyOn(EfiPixService, 'refund').mockResolvedValue({ id: 'rf', status: 'DEVOLVIDO' } as any);
        const p = await novoProduto();
        const compra = await CompraService.create(comprador.id, { produto_id: p.id, quantidade: 1 });
        await expect(CompraService.refund(compra.id, vendedor.id)).rejects.toThrow();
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

describe('Chat (Phase 11b)', () => {
    it('getOrCreate is participant-only and idempotent per order', async () => {
        const p = await novoProduto();
        const compra = await CompraService.create(comprador.id, { produto_id: p.id, quantidade: 1 });

        // Buyer creates it; seller's subsequent call returns the same thread.
        const c1 = await ChatService.getOrCreateConversa(compra.id, comprador.id);
        const c2 = await ChatService.getOrCreateConversa(compra.id, vendedor.id);
        expect(c1.id).toBe(c2.id);
        // Each side sees the *other* participant in `outro_participante`.
        expect(c1.outro_participante?.id).toBe(vendedor.id);
        expect(c2.outro_participante?.id).toBe(comprador.id);

        // Non-participant is rejected even with a valid compraId.
        const estranho = await createUserWithPassword({ email: `est-${randomUUID()}@example.com`, senha: 'Senha123!' });
        try {
            await expect(ChatService.getOrCreateConversa(compra.id, estranho.id)).rejects.toThrow();
        } finally {
            await prisma.usuario.deleteMany({ where: { id: estranho.id } });
        }
    });

    it('send + listMensagens marks the counterpart read and emits nova_mensagem', async () => {
        const p = await novoProduto();
        const compra = await CompraService.create(comprador.id, { produto_id: p.id, quantidade: 1 });
        const conv = await ChatService.getOrCreateConversa(compra.id, comprador.id);

        await ChatService.send(conv.id, comprador.id, 'Oi, posso retirar amanhã?');
        await ChatService.send(conv.id, vendedor.id, 'Claro, te aguardo!');

        // From the seller's perspective: the buyer's message is unread until they
        // open the thread; listing it both returns the page and marks it read.
        expect(await ChatService.unreadTotal(vendedor.id)).toBe(1);
        const msgsForSeller = await ChatService.listMensagens(conv.id, vendedor.id, {});
        expect(msgsForSeller.length).toBe(2);
        expect(await ChatService.unreadTotal(vendedor.id)).toBe(0);

        // The buyer still has the seller's reply as unread (until they list it).
        expect(await ChatService.unreadTotal(comprador.id)).toBe(1);
        await ChatService.listMensagens(conv.id, comprador.id, {});
        expect(await ChatService.unreadTotal(comprador.id)).toBe(0);

        // listConversas surfaces the thread + last-message preview + unread count.
        const threadsForSeller = await ChatService.listConversas(vendedor.id);
        const t = threadsForSeller.find((x) => x.id === conv.id);
        expect(t).toBeTruthy();
        expect(t?.ultima_mensagem?.corpo).toBe('Claro, te aguardo!');
        expect(t?.nao_lidas).toBe(0);

        // Each send emits a `nova_mensagem` notification to the recipient.
        const sellerNotifs = await NotificacaoService.list(vendedor.id, {});
        expect(sellerNotifs.some((n: any) => n.tipo === 'nova_mensagem')).toBe(true);
    });

    it('rejects empty and oversized messages, and non-participants on send', async () => {
        const p = await novoProduto();
        const compra = await CompraService.create(comprador.id, { produto_id: p.id, quantidade: 1 });
        const conv = await ChatService.getOrCreateConversa(compra.id, comprador.id);

        await expect(ChatService.send(conv.id, comprador.id, '   ')).rejects.toThrow();
        await expect(ChatService.send(conv.id, comprador.id, 'x'.repeat(4001))).rejects.toThrow();

        const estranho = await createUserWithPassword({ email: `est-${randomUUID()}@example.com`, senha: 'Senha123!' });
        try {
            await expect(ChatService.send(conv.id, estranho.id, 'oi')).rejects.toThrow();
        } finally {
            await prisma.usuario.deleteMany({ where: { id: estranho.id } });
        }
    });
});

describe('RealtimeBus (Phase 11c)', () => {
    it('emits to a registered listener and stops after unsubscribe', () => {
        const got: any[] = [];
        const unsubscribe = RealtimeBus.subscribe('user-1', (p) => got.push(p));

        RealtimeBus.emit('user-1', 'notificacao', { hello: 'world' });
        RealtimeBus.emit('user-2', 'notificacao', { other: 'ignored' });  // wrong user
        expect(got).toEqual([{ event: 'notificacao', data: { hello: 'world' } }]);

        unsubscribe();
        RealtimeBus.emit('user-1', 'mensagem', { not: 'received' });
        expect(got.length).toBe(1);
    });

    it('a real send fans out to both notificacao and mensagem on the bus', async () => {
        const p = await novoProduto();
        const compra = await CompraService.create(comprador.id, { produto_id: p.id, quantidade: 1 });
        const conv = await ChatService.getOrCreateConversa(compra.id, comprador.id);

        const seen: { event: string; data: any }[] = [];
        const unsub = RealtimeBus.subscribe(vendedor.id, (e) => seen.push(e as any));
        try {
            await ChatService.send(conv.id, comprador.id, 'realtime check');
        } finally {
            unsub();
        }
        expect(seen.find((e) => e.event === 'mensagem')).toBeTruthy();
        expect(seen.find((e) => e.event === 'notificacao')).toBeTruthy();
    });
});
