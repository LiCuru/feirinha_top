"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.listUsuariosQuarentena = exports.liberarQuarentenaUsuario = exports.quarentenarUsuario = exports.listUsuariosSuspensos = exports.getSuspensaoUsuario = exports.reativarUsuario = exports.suspenderUsuario = void 0;
const usuarioSuspensaoService_1 = require("../services/user/usuarioSuspensaoService");
const compraQuarentenaService_1 = require("../services/marketplace/compraQuarentenaService");
const compraService_1 = require("../services/marketplace/compraService");
const errorHandler_1 = require("../middleware/errorHandler");
const getClientIP_1 = require("../utils/getClientIP");
require("../middleware/sessionAuth");
function requireAuth(req, res) {
    const id = req.user?.id;
    if (!id) {
        res.status(401).json({ error: 'Não autenticado' });
        return null;
    }
    return id;
}
/** Moderação suspende um usuário (grant moderacao/gerenciar), com motivo. */
const suspenderUsuario = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        res.json(await usuarioSuspensaoService_1.UsuarioSuspensaoService.suspender(req.params.usuarioId, userId, req.body?.motivo ?? '', (0, getClientIP_1.getClientIP)(req)));
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.suspenderUsuario = suspenderUsuario;
const reativarUsuario = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        res.json(await usuarioSuspensaoService_1.UsuarioSuspensaoService.reativar(req.params.usuarioId, userId, req.body?.motivo ?? '', (0, getClientIP_1.getClientIP)(req)));
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.reativarUsuario = reativarUsuario;
const getSuspensaoUsuario = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        res.json(await usuarioSuspensaoService_1.UsuarioSuspensaoService.status(req.params.usuarioId));
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.getSuspensaoUsuario = getSuspensaoUsuario;
const listUsuariosSuspensos = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        res.json(await usuarioSuspensaoService_1.UsuarioSuspensaoService.listSuspensos());
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.listUsuariosSuspensos = listUsuariosSuspensos;
// ── D56: quarentena de COMPRA (reversível; a conta segue entrando e vendendo) ──
/** Moderação coloca a conta em quarentena e cancela os pedidos presos (com recusa). */
const quarentenarUsuario = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        res.json(await compraService_1.CompraService.colocarEmQuarentena(req.params.usuarioId, req.body?.motivo ?? '', userId, (0, getClientIP_1.getClientIP)(req)));
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.quarentenarUsuario = quarentenarUsuario;
const liberarQuarentenaUsuario = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        res.json(await compraQuarentenaService_1.CompraQuarentenaService.liberar(req.params.usuarioId, userId, req.body?.motivo ?? '', (0, getClientIP_1.getClientIP)(req)));
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.liberarQuarentenaUsuario = liberarQuarentenaUsuario;
const listUsuariosQuarentena = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        res.json(await compraQuarentenaService_1.CompraQuarentenaService.listar());
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.listUsuariosQuarentena = listUsuariosQuarentena;
//# sourceMappingURL=moderacaoUsuario.controllers.js.map