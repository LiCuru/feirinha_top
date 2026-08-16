import { Request, Response } from 'express';
import { GastoService, GastoAlvoTipo } from '../services/gasto/gastoService';
import { handleServiceError } from '../middleware/errorHandler';
import { resolveGrupoContexto } from '../middleware/grupoContexto';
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
    update: async (req: Request, res: Response): Promise<void> => {
        try {
            const userId = requireAuth(req, res);
            if (!userId) return;
            const { nome, valor, descricao, data_gasto } = req.body ?? {};
            const patch: { nome?: string; valor?: unknown; descricao?: string | null; data_gasto?: string | null } = {};
            if (nome !== undefined) patch.nome = nome;
            if (valor !== undefined) patch.valor = valor;
            if (descricao !== undefined) patch.descricao = typeof descricao === 'string' ? descricao : null;
            if (data_gasto !== undefined) patch.data_gasto = typeof data_gasto === 'string' ? data_gasto : null;
            res.json(await GastoService.update(userId, tipo, req.params[idParam], req.params[gastoParam], patch));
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
export const updatePlantioGasto = plantio.update;
export const removePlantioGasto = plantio.remove;

export const listColheitaGastos = colheita.list;
export const addColheitaGasto = colheita.add;
export const updateColheitaGasto = colheita.update;
export const removeColheitaGasto = colheita.remove;

export const listProcessamentoGastos = processamento.list;
export const addProcessamentoGasto = processamento.add;
export const updateProcessamentoGasto = processamento.update;
export const removeProcessamentoGasto = processamento.remove;

export const listPlantaGastos = planta.list;
export const addPlantaGasto = planta.add;
export const updatePlantaGasto = planta.update;
export const removePlantaGasto = planta.remove;

/** Undo a soft delete of a gasto (any target type) — author-only. */
export const restoreGasto = async (req: Request, res: Response): Promise<void> => {
    try {
        const userId = requireAuth(req, res);
        if (!userId) return;
        res.json(await GastoService.restoreGasto(userId, req.params.gastoId));
    } catch (e) { handleServiceError(e, res); }
};

/** The user's soft-deleted gastos + atividades, for the recovery modal. */
export const listGastosExcluidos = async (req: Request, res: Response): Promise<void> => {
    try {
        const userId = requireAuth(req, res);
        if (!userId) return;
        res.json(await GastoService.listExcluidos(userId));
    } catch (e) { handleServiceError(e, res); }
};

/** Alvos a lançamento can attach to: the user's processos of a species/product. */
export const listGastoAlvos = async (req: Request, res: Response): Promise<void> => {
    try {
        const userId = requireAuth(req, res);
        if (!userId) return;
        const grupoId = await resolveGrupoContexto(req, userId, 'financeiro', 'visualizar');
        res.json(await GastoService.listAlvos(userId, {
            especieId: typeof req.query.especie_id === 'string' ? req.query.especie_id : null,
            produtoArtesanalId: typeof req.query.produto_artesanal_id === 'string' ? req.query.produto_artesanal_id : null,
        }, grupoId));
    } catch (e) { handleServiceError(e, res); }
};

/** Inline "add a new one" on the alvo dropdown — creates a bare processamento. */
export const createGastoAlvoProcessamento = async (req: Request, res: Response): Promise<void> => {
    try {
        const userId = requireAuth(req, res);
        if (!userId) return;
        const { especie_id, produto_artesanal_id, titulo } = req.body ?? {};
        const grupoId = await resolveGrupoContexto(req, userId, 'financeiro', 'gerenciar');
        const created = await GastoService.createProcessamentoAlvo(userId, {
            especie_id: typeof especie_id === 'string' ? especie_id : null,
            produto_artesanal_id: typeof produto_artesanal_id === 'string' ? produto_artesanal_id : null,
            titulo: titulo ?? '',
        }, grupoId);
        res.status(201).json(created);
    } catch (e) { handleServiceError(e, res); }
};

/** Manual finance entry ("+ Atividade" on Minhas finanças): a standalone gasto or ganho. */
export const addAtividadeFinanceira = async (req: Request, res: Response): Promise<void> => {
    try {
        const userId = requireAuth(req, res);
        if (!userId) return;
        const { tipo, nome, valor, data_atividade, categoria, processo_rotulo, especie_id, produto_artesanal_id, plantio_id, colheita_id, processamento_id, imagem_ids } = req.body ?? {};
        // Lens: writing while in grupo context lands on the grupo's ledger
        // (requires a `financeiro / gerenciar` grant).
        const grupoId = await resolveGrupoContexto(req, userId, 'financeiro', 'gerenciar');
        const created = await GastoService.addAtividade(userId, {
            tipo,
            nome: nome ?? '',
            valor,
            data_atividade: typeof data_atividade === 'string' ? data_atividade : null,
            categoria: typeof categoria === 'string' ? categoria : null,
            processo_rotulo: typeof processo_rotulo === 'string' ? processo_rotulo : null,
            especie_id: typeof especie_id === 'string' ? especie_id : null,
            produto_artesanal_id: typeof produto_artesanal_id === 'string' ? produto_artesanal_id : null,
            plantio_id: typeof plantio_id === 'string' ? plantio_id : null,
            colheita_id: typeof colheita_id === 'string' ? colheita_id : null,
            processamento_id: typeof processamento_id === 'string' ? processamento_id : null,
            imagem_ids: Array.isArray(imagem_ids) ? imagem_ids : null,
        }, grupoId);
        res.status(201).json(created);
    } catch (e) { handleServiceError(e, res); }
};

export const updateAtividadeFinanceira = async (req: Request, res: Response): Promise<void> => {
    try {
        const userId = requireAuth(req, res);
        if (!userId) return;
        const { tipo, nome, valor, data_atividade, categoria, processo_rotulo } = req.body ?? {};
        const patch: { tipo?: unknown; nome?: string; valor?: unknown; data_atividade?: string | null; categoria?: string | null; processo_rotulo?: string | null } = {};
        if (tipo !== undefined) patch.tipo = tipo;
        if (nome !== undefined) patch.nome = nome;
        if (valor !== undefined) patch.valor = valor;
        if (data_atividade !== undefined) patch.data_atividade = typeof data_atividade === 'string' ? data_atividade : null;
        if (categoria !== undefined) patch.categoria = typeof categoria === 'string' ? categoria : null;
        if (processo_rotulo !== undefined) patch.processo_rotulo = typeof processo_rotulo === 'string' ? processo_rotulo : null;
        res.json(await GastoService.updateAtividade(userId, req.params.atividadeId, patch));
    } catch (e) { handleServiceError(e, res); }
};

export const addImagemAtividadeFinanceira = async (req: Request, res: Response): Promise<void> => {
    try {
        const userId = requireAuth(req, res); if (!userId) return;
        const { imagem_id } = req.body ?? {};
        if (typeof imagem_id !== 'string') { res.status(400).json({ error: 'imagem_id é obrigatório' }); return; }
        res.status(201).json(await GastoService.addImagemAtividade(userId, req.params.atividadeId, imagem_id));
    } catch (e) { handleServiceError(e, res); }
};

export const removeImagemAtividadeFinanceira = async (req: Request, res: Response): Promise<void> => {
    try {
        const userId = requireAuth(req, res); if (!userId) return;
        await GastoService.removeImagemAtividade(userId, req.params.atividadeId, req.params.imagemLinkId);
        res.status(204).end();
    } catch (e) { handleServiceError(e, res); }
};

export const restoreAtividadeFinanceira = async (req: Request, res: Response): Promise<void> => {
    try {
        const userId = requireAuth(req, res);
        if (!userId) return;
        res.json(await GastoService.restoreAtividade(userId, req.params.atividadeId));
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
        // Lens: with x-grupo-contexto the same route serves the grupo's shared
        // ledger (requires an accepted `financeiro` grant).
        const grupoId = await resolveGrupoContexto(req, userId, 'financeiro', 'visualizar');
        res.json(await GastoService.resumo(userId, { from, to }, grupoId));
    } catch (e) { handleServiceError(e, res); }
};

/**
 * A face "Minhas finanças" da lente de grupo: a parte do PRÓPRIO usuário nas
 * vendas do grupo + entregas que ele fez. Não passa por resolveGrupoContexto
 * (que exigiria o grant financeiro do ledger compartilhado): o service checa
 * associação (canView) e deriva TUDO do userId do token — dono-só por
 * construção, nenhum id de membro é aceito do cliente.
 */
export const getGastosResumoMinhaParte = async (req: Request, res: Response): Promise<void> => {
    try {
        const userId = requireAuth(req, res);
        if (!userId) return;
        const raw = req.headers['x-grupo-contexto'];
        const grupoId = typeof raw === 'string' ? raw.trim() : '';
        if (!grupoId) {
            res.status(400).json({ error: 'Esta visão só existe no contexto de grupo' });
            return;
        }
        // Same shape check every other lens path does before touching the DB.
        if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(grupoId)) {
            res.status(403).json({ error: 'Contexto de grupo inválido' });
            return;
        }
        const from = typeof req.query.from === 'string' ? req.query.from : null;
        const to = typeof req.query.to === 'string' ? req.query.to : null;
        res.json(await GastoService.resumoMinhaParte(userId, grupoId, { from, to }));
    } catch (e) { handleServiceError(e, res); }
};
