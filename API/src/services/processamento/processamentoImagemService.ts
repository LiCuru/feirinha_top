import { prisma } from '../../prismaClient';
import { ValidationError, NotFoundError } from '../../middleware/errorHandler';
import { ResourceAuthService } from '../auth/resourceAuthService';
import { userProfileSelect, toUserProfile } from '../user/userProfileSelect';

/** Mirrors ColheitaImagemService — soft-delete, principal toggle, dated photos. */
export class ProcessamentoImagemService {
    static async add(
        userId: string,
        processamentoId: string,
        imagemId: string,
        opts: { makePrincipal?: boolean; dataDaImagem?: string | null } = {},
    ) {
        await ResourceAuthService.assertCanManage(userId, 'processamento', processamentoId);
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

        const existing = await prisma.processamentoImagem.count({
            where: { processamento_id: processamentoId, deleted: false },
        });
        const principal = !!opts.makePrincipal || existing === 0;

        if (principal) {
            await prisma.processamentoImagem.updateMany({
                where: { processamento_id: processamentoId, deleted: false, principal: true },
                data: { principal: false },
            });
        }

        return prisma.processamentoImagem.create({
            data: {
                processamento_id: processamentoId,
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

    static async list(userId: string | null, processamentoId: string) {
        await ResourceAuthService.assertCanView(userId, 'processamento', processamentoId);

        const rows = await prisma.processamentoImagem.findMany({
            where: { processamento_id: processamentoId, deleted: false },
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

    static async setPrincipal(userId: string, processamentoId: string, processamentoImagemId: string) {
        await ResourceAuthService.assertCanManage(userId, 'processamento', processamentoId);

        const target = await prisma.processamentoImagem.findUnique({
            where: { id: processamentoImagemId },
            select: { processamento_id: true, deleted: true },
        });
        if (!target || target.deleted || target.processamento_id !== processamentoId) {
            throw new NotFoundError('Imagem do processamento');
        }

        await prisma.$transaction([
            prisma.processamentoImagem.updateMany({
                where: { processamento_id: processamentoId, deleted: false, principal: true },
                data: { principal: false },
            }),
            prisma.processamentoImagem.update({ where: { id: processamentoImagemId }, data: { principal: true } }),
        ]);
    }

    static async remove(userId: string, processamentoId: string, processamentoImagemId: string) {
        await ResourceAuthService.assertCanManage(userId, 'processamento', processamentoId);

        const result = await prisma.processamentoImagem.updateMany({
            where: { id: processamentoImagemId, processamento_id: processamentoId, deleted: false },
            data: { deleted: true, deleted_by: userId, deleted_at: new Date() },
        });
        if (result.count === 0) throw new NotFoundError('Imagem do processamento');
    }
}
