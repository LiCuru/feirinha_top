"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.EspecieService = void 0;
const prismaClient_1 = require("../../prismaClient");
const errorHandler_1 = require("../../middleware/errorHandler");
/**
 * CRUD and search over the shared `especie` catalog.
 *
 * The catalog is community-contributed. To minimise duplicates from spelling
 * variants and synonyms, `create()` performs a case-insensitive lookup before
 * inserting — if a row already exists, the popular name is added to the
 * existing especie and that one is returned.
 */
class EspecieService {
    /**
     * Autocomplete over scientific names and popular names. Returns up to 20
     * options ranked roughly by usage: how many users have linked plants to
     * each especie.
     */
    static async search(query) {
        const q = (query ?? '').trim();
        if (q.length < 2)
            return [];
        // Match against scientific name or any popular name (case-insensitive).
        const matches = await prismaClient_1.prisma.especie.findMany({
            where: {
                unificada_para_id: null,
                OR: [
                    { nome_cientifico: { contains: q, mode: 'insensitive' } },
                    { genero: { contains: q, mode: 'insensitive' } },
                    { familia: { contains: q, mode: 'insensitive' } },
                    { nomes_populares: { some: { nome_popular: { contains: q, mode: 'insensitive' } } } },
                ],
            },
            select: {
                id: true,
                nome_cientifico: true,
                genero: true,
                familia: true,
                nomes_populares: {
                    orderBy: { created_at: 'asc' },
                    take: 5,
                    select: { nome_popular: true },
                },
                _count: { select: { plantas_ou_sementes: true } },
            },
            take: 30,
        });
        // Sort by planta_count desc (most popular first), then by scientific name.
        matches.sort((a, b) => {
            const ca = a._count.plantas_ou_sementes;
            const cb = b._count.plantas_ou_sementes;
            if (ca !== cb)
                return cb - ca;
            return (a.nome_cientifico ?? '').localeCompare(b.nome_cientifico ?? '');
        });
        return matches.slice(0, 20).map((e) => ({
            id: e.id,
            nome_cientifico: e.nome_cientifico,
            familia: e.familia,
            genero: e.genero,
            nomes_populares: e.nomes_populares.map((n) => n.nome_popular),
            planta_count: e._count.plantas_ou_sementes,
            // Placeholder: observation tables aren't yet modelled in Prisma. Once
            // they are, replace with a real count from the relevant especie_* rows.
            has_observations: false,
        }));
    }
    /**
     * Create a new especie + its first popular name.
     *
     * Case-insensitive lookup first: if `nome_cientifico` already exists,
     * append the popular name to the existing row and return it. This is the
     * primary deduplication safeguard — spelling variants will still create
     * duplicates, which moderation can merge later.
     */
    static async create(creatorId, input) {
        const nomeCientifico = (input.nome_cientifico ?? '').trim();
        const nomePopular = (input.nome_popular ?? '').trim();
        if (nomeCientifico.length < 3) {
            throw new errorHandler_1.ValidationError('Nome científico deve ter ao menos 3 caracteres');
        }
        if (nomeCientifico.length > 255) {
            throw new errorHandler_1.ValidationError('Nome científico muito longo (máximo 255 caracteres)');
        }
        if (nomePopular.length < 2) {
            throw new errorHandler_1.ValidationError('Informe ao menos um nome popular (mínimo 2 caracteres)');
        }
        if (nomePopular.length > 255) {
            throw new errorHandler_1.ValidationError('Nome popular muito longo (máximo 255 caracteres)');
        }
        const familia = (input.familia ?? '').trim() || null;
        const genero = (input.genero ?? '').trim() || null;
        if (familia && familia.length > 100)
            throw new errorHandler_1.ValidationError('Família muito longa');
        if (genero && genero.length > 100)
            throw new errorHandler_1.ValidationError('Gênero muito longo');
        // Try to find an existing especie with the same scientific name
        // (case-insensitive). If found, just attach the popular name.
        const existing = await prismaClient_1.prisma.especie.findFirst({
            where: { nome_cientifico: { equals: nomeCientifico, mode: 'insensitive' } },
            select: { id: true, nome_cientifico: true, familia: true, genero: true },
        });
        let especieId;
        if (existing) {
            especieId = existing.id;
            // Add the popular name if it isn't already there (case-insensitive).
            const dupe = await prismaClient_1.prisma.especieNomePopular.findFirst({
                where: {
                    especie_id: especieId,
                    nome_popular: { equals: nomePopular, mode: 'insensitive' },
                },
                select: { id: true },
            });
            if (!dupe) {
                await prismaClient_1.prisma.especieNomePopular.create({
                    data: { especie_id: especieId, nome_popular: nomePopular, created_by: creatorId },
                });
            }
        }
        else {
            const created = await prismaClient_1.prisma.$transaction(async (tx) => {
                const esp = await tx.especie.create({
                    data: { nome_cientifico: nomeCientifico, familia, genero, created_by: creatorId },
                    select: { id: true },
                });
                await tx.especieNomePopular.create({
                    data: { especie_id: esp.id, nome_popular: nomePopular, created_by: creatorId },
                });
                return esp;
            });
            especieId = created.id;
        }
        // Return the resulting option in the same shape the search endpoint uses.
        const result = await prismaClient_1.prisma.especie.findUnique({
            where: { id: especieId },
            select: {
                id: true,
                nome_cientifico: true,
                familia: true,
                genero: true,
                nomes_populares: { orderBy: { created_at: 'asc' }, select: { nome_popular: true } },
                _count: { select: { plantas_ou_sementes: true } },
            },
        });
        if (!result)
            throw new errorHandler_1.NotFoundError('Espécie');
        return {
            id: result.id,
            nome_cientifico: result.nome_cientifico,
            familia: result.familia,
            genero: result.genero,
            nomes_populares: result.nomes_populares.map((n) => n.nome_popular),
            planta_count: result._count.plantas_ou_sementes,
            has_observations: false,
        };
    }
}
exports.EspecieService = EspecieService;
//# sourceMappingURL=especieService.js.map