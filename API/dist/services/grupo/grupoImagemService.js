"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.GrupoImagemService = void 0;
const prismaClient_1 = require("../../prismaClient");
const errorHandler_1 = require("../../middleware/errorHandler");
const grupoAuthService_1 = require("./grupoAuthService");
/**
 * Single profile/logo image per grupo, append-only history.
 *
 * Convention: latest non-DELETE event for the grupo = current logo.
 */
class GrupoImagemService {
    /**
     * Mark an image (already uploaded by the caller) as this grupo's display
     * image. Appends a CREATE event.
     */
    static async setLogo(usuarioId, grupoId, imagemId) {
        await grupoAuthService_1.GrupoAuthService.assertCanManage(usuarioId, grupoId);
        if (!imagemId)
            throw new errorHandler_1.ValidationError('imagem_id é obrigatório');
        const imagem = await prismaClient_1.prisma.imagem.findUnique({
            where: { id: imagemId },
            select: { id: true, uploaded_by: true, deleted: true },
        });
        if (!imagem || imagem.deleted)
            throw new errorHandler_1.NotFoundError('Imagem');
        if (imagem.uploaded_by !== usuarioId) {
            throw new errorHandler_1.ValidationError('Você só pode usar imagens que você mesmo enviou');
        }
        await prismaClient_1.prisma.grupoImagem.create({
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
    static async getLogoUrl(usuarioId, grupoId) {
        await grupoAuthService_1.GrupoAuthService.assertCanView(usuarioId, grupoId);
        const latest = await prismaClient_1.prisma.grupoImagem.findFirst({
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
    static async clearLogo(usuarioId, grupoId) {
        await grupoAuthService_1.GrupoAuthService.assertCanManage(usuarioId, grupoId);
        const latest = await prismaClient_1.prisma.grupoImagem.findFirst({
            where: { grupo_id: grupoId },
            orderBy: { timestamp: 'desc' },
            select: { imagem_id: true, modification_type: true },
        });
        if (!latest || latest.modification_type === 'DELETE') {
            throw new errorHandler_1.NotFoundError('Logo do grupo');
        }
        await prismaClient_1.prisma.grupoImagem.create({
            data: {
                grupo_id: grupoId,
                imagem_id: latest.imagem_id,
                modified_by: usuarioId,
                modification_type: 'DELETE',
            },
        });
    }
}
exports.GrupoImagemService = GrupoImagemService;
//# sourceMappingURL=grupoImagemService.js.map