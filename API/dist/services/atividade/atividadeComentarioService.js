"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.AtividadeComentarioService = void 0;
const prismaClient_1 = require("../../prismaClient");
const errorHandler_1 = require("../../middleware/errorHandler");
const resourceAuthService_1 = require("../auth/resourceAuthService");
const userProfileSelect_1 = require("../user/userProfileSelect");
const atividadeAutor_1 = require("./atividadeAutor");
/**
 * Comentários datados numa atividade (diário de observações). Soft-delete.
 *   - add:    quem gere a atividade
 *   - list:   quem pode ver a atividade (viewer null = vitrine deslogada)
 *   - remove: autor do comentário OU quem gere a atividade
 */
class AtividadeComentarioService {
    static parseDate(d) {
        if (!d?.trim())
            return null;
        const parsed = new Date(d.trim());
        if (Number.isNaN(parsed.getTime()))
            throw new errorHandler_1.ValidationError('data_do_comentario inválida');
        return parsed;
    }
    static async add(userId, atividadeId, comentario, dataDoComentario) {
        await resourceAuthService_1.ResourceAuthService.assertCanManage(userId, 'atividade', atividadeId);
        const trimmed = (comentario ?? '').trim();
        if (!trimmed)
            throw new errorHandler_1.ValidationError('Comentário não pode ser vazio');
        if (trimmed.length > 5000)
            throw new errorHandler_1.ValidationError('Comentário muito longo (máximo 5000 caracteres)');
        const row = await prismaClient_1.prisma.atividadeComentario.create({
            data: { atividade_id: atividadeId, comentario: trimmed, data_do_comentario: this.parseDate(dataDoComentario), created_by: userId },
            select: this.select,
        });
        return { ...row, creator: (0, userProfileSelect_1.toUserProfile)(row.creator) };
    }
    static async list(userId, atividadeId) {
        await resourceAuthService_1.ResourceAuthService.assertCanView(userId, 'atividade', atividadeId);
        const rows = await prismaClient_1.prisma.atividadeComentario.findMany({
            where: { atividade_id: atividadeId, deleted: false },
            // Cronológico; sem data vão ao fim (notas soltas depois da linha do tempo).
            orderBy: [{ data_do_comentario: { sort: 'asc', nulls: 'last' } }, { created_at: 'asc' }],
            select: this.select,
        });
        // De fora, o autor de cada anotação é o grupo (ver atividadeAutor.ts).
        const { deDentro, autor } = await (0, atividadeAutor_1.mascaraDeAutor)(userId, atividadeId);
        return rows.map((r) => ({ ...r, created_by: deDentro ? r.created_by : null, creator: autor((0, userProfileSelect_1.toUserProfile)(r.creator)) }));
    }
    static async remove(userId, atividadeId, comentarioId) {
        const existing = await prismaClient_1.prisma.atividadeComentario.findUnique({
            where: { id: comentarioId },
            select: { atividade_id: true, created_by: true, deleted: true },
        });
        if (!existing || existing.deleted || existing.atividade_id !== atividadeId)
            throw new errorHandler_1.NotFoundError('Comentário');
        if (existing.created_by !== userId) {
            await resourceAuthService_1.ResourceAuthService.assertCanManage(userId, 'atividade', atividadeId);
        }
        await prismaClient_1.prisma.atividadeComentario.update({
            where: { id: comentarioId },
            data: { deleted: true, deleted_by: userId, deleted_at: new Date() },
        });
    }
}
exports.AtividadeComentarioService = AtividadeComentarioService;
AtividadeComentarioService.select = {
    id: true, comentario: true, data_do_comentario: true, created_by: true, created_at: true,
    creator: { select: userProfileSelect_1.userProfileSelect },
};
//# sourceMappingURL=atividadeComentarioService.js.map