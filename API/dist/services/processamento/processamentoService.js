"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.ProcessamentoService = void 0;
const prismaClient_1 = require("../../prismaClient");
const errorHandler_1 = require("../../middleware/errorHandler");
const resourceAuthService_1 = require("../auth/resourceAuthService");
const denunciaService_1 = require("../social/denunciaService");
const socialGraphService_1 = require("../social/socialGraphService");
const userProfileSelect_1 = require("../user/userProfileSelect");
// Canonical tipo suggestions the UI offers ('fabricacao'/'pintura' included);
// tipo is free-form now — any label up to 30 chars (VARCHAR(30)) is accepted,
// so this list documents the built-in options rather than gating input.
const TIPOS = ['extracao', 'fermentacao', 'secagem', 'limpeza', 'tratamento', 'armazenamento', 'fabricacao', 'pintura', 'outro'];
/**
 * Processamento CRUD. Mirrors ColheitaService — privacy-first per LGPD,
 * soft-delete, 3-tier visibility (private | public | super_public). The parent
 * record is a colheita (the harvest these seeds came from).
 */
class ProcessamentoService {
    static async resolveEspecieId(creatorId, input) {
        // Produto artesanal has no species — just authorize the parent and skip
        // espécie resolution entirely.
        if (input.produto_artesanal_id) {
            await resourceAuthService_1.ResourceAuthService.assertCanManage(creatorId, 'produto_artesanal', input.produto_artesanal_id);
            return null;
        }
        // Inherit from a linked colheita when present.
        if (input.colheita_id) {
            await resourceAuthService_1.ResourceAuthService.assertCanManage(creatorId, 'colheita', input.colheita_id);
            const colheita = await prismaClient_1.prisma.colheita.findUnique({
                where: { id: input.colheita_id },
                select: { especie_id: true },
            });
            if (!colheita)
                throw new errorHandler_1.NotFoundError('Colheita');
            return colheita.especie_id;
        }
        if (input.especie_id) {
            const found = await prismaClient_1.prisma.especie.findUnique({ where: { id: input.especie_id }, select: { id: true } });
            if (!found)
                throw new errorHandler_1.NotFoundError('Espécie');
            return found.id;
        }
        const nome = (input.especie_nome_cientifico ?? '').trim();
        if (!nome)
            return null; // especie_id is nullable
        if (nome.length > 255)
            throw new errorHandler_1.ValidationError('Nome científico muito longo (máximo 255 caracteres)');
        const existing = await prismaClient_1.prisma.especie.findFirst({
            where: { nome_cientifico: { equals: nome, mode: 'insensitive' } },
            select: { id: true },
        });
        if (existing)
            return existing.id;
        const created = await prismaClient_1.prisma.especie.create({
            data: { nome_cientifico: nome },
            select: { id: true },
        });
        return created.id;
    }
    static normalizeDescricao(d) {
        if (d == null)
            return null;
        const trimmed = d.trim();
        if (!trimmed)
            return null;
        if (trimmed.length > 5000)
            throw new errorHandler_1.ValidationError('Descrição muito longa (máximo 5000 caracteres)');
        return trimmed;
    }
    static parseDate(d) {
        if (!d)
            return null;
        const trimmed = d.trim();
        if (!trimmed)
            return null;
        const parsed = new Date(trimmed);
        if (Number.isNaN(parsed.getTime()))
            throw new errorHandler_1.ValidationError('data_processamento inválida');
        return parsed;
    }
    static parseTipo(t) {
        if (t == null)
            return null;
        const trimmed = String(t).trim();
        if (!trimmed)
            return null;
        if (trimmed.length > 30) {
            throw new errorHandler_1.ValidationError('tipo muito longo (máximo 30 caracteres)');
        }
        return trimmed;
    }
    static parseLote(l) {
        if (l == null)
            return null;
        const trimmed = String(l).trim();
        if (!trimmed)
            return null;
        if (trimmed.length > 120)
            throw new errorHandler_1.ValidationError('Lote muito longo (máximo 120 caracteres)');
        return trimmed;
    }
    static parseTaxa(q) {
        if (q == null || q === '')
            return null;
        const n = typeof q === 'string' ? Number(q) : q;
        if (!Number.isFinite(n))
            throw new errorHandler_1.ValidationError('taxa_germinacao inválida');
        if (n < 0 || n > 100)
            throw new errorHandler_1.ValidationError('taxa_germinacao deve estar entre 0 e 100');
        return n;
    }
    static async create(creatorId, input) {
        const imagemIds = (input.imagem_ids?.length
            ? input.imagem_ids
            : input.imagem_id
                ? [input.imagem_id]
                : []).filter((id) => typeof id === 'string' && id.length > 0);
        if (imagemIds.length > 0) {
            const imgs = await prismaClient_1.prisma.imagem.findMany({
                where: { id: { in: imagemIds } },
                select: { id: true, uploaded_by: true, deleted: true },
            });
            if (imgs.length !== imagemIds.length)
                throw new errorHandler_1.NotFoundError('Imagem');
            for (const img of imgs) {
                if (img.deleted)
                    throw new errorHandler_1.NotFoundError('Imagem');
                if (img.uploaded_by !== creatorId) {
                    throw new errorHandler_1.ValidationError('Você só pode usar imagens que você mesmo enviou');
                }
            }
        }
        const especieId = await this.resolveEspecieId(creatorId, input);
        const dataProc = this.parseDate(input.data_processamento);
        const descricao = this.normalizeDescricao(input.descricao);
        const tipo = this.parseTipo(input.tipo);
        const taxa = this.parseTaxa(input.taxa_germinacao);
        const lote = this.parseLote(input.lote);
        const processamentoId = await prismaClient_1.prisma.$transaction(async (tx) => {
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
    static async listMine(usuarioId, grupoId = null) {
        const rows = await prismaClient_1.prisma.processamento.findMany({
            where: grupoId
                ? { deleted: false, OR: [{ grupo_id: grupoId }, { created_by: usuarioId, grupo_id: null }] }
                : { created_by: usuarioId, grupo_id: null, deleted: false },
            orderBy: { created_at: 'desc' },
            select: this.summarySelect,
        });
        return rows.map(this.toSummary);
    }
    /** Active processamentos linked to a specific colheita. */
    static async listByColheita(viewerId, colheitaId) {
        await resourceAuthService_1.ResourceAuthService.assertCanView(viewerId, 'colheita', colheitaId);
        const rows = await prismaClient_1.prisma.processamento.findMany({
            where: {
                colheita_id: colheitaId,
                deleted: false,
                // Visitante deslogado (viewerId null) só vê o degrau super_public.
                OR: [
                    ...(viewerId ? [{ created_by: viewerId }] : []),
                    { visibility: 'super_public', denuncias: { none: denunciaService_1.DENUNCIA_ATIVA } },
                ],
            },
            orderBy: { created_at: 'desc' },
            select: this.summarySelect,
        });
        return rows.map(this.toSummary);
    }
    /** Active processamentos linked to a specific produto artesanal. */
    static async listByProdutoArtesanal(viewerId, produtoId) {
        await resourceAuthService_1.ResourceAuthService.assertCanView(viewerId, 'produto_artesanal', produtoId);
        const rows = await prismaClient_1.prisma.processamento.findMany({
            where: {
                produto_artesanal_id: produtoId,
                deleted: false,
                OR: [
                    { created_by: viewerId },
                    { visibility: 'super_public', denuncias: { none: denunciaService_1.DENUNCIA_ATIVA } },
                ],
            },
            orderBy: { created_at: 'desc' },
            select: this.summarySelect,
        });
        return rows.map(this.toSummary);
    }
    /** Soft-deleted processamentos of a produto artesanal. Owner-only recovery view. */
    static async listDeletedByProdutoArtesanal(viewerId, produtoId) {
        await resourceAuthService_1.ResourceAuthService.assertCanManage(viewerId, 'produto_artesanal', produtoId);
        const rows = await prismaClient_1.prisma.processamento.findMany({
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
    static async listByPlanta(viewerId, plantaId) {
        await resourceAuthService_1.ResourceAuthService.assertCanView(viewerId, 'planta', plantaId);
        const planta = await prismaClient_1.prisma.plantaOuSemente.findUnique({
            where: { id: plantaId },
            select: { especie_id: true, created_by: true },
        });
        if (!planta)
            throw new errorHandler_1.NotFoundError('Planta');
        const isOwner = planta.created_by === viewerId;
        const orClauses = [
            {
                colheita: { plantio: { planta_ou_semente_id: plantaId } },
                ...(isOwner ? {} : { visibility: 'super_public', denuncias: { none: denunciaService_1.DENUNCIA_ATIVA } }),
            },
        ];
        if (isOwner) {
            orClauses.push({ colheita: { plantio_id: null, especie_id: planta.especie_id, created_by: viewerId } });
            orClauses.push({ colheita_id: null, especie_id: planta.especie_id, created_by: viewerId });
        }
        const rows = await prismaClient_1.prisma.processamento.findMany({
            where: { deleted: false, OR: orClauses },
            orderBy: [{ data_processamento: 'desc' }, { created_at: 'desc' }],
            select: this.summarySelect,
        });
        return rows.map(this.toSummary);
    }
    /** Soft-deleted processamentos of a planta. Owner-only recovery view. */
    static async listDeletedByPlanta(viewerId, plantaId) {
        await resourceAuthService_1.ResourceAuthService.assertCanManage(viewerId, 'planta', plantaId);
        const planta = await prismaClient_1.prisma.plantaOuSemente.findUnique({
            where: { id: plantaId },
            select: { especie_id: true },
        });
        if (!planta)
            throw new errorHandler_1.NotFoundError('Planta');
        const rows = await prismaClient_1.prisma.processamento.findMany({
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
    static async listDeletedByColheita(viewerId, colheitaId) {
        await resourceAuthService_1.ResourceAuthService.assertCanManage(viewerId, 'colheita', colheitaId);
        const rows = await prismaClient_1.prisma.processamento.findMany({
            where: { colheita_id: colheitaId, deleted: true, created_by: viewerId },
            orderBy: { deleted_at: 'desc' },
            select: this.summarySelect,
        });
        return rows.map(this.toSummary);
    }
    static async listPublic(viewerId, limit = 50) {
        const rows = await prismaClient_1.prisma.processamento.findMany({
            where: {
                visibility: 'super_public',
                denuncias: { none: denunciaService_1.DENUNCIA_ATIVA },
                deleted: false,
                created_by: { not: viewerId },
            },
            orderBy: { created_at: 'desc' },
            take: Math.min(Math.max(limit, 1), 100),
            select: this.summarySelect,
        });
        return rows.map(this.toSummary);
    }
    static async getById(processamentoId, viewerId) {
        await resourceAuthService_1.ResourceAuthService.assertCanView(viewerId, 'processamento', processamentoId);
        const proc = await prismaClient_1.prisma.processamento.findUnique({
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
                denuncias: { where: denunciaService_1.DENUNCIA_ATIVA, select: { id: true }, take: 1 },
                created_by: true,
                created_at: true,
                especie: { select: { id: true, nome_cientifico: true, genero: true, familia: true } },
                colheita: {
                    select: {
                        id: true, data_colheita: true, descricao: true,
                        visibility: true,
                        creator: { select: userProfileSelect_1.userProfileSelect },
                        colheita_imagens: {
                            where: { deleted: false },
                            orderBy: [{ principal: 'desc' }, { created_at: 'desc' }],
                            take: 1,
                            select: { imagem: { select: { imagem_url: true } } },
                        },
                    },
                },
                creator: { select: userProfileSelect_1.userProfileSelect },
                public_changes: {
                    orderBy: { public_at: 'desc' },
                    take: 1,
                    select: { public_changer: { select: userProfileSelect_1.userProfileSelect } },
                },
                processamento_imagens: {
                    where: { deleted: false },
                    orderBy: [{ principal: 'desc' }, { data_da_imagem: { sort: 'desc', nulls: 'last' } }, { created_at: 'desc' }],
                    take: 1,
                    select: { imagem: { select: { imagem_url: true } } },
                },
            },
        });
        if (!proc)
            throw new errorHandler_1.NotFoundError('Processamento');
        const isOwner = proc.created_by === viewerId;
        const { processamento_imagens, public_changes, denuncias, ...rest } = proc;
        return {
            ...rest,
            denounced: (denuncias?.length ?? 0) > 0,
            creator: (0, userProfileSelect_1.toUserProfile)(rest.creator),
            visibility_creator: (0, userProfileSelect_1.toUserProfile)(public_changes[0]?.public_changer ?? null),
            colheita: rest.colheita
                ? {
                    id: rest.colheita.id,
                    data_colheita: rest.colheita.data_colheita,
                    descricao: rest.colheita.descricao,
                    visibility: rest.colheita.visibility,
                    imagem_url: rest.colheita.colheita_imagens?.[0]?.imagem?.imagem_url ?? null,
                    creator: (0, userProfileSelect_1.toUserProfile)(rest.colheita.creator),
                }
                : null,
            public: rest.visibility === 'super_public',
            imagem_url: processamento_imagens[0]?.imagem?.imagem_url ?? null,
            is_owner: isOwner,
        };
    }
    /** Link this processamento to a colheita (sets colheita_id and inherits especie). */
    static async linkColheita(processamentoId, userId, colheitaId) {
        await resourceAuthService_1.ResourceAuthService.assertCanManage(userId, 'processamento', processamentoId);
        await resourceAuthService_1.ResourceAuthService.assertCanManage(userId, 'colheita', colheitaId);
        const colheita = await prismaClient_1.prisma.colheita.findUnique({
            where: { id: colheitaId },
            select: { especie_id: true },
        });
        if (!colheita)
            throw new errorHandler_1.NotFoundError('Colheita');
        await prismaClient_1.prisma.processamento.update({
            where: { id: processamentoId },
            data: { colheita_id: colheitaId, especie_id: colheita.especie_id },
        });
    }
    /** Remove the link between this processamento and its colheita. */
    static async unlinkColheita(processamentoId, userId) {
        await resourceAuthService_1.ResourceAuthService.assertCanManage(userId, 'processamento', processamentoId);
        await prismaClient_1.prisma.processamento.update({
            where: { id: processamentoId },
            data: { colheita_id: null },
        });
    }
    /** Link this processamento to a produto artesanal (sets produto_artesanal_id). */
    static async linkProdutoArtesanal(processamentoId, userId, produtoId) {
        await resourceAuthService_1.ResourceAuthService.assertCanManage(userId, 'processamento', processamentoId);
        await resourceAuthService_1.ResourceAuthService.assertCanManage(userId, 'produto_artesanal', produtoId);
        await prismaClient_1.prisma.processamento.update({
            where: { id: processamentoId },
            data: { produto_artesanal_id: produtoId },
        });
    }
    /** Remove the link between this processamento and its produto artesanal. */
    static async unlinkProdutoArtesanal(processamentoId, userId) {
        await resourceAuthService_1.ResourceAuthService.assertCanManage(userId, 'processamento', processamentoId);
        await prismaClient_1.prisma.processamento.update({
            where: { id: processamentoId },
            data: { produto_artesanal_id: null },
        });
    }
    /** Update just the germination rate. Pass null/'' to clear. */
    static async setTaxaGerminacao(processamentoId, userId, taxa) {
        await resourceAuthService_1.ResourceAuthService.assertCanManage(userId, 'processamento', processamentoId);
        const value = this.parseTaxa(taxa);
        await prismaClient_1.prisma.processamento.update({
            where: { id: processamentoId },
            data: { taxa_germinacao: value },
        });
        return { taxa_germinacao: value };
    }
    /** Update just the lote. Pass null/'' to clear. */
    static async setLote(processamentoId, userId, lote) {
        await resourceAuthService_1.ResourceAuthService.assertCanManage(userId, 'processamento', processamentoId);
        const value = this.parseLote(lote);
        await prismaClient_1.prisma.processamento.update({
            where: { id: processamentoId },
            data: { lote: value },
        });
        return { lote: value };
    }
    static async setVisibility(processamentoId, userId, visibility) {
        if (!(0, socialGraphService_1.isValidVisibility)(visibility)) {
            throw new errorHandler_1.ValidationError('Visibilidade inválida (private | public | super_public)');
        }
        await resourceAuthService_1.ResourceAuthService.assertCanManage(userId, 'processamento', processamentoId);
        const current = await prismaClient_1.prisma.processamento.findUnique({
            where: { id: processamentoId },
            select: { visibility: true },
        });
        if (!current)
            throw new errorHandler_1.NotFoundError('Processamento');
        if (current.visibility === visibility) {
            return { visibility, public: visibility === 'super_public' };
        }
        await prismaClient_1.prisma.$transaction([
            prismaClient_1.prisma.processamento.update({ where: { id: processamentoId }, data: { visibility } }),
            prismaClient_1.prisma.processamentoPublic.create({
                data: { processamento_id: processamentoId, visibility, public_by: userId },
            }),
        ]);
        return { visibility, public: visibility === 'super_public' };
    }
    static async setPublic(processamentoId, userId, isPublic) {
        return this.setVisibility(processamentoId, userId, (0, socialGraphService_1.visibilityFromBoolean)(isPublic));
    }
    static async remove(processamentoId, userId) {
        await resourceAuthService_1.ResourceAuthService.assertCanManage(userId, 'processamento', processamentoId);
        const result = await prismaClient_1.prisma.processamento.updateMany({
            where: { id: processamentoId, deleted: false },
            data: { deleted: true, deleted_by: userId, deleted_at: new Date() },
        });
        if (result.count === 0)
            throw new errorHandler_1.NotFoundError('Processamento');
    }
    static async restore(processamentoId, userId) {
        const proc = await prismaClient_1.prisma.processamento.findUnique({
            where: { id: processamentoId },
            select: { created_by: true, deleted: true },
        });
        if (!proc || !proc.deleted)
            throw new errorHandler_1.NotFoundError('Processamento');
        if (proc.created_by !== userId) {
            throw new errorHandler_1.ForbiddenError('Você não tem permissão para restaurar este processamento');
        }
        await prismaClient_1.prisma.processamento.update({
            where: { id: processamentoId },
            data: { deleted: false, deleted_by: null, deleted_at: null },
        });
    }
}
exports.ProcessamentoService = ProcessamentoService;
ProcessamentoService.summarySelect = {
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
    denuncias: { where: denunciaService_1.DENUNCIA_ATIVA, select: { id: true }, take: 1 },
    created_by: true,
    created_at: true,
    especie: { select: { id: true, nome_cientifico: true, nomes_populares: { orderBy: { created_at: 'asc' }, take: 1, select: { nome_popular: true } } } },
    colheita: { select: { id: true, data_colheita: true, descricao: true } },
    // Nome mais recente do produto artesanal (histórico append-only) — usado
    // como rótulo nas fabricações, que não têm espécie.
    produto_artesanal: { select: { id: true, produto_nomes: { orderBy: { created_at: 'desc' }, take: 1, select: { nome: true } } } },
    creator: { select: userProfileSelect_1.userProfileSelect },
    processamento_imagens: {
        where: { deleted: false },
        orderBy: [{ principal: 'desc' }, { created_at: 'desc' }],
        take: 1,
        select: { imagem: { select: { imagem_url: true } } },
    },
};
ProcessamentoService.toSummary = (p) => ({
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
    creator: (0, userProfileSelect_1.toUserProfile)(p.creator),
    imagem_url: p.processamento_imagens[0]?.imagem?.imagem_url ?? null,
});
//# sourceMappingURL=processamentoService.js.map