import { prisma } from '../../prismaClient';
import { ValidationError, NotFoundError } from '../../middleware/errorHandler';
import { ResourceAuthService } from '../auth/resourceAuthService';
import { userProfileSelect, toUserProfile } from '../user/userProfileSelect';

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
export class PlantioComentarioService {
    private static parseDate(d: string | null | undefined): Date | null {
        if (!d) return null;
        const trimmed = d.trim();
        if (!trimmed) return null;
        const parsed = new Date(trimmed);
        if (Number.isNaN(parsed.getTime())) {
            throw new ValidationError('data_do_comentario inválida');
        }
        return parsed;
    }

    static async add(
        userId: string,
        plantioId: string,
        comentario: string,
        dataDoComentario?: string | null,
    ) {
        await ResourceAuthService.assertCanManage(userId, 'plantio', plantioId);

        const trimmed = (comentario ?? '').trim();
        if (!trimmed) throw new ValidationError('Comentário não pode ser vazio');
        if (trimmed.length > 5000) {
            throw new ValidationError('Comentário muito longo (máximo 5000 caracteres)');
        }

        const row = await prisma.plantioComentario.create({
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
                creator: { select: userProfileSelect },
            },
        });
        return { ...row, creator: toUserProfile(row.creator) };
    }

    static async list(userId: string | null, plantioId: string) {
        await ResourceAuthService.assertCanView(userId, 'plantio', plantioId);

        const rows = await prisma.plantioComentario.findMany({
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
                creator: { select: userProfileSelect },
            },
        });
        return rows.map((r) => ({ ...r, creator: toUserProfile(r.creator) }));
    }

    static async remove(userId: string, plantioId: string, comentarioId: string) {
        const existing = await prisma.plantioComentario.findUnique({
            where: { id: comentarioId },
            select: { plantio_id: true, created_by: true, deleted: true },
        });
        if (!existing || existing.deleted || existing.plantio_id !== plantioId) {
            throw new NotFoundError('Comentário');
        }

        // Either the comment author or someone who can manage the plantio.
        const isAuthor    = existing.created_by === userId;
        const isManager   = !isAuthor && (await ResourceAuthService.canManage(userId, 'plantio', plantioId));
        if (!isAuthor && !isManager) {
            // Use the same error path as canManage for consistent UX.
            await ResourceAuthService.assertCanManage(userId, 'plantio', plantioId);
        }

        await prisma.plantioComentario.update({
            where: { id: comentarioId },
            data: { deleted: true, deleted_by: userId, deleted_at: new Date() },
        });
    }
}
