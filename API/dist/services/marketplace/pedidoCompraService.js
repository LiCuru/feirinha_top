"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.PedidoCompraService = void 0;
const prismaClient_1 = require("../../prismaClient");
const errorHandler_1 = require("../../middleware/errorHandler");
const userProfileSelect_1 = require("../user/userProfileSelect");
const efiPixService_1 = require("./efiPixService");
const pedidoSelect = {
    id: true,
    produto_id: true,
    vendedor_id: true,
    quantidade: true,
    valor_total_centavos: true,
    status: true,
    pix_copia_cola: true,
    pix_qrcode_imagem: true,
    pix_expiracao: true,
    pago_em: true,
    created_at: true,
    created_by: true,
    produto: {
        select: {
            id: true,
            titulo: true,
            unidade: true,
            foto_url: true,
            criador: { select: userProfileSelect_1.userProfileSelect },
        },
    },
    comprador: { select: userProfileSelect_1.userProfileSelect },
};
function toPedido(p) {
    const { produto, comprador, ...rest } = p;
    return {
        ...rest,
        valor_total_reais: rest.valor_total_centavos / 100,
        produto: produto
            ? {
                id: produto.id,
                titulo: produto.titulo,
                unidade: produto.unidade,
                foto_url: produto.foto_url,
                vendedor: (0, userProfileSelect_1.toUserProfile)(produto.criador),
            }
            : null,
        comprador: (0, userProfileSelect_1.toUserProfile)(comprador),
    };
}
class PedidoCompraService {
    /**
     * Open an order against a listing and create its PIX charge. The Efí charge
     * is created first (under a fresh txid) so a payment failure never leaves an
     * orphan order; the order persists only once we have a copia-e-cola.
     */
    static async create(userId, input) {
        const produto = await prismaClient_1.prisma.produtoVenda.findFirst({
            where: { id: input.produto_id, deleted: false },
            select: {
                id: true,
                titulo: true,
                created_by: true,
                preco_centavos: true,
                quantidade_disponivel: true,
                status: true,
            },
        });
        if (!produto)
            throw new errorHandler_1.NotFoundError('Produto');
        if (produto.status !== 'ativo' || produto.quantidade_disponivel <= 0) {
            throw new errorHandler_1.ValidationError('Produto indisponível');
        }
        if (produto.created_by === userId) {
            throw new errorHandler_1.ValidationError('Você não pode comprar seu próprio produto');
        }
        const quantidade = input.quantidade ?? 1;
        if (!Number.isInteger(quantidade) || quantidade < 1)
            throw new errorHandler_1.ValidationError('Quantidade inválida');
        if (quantidade > produto.quantidade_disponivel) {
            throw new errorHandler_1.ValidationError('Quantidade indisponível em estoque');
        }
        const valor = produto.preco_centavos * quantidade;
        const charge = await efiPixService_1.EfiPixService.createCharge({
            valorCentavos: valor,
            descricao: `Feirinha: ${produto.titulo}`,
        });
        const pedido = await prismaClient_1.prisma.pedidoCompra.create({
            data: {
                produto_id: produto.id,
                vendedor_id: produto.created_by,
                quantidade,
                valor_total_centavos: valor,
                status: 'aguardando_pagamento',
                efi_txid: charge.txid,
                pix_copia_cola: charge.pixCopiaCola,
                pix_qrcode_imagem: charge.qrcodeImagem,
                pix_expiracao: new Date(Date.now() + charge.expiracaoSegundos * 1000),
                created_by: userId,
            },
            select: pedidoSelect,
        });
        return toPedido(pedido);
    }
    /** Order detail — visible to the buyer or the seller only. */
    static async getById(id, userId) {
        const pedido = await prismaClient_1.prisma.pedidoCompra.findFirst({
            where: { id, deleted: false },
            select: pedidoSelect,
        });
        if (!pedido)
            throw new errorHandler_1.NotFoundError('Pedido');
        if (pedido.created_by !== userId && pedido.vendedor_id !== userId) {
            throw new errorHandler_1.ForbiddenError('Você não tem acesso a este pedido');
        }
        return toPedido(pedido);
    }
    /** Orders the current user placed (their "Compras"). */
    static async listMine(userId) {
        const rows = await prismaClient_1.prisma.pedidoCompra.findMany({
            where: { created_by: userId, deleted: false },
            orderBy: { created_at: 'desc' },
            select: pedidoSelect,
        });
        return rows.map(toPedido);
    }
    /** Orders placed against the current user's listings (their "Vendas"). */
    static async listSales(userId) {
        const rows = await prismaClient_1.prisma.pedidoCompra.findMany({
            where: { vendedor_id: userId, deleted: false },
            orderBy: { created_at: 'desc' },
            select: pedidoSelect,
        });
        return rows.map(toPedido);
    }
    /**
     * Process an Efí PIX webhook. The body lists paid txids; we NEVER trust it
     * blindly — each txid is read back from Efí (isCharguePaid) before the order
     * is marked paid. Returns how many orders were confirmed.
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
            if (await this.markPaidByTxid(txid))
                confirmados++;
        }
        return { confirmados };
    }
    /**
     * Mark an awaiting order paid and decrement the listing's stock atomically.
     * Idempotent — a re-delivered webhook for an already-paid order is a no-op.
     */
    static async markPaidByTxid(txid) {
        return prismaClient_1.prisma.$transaction(async (tx) => {
            const pedido = await tx.pedidoCompra.findFirst({
                where: { efi_txid: txid, status: 'aguardando_pagamento', deleted: false },
                select: { id: true, produto_id: true, quantidade: true },
            });
            if (!pedido)
                return false;
            await tx.pedidoCompra.update({
                where: { id: pedido.id },
                data: { status: 'pago', pago_em: new Date() },
            });
            const produto = await tx.produtoVenda.findUnique({
                where: { id: pedido.produto_id },
                select: { quantidade_disponivel: true },
            });
            if (produto) {
                const restante = Math.max(0, produto.quantidade_disponivel - pedido.quantidade);
                await tx.produtoVenda.update({
                    where: { id: pedido.produto_id },
                    data: {
                        quantidade_disponivel: restante,
                        ...(restante === 0 ? { status: 'esgotado' } : {}),
                    },
                });
            }
            return true;
        });
    }
}
exports.PedidoCompraService = PedidoCompraService;
//# sourceMappingURL=pedidoCompraService.js.map