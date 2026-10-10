"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.desbloquearComprador = exports.listBloqueiosComprador = void 0;
const compraBloqueioService_1 = require("../services/marketplace/compraBloqueioService");
const errorHandler_1 = require("../middleware/errorHandler");
require("../middleware/sessionAuth");
function requireAuth(req, res) {
    const id = req.user?.id;
    if (!id) {
        res.status(401).json({ error: 'Não autenticado' });
        return null;
    }
    return id;
}
/**
 * D56 — compradores bloqueados pelo vendedor (pessoa) ou pelo grupo
 * (`?grupo_id=`; exige produtos/gerenciar no grupo). O bloqueio nasce na
 * recusa de comprovante (marketplace.controllers → recusarComprovanteCompra);
 * aqui só se lista e se desfaz.
 */
const listBloqueiosComprador = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        const grupoId = typeof req.query.grupo_id === 'string' && req.query.grupo_id ? req.query.grupo_id : null;
        res.json(await compraBloqueioService_1.CompraBloqueioService.listar(userId, grupoId));
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.listBloqueiosComprador = listBloqueiosComprador;
const desbloquearComprador = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        res.json(await compraBloqueioService_1.CompraBloqueioService.desbloquear(req.params.bloqueioId, userId));
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.desbloquearComprador = desbloquearComprador;
//# sourceMappingURL=compraBloqueio.controllers.js.map