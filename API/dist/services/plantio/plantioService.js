"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.PlantioService = void 0;
const prismaClient_1 = require("../../prismaClient");
const errorHandler_1 = require("../../middleware/errorHandler");
const plantaAuthService_1 = require("../planta/plantaAuthService");
const plantioAuthService_1 = require("./plantioAuthService");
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
            await plantaAuthService_1.PlantaAuthService.assertCanManage(creatorId, input.planta_ou_semente_id);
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
        // Validate image ownership BEFORE the transaction.
        if (input.imagem_id) {
            const img = await prismaClient_1.prisma.imagem.findUnique({
                where: { id: input.imagem_id },
                select: { uploaded_by: true, deleted: true },
            });
            if (!img || img.deleted)
                throw new errorHandler_1.NotFoundError('Imagem');
            if (img.uploaded_by !== creatorId) {
                throw new errorHandler_1.ValidationError('Você só pode usar imagens que você mesmo enviou');
            }
        }
        const especieId = await this.resolveEspecieId(creatorId, input);
        const dataPlantio = this.parseDate(input.data_plantio);
        const plantioId = await prismaClient_1.prisma.$transaction(async (tx) => {
            const created = await tx.plantio.create({
                data: {
                    especie_id: especieId,
                    grupo_id: input.grupo_id ?? null,
                    planta_ou_semente_id: input.planta_ou_semente_id ?? null,
                    data_plantio: dataPlantio,
                    public: false,
                    created_by: creatorId,
                },
                select: { id: true },
            });
            if (input.imagem_id) {
                await tx.plantioImagem.create({
                    data: {
                        plantio_id: created.id,
                        imagem_id: input.imagem_id,
                        principal: true,
                        created_by: creatorId,
                    },
                });
            }
            return created.id;
        });
        return this.getById(plantioId, creatorId);
    }
    /** All plantios the user owns. */
    static async listMine(usuarioId) {
        const plantios = await prismaClient_1.prisma.plantio.findMany({
            where: { created_by: usuarioId },
            orderBy: { created_at: 'desc' },
            select: this.summarySelect,
        });
        return plantios.map(this.toSummary);
    }
    /** Plantios linked to a specific planta_ou_semente. The viewer must be
     *  able to view the planta (creator or planta is public). */
    static async listByPlanta(viewerId, plantaId) {
        await plantaAuthService_1.PlantaAuthService.assertCanView(viewerId, plantaId);
        const plantios = await prismaClient_1.prisma.plantio.findMany({
            where: {
                planta_ou_semente_id: plantaId,
                // For non-owners we still respect each plantio's own privacy.
                OR: [
                    { created_by: viewerId },
                    { public: true, denounced: false },
                ],
            },
            orderBy: { created_at: 'desc' },
            select: this.summarySelect,
        });
        return plantios.map(this.toSummary);
    }
    /** Public feed (excludes own + denounced). */
    static async listPublic(viewerId, limit = 50) {
        const plantios = await prismaClient_1.prisma.plantio.findMany({
            where: { public: true, denounced: false, created_by: { not: viewerId } },
            orderBy: { created_at: 'desc' },
            take: Math.min(Math.max(limit, 1), 100),
            select: this.summarySelect,
        });
        return plantios.map(this.toSummary);
    }
    static async getById(plantioId, viewerId) {
        await plantioAuthService_1.PlantioAuthService.assertCanView(viewerId, plantioId);
        const plantio = await prismaClient_1.prisma.plantio.findUnique({
            where: { id: plantioId },
            select: {
                id: true,
                especie_id: true,
                grupo_id: true,
                planta_ou_semente_id: true,
                data_plantio: true,
                public: true,
                denounced: true,
                allowed: true,
                created_by: true,
                created_at: true,
                especie: { select: { id: true, nome_cientifico: true, genero: true, familia: true } },
                planta_ou_semente: {
                    select: {
                        id: true,
                        planta_nomes: { orderBy: { created_at: 'desc' }, take: 1, select: { nome: true } },
                    },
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
        const isOwner = plantio.created_by === viewerId;
        const { plantio_imagens, planta_ou_semente, ...rest } = plantio;
        return {
            ...rest,
            planta: planta_ou_semente ? {
                id: planta_ou_semente.id,
                nome: planta_ou_semente.planta_nomes[0]?.nome ?? null,
            } : null,
            imagem_url: plantio_imagens[0]?.imagem?.imagem_url ?? null,
            is_owner: isOwner,
        };
    }
    /** Toggle visibility. Records change in plantio_public. */
    static async setPublic(plantioId, userId, isPublic) {
        await plantioAuthService_1.PlantioAuthService.assertCanManage(userId, plantioId);
        const current = await prismaClient_1.prisma.plantio.findUnique({
            where: { id: plantioId },
            select: { public: true },
        });
        if (!current)
            throw new errorHandler_1.NotFoundError('Plantio');
        if (current.public === isPublic)
            return { public: isPublic };
        await prismaClient_1.prisma.$transaction([
            prismaClient_1.prisma.plantio.update({ where: { id: plantioId }, data: { public: isPublic } }),
            prismaClient_1.prisma.plantioPublic.create({
                data: { plantio_id: plantioId, public: isPublic, public_by: userId },
            }),
        ]);
        return { public: isPublic };
    }
    static async remove(plantioId, userId) {
        await plantioAuthService_1.PlantioAuthService.assertCanManage(userId, plantioId);
        await prismaClient_1.prisma.plantio.delete({ where: { id: plantioId } });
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
    public: true,
    denounced: true,
    allowed: true,
    created_by: true,
    created_at: true,
    especie: { select: { id: true, nome_cientifico: true } },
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
    public: p.public,
    denounced: p.denounced,
    allowed: p.allowed,
    created_by: p.created_by,
    created_at: p.created_at,
    especie: p.especie,
    imagem_url: p.plantio_imagens[0]?.imagem?.imagem_url ?? null,
});
//# sourceMappingURL=plantioService.js.map