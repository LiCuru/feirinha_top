import { prisma } from '../../prismaClient';
import { ValidationError, NotFoundError } from '../../middleware/errorHandler';
import { ResourceAuthService } from '../auth/resourceAuthService';
import { userProfileSelect, toUserProfile } from '../user/userProfileSelect';

/** Dated comments on a processamento. Mirrors ColheitaComentarioService. */
export class ProcessamentoComentarioService {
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
        processamentoId: string,
        comentario: string,
        dataDoComentario?: string | null,
    ) {
        await ResourceAuthService.assertCanManage(userId, 'processamento', processamentoId);

        const trimmed = (comentario ?? '').trim();
        if (!trimmed) throw new ValidationError('Comentário não pode ser vazio');
        if (trimmed.length > 5000) {
            throw new ValidationError('Comentário muito longo (máximo 5000 caracteres)');
        }

        const row = await prisma.processamentoComentario.create({
            data: {
                processamento_id: processamentoId,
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

    static async list(userId: string | null, processamentoId: string) {
        await ResourceAuthService.assertCanView(userId, 'processamento', processamentoId);

        const rows = await prisma.processamentoComentario.findMany({
            where: { processamento_id: processamentoId, deleted: false },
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

    static async remove(userId: string, processamentoId: string, comentarioId: string) {
        const existing = await prisma.processamentoComentario.findUnique({
            where: { id: comentarioId },
            select: { processamento_id: true, created_by: true, deleted: true },
        });
        if (!existing || existing.deleted || existing.processamento_id !== processamentoId) {
            throw new NotFoundError('Comentário');
        }
        const isAuthor  = existing.created_by === userId;
        const isManager = !isAuthor && (await ResourceAuthService.canManage(userId, 'processamento', processamentoId));
        if (!isAuthor && !isManager) {
            await ResourceAuthService.assertCanManage(userId, 'processamento', processamentoId);
        }
        await prisma.processamentoComentario.update({
            where: { id: comentarioId },
            data: { deleted: true, deleted_by: userId, deleted_at: new Date() },
        });
    }
}
