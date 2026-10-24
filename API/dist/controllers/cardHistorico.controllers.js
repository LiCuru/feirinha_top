"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.getCardHistorico = void 0;
const errorHandler_1 = require("../middleware/errorHandler");
const grupoAuthService_1 = require("../services/grupo/grupoAuthService");
const cardHistoricoService_1 = require("../services/historico/cardHistoricoService");
const prismaClient_1 = require("../prismaClient");
require("../middleware/sessionAuth");
/**
 * GET /auth/cards/:tipo/:id/historico (2026-10-23) — o "i" do card.
 * Lente pessoal: o histórico do ledger pessoal de quem pede. Lente do grupo:
 * qualquer membro; o serviço esconde os eventos com valores de quem não vê o
 * financeiro do grupo.
 */
const getCardHistorico = async (req, res) => {
    try {
        if (!req.user) {
            res.status(401).json({ error: 'Usuário não autenticado' });
            return;
        }
        const userId = req.user.id;
        const raw = req.headers['x-grupo-contexto'];
        const grupoId = typeof raw === 'string' ? raw.trim() : '';
        if (grupoId) {
            if (!/^[0-9a-f-]{36}$/i.test(grupoId))
                throw new errorHandler_1.ForbiddenError('Contexto de grupo inválido');
            const grupo = await prismaClient_1.prisma.grupo.findUnique({ where: { id: grupoId }, select: { id: true } });
            if (!grupo)
                throw new errorHandler_1.NotFoundError('Grupo');
            if (!(await grupoAuthService_1.GrupoAuthService.isMembro(userId, grupoId)))
                throw new errorHandler_1.ForbiddenError('Você não faz parte deste grupo');
        }
        res.json(await cardHistoricoService_1.CardHistoricoService.listar(userId, req.params.tipo, req.params.id, grupoId || null));
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.getCardHistorico = getCardHistorico;
//# sourceMappingURL=cardHistorico.controllers.js.map