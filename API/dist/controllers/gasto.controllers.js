"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.getGastosResumo = exports.removeAtividadeFinanceira = exports.addAtividadeFinanceira = exports.removePlantaGasto = exports.addPlantaGasto = exports.listPlantaGastos = exports.removeProcessamentoGasto = exports.addProcessamentoGasto = exports.listProcessamentoGastos = exports.removeColheitaGasto = exports.addColheitaGasto = exports.listColheitaGastos = exports.removePlantioGasto = exports.addPlantioGasto = exports.listPlantioGastos = void 0;
const gastoService_1 = require("../services/gasto/gastoService");
const errorHandler_1 = require("../middleware/errorHandler");
require("../middleware/sessionAuth");
const requireAuth = (req, res) => {
    if (!req.user) {
        res.status(401).json({ error: 'Usuário não autenticado' });
        return null;
    }
    return req.user.id;
};
/**
 * Generic gasto (expense) endpoints. Each entity exposes the same trio of
 * list / add / remove handlers, parameterised by the target type + the route
 * param that carries the target id.
 */
const makeHandlers = (tipo, idParam, gastoParam) => ({
    list: async (req, res) => {
        try {
            const userId = requireAuth(req, res);
            if (!userId)
                return;
            res.json(await gastoService_1.GastoService.list(userId, tipo, req.params[idParam]));
        }
        catch (e) {
            (0, errorHandler_1.handleServiceError)(e, res);
        }
    },
    add: async (req, res) => {
        try {
            const userId = requireAuth(req, res);
            if (!userId)
                return;
            const { nome, valor, descricao, data_gasto } = req.body ?? {};
            const created = await gastoService_1.GastoService.add(userId, tipo, req.params[idParam], {
                nome: nome ?? '',
                valor,
                descricao: typeof descricao === 'string' ? descricao : null,
                data_gasto: typeof data_gasto === 'string' ? data_gasto : null,
            });
            res.status(201).json(created);
        }
        catch (e) {
            (0, errorHandler_1.handleServiceError)(e, res);
        }
    },
    remove: async (req, res) => {
        try {
            const userId = requireAuth(req, res);
            if (!userId)
                return;
            await gastoService_1.GastoService.remove(userId, tipo, req.params[idParam], req.params[gastoParam]);
            res.status(204).end();
        }
        catch (e) {
            (0, errorHandler_1.handleServiceError)(e, res);
        }
    },
});
const plantio = makeHandlers('plantio', 'plantioId', 'gastoId');
const colheita = makeHandlers('colheita', 'colheitaId', 'gastoId');
const processamento = makeHandlers('processamento', 'processamentoId', 'gastoId');
const planta = makeHandlers('planta', 'plantaId', 'gastoId');
exports.listPlantioGastos = plantio.list;
exports.addPlantioGasto = plantio.add;
exports.removePlantioGasto = plantio.remove;
exports.listColheitaGastos = colheita.list;
exports.addColheitaGasto = colheita.add;
exports.removeColheitaGasto = colheita.remove;
exports.listProcessamentoGastos = processamento.list;
exports.addProcessamentoGasto = processamento.add;
exports.removeProcessamentoGasto = processamento.remove;
exports.listPlantaGastos = planta.list;
exports.addPlantaGasto = planta.add;
exports.removePlantaGasto = planta.remove;
/** Manual finance entry ("+ Atividade" on Minhas finanças): a standalone gasto or ganho. */
const addAtividadeFinanceira = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        const { tipo, nome, valor, data_atividade, especie_id, produto_artesanal_id } = req.body ?? {};
        const created = await gastoService_1.GastoService.addAtividade(userId, {
            tipo,
            nome: nome ?? '',
            valor,
            data_atividade: typeof data_atividade === 'string' ? data_atividade : null,
            especie_id: typeof especie_id === 'string' ? especie_id : null,
            produto_artesanal_id: typeof produto_artesanal_id === 'string' ? produto_artesanal_id : null,
        });
        res.status(201).json(created);
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.addAtividadeFinanceira = addAtividadeFinanceira;
const removeAtividadeFinanceira = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        await gastoService_1.GastoService.removeAtividade(userId, req.params.atividadeId);
        res.status(204).end();
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.removeAtividadeFinanceira = removeAtividadeFinanceira;
/** Cross-entity rollup for the "Gastos" sub-tab: totals per species + per process. */
const getGastosResumo = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        const from = typeof req.query.from === 'string' ? req.query.from : null;
        const to = typeof req.query.to === 'string' ? req.query.to : null;
        res.json(await gastoService_1.GastoService.resumo(userId, { from, to }));
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.getGastosResumo = getGastosResumo;
//# sourceMappingURL=gasto.controllers.js.map