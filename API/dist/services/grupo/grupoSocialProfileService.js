"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.GrupoSocialProfileService = void 0;
const prismaClient_1 = require("../../prismaClient");
const errorHandler_1 = require("../../middleware/errorHandler");
const grupoAuthService_1 = require("./grupoAuthService");
/**
 * Soft-delete via deleted_at/deleted_by.
 */
class GrupoSocialProfileService {
    static async list(usuarioId, grupoId) {
        await grupoAuthService_1.GrupoAuthService.assertCanView(usuarioId, grupoId);
        return prismaClient_1.prisma.grupoSocialProfile.findMany({
            where: { grupo_id: grupoId, deleted_at: null },
            orderBy: { added_at: 'desc' },
            select: { id: true, social_profile: true, publico: true, added_at: true },
        });
    }
    static async add(usuarioId, grupoId, socialProfile, publico = false) {
        await grupoAuthService_1.GrupoAuthService.assertCanManage(usuarioId, grupoId);
        const trimmed = (socialProfile ?? '').trim();
        if (trimmed.length < 1) {
            throw new errorHandler_1.ValidationError('Perfil social não pode ser vazio');
        }
        if (trimmed.length > 255) {
            throw new errorHandler_1.ValidationError('Perfil social muito longo (máximo 255 caracteres)');
        }
        return prismaClient_1.prisma.grupoSocialProfile.create({
            data: {
                grupo_id: grupoId,
                social_profile: trimmed,
                publico,
                added_by: usuarioId,
            },
            select: { id: true, social_profile: true, publico: true, added_at: true },
        });
    }
    static async remove(usuarioId, grupoId, socialProfileId) {
        await grupoAuthService_1.GrupoAuthService.assertCanManage(usuarioId, grupoId);
        if (!socialProfileId)
            throw new errorHandler_1.ValidationError('id é obrigatório');
        const result = await prismaClient_1.prisma.grupoSocialProfile.updateMany({
            where: { id: socialProfileId, grupo_id: grupoId, deleted_at: null },
            data: { deleted_at: new Date(), deleted_by: usuarioId },
        });
        if (result.count === 0) {
            throw new errorHandler_1.NotFoundError('Perfil social');
        }
    }
}
exports.GrupoSocialProfileService = GrupoSocialProfileService;
//# sourceMappingURL=grupoSocialProfileService.js.map