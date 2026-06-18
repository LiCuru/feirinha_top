"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.DenunciaService = exports.DENUNCIA_ATIVA = void 0;
const prismaClient_1 = require("../../prismaClient");
const client_1 = require("@prisma/client");
const errorHandler_1 = require("../../middleware/errorHandler");
const marketplaceUtils_1 = require("../marketplace/marketplaceUtils");
// Maps a target type to its FK column on `denuncia`.
const ALVO_FIELD = {
    produto: 'produto_id',
    usuario: 'usuario_id',
    plantio: 'plantio_id',
    colheita: 'colheita_id',
    processamento: 'processamento_id',
    planta: 'planta_ou_semente_id',
};
// The Prisma model each target lives in (for existence checks).
const ALVO_MODEL = {
    produto: 'produtoVenda',
    usuario: 'usuario',
    plantio: 'plantio',
    colheita: 'colheita',
    processamento: 'processamento',
    planta: 'plantaOuSemente',
};
const MOTIVOS = ['ofensivo', 'sementes_ilegais', 'assedio', 'spam', 'golpe', 'outro'];
const STATUS = ['pendente', 'procedente', 'improcedente'];
const DETALHE_MAX = 2000;
/** A target is "denounced" while it has a report in one of these statuses. */
exports.DENUNCIA_ATIVA = { status: { in: ['pendente', 'procedente'] } };
class DenunciaService {
    // ── Derivation helpers (used by entity services for the old `denounced`) ──
    /** Subset of `ids` (of one target type) that currently have an active report. */
    static async denouncedIds(tipo, ids) {
        if (ids.length === 0)
            return new Set();
        const field = ALVO_FIELD[tipo];
        const rows = await prismaClient_1.prisma.denuncia.findMany({
            where: { [field]: { in: ids }, ...exports.DENUNCIA_ATIVA },
            select: { [field]: true },
        });
        return new Set(rows.map((r) => r[field]).filter(Boolean));
    }
    static async isDenounced(tipo, id) {
        const count = await prismaClient_1.prisma.denuncia.count({ where: { [ALVO_FIELD[tipo]]: id, ...exports.DENUNCIA_ATIVA } });
        return count > 0;
    }
    // ── Filing / moderation ───────────────────────────────────────────────────
    static async file(denuncianteId, tipo, alvoId, input) {
        if (!alvoId)
            throw new errorHandler_1.ValidationError('Alvo inválido');
        if (!MOTIVOS.includes(input.motivo)) {
            throw new errorHandler_1.ValidationError(`Motivo inválido (use: ${MOTIVOS.join(', ')})`);
        }
        const detalhe = (input.detalhe ?? '').trim() || null;
        if (detalhe && detalhe.length > DETALHE_MAX) {
            throw new errorHandler_1.ValidationError(`Detalhamento muito longo (máximo ${DETALHE_MAX} caracteres)`);
        }
        if (tipo === 'usuario' && alvoId === denuncianteId) {
            throw new errorHandler_1.ValidationError('Você não pode denunciar a si mesmo');
        }
        // Target must exist (and not be soft-deleted, where applicable).
        const exists = await prismaClient_1.prisma[ALVO_MODEL[tipo]].findUnique({ where: { id: alvoId }, select: { id: true } });
        if (!exists)
            throw new errorHandler_1.NotFoundError('Alvo da denúncia');
        // Optional cited chat message — only kept when it's genuinely the
        // reported user's message in a thread the reporter takes part in.
        let mensagemId = null;
        let conversaId = input.conversaId ?? null;
        if (input.mensagemId) {
            const m = await prismaClient_1.prisma.mensagem.findUnique({
                where: { id: input.mensagemId },
                select: {
                    id: true, remetente_id: true, conversa_id: true,
                    conversa: { select: { usuario_comprador_id: true, usuario_vendedor_id: true } },
                },
            });
            const participa = m?.conversa
                && (m.conversa.usuario_comprador_id === denuncianteId || m.conversa.usuario_vendedor_id === denuncianteId);
            if (m && participa && (tipo !== 'usuario' || m.remetente_id === alvoId)) {
                mensagemId = m.id;
                conversaId = m.conversa_id;
            }
        }
        try {
            const row = await prismaClient_1.prisma.denuncia.create({
                data: {
                    [ALVO_FIELD[tipo]]: alvoId,
                    denunciante_id: denuncianteId,
                    mensagem_id: mensagemId,
                    conversa_id: conversaId,
                    motivo: input.motivo,
                    detalhe,
                },
                select: { id: true, status: true },
            });
            return row;
        }
        catch (e) {
            if (e instanceof client_1.Prisma.PrismaClientKnownRequestError && e.code === 'P2002') {
                throw new errorHandler_1.ValidationError('Você já denunciou este alvo');
            }
            throw e;
        }
    }
    /** Moderation queue across all target types. */
    static async list(opts = {}) {
        const where = {};
        if (opts.status && STATUS.includes(opts.status))
            where.status = opts.status;
        if (opts.tipo)
            where[ALVO_FIELD[opts.tipo]] = { not: null };
        const rows = await prismaClient_1.prisma.denuncia.findMany({
            where,
            orderBy: [{ status: 'asc' }, { created_at: 'desc' }],
            take: Math.min(Math.max(opts.limit ?? 100, 1), 200),
        });
        const profiles = await (0, marketplaceUtils_1.fetchUserProfiles)([
            ...rows.map((r) => r.denunciante_id),
            ...rows.map((r) => r.usuario_id).filter((x) => !!x),
            ...rows.map((r) => r.reviewed_by).filter((x) => !!x),
        ]);
        return rows.map((r) => ({
            ...r,
            denunciante: profiles.get(r.denunciante_id) ?? null,
            usuario: r.usuario_id ? profiles.get(r.usuario_id) ?? null : null,
            reviewer: r.reviewed_by ? profiles.get(r.reviewed_by) ?? null : null,
        }));
    }
    static async review(id, moderatorId, status, actionTaken) {
        if (!STATUS.includes(status) || status === 'pendente') {
            throw new errorHandler_1.ValidationError('Status inválido (procedente | improcedente)');
        }
        const existing = await prismaClient_1.prisma.denuncia.findUnique({ where: { id }, select: { id: true, status: true } });
        if (!existing)
            throw new errorHandler_1.NotFoundError('Denúncia');
        if (existing.status !== 'pendente')
            throw new errorHandler_1.ValidationError(`Denúncia já está ${existing.status}`);
        await prismaClient_1.prisma.denuncia.update({
            where: { id },
            data: { status, action_taken: actionTaken ?? null, reviewed_by: moderatorId, reviewed_at: new Date() },
        });
        return { ok: true };
    }
}
exports.DenunciaService = DenunciaService;
//# sourceMappingURL=denunciaService.js.map