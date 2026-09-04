"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.getGastosResumoMinhaParte = exports.getGastosResumo = exports.removeHorasTrabalhadas = exports.updateHorasTrabalhadas = exports.addHorasTrabalhadas = exports.removeImagemAtividadeAvulsa = exports.addImagemAtividadeAvulsa = exports.removeAtividadeAvulsa = exports.renameAtividadeAvulsa = exports.createAtividadeAvulsa = exports.removeAtividadeFinanceira = exports.restoreAtividadeFinanceira = exports.removeImagemAtividadeFinanceira = exports.addImagemAtividadeFinanceira = exports.updateAtividadeFinanceira = exports.addAtividadeFinanceira = exports.createGastoAlvoAtividade = exports.listGastoAlvos = exports.listGastosExcluidos = exports.restoreGasto = exports.removePlantaGasto = exports.updatePlantaGasto = exports.addPlantaGasto = exports.listPlantaGastos = exports.removeAtividadeGasto = exports.updateAtividadeGasto = exports.addAtividadeGasto = exports.listAtividadeGastos = void 0;
const gastoService_1 = require("../services/gasto/gastoService");
const errorHandler_1 = require("../middleware/errorHandler");
const grupoContexto_1 = require("../middleware/grupoContexto");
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
            const { nome, valor, descricao, data_gasto, responsavel_pessoa_id } = req.body ?? {};
            const created = await gastoService_1.GastoService.add(userId, tipo, req.params[idParam], {
                nome: nome ?? '',
                valor,
                descricao: typeof descricao === 'string' ? descricao : null,
                data_gasto: typeof data_gasto === 'string' ? data_gasto : null,
                responsavel_pessoa_id,
            });
            res.status(201).json(created);
        }
        catch (e) {
            (0, errorHandler_1.handleServiceError)(e, res);
        }
    },
    update: async (req, res) => {
        try {
            const userId = requireAuth(req, res);
            if (!userId)
                return;
            const { nome, valor, descricao, data_gasto } = req.body ?? {};
            const patch = {};
            if (nome !== undefined)
                patch.nome = nome;
            if (valor !== undefined)
                patch.valor = valor;
            if (descricao !== undefined)
                patch.descricao = typeof descricao === 'string' ? descricao : null;
            if (data_gasto !== undefined)
                patch.data_gasto = typeof data_gasto === 'string' ? data_gasto : null;
            res.json(await gastoService_1.GastoService.update(userId, tipo, req.params[idParam], req.params[gastoParam], patch));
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
const atividade = makeHandlers('atividade', 'atividadeId', 'gastoId');
const planta = makeHandlers('planta', 'plantaId', 'gastoId');
exports.listAtividadeGastos = atividade.list;
exports.addAtividadeGasto = atividade.add;
exports.updateAtividadeGasto = atividade.update;
exports.removeAtividadeGasto = atividade.remove;
exports.listPlantaGastos = planta.list;
exports.addPlantaGasto = planta.add;
exports.updatePlantaGasto = planta.update;
exports.removePlantaGasto = planta.remove;
/** Undo a soft delete of a gasto (any target type) — author-only. */
const restoreGasto = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        res.json(await gastoService_1.GastoService.restoreGasto(userId, req.params.gastoId));
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.restoreGasto = restoreGasto;
/** Soft-deleted gastos + atividades, for the recovery modal. Lente: com
 *  x-grupo-contexto lista os excluídos do grupo (partição do resumo). */
const listGastosExcluidos = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        const grupoId = await (0, grupoContexto_1.resolveGrupoContexto)(req, userId, 'financeiro', 'visualizar');
        res.json(await gastoService_1.GastoService.listExcluidos(userId, grupoId));
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.listGastosExcluidos = listGastosExcluidos;
/** Alvos a lançamento can attach to: the user's processos of a species/product. */
const listGastoAlvos = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        const grupoId = await (0, grupoContexto_1.resolveGrupoContexto)(req, userId, 'financeiro', 'visualizar');
        res.json(await gastoService_1.GastoService.listAlvos(userId, {
            especieId: typeof req.query.especie_id === 'string' ? req.query.especie_id : null,
            produtoArtesanalId: typeof req.query.produto_artesanal_id === 'string' ? req.query.produto_artesanal_id : null,
        }, grupoId));
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.listGastoAlvos = listGastoAlvos;
/** Inline "add a new one" on the alvo dropdown — creates a bare atividade. */
const createGastoAlvoAtividade = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        const { especie_id, produto_artesanal_id, titulo, tipo } = req.body ?? {};
        const grupoId = await (0, grupoContexto_1.resolveGrupoContexto)(req, userId, 'financeiro', 'gerenciar');
        const created = await gastoService_1.GastoService.createAtividadeAlvo(userId, {
            especie_id: typeof especie_id === 'string' ? especie_id : null,
            produto_artesanal_id: typeof produto_artesanal_id === 'string' ? produto_artesanal_id : null,
            titulo: titulo ?? '',
            tipo: typeof tipo === 'string' ? tipo : null,
        }, grupoId);
        res.status(201).json(created);
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.createGastoAlvoAtividade = createGastoAlvoAtividade;
/** Manual finance entry ("+ Atividade" on Minhas finanças): a standalone gasto or ganho. */
const addAtividadeFinanceira = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        const { tipo, nome, valor, quantidade, valor_unitario, data_atividade, categoria, processo_rotulo, especie_id, produto_artesanal_id, atividade_id, imagem_ids, responsavel_pessoa_id } = req.body ?? {};
        // Lens: writing while in grupo context lands on the grupo's ledger
        // (requires a `financeiro / gerenciar` grant).
        const grupoId = await (0, grupoContexto_1.resolveGrupoContexto)(req, userId, 'financeiro', 'gerenciar');
        const created = await gastoService_1.GastoService.addAtividade(userId, {
            tipo,
            responsavel_pessoa_id,
            nome: nome ?? '',
            valor,
            quantidade: quantidade ?? null,
            valor_unitario: valor_unitario ?? null,
            data_atividade: typeof data_atividade === 'string' ? data_atividade : null,
            categoria: typeof categoria === 'string' ? categoria : null,
            processo_rotulo: typeof processo_rotulo === 'string' ? processo_rotulo : null,
            especie_id: typeof especie_id === 'string' ? especie_id : null,
            produto_artesanal_id: typeof produto_artesanal_id === 'string' ? produto_artesanal_id : null,
            atividade_id: typeof atividade_id === 'string' ? atividade_id : null,
            imagem_ids: Array.isArray(imagem_ids) ? imagem_ids : null,
        }, grupoId);
        res.status(201).json(created);
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.addAtividadeFinanceira = addAtividadeFinanceira;
const updateAtividadeFinanceira = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        const { tipo, nome, valor, quantidade, valor_unitario, data_atividade, categoria, processo_rotulo, responsavel_pessoa_id } = req.body ?? {};
        const patch = {};
        if (responsavel_pessoa_id !== undefined)
            patch.responsavel_pessoa_id = responsavel_pessoa_id;
        if (tipo !== undefined)
            patch.tipo = tipo;
        if (nome !== undefined)
            patch.nome = nome;
        if (valor !== undefined)
            patch.valor = valor;
        if (quantidade !== undefined)
            patch.quantidade = quantidade;
        if (valor_unitario !== undefined)
            patch.valor_unitario = valor_unitario;
        if (data_atividade !== undefined)
            patch.data_atividade = typeof data_atividade === 'string' ? data_atividade : null;
        if (categoria !== undefined)
            patch.categoria = typeof categoria === 'string' ? categoria : null;
        if (processo_rotulo !== undefined)
            patch.processo_rotulo = typeof processo_rotulo === 'string' ? processo_rotulo : null;
        res.json(await gastoService_1.GastoService.updateAtividade(userId, req.params.atividadeId, patch));
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.updateAtividadeFinanceira = updateAtividadeFinanceira;
const addImagemAtividadeFinanceira = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        const { imagem_id } = req.body ?? {};
        if (typeof imagem_id !== 'string') {
            res.status(400).json({ error: 'imagem_id é obrigatório' });
            return;
        }
        res.status(201).json(await gastoService_1.GastoService.addImagemAtividade(userId, req.params.atividadeId, imagem_id));
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.addImagemAtividadeFinanceira = addImagemAtividadeFinanceira;
const removeImagemAtividadeFinanceira = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        await gastoService_1.GastoService.removeImagemAtividade(userId, req.params.atividadeId, req.params.imagemLinkId);
        res.status(204).end();
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.removeImagemAtividadeFinanceira = removeImagemAtividadeFinanceira;
const restoreAtividadeFinanceira = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        res.json(await gastoService_1.GastoService.restoreAtividade(userId, req.params.atividadeId));
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.restoreAtividadeFinanceira = restoreAtividadeFinanceira;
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
// ── Atividade avulsa (categoria do ledger com vida própria) ──────────────────
/** "+ atividade econômica": cria a categoria como entidade na hora (find-or-create). */
const createAtividadeAvulsa = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        const { nome, imagem_ids } = req.body ?? {};
        const grupoId = await (0, grupoContexto_1.resolveGrupoContexto)(req, userId, 'financeiro', 'gerenciar');
        res.status(201).json(await gastoService_1.GastoService.createAtividadeAvulsa(userId, {
            nome: nome ?? '',
            imagem_ids: Array.isArray(imagem_ids) ? imagem_ids : null,
        }, grupoId));
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.createAtividadeAvulsa = createAtividadeAvulsa;
/** Renomeia a categoria — um UPDATE só; os lançamentos apontam por id. */
const renameAtividadeAvulsa = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        const { nome } = req.body ?? {};
        res.json(await gastoService_1.GastoService.renameAtividadeAvulsa(userId, req.params.avulsaId, nome ?? ''));
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.renameAtividadeAvulsa = renameAtividadeAvulsa;
/** Exclui a categoria e move os lançamentos dela para os excluídos. */
const removeAtividadeAvulsa = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        await gastoService_1.GastoService.removeAtividadeAvulsa(userId, req.params.avulsaId);
        res.status(204).end();
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.removeAtividadeAvulsa = removeAtividadeAvulsa;
const addImagemAtividadeAvulsa = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        const { imagem_id } = req.body ?? {};
        if (typeof imagem_id !== 'string') {
            res.status(400).json({ error: 'imagem_id é obrigatório' });
            return;
        }
        res.status(201).json(await gastoService_1.GastoService.addImagemAvulsa(userId, req.params.avulsaId, imagem_id));
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.addImagemAtividadeAvulsa = addImagemAtividadeAvulsa;
const removeImagemAtividadeAvulsa = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        await gastoService_1.GastoService.removeImagemAvulsa(userId, req.params.avulsaId, req.params.imagemLinkId);
        res.status(204).end();
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.removeImagemAtividadeAvulsa = removeImagemAtividadeAvulsa;
// ── Horas trabalhadas ("+ hr trabalhada" no card de Minhas finanças) ─────────
const addHorasTrabalhadas = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        const { horas, nota, data_trabalho, especie_id, produto_artesanal_id, atividade_id } = req.body ?? {};
        const grupoId = await (0, grupoContexto_1.resolveGrupoContexto)(req, userId, 'financeiro', 'gerenciar');
        const created = await gastoService_1.GastoService.addHoras(userId, {
            horas,
            nota: typeof nota === 'string' ? nota : null,
            data_trabalho: typeof data_trabalho === 'string' ? data_trabalho : null,
            especie_id: typeof especie_id === 'string' ? especie_id : null,
            produto_artesanal_id: typeof produto_artesanal_id === 'string' ? produto_artesanal_id : null,
            atividade_id: typeof atividade_id === 'string' ? atividade_id : null,
        }, grupoId);
        res.status(201).json(created);
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.addHorasTrabalhadas = addHorasTrabalhadas;
const updateHorasTrabalhadas = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        const { horas, nota, data_trabalho, atividade_id } = req.body ?? {};
        const patch = {};
        if (horas !== undefined)
            patch.horas = horas;
        if (nota !== undefined)
            patch.nota = typeof nota === 'string' ? nota : null;
        if (data_trabalho !== undefined)
            patch.data_trabalho = typeof data_trabalho === 'string' ? data_trabalho : null;
        if (atividade_id !== undefined)
            patch.atividade_id = typeof atividade_id === 'string' ? atividade_id : null;
        res.json(await gastoService_1.GastoService.updateHoras(userId, req.params.registroId, patch));
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.updateHorasTrabalhadas = updateHorasTrabalhadas;
const removeHorasTrabalhadas = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        await gastoService_1.GastoService.removeHoras(userId, req.params.registroId);
        res.status(204).end();
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.removeHorasTrabalhadas = removeHorasTrabalhadas;
/** Cross-entity rollup for the "Gastos" sub-tab: totals per species + per process. */
const getGastosResumo = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        const from = typeof req.query.from === 'string' ? req.query.from : null;
        const to = typeof req.query.to === 'string' ? req.query.to : null;
        // Lens: with x-grupo-contexto the same route serves the grupo's shared
        // ledger (requires an accepted `financeiro` grant).
        const grupoId = await (0, grupoContexto_1.resolveGrupoContexto)(req, userId, 'financeiro', 'visualizar');
        res.json(await gastoService_1.GastoService.resumo(userId, { from, to }, grupoId));
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.getGastosResumo = getGastosResumo;
/**
 * A face "Minhas finanças" da lente de grupo: a parte do PRÓPRIO usuário nas
 * vendas do grupo + entregas que ele fez. Não passa por resolveGrupoContexto
 * (que exigiria o grant financeiro do ledger compartilhado): o service checa
 * associação (canView) e deriva TUDO do userId do token — dono-só por
 * construção, nenhum id de membro é aceito do cliente.
 */
const getGastosResumoMinhaParte = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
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
        res.json(await gastoService_1.GastoService.resumoMinhaParte(userId, grupoId, { from, to }));
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.getGastosResumoMinhaParte = getGastosResumoMinhaParte;
//# sourceMappingURL=gasto.controllers.js.map