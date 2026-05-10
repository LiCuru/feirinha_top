"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.UsuarioFollowService = void 0;
const prismaClient_1 = require("../../prismaClient");
const errorHandler_1 = require("../../middleware/errorHandler");
/**
 * One-way follow relationships. A "friend" (for visibility purposes) is a
 * MUTUAL follow — both A→B AND B→A exist.
 */
class UsuarioFollowService {
    static async follow(followerId, followedId) {
        if (followerId === followedId) {
            throw new errorHandler_1.ValidationError('Você não pode seguir a si mesmo');
        }
        const target = await prismaClient_1.prisma.usuario.findUnique({
            where: { id: followedId },
            select: { id: true, banned: true, deleted: true },
        });
        if (!target || target.deleted || target.banned) {
            throw new errorHandler_1.NotFoundError('Usuário');
        }
        // Refuse to create the follow if EITHER side has blocked the other.
        const block = await prismaClient_1.prisma.usuarioBlock.findFirst({
            where: {
                OR: [
                    { blocker_id: followedId, blocked_id: followerId },
                    { blocker_id: followerId, blocked_id: followedId },
                ],
            },
            select: { id: true },
        });
        if (block)
            throw new errorHandler_1.ValidationError('Não é possível seguir este usuário (bloqueio ativo)');
        try {
            return await prismaClient_1.prisma.usuarioFollow.create({
                data: { follower_id: followerId, followed_id: followedId },
                select: { id: true, follower_id: true, followed_id: true, created_at: true },
            });
        }
        catch (e) {
            if (e?.code === 'P2002') {
                throw new errorHandler_1.ConflictError('Você já segue este usuário');
            }
            throw e;
        }
    }
    static async unfollow(followerId, followedId) {
        const result = await prismaClient_1.prisma.usuarioFollow.deleteMany({
            where: { follower_id: followerId, followed_id: followedId },
        });
        if (result.count === 0)
            throw new errorHandler_1.NotFoundError('Follow');
    }
    /** Users that `usuarioId` follows. */
    static async listFollowing(usuarioId) {
        return prismaClient_1.prisma.usuarioFollow.findMany({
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
    static async listFollowers(usuarioId) {
        return prismaClient_1.prisma.usuarioFollow.findMany({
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
exports.UsuarioFollowService = UsuarioFollowService;
//# sourceMappingURL=usuarioFollowService.js.map