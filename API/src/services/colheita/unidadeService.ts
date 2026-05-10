import { prisma } from '../../prismaClient';

const DEFAULT_UNIDADES: ReadonlyArray<string> = [
    'kg', 'g', 'unidade', 'dúzia', 'maço', 'mão', 'l', 'ml', 'cabeça', 'pé', 'caixa', 'pacote',
];

/**
 * Catálogo de unidades de medida (kg, unidade, maço, etc.).
 *
 * Stored in `unidade` (mapped via Prisma model `PostUnidade`). Used by Colheita
 * and Post. Lazy-seeded on first read so a fresh DB has sensible defaults.
 */
export class UnidadeService {
    static async list() {
        const count = await prisma.postUnidade.count();
        if (count === 0) {
            await prisma.postUnidade.createMany({
                data: DEFAULT_UNIDADES.map((u) => ({ unidade: u })),
                skipDuplicates: true,
            });
        }
        return prisma.postUnidade.findMany({
            orderBy: { unidade: 'asc' },
            select: { id: true, unidade: true },
        });
    }
}
