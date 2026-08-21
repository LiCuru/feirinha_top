import { prisma } from '../../prismaClient';
import { ValidationError, NotFoundError, ForbiddenError } from '../../middleware/errorHandler';
import { ResourceAuthService } from '../auth/resourceAuthService';
import { DENUNCIA_ATIVA } from '../social/denunciaService';
import { Visibility, isValidVisibility, visibilityFromBoolean } from '../social/socialGraphService';
import { userProfileSelect, toUserProfile } from '../user/userProfileSelect';

// Canonical tipo suggestions the UI offers ('fabricacao'/'pintura' included);
// tipo is free-form now — any label up to 30 chars (VARCHAR(30)) is accepted,
// so this list documents the built-in options rather than gating input.
const TIPOS = ['extracao', 'fermentacao', 'secagem', 'limpeza', 'tratamento', 'armazenamento', 'fabricacao', 'pintura', 'outro'] as const;

interface CreateProcessamentoInput {
    /** Optional: link to a specific colheita. If provided, especie is inherited. */
    colheita_id?: string;
    /** Optional: link to a produto artesanal (alternative to colheita; no especie). */
    produto_artesanal_id?: string;
    /** Optional: existing especie_id (used when not linking to a colheita). */
    especie_id?: string;
    /** Optional: scientific name; espécie is search-or-created. */
    especie_nome_cientifico?: string;
    grupo_id?: string | null;
    tipo?: string | null;
    data_processamento?: string | null;
    taxa_germinacao?: number | string | null;
    lote?: string | null;
    descricao?: string | null;
    /** Optional (single): imagem_id of an already-uploaded image. */
    imagem_id?: string;
    /** Optional (multi): imagem_ids to attach. First is set as principal. */
    imagem_ids?: string[];
}

/**
 * Processamento CRUD. Mirrors ColheitaService — privacy-first per LGPD,
 * soft-delete, 3-tier visibility (private | public | super_public). The parent
 * record is a colheita (the harvest these seeds came from).
 */
export class ProcessamentoService {
    private static async resolveEspecieId(
        creatorId: string,
        input: CreateProcessamentoInput,
    ): Promise<string | null> {
        // Produto artesanal has no species — just authorize the parent and skip
        // espécie resolution entirely.
        if (input.produto_artesanal_id) {
            await ResourceAuthService.assertCanManage(creatorId, 'produto_artesanal', input.produto_artesanal_id);
            return null;
        }
        // Inherit from a linked colheita when present.
        if (input.colheita_id) {
            await ResourceAuthService.assertCanManage(creatorId, 'colheita', input.colheita_id);
            const colheita = await prisma.colheita.findUnique({
                where: { id: input.colheita_id },
                select: { especie_id: true },
            });
            if (!colheita) throw new NotFoundError('Colheita');
            return colheita.especie_id;
        }
        if (input.especie_id) {
            const found = await prisma.especie.findUnique({ where: { id: input.especie_id }, select: { id: true } });
            if (!found) throw new NotFoundError('Espécie');
            return found.id;
        }
        const nome = (input.especie_nome_cientifico ?? '').trim();
        if (!nome) return null; // especie_id is nullable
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
        if (Number.isNaN(parsed.getTime())) throw new ValidationError('data_processamento inválida');
        return parsed;
    }

    private static parseTipo(t: string | null | undefined): string | null {
        if (t == null) return null;
        const trimmed = String(t).trim();
        if (!trimmed) return null;
        if (trimmed.length > 30) {
            throw new ValidationError('tipo muito longo (máximo 30 caracteres)');
        }
        return trimmed;
    }

    private static parseLote(l: string | null | undefined): string | null {
        if (l == null) return null;
        const trimmed = String(l).trim();
        if (!trimmed) return null;
        if (trimmed.length > 120) throw new ValidationError('Lote muito longo (máximo 120 caracteres)');
        return trimmed;
    }

    private static parseTaxa(q: number | string | null | undefined): number | null {
        if (q == null || q === '') return null;
        const n = typeof q === 'string' ? Number(q) : q;
        if (!Number.isFinite(n)) throw new ValidationError('taxa_germinacao inválida');
        if (n < 0 || n > 100) throw new ValidationError('taxa_germinacao deve estar entre 0 e 100');
        return n;
    }

    static async create(creatorId: string, input: CreateProcessamentoInput) {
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

        const especieId = await this.resolveEspecieId(creatorId, input);
        const dataProc  = this.parseDate(input.data_processamento);
        const descricao = this.normalizeDescricao(input.descricao);
        const tipo      = this.parseTipo(input.tipo);
        const taxa      = this.parseTaxa(input.taxa_germinacao);
        const lote      = this.parseLote(input.lote);

        const processamentoId = await prisma.$transaction(async (tx) => {
            const created = await tx.processamento.create({
                data: {
                    especie_id: especieId,
                    colheita_id: input.colheita_id ?? null,
                    produto_artesanal_id: input.produto_artesanal_id ?? null,
                    grupo_id: input.grupo_id ?? null,
                    tipo,
                    data_processamento: dataProc,
                    taxa_germinacao: taxa,
                    lote,
                    descricao,
                    visibility: 'private',
                    created_by: creatorId,
                },
                select: { id: true },
            });

            for (let i = 0; i < imagemIds.length; i++) {
                await tx.processamentoImagem.create({
                    data: {
                        processamento_id: created.id,
                        imagem_id: imagemIds[i],
                        principal: i === 0,
                        created_by: creatorId,
                    },
                });
            }

            return created.id;
        });

        return this.getById(processamentoId, creatorId);
    }

    /** Lente: pessoal = só os do usuário fora de grupo; grupo = os do grupo
     *  (qualquer membro) + os pessoais do usuário (ponte da vinculação). */
    static async listMine(usuarioId: string, grupoId: string | null = null) {
        const rows = await prisma.processamento.findMany({
            where: grupoId
                ? { deleted: false, OR: [{ grupo_id: grupoId }, { created_by: usuarioId, grupo_id: null }] }
                : { created_by: usuarioId, grupo_id: null, deleted: false },
            orderBy: { created_at: 'desc' },
            select: this.summarySelect,
        });
        return rows.map(this.toSummary);
    }

    /** Active processamentos linked to a specific colheita. */
    static async listByColheita(viewerId: string | null, colheitaId: string) {
        await ResourceAuthService.assertCanView(viewerId, 'colheita', colheitaId);

        const rows = await prisma.processamento.findMany({
            where: {
                colheita_id: colheitaId,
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
        return rows.map(this.toSummary);
    }

    /** Active processamentos linked to a specific produto artesanal. */
    static async listByProdutoArtesanal(viewerId: string, produtoId: string) {
        await ResourceAuthService.assertCanView(viewerId, 'produto_artesanal', produtoId);

        const rows = await prisma.processamento.findMany({
            where: {
                produto_artesanal_id: produtoId,
                deleted: false,
                OR: [
                    { created_by: viewerId },
                    { visibility: 'super_public', denuncias: { none: DENUNCIA_ATIVA } },
                ],
            },
            orderBy: { created_at: 'desc' },
            select: this.summarySelect,
        });
        return rows.map(this.toSummary);
    }

    /** Soft-deleted processamentos of a produto artesanal. Owner-only recovery view. */
    static async listDeletedByProdutoArtesanal(viewerId: string, produtoId: string) {
        await ResourceAuthService.assertCanManage(viewerId, 'produto_artesanal', produtoId);
        const rows = await prisma.processamento.findMany({
            where: { produto_artesanal_id: produtoId, deleted: true, created_by: viewerId },
            orderBy: { deleted_at: 'desc' },
            select: this.summarySelect,
        });
        return rows.map(this.toSummary);
    }

    /**
     * Active processamentos belonging to a planta — i.e. processamentos whose
     * colheita is one of the plant's (linked via plantio, or a standalone
     * colheita of the same espécie owned by the viewer), plus owner-only
     * standalone processamentos of the same espécie. Mirrors
     * ColheitaService.listByPlanta, one relation level deeper.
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
            {
                colheita: { plantio: { planta_ou_semente_id: plantaId } },
                ...(isOwner ? {} : { visibility: 'super_public', denuncias: { none: DENUNCIA_ATIVA } }),
            },
        ];
        if (isOwner) {
            orClauses.push({ colheita: { plantio_id: null, especie_id: planta.especie_id, created_by: viewerId } });
            orClauses.push({ colheita_id: null, especie_id: planta.especie_id, created_by: viewerId });
        }

        const rows = await prisma.processamento.findMany({
            where: { deleted: false, OR: orClauses },
            orderBy: [{ data_processamento: 'desc' }, { created_at: 'desc' }],
            select: this.summarySelect,
        });
        return rows.map(this.toSummary);
    }

    /** Soft-deleted processamentos of a planta. Owner-only recovery view. */
    static async listDeletedByPlanta(viewerId: string, plantaId: string) {
        await ResourceAuthService.assertCanManage(viewerId, 'planta', plantaId);

        const planta = await prisma.plantaOuSemente.findUnique({
            where: { id: plantaId },
            select: { especie_id: true },
        });
        if (!planta) throw new NotFoundError('Planta');

        const rows = await prisma.processamento.findMany({
            where: {
                deleted: true,
                created_by: viewerId,
                OR: [
                    { colheita: { plantio: { planta_ou_semente_id: plantaId } } },
                    { colheita: { plantio_id: null, especie_id: planta.especie_id } },
                    { colheita_id: null, especie_id: planta.especie_id },
                ],
            },
            orderBy: [{ deleted_at: 'desc' }, { created_at: 'desc' }],
            select: this.summarySelect,
        });
        return rows.map(this.toSummary);
    }

    /** Soft-deleted processamentos linked to a colheita. Owner-only recovery view. */
    static async listDeletedByColheita(viewerId: string, colheitaId: string) {
        await ResourceAuthService.assertCanManage(viewerId, 'colheita', colheitaId);
        const rows = await prisma.processamento.findMany({
            where: { colheita_id: colheitaId, deleted: true, created_by: viewerId },
            orderBy: { deleted_at: 'desc' },
            select: this.summarySelect,
        });
        return rows.map(this.toSummary);
    }

    static async listPublic(viewerId: string, limit = 50) {
        const rows = await prisma.processamento.findMany({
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
        return rows.map(this.toSummary);
    }

    static async getById(processamentoId: string, viewerId: string | null) {
        await ResourceAuthService.assertCanView(viewerId, 'processamento', processamentoId);

        const proc = await prisma.processamento.findUnique({
            where: { id: processamentoId },
            select: {
                id: true,
                especie_id: true,
                colheita_id: true,
                produto_artesanal_id: true,
                grupo_id: true,
                tipo: true,
                data_processamento: true,
                taxa_germinacao: true,
                lote: true,
                descricao: true,
                visibility: true,
                denuncias: { where: DENUNCIA_ATIVA, select: { id: true }, take: 1 },
                created_by: true,
                created_at: true,
                especie: { select: { id: true, nome_cientifico: true, genero: true, familia: true } },
                colheita: {
                    select: {
                        id: true, data_colheita: true, descricao: true,
                        visibility: true,
                        creator: { select: userProfileSelect },
                        colheita_imagens: {
                            where: { deleted: false },
                            orderBy: [{ principal: 'desc' as const }, { created_at: 'desc' as const }],
                            take: 1,
                            select: { imagem: { select: { imagem_url: true } } },
                        },
                    },
                },
                creator: { select: userProfileSelect },
                public_changes: {
                    orderBy: { public_at: 'desc' },
                    take: 1,
                    select: { public_changer: { select: userProfileSelect } },
                },
                processamento_imagens: {
                    where: { deleted: false },
                    orderBy: [{ principal: 'desc' }, { data_da_imagem: { sort: 'desc', nulls: 'last' } }, { created_at: 'desc' }],
                    take: 1,
                    select: { imagem: { select: { imagem_url: true } } },
                },
            },
        });
        if (!proc) throw new NotFoundError('Processamento');

        const isOwner = proc.created_by === viewerId;
        const { processamento_imagens, public_changes, denuncias, ...rest } = proc;
        return {
            ...rest,
            denounced: (denuncias?.length ?? 0) > 0,
            creator: toUserProfile(rest.creator),
            visibility_creator: toUserProfile(public_changes[0]?.public_changer ?? null),
            colheita: rest.colheita
                ? {
                    id: rest.colheita.id,
                    data_colheita: rest.colheita.data_colheita,
                    descricao: rest.colheita.descricao,
                    visibility: (rest.colheita as any).visibility,
                    imagem_url: (rest.colheita as any).colheita_imagens?.[0]?.imagem?.imagem_url ?? null,
                    creator: toUserProfile((rest.colheita as any).creator),
                }
                : null,
            public: rest.visibility === 'super_public',
            imagem_url: processamento_imagens[0]?.imagem?.imagem_url ?? null,
            is_owner: isOwner,
        };
    }

    /** Link this processamento to a colheita (sets colheita_id and inherits especie). */
    static async linkColheita(processamentoId: string, userId: string, colheitaId: string) {
        await ResourceAuthService.assertCanManage(userId, 'processamento', processamentoId);
        await ResourceAuthService.assertCanManage(userId, 'colheita', colheitaId);
        const colheita = await prisma.colheita.findUnique({
            where: { id: colheitaId },
            select: { especie_id: true },
        });
        if (!colheita) throw new NotFoundError('Colheita');
        await prisma.processamento.update({
            where: { id: processamentoId },
            data: { colheita_id: colheitaId, especie_id: colheita.especie_id },
        });
    }

    /** Remove the link between this processamento and its colheita. */
    static async unlinkColheita(processamentoId: string, userId: string) {
        await ResourceAuthService.assertCanManage(userId, 'processamento', processamentoId);
        await prisma.processamento.update({
            where: { id: processamentoId },
            data: { colheita_id: null },
        });
    }

    /** Link this processamento to a produto artesanal (sets produto_artesanal_id). */
    static async linkProdutoArtesanal(processamentoId: string, userId: string, produtoId: string) {
        await ResourceAuthService.assertCanManage(userId, 'processamento', processamentoId);
        await ResourceAuthService.assertCanManage(userId, 'produto_artesanal', produtoId);
        await prisma.processamento.update({
            where: { id: processamentoId },
            data: { produto_artesanal_id: produtoId },
        });
    }

    /** Remove the link between this processamento and its produto artesanal. */
    static async unlinkProdutoArtesanal(processamentoId: string, userId: string) {
        await ResourceAuthService.assertCanManage(userId, 'processamento', processamentoId);
        await prisma.processamento.update({
            where: { id: processamentoId },
            data: { produto_artesanal_id: null },
        });
    }

    /** Update just the germination rate. Pass null/'' to clear. */
    static async setTaxaGerminacao(processamentoId: string, userId: string, taxa: number | string | null | undefined) {
        await ResourceAuthService.assertCanManage(userId, 'processamento', processamentoId);
        const value = this.parseTaxa(taxa);
        await prisma.processamento.update({
            where: { id: processamentoId },
            data: { taxa_germinacao: value },
        });
        return { taxa_germinacao: value };
    }

    /** Update just the lote. Pass null/'' to clear. */
    static async setLote(processamentoId: string, userId: string, lote: string | null | undefined) {
        await ResourceAuthService.assertCanManage(userId, 'processamento', processamentoId);
        const value = this.parseLote(lote);
        await prisma.processamento.update({
            where: { id: processamentoId },
            data: { lote: value },
        });
        return { lote: value };
    }

    static async setVisibility(processamentoId: string, userId: string, visibility: Visibility) {
        if (!isValidVisibility(visibility)) {
            throw new ValidationError('Visibilidade inválida (private | public | super_public)');
        }
        await ResourceAuthService.assertCanManage(userId, 'processamento', processamentoId);

        const current = await prisma.processamento.findUnique({
            where: { id: processamentoId },
            select: { visibility: true },
        });
        if (!current) throw new NotFoundError('Processamento');
        if (current.visibility === visibility) {
            return { visibility, public: visibility === 'super_public' };
        }

        await prisma.$transaction([
            prisma.processamento.update({ where: { id: processamentoId }, data: { visibility } }),
            prisma.processamentoPublic.create({
                data: { processamento_id: processamentoId, visibility, public_by: userId },
            }),
        ]);
        return { visibility, public: visibility === 'super_public' };
    }

    static async setPublic(processamentoId: string, userId: string, isPublic: boolean) {
        return this.setVisibility(processamentoId, userId, visibilityFromBoolean(isPublic));
    }

    static async remove(processamentoId: string, userId: string) {
        await ResourceAuthService.assertCanManage(userId, 'processamento', processamentoId);
        const result = await prisma.processamento.updateMany({
            where: { id: processamentoId, deleted: false },
            data: { deleted: true, deleted_by: userId, deleted_at: new Date() },
        });
        if (result.count === 0) throw new NotFoundError('Processamento');
    }

    static async restore(processamentoId: string, userId: string) {
        const proc = await prisma.processamento.findUnique({
            where: { id: processamentoId },
            select: { created_by: true, deleted: true },
        });
        if (!proc || !proc.deleted) throw new NotFoundError('Processamento');
        if (proc.created_by !== userId) {
            throw new ForbiddenError('Você não tem permissão para restaurar este processamento');
        }
        await prisma.processamento.update({
            where: { id: processamentoId },
            data: { deleted: false, deleted_by: null, deleted_at: null },
        });
    }

    private static summarySelect = {
        id: true,
        especie_id: true,
        colheita_id: true,
        produto_artesanal_id: true,
        grupo_id: true,
        tipo: true,
        data_processamento: true,
        taxa_germinacao: true,
        lote: true,
        descricao: true,
        visibility: true,
        denuncias: { where: DENUNCIA_ATIVA, select: { id: true }, take: 1 },
        created_by: true,
        created_at: true,
        especie: { select: { id: true, nome_cientifico: true, nomes_populares: { orderBy: { created_at: 'asc' as const }, take: 1, select: { nome_popular: true } } } },
        colheita: { select: { id: true, data_colheita: true, descricao: true } },
        // Nome mais recente do produto artesanal (histórico append-only) — usado
        // como rótulo nas fabricações, que não têm espécie.
        produto_artesanal: { select: { id: true, produto_nomes: { orderBy: { created_at: 'desc' as const }, take: 1, select: { nome: true } } } },
        creator: { select: userProfileSelect },
        processamento_imagens: {
            where: { deleted: false },
            orderBy: [{ principal: 'desc' as const }, { created_at: 'desc' as const }],
            take: 1,
            select: { imagem: { select: { imagem_url: true } } },
        },
    };

    private static toSummary = (p: any) => ({
        id: p.id,
        especie_id: p.especie_id,
        colheita_id: p.colheita_id,
        produto_artesanal_id: p.produto_artesanal_id,
        grupo_id: p.grupo_id,
        tipo: p.tipo,
        data_processamento: p.data_processamento,
        taxa_germinacao: p.taxa_germinacao,
        lote: p.lote,
        descricao: p.descricao,
        visibility: p.visibility,
        public: p.visibility === 'super_public',
        denounced: (p.denuncias?.length ?? 0) > 0,
        created_by: p.created_by,
        created_at: p.created_at,
        especie: p.especie,
        colheita: p.colheita ? {
            id: p.colheita.id,
            data_colheita: p.colheita.data_colheita,
            descricao: p.colheita.descricao,
        } : null,
        produto_artesanal: p.produto_artesanal ? {
            id: p.produto_artesanal.id,
            nome: p.produto_artesanal.produto_nomes?.[0]?.nome ?? null,
        } : null,
        creator: toUserProfile(p.creator),
        imagem_url: p.processamento_imagens[0]?.imagem?.imagem_url ?? null,
    });
}
