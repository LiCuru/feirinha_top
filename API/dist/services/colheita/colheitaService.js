"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.ColheitaService = void 0;
const prismaClient_1 = require("../../prismaClient");
const errorHandler_1 = require("../../middleware/errorHandler");
const resourceAuthService_1 = require("../auth/resourceAuthService");
const socialGraphService_1 = require("../social/socialGraphService");
const userProfileSelect_1 = require("../user/userProfileSelect");
const denunciaService_1 = require("../social/denunciaService");
/**
 * Colheita CRUD. Mirrors PlantioService — privacy-first per LGPD, soft-delete,
 * 3-tier visibility (private | public | super_public).
 */
class ColheitaService {
    static async resolveEspecieId(creatorId, input) {
        // Inherit from a linked plantio when present.
        if (input.plantio_id) {
            await resourceAuthService_1.ResourceAuthService.assertCanManage(creatorId, 'plantio', input.plantio_id);
            const plantio = await prismaClient_1.prisma.plantio.findUnique({
                where: { id: input.plantio_id },
                select: { especie_id: true },
            });
            if (!plantio)
                throw new errorHandler_1.NotFoundError('Plantio');
            return plantio.especie_id;
        }
        if (input.especie_id) {
            const found = await prismaClient_1.prisma.especie.findUnique({ where: { id: input.especie_id }, select: { id: true } });
            if (!found)
                throw new errorHandler_1.NotFoundError('Espécie');
            return found.id;
        }
        const nome = (input.especie_nome_cientifico ?? '').trim();
        if (!nome) {
            // Unlike plantio.especie_id (NOT NULL), colheita.especie_id is nullable —
            // we can leave it unset for foraging-style harvests.
            return null;
        }
        if (nome.length > 255)
            throw new errorHandler_1.ValidationError('Nome científico muito longo (máximo 255 caracteres)');
        const existing = await prismaClient_1.prisma.especie.findFirst({
            where: { nome_cientifico: { equals: nome, mode: 'insensitive' } },
            select: { id: true },
        });
        if (existing)
            return existing.id;
        const created = await prismaClient_1.prisma.especie.create({
            data: { nome_cientifico: nome },
            select: { id: true },
        });
        return created.id;
    }
    static normalizeDescricao(d) {
        if (d == null)
            return null;
        const trimmed = d.trim();
        if (!trimmed)
            return null;
        if (trimmed.length > 5000)
            throw new errorHandler_1.ValidationError('Descrição muito longa (máximo 5000 caracteres)');
        return trimmed;
    }
    static parseDate(d) {
        if (!d)
            return null;
        const trimmed = d.trim();
        if (!trimmed)
            return null;
        const parsed = new Date(trimmed);
        if (Number.isNaN(parsed.getTime()))
            throw new errorHandler_1.ValidationError('data_colheita inválida');
        return parsed;
    }
    static async resolveUnidadeId(unidadeId) {
        if (unidadeId == null)
            return null;
        const trimmed = String(unidadeId).trim();
        if (!trimmed)
            return null;
        const found = await prismaClient_1.prisma.postUnidade.findUnique({
            where: { id: trimmed },
            select: { id: true },
        });
        if (!found)
            throw new errorHandler_1.NotFoundError('Unidade');
        return found.id;
    }
    static parseQuantity(q) {
        if (q == null || q === '')
            return null;
        const n = typeof q === 'string' ? Number(q) : q;
        if (!Number.isFinite(n))
            throw new errorHandler_1.ValidationError('quantidade_colhida inválida');
        if (n < 0)
            throw new errorHandler_1.ValidationError('quantidade_colhida não pode ser negativa');
        return n;
    }
    static async create(creatorId, input) {
        const imagemIds = (input.imagem_ids?.length
            ? input.imagem_ids
            : input.imagem_id
                ? [input.imagem_id]
                : []).filter((id) => typeof id === 'string' && id.length > 0);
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
        const especieId = await this.resolveEspecieId(creatorId, input);
        const dataColheita = this.parseDate(input.data_colheita);
        const descricao = this.normalizeDescricao(input.descricao);
        const quantidade = this.parseQuantity(input.quantidade_colhida);
        const unidadeId = await this.resolveUnidadeId(input.unidade_id);
        const colheitaId = await prismaClient_1.prisma.$transaction(async (tx) => {
            const created = await tx.colheita.create({
                data: {
                    especie_id: especieId,
                    plantio_id: input.plantio_id ?? null,
                    grupo_id: input.grupo_id ?? null,
                    data_colheita: dataColheita,
                    quantidade_colhida: quantidade,
                    unidade_id: unidadeId,
                    descricao,
                    visibility: 'private',
                    created_by: creatorId,
                    colhido_por: creatorId, // default; can be changed later
                },
                select: { id: true },
            });
            for (let i = 0; i < imagemIds.length; i++) {
                await tx.colheitaImagem.create({
                    data: {
                        colheita_id: created.id,
                        imagem_id: imagemIds[i],
                        principal: i === 0,
                        created_by: creatorId,
                    },
                });
            }
            return created.id;
        });
        return this.getById(colheitaId, creatorId);
    }
    /** Lente: pessoal = só as do usuário fora de grupo; grupo = as do grupo
     *  (qualquer membro) + as pessoais do usuário (ponte da vinculação). */
    static async listMine(usuarioId, grupoId = null) {
        const colheitas = await prismaClient_1.prisma.colheita.findMany({
            where: grupoId
                ? { deleted: false, OR: [{ grupo_id: grupoId }, { created_by: usuarioId, grupo_id: null }] }
                : { created_by: usuarioId, grupo_id: null, deleted: false },
            orderBy: { created_at: 'desc' },
            select: this.summarySelect,
        });
        return colheitas.map(this.toSummary);
    }
    /**
     * Active colheitas tied to a specific planta_ou_semente. Two sources:
     *   - colheitas whose plantio belongs to this plant
     *   - standalone colheitas (no plantio) of the same espécie, owned by the
     *     viewer. These represent foraging-style harvests the user manually
     *     associates with the plant via espécie.
     * Non-owners only see plantio-linked colheitas with super_public visibility.
     */
    static async listByPlanta(viewerId, plantaId) {
        await resourceAuthService_1.ResourceAuthService.assertCanView(viewerId, 'planta', plantaId);
        const planta = await prismaClient_1.prisma.plantaOuSemente.findUnique({
            where: { id: plantaId },
            select: { especie_id: true, created_by: true },
        });
        if (!planta)
            throw new errorHandler_1.NotFoundError('Planta');
        const isOwner = planta.created_by === viewerId;
        const orClauses = [
            // Linked via a plantio of this plant.
            {
                plantio: { planta_ou_semente_id: plantaId },
                ...(isOwner ? {} : { visibility: 'super_public', denuncias: { none: denunciaService_1.DENUNCIA_ATIVA } }),
            },
        ];
        // Standalone matching espécie — only visible to the owner.
        if (isOwner) {
            orClauses.push({
                plantio_id: null,
                especie_id: planta.especie_id,
                created_by: viewerId,
            });
        }
        const colheitas = await prismaClient_1.prisma.colheita.findMany({
            where: { deleted: false, OR: orClauses },
            orderBy: [{ data_colheita: 'desc' }, { created_at: 'desc' }],
            select: this.summarySelect,
        });
        return colheitas.map(this.toSummary);
    }
    /** Active colheitas linked to a specific plantio. */
    static async listByPlantio(viewerId, plantioId) {
        await resourceAuthService_1.ResourceAuthService.assertCanView(viewerId, 'plantio', plantioId);
        const colheitas = await prismaClient_1.prisma.colheita.findMany({
            where: {
                plantio_id: plantioId,
                deleted: false,
                // Visitante deslogado (viewerId null) só vê o degrau super_public.
                OR: [
                    ...(viewerId ? [{ created_by: viewerId }] : []),
                    { visibility: 'super_public', denuncias: { none: denunciaService_1.DENUNCIA_ATIVA } },
                ],
            },
            orderBy: { created_at: 'desc' },
            select: this.summarySelect,
        });
        return colheitas.map(this.toSummary);
    }
    /**
     * Soft-deleted colheitas of a specific plant — owner-only recovery view.
     * Combines plantio-linked and standalone colheitas the same way listByPlanta does.
     */
    static async listDeletedByPlanta(viewerId, plantaId) {
        await resourceAuthService_1.ResourceAuthService.assertCanManage(viewerId, 'planta', plantaId);
        const planta = await prismaClient_1.prisma.plantaOuSemente.findUnique({
            where: { id: plantaId },
            select: { especie_id: true, created_by: true },
        });
        if (!planta)
            throw new errorHandler_1.NotFoundError('Planta');
        const colheitas = await prismaClient_1.prisma.colheita.findMany({
            where: {
                deleted: true,
                created_by: viewerId,
                OR: [
                    { plantio: { planta_ou_semente_id: plantaId } },
                    { plantio_id: null, especie_id: planta.especie_id },
                ],
            },
            orderBy: [{ deleted_at: 'desc' }, { created_at: 'desc' }],
            select: this.summarySelect,
        });
        return colheitas.map(this.toSummary);
    }
    /** Soft-deleted colheitas linked to a plantio. Owner-only recovery view. */
    static async listDeletedByPlantio(viewerId, plantioId) {
        await resourceAuthService_1.ResourceAuthService.assertCanManage(viewerId, 'plantio', plantioId);
        const colheitas = await prismaClient_1.prisma.colheita.findMany({
            where: { plantio_id: plantioId, deleted: true, created_by: viewerId },
            orderBy: { deleted_at: 'desc' },
            select: this.summarySelect,
        });
        return colheitas.map(this.toSummary);
    }
    static async listPublic(viewerId, limit = 50) {
        const colheitas = await prismaClient_1.prisma.colheita.findMany({
            where: {
                visibility: 'super_public',
                denuncias: { none: denunciaService_1.DENUNCIA_ATIVA },
                deleted: false,
                created_by: { not: viewerId },
            },
            orderBy: { created_at: 'desc' },
            take: Math.min(Math.max(limit, 1), 100),
            select: this.summarySelect,
        });
        return colheitas.map(this.toSummary);
    }
    static async getById(colheitaId, viewerId) {
        await resourceAuthService_1.ResourceAuthService.assertCanView(viewerId, 'colheita', colheitaId);
        const colheita = await prismaClient_1.prisma.colheita.findUnique({
            where: { id: colheitaId },
            select: {
                id: true,
                especie_id: true,
                plantio_id: true,
                grupo_id: true,
                data_colheita: true,
                quantidade_colhida: true,
                unidade_id: true,
                descricao: true,
                visibility: true,
                denuncias: { where: denunciaService_1.DENUNCIA_ATIVA, select: { id: true }, take: 1 },
                created_by: true,
                created_at: true,
                colhido_por: true,
                especie: { select: { id: true, nome_cientifico: true, genero: true, familia: true } },
                plantio: {
                    select: {
                        id: true, data_plantio: true, descricao: true,
                        visibility: true,
                        creator: { select: userProfileSelect_1.userProfileSelect },
                        plantio_imagens: {
                            where: { deleted: false },
                            orderBy: [{ principal: 'desc' }, { created_at: 'desc' }],
                            take: 1,
                            select: { imagem: { select: { imagem_url: true } } },
                        },
                    },
                },
                unidade: { select: { id: true, unidade: true } },
                creator: { select: userProfileSelect_1.userProfileSelect },
                public_changes: {
                    orderBy: { public_at: 'desc' },
                    take: 1,
                    select: { public_changer: { select: userProfileSelect_1.userProfileSelect } },
                },
                colheita_imagens: {
                    where: { deleted: false },
                    orderBy: [{ principal: 'desc' }, { data_da_imagem: { sort: 'desc', nulls: 'last' } }, { created_at: 'desc' }],
                    take: 1,
                    select: { imagem: { select: { imagem_url: true } } },
                },
            },
        });
        if (!colheita)
            throw new errorHandler_1.NotFoundError('Colheita');
        const isOwner = colheita.created_by === viewerId;
        const { colheita_imagens, public_changes, denuncias, ...rest } = colheita;
        return {
            ...rest,
            denounced: (denuncias?.length ?? 0) > 0,
            creator: (0, userProfileSelect_1.toUserProfile)(rest.creator),
            visibility_creator: (0, userProfileSelect_1.toUserProfile)(public_changes[0]?.public_changer ?? null),
            plantio: rest.plantio
                ? {
                    id: rest.plantio.id,
                    data_plantio: rest.plantio.data_plantio,
                    descricao: rest.plantio.descricao,
                    visibility: rest.plantio.visibility,
                    imagem_url: rest.plantio.plantio_imagens?.[0]?.imagem?.imagem_url ?? null,
                    creator: (0, userProfileSelect_1.toUserProfile)(rest.plantio.creator),
                }
                : null,
            public: rest.visibility === 'super_public',
            imagem_url: colheita_imagens[0]?.imagem?.imagem_url ?? null,
            is_owner: isOwner,
        };
    }
    /** Link this colheita to a plantio (sets plantio_id and inherits especie). */
    static async linkPlantio(colheitaId, userId, plantioId) {
        await resourceAuthService_1.ResourceAuthService.assertCanManage(userId, 'colheita', colheitaId);
        await resourceAuthService_1.ResourceAuthService.assertCanManage(userId, 'plantio', plantioId);
        const plantio = await prismaClient_1.prisma.plantio.findUnique({
            where: { id: plantioId },
            select: { especie_id: true },
        });
        if (!plantio)
            throw new errorHandler_1.NotFoundError('Plantio');
        await prismaClient_1.prisma.colheita.update({
            where: { id: colheitaId },
            data: { plantio_id: plantioId, especie_id: plantio.especie_id },
        });
    }
    /** Remove the link between this colheita and its plantio (sets plantio_id = null). */
    static async unlinkPlantio(colheitaId, userId) {
        await resourceAuthService_1.ResourceAuthService.assertCanManage(userId, 'colheita', colheitaId);
        await prismaClient_1.prisma.colheita.update({
            where: { id: colheitaId },
            data: { plantio_id: null },
        });
    }
    /** Update just the harvested quantity. Pass null/empty string to clear. */
    static async setQuantidade(colheitaId, userId, quantidade) {
        await resourceAuthService_1.ResourceAuthService.assertCanManage(userId, 'colheita', colheitaId);
        const value = this.parseQuantity(quantidade);
        await prismaClient_1.prisma.colheita.update({
            where: { id: colheitaId },
            data: { quantidade_colhida: value },
        });
        return { quantidade_colhida: value };
    }
    /** Update just the unit of measurement. Pass null/'' to clear. */
    static async setUnidade(colheitaId, userId, unidadeId) {
        await resourceAuthService_1.ResourceAuthService.assertCanManage(userId, 'colheita', colheitaId);
        const value = await this.resolveUnidadeId(unidadeId);
        await prismaClient_1.prisma.colheita.update({
            where: { id: colheitaId },
            data: { unidade_id: value },
        });
        return { unidade_id: value };
    }
    static async setVisibility(colheitaId, userId, visibility) {
        if (!(0, socialGraphService_1.isValidVisibility)(visibility)) {
            throw new errorHandler_1.ValidationError('Visibilidade inválida (private | public | super_public)');
        }
        await resourceAuthService_1.ResourceAuthService.assertCanManage(userId, 'colheita', colheitaId);
        const current = await prismaClient_1.prisma.colheita.findUnique({
            where: { id: colheitaId },
            select: { visibility: true },
        });
        if (!current)
            throw new errorHandler_1.NotFoundError('Colheita');
        if (current.visibility === visibility) {
            return { visibility, public: visibility === 'super_public' };
        }
        await prismaClient_1.prisma.$transaction([
            prismaClient_1.prisma.colheita.update({ where: { id: colheitaId }, data: { visibility } }),
            prismaClient_1.prisma.colheitaPublic.create({
                data: { colheita_id: colheitaId, visibility, public_by: userId },
            }),
        ]);
        return { visibility, public: visibility === 'super_public' };
    }
    static async setPublic(colheitaId, userId, isPublic) {
        return this.setVisibility(colheitaId, userId, (0, socialGraphService_1.visibilityFromBoolean)(isPublic));
    }
    static async remove(colheitaId, userId) {
        await resourceAuthService_1.ResourceAuthService.assertCanManage(userId, 'colheita', colheitaId);
        const result = await prismaClient_1.prisma.colheita.updateMany({
            where: { id: colheitaId, deleted: false },
            data: { deleted: true, deleted_by: userId, deleted_at: new Date() },
        });
        if (result.count === 0)
            throw new errorHandler_1.NotFoundError('Colheita');
    }
    static async restore(colheitaId, userId) {
        const colheita = await prismaClient_1.prisma.colheita.findUnique({
            where: { id: colheitaId },
            select: { created_by: true, deleted: true },
        });
        if (!colheita || !colheita.deleted)
            throw new errorHandler_1.NotFoundError('Colheita');
        if (colheita.created_by !== userId) {
            throw new errorHandler_1.ForbiddenError('Você não tem permissão para restaurar esta colheita');
        }
        await prismaClient_1.prisma.colheita.update({
            where: { id: colheitaId },
            data: { deleted: false, deleted_by: null, deleted_at: null },
        });
    }
}
exports.ColheitaService = ColheitaService;
ColheitaService.summarySelect = {
    id: true,
    especie_id: true,
    plantio_id: true,
    grupo_id: true,
    data_colheita: true,
    quantidade_colhida: true,
    unidade_id: true,
    descricao: true,
    visibility: true,
    denuncias: { where: denunciaService_1.DENUNCIA_ATIVA, select: { id: true }, take: 1 },
    created_by: true,
    created_at: true,
    especie: { select: { id: true, nome_cientifico: true, nomes_populares: { orderBy: { created_at: 'asc' }, take: 1, select: { nome_popular: true } } } },
    plantio: { select: { id: true, data_plantio: true, descricao: true } },
    unidade: { select: { id: true, unidade: true } },
    creator: { select: userProfileSelect_1.userProfileSelect },
    colheita_imagens: {
        where: { deleted: false },
        orderBy: [{ principal: 'desc' }, { created_at: 'desc' }],
        take: 1,
        select: { imagem: { select: { imagem_url: true } } },
    },
};
ColheitaService.toSummary = (c) => ({
    id: c.id,
    especie_id: c.especie_id,
    plantio_id: c.plantio_id,
    grupo_id: c.grupo_id,
    data_colheita: c.data_colheita,
    quantidade_colhida: c.quantidade_colhida,
    unidade_id: c.unidade_id ?? null,
    descricao: c.descricao,
    visibility: c.visibility,
    public: c.visibility === 'super_public',
    denounced: (c.denuncias?.length ?? 0) > 0,
    created_by: c.created_by,
    created_at: c.created_at,
    especie: c.especie,
    plantio: c.plantio ? {
        id: c.plantio.id,
        data_plantio: c.plantio.data_plantio,
        descricao: c.plantio.descricao,
    } : null,
    unidade: c.unidade ? { id: c.unidade.id, unidade: c.unidade.unidade } : null,
    creator: (0, userProfileSelect_1.toUserProfile)(c.creator),
    imagem_url: c.colheita_imagens[0]?.imagem?.imagem_url ?? null,
});
//# sourceMappingURL=colheitaService.js.map