"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.UnidadeService = void 0;
const prismaClient_1 = require("../../prismaClient");
const DEFAULT_UNIDADES = [
    'kg', 'g', 'unidade', 'dúzia', 'maço', 'mão', 'l', 'ml', 'cabeça', 'pé', 'caixa', 'pacote',
];
/**
 * Catálogo de unidades de medida (kg, unidade, maço, etc.).
 *
 * Stored in `unidade` (mapped via Prisma model `PostUnidade`). Used by Colheita
 * and Post. Lazy-seeded on first read so a fresh DB has sensible defaults.
 */
class UnidadeService {
    static async list() {
        const count = await prismaClient_1.prisma.postUnidade.count();
        if (count === 0) {
            await prismaClient_1.prisma.postUnidade.createMany({
                data: DEFAULT_UNIDADES.map((u) => ({ unidade: u })),
                skipDuplicates: true,
            });
        }
        return prismaClient_1.prisma.postUnidade.findMany({
            orderBy: { unidade: 'asc' },
            select: { id: true, unidade: true },
        });
    }
}
exports.UnidadeService = UnidadeService;
//# sourceMappingURL=unidadeService.js.map