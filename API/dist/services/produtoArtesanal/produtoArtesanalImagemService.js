"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.ProdutoArtesanalImagemService = void 0;
const prismaClient_1 = require("../../prismaClient");
const errorHandler_1 = require("../../middleware/errorHandler");
const resourceAuthService_1 = require("../auth/resourceAuthService");
const cardHistoricoService_1 = require("../historico/cardHistoricoService");
/**
 * Produto artesanal images (produto_artesanal_imagem). Soft-delete via
 * deleted/deleted_by/deleted_at. Only one image is "principal" at a time.
 * Mirrors {@link PlantaImagemService}.
 */
class ProdutoArtesanalImagemService {
    static async add(userId, produtoId, imagemId, makePrincipal = false) {
        await resourceAuthService_1.ResourceAuthService.assertCanManage(userId, 'produto_artesanal', produtoId);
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
        const existing = await prismaClient_1.prisma.produtoArtesanalImagem.count({
            where: { produto_artesanal_id: produtoId, deleted: false },
        });
        const principal = makePrincipal || existing === 0;
        if (principal) {
            await prismaClient_1.prisma.produtoArtesanalImagem.updateMany({
                where: { produto_artesanal_id: produtoId, deleted: false, principal: true },
                data: { principal: false },
            });
        }
        const link = await prismaClient_1.prisma.produtoArtesanalImagem.create({
            data: {
                produto_artesanal_id: produtoId,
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
        await cardHistoricoService_1.CardHistoricoService.registrar(userId, [{ tipo: 'produto_artesanal', id: produtoId }], 'producao', 'foto_adicionada', 'Foto adicionada');
        return link;
    }
    static async list(userId, produtoId) {
        await resourceAuthService_1.ResourceAuthService.assertCanView(userId, 'produto_artesanal', produtoId);
        return prismaClient_1.prisma.produtoArtesanalImagem.findMany({
            where: { produto_artesanal_id: produtoId, deleted: false },
            orderBy: [{ principal: 'desc' }, { created_at: 'asc' }],
            select: {
                id: true,
                principal: true,
                created_at: true,
                imagem: { select: { id: true, imagem_url: true } },
            },
        });
    }
    static async setPrincipal(userId, produtoId, produtoImagemId) {
        await resourceAuthService_1.ResourceAuthService.assertCanManage(userId, 'produto_artesanal', produtoId);
        const target = await prismaClient_1.prisma.produtoArtesanalImagem.findUnique({
            where: { id: produtoImagemId },
            select: { produto_artesanal_id: true, deleted: true },
        });
        if (!target || target.deleted || target.produto_artesanal_id !== produtoId) {
            throw new errorHandler_1.NotFoundError('Imagem do produto');
        }
        await prismaClient_1.prisma.$transaction([
            prismaClient_1.prisma.produtoArtesanalImagem.updateMany({
                where: { produto_artesanal_id: produtoId, deleted: false, principal: true },
                data: { principal: false },
            }),
            prismaClient_1.prisma.produtoArtesanalImagem.update({ where: { id: produtoImagemId }, data: { principal: true } }),
        ]);
        await cardHistoricoService_1.CardHistoricoService.registrar(userId, [{ tipo: 'produto_artesanal', id: produtoId }], 'producao', 'foto_principal', 'Foto principal trocada');
    }
    static async remove(userId, produtoId, produtoImagemId) {
        await resourceAuthService_1.ResourceAuthService.assertCanManage(userId, 'produto_artesanal', produtoId);
        const result = await prismaClient_1.prisma.produtoArtesanalImagem.updateMany({
            where: { id: produtoImagemId, produto_artesanal_id: produtoId, deleted: false },
            data: { deleted: true, deleted_by: userId, deleted_at: new Date() },
        });
        if (result.count === 0)
            throw new errorHandler_1.NotFoundError('Imagem do produto');
        await cardHistoricoService_1.CardHistoricoService.registrar(userId, [{ tipo: 'produto_artesanal', id: produtoId }], 'producao', 'foto_removida', 'Foto removida');
    }
}
exports.ProdutoArtesanalImagemService = ProdutoArtesanalImagemService;
//# sourceMappingURL=produtoArtesanalImagemService.js.map