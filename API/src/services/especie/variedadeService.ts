import { prisma } from '../../prismaClient';
import { ValidationError, NotFoundError } from '../../middleware/errorHandler';

interface CreateVariedadeInput {
  especie_id: string;
  nome: string;
  is_crioula: boolean;
}

interface VariedadeOption {
  id: string;
  nome: string | null;
  is_crioula: boolean;
}

/**
 * Variety / cultivar within a species. Crioula varieties are landrace
 * varieties maintained by farming communities and tagged via `is_crioula`.
 */
export class VariedadeService {
  /** List varieties for a given especie, optionally filtered by name. */
  static async listForEspecie(especieId: string, query?: string): Promise<VariedadeOption[]> {
    const especie = await prisma.especie.findUnique({
      where: { id: especieId },
      select: { id: true },
    });
    if (!especie) throw new NotFoundError('Espécie');

    const q = (query ?? '').trim();
    const rows = await prisma.variedade.findMany({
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
  static async create(creatorId: string, input: CreateVariedadeInput): Promise<VariedadeOption> {
    const especieId = input.especie_id;
    const nome = (input.nome ?? '').trim();
    if (nome.length < 1) throw new ValidationError('Nome da variedade é obrigatório');
    if (nome.length > 255) throw new ValidationError('Nome da variedade muito longo (máximo 255 caracteres)');

    const especie = await prisma.especie.findUnique({
      where: { id: especieId },
      select: { id: true },
    });
    if (!especie) throw new NotFoundError('Espécie');

    // Deduplicate against the same name on the same species.
    const existing = await prisma.variedade.findFirst({
      where: {
        especie_id: especieId,
        nome: { equals: nome, mode: 'insensitive' },
        banned: false,
      },
      select: { id: true, nome: true, is_crioula: true },
    });
    if (existing) return existing;

    const created = await prisma.variedade.create({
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
