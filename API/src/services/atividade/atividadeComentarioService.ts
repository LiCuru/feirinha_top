import { prisma } from '../../prismaClient';
import { ValidationError, NotFoundError } from '../../middleware/errorHandler';
import { ResourceAuthService } from '../auth/resourceAuthService';
import { userProfileSelect, toUserProfile } from '../user/userProfileSelect';
import { mascaraDeAutor } from './atividadeAutor';

/**
 * Comentários datados numa atividade (diário de observações). Soft-delete.
 *   - add:    quem gere a atividade
 *   - list:   quem pode ver a atividade (viewer null = vitrine deslogada)
 *   - remove: autor do comentário OU quem gere a atividade
 */
export class AtividadeComentarioService {
    private static parseDate(d: string | null | undefined): Date | null {
        if (!d?.trim()) return null;
        const parsed = new Date(d.trim());
        if (Number.isNaN(parsed.getTime())) throw new ValidationError('data_do_comentario inválida');
        return parsed;
    }

    private static select = {
        id: true, comentario: true, data_do_comentario: true, created_by: true, created_at: true,
        creator: { select: userProfileSelect },
    };

    static async add(userId: string, atividadeId: string, comentario: string, dataDoComentario?: string | null) {
        await ResourceAuthService.assertCanManage(userId, 'atividade', atividadeId);
        const trimmed = (comentario ?? '').trim();
        if (!trimmed) throw new ValidationError('Comentário não pode ser vazio');
        if (trimmed.length > 5000) throw new ValidationError('Comentário muito longo (máximo 5000 caracteres)');
        const row = await prisma.atividadeComentario.create({
            data: { atividade_id: atividadeId, comentario: trimmed, data_do_comentario: this.parseDate(dataDoComentario), created_by: userId },
            select: this.select,
        });
        return { ...row, creator: toUserProfile(row.creator) };
    }

    static async list(userId: string | null, atividadeId: string) {
        await ResourceAuthService.assertCanView(userId, 'atividade', atividadeId);
        const rows = await prisma.atividadeComentario.findMany({
            where: { atividade_id: atividadeId, deleted: false },
            // Cronológico; sem data vão ao fim (notas soltas depois da linha do tempo).
            orderBy: [{ data_do_comentario: { sort: 'asc', nulls: 'last' } }, { created_at: 'asc' }],
            select: this.select,
            // Teto de segurança (rota pública): nenhuma atividade tem perto disso.
            take: 500,
        });
        // De fora, o autor de cada anotação é o grupo (ver atividadeAutor.ts).
        const { deDentro, autor } = await mascaraDeAutor(userId, atividadeId);
        return rows.map((r) => ({ ...r, created_by: deDentro ? r.created_by : null, creator: autor(toUserProfile(r.creator)) }));
    }

    static async remove(userId: string, atividadeId: string, comentarioId: string) {
        const existing = await prisma.atividadeComentario.findUnique({
            where: { id: comentarioId },
            select: { atividade_id: true, created_by: true, deleted: true },
        });
        if (!existing || existing.deleted || existing.atividade_id !== atividadeId) throw new NotFoundError('Comentário');
        if (existing.created_by !== userId) {
            await ResourceAuthService.assertCanManage(userId, 'atividade', atividadeId);
        }
        await prisma.atividadeComentario.update({
            where: { id: comentarioId },
            data: { deleted: true, deleted_by: userId, deleted_at: new Date() },
        });
    }
}
