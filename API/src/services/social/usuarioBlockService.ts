import { prisma } from '../../prismaClient';
import { ValidationError, NotFoundError, ConflictError } from '../../middleware/errorHandler';

/**
 * User blocks. Blocker hides their content from blocked. Asymmetric record but
 * symmetric in effect — visibility checks treat any side's block as hiding.
 *
 * Side effect: blocking a user removes any existing follow relationships in
 * either direction (you can't be blocked-and-followed at once).
 */
export class UsuarioBlockService {
    static async block(blockerId: string, blockedId: string, reason?: string | null) {
        if (blockerId === blockedId) {
            throw new ValidationError('Você não pode bloquear a si mesmo');
        }
        const target = await prisma.usuario.findUnique({
            where: { id: blockedId },
            select: { id: true },
        });
        if (!target) throw new NotFoundError('Usuário');

        const trimmed = (reason ?? '').trim();
        if (trimmed.length > 5000) {
            throw new ValidationError('Motivo muito longo (máximo 5000 caracteres)');
        }

        try {
            return await prisma.$transaction(async (tx) => {
                // Tear down any existing follows in either direction.
                await tx.usuarioFollow.deleteMany({
                    where: {
                        OR: [
                            { follower_id: blockerId, followed_id: blockedId },
                            { follower_id: blockedId, followed_id: blockerId },
                        ],
                    },
                });

                return tx.usuarioBlock.create({
                    data: {
                        blocker_id: blockerId,
                        blocked_id: blockedId,
                        reason: trimmed || null,
                    },
                    select: { id: true, blocker_id: true, blocked_id: true, reason: true, created_at: true },
                });
            });
        } catch (e: any) {
            if (e?.code === 'P2002') {
                throw new ConflictError('Você já bloqueou este usuário');
            }
            throw e;
        }
    }

    static async unblock(blockerId: string, blockedId: string) {
        const result = await prisma.usuarioBlock.deleteMany({
            where: { blocker_id: blockerId, blocked_id: blockedId },
        });
        if (result.count === 0) throw new NotFoundError('Bloqueio');
    }

    /** Users `usuarioId` has blocked. */
    static async listBlocked(usuarioId: string) {
        return prisma.usuarioBlock.findMany({
            where: { blocker_id: usuarioId },
            orderBy: { created_at: 'desc' },
            select: {
                id: true,
                reason: true,
                created_at: true,
                // Sem e-mail (A01-2, 2026-12-21): bloquear alguém e ler esta
                // lista era um jeito de obter o e-mail de qualquer conta.
                blocked: { select: { id: true, username_slug: true, usuario_nomes: { orderBy: { timestamp: 'desc' }, take: 1, select: { nome: true } } } },
            },
        });
    }
}
