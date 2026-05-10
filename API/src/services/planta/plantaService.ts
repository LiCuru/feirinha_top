import { prisma } from '../../prismaClient';
import { ValidationError, NotFoundError } from '../../middleware/errorHandler';
import { PlantaAuthService } from './plantaAuthService';
import { Visibility, isValidVisibility, visibilityFromBoolean } from '../social/socialGraphService';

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
    /** Optional (single): imagem_id of an already-uploaded image. */
    imagem_id?: string;
    /** Optional (multi): imagem_ids of already-uploaded images. The first one
     *  is set as principal. Takes precedence over imagem_id when provided. */
    imagem_ids?: string[];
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
    private static async resolveEspecieId(input: Pick<CreatePlantaInput, 'especie_id' | 'especie_nome_cientifico'>): Promise<string> {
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

        // Normalize the photo input: imagem_ids takes precedence; fall back to
        // imagem_id (single) for back-compat with existing callers.
        const imagemIds = (input.imagem_ids?.length
            ? input.imagem_ids
            : input.imagem_id
                ? [input.imagem_id]
                : []
        ).filter((id): id is string => typeof id === 'string' && id.length > 0);

        // Validate ownership of every imagem BEFORE the transaction so we don't
        // half-commit on a bad id.
        if (imagemIds.length > 0) {
            const imgs = await prisma.imagem.findMany({
                where: { id: { in: imagemIds } },
                select: { id: true, uploaded_by: true, deleted: true },
            });
            if (imgs.length !== imagemIds.length) throw new NotFoundError('Imagem');
            for (const img of imgs) {
                if (img.deleted) throw new NotFoundError('Imagem');
                if (img.uploaded_by !== creatorId) {
                    throw new ValidationError('Você só pode usar imagens que você mesmo enviou');
                }
            }
        }

        const especieId = await this.resolveEspecieId(input);

        const plantaId = await prisma.$transaction(async (tx) => {
            const created = await tx.plantaOuSemente.create({
                data: {
                    especie_id: especieId,
                    grupo_id: input.grupo_id ?? null,
                    visibility: 'private',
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

            for (let i = 0; i < imagemIds.length; i++) {
                await tx.plantaImagem.create({
                    data: {
                        planta_ou_semente_id: created.id,
                        imagem_id: imagemIds[i],
                        principal: i === 0, // first one is principal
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
            where: { visibility: 'super_public', denounced: false, created_by: { not: viewerId } },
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
                visibility: true,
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
            // Back-compat: also expose a boolean `public` derived from visibility,
            // so the existing frontend (which still reads `p.public`) keeps working.
            public: rest.visibility === 'super_public',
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

    /** Set visibility level. Records the change in planta_ou_semente_public. */
    static async setVisibility(
        plantaId: string,
        userId: string,
        visibility: Visibility,
    ) {
        if (!isValidVisibility(visibility)) {
            throw new ValidationError('Visibilidade inválida (private | public | super_public)');
        }
        await PlantaAuthService.assertCanManage(userId, plantaId);

        const current = await prisma.plantaOuSemente.findUnique({
            where: { id: plantaId },
            select: { visibility: true },
        });
        if (!current) throw new NotFoundError('Planta');
        if (current.visibility === visibility) {
            return { visibility, public: visibility === 'super_public' };
        }

        await prisma.$transaction([
            prisma.plantaOuSemente.update({ where: { id: plantaId }, data: { visibility } }),
            prisma.plantaOuSementePublic.create({
                data: { planta_ou_semente_id: plantaId, visibility, public_by: userId },
            }),
        ]);
        // Back-compat: also expose `public` boolean for existing frontends.
        return { visibility, public: visibility === 'super_public' };
    }

    /** Legacy boolean toggle. Translates: false→private, true→super_public.
     *  The 3-way "public for friends" tier requires setVisibility. */
    static async setPublic(plantaId: string, userId: string, isPublic: boolean) {
        return this.setVisibility(plantaId, userId, visibilityFromBoolean(isPublic));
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
        visibility: true,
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
            // Need the planta_imagem id (not just imagem) so the frontend can
            // call DELETE /auth/plantas/:id/imagens/:plantaImagemId.
            select: {
                id: true,
                principal: true,
                imagem: { select: { imagem_url: true } },
            },
        },
        // Inline plantios for the list view. Capped at 10 to bound payload size.
        // Most-recent first by data_plantio (falling back to created_at).
        // Soft-deleted plantios are hidden here — the recovery view fetches them
        // separately via /auth/plantas/:plantaId/plantios/deleted.
        plantios: {
            where: { deleted: false },
            orderBy: [{ data_plantio: 'desc' as const }, { created_at: 'desc' as const }],
            take: 10,
            select: {
                id: true,
                data_plantio: true,
                descricao: true,
                visibility: true,
                denounced: true,
                created_at: true,
                plantio_imagens: {
                    where: { deleted: false },
                    orderBy: [{ principal: 'desc' as const }, { created_at: 'desc' as const }],
                    take: 1,
                    select: { imagem: { select: { imagem_url: true } } },
                },
            },
        },
    };

    private static toSummary = (p: any) => ({
        id: p.id,
        especie_id: p.especie_id,
        grupo_id: p.grupo_id,
        visibility: p.visibility,
        // Back-compat boolean for existing frontends still reading p.public.
        public: p.visibility === 'super_public',
        denounced: p.denounced,
        allowed: p.allowed,
        created_by: p.created_by,
        created_at: p.created_at,
        especie: p.especie,
        nome: p.planta_nomes[0]?.nome ?? null,
        descricao: p.planta_descricoes[0]?.descricao ?? null,
        imagem_url: p.planta_imagens[0]?.imagem?.imagem_url ?? null,
        imagem_urls: p.planta_imagens.map((pi: any) => pi.imagem?.imagem_url).filter(Boolean),
        imagens: p.planta_imagens.map((pi: any) => ({
            id:        pi.id,
            url:       pi.imagem?.imagem_url ?? null,
            principal: pi.principal,
        })).filter((i: any) => i.url),
        plantios: (p.plantios ?? []).map((pl: any) => ({
            id: pl.id,
            data_plantio: pl.data_plantio,
            descricao: pl.descricao,
            visibility: pl.visibility,
            public: pl.visibility === 'super_public', // back-compat
            denounced: pl.denounced,
            created_at: pl.created_at,
            imagem_url: pl.plantio_imagens[0]?.imagem?.imagem_url ?? null,
        })),
    });
}
