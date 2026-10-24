"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.ProdutoArtesanalService = void 0;
const prismaClient_1 = require("../../prismaClient");
const errorHandler_1 = require("../../middleware/errorHandler");
const resourceAuthService_1 = require("../auth/resourceAuthService");
const socialGraphService_1 = require("../social/socialGraphService");
const userProfileSelect_1 = require("../user/userProfileSelect");
const responsavelEmbed_1 = require("../grupo/responsavelEmbed");
const grupoPessoaService_1 = require("../grupo/grupoPessoaService");
const cardHistoricoService_1 = require("../historico/cardHistoricoService");
/**
 * Produto artesanal (handmade/processed product) CRUD. Same core+history+image
 * pattern as {@link PlantaService}, but with no species/variedade and no
 * plantio/colheita stages — only processamentos hang off it. Privacy-first per
 * LGPD: created `private`; owner opts into `public` via setVisibility.
 *
 * Produtos are single-owner (no cross-user contribution flow), so there is no
 * "external contributions" visibility lock here — the owner can always share.
 *
 * Lente (2026-09-01): `grupo_id` particiona igual a planta_ou_semente —
 * pessoal (NULL) × do grupo. Um produto pessoal pode ser compartilhado com um
 * grupo depois (ProducaoGrupoService); sob a lente, qualquer membro com
 * producao/gerenciar edita e registra fabricação nele.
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
                data: { visibility: 'private', created_by: creatorId, grupo_id: input.grupo_id ?? null, responsavel_pessoa_id: input.responsavel_pessoa_id ?? null },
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
        await cardHistoricoService_1.CardHistoricoService.registrar(creatorId, [{ tipo: 'produto_artesanal', id: produtoId }], 'producao', 'card_criado', `Produto “${nome}” criado`);
        return this.getById(produtoId, creatorId);
    }
    /** Produtos the user owns — lente pessoal: só os fora de grupo (partição
     *  estrita, igual a PlantaService.listMine). Soft-deleted ones live in
     *  {@link listDeleted}. */
    static async listMine(usuarioId) {
        const produtos = await prismaClient_1.prisma.produtoArtesanal.findMany({
            where: { created_by: usuarioId, grupo_id: null, deleted_at: null },
            orderBy: { created_at: 'desc' },
            select: this.summarySelect,
        });
        return this.comFotosDosAnuncios(produtos);
    }
    /** Lente do grupo: todo produto do grupo, de qualquer membro (grant no controller). */
    static async listForGrupo(grupoId) {
        const produtos = await prismaClient_1.prisma.produtoArtesanal.findMany({
            where: { grupo_id: grupoId, deleted_at: null },
            orderBy: { created_at: 'desc' },
            select: this.summarySelect,
        });
        return this.comFotosDosAnuncios(produtos);
    }
    static async comFotosDosAnuncios(produtos) {
        const ids = produtos.map((p) => p.id);
        const [fotos, anuncios] = await Promise.all([this.anuncioImagensPorProduto(ids), this.anunciosPorProduto(ids)]);
        return produtos.map((p) => ({ ...this.toSummary(p, true), anuncio_imagens: fotos.get(p.id) ?? [], anuncio_ids: anuncios.get(p.id) ?? [] }));
    }
    /** D67: anúncios do Mercado ligados ao produto pela proveniência. Produto
     *  com anúncio vive dentro do card do anúncio nas telas de Produção e
     *  Finanças; o front esconde o card próprio dele. */
    static async anunciosPorProduto(produtoIds) {
        const out = new Map();
        if (!produtoIds.length)
            return out;
        const vinculos = await prismaClient_1.prisma.produtoVendaAtividade.findMany({
            where: { produto: { excluido_em: null }, atividade: { deleted: false, produto_artesanal_id: { in: produtoIds } } },
            select: { produto_id: true, atividade: { select: { produto_artesanal_id: true } } },
        });
        for (const v of vinculos) {
            const paId = v.atividade.produto_artesanal_id;
            const lista = out.get(paId) ?? [];
            if (!lista.includes(v.produto_id))
                lista.push(v.produto_id);
            out.set(paId, lista);
        }
        return out;
    }
    /**
     * Fotos dos anúncios do Mercado ligados ao produto pela proveniência
     * (produto_venda_atividade → atividade.produto_artesanal_id). O card de
     * produção mostra-as depois das fotos próprias (2026-10-16): o produto
     * criado pelo "+ produção" do anúncio (D65) nasce sem foto, mas o anúncio
     * tem. Anúncio excluído e produção excluída ficam de fora.
     */
    static async anuncioImagensPorProduto(produtoIds) {
        const out = new Map();
        if (!produtoIds.length)
            return out;
        const MAX = 8;
        const anuncios = await prismaClient_1.prisma.produtoVenda.findMany({
            where: {
                excluido_em: null,
                atividades: { some: { atividade: { deleted: false, produto_artesanal_id: { in: produtoIds } } } },
            },
            orderBy: { created_at: 'desc' },
            select: {
                imagens: {
                    where: { deleted: false },
                    orderBy: [{ principal: 'desc' }, { created_at: 'desc' }],
                    take: MAX,
                    select: { imagem: { select: { imagem_url: true } } },
                },
                atividades: { select: { atividade: { select: { produto_artesanal_id: true, deleted: true } } } },
            },
        });
        for (const an of anuncios) {
            const urls = an.imagens.map((i) => i.imagem?.imagem_url).filter((u) => !!u);
            if (!urls.length)
                continue;
            const pas = new Set(an.atividades
                .filter((x) => !x.atividade.deleted && x.atividade.produto_artesanal_id)
                .map((x) => x.atividade.produto_artesanal_id));
            for (const paId of pas) {
                const lista = out.get(paId) ?? [];
                for (const u of urls)
                    if (lista.length < MAX && !lista.includes(u))
                        lista.push(u);
                out.set(paId, lista);
            }
        }
        return out;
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
    /** D42: troca "de quem é" o produto — só produto do grupo, só pela lente do grupo dono. */
    static async setResponsavel(produtoId, userId, grupoLenteId, pessoaId) {
        await resourceAuthService_1.ResourceAuthService.assertCanManage(userId, 'produto_artesanal', produtoId);
        const pa = await prismaClient_1.prisma.produtoArtesanal.findUnique({ where: { id: produtoId }, select: { grupo_id: true, deleted_at: true } });
        if (!pa || pa.deleted_at)
            throw new errorHandler_1.NotFoundError('Produto artesanal');
        if (!pa.grupo_id)
            throw new errorHandler_1.ValidationError('Só produção do grupo tem responsável');
        if (grupoLenteId !== pa.grupo_id)
            throw new errorHandler_1.ForbiddenError('Troque o responsável pela lente do grupo dono do produto');
        const responsavel = await grupoPessoaService_1.GrupoPessoaService.resolverResponsavel(pa.grupo_id, pessoaId);
        await prismaClient_1.prisma.produtoArtesanal.update({ where: { id: produtoId }, data: { responsavel_pessoa_id: responsavel } });
        const pessoa = responsavel ? await prismaClient_1.prisma.grupoPessoa.findUnique({ where: { id: responsavel }, select: { nome: true } }).catch(() => null) : null;
        await cardHistoricoService_1.CardHistoricoService.registrar(userId, [{ tipo: 'produto_artesanal', id: produtoId }], 'producao', 'dono_trocado', pessoa?.nome ? `Dono trocado para ${pessoa.nome}` : 'Agora é do grupo (sem dono)');
        return this.getById(produtoId, userId);
    }
    static async getById(produtoId, viewerId) {
        await resourceAuthService_1.ResourceAuthService.assertCanView(viewerId, 'produto_artesanal', produtoId);
        const produto = await prismaClient_1.prisma.produtoArtesanal.findUnique({
            where: { id: produtoId },
            select: {
                id: true,
                grupo_id: true,
                visibility: true,
                created_by: true,
                created_at: true,
                responsavel_pessoa_id: true,
                responsavel: { select: responsavelEmbed_1.responsavelEmbedSelect },
                produto_nomes: { orderBy: { created_at: 'desc' }, take: 1, select: { nome: true } },
                produto_descricoes: { orderBy: { created_at: 'desc' }, take: 1, select: { descricao: true } },
            },
        });
        if (!produto)
            throw new errorHandler_1.NotFoundError('Produto artesanal');
        const isOwner = produto.created_by === viewerId;
        const { produto_nomes, produto_descricoes, responsavel, ...rest } = produto;
        return {
            ...rest,
            responsavel: (0, responsavelEmbed_1.toResponsavelEmbed)(responsavel),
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
        await cardHistoricoService_1.CardHistoricoService.registrar(userId, [{ tipo: 'produto_artesanal', id: produtoId }], 'producao', 'visibilidade', `Agora ${visibility === 'public' ? 'público' : 'privado'}`);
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
        await cardHistoricoService_1.CardHistoricoService.registrar(userId, [{ tipo: 'produto_artesanal', id: produtoId }], 'producao', 'card_excluido', 'Produto excluído');
    }
    static async restore(produtoId, userId) {
        await resourceAuthService_1.ResourceAuthService.assertCanManage(userId, 'produto_artesanal', produtoId);
        await prismaClient_1.prisma.produtoArtesanal.update({
            where: { id: produtoId },
            data: { deleted_at: null, deleted_by: null },
        });
        await cardHistoricoService_1.CardHistoricoService.registrar(userId, [{ tipo: 'produto_artesanal', id: produtoId }], 'producao', 'card_recuperado', 'Produto recuperado');
    }
    /** Excluídos, na mesma partição de listMine/listForGrupo. */
    static async listDeleted(usuarioId, grupoId = null) {
        const produtos = await prismaClient_1.prisma.produtoArtesanal.findMany({
            where: grupoId
                ? { grupo_id: grupoId, deleted_at: { not: null } }
                : { created_by: usuarioId, grupo_id: null, deleted_at: { not: null } },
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
    grupo_id: true,
    visibility: true,
    created_by: true,
    created_at: true,
    deleted_at: true,
    responsavel_pessoa_id: true,
    responsavel: { select: responsavelEmbed_1.responsavelEmbedSelect },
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
            // `imagem.id` (2026-10-22): o "anunciar" do card reaproveita as
            // fotos da produção no anúncio — o Mercado precisa do id da
            // imagem, não do vínculo produto↔imagem.
            imagem: { select: { id: true, imagem_url: true } },
            creator: { select: userProfileSelect_1.userProfileSelect },
        },
    },
};
ProdutoArtesanalService.toSummary = (p, canShare = true) => ({
    id: p.id,
    grupo_id: p.grupo_id ?? null,
    visibility: p.visibility,
    public: p.visibility === 'public',
    denounced: false,
    created_by: p.created_by,
    created_at: p.created_at,
    deleted_at: p.deleted_at ?? null,
    creator: (0, userProfileSelect_1.toUserProfile)(p.creator),
    responsavel_pessoa_id: p.responsavel_pessoa_id ?? null,
    responsavel: (0, responsavelEmbed_1.toResponsavelEmbed)(p.responsavel),
    can_share: canShare,
    nome: p.produto_nomes[0]?.nome ?? null,
    nome_creator: (0, userProfileSelect_1.toUserProfile)(p.produto_nomes[0]?.creator),
    visibility_creator: (0, userProfileSelect_1.toUserProfile)(p.public_changes[0]?.public_changer ?? null),
    descricao: p.produto_descricoes[0]?.descricao ?? null,
    imagem_url: p.produto_imagens[0]?.imagem?.imagem_url ?? null,
    imagem_urls: p.produto_imagens.map((pi) => pi.imagem?.imagem_url).filter(Boolean),
    imagens: p.produto_imagens.map((pi) => ({
        id: pi.id,
        imagem_id: pi.imagem?.id ?? null,
        url: pi.imagem?.imagem_url ?? null,
        principal: pi.principal,
        creator: (0, userProfileSelect_1.toUserProfile)(pi.creator),
    })).filter((i) => i.url),
});
//# sourceMappingURL=produtoArtesanalService.js.map