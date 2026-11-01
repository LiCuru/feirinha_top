"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.getLinhaDoTempoUsuario = exports.getLinhaDoTempoProduto = void 0;
const moderacaoEventoService_1 = require("../services/security/moderacaoEventoService");
const errorHandler_1 = require("../middleware/errorHandler");
require("../middleware/sessionAuth");
/** D81 (2026-11-01): tudo que a moderação fez (e o que foi denunciado) sobre um anúncio ou uma conta. */
const getLinhaDoTempoProduto = async (req, res) => {
    try {
        if (!req.user) {
            res.status(401).json({ error: 'Usuário não autenticado' });
            return;
        }
        res.json(await moderacaoEventoService_1.ModeracaoEventoService.linhaDoTempo('produto', req.params.produtoId));
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.getLinhaDoTempoProduto = getLinhaDoTempoProduto;
const getLinhaDoTempoUsuario = async (req, res) => {
    try {
        if (!req.user) {
            res.status(401).json({ error: 'Usuário não autenticado' });
            return;
        }
        res.json(await moderacaoEventoService_1.ModeracaoEventoService.linhaDoTempo('usuario', req.params.usuarioId));
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.getLinhaDoTempoUsuario = getLinhaDoTempoUsuario;
//# sourceMappingURL=moderacaoLinhaDoTempo.controllers.js.map