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
const notificacaoService_1 = require("./notificacaoService");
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
    // Phase 8 — full workflow audit (each step has `*_por` + `*_at` so the
    // seller's detail modal can show "who did what and when"). cancelled_by
    // and the *_por columns were always written by the service; we just
    // weren't selecting them.
    cancelled_by: true,
    separado_por: true,
    separado_at: true,
    conferido_por: true,
    conferido_at: true,
    entregue_por: true,
    entregue_at: true,
    itens: {
        select: {
            id: true,
            produto_id: true,
            quantidade: true,
            preco_unitario_snapshot: true,
            titulo_snapshot: true,
            unidade_snapshot: true,
            // Phase 8 — buyer-reported non-delivery flag. Surfaced on the
            // seller's "Minhas vendas" so a `entregue` order with a disputed
            // item is visibly different from one that arrived clean.
            nao_entregue: true,
            nao_entregue_informado_at: true,
            nao_entregue_note: true,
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
    endereco: {
        select: { id: true, cep: true, logradouro: true, complemento: true, bairro: true, localidade: true, uf: true, nome: true },
    },
};
/** Build the API view of a compra, generating a QR data-URI from the copia-e-cola. */
async function toCompra(c) {
    // Hydrate every actor in one round-trip — buyer, seller, plus whoever
    // moved the order along (separar / conferir / entregar / cancelar). The
    // workflow audit modal below reads these by id so each step can render
    // "por <Nome>" instead of a bare uuid.
    const map = await (0, marketplaceUtils_1.fetchUserProfiles)([
        c.usuario_comprador_id,
        c.usuario_vendedor_id,
        c.separado_por,
        c.conferido_por,
        c.entregue_por,
        c.cancelled_by,
    ]);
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
        // Phase 8 — workflow audit. Each step has `at` (timestamp) + `por`
        // (the user who triggered it, already hydrated to {id,slug,nome}).
        //   - criado: always set, by the buyer at order creation.
        //   - pago:   set when the PIX webhook confirms; by the buyer (the
        //             one whose PIX cleared) — there's no separate actor.
        //   - separado/conferido/entregue: set by the seller as they tick
        //             through the workflow.
        //   - cancelado: who hit Cancel (buyer or seller, while unpaid).
        //   - reembolsado: refund is seller-driven; we don't store its actor
        //             separately so by reuses the venda's vendedor.
        workflow: {
            criado: { at: c.timestamp, por: map.get(c.usuario_comprador_id) ?? null },
            pago: { at: c.paid_at ?? null, por: c.paid_at ? (map.get(c.usuario_comprador_id) ?? null) : null },
            separado: { at: c.separado_at ?? null, por: c.separado_por ? (map.get(c.separado_por) ?? null) : null },
            conferido: { at: c.conferido_at ?? null, por: c.conferido_por ? (map.get(c.conferido_por) ?? null) : null },
            entregue: { at: c.entregue_at ?? null, por: c.entregue_por ? (map.get(c.entregue_por) ?? null) : null },
            cancelado: { at: c.cancelled_at ?? null, por: c.cancelled_by ? (map.get(c.cancelled_by) ?? null) : null },
        },
        itens: (c.itens ?? []).map((i) => ({
            id: i.id,
            produto_id: i.produto_id,
            titulo: i.titulo_snapshot,
            unidade: i.unidade_snapshot,
            quantidade: i.quantidade,
            preco_unitario: (0, marketplaceUtils_1.decToNum)(i.preco_unitario_snapshot),
            // Phase 8 — non-delivery dispute, surfaced on both buyer (so the
            // "Não recebi" button hides after they've already reported) and
            // seller (so "Minhas vendas" shows a red tag next to the status).
            nao_entregue: !!i.nao_entregue,
            nao_entregue_at: i.nao_entregue_informado_at,
            nao_entregue_note: i.nao_entregue_note ?? null,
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
        endereco: c.endereco
            ? {
                id: c.endereco.id,
                resumo: [c.endereco.logradouro, c.endereco.bairro, c.endereco.localidade, c.endereco.uf]
                    .filter(Boolean)
                    .join(', '),
                cep: c.endereco.cep,
                nome: c.endereco.nome,
            }
            : null,
    };
}
/** A delivery address must belong to the buyer (have a usuario_endereco link). */
async function assertEnderecoOwned(userId, enderecoId) {
    const link = await prismaClient_1.prisma.usuarioEndereco.findFirst({
        where: { usuario_id: userId, endereco_id: enderecoId },
        select: { id: true },
    });
    if (!link)
        throw new errorHandler_1.ValidationError('Endereço de entrega inválido');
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
        if (input.endereco_id)
            await assertEnderecoOwned(userId, input.endereco_id);
        const preco = (0, marketplaceUtils_1.decToNum)(produto.precos?.[0]?.preco_unitario);
        if (preco == null || preco <= 0)
            throw new errorHandler_1.ValidationError('Produto sem preço definido');
        const titulo = produto.titulos?.[0]?.titulo ?? 'Produto';
        const total = Math.round(preco * quantidade * 100) / 100;
        const split = await this.computeSplit(total, produto.usuario_vendedor_id);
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
                    endereco_id: input.endereco_id || null,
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
                    seller_amount: split.seller_amount,
                    platform_amount: split.platform_amount,
                    splits: split.splits,
                },
            });
            return c;
        });
        return this.getById(compra.id, userId);
    }
    /**
     * Commission split (Phase 5). Platform takes MARKETPLACE_COMMISSION_PCT
     * (default 0%); the rest is the seller's. Actual auto-payout to the seller's
     * PIX key is an EFI split-config step (full version).
     */
    static async computeSplit(total, sellerId) {
        const vendedorPix = sellerId
            ? await prismaClient_1.prisma.usuario.findUnique({ where: { id: sellerId }, select: { pix_key: true } })
            : null;
        const commissionPct = Math.min(Math.max(Number(process.env.MARKETPLACE_COMMISSION_PCT ?? 0) || 0, 0), 100);
        const platform_amount = Math.round(total * (commissionPct / 100) * 100) / 100;
        const seller_amount = Math.round((total - platform_amount) * 100) / 100;
        return {
            seller_amount,
            platform_amount,
            splits: {
                commission_pct: commissionPct,
                seller: { pix_key: vendedorPix?.pix_key ?? null, amount: seller_amount },
                platform: { amount: platform_amount },
            },
        };
    }
    /**
     * Checkout a multi-item cart. Items are grouped by seller (compra is
     * single-seller), producing one `compra` + `pagamento_pix` per seller. All
     * Efí charges are created first, then everything is persisted in one
     * transaction — so a payment failure never leaves a half-written cart.
     * Returns the array of created orders (one PIX each).
     */
    static async createFromCart(userId, cart, enderecoId) {
        if (!Array.isArray(cart) || cart.length === 0)
            throw new errorHandler_1.ValidationError('Carrinho vazio');
        if (enderecoId)
            await assertEnderecoOwned(userId, enderecoId);
        // Merge duplicate produto_id lines by summing quantities.
        const merged = new Map();
        for (const it of cart) {
            const qty = it.quantidade ?? 1;
            if (!Number.isInteger(qty) || qty < 1)
                throw new errorHandler_1.ValidationError('Quantidade inválida');
            merged.set(it.produto_id, (merged.get(it.produto_id) ?? 0) + qty);
        }
        const ids = [...merged.keys()];
        const produtos = await prismaClient_1.prisma.produtoVenda.findMany({
            where: { id: { in: ids } },
            select: {
                id: true, ativo: true, quantidade_disponivel: true, usuario_vendedor_id: true,
                unidade: { select: { unidade: true } },
                titulos: { orderBy: { created_at: 'desc' }, take: 1, select: { titulo: true } },
                descricoes: { orderBy: { created_at: 'desc' }, take: 1, select: { descricao: true } },
                precos: { orderBy: { created_at: 'desc' }, take: 1, select: { preco_unitario: true } },
            },
        });
        const byId = new Map(produtos.map((p) => [p.id, p]));
        // Validate every line.
        for (const id of ids) {
            const p = byId.get(id);
            if (!p)
                throw new errorHandler_1.NotFoundError('Produto');
            if (!p.ativo || p.quantidade_disponivel <= 0)
                throw new errorHandler_1.ValidationError('Produto indisponível');
            if (p.usuario_vendedor_id === userId)
                throw new errorHandler_1.ValidationError('Você não pode comprar seu próprio produto');
            const qty = merged.get(id);
            if (qty > p.quantidade_disponivel)
                throw new errorHandler_1.ValidationError('Quantidade indisponível em estoque');
            const preco = (0, marketplaceUtils_1.decToNum)(p.precos?.[0]?.preco_unitario);
            if (preco == null || preco <= 0)
                throw new errorHandler_1.ValidationError('Produto sem preço definido');
        }
        // Group by seller, build a plan + Efí charge per group.
        const groups = new Map();
        for (const id of ids) {
            const sellerId = byId.get(id).usuario_vendedor_id;
            const arr = groups.get(sellerId) ?? [];
            arr.push(id);
            groups.set(sellerId, arr);
        }
        const plans = [];
        for (const [sellerId, groupIds] of groups) {
            const itens = groupIds.map((id) => {
                const p = byId.get(id);
                const preco = (0, marketplaceUtils_1.decToNum)(p.precos[0].preco_unitario);
                return {
                    produto_id: id,
                    quantidade: merged.get(id),
                    preco,
                    titulo: p.titulos?.[0]?.titulo ?? 'Produto',
                    descricao: p.descricoes?.[0]?.descricao ?? null,
                    unidade: p.unidade?.unidade ?? null,
                };
            });
            const total = Math.round(itens.reduce((s, i) => s + i.preco * i.quantidade, 0) * 100) / 100;
            const split = await this.computeSplit(total, sellerId);
            const charge = await efiPixService_1.EfiPixService.createCharge({
                valorCentavos: Math.round(total * 100),
                descricao: `Feirinha: ${itens.length} item(ns)`,
            });
            plans.push({ sellerId, total, itens, split, charge });
        }
        const createdIds = await prismaClient_1.prisma.$transaction(async (tx) => {
            const out = [];
            for (const plan of plans) {
                const c = await tx.compra.create({
                    data: {
                        usuario_comprador_id: userId,
                        usuario_vendedor_id: plan.sellerId,
                        status: 'pending',
                        payment_method: 'pix',
                        total_amount: plan.total,
                        endereco_id: enderecoId || null,
                    },
                    select: { id: true },
                });
                for (const it of plan.itens) {
                    await tx.compraProduto.create({
                        data: {
                            compra_id: c.id,
                            post_id: it.produto_id,
                            produto_id: it.produto_id,
                            quantidade: it.quantidade,
                            preco_unitario_snapshot: it.preco,
                            titulo_snapshot: it.titulo,
                            descricao_snapshot: it.descricao,
                            unidade_snapshot: it.unidade,
                        },
                    });
                }
                await tx.pagamentoPix.create({
                    data: {
                        compra_id: c.id,
                        pix_key: process.env.EFI_PIX_KEY ?? null,
                        pix_amount: plan.total,
                        pix_status: 'pending',
                        txid: plan.charge.txid,
                        qr_code_text: plan.charge.pixCopiaCola,
                        expires_at: new Date(Date.now() + plan.charge.expiracaoSegundos * 1000),
                        seller_amount: plan.split.seller_amount,
                        platform_amount: plan.split.platform_amount,
                        splits: plan.split.splits,
                    },
                });
                out.push(c.id);
            }
            return out;
        });
        return Promise.all(createdIds.map((id) => this.getById(id, userId)));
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
        const res = await this.getById(id, userId);
        await this.notify(res.comprador?.id, userId, 'pedido_separado', 'Pedido separado', 'Seu pedido foi separado pelo vendedor.', id);
        return res;
    }
    static async marcarConferido(id, userId) {
        await this.assertSeller(id, userId);
        await prismaClient_1.prisma.compra.update({ where: { id }, data: { status: 'conferido', conferido_por: userId, conferido_at: new Date() } });
        const res = await this.getById(id, userId);
        await this.notify(res.comprador?.id, userId, 'pedido_conferido', 'Pedido conferido', 'Seu pedido foi conferido e está pronto.', id);
        return res;
    }
    static async marcarEntregue(id, userId) {
        await this.assertSeller(id, userId);
        await prismaClient_1.prisma.compra.update({ where: { id }, data: { status: 'entregue', entregue_por: userId, entregue_at: new Date() } });
        const res = await this.getById(id, userId);
        await this.notify(res.comprador?.id, userId, 'pedido_entregue', 'Pedido entregue', 'Seu pedido foi marcado como entregue.', id);
        return res;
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
        const counterparty = userId === c.usuario_comprador_id ? c.usuario_vendedor_id : c.usuario_comprador_id;
        await this.notify(counterparty, userId, 'pedido_cancelado', 'Pedido cancelado', 'Um pedido foi cancelado.', id);
        return this.getById(id, userId);
    }
    /** Buyer flags an order item as not delivered (only after it was marked entregue). */
    static async reportarNaoEntregue(compraId, itemId, userId, note) {
        const compra = await prismaClient_1.prisma.compra.findUnique({
            where: { id: compraId },
            select: { id: true, usuario_comprador_id: true, usuario_vendedor_id: true, status: true },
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
        await this.notify(compra.usuario_vendedor_id, userId, 'pedido_nao_entregue', 'Item não recebido', 'O comprador reportou um item como não entregue.', compraId);
        return this.getById(compraId, userId);
    }
    /**
     * Refund a paid order (Phase 9). Seller-only; issues an Efí PIX devolução for
     * the original end-to-end id, marks the payment `refunded` + order
     * `reembolsado`, and restocks the items. Idempotent against double-refund.
     */
    static async refund(compraId, userId) {
        const compra = await prismaClient_1.prisma.compra.findUnique({
            where: { id: compraId },
            select: {
                id: true,
                usuario_vendedor_id: true,
                usuario_comprador_id: true,
                status: true,
                pagamento: { select: { id: true, end_to_end_id: true, pix_amount: true, pix_status: true, splits: true } },
            },
        });
        if (!compra)
            throw new errorHandler_1.NotFoundError('Pedido');
        if (compra.usuario_vendedor_id !== userId)
            throw new errorHandler_1.ForbiddenError('Apenas o vendedor pode reembolsar');
        if (!['pago', 'separado', 'conferido'].includes(compra.status)) {
            throw new errorHandler_1.ValidationError('Só pedidos pagos (e ainda não entregues) podem ser reembolsados');
        }
        const pag = compra.pagamento;
        if (!pag)
            throw new errorHandler_1.ValidationError('Pagamento não encontrado');
        if (pag.pix_status === 'refunded')
            throw new errorHandler_1.ValidationError('Pedido já reembolsado');
        if (!pag.end_to_end_id)
            throw new errorHandler_1.ValidationError('Sem identificador PIX (endToEndId) para reembolso');
        const valor = (0, marketplaceUtils_1.decToNum)(pag.pix_amount) ?? 0;
        const refundId = efiPixService_1.EfiPixService.newRefundId();
        const result = await efiPixService_1.EfiPixService.refund(pag.end_to_end_id, refundId, valor);
        await prismaClient_1.prisma.$transaction(async (tx) => {
            await tx.pagamentoPix.update({
                where: { id: pag.id },
                data: {
                    pix_status: 'refunded',
                    splits: {
                        ...(pag.splits ?? {}),
                        refund: { id: result.id, status: result.status, valor, at: new Date().toISOString() },
                    },
                },
            });
            await tx.compra.update({ where: { id: compraId }, data: { status: 'reembolsado' } });
            // Return the stock the order had reserved.
            const itens = await tx.compraProduto.findMany({
                where: { compra_id: compraId },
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
                        data: { quantidade_disponivel: prod.quantidade_disponivel + item.quantidade },
                    });
                }
            }
        });
        await this.notify(compra.usuario_comprador_id, userId, 'pedido_reembolsado', 'Pedido reembolsado', 'Seu pagamento foi reembolsado pelo vendedor.', compraId);
        return this.getById(compraId, userId);
    }
    /** Best-effort order notification (Phase 11a). */
    static async notify(recipientId, actorId, tipo, titulo, corpo, compraId) {
        if (!recipientId)
            return;
        await notificacaoService_1.NotificacaoService.emit({
            usuarioId: recipientId, tipo, titulo, corpo, refTipo: 'compra', refId: compraId, createdBy: actorId,
        });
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
        const compraId = await prismaClient_1.prisma.$transaction(async (tx) => {
            const pag = await tx.pagamentoPix.findUnique({
                where: { txid },
                select: { id: true, compra_id: true, pix_status: true, webhook_count: true },
            });
            if (!pag || pag.pix_status === 'paid')
                return null;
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
            return pag.compra_id;
        });
        if (!compraId)
            return false;
        const compra = await prismaClient_1.prisma.compra.findUnique({
            where: { id: compraId },
            select: { usuario_vendedor_id: true, usuario_comprador_id: true },
        });
        await this.notify(compra?.usuario_vendedor_id, compra?.usuario_comprador_id ?? '', 'pedido_pago', 'Pagamento recebido', 'Você recebeu um pagamento PIX de um pedido.', compraId);
        return true;
    }
}
exports.CompraService = CompraService;
//# sourceMappingURL=compraService.js.map