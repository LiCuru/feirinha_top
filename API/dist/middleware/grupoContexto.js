"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.ENTREGA_FUNCIONALIDADES = void 0;
exports.resolveGrupoContexto = resolveGrupoContexto;
exports.resolveGrupoContextoEntregas = resolveGrupoContextoEntregas;
const errorHandler_1 = require("./errorHandler");
const prismaClient_1 = require("../prismaClient");
const grupoAuthService_1 = require("../services/grupo/grupoAuthService");
const identidadeService_1 = require("../services/user/identidadeService");
/**
 * The "lens" model: a user never stops being themselves — the client only
 * declares an active grupo context via the `x-grupo-contexto` header, and each
 * request is authorized against the grupo-level grant system. Rows written in
 * context stay attributed `created_by = human, grupo_id = grupo`, so the audit
 * trail always has a human answer.
 *
 * Surfaces map to funcionalidades: /plantas (Nossa produção) → 'producao', Minhas finanças →
 * 'financeiro', Mercado seller side → 'produtos'. Reads require `visualizar`
 * (gerenciar satisfies it), writes require `gerenciar`.
 */
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
async function resolveGrupoContexto(req, usuarioId, funcionalidade, acesso) {
    const raw = req.headers['x-grupo-contexto'];
    const grupoId = typeof raw === 'string' ? raw.trim() : '';
    if (!grupoId)
        return null;
    if (!UUID_RE.test(grupoId))
        throw new errorHandler_1.ForbiddenError('Contexto de grupo inválido');
    const grupo = await prismaClient_1.prisma.grupo.findUnique({ where: { id: grupoId }, select: { id: true } });
    if (!grupo)
        throw new errorHandler_1.NotFoundError('Grupo');
    // Identidade primeiro: agir em nome do grupo exige documento aprovado
    // (moderação) — o modal da lente no frontend explica e coleta; aqui é a
    // trava de verdade. Vale para QUALQUER grant, criador incluso.
    await identidadeService_1.IdentidadeService.exigirAprovada(usuarioId);
    if (!(await grupoAuthService_1.GrupoAuthService.hasGrupoGrant(usuarioId, grupoId, funcionalidade, acesso))) {
        throw new errorHandler_1.ForbiddenError(acesso === 'gerenciar'
            ? 'Você não tem permissão para gerenciar isso em nome do grupo'
            : acesso === 'aprovar'
                ? 'Você não tem permissão para aprovar anúncios deste grupo'
                : 'Você não tem acesso a esses dados do grupo');
    }
    return grupoId;
}
/** One funcionalidade per delivery method of a compra (frete_metodo). */
exports.ENTREGA_FUNCIONALIDADES = ['entrega_local', 'entrega_correios', 'entrega_retirada'];
/**
 * Lens resolver for the Entregas surface. Unlike the single-funcionalidade
 * resolver above, access here is ANY-of: a member may hold `entregar` on just
 * one delivery method (say retirada) and still open the hand-off queue — the
 * per-compra check (`assertPodeEntregar`) then gates which orders they can
 * actually check out. `produtos / gerenciar` also passes, mirroring
 * `isSellerParty` (those members can already mark orders delivered today).
 *
 * `acesso: 'gerenciar'` is the history variant — "gerenciar in any of the
 * delivery methods" unlocks who-delivered-what + payout totals.
 */
async function resolveGrupoContextoEntregas(req, usuarioId, acesso) {
    const raw = req.headers['x-grupo-contexto'];
    const grupoId = typeof raw === 'string' ? raw.trim() : '';
    if (!grupoId)
        return null;
    if (!UUID_RE.test(grupoId))
        throw new errorHandler_1.ForbiddenError('Contexto de grupo inválido');
    const grupo = await prismaClient_1.prisma.grupo.findUnique({ where: { id: grupoId }, select: { id: true } });
    if (!grupo)
        throw new errorHandler_1.NotFoundError('Grupo');
    // Mesmo gate de identidade da variante principal — a lente é uma só.
    await identidadeService_1.IdentidadeService.exigirAprovada(usuarioId);
    if (await grupoAuthService_1.GrupoAuthService.hasGrupoGrant(usuarioId, grupoId, 'produtos', 'gerenciar'))
        return grupoId;
    for (const f of exports.ENTREGA_FUNCIONALIDADES) {
        if (await grupoAuthService_1.GrupoAuthService.hasGrupoGrant(usuarioId, grupoId, f, acesso))
            return grupoId;
    }
    throw new errorHandler_1.ForbiddenError(acesso === 'gerenciar'
        ? 'Você não tem permissão para gerenciar as entregas deste grupo'
        : 'Você não tem permissão para as entregas deste grupo');
}
//# sourceMappingURL=grupoContexto.js.map