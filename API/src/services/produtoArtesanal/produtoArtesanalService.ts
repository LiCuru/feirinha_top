import { prisma } from '../../prismaClient';
import { ValidationError, NotFoundError } from '../../middleware/errorHandler';
import { ResourceAuthService } from '../auth/resourceAuthService';
import { isValidVisibility, normalizeVisibility, visibilityFromBoolean } from '../social/socialGraphService';
import { userProfileSelect, toUserProfile } from '../user/userProfileSelect';

interface CreateProdutoArtesanalInput {
    nome: string;
    descricao?: string | null;
    /** Optional (single): imagem_id of an already-uploaded image. */
    imagem_id?: string;
    /** Optional (multi): imagem_ids of already-uploaded images. The first one
     *  is set as principal. Takes precedence over imagem_id when provided. */
    imagem_ids?: string[];
}

/**
 * Produto artesanal (handmade/processed product) CRUD. Same core+history+image
 * pattern as {@link PlantaService}, but with no species/variedade and no
 * plantio/colheita stages — only processamentos hang off it. Privacy-first per
 * LGPD: created `private`; owner opts into `public` via setVisibility.
 *
 * Produtos are single-owner (no cross-user contribution flow), so there is no
 * "external contributions" visibility lock here — the owner can always share.
 */
export class ProdutoArtesanalService {
    private static validateNome(nome: string | null | undefined): string {
        const trimmed = (nome ?? '').trim();
        if (trimmed.length < 2) throw new ValidationError('Nome do produto deve ter ao menos 2 caracteres');
        if (trimmed.length > 255) throw new ValidationError('Nome muito longo (máximo 255 caracteres)');
        return trimmed;
    }

    private static validateDescricao(descricao: string | null | undefined): string | null {
        if (descricao == null) return null;
        const trimmed = descricao.trim();
        if (!trimmed) return null;
        if (trimmed.length > 5000) throw new ValidationError('Descrição muito longa (máximo 5000 caracteres)');
        return trimmed;
    }

    static async create(creatorId: string, input: CreateProdutoArtesanalInput) {
        const nome = this.validateNome(input.nome);
        const descricao = this.validateDescricao(input.descricao);

        const imagemIds = (input.imagem_ids?.length
            ? input.imagem_ids
            : input.imagem_id
                ? [input.imagem_id]
                : []
        ).filter((id): id is string => typeof id === 'string' && id.length > 0);

        // Validate ownership of every imagem BEFORE the transaction.
        if (imagemIds.length > 0) {
            const imgs = await prisma.imagem.findMany({
                where: { id: { in: imagemIds } },
                select: { id: true, uploaded_by: true, deleted: true },
            });
            if (imgs.length !== imagemIds.length) throw new NotFoundError('Imagem');
            for (const img of imgs) {
                if (img.deleted) throw new NotFoundError('Imagem');
                if (img.uploaded_by !== creatorId) {
                    throw new ValidationError('Você só pode usar imagens que você mesmo enviou');
                }
            }
        }

        const produtoId = await prisma.$transaction(async (tx) => {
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
    static async listMine(usuarioId: string) {
        const produtos = await prisma.produtoArtesanal.findMany({
            where: { created_by: usuarioId, deleted_at: null },
            orderBy: { created_at: 'desc' },
            select: this.summarySelect,
        });
        return produtos.map((p) => this.toSummary(p, true));
    }

    /** Public feed of produtos from other users (public only). */
    static async listPublic(viewerId: string, limit = 50) {
        const produtos = await prisma.produtoArtesanal.findMany({
            where: { visibility: 'public', created_by: { not: viewerId }, deleted_at: null },
            orderBy: { created_at: 'desc' },
            take: Math.min(Math.max(limit, 1), 100),
            select: this.summarySelect,
        });
        return produtos.map((p) => this.toSummary(p, false));
    }

    static async getById(produtoId: string, viewerId: string) {
        await ResourceAuthService.assertCanView(viewerId, 'produto_artesanal', produtoId);

        const produto = await prisma.produtoArtesanal.findUnique({
            where: { id: produtoId },
            select: {
                id: true,
                visibility: true,
                created_by: true,
                created_at: true,
                produto_nomes:      { orderBy: { created_at: 'desc' }, take: 1, select: { nome: true } },
                produto_descricoes: { orderBy: { created_at: 'desc' }, take: 1, select: { descricao: true } },
            },
        });
        if (!produto) throw new NotFoundError('Produto artesanal');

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
    static async setVisibility(produtoId: string, userId: string, visibilityInput: unknown) {
        const visibility = normalizeVisibility(visibilityInput);
        if (!isValidVisibility(visibility)) {
            throw new ValidationError('Visibilidade inválida (private | public)');
        }
        await ResourceAuthService.assertCanManage(userId, 'produto_artesanal', produtoId);

        const current = await prisma.produtoArtesanal.findUnique({
            where: { id: produtoId },
            select: { visibility: true },
        });
        if (!current) throw new NotFoundError('Produto artesanal');
        if (current.visibility === visibility) {
            return { visibility, public: visibility === 'public' };
        }

        await prisma.$transaction([
            prisma.produtoArtesanal.update({ where: { id: produtoId }, data: { visibility } }),
            prisma.produtoArtesanalPublic.create({
                data: { produto_artesanal_id: produtoId, visibility, public_by: userId },
            }),
        ]);
        return { visibility, public: visibility === 'public' };
    }

    static async setPublic(produtoId: string, userId: string, isPublic: boolean) {
        return this.setVisibility(produtoId, userId, visibilityFromBoolean(isPublic));
    }

    static async remove(produtoId: string, userId: string) {
        await ResourceAuthService.assertCanManage(userId, 'produto_artesanal', produtoId);
        await prisma.produtoArtesanal.update({
            where: { id: produtoId },
            data: { deleted_at: new Date(), deleted_by: userId },
        });
    }

    static async restore(produtoId: string, userId: string) {
        await ResourceAuthService.assertCanManage(userId, 'produto_artesanal', produtoId);
        await prisma.produtoArtesanal.update({
            where: { id: produtoId },
            data: { deleted_at: null, deleted_by: null },
        });
    }

    static async listDeleted(usuarioId: string) {
        const produtos = await prisma.produtoArtesanal.findMany({
            where: { created_by: usuarioId, deleted_at: { not: null } },
            orderBy: { deleted_at: 'desc' },
            select: this.summarySelect,
        });
        return produtos.map((p) => this.toSummary(p, false));
    }

    // ── shared select shape for list views ─────────────────────────────────────
    private static summarySelect = {
        id: true,
        visibility: true,
        created_by: true,
        created_at: true,
        deleted_at: true,
        creator: { select: userProfileSelect },
        produto_nomes: {
            orderBy: { created_at: 'desc' as const },
            take: 1,
            select: { nome: true, creator: { select: userProfileSelect } },
        },
        public_changes: {
            orderBy: { public_at: 'desc' as const },
            take: 1,
            select: { public_changer: { select: userProfileSelect } },
        },
        produto_descricoes: { orderBy: { created_at: 'desc' as const }, take: 1, select: { descricao: true } },
        produto_imagens: {
            where: { deleted: false },
            orderBy: [{ principal: 'desc' as const }, { created_at: 'desc' as const }],
            take: 10,
            select: {
                id: true,
                principal: true,
                imagem: { select: { imagem_url: true } },
                creator: { select: userProfileSelect },
            },
        },
    };

    private static toSummary = (p: any, canShare: boolean = true) => ({
        id: p.id,
        visibility: p.visibility,
        public: p.visibility === 'public',
        denounced: false,
        created_by: p.created_by,
        created_at: p.created_at,
        deleted_at: p.deleted_at ?? null,
        creator: toUserProfile(p.creator),
        can_share: canShare,
        nome: p.produto_nomes[0]?.nome ?? null,
        nome_creator: toUserProfile(p.produto_nomes[0]?.creator),
        visibility_creator: toUserProfile(p.public_changes[0]?.public_changer ?? null),
        descricao: p.produto_descricoes[0]?.descricao ?? null,
        imagem_url: p.produto_imagens[0]?.imagem?.imagem_url ?? null,
        imagem_urls: p.produto_imagens.map((pi: any) => pi.imagem?.imagem_url).filter(Boolean),
        imagens: p.produto_imagens.map((pi: any) => ({
            id:        pi.id,
            url:       pi.imagem?.imagem_url ?? null,
            principal: pi.principal,
            creator:   toUserProfile(pi.creator),
        })).filter((i: any) => i.url),
    });
}
