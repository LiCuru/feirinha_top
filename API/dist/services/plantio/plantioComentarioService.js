"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.PlantioComentarioService = void 0;
const prismaClient_1 = require("../../prismaClient");
const errorHandler_1 = require("../../middleware/errorHandler");
const resourceAuthService_1 = require("../auth/resourceAuthService");
const userProfileSelect_1 = require("../user/userProfileSelect");
/**
 * Dated comments on a plantio. Many comments per plantio over time. Soft-delete
 * via deleted/deleted_by/deleted_at; only the comment author (or root admin via
 * canManage) can delete.
 *
 * Authorization model:
 *   - add:    must be able to manage the plantio (the plantio owner)
 *   - list:   anyone who can view the plantio (creator OR public+not-denounced)
 *   - remove: comment creator OR plantio manager
 */
class PlantioComentarioService {
    static parseDate(d) {
        if (!d)
            return null;
        const trimmed = d.trim();
        if (!trimmed)
            return null;
        const parsed = new Date(trimmed);
        if (Number.isNaN(parsed.getTime())) {
            throw new errorHandler_1.ValidationError('data_do_comentario inválida');
        }
        return parsed;
    }
    static async add(userId, plantioId, comentario, dataDoComentario) {
        await resourceAuthService_1.ResourceAuthService.assertCanManage(userId, 'plantio', plantioId);
        const trimmed = (comentario ?? '').trim();
        if (!trimmed)
            throw new errorHandler_1.ValidationError('Comentário não pode ser vazio');
        if (trimmed.length > 5000) {
            throw new errorHandler_1.ValidationError('Comentário muito longo (máximo 5000 caracteres)');
        }
        const row = await prismaClient_1.prisma.plantioComentario.create({
            data: {
                plantio_id: plantioId,
                comentario: trimmed,
                data_do_comentario: this.parseDate(dataDoComentario),
                created_by: userId,
            },
            select: {
                id: true,
                comentario: true,
                data_do_comentario: true,
                created_by: true,
                created_at: true,
                creator: { select: userProfileSelect_1.userProfileSelect },
            },
        });
        return { ...row, creator: (0, userProfileSelect_1.toUserProfile)(row.creator) };
    }
    static async list(userId, plantioId) {
        await resourceAuthService_1.ResourceAuthService.assertCanView(userId, 'plantio', plantioId);
        const rows = await prismaClient_1.prisma.plantioComentario.findMany({
            where: { plantio_id: plantioId, deleted: false },
            // Chronological (oldest first). Undated comments go at the end —
            // they read as miscellaneous notes after the timeline.
            orderBy: [
                { data_do_comentario: { sort: 'asc', nulls: 'last' } },
                { created_at: 'asc' },
            ],
            select: {
                id: true,
                comentario: true,
                data_do_comentario: true,
                created_by: true,
                created_at: true,
                creator: { select: userProfileSelect_1.userProfileSelect },
            },
        });
        return rows.map((r) => ({ ...r, creator: (0, userProfileSelect_1.toUserProfile)(r.creator) }));
    }
    static async remove(userId, plantioId, comentarioId) {
        const existing = await prismaClient_1.prisma.plantioComentario.findUnique({
            where: { id: comentarioId },
            select: { plantio_id: true, created_by: true, deleted: true },
        });
        if (!existing || existing.deleted || existing.plantio_id !== plantioId) {
            throw new errorHandler_1.NotFoundError('Comentário');
        }
        // Either the comment author or someone who can manage the plantio.
        const isAuthor = existing.created_by === userId;
        const isManager = !isAuthor && (await resourceAuthService_1.ResourceAuthService.canManage(userId, 'plantio', plantioId));
        if (!isAuthor && !isManager) {
            // Use the same error path as canManage for consistent UX.
            await resourceAuthService_1.ResourceAuthService.assertCanManage(userId, 'plantio', plantioId);
        }
        await prismaClient_1.prisma.plantioComentario.update({
            where: { id: comentarioId },
            data: { deleted: true, deleted_by: userId, deleted_at: new Date() },
        });
    }
}
exports.PlantioComentarioService = PlantioComentarioService;
//# sourceMappingURL=plantioComentarioService.js.map