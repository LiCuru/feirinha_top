import { prisma } from '../../prismaClient';
import { ValidationError, NotFoundError, ForbiddenError } from '../../middleware/errorHandler';
import { ResourceAuthService } from '../auth/resourceAuthService';
import { Visibility, isValidVisibility, visibilityFromBoolean } from '../social/socialGraphService';
import { userProfileSelect, toUserProfile } from '../user/userProfileSelect';
import { DENUNCIA_ATIVA } from '../social/denunciaService';

interface CreateColheitaInput {
    /** Optional: link to a specific plantio. If provided, especie is inherited. */
    plantio_id?: string;
    /** Optional: existing especie_id (used when not linking to a plantio). */
    especie_id?: string;
    /** Optional: scientific name; espécie is search-or-created. */
    especie_nome_cientifico?: string;
    grupo_id?: string | null;
    data_colheita?: string | null;
    quantidade_colhida?: number | string | null;
    /** Optional: foreign key into `unidade`. */
    unidade_id?: string | null;
    descricao?: string | null;
    /** Optional (single): imagem_id of an already-uploaded image. */
    imagem_id?: string;
    /** Optional (multi): imagem_ids to attach. First is set as principal. */
    imagem_ids?: string[];
}

/**
 * Colheita CRUD. Mirrors PlantioService — privacy-first per LGPD, soft-delete,
 * 3-tier visibility (private | public | super_public).
 */
export class ColheitaService {
    private static async resolveEspecieId(
        creatorId: string,
        input: CreateColheitaInput,
    ): Promise<string | null> {
        // Inherit from a linked plantio when present.
        if (input.plantio_id) {
            await ResourceAuthService.assertCanManage(creatorId, 'plantio', input.plantio_id);
            const plantio = await prisma.plantio.findUnique({
                where: { id: input.plantio_id },
                select: { especie_id: true },
            });
            if (!plantio) throw new NotFoundError('Plantio');
            return plantio.especie_id;
        }
        if (input.especie_id) {
            const found = await prisma.especie.findUnique({ where: { id: input.especie_id }, select: { id: true } });
            if (!found) throw new NotFoundError('Espécie');
            return found.id;
        }
        const nome = (input.especie_nome_cientifico ?? '').trim();
        if (!nome) {
            // Unlike plantio.especie_id (NOT NULL), colheita.especie_id is nullable —
            // we can leave it unset for foraging-style harvests.
            return null;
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
        if (trimmed.length > 5000) throw new ValidationError('Descrição muito longa (máximo 5000 caracteres)');
        return trimmed;
    }

    private static parseDate(d: string | null | undefined): Date | null {
        if (!d) return null;
        const trimmed = d.trim();
        if (!trimmed) return null;
        const parsed = new Date(trimmed);
        if (Number.isNaN(parsed.getTime())) throw new ValidationError('data_colheita inválida');
        return parsed;
    }

    private static async resolveUnidadeId(unidadeId: string | null | undefined): Promise<string | null> {
        if (unidadeId == null) return null;
        const trimmed = String(unidadeId).trim();
        if (!trimmed) return null;
        const found = await prisma.postUnidade.findUnique({
            where: { id: trimmed },
            select: { id: true },
        });
        if (!found) throw new NotFoundError('Unidade');
        return found.id;
    }

    private static parseQuantity(q: number | string | null | undefined): number | null {
        if (q == null || q === '') return null;
        const n = typeof q === 'string' ? Number(q) : q;
        if (!Number.isFinite(n)) throw new ValidationError('quantidade_colhida inválida');
        if (n < 0) throw new ValidationError('quantidade_colhida não pode ser negativa');
        return n;
    }

    static async create(creatorId: string, input: CreateColheitaInput) {
        const imagemIds = (input.imagem_ids?.length
            ? input.imagem_ids
            : input.imagem_id
                ? [input.imagem_id]
                : []
        ).filter((id): id is string => typeof id === 'string' && id.length > 0);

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

        const especieId    = await this.resolveEspecieId(creatorId, input);
        const dataColheita = this.parseDate(input.data_colheita);
        const descricao    = this.normalizeDescricao(input.descricao);
        const quantidade   = this.parseQuantity(input.quantidade_colhida);
        const unidadeId    = await this.resolveUnidadeId(input.unidade_id);

        const colheitaId = await prisma.$transaction(async (tx) => {
            const created = await tx.colheita.create({
                data: {
                    especie_id: especieId,
                    plantio_id: input.plantio_id ?? null,
                    grupo_id: input.grupo_id ?? null,
                    data_colheita: dataColheita,
                    quantidade_colhida: quantidade,
                    unidade_id: unidadeId,
                    descricao,
                    visibility: 'private',
                    created_by: creatorId,
                    colhido_por: creatorId, // default; can be changed later
                },
                select: { id: true },
            });

            for (let i = 0; i < imagemIds.length; i++) {
                await tx.colheitaImagem.create({
                    data: {
                        colheita_id: created.id,
                        imagem_id: imagemIds[i],
                        principal: i === 0,
                        created_by: creatorId,
                    },
                });
            }

            return created.id;
        });

        return this.getById(colheitaId, creatorId);
    }

    /** Lente: pessoal = só as do usuário fora de grupo; grupo = as do grupo
     *  (qualquer membro) + as pessoais do usuário (ponte da vinculação). */
    static async listMine(usuarioId: string, grupoId: string | null = null) {
        const colheitas = await prisma.colheita.findMany({
            where: grupoId
                ? { deleted: false, OR: [{ grupo_id: grupoId }, { created_by: usuarioId, grupo_id: null }] }
                : { created_by: usuarioId, grupo_id: null, deleted: false },
            orderBy: { created_at: 'desc' },
            select: this.summarySelect,
        });
        return colheitas.map(this.toSummary);
    }

    /**
     * Active colheitas tied to a specific planta_ou_semente. Two sources:
     *   - colheitas whose plantio belongs to this plant
     *   - standalone colheitas (no plantio) of the same espécie, owned by the
     *     viewer. These represent foraging-style harvests the user manually
     *     associates with the plant via espécie.
     * Non-owners only see plantio-linked colheitas with super_public visibility.
     */
    static async listByPlanta(viewerId: string, plantaId: string) {
        await ResourceAuthService.assertCanView(viewerId, 'planta', plantaId);

        const planta = await prisma.plantaOuSemente.findUnique({
            where: { id: plantaId },
            select: { especie_id: true, created_by: true },
        });
        if (!planta) throw new NotFoundError('Planta');

        const isOwner = planta.created_by === viewerId;

        const orClauses: any[] = [
            // Linked via a plantio of this plant.
            {
                plantio: { planta_ou_semente_id: plantaId },
                ...(isOwner ? {} : { visibility: 'super_public', denuncias: { none: DENUNCIA_ATIVA } }),
            },
        ];
        // Standalone matching espécie — only visible to the owner.
        if (isOwner) {
            orClauses.push({
                plantio_id: null,
                especie_id: planta.especie_id,
                created_by: viewerId,
            });
        }

        const colheitas = await prisma.colheita.findMany({
            where: { deleted: false, OR: orClauses },
            orderBy: [{ data_colheita: 'desc' }, { created_at: 'desc' }],
            select: this.summarySelect,
        });
        return colheitas.map(this.toSummary);
    }

    /** Active colheitas linked to a specific plantio. */
    static async listByPlantio(viewerId: string | null, plantioId: string) {
        await ResourceAuthService.assertCanView(viewerId, 'plantio', plantioId);

        const colheitas = await prisma.colheita.findMany({
            where: {
                plantio_id: plantioId,
                deleted: false,
                // Visitante deslogado (viewerId null) só vê o degrau super_public.
                OR: [
                    ...(viewerId ? [{ created_by: viewerId }] : []),
                    { visibility: 'super_public' as const, denuncias: { none: DENUNCIA_ATIVA } },
                ],
            },
            orderBy: { created_at: 'desc' },
            select: this.summarySelect,
        });
        return colheitas.map(this.toSummary);
    }

    /**
     * Soft-deleted colheitas of a specific plant — owner-only recovery view.
     * Combines plantio-linked and standalone colheitas the same way listByPlanta does.
     */
    static async listDeletedByPlanta(viewerId: string, plantaId: string) {
        await ResourceAuthService.assertCanManage(viewerId, 'planta', plantaId);

        const planta = await prisma.plantaOuSemente.findUnique({
            where: { id: plantaId },
            select: { especie_id: true, created_by: true },
        });
        if (!planta) throw new NotFoundError('Planta');

        const colheitas = await prisma.colheita.findMany({
            where: {
                deleted: true,
                created_by: viewerId,
                OR: [
                    { plantio: { planta_ou_semente_id: plantaId } },
                    { plantio_id: null, especie_id: planta.especie_id },
                ],
            },
            orderBy: [{ deleted_at: 'desc' }, { created_at: 'desc' }],
            select: this.summarySelect,
        });
        return colheitas.map(this.toSummary);
    }

    /** Soft-deleted colheitas linked to a plantio. Owner-only recovery view. */
    static async listDeletedByPlantio(viewerId: string, plantioId: string) {
        await ResourceAuthService.assertCanManage(viewerId, 'plantio', plantioId);
        const colheitas = await prisma.colheita.findMany({
            where: { plantio_id: plantioId, deleted: true, created_by: viewerId },
            orderBy: { deleted_at: 'desc' },
            select: this.summarySelect,
        });
        return colheitas.map(this.toSummary);
    }

    static async listPublic(viewerId: string, limit = 50) {
        const colheitas = await prisma.colheita.findMany({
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
        return colheitas.map(this.toSummary);
    }

    static async getById(colheitaId: string, viewerId: string | null) {
        await ResourceAuthService.assertCanView(viewerId, 'colheita', colheitaId);

        const colheita = await prisma.colheita.findUnique({
            where: { id: colheitaId },
            select: {
                id: true,
                especie_id: true,
                plantio_id: true,
                grupo_id: true,
                data_colheita: true,
                quantidade_colhida: true,
                unidade_id: true,
                descricao: true,
                visibility: true,
                denuncias: { where: DENUNCIA_ATIVA, select: { id: true }, take: 1 },
                created_by: true,
                created_at: true,
                colhido_por: true,
                especie: { select: { id: true, nome_cientifico: true, genero: true, familia: true } },
                plantio: {
                    select: {
                        id: true, data_plantio: true, descricao: true,
                        visibility: true,
                        creator: { select: userProfileSelect },
                        plantio_imagens: {
                            where: { deleted: false },
                            orderBy: [{ principal: 'desc' as const }, { created_at: 'desc' as const }],
                            take: 1,
                            select: { imagem: { select: { imagem_url: true } } },
                        },
                    },
                },
                unidade: { select: { id: true, unidade: true } },
                creator: { select: userProfileSelect },
                public_changes: {
                    orderBy: { public_at: 'desc' },
                    take: 1,
                    select: { public_changer: { select: userProfileSelect } },
                },
                colheita_imagens: {
                    where: { deleted: false },
                    orderBy: [{ principal: 'desc' }, { data_da_imagem: { sort: 'desc', nulls: 'last' } }, { created_at: 'desc' }],
                    take: 1,
                    select: { imagem: { select: { imagem_url: true } } },
                },
            },
        });
        if (!colheita) throw new NotFoundError('Colheita');

        const isOwner = colheita.created_by === viewerId;
        const { colheita_imagens, public_changes, denuncias, ...rest } = colheita;
        return {
            ...rest,
            denounced: (denuncias?.length ?? 0) > 0,
            creator: toUserProfile(rest.creator),
            visibility_creator: toUserProfile(public_changes[0]?.public_changer ?? null),
            plantio: rest.plantio
                ? {
                    id: rest.plantio.id,
                    data_plantio: rest.plantio.data_plantio,
                    descricao: rest.plantio.descricao,
                    visibility: (rest.plantio as any).visibility,
                    imagem_url: (rest.plantio as any).plantio_imagens?.[0]?.imagem?.imagem_url ?? null,
                    creator: toUserProfile((rest.plantio as any).creator),
                }
                : null,
            public: rest.visibility === 'super_public',
            imagem_url: colheita_imagens[0]?.imagem?.imagem_url ?? null,
            is_owner: isOwner,
        };
    }

    /** Link this colheita to a plantio (sets plantio_id and inherits especie). */
    static async linkPlantio(colheitaId: string, userId: string, plantioId: string) {
        await ResourceAuthService.assertCanManage(userId, 'colheita', colheitaId);
        await ResourceAuthService.assertCanManage(userId, 'plantio', plantioId);
        const plantio = await prisma.plantio.findUnique({
            where: { id: plantioId },
            select: { especie_id: true },
        });
        if (!plantio) throw new NotFoundError('Plantio');
        await prisma.colheita.update({
            where: { id: colheitaId },
            data: { plantio_id: plantioId, especie_id: plantio.especie_id },
        });
    }

    /** Remove the link between this colheita and its plantio (sets plantio_id = null). */
    static async unlinkPlantio(colheitaId: string, userId: string) {
        await ResourceAuthService.assertCanManage(userId, 'colheita', colheitaId);
        await prisma.colheita.update({
            where: { id: colheitaId },
            data: { plantio_id: null },
        });
    }

    /** Update just the harvested quantity. Pass null/empty string to clear. */
    static async setQuantidade(colheitaId: string, userId: string, quantidade: number | string | null | undefined) {
        await ResourceAuthService.assertCanManage(userId, 'colheita', colheitaId);
        const value = this.parseQuantity(quantidade);
        await prisma.colheita.update({
            where: { id: colheitaId },
            data: { quantidade_colhida: value },
        });
        return { quantidade_colhida: value };
    }

    /** Update just the unit of measurement. Pass null/'' to clear. */
    static async setUnidade(colheitaId: string, userId: string, unidadeId: string | null | undefined) {
        await ResourceAuthService.assertCanManage(userId, 'colheita', colheitaId);
        const value = await this.resolveUnidadeId(unidadeId);
        await prisma.colheita.update({
            where: { id: colheitaId },
            data: { unidade_id: value },
        });
        return { unidade_id: value };
    }

    static async setVisibility(colheitaId: string, userId: string, visibility: Visibility) {
        if (!isValidVisibility(visibility)) {
            throw new ValidationError('Visibilidade inválida (private | public | super_public)');
        }
        await ResourceAuthService.assertCanManage(userId, 'colheita', colheitaId);

        const current = await prisma.colheita.findUnique({
            where: { id: colheitaId },
            select: { visibility: true },
        });
        if (!current) throw new NotFoundError('Colheita');
        if (current.visibility === visibility) {
            return { visibility, public: visibility === 'super_public' };
        }

        await prisma.$transaction([
            prisma.colheita.update({ where: { id: colheitaId }, data: { visibility } }),
            prisma.colheitaPublic.create({
                data: { colheita_id: colheitaId, visibility, public_by: userId },
            }),
        ]);
        return { visibility, public: visibility === 'super_public' };
    }

    static async setPublic(colheitaId: string, userId: string, isPublic: boolean) {
        return this.setVisibility(colheitaId, userId, visibilityFromBoolean(isPublic));
    }

    static async remove(colheitaId: string, userId: string) {
        await ResourceAuthService.assertCanManage(userId, 'colheita', colheitaId);
        const result = await prisma.colheita.updateMany({
            where: { id: colheitaId, deleted: false },
            data: { deleted: true, deleted_by: userId, deleted_at: new Date() },
        });
        if (result.count === 0) throw new NotFoundError('Colheita');
    }

    static async restore(colheitaId: string, userId: string) {
        const colheita = await prisma.colheita.findUnique({
            where: { id: colheitaId },
            select: { created_by: true, deleted: true },
        });
        if (!colheita || !colheita.deleted) throw new NotFoundError('Colheita');
        if (colheita.created_by !== userId) {
            throw new ForbiddenError('Você não tem permissão para restaurar esta colheita');
        }
        await prisma.colheita.update({
            where: { id: colheitaId },
            data: { deleted: false, deleted_by: null, deleted_at: null },
        });
    }

    private static summarySelect = {
        id: true,
        especie_id: true,
        plantio_id: true,
        grupo_id: true,
        data_colheita: true,
        quantidade_colhida: true,
        unidade_id: true,
        descricao: true,
        visibility: true,
        denuncias: { where: DENUNCIA_ATIVA, select: { id: true }, take: 1 },
        created_by: true,
        created_at: true,
        especie: { select: { id: true, nome_cientifico: true, nomes_populares: { orderBy: { created_at: 'asc' as const }, take: 1, select: { nome_popular: true } } } },
        plantio: { select: { id: true, data_plantio: true, descricao: true } },
        unidade: { select: { id: true, unidade: true } },
        creator: { select: userProfileSelect },
        colheita_imagens: {
            where: { deleted: false },
            orderBy: [{ principal: 'desc' as const }, { created_at: 'desc' as const }],
            take: 1,
            select: { imagem: { select: { imagem_url: true } } },
        },
    };

    private static toSummary = (c: any) => ({
        id: c.id,
        especie_id: c.especie_id,
        plantio_id: c.plantio_id,
        grupo_id: c.grupo_id,
        data_colheita: c.data_colheita,
        quantidade_colhida: c.quantidade_colhida,
        unidade_id: c.unidade_id ?? null,
        descricao: c.descricao,
        visibility: c.visibility,
        public: c.visibility === 'super_public',
        denounced: (c.denuncias?.length ?? 0) > 0,
        created_by: c.created_by,
        created_at: c.created_at,
        especie: c.especie,
        plantio: c.plantio ? {
            id: c.plantio.id,
            data_plantio: c.plantio.data_plantio,
            descricao: c.plantio.descricao,
        } : null,
        unidade: c.unidade ? { id: c.unidade.id, unidade: c.unidade.unidade } : null,
        creator: toUserProfile(c.creator),
        imagem_url: c.colheita_imagens[0]?.imagem?.imagem_url ?? null,
    });
}
