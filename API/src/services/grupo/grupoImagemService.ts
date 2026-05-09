import { prisma } from '../../prismaClient';
import { ValidationError, NotFoundError } from '../../middleware/errorHandler';
import { GrupoAuthService } from './grupoAuthService';

/**
 * Single profile/logo image per grupo, append-only history.
 *
 * Convention: latest non-DELETE event for the grupo = current logo.
 */
export class GrupoImagemService {
    /**
     * Mark an image (already uploaded by the caller) as this grupo's display
     * image. Appends a CREATE event.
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
                modified_by: usuarioId,
                modification_type: 'CREATE',
            },
        });

        return { imagem_id: imagemId };
    }

    /**
     * Return the current logo URL for the grupo (latest non-DELETE event,
     * skipping rows whose image has been marked deleted). Returns null when no
     * logo has been set.
     */
    static async getLogoUrl(usuarioId: string, grupoId: string): Promise<string | null> {
        await GrupoAuthService.assertCanView(usuarioId, grupoId);

        const latest = await prisma.grupoImagem.findFirst({
            where: { grupo_id: grupoId },
            orderBy: { timestamp: 'desc' },
            select: {
                modification_type: true,
                imagem: { select: { imagem_url: true, deleted: true } },
            },
        });
        if (!latest || latest.modification_type === 'DELETE' || latest.imagem.deleted) {
            return null;
        }
        return latest.imagem.imagem_url;
    }

    /**
     * Append a DELETE event so the logo no longer resolves. The image record
     * itself stays — only the link is broken.
     */
    static async clearLogo(usuarioId: string, grupoId: string) {
        await GrupoAuthService.assertCanManage(usuarioId, grupoId);

        const latest = await prisma.grupoImagem.findFirst({
            where: { grupo_id: grupoId },
            orderBy: { timestamp: 'desc' },
            select: { imagem_id: true, modification_type: true },
        });
        if (!latest || latest.modification_type === 'DELETE') {
            throw new NotFoundError('Logo do grupo');
        }

        await prisma.grupoImagem.create({
            data: {
                grupo_id: grupoId,
                imagem_id: latest.imagem_id,
                modified_by: usuarioId,
                modification_type: 'DELETE',
            },
        });
    }
}
