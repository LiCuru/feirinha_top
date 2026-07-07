import { Request, Response } from 'express';
import { GastoService, GastoAlvoTipo } from '../services/gasto/gastoService';
import { handleServiceError } from '../middleware/errorHandler';
import '../middleware/sessionAuth';

const requireAuth = (req: Request, res: Response): string | null => {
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
const makeHandlers = (tipo: GastoAlvoTipo, idParam: string, gastoParam: string) => ({
    list: async (req: Request, res: Response): Promise<void> => {
        try {
            const userId = requireAuth(req, res);
            if (!userId) return;
            res.json(await GastoService.list(userId, tipo, req.params[idParam]));
        } catch (e) { handleServiceError(e, res); }
    },
    add: async (req: Request, res: Response): Promise<void> => {
        try {
            const userId = requireAuth(req, res);
            if (!userId) return;
            const { nome, valor, descricao, data_gasto } = req.body ?? {};
            const created = await GastoService.add(userId, tipo, req.params[idParam], {
                nome: nome ?? '',
                valor,
                descricao: typeof descricao === 'string' ? descricao : null,
                data_gasto: typeof data_gasto === 'string' ? data_gasto : null,
            });
            res.status(201).json(created);
        } catch (e) { handleServiceError(e, res); }
    },
    remove: async (req: Request, res: Response): Promise<void> => {
        try {
            const userId = requireAuth(req, res);
            if (!userId) return;
            await GastoService.remove(userId, tipo, req.params[idParam], req.params[gastoParam]);
            res.status(204).end();
        } catch (e) { handleServiceError(e, res); }
    },
});

const plantio = makeHandlers('plantio', 'plantioId', 'gastoId');
const colheita = makeHandlers('colheita', 'colheitaId', 'gastoId');
const processamento = makeHandlers('processamento', 'processamentoId', 'gastoId');
const planta = makeHandlers('planta', 'plantaId', 'gastoId');

export const listPlantioGastos = plantio.list;
export const addPlantioGasto = plantio.add;
export const removePlantioGasto = plantio.remove;

export const listColheitaGastos = colheita.list;
export const addColheitaGasto = colheita.add;
export const removeColheitaGasto = colheita.remove;

export const listProcessamentoGastos = processamento.list;
export const addProcessamentoGasto = processamento.add;
export const removeProcessamentoGasto = processamento.remove;

export const listPlantaGastos = planta.list;
export const addPlantaGasto = planta.add;
export const removePlantaGasto = planta.remove;

/** Manual finance entry ("+ Atividade" on Minhas finanças): a standalone gasto or ganho. */
export const addAtividadeFinanceira = async (req: Request, res: Response): Promise<void> => {
    try {
        const userId = requireAuth(req, res);
        if (!userId) return;
        const { tipo, nome, valor, data_atividade, especie_id, produto_artesanal_id } = req.body ?? {};
        const created = await GastoService.addAtividade(userId, {
            tipo,
            nome: nome ?? '',
            valor,
            data_atividade: typeof data_atividade === 'string' ? data_atividade : null,
            especie_id: typeof especie_id === 'string' ? especie_id : null,
            produto_artesanal_id: typeof produto_artesanal_id === 'string' ? produto_artesanal_id : null,
        });
        res.status(201).json(created);
    } catch (e) { handleServiceError(e, res); }
};

export const removeAtividadeFinanceira = async (req: Request, res: Response): Promise<void> => {
    try {
        const userId = requireAuth(req, res);
        if (!userId) return;
        await GastoService.removeAtividade(userId, req.params.atividadeId);
        res.status(204).end();
    } catch (e) { handleServiceError(e, res); }
};

/** Cross-entity rollup for the "Gastos" sub-tab: totals per species + per process. */
export const getGastosResumo = async (req: Request, res: Response): Promise<void> => {
    try {
        const userId = requireAuth(req, res);
        if (!userId) return;
        const from = typeof req.query.from === 'string' ? req.query.from : null;
        const to = typeof req.query.to === 'string' ? req.query.to : null;
        res.json(await GastoService.resumo(userId, { from, to }));
    } catch (e) { handleServiceError(e, res); }
};
