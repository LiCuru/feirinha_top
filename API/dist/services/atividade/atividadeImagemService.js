"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.AtividadeImagemService = void 0;
const prismaClient_1 = require("../../prismaClient");
const errorHandler_1 = require("../../middleware/errorHandler");
const resourceAuthService_1 = require("../auth/resourceAuthService");
const userProfileSelect_1 = require("../user/userProfileSelect");
const atividadeAutor_1 = require("./atividadeAutor");
/**
 * Imagens de uma atividade (produção). Soft-delete via
 * deleted/deleted_by/deleted_at; uma principal por vez. Espelha PlantaImagemService.
 */
class AtividadeImagemService {
    static async add(userId, atividadeId, imagemId, opts = {}) {
        await resourceAuthService_1.ResourceAuthService.assertCanManage(userId, 'atividade', atividadeId);
        if (!imagemId)
            throw new errorHandler_1.ValidationError('imagem_id é obrigatório');
        const imagem = await prismaClient_1.prisma.imagem.findUnique({
            where: { id: imagemId },
            select: { id: true, uploaded_by: true, deleted: true },
        });
        if (!imagem || imagem.deleted)
            throw new errorHandler_1.NotFoundError('Imagem');
        if (imagem.uploaded_by !== userId)
            throw new errorHandler_1.ValidationError('Você só pode usar imagens que você mesmo enviou');
        let dataDaImagem = null;
        if (opts.dataDaImagem?.trim()) {
            const parsed = new Date(opts.dataDaImagem.trim());
            if (Number.isNaN(parsed.getTime()))
                throw new errorHandler_1.ValidationError('data_da_imagem inválida');
            dataDaImagem = parsed;
        }
        const existing = await prismaClient_1.prisma.atividadeImagem.count({ where: { atividade_id: atividadeId, deleted: false } });
        const principal = !!opts.makePrincipal || existing === 0;
        if (principal) {
            await prismaClient_1.prisma.atividadeImagem.updateMany({
                where: { atividade_id: atividadeId, deleted: false, principal: true },
                data: { principal: false },
            });
        }
        return prismaClient_1.prisma.atividadeImagem.create({
            data: { atividade_id: atividadeId, imagem_id: imagemId, principal, data_da_imagem: dataDaImagem, created_by: userId },
            select: {
                id: true, principal: true, data_da_imagem: true, created_at: true,
                imagem: { select: { id: true, imagem_url: true, video_url: true } },
            },
        });
    }
    static async list(userId, atividadeId) {
        await resourceAuthService_1.ResourceAuthService.assertCanView(userId, 'atividade', atividadeId);
        const rows = await prismaClient_1.prisma.atividadeImagem.findMany({
            where: { atividade_id: atividadeId, deleted: false },
            // Da mais nova para a mais velha: as datadas em ordem decrescente
            // (empate pelo envio mais recente) e, por último, as sem data — a
            // foto do dia da criação, a mais antiga da linha do tempo.
            orderBy: [{ data_da_imagem: { sort: 'desc', nulls: 'last' } }, { created_at: 'desc' }],
            select: {
                id: true, principal: true, data_da_imagem: true, created_at: true,
                imagem: { select: { id: true, imagem_url: true, video_url: true } },
                creator: { select: userProfileSelect_1.userProfileSelect },
            },
        });
        // De fora, o autor de cada foto é o grupo (ver atividadeAutor.ts).
        const { autor } = await (0, atividadeAutor_1.mascaraDeAutor)(userId, atividadeId);
        return rows.map((r) => ({ ...r, creator: autor((0, userProfileSelect_1.toUserProfile)(r.creator)) }));
    }
    static async setPrincipal(userId, atividadeId, atividadeImagemId) {
        await resourceAuthService_1.ResourceAuthService.assertCanManage(userId, 'atividade', atividadeId);
        const target = await prismaClient_1.prisma.atividadeImagem.findUnique({
            where: { id: atividadeImagemId },
            select: { atividade_id: true, deleted: true },
        });
        if (!target || target.deleted || target.atividade_id !== atividadeId)
            throw new errorHandler_1.NotFoundError('Imagem da atividade');
        await prismaClient_1.prisma.$transaction([
            prismaClient_1.prisma.atividadeImagem.updateMany({
                where: { atividade_id: atividadeId, deleted: false, principal: true },
                data: { principal: false },
            }),
            prismaClient_1.prisma.atividadeImagem.update({ where: { id: atividadeImagemId }, data: { principal: true } }),
        ]);
    }
    static async remove(userId, atividadeId, atividadeImagemId) {
        await resourceAuthService_1.ResourceAuthService.assertCanManage(userId, 'atividade', atividadeId);
        const result = await prismaClient_1.prisma.atividadeImagem.updateMany({
            where: { id: atividadeImagemId, atividade_id: atividadeId, deleted: false },
            data: { deleted: true, deleted_by: userId, deleted_at: new Date() },
        });
        if (result.count === 0)
            throw new errorHandler_1.NotFoundError('Imagem da atividade');
    }
}
exports.AtividadeImagemService = AtividadeImagemService;
//# sourceMappingURL=atividadeImagemService.js.map