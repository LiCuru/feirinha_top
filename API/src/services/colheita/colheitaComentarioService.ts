import { prisma } from '../../prismaClient';
import { ValidationError, NotFoundError } from '../../middleware/errorHandler';
import { ResourceAuthService } from '../auth/resourceAuthService';
import { userProfileSelect, toUserProfile } from '../user/userProfileSelect';

/** Dated comments on a colheita. Mirrors PlantioComentarioService. */
export class ColheitaComentarioService {
    private static parseDate(d: string | null | undefined): Date | null {
        if (!d) return null;
        const trimmed = d.trim();
        if (!trimmed) return null;
        const parsed = new Date(trimmed);
        if (Number.isNaN(parsed.getTime())) throw new ValidationError('data_do_comentario inválida');
        return parsed;
    }

    static async add(
        userId: string,
        colheitaId: string,
        comentario: string,
        dataDoComentario?: string | null,
    ) {
        await ResourceAuthService.assertCanManage(userId, 'colheita', colheitaId);

        const trimmed = (comentario ?? '').trim();
        if (!trimmed) throw new ValidationError('Comentário não pode ser vazio');
        if (trimmed.length > 5000) {
            throw new ValidationError('Comentário muito longo (máximo 5000 caracteres)');
        }

        const row = await prisma.colheitaComentario.create({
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
                creator: { select: userProfileSelect },
            },
        });
        return { ...row, creator: toUserProfile(row.creator) };
    }

    static async list(userId: string | null, colheitaId: string) {
        await ResourceAuthService.assertCanView(userId, 'colheita', colheitaId);

        const rows = await prisma.colheitaComentario.findMany({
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
                creator: { select: userProfileSelect },
            },
        });
        return rows.map((r) => ({ ...r, creator: toUserProfile(r.creator) }));
    }

    static async remove(userId: string, colheitaId: string, comentarioId: string) {
        const existing = await prisma.colheitaComentario.findUnique({
            where: { id: comentarioId },
            select: { colheita_id: true, created_by: true, deleted: true },
        });
        if (!existing || existing.deleted || existing.colheita_id !== colheitaId) {
            throw new NotFoundError('Comentário');
        }
        const isAuthor  = existing.created_by === userId;
        const isManager = !isAuthor && (await ResourceAuthService.canManage(userId, 'colheita', colheitaId));
        if (!isAuthor && !isManager) {
            await ResourceAuthService.assertCanManage(userId, 'colheita', colheitaId);
        }
        await prisma.colheitaComentario.update({
            where: { id: comentarioId },
            data: { deleted: true, deleted_by: userId, deleted_at: new Date() },
        });
    }
}
