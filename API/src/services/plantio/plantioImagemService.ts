import { prisma } from '../../prismaClient';
import { ValidationError, NotFoundError } from '../../middleware/errorHandler';
import { PlantioAuthService } from './plantioAuthService';

/**
 * Plantio images. Soft-delete via deleted/deleted_by/deleted_at. One image is
 * principal at a time. Mirrors PlantaImagemService.
 */
export class PlantioImagemService {
    static async add(userId: string, plantioId: string, imagemId: string, makePrincipal = false) {
        await PlantioAuthService.assertCanManage(userId, plantioId);
        if (!imagemId) throw new ValidationError('imagem_id é obrigatório');

        const imagem = await prisma.imagem.findUnique({
            where: { id: imagemId },
            select: { id: true, uploaded_by: true, deleted: true },
        });
        if (!imagem || imagem.deleted) throw new NotFoundError('Imagem');
        if (imagem.uploaded_by !== userId) {
            throw new ValidationError('Você só pode usar imagens que você mesmo enviou');
        }

        const existing = await prisma.plantioImagem.count({
            where: { plantio_id: plantioId, deleted: false },
        });
        const principal = makePrincipal || existing === 0;

        if (principal) {
            await prisma.plantioImagem.updateMany({
                where: { plantio_id: plantioId, deleted: false, principal: true },
                data: { principal: false },
            });
        }

        return prisma.plantioImagem.create({
            data: {
                plantio_id: plantioId,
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

    static async list(userId: string, plantioId: string) {
        await PlantioAuthService.assertCanView(userId, plantioId);

        return prisma.plantioImagem.findMany({
            where: { plantio_id: plantioId, deleted: false },
            orderBy: [{ principal: 'desc' }, { created_at: 'asc' }],
            select: {
                id: true,
                principal: true,
                created_at: true,
                imagem: { select: { id: true, imagem_url: true } },
            },
        });
    }

    static async setPrincipal(userId: string, plantioId: string, plantioImagemId: string) {
        await PlantioAuthService.assertCanManage(userId, plantioId);

        const target = await prisma.plantioImagem.findUnique({
            where: { id: plantioImagemId },
            select: { plantio_id: true, deleted: true },
        });
        if (!target || target.deleted || target.plantio_id !== plantioId) {
            throw new NotFoundError('Imagem do plantio');
        }

        await prisma.$transaction([
            prisma.plantioImagem.updateMany({
                where: { plantio_id: plantioId, deleted: false, principal: true },
                data: { principal: false },
            }),
            prisma.plantioImagem.update({ where: { id: plantioImagemId }, data: { principal: true } }),
        ]);
    }

    static async remove(userId: string, plantioId: string, plantioImagemId: string) {
        await PlantioAuthService.assertCanManage(userId, plantioId);

        const result = await prisma.plantioImagem.updateMany({
            where: { id: plantioImagemId, plantio_id: plantioId, deleted: false },
            data: { deleted: true, deleted_by: userId, deleted_at: new Date() },
        });
        if (result.count === 0) throw new NotFoundError('Imagem do plantio');
    }
}
