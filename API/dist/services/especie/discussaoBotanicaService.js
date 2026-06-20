"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.DiscussaoBotanicaService = void 0;
const prismaClient_1 = require("../../prismaClient");
const errorHandler_1 = require("../../middleware/errorHandler");
const userProfileSelect_1 = require("../user/userProfileSelect");
const especieProfileService_1 = require("./especieProfileService");
/**
 * Phase 6 of CROWDSOURCING_BOTANICAL_DATA_STRATEGY.md — threaded discussion
 * scoped per *cell*: a tuple of (especie_id, dimensao_tipo, regiao_chave?).
 * dimensao_tipo is one of the 11 categoria keys carried by
 * EspecieProfileService; regiao_chave is a UF code (matching the Phase 5
 * granularity) or NULL for a cross-region discussion.
 *
 * Reads are open to any authenticated user. Posts require auth; replies must
 * belong to the same cell as their parent. Soft-delete (`removido` flag)
 * preserves reply threading and the audit trail; the corpo is redacted at
 * the service layer when removido=TRUE so callers never see the original
 * body of a removed message.
 *
 * Moderation enforcement (only the message's author OR a holder of the
 * `moderacao / gerenciar` grant may remove a message) lives in the controller
 * layer so the same flow can be reused from a future moderation queue.
 */
class DiscussaoBotanicaService {
    /** Normalize a region argument: trim + uppercase, '' → null. */
    static normalizeRegiao(raw) {
        if (typeof raw !== 'string')
            return null;
        const trimmed = raw.trim().toUpperCase();
        if (!trimmed)
            return null;
        if (trimmed.length > 40) {
            throw new errorHandler_1.ValidationError('Região inválida (máximo 40 caracteres)');
        }
        return trimmed;
    }
    /**
     * List every message in a cell, oldest first. The frontend builds the
     * reply tree by following `em_resposta_a` — this service does not
     * pre-nest because that simplifies pagination/future ranking.
     */
    static async list(especieId, dimensao, regiaoRaw) {
        especieProfileService_1.EspecieProfileService.assertCategoria(dimensao);
        const especie = await prismaClient_1.prisma.especie.findUnique({
            where: { id: especieId }, select: { id: true },
        });
        if (!especie)
            throw new errorHandler_1.NotFoundError('Espécie');
        const regiao = this.normalizeRegiao(regiaoRaw);
        const rows = await prismaClient_1.prisma.botanicalDiscussao.findMany({
            where: { especie_id: especieId, dimensao_tipo: dimensao, regiao_chave: regiao },
            orderBy: [{ criado_em: 'asc' }, { id: 'asc' }],
            select: {
                id: true, especie_id: true, dimensao_tipo: true, regiao_chave: true,
                criado_por: true, criado_em: true, corpo: true, em_resposta_a: true,
                removido: true, removido_em: true,
            },
        });
        return this.hydrate(rows);
    }
    /**
     * Post a top-level message or a reply. When `emRespostaA` is provided,
     * the parent must exist, not be removed, and belong to the exact same
     * cell — replying across cells is rejected (the discussion stays scoped).
     */
    static async post(userId, especieId, dimensao, regiaoRaw, corpo, emRespostaARaw) {
        especieProfileService_1.EspecieProfileService.assertCategoria(dimensao);
        const body = typeof corpo === 'string' ? corpo.trim() : '';
        if (body.length < this.MIN_CORPO_CHARS) {
            throw new errorHandler_1.ValidationError('Mensagem muito curta');
        }
        if (body.length > this.MAX_CORPO_CHARS) {
            throw new errorHandler_1.ValidationError(`Mensagem deve ter no máximo ${this.MAX_CORPO_CHARS} caracteres`);
        }
        const especie = await prismaClient_1.prisma.especie.findUnique({
            where: { id: especieId }, select: { id: true },
        });
        if (!especie)
            throw new errorHandler_1.NotFoundError('Espécie');
        const regiao = this.normalizeRegiao(regiaoRaw);
        const emRespostaA = typeof emRespostaARaw === 'string' && emRespostaARaw.trim()
            ? emRespostaARaw.trim() : null;
        if (emRespostaA) {
            const p = await prismaClient_1.prisma.botanicalDiscussao.findUnique({
                where: { id: emRespostaA },
                select: { especie_id: true, dimensao_tipo: true, regiao_chave: true, removido: true },
            });
            if (!p)
                throw new errorHandler_1.NotFoundError('Mensagem');
            if (p.removido) {
                throw new errorHandler_1.ConflictError('Mensagem removida; não pode receber respostas');
            }
            if (p.especie_id !== especieId
                || p.dimensao_tipo !== dimensao
                || (p.regiao_chave ?? null) !== regiao) {
                throw new errorHandler_1.ValidationError('Resposta fora do contexto da mensagem original');
            }
        }
        const created = await prismaClient_1.prisma.botanicalDiscussao.create({
            data: {
                especie_id: especieId,
                dimensao_tipo: dimensao,
                regiao_chave: regiao,
                criado_por: userId,
                corpo: body,
                em_resposta_a: emRespostaA,
            },
            select: { id: true },
        });
        return { id: created.id };
    }
    /**
     * Soft-delete a message. Authorization (author OR moderator) is enforced
     * at the controller layer — by the time we land here, the caller is
     * known to be permitted. Idempotent on already-removed messages.
     */
    static async remove(messageId, removedBy) {
        const msg = await prismaClient_1.prisma.botanicalDiscussao.findUnique({
            where: { id: messageId },
            select: { id: true, criado_por: true, removido: true },
        });
        if (!msg)
            throw new errorHandler_1.NotFoundError('Mensagem');
        if (msg.removido) {
            throw new errorHandler_1.ConflictError('Mensagem já estava removida');
        }
        await prismaClient_1.prisma.botanicalDiscussao.update({
            where: { id: messageId },
            data: { removido: true, removido_por: removedBy, removido_em: new Date() },
        });
        return { id: messageId, removed: true };
    }
    /**
     * Find a message's author and removal status — used by the controller's
     * authorization check before calling `remove`. Kept here so the SQL stays
     * in one file.
     */
    static async getAuthorAndStatus(messageId) {
        return prismaClient_1.prisma.botanicalDiscussao.findUnique({
            where: { id: messageId },
            select: { criado_por: true, removido: true },
        });
    }
    /**
     * Hydrate each row with a `criador` UserChip-shape and redact the corpo
     * of soft-deleted rows. Removed messages still ship with their id and
     * `em_resposta_a` so the frontend can keep the tree structure intact and
     * render a "mensagem removida" placeholder in place of the body.
     */
    static async hydrate(rows) {
        if (rows.length === 0)
            return [];
        const ids = Array.from(new Set(rows.map((r) => r.criado_por).filter(Boolean)));
        const users = await prismaClient_1.prisma.usuario.findMany({
            where: { id: { in: ids } }, select: userProfileSelect_1.userProfileSelect,
        });
        const byId = new Map(users.map((u) => [u.id, (0, userProfileSelect_1.toUserProfile)(u)]));
        return rows.map((r) => ({
            id: r.id,
            especie_id: r.especie_id,
            dimensao_tipo: r.dimensao_tipo,
            regiao_chave: r.regiao_chave,
            em_resposta_a: r.em_resposta_a,
            criado_em: r.criado_em,
            removido: r.removido,
            removido_em: r.removido_em,
            corpo: r.removido ? null : r.corpo,
            criador: r.criado_por ? byId.get(r.criado_por) ?? null : null,
        }));
    }
}
exports.DiscussaoBotanicaService = DiscussaoBotanicaService;
DiscussaoBotanicaService.MAX_CORPO_CHARS = 4000;
DiscussaoBotanicaService.MIN_CORPO_CHARS = 2;
//# sourceMappingURL=discussaoBotanicaService.js.map