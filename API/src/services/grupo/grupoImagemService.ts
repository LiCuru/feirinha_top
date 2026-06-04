import { prisma } from '../../prismaClient';
import { ValidationError, NotFoundError } from '../../middleware/errorHandler';
import { GrupoAuthService } from './grupoAuthService';

/**
 * Single profile/logo image per grupo, append-only history.
 *
 * Convention: latest row (by `created_at`) with `deleted = false` and whose
 * `imagem` is not itself deleted = current logo. Soft-delete is in-place
 * (was: append a DELETE event row with the same imagem_id), since the schema
 * now carries deleted/_at/_by columns directly on each row.
 */
export class GrupoImagemService {
    /**
     * Mark an image (already uploaded by the caller) as this grupo's display
     * image. Appends a new row with `deleted = false`.
     */
    static async setLogo(usuarioId: string, grupoId: string, imagemId: string) {
        await GrupoAuthService.assertCanManage(usuarioId, grupoId);

        if (!imagemId) throw new ValidationError('imagem_id é obrigatório');

        const imagem = await prisma.imagem.findUnique({
            where: { id: imagemId },
            select: { id: true, uploaded_by: true, deleted: true },
        });
        if (!imagem || imagem.deleted) throw new NotFoundError('Imagem');
        if (imagem.uploaded_by !== usuarioId) {
            throw new ValidationError('Você só pode usar imagens que você mesmo enviou');
        }

        await prisma.grupoImagem.create({
            data: {
                grupo_id: grupoId,
                imagem_id: imagemId,
                created_by: usuarioId,
            },
        });

        return { imagem_id: imagemId };
    }

    /**
     * Return the current logo URL for the grupo (latest row with deleted=false
     * whose linked image isn't itself deleted). Returns null when no logo is
     * set.
     */
    static async getLogoUrl(usuarioId: string, grupoId: string): Promise<string | null> {
        await GrupoAuthService.assertCanView(usuarioId, grupoId);

        const latest = await prisma.grupoImagem.findFirst({
            where: { grupo_id: grupoId, deleted: false },
            orderBy: { created_at: 'desc' },
            select: { imagem: { select: { imagem_url: true, deleted: true } } },
        });
        if (!latest || latest.imagem.deleted) return null;
        return latest.imagem.imagem_url;
    }

    /**
     * Mark the latest logo row as deleted in place (was: append a DELETE event
     * row). The image record itself stays — only the link is broken.
     */
    static async clearLogo(usuarioId: string, grupoId: string) {
        await GrupoAuthService.assertCanManage(usuarioId, grupoId);

        const latest = await prisma.grupoImagem.findFirst({
            where: { grupo_id: grupoId, deleted: false },
            orderBy: { created_at: 'desc' },
            select: { imagem_id: true, created_at: true },
        });
        if (!latest) throw new NotFoundError('Logo do grupo');

        // GrupoImagem has a composite PK `[grupo_id, imagem_id, created_at]`.
        await prisma.grupoImagem.update({
            where: {
                grupo_id_imagem_id_created_at: {
                    grupo_id: grupoId,
                    imagem_id: latest.imagem_id,
                    created_at: latest.created_at,
                },
            },
            data: {
                deleted: true,
                deleted_at: new Date(),
                deleted_by: usuarioId,
            },
        });
    }
}
