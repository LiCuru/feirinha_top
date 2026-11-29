import { prisma } from '../../prismaClient';
import { normalizarUrlSocial } from '../../utils/urlSocial';
import { ValidationError, NotFoundError } from '../../middleware/errorHandler';

export class UserSocialProfileService {
    /**
     * List the user's currently-active social profiles (deleted_at IS NULL),
     * most recently added first.
     */
    static async list(usuarioId: string) {
        const rows = await prisma.usuarioSocialProfile.findMany({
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
    static async add(usuarioId: string, socialProfile: string, publico = false) {
        const trimmed = (socialProfile ?? '').trim();
        if (trimmed.length < 1) {
            throw new ValidationError('Perfil social não pode ser vazio');
        }
        if (trimmed.length > 255) {
            throw new ValidationError('Perfil social muito longo (máximo 255 caracteres)');
        }
        // Só endereço (URL) http/https — vira link clicável no perfil público.
        const url = normalizarUrlSocial(trimmed);
        if (!url || url.length > 255) {
            throw new ValidationError('Informe o endereço (URL) da rede social, por exemplo https://instagram.com/seuperfil');
        }
        return prisma.usuarioSocialProfile.create({
            data: {
                usuario_id: usuarioId,
                social_profile: url,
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
    static async remove(usuarioId: string, socialProfileId: string) {
        if (!socialProfileId) throw new ValidationError('id é obrigatório');

        const existing = await prisma.usuarioSocialProfile.findUnique({
            where: { id: socialProfileId },
            select: { usuario_id: true, deleted_at: true },
        });
        if (!existing || existing.usuario_id !== usuarioId || existing.deleted_at) {
            throw new NotFoundError('Perfil social');
        }

        await prisma.usuarioSocialProfile.update({
            where: { id: socialProfileId },
            data: {
                deleted_at: new Date(),
                deleted_by: usuarioId,
            },
        });
    }

    /** Torna uma rede social já cadastrada pública ou privada (2026-11-27). */
    static async setPublico(usuarioId: string, socialProfileId: string, publico: boolean) {
        const r = await prisma.usuarioSocialProfile.updateMany({
            where: { id: socialProfileId, usuario_id: usuarioId, deleted_at: null },
            data: { publico },
        });
        if (r.count === 0) throw new NotFoundError('Perfil social');
    }
}
