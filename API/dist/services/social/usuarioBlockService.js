"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.UsuarioBlockService = void 0;
const prismaClient_1 = require("../../prismaClient");
const errorHandler_1 = require("../../middleware/errorHandler");
/**
 * User blocks. Blocker hides their content from blocked. Asymmetric record but
 * symmetric in effect — visibility checks treat any side's block as hiding.
 *
 * Side effect: blocking a user removes any existing follow relationships in
 * either direction (you can't be blocked-and-followed at once).
 */
class UsuarioBlockService {
    static async block(blockerId, blockedId, reason) {
        if (blockerId === blockedId) {
            throw new errorHandler_1.ValidationError('Você não pode bloquear a si mesmo');
        }
        const target = await prismaClient_1.prisma.usuario.findUnique({
            where: { id: blockedId },
            select: { id: true },
        });
        if (!target)
            throw new errorHandler_1.NotFoundError('Usuário');
        const trimmed = (reason ?? '').trim();
        if (trimmed.length > 5000) {
            throw new errorHandler_1.ValidationError('Motivo muito longo (máximo 5000 caracteres)');
        }
        try {
            return await prismaClient_1.prisma.$transaction(async (tx) => {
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
        }
        catch (e) {
            if (e?.code === 'P2002') {
                throw new errorHandler_1.ConflictError('Você já bloqueou este usuário');
            }
            throw e;
        }
    }
    static async unblock(blockerId, blockedId) {
        const result = await prismaClient_1.prisma.usuarioBlock.deleteMany({
            where: { blocker_id: blockerId, blocked_id: blockedId },
        });
        if (result.count === 0)
            throw new errorHandler_1.NotFoundError('Bloqueio');
    }
    /** Users `usuarioId` has blocked. */
    static async listBlocked(usuarioId) {
        return prismaClient_1.prisma.usuarioBlock.findMany({
            where: { blocker_id: usuarioId },
            orderBy: { created_at: 'desc' },
            select: {
                id: true,
                reason: true,
                created_at: true,
                blocked: { select: { id: true, username_slug: true, email: true } },
            },
        });
    }
}
exports.UsuarioBlockService = UsuarioBlockService;
//# sourceMappingURL=usuarioBlockService.js.map