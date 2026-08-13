import { prisma } from '../../prismaClient';
import { ValidationError, NotFoundError, ForbiddenError } from '../../middleware/errorHandler';
import { ResourceAuthService } from '../auth/resourceAuthService';
import { Visibility, isValidVisibility, visibilityFromBoolean } from '../social/socialGraphService';
import { userProfileSelect, toUserProfile } from '../user/userProfileSelect';
import { DENUNCIA_ATIVA } from '../social/denunciaService';
import { ZarcService } from '../geo/zarcService';

interface CreatePlantioInput {
    /** Optional: link to a specific plant. If provided, especie is inherited. */
    planta_ou_semente_id?: string;
    /** Optional: existing especie_id (used when not linking to a planta). */
    especie_id?: string;
    /** Optional: scientific name; espécie is search-or-created. */
    especie_nome_cientifico?: string;
    grupo_id?: string | null;
    /** Optional: geographic context (observacao_localizacao) for ZARC assessment. */
    localizacao_id?: string | null;
    data_plantio?: string | null;
    /** Optional: free-text description of the planting. */
    descricao?: string | null;
    /** Optional (single): imagem_id of an already-uploaded image. */
    imagem_id?: string;
    /** Optional (multi): imagem_ids to attach. First is set as principal. Takes
     *  precedence over imagem_id when provided. */
    imagem_ids?: string[];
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
            await ResourceAuthService.assertCanManage(creatorId, 'planta', input.planta_ou_semente_id);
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

    private static normalizeDescricao(d: string | null | undefined): string | null {
        if (d == null) return null;
        const trimmed = d.trim();
        if (!trimmed) return null;
        if (trimmed.length > 5000) {
            throw new ValidationError('Descrição muito longa (máximo 5000 caracteres)');
        }
        return trimmed;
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
        // Normalize photo input — imagem_ids takes precedence over single imagem_id.
        const imagemIds = (input.imagem_ids?.length
            ? input.imagem_ids
            : input.imagem_id
                ? [input.imagem_id]
                : []
        ).filter((id): id is string => typeof id === 'string' && id.length > 0);

        // Validate ownership of every imagem BEFORE the transaction.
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

        const especieId = await this.resolveEspecieId(creatorId, input);
        const dataPlantio = this.parseDate(input.data_plantio);
        const descricao = this.normalizeDescricao(input.descricao);

        // Validate the optional location BEFORE the transaction — a bad id here
        // should be a clean 404, not a foreign-key error mid-transaction.
        const localizacaoId = input.localizacao_id ?? null;
        if (localizacaoId) {
            const loc = await prisma.observacaoLocalizacao.findUnique({
                where: { id: localizacaoId },
                select: { id: true },
            });
            if (!loc) throw new NotFoundError('Localização');
        }

        const plantioId = await prisma.$transaction(async (tx) => {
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
    static async listMine(usuarioId: string, grupoId: string | null = null) {
        const plantios = await prisma.plantio.findMany({
            where: grupoId
                ? { deleted: false, OR: [{ grupo_id: grupoId }, { created_by: usuarioId, grupo_id: null }] }
                : { created_by: usuarioId, grupo_id: null, deleted: false },
            orderBy: { created_at: 'desc' },
            select: this.summarySelect,
        });
        return plantios.map(this.toSummary);
    }

    /** Active plantios linked to a specific planta_ou_semente. */
    static async listByPlanta(viewerId: string, plantaId: string) {
        await ResourceAuthService.assertCanView(viewerId, 'planta', plantaId);

        const plantios = await prisma.plantio.findMany({
            where: {
                planta_ou_semente_id: plantaId,
                deleted: false,
                // For non-owners we still respect each plantio's own privacy.
                OR: [
                    { created_by: viewerId },
                    { visibility: 'super_public', denuncias: { none: DENUNCIA_ATIVA } },
                ],
            },
            orderBy: { created_at: 'desc' },
            select: this.summarySelect,
        });
        return plantios.map(this.toSummary);
    }

    /** Soft-deleted plantios linked to a planta. Owner-only — the recovery view
     *  is private regardless of public flags. */
    static async listDeletedByPlanta(viewerId: string, plantaId: string) {
        await ResourceAuthService.assertCanManage(viewerId, 'planta', plantaId);

        const plantios = await prisma.plantio.findMany({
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
    static async listPublic(viewerId: string, limit = 50) {
        const plantios = await prisma.plantio.findMany({
            where: {
                visibility: 'super_public',
                denuncias: { none: DENUNCIA_ATIVA },
                deleted: false,
                created_by: { not: viewerId },
            },
            orderBy: { created_at: 'desc' },
            take: Math.min(Math.max(limit, 1), 100),
            select: this.summarySelect,
        });
        return plantios.map(this.toSummary);
    }

    static async getById(plantioId: string, viewerId: string | null) {
        await ResourceAuthService.assertCanView(viewerId, 'plantio', plantioId);

        const plantio = await prisma.plantio.findUnique({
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
                denuncias: { where: DENUNCIA_ATIVA, select: { id: true }, take: 1 },
                created_by: true,
                created_at: true,
                especie: { select: { id: true, nome_cientifico: true, genero: true, familia: true } },
                planta_ou_semente: {
                    select: {
                        id: true,
                        planta_nomes: { orderBy: { created_at: 'desc' }, take: 1, select: { nome: true } },
                    },
                },
                creator: { select: userProfileSelect },
                public_changes: {
                    orderBy: { public_at: 'desc' },
                    take: 1,
                    select: { public_changer: { select: userProfileSelect } },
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

        // ZARC planting-risk assessment — advisory context for the detail view.
        // A ZARC failure must never block a plantio read, so it degrades to null.
        const zarc = await ZarcService.assessPlantio(plantioId).catch((err) => {
            console.error('PlantioService.getById: ZARC assessment failed', err);
            return null;
        });

        const isOwner = plantio.created_by === viewerId;
        const { plantio_imagens, planta_ou_semente, public_changes, denuncias, ...rest } = plantio;
        return {
            ...rest,
            zarc,
            denounced: (denuncias?.length ?? 0) > 0,
            creator: toUserProfile(rest.creator),
            visibility_creator: toUserProfile(public_changes[0]?.public_changer ?? null),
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
    static async setVisibility(
        plantioId: string,
        userId: string,
        visibility: Visibility,
    ) {
        if (!isValidVisibility(visibility)) {
            throw new ValidationError('Visibilidade inválida (private | public | super_public)');
        }
        await ResourceAuthService.assertCanManage(userId, 'plantio', plantioId);

        const current = await prisma.plantio.findUnique({
            where: { id: plantioId },
            select: { visibility: true },
        });
        if (!current) throw new NotFoundError('Plantio');
        if (current.visibility === visibility) {
            return { visibility, public: visibility === 'super_public' };
        }

        await prisma.$transaction([
            prisma.plantio.update({ where: { id: plantioId }, data: { visibility } }),
            prisma.plantioPublic.create({
                data: { plantio_id: plantioId, visibility, public_by: userId },
            }),
        ]);
        return { visibility, public: visibility === 'super_public' };
    }

    /** Legacy boolean toggle (translates to private/super_public). */
    static async setPublic(plantioId: string, userId: string, isPublic: boolean) {
        return this.setVisibility(plantioId, userId, visibilityFromBoolean(isPublic));
    }

    /** Soft-delete: marks the plantio as deleted but keeps the row so the
     *  user can recover it via restore(). */
    static async remove(plantioId: string, userId: string) {
        await ResourceAuthService.assertCanManage(userId, 'plantio', plantioId);

        const result = await prisma.plantio.updateMany({
            where: { id: plantioId, deleted: false },
            data: { deleted: true, deleted_by: userId, deleted_at: new Date() },
        });
        if (result.count === 0) throw new NotFoundError('Plantio');
    }

    /** Restore a previously soft-deleted plantio. */
    static async restore(plantioId: string, userId: string) {
        // We can't use canManage here because canView/canManage filter on
        // record existence — and the deleted plantio still exists. Look it
        // up directly and check ownership manually.
        const plantio = await prisma.plantio.findUnique({
            where: { id: plantioId },
            select: { created_by: true, deleted: true },
        });
        if (!plantio || !plantio.deleted) throw new NotFoundError('Plantio');
        if (plantio.created_by !== userId) {
            throw new ForbiddenError('Você não tem permissão para restaurar este plantio');
        }

        await prisma.plantio.update({
            where: { id: plantioId },
            data: { deleted: false, deleted_by: null, deleted_at: null },
        });
    }

    // ── shared select shape for list views ─────────────────────────────────────
    private static summarySelect = {
        id: true,
        especie_id: true,
        grupo_id: true,
        planta_ou_semente_id: true,
        data_plantio: true,
        descricao: true,
        visibility: true,
        denuncias: { where: DENUNCIA_ATIVA, select: { id: true }, take: 1 },
        created_by: true,
        created_at: true,
        especie: { select: { id: true, nome_cientifico: true, nomes_populares: { orderBy: { created_at: 'asc' as const }, take: 1, select: { nome_popular: true } } } },
        creator: { select: userProfileSelect },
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
        descricao: p.descricao,
        visibility: p.visibility,
        public: p.visibility === 'super_public', // back-compat
        denounced: (p.denuncias?.length ?? 0) > 0,
        created_by: p.created_by,
        created_at: p.created_at,
        especie: p.especie,
        creator: toUserProfile(p.creator),
        imagem_url: p.plantio_imagens[0]?.imagem?.imagem_url ?? null,
    });
}
