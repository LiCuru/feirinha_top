"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.ProcessamentoImagemService = void 0;
const prismaClient_1 = require("../../prismaClient");
const errorHandler_1 = require("../../middleware/errorHandler");
const resourceAuthService_1 = require("../auth/resourceAuthService");
const userProfileSelect_1 = require("../user/userProfileSelect");
/** Mirrors ColheitaImagemService — soft-delete, principal toggle, dated photos. */
class ProcessamentoImagemService {
    static async add(userId, processamentoId, imagemId, opts = {}) {
        await resourceAuthService_1.ResourceAuthService.assertCanManage(userId, 'processamento', processamentoId);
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
                if (Number.isNaN(parsed.getTime()))
                    throw new errorHandler_1.ValidationError('data_da_imagem inválida');
                dataDaImagem = parsed;
            }
        }
        const existing = await prismaClient_1.prisma.processamentoImagem.count({
            where: { processamento_id: processamentoId, deleted: false },
        });
        const principal = !!opts.makePrincipal || existing === 0;
        if (principal) {
            await prismaClient_1.prisma.processamentoImagem.updateMany({
                where: { processamento_id: processamentoId, deleted: false, principal: true },
                data: { principal: false },
            });
        }
        return prismaClient_1.prisma.processamentoImagem.create({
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
    static async list(userId, processamentoId) {
        await resourceAuthService_1.ResourceAuthService.assertCanView(userId, 'processamento', processamentoId);
        const rows = await prismaClient_1.prisma.processamentoImagem.findMany({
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
                creator: { select: userProfileSelect_1.userProfileSelect },
            },
        });
        return rows.map((r) => ({ ...r, creator: (0, userProfileSelect_1.toUserProfile)(r.creator) }));
    }
    static async setPrincipal(userId, processamentoId, processamentoImagemId) {
        await resourceAuthService_1.ResourceAuthService.assertCanManage(userId, 'processamento', processamentoId);
        const target = await prismaClient_1.prisma.processamentoImagem.findUnique({
            where: { id: processamentoImagemId },
            select: { processamento_id: true, deleted: true },
        });
        if (!target || target.deleted || target.processamento_id !== processamentoId) {
            throw new errorHandler_1.NotFoundError('Imagem do processamento');
        }
        await prismaClient_1.prisma.$transaction([
            prismaClient_1.prisma.processamentoImagem.updateMany({
                where: { processamento_id: processamentoId, deleted: false, principal: true },
                data: { principal: false },
            }),
            prismaClient_1.prisma.processamentoImagem.update({ where: { id: processamentoImagemId }, data: { principal: true } }),
        ]);
    }
    static async remove(userId, processamentoId, processamentoImagemId) {
        await resourceAuthService_1.ResourceAuthService.assertCanManage(userId, 'processamento', processamentoId);
        const result = await prismaClient_1.prisma.processamentoImagem.updateMany({
            where: { id: processamentoImagemId, processamento_id: processamentoId, deleted: false },
            data: { deleted: true, deleted_by: userId, deleted_at: new Date() },
        });
        if (result.count === 0)
            throw new errorHandler_1.NotFoundError('Imagem do processamento');
    }
}
exports.ProcessamentoImagemService = ProcessamentoImagemService;
//# sourceMappingURL=processamentoImagemService.js.map