"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.reviewDenunciaUsuario = exports.listDenunciasUsuario = exports.reportUser = exports.listBlocked = exports.unblockUser = exports.blockUser = exports.listFollowers = exports.listFollowing = exports.unfollowUser = exports.followUser = void 0;
const usuarioFollowService_1 = require("../services/social/usuarioFollowService");
const usuarioBlockService_1 = require("../services/social/usuarioBlockService");
const denunciaService_1 = require("../services/social/denunciaService");
const errorHandler_1 = require("../middleware/errorHandler");
require("../middleware/sessionAuth");
const requireAuth = (req, res) => {
    if (!req.user) {
        res.status(401).json({ error: 'Usuário não autenticado' });
        return null;
    }
    return String(req.user.id);
};
// ── Follow ──────────────────────────────────────────────────────────────────
const followUser = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        const f = await usuarioFollowService_1.UsuarioFollowService.follow(userId, req.params.targetUserId);
        res.status(201).json(f);
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.followUser = followUser;
const unfollowUser = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        await usuarioFollowService_1.UsuarioFollowService.unfollow(userId, req.params.targetUserId);
        res.status(204).end();
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.unfollowUser = unfollowUser;
const listFollowing = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        res.json(await usuarioFollowService_1.UsuarioFollowService.listFollowing(userId));
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.listFollowing = listFollowing;
const listFollowers = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        res.json(await usuarioFollowService_1.UsuarioFollowService.listFollowers(userId));
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.listFollowers = listFollowers;
// ── Block ───────────────────────────────────────────────────────────────────
const blockUser = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        const reason = typeof req.body?.reason === 'string' ? req.body.reason : null;
        const b = await usuarioBlockService_1.UsuarioBlockService.block(userId, req.params.targetUserId, reason);
        res.status(201).json(b);
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.blockUser = blockUser;
const unblockUser = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        await usuarioBlockService_1.UsuarioBlockService.unblock(userId, req.params.targetUserId);
        res.status(204).end();
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.unblockUser = unblockUser;
const listBlocked = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        res.json(await usuarioBlockService_1.UsuarioBlockService.listBlocked(userId));
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.listBlocked = listBlocked;
// ── Report (denúncia de usuário) ──────────────────────────────────────────────
const reportUser = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        const b = req.body ?? {};
        const r = await denunciaService_1.DenunciaService.file(userId, 'usuario', req.params.targetUserId, {
            motivo: b.motivo,
            detalhe: typeof b.detalhe === 'string' ? b.detalhe : null,
            mensagemId: typeof b.mensagem_id === 'string' ? b.mensagem_id : null,
            conversaId: typeof b.conversa_id === 'string' ? b.conversa_id : null,
            // D56: denúncia saída de um pedido (vendedor ↔ comprador).
            compraId: typeof b.compra_id === 'string' ? b.compra_id : null,
        });
        res.status(201).json(r);
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.reportUser = reportUser;
const listDenunciasUsuario = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        const status = typeof req.query.status === 'string' ? req.query.status : null;
        res.json(await denunciaService_1.DenunciaService.list({ status, tipo: 'usuario' }));
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.listDenunciasUsuario = listDenunciasUsuario;
const reviewDenunciaUsuario = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        const b = req.body ?? {};
        res.json(await denunciaService_1.DenunciaService.review(req.params.denunciaId, userId, b.status, b.action_taken ?? null, b.nota ?? null));
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.reviewDenunciaUsuario = reviewDenunciaUsuario;
//# sourceMappingURL=social.controllers.js.map