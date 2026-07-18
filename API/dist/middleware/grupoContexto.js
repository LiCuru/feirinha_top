"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolveGrupoContexto = resolveGrupoContexto;
const errorHandler_1 = require("./errorHandler");
const prismaClient_1 = require("../prismaClient");
const grupoAuthService_1 = require("../services/grupo/grupoAuthService");
/**
 * The "lens" model: a user never stops being themselves — the client only
 * declares an active grupo context via the `x-grupo-contexto` header, and each
 * request is authorized against the grupo-level grant system. Rows written in
 * context stay attributed `created_by = human, grupo_id = grupo`, so the audit
 * trail always has a human answer.
 *
 * Surfaces map to funcionalidades: /plantas → 'plantas', Minhas finanças →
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
    if (!(await grupoAuthService_1.GrupoAuthService.hasGrupoGrant(usuarioId, grupoId, funcionalidade, acesso))) {
        throw new errorHandler_1.ForbiddenError(acesso === 'gerenciar'
            ? 'Você não tem permissão para gerenciar isso em nome do grupo'
            : acesso === 'aprovar'
                ? 'Você não tem permissão para aprovar anúncios deste grupo'
                : 'Você não tem acesso a esses dados do grupo');
    }
    return grupoId;
}
//# sourceMappingURL=grupoContexto.js.map