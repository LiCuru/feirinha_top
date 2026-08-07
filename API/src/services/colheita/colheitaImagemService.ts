import { prisma } from '../../prismaClient';
import { ValidationError, NotFoundError } from '../../middleware/errorHandler';
import { ResourceAuthService } from '../auth/resourceAuthService';
import { userProfileSelect, toUserProfile } from '../user/userProfileSelect';

/** Mirrors PlantioImagemService — soft-delete, principal toggle, dated photos. */
export class ColheitaImagemService {
    static async add(
        userId: string,
        colheitaId: string,
        imagemId: string,
        opts: { makePrincipal?: boolean; dataDaImagem?: string | null } = {},
    ) {
        await ResourceAuthService.assertCanManage(userId, 'colheita', colheitaId);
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
                if (Number.isNaN(parsed.getTime())) throw new ValidationError('data_da_imagem inválida');
                dataDaImagem = parsed;
            }
        }

        const existing = await prisma.colheitaImagem.count({
            where: { colheita_id: colheitaId, deleted: false },
        });
        const principal = !!opts.makePrincipal || existing === 0;

        if (principal) {
            await prisma.colheitaImagem.updateMany({
                where: { colheita_id: colheitaId, deleted: false, principal: true },
                data: { principal: false },
            });
        }

        return prisma.colheitaImagem.create({
            data: {
                colheita_id: colheitaId,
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

    static async list(userId: string | null, colheitaId: string) {
        await ResourceAuthService.assertCanView(userId, 'colheita', colheitaId);

        const rows = await prisma.colheitaImagem.findMany({
            where: { colheita_id: colheitaId, deleted: false },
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

    static async setPrincipal(userId: string, colheitaId: string, colheitaImagemId: string) {
        await ResourceAuthService.assertCanManage(userId, 'colheita', colheitaId);

        const target = await prisma.colheitaImagem.findUnique({
            where: { id: colheitaImagemId },
            select: { colheita_id: true, deleted: true },
        });
        if (!target || target.deleted || target.colheita_id !== colheitaId) {
            throw new NotFoundError('Imagem da colheita');
        }

        await prisma.$transaction([
            prisma.colheitaImagem.updateMany({
                where: { colheita_id: colheitaId, deleted: false, principal: true },
                data: { principal: false },
            }),
            prisma.colheitaImagem.update({ where: { id: colheitaImagemId }, data: { principal: true } }),
        ]);
    }

    static async remove(userId: string, colheitaId: string, colheitaImagemId: string) {
        await ResourceAuthService.assertCanManage(userId, 'colheita', colheitaId);

        const result = await prisma.colheitaImagem.updateMany({
            where: { id: colheitaImagemId, colheita_id: colheitaId, deleted: false },
            data: { deleted: true, deleted_by: userId, deleted_at: new Date() },
        });
        if (result.count === 0) throw new NotFoundError('Imagem da colheita');
    }
}
