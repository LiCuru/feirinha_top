"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.PlantaImagemService = void 0;
const prismaClient_1 = require("../../prismaClient");
const errorHandler_1 = require("../../middleware/errorHandler");
const resourceAuthService_1 = require("../auth/resourceAuthService");
/**
 * Plant images (planta_imagem). Soft-delete via deleted/deleted_by/deleted_at.
 * Only one image is "principal" at a time per plant.
 */
class PlantaImagemService {
    /**
     * Attach an existing imagem (uploaded by the user) to the planta.
     * The first image for a plant is automatically set as principal.
     */
    static async add(userId, plantaId, imagemId, makePrincipal = false) {
        await resourceAuthService_1.ResourceAuthService.assertCanManage(userId, 'planta', plantaId);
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
        // First image becomes principal automatically.
        const existing = await prismaClient_1.prisma.plantaImagem.count({
            where: { planta_ou_semente_id: plantaId, deleted: false },
        });
        const principal = makePrincipal || existing === 0;
        if (principal) {
            await prismaClient_1.prisma.plantaImagem.updateMany({
                where: { planta_ou_semente_id: plantaId, deleted: false, principal: true },
                data: { principal: false },
            });
        }
        return prismaClient_1.prisma.plantaImagem.create({
            data: {
                planta_ou_semente_id: plantaId,
                imagem_id: imagemId,
                principal,
                created_by: userId,
            },
            select: {
                id: true,
                principal: true,
                created_at: true,
                imagem: { select: { id: true, imagem_url: true } },
            },
        });
    }
    static async list(userId, plantaId) {
        await resourceAuthService_1.ResourceAuthService.assertCanView(userId, 'planta', plantaId);
        return prismaClient_1.prisma.plantaImagem.findMany({
            where: { planta_ou_semente_id: plantaId, deleted: false },
            orderBy: [{ principal: 'desc' }, { created_at: 'asc' }],
            select: {
                id: true,
                principal: true,
                created_at: true,
                imagem: { select: { id: true, imagem_url: true } },
            },
        });
    }
    static async setPrincipal(userId, plantaId, plantaImagemId) {
        await resourceAuthService_1.ResourceAuthService.assertCanManage(userId, 'planta', plantaId);
        const target = await prismaClient_1.prisma.plantaImagem.findUnique({
            where: { id: plantaImagemId },
            select: { planta_ou_semente_id: true, deleted: true },
        });
        if (!target || target.deleted || target.planta_ou_semente_id !== plantaId) {
            throw new errorHandler_1.NotFoundError('Imagem da planta');
        }
        await prismaClient_1.prisma.$transaction([
            prismaClient_1.prisma.plantaImagem.updateMany({
                where: { planta_ou_semente_id: plantaId, deleted: false, principal: true },
                data: { principal: false },
            }),
            prismaClient_1.prisma.plantaImagem.update({ where: { id: plantaImagemId }, data: { principal: true } }),
        ]);
    }
    static async remove(userId, plantaId, plantaImagemId) {
        await resourceAuthService_1.ResourceAuthService.assertCanManage(userId, 'planta', plantaId);
        const result = await prismaClient_1.prisma.plantaImagem.updateMany({
            where: { id: plantaImagemId, planta_ou_semente_id: plantaId, deleted: false },
            data: { deleted: true, deleted_by: userId, deleted_at: new Date() },
        });
        if (result.count === 0)
            throw new errorHandler_1.NotFoundError('Imagem da planta');
    }
}
exports.PlantaImagemService = PlantaImagemService;
//# sourceMappingURL=plantaImagemService.js.map