import { prisma } from '../../prismaClient';
import { ValidationError, NotFoundError } from '../../middleware/errorHandler';
import { PlantaAuthService } from './plantaAuthService';

interface CreatePlantaInput {
    /** Optional: existing especie_id. */
    especie_id?: string;
    /** Optional: scientific name; espécie is search-or-created. If neither this
     *  nor especie_id is provided, an anonymous espécie is created (LGPD-friendly:
     *  most users don't know scientific names). */
    especie_nome_cientifico?: string;
    grupo_id?: string | null;
    nome: string;
    descricao?: string | null;
    /** Optional: imagem_id of an already-uploaded image to attach as the
     *  plant's principal photo. */
    imagem_id?: string;
}

/**
 * Plant CRUD. Privacy-first per LGPD:
 *   - Plants are created with `public = false`. Owner explicitly opts in via
 *     setPublic(true), which records the change in planta_ou_semente_public.
 *   - List operations for non-owners filter by public AND NOT denounced.
 */
export class PlantaService {
    private static validateNome(nome: string | null | undefined): string {
        const trimmed = (nome ?? '').trim();
        if (trimmed.length < 2) throw new ValidationError('Nome da planta deve ter ao menos 2 caracteres');
        if (trimmed.length > 255) throw new ValidationError('Nome muito longo (máximo 255 caracteres)');
        return trimmed;
    }

    private static validateDescricao(descricao: string | null | undefined): string | null {
        if (descricao == null) return null;
        const trimmed = descricao.trim();
        if (!trimmed) return null;
        if (trimmed.length > 5000) throw new ValidationError('Descrição muito longa (máximo 5000 caracteres)');
        return trimmed;
    }

    /**
     * Resolves an espécie from input. Three paths:
     *   1. especie_id provided → use it (validate exists)
     *   2. nome_cientifico provided → case-insensitive search-or-create
     *   3. neither → create an anonymous espécie (nome_cientifico = null)
     *
     * Path 3 supports the common case where a user knows only the popular name
     * ("Tomate cereja"). The espécie can be reconciled later by an admin.
     */
    private static async resolveEspecieId(input: CreatePlantaInput): Promise<string> {
        if (input.especie_id) {
            const found = await prisma.especie.findUnique({ where: { id: input.especie_id }, select: { id: true } });
            if (!found) throw new NotFoundError('Espécie');
            return found.id;
        }
        const nome = (input.especie_nome_cientifico ?? '').trim();
        if (!nome) {
            // No scientific name → anonymous espécie.
            const anon = await prisma.especie.create({ data: {}, select: { id: true } });
            return anon.id;
        }
        if (nome.length > 255) throw new ValidationError('Nome científico muito longo (máximo 255 caracteres)');

        // Case-insensitive search; create if missing.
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

    /**
     * Create a planta_ou_semente along with its initial nome (and optional
     * descricao + image). `public` is forced to FALSE — toggle later via
     * setPublic.
     */
    static async create(creatorId: string, input: CreatePlantaInput) {
        const nome = this.validateNome(input.nome);
        const descricao = this.validateDescricao(input.descricao);

        // If an image is being attached, validate ownership BEFORE the transaction
        // so we don't half-commit on a bad imagem_id.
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

        const especieId = await this.resolveEspecieId(input);

        const plantaId = await prisma.$transaction(async (tx) => {
            const created = await tx.plantaOuSemente.create({
                data: {
                    especie_id: especieId,
                    grupo_id: input.grupo_id ?? null,
                    public: false,
                    created_by: creatorId,
                },
                select: { id: true },
            });

            await tx.plantaNome.create({
                data: { planta_ou_semente_id: created.id, nome, created_by: creatorId },
            });

            if (descricao) {
                await tx.plantaDescricao.create({
                    data: { planta_ou_semente_id: created.id, descricao, created_by: creatorId },
                });
            }

            if (input.imagem_id) {
                await tx.plantaImagem.create({
                    data: {
                        planta_ou_semente_id: created.id,
                        imagem_id: input.imagem_id,
                        principal: true, // first image of a new plant
                        created_by: creatorId,
                    },
                });
            }

            return created.id;
        });

        return this.getById(plantaId, creatorId);
    }

    /** Plants the user owns. Owner sees all (regardless of public/denounced). */
    static async listMine(usuarioId: string) {
        const plantas = await prisma.plantaOuSemente.findMany({
            where: { created_by: usuarioId },
            orderBy: { created_at: 'desc' },
            select: this.summarySelect,
        });
        return plantas.map(this.toSummary);
    }

    /** Public feed of plants from other users (LGPD: only public AND not denounced). */
    static async listPublic(viewerId: string, limit = 50) {
        const plantas = await prisma.plantaOuSemente.findMany({
            where: { public: true, denounced: false, created_by: { not: viewerId } },
            orderBy: { created_at: 'desc' },
            take: Math.min(Math.max(limit, 1), 100),
            select: this.summarySelect,
        });
        return plantas.map(this.toSummary);
    }

    static async getById(plantaId: string, viewerId: string) {
        await PlantaAuthService.assertCanView(viewerId, plantaId);

        const planta = await prisma.plantaOuSemente.findUnique({
            where: { id: plantaId },
            select: {
                id: true,
                especie_id: true,
                grupo_id: true,
                public: true,
                denounced: true,
                allowed: true,
                created_by: true,
                created_at: true,
                especie: { select: { id: true, nome_cientifico: true, genero: true, familia: true } },
                planta_nomes:      { orderBy: { created_at: 'desc' }, take: 1, select: { nome: true } },
                planta_descricoes: { orderBy: { created_at: 'desc' }, take: 1, select: { descricao: true } },
            },
        });
        if (!planta) throw new NotFoundError('Planta');

        const isOwner = planta.created_by === viewerId;
        const { planta_nomes, planta_descricoes, ...rest } = planta;
        return {
            ...rest,
            nome: planta_nomes[0]?.nome ?? null,
            descricao: planta_descricoes[0]?.descricao ?? null,
            is_owner: isOwner,
        };
    }

    /**
     * Switch the planta's espécie based on the user's input. Three paths:
     *   - empty input → switch to a fresh anonymous espécie (clears the name)
     *   - matches current espécie name (case-insensitive) → no-op
     *   - otherwise → search-or-create the espécie and re-link the planta
     *
     * Editing the espécie ROW directly would mutate a record shared by other
     * plantas/plantios, so we always re-link instead. Old espécies become
     * orphaned but are preserved (other rows may still reference them).
     */
    static async setEspecieByName(plantaId: string, userId: string, nomeCientifico: string) {
        await PlantaAuthService.assertCanManage(userId, plantaId);

        const planta = await prisma.plantaOuSemente.findUnique({
            where: { id: plantaId },
            select: { especie: { select: { id: true, nome_cientifico: true } } },
        });
        if (!planta) throw new NotFoundError('Planta');

        const trimmed = (nomeCientifico ?? '').trim();
        const current = (planta.especie.nome_cientifico ?? '').trim();

        if (trimmed.toLowerCase() === current.toLowerCase()) {
            return { especie_id: planta.especie.id, nome_cientifico: planta.especie.nome_cientifico };
        }

        const newEspecieId = await this.resolveEspecieId({
            especie_nome_cientifico: trimmed || undefined,
        });

        await prisma.plantaOuSemente.update({
            where: { id: plantaId },
            data: { especie_id: newEspecieId },
        });

        const updated = await prisma.especie.findUnique({
            where: { id: newEspecieId },
            select: { id: true, nome_cientifico: true },
        });
        return { especie_id: updated!.id, nome_cientifico: updated!.nome_cientifico };
    }

    /** Toggle visibility. Records change in planta_ou_semente_public. */
    static async setPublic(plantaId: string, userId: string, isPublic: boolean) {
        await PlantaAuthService.assertCanManage(userId, plantaId);

        const current = await prisma.plantaOuSemente.findUnique({
            where: { id: plantaId },
            select: { public: true },
        });
        if (!current) throw new NotFoundError('Planta');
        if (current.public === isPublic) return { public: isPublic };

        await prisma.$transaction([
            prisma.plantaOuSemente.update({ where: { id: plantaId }, data: { public: isPublic } }),
            prisma.plantaOuSementePublic.create({
                data: { planta_ou_semente_id: plantaId, public: isPublic, public_by: userId },
            }),
        ]);
        return { public: isPublic };
    }

    /** Soft-delete via cascade not used here — plantings/harvests reference plantas
     *  only loosely. We hard-delete because the schema gives us cascading cleanup
     *  of nomes/descricoes/imagens. */
    static async remove(plantaId: string, userId: string) {
        await PlantaAuthService.assertCanManage(userId, plantaId);
        await prisma.plantaOuSemente.delete({ where: { id: plantaId } });
    }

    // ── shared select shape for list views ─────────────────────────────────────
    // planta_imagens is filtered to active rows only, ordered so the principal
    // photo comes first, then the most recent. Capped at 10 to keep payloads
    // bounded. planta_descricoes returns just the latest (current description).
    private static summarySelect = {
        id: true,
        especie_id: true,
        grupo_id: true,
        public: true,
        denounced: true,
        allowed: true,
        created_by: true,
        created_at: true,
        especie: { select: { id: true, nome_cientifico: true, genero: true, familia: true } },
        planta_nomes: { orderBy: { created_at: 'desc' as const }, take: 1, select: { nome: true } },
        planta_descricoes: { orderBy: { created_at: 'desc' as const }, take: 1, select: { descricao: true } },
        planta_imagens: {
            where: { deleted: false },
            orderBy: [{ principal: 'desc' as const }, { created_at: 'desc' as const }],
            take: 10,
            select: { imagem: { select: { imagem_url: true } } },
        },
    };

    private static toSummary = (p: any) => ({
        id: p.id,
        especie_id: p.especie_id,
        grupo_id: p.grupo_id,
        public: p.public,
        denounced: p.denounced,
        allowed: p.allowed,
        created_by: p.created_by,
        created_at: p.created_at,
        especie: p.especie,
        nome: p.planta_nomes[0]?.nome ?? null,
        descricao: p.planta_descricoes[0]?.descricao ?? null,
        imagem_url: p.planta_imagens[0]?.imagem?.imagem_url ?? null,
        imagem_urls: p.planta_imagens.map((pi: any) => pi.imagem?.imagem_url).filter(Boolean),
    });
}
