import { prisma } from '../../prismaClient';
import { ValidationError, NotFoundError } from '../../middleware/errorHandler';
import { ResourceAuthService } from '../auth/resourceAuthService';
import { userProfileSelect, toUserProfile } from '../user/userProfileSelect';

/**
 * Plantio images. Soft-delete via deleted/deleted_by/deleted_at. One image is
 * principal at a time. Mirrors PlantaImagemService.
 */
export class PlantioImagemService {
    static async add(
        userId: string,
        plantioId: string,
        imagemId: string,
        opts: { makePrincipal?: boolean; dataDaImagem?: string | null } = {},
    ) {
        await ResourceAuthService.assertCanManage(userId, 'plantio', plantioId);
        if (!imagemId) throw new ValidationError('imagem_id é obrigatório');

        const imagem = await prisma.imagem.findUnique({
            where: { id: imagemId },
            select: { id: true, uploaded_by: true, deleted: true },
        });
        if (!imagem || imagem.deleted) throw new NotFoundError('Imagem');
        if (imagem.uploaded_by !== userId) {
            throw new ValidationError('Você só pode usar imagens que você mesmo enviou');
        }

        let dataDaImagem: Date | null = null;
        if (opts.dataDaImagem) {
            const trimmed = opts.dataDaImagem.trim();
            if (trimmed) {
                const parsed = new Date(trimmed);
                if (Number.isNaN(parsed.getTime())) {
                    throw new ValidationError('data_da_imagem inválida');
                }
                dataDaImagem = parsed;
            }
        }

        const existing = await prisma.plantioImagem.count({
            where: { plantio_id: plantioId, deleted: false },
        });
        const principal = !!opts.makePrincipal || existing === 0;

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

    static async list(userId: string | null, plantioId: string) {
        await ResourceAuthService.assertCanView(userId, 'plantio', plantioId);

        const rows = await prisma.plantioImagem.findMany({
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
                creator: { select: userProfileSelect },
            },
        });
        return rows.map((r) => ({ ...r, creator: toUserProfile(r.creator) }));
    }

    static async setPrincipal(userId: string, plantioId: string, plantioImagemId: string) {
        await ResourceAuthService.assertCanManage(userId, 'plantio', plantioId);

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
        await ResourceAuthService.assertCanManage(userId, 'plantio', plantioId);

        const result = await prisma.plantioImagem.updateMany({
            where: { id: plantioImagemId, plantio_id: plantioId, deleted: false },
            data: { deleted: true, deleted_by: userId, deleted_at: new Date() },
        });
        if (result.count === 0) throw new NotFoundError('Imagem do plantio');
    }
}
