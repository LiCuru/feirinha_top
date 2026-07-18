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
// ── About this service ──────────────────────────────────────────────────────
// Phase A multi-variant marketplace. The buyer transacts on a variant
// (produto_unidade_tipo), not on the listing. Stock is claimed per variant
// via SELECT … FOR UPDATE SKIP LOCKED on produto_unidade, which makes
// concurrent buyers race-safe without per-listing serialization.
//
// State machine on each pack (produto_unidade):
//   disponivel ──claim──► reservado ──paid──► vendido ──refund──► devolvido
//                            │
//                            ├──ttl-expire──► disponivel (expireStaleReservations)
//                            └──cancel/refund-while-reservado──► disponivel
const compraSelect = {
    id: true,
    usuario_comprador_id: true,
    usuario_vendedor_id: true,
    status: true,
    payment_method: true,
    total_amount: true,
    timestamp: true,
    paid_at: true,
    eventos: {
        select: { de_status: true, para_status: true, acao: true, ator_id: true, nota: true, criado_em: true },
        orderBy: { criado_em: 'asc' },
    },
    itens: {
        select: {
            id: true,
            produto_unidade_tipo_id: true,
            post_id: true,
            quantidade: true,
            preco_unitario_snapshot: true,
            quantidade_por_unidade_snapshot: true,
            titulo_snapshot: true,
            unidade_snapshot: true,
            rotulo_snapshot: true,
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
async function toCompra(c) {
    const eventos = c.eventos ?? [];
    const map = await (0, marketplaceUtils_1.fetchUserProfiles)([
        c.usuario_comprador_id,
        c.usuario_vendedor_id,
        ...eventos.map((e) => e.ator_id),
    ]);
    // The latest event that reached a given status drives the per-step who/when.
    // (Latest, not first, so a re-advance after an undo shows the current actor.)
    const latestPara = (status) => {
        for (let i = eventos.length - 1; i >= 0; i--)
            if (eventos[i].para_status === status)
                return eventos[i];
        return null;
    };
    const wfStep = (status) => {
        const e = latestPara(status);
        return { at: e?.criado_em ?? null, por: e?.ator_id ? (map.get(e.ator_id) ?? null) : null };
    };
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
        cancelado_em: latestPara('cancelado')?.criado_em ?? null,
        comprador: map.get(c.usuario_comprador_id) ?? null,
        vendedor: c.usuario_vendedor_id ? map.get(c.usuario_vendedor_id) ?? null : null,
        // Per-step summary (latest event per status), kept for back-compat with
        // existing consumers. The full ordered timeline — including reverts — is
        // `eventos` below.
        workflow: {
            criado: { at: c.timestamp, por: map.get(c.usuario_comprador_id) ?? null },
            pago: wfStep('pago'),
            separado: wfStep('separado'),
            conferido: wfStep('conferido'),
            entregue: wfStep('entregue'),
            cancelado: wfStep('cancelado'),
        },
        // Append-only audit timeline (oldest → newest), each entry resolved to
        // the acting profile. `acao: 'reverter'` rows are the undos.
        eventos: eventos.map((e) => ({
            acao: e.acao,
            de_status: e.de_status,
            para_status: e.para_status,
            por: e.ator_id ? (map.get(e.ator_id) ?? null) : null,
            at: e.criado_em,
            nota: e.nota ?? null,
        })),
        itens: (c.itens ?? []).map((i) => ({
            id: i.id,
            produto_unidade_tipo_id: i.produto_unidade_tipo_id,
            post_id: i.post_id,
            titulo: i.titulo_snapshot,
            unidade: i.unidade_snapshot,
            rotulo: i.rotulo_snapshot,
            quantidade: i.quantidade,
            quantidade_por_unidade: (0, marketplaceUtils_1.decToNum)(i.quantidade_por_unidade_snapshot),
            preco_unitario: (0, marketplaceUtils_1.decToNum)(i.preco_unitario_snapshot),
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
async function assertEnderecoOwned(userId, enderecoId) {
    const link = await prismaClient_1.prisma.usuarioEndereco.findFirst({
        where: { usuario_id: userId, endereco_id: enderecoId },
        select: { id: true },
    });
    if (!link)
        throw new errorHandler_1.ValidationError('Endereço de entrega inválido');
}
/**
 * Atomically claim `n` available units of a variant via SKIP LOCKED. The CTE
 * picks the first N free rows (skipping any other transaction's locks), and
 * the UPDATE flips them to 'reservado' with reservado_por + reservado_em set.
 * Returns the IDs of the units claimed. If fewer than `n` rows came back,
 * the caller must throw → the transaction rolls back and the partial claim
 * disappears.
 */
async function claimUnits(tx, tipoId, n, reservadoPor) {
    // Kept as raw SQL on purpose: `FOR UPDATE SKIP LOCKED` is the concurrency
    // guard that lets parallel buyers claim distinct units without blocking or
    // double-selling. Prisma's query builder has no equivalent, so converting
    // this would reintroduce the race it exists to prevent.
    const picked = await tx.$queryRawUnsafe(`WITH picked AS (
             SELECT id FROM produto_unidade
              WHERE produto_unidade_tipo_id = $1::uuid
                AND status = 'disponivel'
              LIMIT $2::int
              FOR UPDATE SKIP LOCKED
         )
         UPDATE produto_unidade pu
            SET status = 'reservado', reservado_por = $3::uuid, reservado_em = NOW()
           FROM picked p
          WHERE pu.id = p.id
         RETURNING pu.id`, tipoId, n, reservadoPor);
    return picked.map((r) => r.id);
}
/**
 * Link a set of reserved units to a compra_produto line (so the order
 * detail can later say "these are the specific packs you bought").
 */
async function linkUnitsToCompraProduto(tx, unitIds, compraProdutoId) {
    if (unitIds.length === 0)
        return;
    await tx.produtoUnidade.updateMany({
        where: { id: { in: unitIds } },
        data: { compra_produto_id: compraProdutoId },
    });
}
/**
 * Flip the units owned by a compra_produto line to a new status. Used on PIX
 * confirmation (reservado → vendido), refund (vendido → devolvido) and
 * cancellation (reservado → disponivel).
 */
async function transitionCompraProdutoUnits(tx, compraProdutoId, from, to) {
    const data = to === 'devolvido'
        ? { status: to, devolvido_em: new Date() }
        : to === 'disponivel'
            ? { status: to, reservado_por: null, reservado_em: null, compra_produto_id: null }
            : { status: to };
    const { count } = await tx.produtoUnidade.updateMany({
        where: { compra_produto_id: compraProdutoId, status: { in: from } },
        data,
    });
    return count;
}
class CompraService {
    /**
     * Place an order for a single variant.
     *   1. Validate the variant + the buyer isn't the seller + endereço.
     *   2. Create the Efí PIX charge (HTTP).
     *   3. In one transaction: SKIP LOCKED claim N units → create compra +
     *      compra_produto + pagamento_pix → link the claimed units to the
     *      line. If the claim returns < N, throw to roll back; the Efí charge
     *      becomes an orphan and simply expires.
     */
    static async create(userId, input) {
        const tipo = await prismaClient_1.prisma.produtoUnidadeTipo.findUnique({
            where: { id: input.produto_unidade_tipo_id },
            select: {
                id: true,
                ativo: true,
                deleted_at: true,
                quantidade_por_unidade: true,
                rotulo: true,
                produto: {
                    select: {
                        id: true,
                        ativo: true,
                        usuario_vendedor_id: true,
                        titulos: { orderBy: { created_at: 'desc' }, take: 1, select: { titulo: true } },
                        descricoes: { orderBy: { created_at: 'desc' }, take: 1, select: { descricao: true } },
                    },
                },
                unidade: { select: { unidade: true } },
                precos: { orderBy: { created_at: 'desc' }, take: 1, select: { preco_unitario: true } },
            },
        });
        if (!tipo || tipo.deleted_at || !tipo.ativo)
            throw new errorHandler_1.NotFoundError('Variante');
        if (!tipo.produto.ativo)
            throw new errorHandler_1.ValidationError('Produto indisponível');
        if (tipo.produto.usuario_vendedor_id === userId) {
            throw new errorHandler_1.ValidationError('Você não pode comprar seu próprio produto');
        }
        const quantidade = input.quantidade ?? 1;
        if (!Number.isInteger(quantidade) || quantidade < 1)
            throw new errorHandler_1.ValidationError('Quantidade inválida');
        if (input.endereco_id)
            await assertEnderecoOwned(userId, input.endereco_id);
        const preco = (0, marketplaceUtils_1.decToNum)(tipo.precos?.[0]?.preco_unitario);
        if (preco == null || preco <= 0)
            throw new errorHandler_1.ValidationError('Variante sem preço definido');
        const titulo = tipo.produto.titulos?.[0]?.titulo ?? 'Produto';
        const total = Math.round(preco * quantidade * 100) / 100;
        const split = await this.computeSplit(total, tipo.produto.usuario_vendedor_id);
        const charge = await efiPixService_1.EfiPixService.createCharge({
            valorCentavos: Math.round(total * 100),
            descricao: `Feirinha: ${titulo}`,
        });
        const compra = await prismaClient_1.prisma.$transaction(async (tx) => {
            // 1. SKIP LOCKED claim. If we can't get all N, abort → the rest
            //    of the transaction never runs.
            const unitIds = await claimUnits(tx, tipo.id, quantidade, userId);
            if (unitIds.length < quantidade) {
                throw new errorHandler_1.ConflictError('Quantidade indisponível em estoque');
            }
            const c = await tx.compra.create({
                data: {
                    usuario_comprador_id: userId,
                    usuario_vendedor_id: tipo.produto.usuario_vendedor_id,
                    status: 'pending',
                    payment_method: 'pix',
                    total_amount: total,
                    endereco_id: input.endereco_id || null,
                },
                select: { id: true },
            });
            await this.logEvento(tx, c.id, null, 'pending', 'criar', userId);
            const cp = await tx.compraProduto.create({
                data: {
                    compra_id: c.id,
                    post_id: tipo.produto.id,
                    produto_unidade_tipo_id: tipo.id,
                    quantidade,
                    preco_unitario_snapshot: preco,
                    quantidade_por_unidade_snapshot: tipo.quantidade_por_unidade,
                    titulo_snapshot: titulo,
                    descricao_snapshot: tipo.produto.descricoes?.[0]?.descricao ?? null,
                    unidade_snapshot: tipo.unidade?.unidade ?? null,
                    rotulo_snapshot: tipo.rotulo,
                },
                select: { id: true },
            });
            await linkUnitsToCompraProduto(tx, unitIds, cp.id);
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
     * Checkout a multi-variant cart. Items are grouped by seller (one compra
     * per seller). Within each seller-group, each cart line corresponds to
     * one variant, claimed atomically.
     */
    static async createFromCart(userId, cart, enderecoId) {
        if (!Array.isArray(cart) || cart.length === 0)
            throw new errorHandler_1.ValidationError('Carrinho vazio');
        if (enderecoId)
            await assertEnderecoOwned(userId, enderecoId);
        // Merge duplicate cart lines for the same variant by summing quantities.
        const merged = new Map();
        for (const it of cart) {
            const qty = it.quantidade ?? 1;
            if (!Number.isInteger(qty) || qty < 1)
                throw new errorHandler_1.ValidationError('Quantidade inválida');
            merged.set(it.produto_unidade_tipo_id, (merged.get(it.produto_unidade_tipo_id) ?? 0) + qty);
        }
        const tipoIds = [...merged.keys()];
        const tipos = await prismaClient_1.prisma.produtoUnidadeTipo.findMany({
            where: { id: { in: tipoIds } },
            select: {
                id: true,
                ativo: true,
                deleted_at: true,
                quantidade_por_unidade: true,
                rotulo: true,
                produto: {
                    select: {
                        id: true,
                        ativo: true,
                        usuario_vendedor_id: true,
                        titulos: { orderBy: { created_at: 'desc' }, take: 1, select: { titulo: true } },
                        descricoes: { orderBy: { created_at: 'desc' }, take: 1, select: { descricao: true } },
                    },
                },
                unidade: { select: { unidade: true } },
                precos: { orderBy: { created_at: 'desc' }, take: 1, select: { preco_unitario: true } },
            },
        });
        const byId = new Map(tipos.map((t) => [t.id, t]));
        for (const id of tipoIds) {
            const t = byId.get(id);
            if (!t || t.deleted_at || !t.ativo)
                throw new errorHandler_1.NotFoundError('Variante');
            if (!t.produto.ativo)
                throw new errorHandler_1.ValidationError('Produto indisponível');
            if (t.produto.usuario_vendedor_id === userId) {
                throw new errorHandler_1.ValidationError('Você não pode comprar seu próprio produto');
            }
            const preco = (0, marketplaceUtils_1.decToNum)(t.precos?.[0]?.preco_unitario);
            if (preco == null || preco <= 0)
                throw new errorHandler_1.ValidationError('Variante sem preço definido');
        }
        // Group by seller.
        const groups = new Map();
        for (const id of tipoIds) {
            const sellerId = byId.get(id).produto.usuario_vendedor_id;
            const arr = groups.get(sellerId) ?? [];
            arr.push(id);
            groups.set(sellerId, arr);
        }
        const plans = [];
        for (const [sellerId, groupIds] of groups) {
            const itens = groupIds.map((id) => {
                const t = byId.get(id);
                const preco = (0, marketplaceUtils_1.decToNum)(t.precos[0].preco_unitario);
                return { tipo: t, quantidade: merged.get(id), preco };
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
                await this.logEvento(tx, c.id, null, 'pending', 'criar', userId);
                for (const item of plan.itens) {
                    const unitIds = await claimUnits(tx, item.tipo.id, item.quantidade, userId);
                    if (unitIds.length < item.quantidade) {
                        throw new errorHandler_1.ConflictError('Quantidade indisponível em estoque');
                    }
                    const cp = await tx.compraProduto.create({
                        data: {
                            compra_id: c.id,
                            post_id: item.tipo.produto.id,
                            produto_unidade_tipo_id: item.tipo.id,
                            quantidade: item.quantidade,
                            preco_unitario_snapshot: item.preco,
                            quantidade_por_unidade_snapshot: item.tipo.quantidade_por_unidade,
                            titulo_snapshot: item.tipo.produto.titulos?.[0]?.titulo ?? 'Produto',
                            descricao_snapshot: item.tipo.produto.descricoes?.[0]?.descricao ?? null,
                            unidade_snapshot: item.tipo.unidade?.unidade ?? null,
                            rotulo_snapshot: item.tipo.rotulo,
                        },
                        select: { id: true },
                    });
                    await linkUnitsToCompraProduto(tx, unitIds, cp.id);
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
    static async getById(id, userId) {
        const c = await prismaClient_1.prisma.compra.findUnique({ where: { id }, select: compraSelect });
        if (!c)
            throw new errorHandler_1.NotFoundError('Pedido');
        if (c.usuario_comprador_id !== userId && c.usuario_vendedor_id !== userId) {
            throw new errorHandler_1.ForbiddenError('Você não tem acesso a este pedido');
        }
        return toCompra(c);
    }
    static async listMine(userId) {
        const rows = await prismaClient_1.prisma.compra.findMany({
            where: { usuario_comprador_id: userId },
            orderBy: { timestamp: 'desc' },
            select: compraSelect,
        });
        return Promise.all(rows.map(toCompra));
    }
    static async listSales(userId, grupoId = null) {
        // Lens partition (mirrors the finance resumo): grupo context lists
        // only sales that include the grupo's listings; personal context lists
        // the user's sales EXCLUDING those — a member's individual products
        // never appear in the grupo's "Vendas feitas" and vice-versa.
        const grupoPosts = await prismaClient_1.prisma.produtoVenda.findMany({
            where: grupoId
                ? { grupo_vendedor_id: grupoId }
                : { usuario_vendedor_id: userId, grupo_vendedor_id: { not: null } },
            select: { id: true },
        });
        const grupoPostIds = grupoPosts.map((p) => p.id);
        const rows = await prismaClient_1.prisma.compra.findMany({
            where: grupoId
                ? { itens: { some: { post_id: { in: grupoPostIds } } } }
                : {
                    usuario_vendedor_id: userId,
                    ...(grupoPostIds.length
                        ? { itens: { none: { post_id: { in: grupoPostIds } } } }
                        : {}),
                },
            orderBy: { timestamp: 'desc' },
            select: compraSelect,
        });
        return Promise.all(rows.map(toCompra));
    }
    /**
     * Append one row to compra_status_evento. Takes a Prisma client OR a
     * transaction client (structural type) so callers can log inside the same
     * tx that mutates the order. `atorId` NULL = a system/webhook event.
     */
    static async logEvento(db, compraId, deStatus, paraStatus, acao, atorId, nota = null) {
        await db.compraStatusEvento.create({
            data: { compra_id: compraId, de_status: deStatus, para_status: paraStatus, acao, ator_id: atorId, nota },
        });
    }
    /**
     * Update compra.status (the cache) and append the matching audit event in one
     * transaction. Reads the current status inside the tx so the event's
     * de_status is accurate. Used by the simple status transitions.
     */
    static async transicionar(id, paraStatus, acao, atorId) {
        await prismaClient_1.prisma.$transaction(async (tx) => {
            const cur = await tx.compra.findUnique({ where: { id }, select: { status: true } });
            if (!cur)
                throw new errorHandler_1.NotFoundError('Pedido');
            await tx.compra.update({ where: { id }, data: { status: paraStatus } });
            await this.logEvento(tx, id, cur.status, paraStatus, acao, atorId);
        });
    }
    static async marcarSeparado(id, userId) {
        await this.assertSeller(id, userId);
        await this.transicionar(id, 'separado', 'separar', userId);
        const res = await this.getById(id, userId);
        await this.notify(res.comprador?.id, userId, 'pedido_separado', 'Pedido separado', 'Seu pedido foi separado pelo vendedor.', id);
        return res;
    }
    static async marcarConferido(id, userId) {
        await this.assertSeller(id, userId);
        await this.transicionar(id, 'conferido', 'conferir', userId);
        const res = await this.getById(id, userId);
        await this.notify(res.comprador?.id, userId, 'pedido_conferido', 'Pedido conferido', 'Seu pedido foi conferido e está pronto.', id);
        return res;
    }
    static async marcarEntregue(id, userId) {
        await this.assertSeller(id, userId);
        await this.transicionar(id, 'entregue', 'entregar', userId);
        const res = await this.getById(id, userId);
        await this.notify(res.comprador?.id, userId, 'pedido_entregue', 'Pedido entregue', 'Seu pedido foi marcado como entregue.', id);
        return res;
    }
    /**
     * Undo the last seller workflow step (entregue→conferido→separado→pago) so a
     * seller can correct a mis-tick. `pago` is the floor — it's owned by the PIX
     * webhook and never reverted here. The undo is recorded as a `reverter` event
     * (not a column wipe), so the audit timeline keeps the full history.
     * Buyer-reported `nao_entregue` flags are left untouched: reverting a
     * delivery mark shouldn't erase what the buyer reported.
     */
    static async reverterStatus(id, userId) {
        await this.assertSeller(id, userId);
        const c = await prismaClient_1.prisma.compra.findUnique({ where: { id }, select: { status: true } });
        if (!c)
            throw new errorHandler_1.NotFoundError('Pedido');
        const PREV = { separado: 'pago', conferido: 'separado', entregue: 'conferido' };
        const prev = PREV[c.status];
        if (!prev)
            throw new errorHandler_1.ValidationError('Esta etapa não pode ser desfeita');
        await this.transicionar(id, prev, 'reverter', userId);
        return this.getById(id, userId);
    }
    /**
     * Cancel an unpaid order. Releases the reserved units back to disponivel
     * so other buyers can claim them immediately.
     */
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
        if (['pago', 'paid', 'entregue', 'cancelado', 'reembolsado'].includes(c.status)) {
            throw new errorHandler_1.ValidationError('Pedido não pode mais ser cancelado');
        }
        await prismaClient_1.prisma.$transaction(async (tx) => {
            await tx.compra.update({ where: { id }, data: { status: 'cancelado' } });
            await this.logEvento(tx, id, c.status, 'cancelado', 'cancelar', userId);
            const itens = await tx.compraProduto.findMany({ where: { compra_id: id }, select: { id: true } });
            for (const it of itens) {
                await transitionCompraProdutoUnits(tx, it.id, ['reservado'], 'disponivel');
            }
        });
        const counterparty = userId === c.usuario_comprador_id ? c.usuario_vendedor_id : c.usuario_comprador_id;
        await this.notify(counterparty, userId, 'pedido_cancelado', 'Pedido cancelado', 'Um pedido foi cancelado.', id);
        return this.getById(id, userId);
    }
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
     * Refund a paid order. Flips the order to 'reembolsado', the PIX to
     * 'refunded', and marks every owned produto_unidade as 'devolvido'. The
     * units are NOT re-added to disponivel — a devolvido unit is consumed
     * stock; the seller can call ProdutoVendaService.addUnits if they want
     * to re-list it.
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
            await this.logEvento(tx, compraId, compra.status, 'reembolsado', 'reembolsar', userId);
            const itens = await tx.compraProduto.findMany({ where: { compra_id: compraId }, select: { id: true } });
            for (const it of itens) {
                await transitionCompraProdutoUnits(tx, it.id, ['vendido', 'reservado'], 'devolvido');
            }
        });
        await this.notify(compra.usuario_comprador_id, userId, 'pedido_reembolsado', 'Pedido reembolsado', 'Seu pagamento foi reembolsado pelo vendedor.', compraId);
        return this.getById(compraId, userId);
    }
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
            // System/webhook event (ator_id NULL). The only path into 'pago' is
            // a pending order being confirmed, so de_status is 'pending'.
            await this.logEvento(tx, pag.compra_id, 'pending', 'pago', 'pagar', null);
            // Flip every reserved unit on this order to 'vendido'.
            const itens = await tx.compraProduto.findMany({
                where: { compra_id: pag.compra_id },
                select: { id: true },
            });
            for (const item of itens) {
                await transitionCompraProdutoUnits(tx, item.id, ['reservado'], 'vendido');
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
    /**
     * Release units reserved for orders whose PIX never confirmed. The TTL is
     * pragmatic — anything still 'reservado' beyond the threshold is treated
     * as stale and put back on the queue. Intended to be called periodically
     * (e.g. before listing the cart, or via a cron). Safe to run any time;
     * it never touches 'vendido' or 'devolvido' rows.
     */
    static async expireStaleReservations(ttlMinutes = 60) {
        const cutoff = new Date(Date.now() - ttlMinutes * 60000);
        const { count } = await prismaClient_1.prisma.produtoUnidade.updateMany({
            where: { status: 'reservado', reservado_em: { lt: cutoff } },
            data: {
                status: 'disponivel',
                reservado_por: null,
                reservado_em: null,
                compra_produto_id: null,
            },
        });
        return { liberados: count };
    }
}
exports.CompraService = CompraService;
//# sourceMappingURL=compraService.js.map