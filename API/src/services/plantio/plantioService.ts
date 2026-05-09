import { prisma } from '../../prismaClient';
import { ValidationError, NotFoundError, ForbiddenError } from '../../middleware/errorHandler';
import { PlantaAuthService } from '../planta/plantaAuthService';
import { PlantioAuthService } from './plantioAuthService';

interface CreatePlantioInput {
    /** Optional: link to a specific plant. If provided, especie is inherited. */
    planta_ou_semente_id?: string;
    /** Optional: existing especie_id (used when not linking to a planta). */
    especie_id?: string;
    /** Optional: scientific name; espécie is search-or-created. */
    especie_nome_cientifico?: string;
    grupo_id?: string | null;
    data_plantio?: string | null;
    /** Optional: imagem_id of an already-uploaded image to attach as principal. */
    imagem_id?: string;
}

/**
 * Plantio CRUD. Privacy-first per LGPD: created with public=false; owner
 * explicitly opts in via setPublic, which records the change in plantio_public.
 */
export class PlantioService {
    /**
     * Resolves the espécie for the new plantio. Three paths:
     *   1. planta_ou_semente_id → inherit espécie from the planta (validates
     *      ownership of the planta along the way)
     *   2. especie_id → use it (validate exists)
     *   3. especie_nome_cientifico → search-or-create (case-insensitive)
     *   4. nothing → anonymous espécie
     */
    private static async resolveEspecieId(
        creatorId: string,
        input: CreatePlantioInput,
    ): Promise<string> {
        if (input.planta_ou_semente_id) {
            // The plant must exist, and the creator must be allowed to manage it
            // (so they can attach plantings — managing the plant gates the side
            // effect of attaching events to it).
            await PlantaAuthService.assertCanManage(creatorId, input.planta_ou_semente_id);
            const planta = await prisma.plantaOuSemente.findUnique({
                where: { id: input.planta_ou_semente_id },
                select: { especie_id: true },
            });
            if (!planta) throw new NotFoundError('Planta');
            return planta.especie_id;
        }
        if (input.especie_id) {
            const found = await prisma.especie.findUnique({ where: { id: input.especie_id }, select: { id: true } });
            if (!found) throw new NotFoundError('Espécie');
            return found.id;
        }
        const nome = (input.especie_nome_cientifico ?? '').trim();
        if (!nome) {
            const anon = await prisma.especie.create({ data: {}, select: { id: true } });
            return anon.id;
        }
        if (nome.length > 255) throw new ValidationError('Nome científico muito longo (máximo 255 caracteres)');

        const existing = await prisma.especie.findFirst({
            where: { nome_cientifico: { equals: nome, mode: 'insensitive' } },
            select: { id: true },
        });
        if (existing) return existing.id;

        const created = await prisma.especie.create({
            data: { nome_cientifico: nome },
            select: { id: true },
        });
        return created.id;
    }

    private static parseDate(d: string | null | undefined): Date | null {
        if (!d) return null;
        const trimmed = d.trim();
        if (!trimmed) return null;
        const parsed = new Date(trimmed);
        if (Number.isNaN(parsed.getTime())) {
            throw new ValidationError('data_plantio inválida');
        }
        return parsed;
    }

    static async create(creatorId: string, input: CreatePlantioInput) {
        // Validate image ownership BEFORE the transaction.
        if (input.imagem_id) {
            const img = await prisma.imagem.findUnique({
                where: { id: input.imagem_id },
                select: { uploaded_by: true, deleted: true },
            });
            if (!img || img.deleted) throw new NotFoundError('Imagem');
            if (img.uploaded_by !== creatorId) {
                throw new ValidationError('Você só pode usar imagens que você mesmo enviou');
            }
        }

        const especieId = await this.resolveEspecieId(creatorId, input);
        const dataPlantio = this.parseDate(input.data_plantio);

        const plantioId = await prisma.$transaction(async (tx) => {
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
    static async listMine(usuarioId: string) {
        const plantios = await prisma.plantio.findMany({
            where: { created_by: usuarioId },
            orderBy: { created_at: 'desc' },
            select: this.summarySelect,
        });
        return plantios.map(this.toSummary);
    }

    /** Plantios linked to a specific planta_ou_semente. The viewer must be
     *  able to view the planta (creator or planta is public). */
    static async listByPlanta(viewerId: string, plantaId: string) {
        await PlantaAuthService.assertCanView(viewerId, plantaId);

        const plantios = await prisma.plantio.findMany({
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
    static async listPublic(viewerId: string, limit = 50) {
        const plantios = await prisma.plantio.findMany({
            where: { public: true, denounced: false, created_by: { not: viewerId } },
            orderBy: { created_at: 'desc' },
            take: Math.min(Math.max(limit, 1), 100),
            select: this.summarySelect,
        });
        return plantios.map(this.toSummary);
    }

    static async getById(plantioId: string, viewerId: string) {
        await PlantioAuthService.assertCanView(viewerId, plantioId);

        const plantio = await prisma.plantio.findUnique({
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
        if (!plantio) throw new NotFoundError('Plantio');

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
    static async setPublic(plantioId: string, userId: string, isPublic: boolean) {
        await PlantioAuthService.assertCanManage(userId, plantioId);

        const current = await prisma.plantio.findUnique({
            where: { id: plantioId },
            select: { public: true },
        });
        if (!current) throw new NotFoundError('Plantio');
        if (current.public === isPublic) return { public: isPublic };

        await prisma.$transaction([
            prisma.plantio.update({ where: { id: plantioId }, data: { public: isPublic } }),
            prisma.plantioPublic.create({
                data: { plantio_id: plantioId, public: isPublic, public_by: userId },
            }),
        ]);
        return { public: isPublic };
    }

    static async remove(plantioId: string, userId: string) {
        await PlantioAuthService.assertCanManage(userId, plantioId);
        await prisma.plantio.delete({ where: { id: plantioId } });
    }

    // ── shared select shape for list views ─────────────────────────────────────
    private static summarySelect = {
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
            orderBy: [{ principal: 'desc' as const }, { created_at: 'desc' as const }],
            take: 1,
            select: { imagem: { select: { imagem_url: true } } },
        },
    };

    private static toSummary = (p: any) => ({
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
}
