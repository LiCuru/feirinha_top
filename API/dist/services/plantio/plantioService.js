"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.PlantioService = void 0;
const prismaClient_1 = require("../../prismaClient");
const errorHandler_1 = require("../../middleware/errorHandler");
const resourceAuthService_1 = require("../auth/resourceAuthService");
const socialGraphService_1 = require("../social/socialGraphService");
const userProfileSelect_1 = require("../user/userProfileSelect");
const denunciaService_1 = require("../social/denunciaService");
const zarcService_1 = require("../geo/zarcService");
/**
 * Plantio CRUD. Privacy-first per LGPD: created with public=false; owner
 * explicitly opts in via setPublic, which records the change in plantio_public.
 */
class PlantioService {
    /**
     * Resolves the espécie for the new plantio. Three paths:
     *   1. planta_ou_semente_id → inherit espécie from the planta (validates
     *      ownership of the planta along the way)
     *   2. especie_id → use it (validate exists)
     *   3. especie_nome_cientifico → search-or-create (case-insensitive)
     *   4. nothing → anonymous espécie
     */
    static async resolveEspecieId(creatorId, input) {
        if (input.planta_ou_semente_id) {
            // The plant must exist, and the creator must be allowed to manage it
            // (so they can attach plantings — managing the plant gates the side
            // effect of attaching events to it).
            await resourceAuthService_1.ResourceAuthService.assertCanManage(creatorId, 'planta', input.planta_ou_semente_id);
            const planta = await prismaClient_1.prisma.plantaOuSemente.findUnique({
                where: { id: input.planta_ou_semente_id },
                select: { especie_id: true },
            });
            if (!planta)
                throw new errorHandler_1.NotFoundError('Planta');
            return planta.especie_id;
        }
        if (input.especie_id) {
            const found = await prismaClient_1.prisma.especie.findUnique({ where: { id: input.especie_id }, select: { id: true } });
            if (!found)
                throw new errorHandler_1.NotFoundError('Espécie');
            return found.id;
        }
        const nome = (input.especie_nome_cientifico ?? '').trim();
        if (!nome) {
            const anon = await prismaClient_1.prisma.especie.create({ data: {}, select: { id: true } });
            return anon.id;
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
        if (trimmed.length > 5000) {
            throw new errorHandler_1.ValidationError('Descrição muito longa (máximo 5000 caracteres)');
        }
        return trimmed;
    }
    static parseDate(d) {
        if (!d)
            return null;
        const trimmed = d.trim();
        if (!trimmed)
            return null;
        const parsed = new Date(trimmed);
        if (Number.isNaN(parsed.getTime())) {
            throw new errorHandler_1.ValidationError('data_plantio inválida');
        }
        return parsed;
    }
    static async create(creatorId, input) {
        // Normalize photo input — imagem_ids takes precedence over single imagem_id.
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
        const especieId = await this.resolveEspecieId(creatorId, input);
        const dataPlantio = this.parseDate(input.data_plantio);
        const descricao = this.normalizeDescricao(input.descricao);
        // Validate the optional location BEFORE the transaction — a bad id here
        // should be a clean 404, not a foreign-key error mid-transaction.
        const localizacaoId = input.localizacao_id ?? null;
        if (localizacaoId) {
            const loc = await prismaClient_1.prisma.observacaoLocalizacao.findUnique({
                where: { id: localizacaoId },
                select: { id: true },
            });
            if (!loc)
                throw new errorHandler_1.NotFoundError('Localização');
        }
        const plantioId = await prismaClient_1.prisma.$transaction(async (tx) => {
            const created = await tx.plantio.create({
                data: {
                    especie_id: especieId,
                    grupo_id: input.grupo_id ?? null,
                    planta_ou_semente_id: input.planta_ou_semente_id ?? null,
                    localizacao_id: localizacaoId,
                    data_plantio: dataPlantio,
                    descricao,
                    visibility: 'private',
                    created_by: creatorId,
                },
                select: { id: true },
            });
            for (let i = 0; i < imagemIds.length; i++) {
                await tx.plantioImagem.create({
                    data: {
                        plantio_id: created.id,
                        imagem_id: imagemIds[i],
                        principal: i === 0,
                        created_by: creatorId,
                    },
                });
            }
            return created.id;
        });
        return this.getById(plantioId, creatorId);
    }
    /** Active plantios pela LENTE. Pessoal: só os do usuário FORA de grupo —
     *  produção de grupo vive na lente do grupo (partição das finanças).
     *  Grupo: os do grupo (de qualquer membro) + os PESSOAIS do usuário — a
     *  ponte da vinculação de produção (o membro contribui a própria produção
     *  a um anúncio do grupo). */
    static async listMine(usuarioId, grupoId = null) {
        const plantios = await prismaClient_1.prisma.plantio.findMany({
            where: grupoId
                ? { deleted: false, OR: [{ grupo_id: grupoId }, { created_by: usuarioId, grupo_id: null }] }
                : { created_by: usuarioId, grupo_id: null, deleted: false },
            orderBy: { created_at: 'desc' },
            select: this.summarySelect,
        });
        return plantios.map(this.toSummary);
    }
    /** Active plantios linked to a specific planta_ou_semente. */
    static async listByPlanta(viewerId, plantaId) {
        await resourceAuthService_1.ResourceAuthService.assertCanView(viewerId, 'planta', plantaId);
        const plantios = await prismaClient_1.prisma.plantio.findMany({
            where: {
                planta_ou_semente_id: plantaId,
                deleted: false,
                // For non-owners we still respect each plantio's own privacy.
                OR: [
                    { created_by: viewerId },
                    { visibility: 'super_public', denuncias: { none: denunciaService_1.DENUNCIA_ATIVA } },
                ],
            },
            orderBy: { created_at: 'desc' },
            select: this.summarySelect,
        });
        return plantios.map(this.toSummary);
    }
    /** Soft-deleted plantios linked to a planta. Owner-only — the recovery view
     *  is private regardless of public flags. */
    static async listDeletedByPlanta(viewerId, plantaId) {
        await resourceAuthService_1.ResourceAuthService.assertCanManage(viewerId, 'planta', plantaId);
        const plantios = await prismaClient_1.prisma.plantio.findMany({
            where: {
                planta_ou_semente_id: plantaId,
                deleted: true,
                created_by: viewerId,
            },
            orderBy: { deleted_at: 'desc' },
            select: this.summarySelect,
        });
        return plantios.map(this.toSummary);
    }
    /** Public feed — only super_public; excludes own, denounced, and deleted. */
    static async listPublic(viewerId, limit = 50) {
        const plantios = await prismaClient_1.prisma.plantio.findMany({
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
        return plantios.map(this.toSummary);
    }
    static async getById(plantioId, viewerId) {
        await resourceAuthService_1.ResourceAuthService.assertCanView(viewerId, 'plantio', plantioId);
        const plantio = await prismaClient_1.prisma.plantio.findUnique({
            where: { id: plantioId },
            select: {
                id: true,
                especie_id: true,
                grupo_id: true,
                planta_ou_semente_id: true,
                localizacao_id: true,
                data_plantio: true,
                descricao: true,
                visibility: true,
                denuncias: { where: denunciaService_1.DENUNCIA_ATIVA, select: { id: true }, take: 1 },
                created_by: true,
                created_at: true,
                especie: { select: { id: true, nome_cientifico: true, genero: true, familia: true } },
                planta_ou_semente: {
                    select: {
                        id: true,
                        planta_nomes: { orderBy: { created_at: 'desc' }, take: 1, select: { nome: true } },
                    },
                },
                creator: { select: userProfileSelect_1.userProfileSelect },
                public_changes: {
                    orderBy: { public_at: 'desc' },
                    take: 1,
                    select: { public_changer: { select: userProfileSelect_1.userProfileSelect } },
                },
                plantio_imagens: {
                    where: { deleted: false },
                    orderBy: [{ principal: 'desc' }, { created_at: 'desc' }],
                    take: 1,
                    select: { imagem: { select: { imagem_url: true } } },
                },
            },
        });
        if (!plantio)
            throw new errorHandler_1.NotFoundError('Plantio');
        // ZARC planting-risk assessment — advisory context for the detail view.
        // A ZARC failure must never block a plantio read, so it degrades to null.
        const zarc = await zarcService_1.ZarcService.assessPlantio(plantioId).catch((err) => {
            console.error('PlantioService.getById: ZARC assessment failed', err);
            return null;
        });
        const isOwner = plantio.created_by === viewerId;
        const { plantio_imagens, planta_ou_semente, public_changes, denuncias, ...rest } = plantio;
        return {
            ...rest,
            zarc,
            denounced: (denuncias?.length ?? 0) > 0,
            creator: (0, userProfileSelect_1.toUserProfile)(rest.creator),
            visibility_creator: (0, userProfileSelect_1.toUserProfile)(public_changes[0]?.public_changer ?? null),
            // Back-compat: also expose `public` boolean for existing frontends.
            public: rest.visibility === 'super_public',
            planta: planta_ou_semente ? {
                id: planta_ou_semente.id,
                nome: planta_ou_semente.planta_nomes[0]?.nome ?? null,
            } : null,
            imagem_url: plantio_imagens[0]?.imagem?.imagem_url ?? null,
            is_owner: isOwner,
        };
    }
    /** Set visibility level. Records the change in plantio_public. */
    static async setVisibility(plantioId, userId, visibility) {
        if (!(0, socialGraphService_1.isValidVisibility)(visibility)) {
            throw new errorHandler_1.ValidationError('Visibilidade inválida (private | public | super_public)');
        }
        await resourceAuthService_1.ResourceAuthService.assertCanManage(userId, 'plantio', plantioId);
        const current = await prismaClient_1.prisma.plantio.findUnique({
            where: { id: plantioId },
            select: { visibility: true },
        });
        if (!current)
            throw new errorHandler_1.NotFoundError('Plantio');
        if (current.visibility === visibility) {
            return { visibility, public: visibility === 'super_public' };
        }
        await prismaClient_1.prisma.$transaction([
            prismaClient_1.prisma.plantio.update({ where: { id: plantioId }, data: { visibility } }),
            prismaClient_1.prisma.plantioPublic.create({
                data: { plantio_id: plantioId, visibility, public_by: userId },
            }),
        ]);
        return { visibility, public: visibility === 'super_public' };
    }
    /** Legacy boolean toggle (translates to private/super_public). */
    static async setPublic(plantioId, userId, isPublic) {
        return this.setVisibility(plantioId, userId, (0, socialGraphService_1.visibilityFromBoolean)(isPublic));
    }
    /** Soft-delete: marks the plantio as deleted but keeps the row so the
     *  user can recover it via restore(). */
    static async remove(plantioId, userId) {
        await resourceAuthService_1.ResourceAuthService.assertCanManage(userId, 'plantio', plantioId);
        const result = await prismaClient_1.prisma.plantio.updateMany({
            where: { id: plantioId, deleted: false },
            data: { deleted: true, deleted_by: userId, deleted_at: new Date() },
        });
        if (result.count === 0)
            throw new errorHandler_1.NotFoundError('Plantio');
    }
    /** Restore a previously soft-deleted plantio. */
    static async restore(plantioId, userId) {
        // We can't use canManage here because canView/canManage filter on
        // record existence — and the deleted plantio still exists. Look it
        // up directly and check ownership manually.
        const plantio = await prismaClient_1.prisma.plantio.findUnique({
            where: { id: plantioId },
            select: { created_by: true, deleted: true },
        });
        if (!plantio || !plantio.deleted)
            throw new errorHandler_1.NotFoundError('Plantio');
        if (plantio.created_by !== userId) {
            throw new errorHandler_1.ForbiddenError('Você não tem permissão para restaurar este plantio');
        }
        await prismaClient_1.prisma.plantio.update({
            where: { id: plantioId },
            data: { deleted: false, deleted_by: null, deleted_at: null },
        });
    }
}
exports.PlantioService = PlantioService;
// ── shared select shape for list views ─────────────────────────────────────
PlantioService.summarySelect = {
    id: true,
    especie_id: true,
    grupo_id: true,
    planta_ou_semente_id: true,
    data_plantio: true,
    descricao: true,
    visibility: true,
    denuncias: { where: denunciaService_1.DENUNCIA_ATIVA, select: { id: true }, take: 1 },
    created_by: true,
    created_at: true,
    especie: { select: { id: true, nome_cientifico: true, nomes_populares: { orderBy: { created_at: 'asc' }, take: 1, select: { nome_popular: true } } } },
    creator: { select: userProfileSelect_1.userProfileSelect },
    plantio_imagens: {
        where: { deleted: false },
        orderBy: [{ principal: 'desc' }, { created_at: 'desc' }],
        take: 1,
        select: { imagem: { select: { imagem_url: true } } },
    },
};
PlantioService.toSummary = (p) => ({
    id: p.id,
    especie_id: p.especie_id,
    grupo_id: p.grupo_id,
    planta_ou_semente_id: p.planta_ou_semente_id,
    data_plantio: p.data_plantio,
    descricao: p.descricao,
    visibility: p.visibility,
    public: p.visibility === 'super_public', // back-compat
    denounced: (p.denuncias?.length ?? 0) > 0,
    created_by: p.created_by,
    created_at: p.created_at,
    especie: p.especie,
    creator: (0, userProfileSelect_1.toUserProfile)(p.creator),
    imagem_url: p.plantio_imagens[0]?.imagem?.imagem_url ?? null,
});
//# sourceMappingURL=plantioService.js.map