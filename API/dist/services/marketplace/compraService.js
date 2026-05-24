"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.CompraService = void 0;
const qrcode_1 = __importDefault(require("qrcode"));
const prismaClient_1 = require("../../prismaClient");
const errorHandler_1 = require("../../middleware/errorHandler");
const marketplaceUtils_1 = require("./marketplaceUtils");
const efiPixService_1 = require("./efiPixService");
const compraSelect = {
    id: true,
    usuario_comprador_id: true,
    usuario_vendedor_id: true,
    status: true,
    payment_method: true,
    total_amount: true,
    timestamp: true,
    paid_at: true,
    cancelled_at: true,
    separado_at: true,
    conferido_at: true,
    entregue_por: true,
    itens: {
        select: {
            id: true,
            produto_id: true,
            quantidade: true,
            preco_unitario_snapshot: true,
            titulo_snapshot: true,
            unidade_snapshot: true,
        },
    },
    pagamento: {
        select: {
            pix_status: true,
            qr_code_text: true,
            txid: true,
            pix_amount: true,
            expires_at: true,
            paid_at: true,
        },
    },
};
/** Build the API view of a compra, generating a QR data-URI from the copia-e-cola. */
async function toCompra(c) {
    const map = await (0, marketplaceUtils_1.fetchUserProfiles)([c.usuario_comprador_id, c.usuario_vendedor_id]);
    let qr_code_base64 = null;
    const copia = c.pagamento?.qr_code_text;
    if (copia && c.pagamento?.pix_status !== 'paid') {
        qr_code_base64 = await qrcode_1.default.toDataURL(copia).catch(() => null);
    }
    return {
        id: c.id,
        status: c.status,
        payment_method: c.payment_method,
        total: (0, marketplaceUtils_1.decToNum)(c.total_amount),
        criado_em: c.timestamp,
        pago_em: c.paid_at,
        cancelado_em: c.cancelled_at,
        comprador: map.get(c.usuario_comprador_id) ?? null,
        vendedor: c.usuario_vendedor_id ? map.get(c.usuario_vendedor_id) ?? null : null,
        itens: (c.itens ?? []).map((i) => ({
            id: i.id,
            produto_id: i.produto_id,
            titulo: i.titulo_snapshot,
            unidade: i.unidade_snapshot,
            quantidade: i.quantidade,
            preco_unitario: (0, marketplaceUtils_1.decToNum)(i.preco_unitario_snapshot),
        })),
        pix: c.pagamento
            ? {
                status: c.pagamento.pix_status,
                copia_cola: c.pagamento.qr_code_text,
                qr_code_base64,
                txid: c.pagamento.txid,
                valor: (0, marketplaceUtils_1.decToNum)(c.pagamento.pix_amount),
                expira_em: c.pagamento.expires_at,
                pago_em: c.pagamento.paid_at,
            }
            : null,
    };
}
class CompraService {
    /**
     * Place an order for a listing and open its PIX charge. The Efí charge is
     * created first (so a payment failure never leaves an orphan order); the
     * compra + compra_produto + pagamento_pix are then written in one transaction.
     */
    static async create(userId, input) {
        const produto = await prismaClient_1.prisma.produtoVenda.findUnique({
            where: { id: input.produto_id },
            select: {
                id: true,
                ativo: true,
                quantidade_disponivel: true,
                usuario_vendedor_id: true,
                unidade: { select: { unidade: true } },
                titulos: { orderBy: { created_at: 'desc' }, take: 1, select: { titulo: true } },
                descricoes: { orderBy: { created_at: 'desc' }, take: 1, select: { descricao: true } },
                precos: { orderBy: { created_at: 'desc' }, take: 1, select: { preco_unitario: true } },
            },
        });
        if (!produto)
            throw new errorHandler_1.NotFoundError('Produto');
        if (!produto.ativo || produto.quantidade_disponivel <= 0)
            throw new errorHandler_1.ValidationError('Produto indisponível');
        if (produto.usuario_vendedor_id === userId)
            throw new errorHandler_1.ValidationError('Você não pode comprar seu próprio produto');
        const quantidade = input.quantidade ?? 1;
        if (!Number.isInteger(quantidade) || quantidade < 1)
            throw new errorHandler_1.ValidationError('Quantidade inválida');
        if (quantidade > produto.quantidade_disponivel)
            throw new errorHandler_1.ValidationError('Quantidade indisponível em estoque');
        const preco = (0, marketplaceUtils_1.decToNum)(produto.precos?.[0]?.preco_unitario);
        if (preco == null || preco <= 0)
            throw new errorHandler_1.ValidationError('Produto sem preço definido');
        const titulo = produto.titulos?.[0]?.titulo ?? 'Produto';
        const total = Math.round(preco * quantidade * 100) / 100;
        // Commission split (Phase 5). Platform takes MARKETPLACE_COMMISSION_PCT
        // (default 0%); the rest is the seller's. The actual auto-payout to the
        // seller's PIX key is an EFI split-config step (full version).
        const vendedorPix = produto.usuario_vendedor_id
            ? await prismaClient_1.prisma.usuario.findUnique({
                where: { id: produto.usuario_vendedor_id },
                select: { pix_key: true },
            })
            : null;
        const commissionPct = Math.min(Math.max(Number(process.env.MARKETPLACE_COMMISSION_PCT ?? 0) || 0, 0), 100);
        const platformAmount = Math.round(total * (commissionPct / 100) * 100) / 100;
        const sellerAmount = Math.round((total - platformAmount) * 100) / 100;
        const splits = {
            commission_pct: commissionPct,
            seller: { pix_key: vendedorPix?.pix_key ?? null, amount: sellerAmount },
            platform: { amount: platformAmount },
        };
        const charge = await efiPixService_1.EfiPixService.createCharge({
            valorCentavos: Math.round(total * 100),
            descricao: `Feirinha: ${titulo}`,
        });
        const compra = await prismaClient_1.prisma.$transaction(async (tx) => {
            const c = await tx.compra.create({
                data: {
                    usuario_comprador_id: userId,
                    usuario_vendedor_id: produto.usuario_vendedor_id,
                    status: 'pending',
                    payment_method: 'pix',
                    total_amount: total,
                },
                select: { id: true },
            });
            await tx.compraProduto.create({
                data: {
                    compra_id: c.id,
                    post_id: produto.id, // legacy duplicate FK — also points at the listing
                    produto_id: produto.id,
                    quantidade,
                    preco_unitario_snapshot: preco,
                    titulo_snapshot: titulo,
                    descricao_snapshot: produto.descricoes?.[0]?.descricao ?? null,
                    unidade_snapshot: produto.unidade?.unidade ?? null,
                },
            });
            await tx.pagamentoPix.create({
                data: {
                    compra_id: c.id,
                    pix_key: process.env.EFI_PIX_KEY ?? null,
                    pix_amount: total,
                    pix_status: 'pending',
                    txid: charge.txid,
                    qr_code_text: charge.pixCopiaCola,
                    expires_at: new Date(Date.now() + charge.expiracaoSegundos * 1000),
                    seller_amount: sellerAmount,
                    platform_amount: platformAmount,
                    splits,
                },
            });
            return c;
        });
        return this.getById(compra.id, userId);
    }
    /** Order detail — visible to the buyer or the seller only. */
    static async getById(id, userId) {
        const c = await prismaClient_1.prisma.compra.findUnique({ where: { id }, select: compraSelect });
        if (!c)
            throw new errorHandler_1.NotFoundError('Pedido');
        if (c.usuario_comprador_id !== userId && c.usuario_vendedor_id !== userId) {
            throw new errorHandler_1.ForbiddenError('Você não tem acesso a este pedido');
        }
        return toCompra(c);
    }
    /** Orders the current user placed (their "Compras"). */
    static async listMine(userId) {
        const rows = await prismaClient_1.prisma.compra.findMany({
            where: { usuario_comprador_id: userId },
            orderBy: { timestamp: 'desc' },
            select: compraSelect,
        });
        return Promise.all(rows.map(toCompra));
    }
    /** Orders placed against the current user's listings (their "Vendas"). */
    static async listSales(userId) {
        const rows = await prismaClient_1.prisma.compra.findMany({
            where: { usuario_vendedor_id: userId },
            orderBy: { timestamp: 'desc' },
            select: compraSelect,
        });
        return Promise.all(rows.map(toCompra));
    }
    // ── Order workflow (seller-driven), buyer/seller can cancel while unpaid ──
    static async marcarSeparado(id, userId) {
        await this.assertSeller(id, userId);
        await prismaClient_1.prisma.compra.update({ where: { id }, data: { status: 'separado', separado_por: userId, separado_at: new Date() } });
        return this.getById(id, userId);
    }
    static async marcarConferido(id, userId) {
        await this.assertSeller(id, userId);
        await prismaClient_1.prisma.compra.update({ where: { id }, data: { status: 'conferido', conferido_por: userId, conferido_at: new Date() } });
        return this.getById(id, userId);
    }
    static async marcarEntregue(id, userId) {
        await this.assertSeller(id, userId);
        // Note: the `compra` table has entregue_por but no entregue_at column.
        await prismaClient_1.prisma.compra.update({ where: { id }, data: { status: 'entregue', entregue_por: userId } });
        return this.getById(id, userId);
    }
    static async cancelar(id, userId) {
        const c = await prismaClient_1.prisma.compra.findUnique({
            where: { id },
            select: { usuario_comprador_id: true, usuario_vendedor_id: true, status: true },
        });
        if (!c)
            throw new errorHandler_1.NotFoundError('Pedido');
        if (c.usuario_comprador_id !== userId && c.usuario_vendedor_id !== userId) {
            throw new errorHandler_1.ForbiddenError('Você não tem acesso a este pedido');
        }
        if (['pago', 'paid', 'entregue', 'cancelado'].includes(c.status)) {
            throw new errorHandler_1.ValidationError('Pedido não pode mais ser cancelado');
        }
        await prismaClient_1.prisma.compra.update({ where: { id }, data: { status: 'cancelado', cancelled_by: userId, cancelled_at: new Date() } });
        return this.getById(id, userId);
    }
    /** Buyer flags an order item as not delivered (only after it was marked entregue). */
    static async reportarNaoEntregue(compraId, itemId, userId, note) {
        const compra = await prismaClient_1.prisma.compra.findUnique({
            where: { id: compraId },
            select: { id: true, usuario_comprador_id: true, status: true },
        });
        if (!compra)
            throw new errorHandler_1.NotFoundError('Pedido');
        if (compra.usuario_comprador_id !== userId)
            throw new errorHandler_1.ForbiddenError('Apenas o comprador pode reportar');
        if (compra.status !== 'entregue')
            throw new errorHandler_1.ValidationError('Só é possível reportar após a entrega');
        const item = await prismaClient_1.prisma.compraProduto.findFirst({
            where: { id: itemId, compra_id: compraId },
            select: { id: true },
        });
        if (!item)
            throw new errorHandler_1.NotFoundError('Item do pedido');
        await prismaClient_1.prisma.compraProduto.update({
            where: { id: item.id },
            data: {
                nao_entregue: true,
                nao_entregue_informado_por: userId,
                nao_entregue_informado_at: new Date(),
                nao_entregue_note: note?.trim() || null,
            },
        });
        return this.getById(compraId, userId);
    }
    static async assertSeller(id, userId) {
        const c = await prismaClient_1.prisma.compra.findUnique({ where: { id }, select: { usuario_vendedor_id: true } });
        if (!c)
            throw new errorHandler_1.NotFoundError('Pedido');
        if (c.usuario_vendedor_id !== userId)
            throw new errorHandler_1.ForbiddenError('Apenas o vendedor pode atualizar o pedido');
    }
    /**
     * Process an Efí PIX webhook. Each paid txid is read back from Efí before the
     * order is marked paid (never trust the webhook body). Idempotent.
     */
    static async handleWebhook(body) {
        const items = Array.isArray(body?.pix) ? body.pix : [];
        let confirmados = 0;
        for (const it of items) {
            const txid = it?.txid;
            if (!txid)
                continue;
            const pago = await efiPixService_1.EfiPixService.isCharguePaid(txid).catch(() => false);
            if (!pago)
                continue;
            if (await this.markPaidByTxid(txid, it?.endToEndId ?? null, it))
                confirmados++;
        }
        return { confirmados };
    }
    static async markPaidByTxid(txid, e2e, payload) {
        return prismaClient_1.prisma.$transaction(async (tx) => {
            const pag = await tx.pagamentoPix.findUnique({
                where: { txid },
                select: { id: true, compra_id: true, pix_status: true, webhook_count: true },
            });
            if (!pag || pag.pix_status === 'paid')
                return false;
            await tx.pagamentoPix.update({
                where: { id: pag.id },
                data: {
                    pix_status: 'paid',
                    paid_at: new Date(),
                    end_to_end_id: e2e,
                    last_webhook_type: 'pix',
                    last_webhook_payload: payload ?? undefined,
                    last_webhook_at: new Date(),
                    webhook_count: (pag.webhook_count ?? 0) + 1,
                },
            });
            await tx.compra.update({ where: { id: pag.compra_id }, data: { status: 'pago', paid_at: new Date() } });
            // Decrement stock of every listing in the order.
            const itens = await tx.compraProduto.findMany({
                where: { compra_id: pag.compra_id },
                select: { produto_id: true, quantidade: true },
            });
            for (const item of itens) {
                const prod = await tx.produtoVenda.findUnique({
                    where: { id: item.produto_id },
                    select: { quantidade_disponivel: true },
                });
                if (prod) {
                    await tx.produtoVenda.update({
                        where: { id: item.produto_id },
                        data: { quantidade_disponivel: Math.max(0, prod.quantidade_disponivel - item.quantidade) },
                    });
                }
            }
            return true;
        });
    }
}
exports.CompraService = CompraService;
//# sourceMappingURL=compraService.js.map