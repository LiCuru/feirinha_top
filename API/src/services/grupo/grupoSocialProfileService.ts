import { prisma } from '../../prismaClient';
import { ValidationError, NotFoundError } from '../../middleware/errorHandler';
import { GrupoAuthService } from './grupoAuthService';

/**
 * Soft-delete via deleted_at/deleted_by.
 */
export class GrupoSocialProfileService {
    static async list(usuarioId: string, grupoId: string) {
        await GrupoAuthService.assertCanView(usuarioId, grupoId);

        return prisma.grupoSocialProfile.findMany({
            where: { grupo_id: grupoId, deleted_at: null },
            orderBy: { added_at: 'desc' },
            select: { id: true, social_profile: true, publico: true, added_at: true },
        });
    }

    static async add(usuarioId: string, grupoId: string, socialProfile: string, publico = false) {
        await GrupoAuthService.assertCanManage(usuarioId, grupoId);

        const trimmed = (socialProfile ?? '').trim();
        if (trimmed.length < 1) {
            throw new ValidationError('Perfil social não pode ser vazio');
        }
        if (trimmed.length > 255) {
            throw new ValidationError('Perfil social muito longo (máximo 255 caracteres)');
        }

        return prisma.grupoSocialProfile.create({
            data: {
                grupo_id: grupoId,
                social_profile: trimmed,
                publico,
                added_by: usuarioId,
            },
            select: { id: true, social_profile: true, publico: true, added_at: true },
        });
    }

    static async remove(usuarioId: string, grupoId: string, socialProfileId: string) {
        await GrupoAuthService.assertCanManage(usuarioId, grupoId);

        if (!socialProfileId) throw new ValidationError('id é obrigatório');

        const result = await prisma.grupoSocialProfile.updateMany({
            where: { id: socialProfileId, grupo_id: grupoId, deleted_at: null },
            data: { deleted_at: new Date(), deleted_by: usuarioId },
        });

        if (result.count === 0) {
            throw new NotFoundError('Perfil social');
        }
    }
}
