"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.DenunciaProdutoService = void 0;
const prismaClient_1 = require("../../prismaClient");
const errorHandler_1 = require("../../middleware/errorHandler");
const client_1 = require("@prisma/client");
const marketplaceUtils_1 = require("./marketplaceUtils");
/**
 * User reports against `produto_venda` listings. Mercado.vue's denúncia modal
 * posts here. Motives align with Brazilian moderation grounds:
 *   - 'ofensivo'         → offensive content
 *   - 'sementes_ilegais' → illegal seed sales (Lei 10.711/2003)
 *   - 'outro'            → catch-all + free-text detalhe
 *
 * The `produto_venda.denunciado` boolean is a *rollup* — flipped to true the
 * first time any denúncia is filed against a produto so the moderator UI can
 * surface "this listing has open reports" without joining. The truthful queue
 * lives here.
 *
 * UNIQUE(produto_id, denunciante_id) prevents a single user spam-flagging the
 * same listing — the second attempt raises a Prisma P2002 and we surface it
 * as a friendly 409.
 */
const MOTIVOS = ['ofensivo', 'sementes_ilegais', 'outro'];
const STATUS = ['pendente', 'procedente', 'improcedente'];
const ACTIONS = ['remover_produto', 'banir_usuario', 'avisar_vendedor', 'nenhuma'];
function isMotivo(s) {
    return MOTIVOS.includes(s);
}
function isStatus(s) {
    return STATUS.includes(s);
}
function isAction(s) {
    return ACTIONS.includes(s);
}
const select = {
    id: true,
    produto_id: true,
    denunciante_id: true,
    motivo: true,
    detalhe: true,
    created_at: true,
    status: true,
    reviewed_by: true,
    reviewed_at: true,
    action_taken: true,
};
async function hydrate(rows) {
    const userIds = new Set();
    for (const r of rows) {
        userIds.add(r.denunciante_id);
        if (r.reviewed_by)
            userIds.add(r.reviewed_by);
    }
    const profiles = await (0, marketplaceUtils_1.fetchUserProfiles)([...userIds]);
    return rows.map((r) => ({
        id: r.id,
        produto_id: r.produto_id,
        denunciante: profiles.get(r.denunciante_id) ?? null,
        motivo: r.motivo,
        detalhe: r.detalhe,
        created_at: r.created_at,
        status: r.status,
        reviewer: r.reviewed_by ? profiles.get(r.reviewed_by) ?? null : null,
        reviewed_at: r.reviewed_at,
        action_taken: r.action_taken,
    }));
}
class DenunciaProdutoService {
    /**
     * File a new denúncia. Same user reporting the same produto a second time
     * returns 409 (the UNIQUE blocks duplicate inserts). Also flips the
     * `produto_venda.denunciado` boolean as the rollup signal.
     */
    static async file(input) {
        if (!input.produtoId || !input.denuncianteId) {
            throw new errorHandler_1.ValidationError('produto_id e denunciante são obrigatórios');
        }
        if (!isMotivo(input.motivo)) {
            throw new errorHandler_1.ValidationError(`Motivo inválido (use: ${MOTIVOS.join(', ')})`);
        }
        const detalhe = (input.detalhe ?? '').trim() || null;
        if (detalhe && detalhe.length > 2000) {
            throw new errorHandler_1.ValidationError('Detalhamento muito longo (máximo 2000 caracteres)');
        }
        const produto = await prismaClient_1.prisma.produtoVenda.findUnique({
            where: { id: input.produtoId },
            select: { id: true, usuario_vendedor_id: true },
        });
        if (!produto)
            throw new errorHandler_1.NotFoundError('Produto');
        // No self-denúncia gate — any authenticated user may file a report,
        // including the seller themselves (e.g. flagging their own listing
        // after an off-platform buyer complaint). The UNIQUE(produto_id,
        // denunciante_id) on `denuncia_produto` still prevents the same
        // user spamming multiple reports on the same listing.
        try {
            const row = await prismaClient_1.prisma.$transaction(async (tx) => {
                const created = await tx.denunciaProduto.create({
                    data: {
                        produto_id: input.produtoId,
                        denunciante_id: input.denuncianteId,
                        motivo: input.motivo,
                        detalhe,
                    },
                    select,
                });
                // Rollup flag on produto_venda so the moderator list UI can show
                // "has open reports" at a glance. We don't unset it when the
                // denúncia is decided — the value `true` only means "at least
                // one denúncia was ever filed", not "currently active".
                await tx.produtoVenda.update({
                    where: { id: input.produtoId },
                    data: {
                        denunciado: true,
                        denunciado_by: input.denuncianteId,
                        denunciado_at: new Date(),
                    },
                });
                return created;
            });
            const [hydrated] = await hydrate([row]);
            return hydrated;
        }
        catch (e) {
            if (e instanceof client_1.Prisma.PrismaClientKnownRequestError && e.code === 'P2002') {
                throw new errorHandler_1.ValidationError('Você já denunciou este produto');
            }
            throw e;
        }
    }
    /**
     * Moderator queue. `status='pendente'` for the open list; no filter for
     * the full history. `produtoId` narrows to one listing's reports.
     */
    static async list(opts) {
        const limit = Math.min(Math.max(opts.limit ?? 50, 1), 200);
        const where = {};
        if (opts.status && isStatus(opts.status))
            where.status = opts.status;
        if (opts.produtoId)
            where.produto_id = opts.produtoId;
        const rows = await prismaClient_1.prisma.denunciaProduto.findMany({
            where,
            orderBy: { created_at: 'desc' },
            take: limit,
            select,
        });
        return hydrate(rows);
    }
    /** Moderator decides on a denúncia and (optionally) records the action taken. */
    static async review(id, moderatorId, decision) {
        if (!isStatus(decision.status) || decision.status === 'pendente') {
            throw new errorHandler_1.ValidationError(`Status inválido (use: procedente, improcedente)`);
        }
        if (decision.action_taken && !isAction(decision.action_taken)) {
            throw new errorHandler_1.ValidationError(`Ação inválida (use: ${ACTIONS.join(', ')})`);
        }
        const existing = await prismaClient_1.prisma.denunciaProduto.findUnique({
            where: { id },
            select: { id: true, status: true },
        });
        if (!existing)
            throw new errorHandler_1.NotFoundError('Denúncia');
        if (existing.status !== 'pendente') {
            throw new errorHandler_1.ValidationError(`Denúncia já está ${existing.status}`);
        }
        await prismaClient_1.prisma.denunciaProduto.update({
            where: { id },
            data: {
                status: decision.status,
                action_taken: decision.action_taken ?? null,
                reviewed_by: moderatorId,
                reviewed_at: new Date(),
            },
        });
        const row = await prismaClient_1.prisma.denunciaProduto.findUnique({ where: { id }, select });
        const [hydrated] = await hydrate([row]);
        return hydrated;
    }
}
exports.DenunciaProdutoService = DenunciaProdutoService;
//# sourceMappingURL=denunciaProdutoService.js.map