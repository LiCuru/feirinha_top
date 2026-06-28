import { prisma } from '../../prismaClient';
import { ValidationError, NotFoundError } from '../../middleware/errorHandler';
import { ResourceAuthService } from '../auth/resourceAuthService';

/**
 * Plant images (planta_imagem). Soft-delete via deleted/deleted_by/deleted_at.
 * Only one image is "principal" at a time per plant.
 */
export class PlantaImagemService {
    /**
     * Attach an existing imagem (uploaded by the user) to the planta.
     * The first image for a plant is automatically set as principal.
     */
    static async add(userId: string, plantaId: string, imagemId: string, makePrincipal = false) {
        await ResourceAuthService.assertCanManage(userId, 'planta', plantaId);
        if (!imagemId) throw new ValidationError('imagem_id é obrigatório');

        const imagem = await prisma.imagem.findUnique({
            where: { id: imagemId },
            select: { id: true, uploaded_by: true, deleted: true },
        });
        if (!imagem || imagem.deleted) throw new NotFoundError('Imagem');
        if (imagem.uploaded_by !== userId) {
            throw new ValidationError('Você só pode usar imagens que você mesmo enviou');
        }

        // First image becomes principal automatically.
        const existing = await prisma.plantaImagem.count({
            where: { planta_ou_semente_id: plantaId, deleted: false },
        });
        const principal = makePrincipal || existing === 0;

        if (principal) {
            await prisma.plantaImagem.updateMany({
                where: { planta_ou_semente_id: plantaId, deleted: false, principal: true },
                data: { principal: false },
            });
        }

        return prisma.plantaImagem.create({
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

    static async list(userId: string, plantaId: string) {
        await ResourceAuthService.assertCanView(userId, 'planta', plantaId);

        return prisma.plantaImagem.findMany({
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

    static async setPrincipal(userId: string, plantaId: string, plantaImagemId: string) {
        await ResourceAuthService.assertCanManage(userId, 'planta', plantaId);

        const target = await prisma.plantaImagem.findUnique({
            where: { id: plantaImagemId },
            select: { planta_ou_semente_id: true, deleted: true },
        });
        if (!target || target.deleted || target.planta_ou_semente_id !== plantaId) {
            throw new NotFoundError('Imagem da planta');
        }

        await prisma.$transaction([
            prisma.plantaImagem.updateMany({
                where: { planta_ou_semente_id: plantaId, deleted: false, principal: true },
                data: { principal: false },
            }),
            prisma.plantaImagem.update({ where: { id: plantaImagemId }, data: { principal: true } }),
        ]);
    }

    static async remove(userId: string, plantaId: string, plantaImagemId: string) {
        await ResourceAuthService.assertCanManage(userId, 'planta', plantaId);

        const result = await prisma.plantaImagem.updateMany({
            where: { id: plantaImagemId, planta_ou_semente_id: plantaId, deleted: false },
            data: { deleted: true, deleted_by: userId, deleted_at: new Date() },
        });
        if (result.count === 0) throw new NotFoundError('Imagem da planta');
    }
}
