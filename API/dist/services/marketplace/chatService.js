"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.ChatService = void 0;
const prismaClient_1 = require("../../prismaClient");
const errorHandler_1 = require("../../middleware/errorHandler");
const marketplaceUtils_1 = require("./marketplaceUtils");
const notificacaoService_1 = require("./notificacaoService");
const realtimeBus_1 = require("./realtimeBus");
const socialGraphService_1 = require("../social/socialGraphService");
// A sender can delete their own message only within this window of sending it.
const DELETE_WINDOW_MS = 15 * 60 * 1000;
/**
 * Buyer<->seller chat scoped to an order (Phase 11b). One thread per `compra`
 * (compra_id UNIQUE); participants are its buyer and seller. Authorization just
 * reuses the same buyer-or-seller rule the rest of CompraService uses.
 *
 * Messaging fans out via the existing notification table (one `nova_mensagem`
 * notificacao row per recipient, so it survives offline) plus a realtime
 * `mensagem` event on RealtimeBus for live chat updates when the recipient is
 * connected.
 */
const MAX_CORPO = 4000;
const DEFAULT_PAGE = 30;
const MAX_PAGE = 100;
function clampLimit(n) {
    const v = typeof n === 'number' && Number.isFinite(n) ? Math.floor(n) : DEFAULT_PAGE;
    return Math.min(Math.max(v, 1), MAX_PAGE);
}
class ChatService {
    /**
     * Return the (single) thread for a compra, creating it on first access. The
     * caller must be the order's buyer or seller; the `compra_id` UNIQUE on
     * `conversa` keeps `getOrCreate` idempotent under races.
     */
    static async getOrCreateConversa(compraId, userId) {
        const compra = await prismaClient_1.prisma.compra.findUnique({
            where: { id: compraId },
            select: { id: true, usuario_comprador_id: true, usuario_vendedor_id: true },
        });
        if (!compra)
            throw new errorHandler_1.NotFoundError('Pedido');
        if (compra.usuario_comprador_id !== userId && compra.usuario_vendedor_id !== userId) {
            throw new errorHandler_1.ForbiddenError('Você não tem acesso a este pedido');
        }
        // Group-sellers don't get an individual chat thread (no usuario_vendedor_id
        // to address). When we add group chat this guard is the seam to revisit.
        if (!compra.usuario_vendedor_id) {
            throw new errorHandler_1.ValidationError('Pedido sem vendedor individual — chat indisponível');
        }
        const row = await prismaClient_1.prisma.conversa.upsert({
            where: { compra_id: compraId },
            create: {
                compra_id: compraId,
                usuario_comprador_id: compra.usuario_comprador_id,
                usuario_vendedor_id: compra.usuario_vendedor_id,
            },
            update: {},
        });
        return this.toConversaView(row, userId);
    }
    /**
     * Get-or-create a *direct* (orderless) buyer→seller thread, used by "message
     * the seller" on a product card. Keyed by (buyer, seller) with compra_id
     * NULL — the `uq_conversa_direct` partial unique keeps it race-safe. Blocked
     * either-way → refused.
     */
    static async getOrCreateDirectConversa(buyerId, vendedorId) {
        if (!vendedorId)
            throw new errorHandler_1.ValidationError('Vendedor inválido');
        if (buyerId === vendedorId)
            throw new errorHandler_1.ValidationError('Você não pode conversar consigo mesmo');
        const seller = await prismaClient_1.prisma.usuario.findUnique({
            where: { id: vendedorId },
            select: { id: true, deleted: true },
        });
        if (!seller || seller.deleted)
            throw new errorHandler_1.NotFoundError('Vendedor');
        if (await socialGraphService_1.SocialGraphService.isBlocked(buyerId, vendedorId)) {
            throw new errorHandler_1.ForbiddenError('Conversa indisponível — há um bloqueio entre vocês.');
        }
        const where = { compra_id: null, usuario_comprador_id: buyerId, usuario_vendedor_id: vendedorId };
        const existing = await prismaClient_1.prisma.conversa.findFirst({ where });
        if (existing)
            return this.toConversaView(existing, buyerId);
        try {
            const created = await prismaClient_1.prisma.conversa.create({ data: where });
            return this.toConversaView(created, buyerId);
        }
        catch {
            // Lost a create race on the partial unique — re-read the winner.
            const row = await prismaClient_1.prisma.conversa.findFirst({ where });
            if (row)
                return this.toConversaView(row, buyerId);
            throw new errorHandler_1.ValidationError('Não foi possível abrir a conversa');
        }
    }
    /** List all threads where the user participates, newest activity first. */
    static async listConversas(userId) {
        const rows = await prismaClient_1.prisma.conversa.findMany({
            where: {
                OR: [{ usuario_comprador_id: userId }, { usuario_vendedor_id: userId }],
            },
            orderBy: [{ last_message_at: 'desc' }, { created_at: 'desc' }],
        });
        if (rows.length === 0)
            return [];
        const ids = rows.map((r) => r.id);
        // Unread-for-me = messages I didn't send that I haven't read yet.
        const unreadGroups = await prismaClient_1.prisma.mensagem.groupBy({
            by: ['conversa_id'],
            where: {
                conversa_id: { in: ids },
                lida: false,
                NOT: { remetente_id: userId },
            },
            _count: { _all: true },
        });
        const unreadByConversa = new Map();
        for (const g of unreadGroups)
            unreadByConversa.set(g.conversa_id, g._count._all);
        // Cheap last-message lookup per thread (N is small; one-row order-by-desc).
        const lastByConversa = new Map();
        for (const id of ids) {
            const last = await prismaClient_1.prisma.mensagem.findFirst({
                where: { conversa_id: id },
                orderBy: { created_at: 'desc' },
            });
            lastByConversa.set(id, last);
        }
        const otherIds = rows.map((r) => (r.usuario_comprador_id === userId ? r.usuario_vendedor_id : r.usuario_comprador_id));
        const profiles = await (0, marketplaceUtils_1.fetchUserProfiles)(otherIds);
        return rows.map((r) => {
            const otherId = r.usuario_comprador_id === userId ? r.usuario_vendedor_id : r.usuario_comprador_id;
            const last = lastByConversa.get(r.id) ?? null;
            return {
                id: r.id,
                compra_id: r.compra_id,
                outro_participante: profiles.get(otherId) ?? null,
                last_message_at: r.last_message_at,
                ultima_mensagem: last
                    ? {
                        id: last.id,
                        corpo: last.deleted ? '🚫 mensagem removida' : last.corpo,
                        do_outro: last.remetente_id !== userId,
                        created_at: last.created_at,
                    }
                    : null,
                nao_lidas: unreadByConversa.get(r.id) ?? 0,
            };
        });
    }
    /**
     * Page through messages of a thread, newest first. Side-effect: marks every
     * *incoming* (other party's) message as read for the caller — so opening the
     * thread is the read receipt, same as a typical chat UI.
     */
    static async listMensagens(conversaId, userId, args = {}) {
        const conv = await this.loadParticipantConversa(conversaId, userId);
        // Mark counterpart's unread messages as read first, then return the page.
        await prismaClient_1.prisma.mensagem.updateMany({
            where: {
                conversa_id: conv.id,
                lida: false,
                NOT: { remetente_id: userId },
            },
            data: { lida: true, lida_at: new Date() },
        });
        const rows = await prismaClient_1.prisma.mensagem.findMany({
            where: {
                conversa_id: conv.id,
                ...(args.before ? { created_at: { lt: args.before } } : {}),
            },
            orderBy: { created_at: 'desc' },
            take: clampLimit(args.limit ?? null),
        });
        return this.toMensagemViews(rows);
    }
    /**
     * Persist a new message, bump `last_message_at`, and fan out: a
     * `nova_mensagem` notificacao row for offline durability + a realtime
     * `mensagem` event for live updates. Recipient = the other participant.
     */
    static async send(conversaId, userId, corpoInput) {
        const corpo = typeof corpoInput === 'string' ? corpoInput.trim() : '';
        if (!corpo)
            throw new errorHandler_1.ValidationError('Mensagem vazia');
        if (corpo.length > MAX_CORPO)
            throw new errorHandler_1.ValidationError(`Mensagem muito longa (máx ${MAX_CORPO} caracteres)`);
        const conv = await this.loadParticipantConversa(conversaId, userId);
        const recipientCheck = conv.usuario_comprador_id === userId ? conv.usuario_vendedor_id : conv.usuario_comprador_id;
        if (await socialGraphService_1.SocialGraphService.isBlocked(userId, recipientCheck)) {
            throw new errorHandler_1.ForbiddenError('Não é possível enviar — há um bloqueio entre vocês.');
        }
        const mensagem = await prismaClient_1.prisma.$transaction(async (tx) => {
            const m = await tx.mensagem.create({
                data: { conversa_id: conv.id, remetente_id: userId, corpo },
            });
            await tx.conversa.update({
                where: { id: conv.id },
                data: { last_message_at: m.created_at },
            });
            return m;
        });
        const recipientEhComprador = conv.usuario_comprador_id !== userId;
        const recipientId = recipientEhComprador ? conv.usuario_comprador_id : conv.usuario_vendedor_id;
        // Lente de quem recebe: num chat de pedido, o lado do destinatário pode
        // ser um grupo (compra em nome de grupo / venda grupo-branded). Carimba
        // o grupo desse lado para o sino rotular e o toque abrir na lente certa.
        let grupoId = null;
        if (conv.compra_id) {
            const c = await prismaClient_1.prisma.compra.findUnique({
                where: { id: conv.compra_id },
                select: { grupo_comprador_id: true, grupo_vendedor_id: true },
            });
            grupoId = (recipientEhComprador ? c?.grupo_comprador_id : c?.grupo_vendedor_id) ?? null;
        }
        // Offline durability — also emits realtime 'notificacao' to bump the bell.
        await notificacaoService_1.NotificacaoService.emit({
            usuarioId: recipientId,
            tipo: 'nova_mensagem',
            titulo: 'Nova mensagem',
            corpo: corpo.length > 120 ? `${corpo.slice(0, 117)}...` : corpo,
            refTipo: 'conversa',
            refId: conv.id,
            dados: { compra_id: conv.compra_id },
            createdBy: userId,
            grupoId,
        });
        // Live chat update. Wrapped because bus errors must not break the send.
        try {
            const [view] = await this.toMensagemViews([mensagem]);
            realtimeBus_1.RealtimeBus.emit(recipientId, 'mensagem', { conversa_id: conv.id, mensagem: view });
        }
        catch (e) {
            console.error('RealtimeBus emit (mensagem) falhou:', e);
        }
        const [view] = await this.toMensagemViews([mensagem]);
        return view;
    }
    /**
     * Soft-delete one of the caller's own messages. Allowed only by the sender
     * and only within 15 minutes of sending. The row stays (deleted=true) so the
     * thread shows a "mensagem removida" placeholder; a realtime event tells the
     * other side to update live.
     */
    static async deleteMessage(conversaId, mensagemId, userId) {
        const conv = await this.loadParticipantConversa(conversaId, userId);
        const m = await prismaClient_1.prisma.mensagem.findUnique({ where: { id: mensagemId } });
        if (!m || m.conversa_id !== conv.id)
            throw new errorHandler_1.NotFoundError('Mensagem');
        if (m.deleted)
            return { ok: true }; // idempotent
        if (m.remetente_id !== userId)
            throw new errorHandler_1.ForbiddenError('Você só pode apagar suas próprias mensagens');
        if (Date.now() - new Date(m.created_at).getTime() > DELETE_WINDOW_MS) {
            throw new errorHandler_1.ForbiddenError('Mensagens só podem ser apagadas em até 15 minutos após o envio');
        }
        await prismaClient_1.prisma.mensagem.update({
            where: { id: mensagemId },
            data: { deleted: true, deleted_at: new Date(), deleted_by: userId },
        });
        const recipientId = conv.usuario_comprador_id === userId ? conv.usuario_vendedor_id : conv.usuario_comprador_id;
        try {
            realtimeBus_1.RealtimeBus.emit(recipientId, 'mensagem_deletada', { conversa_id: conv.id, mensagem_id: mensagemId });
        }
        catch (e) {
            console.error('RealtimeBus emit (mensagem_deletada) falhou:', e);
        }
        return { ok: true };
    }
    /** Mark every incoming message in a thread as read (idempotent). */
    static async markThreadRead(conversaId, userId) {
        const conv = await this.loadParticipantConversa(conversaId, userId);
        const r = await prismaClient_1.prisma.mensagem.updateMany({
            where: {
                conversa_id: conv.id,
                lida: false,
                NOT: { remetente_id: userId },
            },
            data: { lida: true, lida_at: new Date() },
        });
        return { ok: true, atualizadas: r.count };
    }
    /** Total unread messages across every thread of the user (for the chat badge). */
    static async unreadTotal(userId) {
        return prismaClient_1.prisma.mensagem.count({
            where: {
                lida: false,
                NOT: { remetente_id: userId },
                conversa: {
                    OR: [{ usuario_comprador_id: userId }, { usuario_vendedor_id: userId }],
                },
            },
        });
    }
    // ── internals ────────────────────────────────────────────────────────────
    static async loadParticipantConversa(conversaId, userId) {
        const conv = await prismaClient_1.prisma.conversa.findUnique({ where: { id: conversaId } });
        if (!conv)
            throw new errorHandler_1.NotFoundError('Conversa');
        if (conv.usuario_comprador_id !== userId && conv.usuario_vendedor_id !== userId) {
            throw new errorHandler_1.ForbiddenError('Você não participa desta conversa');
        }
        return conv;
    }
    static async toConversaView(c, userId) {
        const otherId = c.usuario_comprador_id === userId ? c.usuario_vendedor_id : c.usuario_comprador_id;
        const profiles = await (0, marketplaceUtils_1.fetchUserProfiles)([otherId]);
        return {
            id: c.id,
            compra_id: c.compra_id,
            outro_participante: profiles.get(otherId) ?? null,
            last_message_at: c.last_message_at,
            created_at: c.created_at,
        };
    }
    static async toMensagemViews(rows) {
        if (rows.length === 0)
            return [];
        const profiles = await (0, marketplaceUtils_1.fetchUserProfiles)(rows.map((r) => r.remetente_id));
        return rows.map((r) => ({
            id: r.id,
            conversa_id: r.conversa_id,
            remetente: profiles.get(r.remetente_id) ?? null,
            // Deleted messages keep their slot but never leak the original text.
            corpo: r.deleted ? '' : r.corpo,
            deleted: r.deleted,
            lida: r.lida,
            lida_at: r.lida_at,
            created_at: r.created_at,
        }));
    }
}
exports.ChatService = ChatService;
//# sourceMappingURL=chatService.js.map