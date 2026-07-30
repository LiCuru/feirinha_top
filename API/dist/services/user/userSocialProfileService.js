"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.UserSocialProfileService = void 0;
const prismaClient_1 = require("../../prismaClient");
const errorHandler_1 = require("../../middleware/errorHandler");
class UserSocialProfileService {
    /**
     * List the user's currently-active social profiles (deleted_at IS NULL),
     * most recently added first.
     */
    static async list(usuarioId) {
        const rows = await prismaClient_1.prisma.usuarioSocialProfile.findMany({
            where: { usuario_id: usuarioId, deleted_at: null },
            orderBy: { added_at: 'desc' },
            select: {
                id: true,
                social_profile: true,
                publico: true,
                added_at: true,
            },
        });
        return rows;
    }
    /**
     * `publico` opts this profile into the owner's public page; private by
     * default, so it only leaves /u/<slug> when explicitly chosen.
     */
    static async add(usuarioId, socialProfile, publico = false) {
        const trimmed = (socialProfile ?? '').trim();
        if (trimmed.length < 1) {
            throw new errorHandler_1.ValidationError('Perfil social não pode ser vazio');
        }
        if (trimmed.length > 255) {
            throw new errorHandler_1.ValidationError('Perfil social muito longo (máximo 255 caracteres)');
        }
        return prismaClient_1.prisma.usuarioSocialProfile.create({
            data: {
                usuario_id: usuarioId,
                social_profile: trimmed,
                publico,
                added_by: usuarioId,
            },
            select: {
                id: true,
                social_profile: true,
                publico: true,
                added_at: true,
            },
        });
    }
    /**
     * Soft-remove by setting deleted_at / deleted_by. Verifies the row belongs
     * to this user and is currently active.
     */
    static async remove(usuarioId, socialProfileId) {
        if (!socialProfileId)
            throw new errorHandler_1.ValidationError('id é obrigatório');
        const existing = await prismaClient_1.prisma.usuarioSocialProfile.findUnique({
            where: { id: socialProfileId },
            select: { usuario_id: true, deleted_at: true },
        });
        if (!existing || existing.usuario_id !== usuarioId || existing.deleted_at) {
            throw new errorHandler_1.NotFoundError('Perfil social');
        }
        await prismaClient_1.prisma.usuarioSocialProfile.update({
            where: { id: socialProfileId },
            data: {
                deleted_at: new Date(),
                deleted_by: usuarioId,
            },
        });
    }
}
exports.UserSocialProfileService = UserSocialProfileService;
//# sourceMappingURL=userSocialProfileService.js.map