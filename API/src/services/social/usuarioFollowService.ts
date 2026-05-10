import { prisma } from '../../prismaClient';
import { ValidationError, NotFoundError, ConflictError } from '../../middleware/errorHandler';

/**
 * One-way follow relationships. A "friend" (for visibility purposes) is a
 * MUTUAL follow — both A→B AND B→A exist.
 */
export class UsuarioFollowService {
    static async follow(followerId: string, followedId: string) {
        if (followerId === followedId) {
            throw new ValidationError('Você não pode seguir a si mesmo');
        }
        const target = await prisma.usuario.findUnique({
            where: { id: followedId },
            select: { id: true, banned: true, deleted: true },
        });
        if (!target || target.deleted || target.banned) {
            throw new NotFoundError('Usuário');
        }

        // Refuse to create the follow if EITHER side has blocked the other.
        const block = await prisma.usuarioBlock.findFirst({
            where: {
                OR: [
                    { blocker_id: followedId, blocked_id: followerId },
                    { blocker_id: followerId, blocked_id: followedId },
                ],
            },
            select: { id: true },
        });
        if (block) throw new ValidationError('Não é possível seguir este usuário (bloqueio ativo)');

        try {
            return await prisma.usuarioFollow.create({
                data: { follower_id: followerId, followed_id: followedId },
                select: { id: true, follower_id: true, followed_id: true, created_at: true },
            });
        } catch (e: any) {
            if (e?.code === 'P2002') {
                throw new ConflictError('Você já segue este usuário');
            }
            throw e;
        }
    }

    static async unfollow(followerId: string, followedId: string) {
        const result = await prisma.usuarioFollow.deleteMany({
            where: { follower_id: followerId, followed_id: followedId },
        });
        if (result.count === 0) throw new NotFoundError('Follow');
    }

    /** Users that `usuarioId` follows. */
    static async listFollowing(usuarioId: string) {
        return prisma.usuarioFollow.findMany({
            where: { follower_id: usuarioId },
            orderBy: { created_at: 'desc' },
            select: {
                id: true,
                created_at: true,
                followed: { select: { id: true, username_slug: true, email: true } },
            },
        });
    }

    /** Users that follow `usuarioId`. */
    static async listFollowers(usuarioId: string) {
        return prisma.usuarioFollow.findMany({
            where: { followed_id: usuarioId },
            orderBy: { created_at: 'desc' },
            select: {
                id: true,
                created_at: true,
                follower: { select: { id: true, username_slug: true, email: true } },
            },
        });
    }
}
