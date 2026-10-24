"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.aceitarAfiliacao = exports.getAfiliacao = void 0;
const errorHandler_1 = require("../middleware/errorHandler");
const afiliacaoService_1 = require("../services/marketplace/afiliacaoService");
require("../middleware/sessionAuth");
const requireAuth = (req, res) => {
    if (!req.user) {
        res.status(401).json({ error: 'Usuário não autenticado' });
        return null;
    }
    return String(req.user.id);
};
/** "Vender a Feirinha" (2026-10-23): contrato, aceite e o link de quem vende, no grupo da plataforma. */
const getAfiliacao = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        res.json(await afiliacaoService_1.AfiliacaoService.status(userId, req.params.grupoId));
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.getAfiliacao = getAfiliacao;
const aceitarAfiliacao = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        const ua = req.headers['user-agent'];
        res.json(await afiliacaoService_1.AfiliacaoService.aceitar(userId, req.params.grupoId, { ip: req.ip ?? null, userAgent: typeof ua === 'string' ? ua : null }));
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.aceitarAfiliacao = aceitarAfiliacao;
//# sourceMappingURL=afiliacao.controllers.js.map