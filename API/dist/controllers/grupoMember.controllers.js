"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.revokeGrupoMemberAccess = exports.grantGrupoMemberAccess = exports.searchGrupoUserCandidates = exports.leaveGrupo = exports.listPedidosAcessoGrupo = exports.pedirAcessoGrupo = exports.declineGrupoConvite = exports.acceptGrupoConvite = exports.listMyGrupoConvites = exports.listGrupoGrantsHistorico = exports.listGrupoExMembros = exports.getGrupoMembroHistorico = exports.listGrupoMembers = exports.getGrupoPermissoesCatalogo = exports.listAcessosAuth = exports.listFuncionalidadesAuth = void 0;
const prismaClient_1 = require("../prismaClient");
const errorHandler_1 = require("../middleware/errorHandler");
const grupoMemberService_1 = require("../services/grupo/grupoMemberService");
require("../middleware/sessionAuth");
function authed(req, res) {
    if (!req.user) {
        res.status(401).json({ error: 'Usuário não autenticado' });
        return false;
    }
    return true;
}
// ── Catalog endpoints (any authenticated user can read these) ─────────────
const listFuncionalidadesAuth = async (req, res) => {
    try {
        if (!authed(req, res))
            return;
        const rows = await prismaClient_1.prisma.funcionalidade.findMany({ orderBy: { funcionalidade: 'asc' } });
        res.json(rows);
    }
    catch (error) {
        (0, errorHandler_1.handleServiceError)(error, res);
    }
};
exports.listFuncionalidadesAuth = listFuncionalidadesAuth;
const listAcessosAuth = async (req, res) => {
    try {
        if (!authed(req, res))
            return;
        const rows = await prismaClient_1.prisma.acesso.findMany({ orderBy: { acesso: 'asc' } });
        res.json(rows);
    }
    catch (error) {
        (0, errorHandler_1.handleServiceError)(error, res);
    }
};
exports.listAcessosAuth = listAcessosAuth;
/**
 * Grupo-grantable funcionalidades × the acessos valid for each — what the
 * "conceder permissão" form offers. Replaces pairing the two flat lists above
 * (which offered meaningless combos like plantas / aprovar).
 */
const getGrupoPermissoesCatalogo = async (req, res) => {
    try {
        if (!authed(req, res))
            return;
        res.json(await grupoMemberService_1.GrupoMemberService.catalogo());
    }
    catch (error) {
        (0, errorHandler_1.handleServiceError)(error, res);
    }
};
exports.getGrupoPermissoesCatalogo = getGrupoPermissoesCatalogo;
// ── Member management ─────────────────────────────────────────────────────
const listGrupoMembers = async (req, res) => {
    try {
        if (!authed(req, res))
            return;
        const data = await grupoMemberService_1.GrupoMemberService.listMembers(String(req.user.id), req.params.grupoId);
        res.json(data);
    }
    catch (error) {
        (0, errorHandler_1.handleServiceError)(error, res);
    }
};
exports.listGrupoMembers = listGrupoMembers;
/**
 * D53: histórico de quem teve (e tem) uma funcionalidade no grupo, com quem
 * concedeu e quem revogou — o "log de gestoras" do "i" de Repasses.
 * `?funcionalidade=financeiro` (default).
 */
/** GET /auth/grupos/:grupoId/members/:usuarioId/historico — o "i" do membro (2026-10-22). */
const getGrupoMembroHistorico = async (req, res) => {
    try {
        if (!authed(req, res))
            return;
        res.json(await grupoMemberService_1.GrupoMemberService.historicoAcessosMembro(String(req.user.id), req.params.grupoId, req.params.usuarioId));
    }
    catch (error) {
        (0, errorHandler_1.handleServiceError)(error, res);
    }
};
exports.getGrupoMembroHistorico = getGrupoMembroHistorico;
/** GET /auth/grupos/:grupoId/members/antigos — quem já saiu (2026-10-22). */
const listGrupoExMembros = async (req, res) => {
    try {
        if (!authed(req, res))
            return;
        res.json(await grupoMemberService_1.GrupoMemberService.exMembros(String(req.user.id), req.params.grupoId));
    }
    catch (error) {
        (0, errorHandler_1.handleServiceError)(error, res);
    }
};
exports.listGrupoExMembros = listGrupoExMembros;
const listGrupoGrantsHistorico = async (req, res) => {
    try {
        if (!authed(req, res))
            return;
        const funcionalidade = typeof req.query.funcionalidade === 'string' ? req.query.funcionalidade : 'financeiro';
        res.json(await grupoMemberService_1.GrupoMemberService.historicoGrants(String(req.user.id), req.params.grupoId, funcionalidade));
    }
    catch (error) {
        (0, errorHandler_1.handleServiceError)(error, res);
    }
};
exports.listGrupoGrantsHistorico = listGrupoGrantsHistorico;
// ── Invitations (pending first-time grants) ────────────────────────────────
const listMyGrupoConvites = async (req, res) => {
    try {
        if (!authed(req, res))
            return;
        res.json(await grupoMemberService_1.GrupoMemberService.listMyInvites(String(req.user.id)));
    }
    catch (error) {
        (0, errorHandler_1.handleServiceError)(error, res);
    }
};
exports.listMyGrupoConvites = listMyGrupoConvites;
const acceptGrupoConvite = async (req, res) => {
    try {
        if (!authed(req, res))
            return;
        res.json(await grupoMemberService_1.GrupoMemberService.acceptInvite(String(req.user.id), req.params.grupoId));
    }
    catch (error) {
        (0, errorHandler_1.handleServiceError)(error, res);
    }
};
exports.acceptGrupoConvite = acceptGrupoConvite;
const declineGrupoConvite = async (req, res) => {
    try {
        if (!authed(req, res))
            return;
        res.json(await grupoMemberService_1.GrupoMemberService.declineInvite(String(req.user.id), req.params.grupoId));
    }
    catch (error) {
        (0, errorHandler_1.handleServiceError)(error, res);
    }
};
exports.declineGrupoConvite = declineGrupoConvite;
/** A member knocks: asks the managers for a funcionalidade. */
const pedirAcessoGrupo = async (req, res) => {
    try {
        if (!authed(req, res))
            return;
        const funcionalidade = typeof req.body?.funcionalidade === 'string' ? req.body.funcionalidade.trim() : '';
        res.json(await grupoMemberService_1.GrupoMemberService.pedirAcesso(String(req.user.id), req.params.grupoId, funcionalidade));
    }
    catch (error) {
        (0, errorHandler_1.handleServiceError)(error, res);
    }
};
exports.pedirAcessoGrupo = pedirAcessoGrupo;
/** Which funcionalidades the caller already asked for recently (for the modal). */
const listPedidosAcessoGrupo = async (req, res) => {
    try {
        if (!authed(req, res))
            return;
        res.json({ funcionalidades: await grupoMemberService_1.GrupoMemberService.pedidosRecentes(String(req.user.id), req.params.grupoId) });
    }
    catch (error) {
        (0, errorHandler_1.handleServiceError)(error, res);
    }
};
exports.listPedidosAcessoGrupo = listPedidosAcessoGrupo;
/** Leave the grupo — revokes every grant the caller holds on it. */
const leaveGrupo = async (req, res) => {
    try {
        if (!authed(req, res))
            return;
        res.json(await grupoMemberService_1.GrupoMemberService.leave(String(req.user.id), req.params.grupoId));
    }
    catch (error) {
        (0, errorHandler_1.handleServiceError)(error, res);
    }
};
exports.leaveGrupo = leaveGrupo;
const searchGrupoUserCandidates = async (req, res) => {
    try {
        if (!authed(req, res))
            return;
        const q = typeof req.query.q === 'string' ? req.query.q : '';
        const data = await grupoMemberService_1.GrupoMemberService.searchUsers(String(req.user.id), req.params.grupoId, q);
        res.json(data);
    }
    catch (error) {
        (0, errorHandler_1.handleServiceError)(error, res);
    }
};
exports.searchGrupoUserCandidates = searchGrupoUserCandidates;
const grantGrupoMemberAccess = async (req, res) => {
    try {
        if (!authed(req, res))
            return;
        const { targetUserId, funcionalidadeId, acessoId } = req.body ?? {};
        const grant = await grupoMemberService_1.GrupoMemberService.grantAccess({
            granterId: String(req.user.id),
            grupoId: req.params.grupoId,
            targetUserId,
            funcionalidadeId,
            acessoId,
        });
        res.status(201).json({ message: 'Permissão concedida', grant });
    }
    catch (error) {
        (0, errorHandler_1.handleServiceError)(error, res);
    }
};
exports.grantGrupoMemberAccess = grantGrupoMemberAccess;
const revokeGrupoMemberAccess = async (req, res) => {
    try {
        if (!authed(req, res))
            return;
        await grupoMemberService_1.GrupoMemberService.revokeAccess(String(req.user.id), req.params.grupoId, req.params.grantId);
        res.json({ message: 'Permissão revogada' });
    }
    catch (error) {
        (0, errorHandler_1.handleServiceError)(error, res);
    }
};
exports.revokeGrupoMemberAccess = revokeGrupoMemberAccess;
//# sourceMappingURL=grupoMember.controllers.js.map