"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.ColheitaComentarioService = void 0;
const prismaClient_1 = require("../../prismaClient");
const errorHandler_1 = require("../../middleware/errorHandler");
const resourceAuthService_1 = require("../auth/resourceAuthService");
const userProfileSelect_1 = require("../user/userProfileSelect");
/** Dated comments on a colheita. Mirrors PlantioComentarioService. */
class ColheitaComentarioService {
    static parseDate(d) {
        if (!d)
            return null;
        const trimmed = d.trim();
        if (!trimmed)
            return null;
        const parsed = new Date(trimmed);
        if (Number.isNaN(parsed.getTime()))
            throw new errorHandler_1.ValidationError('data_do_comentario inválida');
        return parsed;
    }
    static async add(userId, colheitaId, comentario, dataDoComentario) {
        await resourceAuthService_1.ResourceAuthService.assertCanManage(userId, 'colheita', colheitaId);
        const trimmed = (comentario ?? '').trim();
        if (!trimmed)
            throw new errorHandler_1.ValidationError('Comentário não pode ser vazio');
        if (trimmed.length > 5000) {
            throw new errorHandler_1.ValidationError('Comentário muito longo (máximo 5000 caracteres)');
        }
        const row = await prismaClient_1.prisma.colheitaComentario.create({
            data: {
                colheita_id: colheitaId,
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
    static async list(userId, colheitaId) {
        await resourceAuthService_1.ResourceAuthService.assertCanView(userId, 'colheita', colheitaId);
        const rows = await prismaClient_1.prisma.colheitaComentario.findMany({
            where: { colheita_id: colheitaId, deleted: false },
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
    static async remove(userId, colheitaId, comentarioId) {
        const existing = await prismaClient_1.prisma.colheitaComentario.findUnique({
            where: { id: comentarioId },
            select: { colheita_id: true, created_by: true, deleted: true },
        });
        if (!existing || existing.deleted || existing.colheita_id !== colheitaId) {
            throw new errorHandler_1.NotFoundError('Comentário');
        }
        const isAuthor = existing.created_by === userId;
        const isManager = !isAuthor && (await resourceAuthService_1.ResourceAuthService.canManage(userId, 'colheita', colheitaId));
        if (!isAuthor && !isManager) {
            await resourceAuthService_1.ResourceAuthService.assertCanManage(userId, 'colheita', colheitaId);
        }
        await prismaClient_1.prisma.colheitaComentario.update({
            where: { id: comentarioId },
            data: { deleted: true, deleted_by: userId, deleted_at: new Date() },
        });
    }
}
exports.ColheitaComentarioService = ColheitaComentarioService;
//# sourceMappingURL=colheitaComentarioService.js.map