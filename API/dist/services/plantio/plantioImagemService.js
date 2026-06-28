"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.PlantioImagemService = void 0;
const prismaClient_1 = require("../../prismaClient");
const errorHandler_1 = require("../../middleware/errorHandler");
const resourceAuthService_1 = require("../auth/resourceAuthService");
const userProfileSelect_1 = require("../user/userProfileSelect");
/**
 * Plantio images. Soft-delete via deleted/deleted_by/deleted_at. One image is
 * principal at a time. Mirrors PlantaImagemService.
 */
class PlantioImagemService {
    static async add(userId, plantioId, imagemId, opts = {}) {
        await resourceAuthService_1.ResourceAuthService.assertCanManage(userId, 'plantio', plantioId);
        if (!imagemId)
            throw new errorHandler_1.ValidationError('imagem_id é obrigatório');
        const imagem = await prismaClient_1.prisma.imagem.findUnique({
            where: { id: imagemId },
            select: { id: true, uploaded_by: true, deleted: true },
        });
        if (!imagem || imagem.deleted)
            throw new errorHandler_1.NotFoundError('Imagem');
        if (imagem.uploaded_by !== userId) {
            throw new errorHandler_1.ValidationError('Você só pode usar imagens que você mesmo enviou');
        }
        let dataDaImagem = null;
        if (opts.dataDaImagem) {
            const trimmed = opts.dataDaImagem.trim();
            if (trimmed) {
                const parsed = new Date(trimmed);
                if (Number.isNaN(parsed.getTime())) {
                    throw new errorHandler_1.ValidationError('data_da_imagem inválida');
                }
                dataDaImagem = parsed;
            }
        }
        const existing = await prismaClient_1.prisma.plantioImagem.count({
            where: { plantio_id: plantioId, deleted: false },
        });
        const principal = !!opts.makePrincipal || existing === 0;
        if (principal) {
            await prismaClient_1.prisma.plantioImagem.updateMany({
                where: { plantio_id: plantioId, deleted: false, principal: true },
                data: { principal: false },
            });
        }
        return prismaClient_1.prisma.plantioImagem.create({
            data: {
                plantio_id: plantioId,
                imagem_id: imagemId,
                principal,
                data_da_imagem: dataDaImagem,
                created_by: userId,
            },
            select: {
                id: true,
                principal: true,
                data_da_imagem: true,
                created_at: true,
                imagem: { select: { id: true, imagem_url: true, video_url: true } },
            },
        });
    }
    static async list(userId, plantioId) {
        await resourceAuthService_1.ResourceAuthService.assertCanView(userId, 'plantio', plantioId);
        const rows = await prismaClient_1.prisma.plantioImagem.findMany({
            where: { plantio_id: plantioId, deleted: false },
            // Strict chronological order. Photos without an explicit
            // data_da_imagem (typically the photo uploaded at plantio creation,
            // which represents the planting day itself) go first, then dated
            // photos in ascending order — i.e. timeline reads top-to-bottom.
            orderBy: [
                { data_da_imagem: { sort: 'asc', nulls: 'first' } },
                { created_at: 'asc' },
            ],
            select: {
                id: true,
                principal: true,
                data_da_imagem: true,
                created_at: true,
                imagem: { select: { id: true, imagem_url: true, video_url: true } },
                creator: { select: userProfileSelect_1.userProfileSelect },
            },
        });
        return rows.map((r) => ({ ...r, creator: (0, userProfileSelect_1.toUserProfile)(r.creator) }));
    }
    static async setPrincipal(userId, plantioId, plantioImagemId) {
        await resourceAuthService_1.ResourceAuthService.assertCanManage(userId, 'plantio', plantioId);
        const target = await prismaClient_1.prisma.plantioImagem.findUnique({
            where: { id: plantioImagemId },
            select: { plantio_id: true, deleted: true },
        });
        if (!target || target.deleted || target.plantio_id !== plantioId) {
            throw new errorHandler_1.NotFoundError('Imagem do plantio');
        }
        await prismaClient_1.prisma.$transaction([
            prismaClient_1.prisma.plantioImagem.updateMany({
                where: { plantio_id: plantioId, deleted: false, principal: true },
                data: { principal: false },
            }),
            prismaClient_1.prisma.plantioImagem.update({ where: { id: plantioImagemId }, data: { principal: true } }),
        ]);
    }
    static async remove(userId, plantioId, plantioImagemId) {
        await resourceAuthService_1.ResourceAuthService.assertCanManage(userId, 'plantio', plantioId);
        const result = await prismaClient_1.prisma.plantioImagem.updateMany({
            where: { id: plantioImagemId, plantio_id: plantioId, deleted: false },
            data: { deleted: true, deleted_by: userId, deleted_at: new Date() },
        });
        if (result.count === 0)
            throw new errorHandler_1.NotFoundError('Imagem do plantio');
    }
}
exports.PlantioImagemService = PlantioImagemService;
//# sourceMappingURL=plantioImagemService.js.map