"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.ProdutoArtesanalService = void 0;
const prismaClient_1 = require("../../prismaClient");
const errorHandler_1 = require("../../middleware/errorHandler");
const resourceAuthService_1 = require("../auth/resourceAuthService");
const socialGraphService_1 = require("../social/socialGraphService");
const userProfileSelect_1 = require("../user/userProfileSelect");
/**
 * Produto artesanal (handmade/processed product) CRUD. Same core+history+image
 * pattern as {@link PlantaService}, but with no species/variedade and no
 * plantio/colheita stages — only processamentos hang off it. Privacy-first per
 * LGPD: created `private`; owner opts into `public` via setVisibility.
 *
 * Produtos are single-owner (no cross-user contribution flow), so there is no
 * "external contributions" visibility lock here — the owner can always share.
 */
class ProdutoArtesanalService {
    static validateNome(nome) {
        const trimmed = (nome ?? '').trim();
        if (trimmed.length < 2)
            throw new errorHandler_1.ValidationError('Nome do produto deve ter ao menos 2 caracteres');
        if (trimmed.length > 255)
            throw new errorHandler_1.ValidationError('Nome muito longo (máximo 255 caracteres)');
        return trimmed;
    }
    static validateDescricao(descricao) {
        if (descricao == null)
            return null;
        const trimmed = descricao.trim();
        if (!trimmed)
            return null;
        if (trimmed.length > 5000)
            throw new errorHandler_1.ValidationError('Descrição muito longa (máximo 5000 caracteres)');
        return trimmed;
    }
    static async create(creatorId, input) {
        const nome = this.validateNome(input.nome);
        const descricao = this.validateDescricao(input.descricao);
        const imagemIds = (input.imagem_ids?.length
            ? input.imagem_ids
            : input.imagem_id
                ? [input.imagem_id]
                : []).filter((id) => typeof id === 'string' && id.length > 0);
        // Validate ownership of every imagem BEFORE the transaction.
        if (imagemIds.length > 0) {
            const imgs = await prismaClient_1.prisma.imagem.findMany({
                where: { id: { in: imagemIds } },
                select: { id: true, uploaded_by: true, deleted: true },
            });
            if (imgs.length !== imagemIds.length)
                throw new errorHandler_1.NotFoundError('Imagem');
            for (const img of imgs) {
                if (img.deleted)
                    throw new errorHandler_1.NotFoundError('Imagem');
                if (img.uploaded_by !== creatorId) {
                    throw new errorHandler_1.ValidationError('Você só pode usar imagens que você mesmo enviou');
                }
            }
        }
        const produtoId = await prismaClient_1.prisma.$transaction(async (tx) => {
            const created = await tx.produtoArtesanal.create({
                data: { visibility: 'private', created_by: creatorId },
                select: { id: true },
            });
            await tx.produtoArtesanalNome.create({
                data: { produto_artesanal_id: created.id, nome, created_by: creatorId },
            });
            if (descricao) {
                await tx.produtoArtesanalDescricao.create({
                    data: { produto_artesanal_id: created.id, descricao, created_by: creatorId },
                });
            }
            for (let i = 0; i < imagemIds.length; i++) {
                await tx.produtoArtesanalImagem.create({
                    data: {
                        produto_artesanal_id: created.id,
                        imagem_id: imagemIds[i],
                        principal: i === 0,
                        created_by: creatorId,
                    },
                });
            }
            return created.id;
        });
        return this.getById(produtoId, creatorId);
    }
    /** Produtos the user owns. Soft-deleted ones live in {@link listDeleted}. */
    static async listMine(usuarioId) {
        const produtos = await prismaClient_1.prisma.produtoArtesanal.findMany({
            where: { created_by: usuarioId, deleted_at: null },
            orderBy: { created_at: 'desc' },
            select: this.summarySelect,
        });
        return produtos.map((p) => this.toSummary(p, true));
    }
    /** Public feed of produtos from other users (public only). */
    static async listPublic(viewerId, limit = 50) {
        const produtos = await prismaClient_1.prisma.produtoArtesanal.findMany({
            where: { visibility: 'public', created_by: { not: viewerId }, deleted_at: null },
            orderBy: { created_at: 'desc' },
            take: Math.min(Math.max(limit, 1), 100),
            select: this.summarySelect,
        });
        return produtos.map((p) => this.toSummary(p, false));
    }
    static async getById(produtoId, viewerId) {
        await resourceAuthService_1.ResourceAuthService.assertCanView(viewerId, 'produto_artesanal', produtoId);
        const produto = await prismaClient_1.prisma.produtoArtesanal.findUnique({
            where: { id: produtoId },
            select: {
                id: true,
                visibility: true,
                created_by: true,
                created_at: true,
                produto_nomes: { orderBy: { created_at: 'desc' }, take: 1, select: { nome: true } },
                produto_descricoes: { orderBy: { created_at: 'desc' }, take: 1, select: { descricao: true } },
            },
        });
        if (!produto)
            throw new errorHandler_1.NotFoundError('Produto artesanal');
        const isOwner = produto.created_by === viewerId;
        const { produto_nomes, produto_descricoes, ...rest } = produto;
        return {
            ...rest,
            denounced: false,
            public: rest.visibility === 'public',
            nome: produto_nomes[0]?.nome ?? null,
            descricao: produto_descricoes[0]?.descricao ?? null,
            is_owner: isOwner,
            can_share: isOwner,
        };
    }
    /** Set visibility level. Records the change in produto_artesanal_public. */
    static async setVisibility(produtoId, userId, visibilityInput) {
        const visibility = (0, socialGraphService_1.normalizeVisibility)(visibilityInput);
        if (!(0, socialGraphService_1.isValidVisibility)(visibility)) {
            throw new errorHandler_1.ValidationError('Visibilidade inválida (private | public)');
        }
        await resourceAuthService_1.ResourceAuthService.assertCanManage(userId, 'produto_artesanal', produtoId);
        const current = await prismaClient_1.prisma.produtoArtesanal.findUnique({
            where: { id: produtoId },
            select: { visibility: true },
        });
        if (!current)
            throw new errorHandler_1.NotFoundError('Produto artesanal');
        if (current.visibility === visibility) {
            return { visibility, public: visibility === 'public' };
        }
        await prismaClient_1.prisma.$transaction([
            prismaClient_1.prisma.produtoArtesanal.update({ where: { id: produtoId }, data: { visibility } }),
            prismaClient_1.prisma.produtoArtesanalPublic.create({
                data: { produto_artesanal_id: produtoId, visibility, public_by: userId },
            }),
        ]);
        return { visibility, public: visibility === 'public' };
    }
    static async setPublic(produtoId, userId, isPublic) {
        return this.setVisibility(produtoId, userId, (0, socialGraphService_1.visibilityFromBoolean)(isPublic));
    }
    static async remove(produtoId, userId) {
        await resourceAuthService_1.ResourceAuthService.assertCanManage(userId, 'produto_artesanal', produtoId);
        await prismaClient_1.prisma.produtoArtesanal.update({
            where: { id: produtoId },
            data: { deleted_at: new Date(), deleted_by: userId },
        });
    }
    static async restore(produtoId, userId) {
        await resourceAuthService_1.ResourceAuthService.assertCanManage(userId, 'produto_artesanal', produtoId);
        await prismaClient_1.prisma.produtoArtesanal.update({
            where: { id: produtoId },
            data: { deleted_at: null, deleted_by: null },
        });
    }
    static async listDeleted(usuarioId) {
        const produtos = await prismaClient_1.prisma.produtoArtesanal.findMany({
            where: { created_by: usuarioId, deleted_at: { not: null } },
            orderBy: { deleted_at: 'desc' },
            select: this.summarySelect,
        });
        return produtos.map((p) => this.toSummary(p, false));
    }
}
exports.ProdutoArtesanalService = ProdutoArtesanalService;
// ── shared select shape for list views ─────────────────────────────────────
ProdutoArtesanalService.summarySelect = {
    id: true,
    visibility: true,
    created_by: true,
    created_at: true,
    deleted_at: true,
    creator: { select: userProfileSelect_1.userProfileSelect },
    produto_nomes: {
        orderBy: { created_at: 'desc' },
        take: 1,
        select: { nome: true, creator: { select: userProfileSelect_1.userProfileSelect } },
    },
    public_changes: {
        orderBy: { public_at: 'desc' },
        take: 1,
        select: { public_changer: { select: userProfileSelect_1.userProfileSelect } },
    },
    produto_descricoes: { orderBy: { created_at: 'desc' }, take: 1, select: { descricao: true } },
    produto_imagens: {
        where: { deleted: false },
        orderBy: [{ principal: 'desc' }, { created_at: 'desc' }],
        take: 10,
        select: {
            id: true,
            principal: true,
            imagem: { select: { imagem_url: true } },
            creator: { select: userProfileSelect_1.userProfileSelect },
        },
    },
};
ProdutoArtesanalService.toSummary = (p, canShare = true) => ({
    id: p.id,
    visibility: p.visibility,
    public: p.visibility === 'public',
    denounced: false,
    created_by: p.created_by,
    created_at: p.created_at,
    deleted_at: p.deleted_at ?? null,
    creator: (0, userProfileSelect_1.toUserProfile)(p.creator),
    can_share: canShare,
    nome: p.produto_nomes[0]?.nome ?? null,
    nome_creator: (0, userProfileSelect_1.toUserProfile)(p.produto_nomes[0]?.creator),
    visibility_creator: (0, userProfileSelect_1.toUserProfile)(p.public_changes[0]?.public_changer ?? null),
    descricao: p.produto_descricoes[0]?.descricao ?? null,
    imagem_url: p.produto_imagens[0]?.imagem?.imagem_url ?? null,
    imagem_urls: p.produto_imagens.map((pi) => pi.imagem?.imagem_url).filter(Boolean),
    imagens: p.produto_imagens.map((pi) => ({
        id: pi.id,
        url: pi.imagem?.imagem_url ?? null,
        principal: pi.principal,
        creator: (0, userProfileSelect_1.toUserProfile)(pi.creator),
    })).filter((i) => i.url),
});
//# sourceMappingURL=produtoArtesanalService.js.map