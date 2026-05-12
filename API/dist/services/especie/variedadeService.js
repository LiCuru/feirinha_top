"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.VariedadeService = void 0;
const prismaClient_1 = require("../../prismaClient");
const errorHandler_1 = require("../../middleware/errorHandler");
/**
 * Variety / cultivar within a species. Crioula varieties are landrace
 * varieties maintained by farming communities and tagged via `is_crioula`.
 */
class VariedadeService {
    /** List varieties for a given especie, optionally filtered by name. */
    static async listForEspecie(especieId, query) {
        const especie = await prismaClient_1.prisma.especie.findUnique({
            where: { id: especieId },
            select: { id: true },
        });
        if (!especie)
            throw new errorHandler_1.NotFoundError('Espécie');
        const q = (query ?? '').trim();
        const rows = await prismaClient_1.prisma.variedade.findMany({
            where: {
                especie_id: especieId,
                banned: false,
                ...(q.length > 0 ? { nome: { contains: q, mode: 'insensitive' } } : {}),
            },
            orderBy: [{ is_crioula: 'desc' }, { nome: 'asc' }],
            select: { id: true, nome: true, is_crioula: true },
            take: 50,
        });
        return rows;
    }
    /**
     * Create a new variety for an existing species. Like EspecieService.create,
     * we do a case-insensitive lookup first so the same variety isn't duplicated
     * when re-typed by a different user.
     */
    static async create(creatorId, input) {
        const especieId = input.especie_id;
        const nome = (input.nome ?? '').trim();
        if (nome.length < 1)
            throw new errorHandler_1.ValidationError('Nome da variedade é obrigatório');
        if (nome.length > 255)
            throw new errorHandler_1.ValidationError('Nome da variedade muito longo (máximo 255 caracteres)');
        const especie = await prismaClient_1.prisma.especie.findUnique({
            where: { id: especieId },
            select: { id: true },
        });
        if (!especie)
            throw new errorHandler_1.NotFoundError('Espécie');
        // Deduplicate against the same name on the same species.
        const existing = await prismaClient_1.prisma.variedade.findFirst({
            where: {
                especie_id: especieId,
                nome: { equals: nome, mode: 'insensitive' },
                banned: false,
            },
            select: { id: true, nome: true, is_crioula: true },
        });
        if (existing)
            return existing;
        const created = await prismaClient_1.prisma.variedade.create({
            data: {
                especie_id: especieId,
                nome,
                is_crioula: !!input.is_crioula,
                created_by: creatorId,
            },
            select: { id: true, nome: true, is_crioula: true },
        });
        return created;
    }
}
exports.VariedadeService = VariedadeService;
//# sourceMappingURL=variedadeService.js.map