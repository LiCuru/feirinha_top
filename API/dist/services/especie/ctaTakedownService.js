"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.CtaTakedownService = void 0;
const prismaClient_1 = require("../../prismaClient");
const errorHandler_1 = require("../../middleware/errorHandler");
const userProfileSelect_1 = require("../user/userProfileSelect");
const especieProfileService_1 = require("./especieProfileService");
const VALID_ACTIONS = new Set(['removido', 'anonimizado', 'mantido']);
class CtaTakedownService {
    /**
     * Open a takedown request. Auto-resolves to `aprovada / action=removido`
     * when the requester is the community representante (the row is also
     * deleted from the entry table in the same transaction).
     */
    static async request({ categoria, entryId, requesterId, motivo }) {
        especieProfileService_1.EspecieProfileService.assertCategoria(categoria);
        const table = especieProfileService_1.EspecieProfileService.getTableForCategoria(categoria);
        const motivoClean = typeof motivo === 'string' ? motivo.trim() : '';
        if (motivoClean.length < 10) {
            throw new errorHandler_1.ValidationError('Informe o motivo do pedido com pelo menos 10 caracteres');
        }
        if (motivoClean.length > 4000) {
            throw new errorHandler_1.ValidationError('Motivo muito longo (máximo 4000 caracteres)');
        }
        // Fetch the entry row to find its comunidade_id and verify it exists.
        // Only CTA contributions (`tipo_conhecimento = 'conhecimento_tradicional'`)
        // can be the target of a CTA takedown — refuse with NotFound for
        // anything else so non-CTA rows don't appear in this queue.
        const rows = await prismaClient_1.prisma.$queryRawUnsafe(`SELECT id, especie_id, comunidade_id, created_by
             FROM ${table}
             WHERE id = $1::uuid
               AND tipo_conhecimento = 'conhecimento_tradicional'
             LIMIT 1`, entryId);
        if (rows.length === 0) {
            throw new errorHandler_1.NotFoundError('Contribuição CTA');
        }
        const entry = rows[0];
        // Reject duplicate pending requests by the same user against the
        // same entry — keeps the queue clean.
        const dup = await prismaClient_1.prisma.$queryRawUnsafe(`SELECT id FROM cta_takedown_request
             WHERE entry_table = $1 AND entry_id = $2::uuid
               AND requester_id = $3::uuid
               AND status = 'pendente'
             LIMIT 1`, table, entryId, requesterId);
        if (dup.length > 0) {
            throw new errorHandler_1.ConflictError('Você já tem um pedido pendente para esta contribuição');
        }
        // Representante check — only relevant when comunidade_id is set.
        let isRepresentante = false;
        if (entry.comunidade_id) {
            const rep = await prismaClient_1.prisma.$queryRawUnsafe(`SELECT representante FROM comunidade_tradicional
                 WHERE id = $1::uuid LIMIT 1`, entry.comunidade_id);
            isRepresentante = rep.length > 0 && rep[0].representante === requesterId;
        }
        return prismaClient_1.prisma.$transaction(async (tx) => {
            const inserted = await tx.$queryRawUnsafe(`INSERT INTO cta_takedown_request
                   (entry_table, entry_id, requester_id, motivo, escalated)
                 VALUES ($1, $2::uuid, $3::uuid, $4, $5)
                 RETURNING id`, table, entryId, requesterId, motivoClean, isRepresentante);
            // Community sovereignty: representante's own takedown is honored
            // immediately. The row is removed from the entry table and the
            // takedown record is flipped to aprovada with action=removido.
            // Audit trail stays in the cta_takedown_request row.
            if (isRepresentante) {
                await tx.$executeRawUnsafe(`DELETE FROM ${table} WHERE id = $1::uuid`, entryId);
                await tx.$executeRawUnsafe(`UPDATE cta_takedown_request
                     SET status = 'aprovada', action_taken = 'removido',
                         reviewed_by = $2::uuid, reviewed_at = NOW(),
                         decisao_nota = 'Auto-aprovado: pedido do representante da comunidade'
                     WHERE id = $1::uuid`, inserted[0].id, requesterId);
                return {
                    id: inserted[0].id,
                    status: 'aprovada',
                    action_taken: 'removido',
                    escalated: true,
                };
            }
            return {
                id: inserted[0].id,
                status: 'pendente',
                escalated: false,
            };
        });
    }
    /** Moderation queue: pending takedowns, escalated first then by recency. */
    static async listPending() {
        const rows = await prismaClient_1.prisma.$queryRawUnsafe(`SELECT id, entry_table, entry_id, requester_id, motivo,
                    escalated, created_at
             FROM cta_takedown_request
             WHERE status = 'pendente'
             ORDER BY escalated DESC, created_at ASC`);
        return this.hydrate(rows);
    }
    /** Moderator decision. action ∈ removido | anonimizado | mantido. */
    static async review({ takedownId, moderatorId, action, nota }) {
        const actionStr = typeof action === 'string' ? action : '';
        if (!VALID_ACTIONS.has(actionStr)) {
            throw new errorHandler_1.ValidationError('Ação inválida (use: removido, anonimizado, mantido)');
        }
        const decisaoNota = typeof nota === 'string' ? nota.trim() : '';
        if (decisaoNota.length > 4000) {
            throw new errorHandler_1.ValidationError('Nota muito longa');
        }
        const rows = await prismaClient_1.prisma.$queryRawUnsafe(`SELECT id, entry_table, entry_id, status
             FROM cta_takedown_request WHERE id = $1::uuid LIMIT 1`, takedownId);
        if (rows.length === 0)
            throw new errorHandler_1.NotFoundError('Pedido de takedown');
        if (rows[0].status !== 'pendente') {
            throw new errorHandler_1.ConflictError(`Pedido já está ${rows[0].status}`);
        }
        const t = rows[0];
        return prismaClient_1.prisma.$transaction(async (tx) => {
            if (actionStr === 'removido') {
                await tx.$executeRawUnsafe(`DELETE FROM ${t.entry_table} WHERE id = $1::uuid`, t.entry_id);
            }
            else if (actionStr === 'anonimizado') {
                // "Anonymize" detaches contributor + reviewer + community
                // attribution from the entry but keeps the data point.
                // created_by is repointed to the system user (the same
                // sentinel used for seeded rows in criacao_das_tabelas.sql).
                await tx.$executeRawUnsafe(`UPDATE ${t.entry_table}
                     SET created_by = '00000000-0000-0000-0000-000000000001'::uuid,
                         revisor_id = NULL, revisor_validated_at = NULL, revisor_nota = NULL,
                         comunidade_id = NULL, consentimento_doc_id = NULL,
                         fonte_citacao = NULL,
                         tipo_conhecimento = 'experiencia_pessoal'
                     WHERE id = $1::uuid`, t.entry_id);
            }
            // 'mantido' = no entry-table change; just the takedown record flips.
            const newStatus = actionStr === 'mantido' ? 'rejeitada' : 'aprovada';
            await tx.$executeRawUnsafe(`UPDATE cta_takedown_request
                 SET status = $2, action_taken = $3,
                     reviewed_by = $4::uuid, reviewed_at = NOW(),
                     decisao_nota = $5
                 WHERE id = $1::uuid`, takedownId, newStatus, actionStr, moderatorId, decisaoNota || null);
            return {
                id: takedownId,
                status: newStatus,
                action_taken: actionStr,
            };
        });
    }
    static async hydrate(rows) {
        if (rows.length === 0)
            return [];
        const ids = Array.from(new Set(rows.map((r) => r.requester_id)));
        const users = await prismaClient_1.prisma.usuario.findMany({
            where: { id: { in: ids } }, select: userProfileSelect_1.userProfileSelect,
        });
        const byId = new Map(users.map((u) => [u.id, (0, userProfileSelect_1.toUserProfile)(u)]));
        return rows.map((r) => ({
            id: r.id,
            entry_table: r.entry_table,
            entry_id: r.entry_id,
            motivo: r.motivo,
            escalated: r.escalated,
            created_at: r.created_at,
            requester: byId.get(r.requester_id) ?? null,
        }));
    }
}
exports.CtaTakedownService = CtaTakedownService;
//# sourceMappingURL=ctaTakedownService.js.map