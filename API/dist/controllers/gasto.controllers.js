"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.getGastosResumoMinhaParte = exports.getGastosResumoComissao = exports.getGastosResumo = exports.removeHorasTrabalhadas = exports.listHorasPeriodo = exports.updateHorasTrabalhadas = exports.addHorasTrabalhadas = exports.removeImagemAtividadeAvulsa = exports.addImagemAtividadeAvulsa = exports.removeAtividadeAvulsa = exports.renameAtividadeAvulsa = exports.setAtividadeAvulsaResponsavel = exports.createAtividadeAvulsa = exports.removeAtividadeFinanceira = exports.restoreAtividadeFinanceira = exports.removeImagemAtividadeFinanceira = exports.addImagemAtividadeFinanceira = exports.updateAtividadeFinanceira = exports.moverGastos = exports.addAtividadeFinanceira = exports.createGastoAlvoAtividade = exports.listGastoAlvos = exports.listGastosExcluidos = exports.restoreGasto = exports.removePlantaGastoImagem = exports.addPlantaGastoImagem = exports.removePlantaGasto = exports.updatePlantaGasto = exports.addPlantaGasto = exports.listPlantaGastos = exports.removeAtividadeGastoImagem = exports.addAtividadeGastoImagem = exports.removeAtividadeGasto = exports.updateAtividadeGasto = exports.addAtividadeGasto = exports.listAtividadeGastos = void 0;
const producaoDoAnuncioService_1 = require("../services/atividade/producaoDoAnuncioService");
const gastoService_1 = require("../services/gasto/gastoService");
const errorHandler_1 = require("../middleware/errorHandler");
const grupoContexto_1 = require("../middleware/grupoContexto");
const grupoAuthService_1 = require("../services/grupo/grupoAuthService");
const identidadeService_1 = require("../services/user/identidadeService");
const prismaClient_1 = require("../prismaClient");
/**
 * Lente para HORAS (2026-10-23): as horas são da pessoa (created_by), não do
 * grupo — todo membro registra as suas no anúncio do grupo pela face "Minhas
 * finanças", sem precisar de financeiro/gerenciar. A porta é pertencer ao
 * grupo (com identidade aprovada, como toda ação na lente).
 */
async function resolveGrupoContextoHoras(req, userId) {
    const raw = req.headers['x-grupo-contexto'];
    const grupoId = typeof raw === 'string' ? raw.trim() : '';
    if (!grupoId)
        return null;
    if (!/^[0-9a-f-]{36}$/i.test(grupoId))
        throw new errorHandler_1.ForbiddenError('Contexto de grupo inválido');
    const grupo = await prismaClient_1.prisma.grupo.findUnique({ where: { id: grupoId }, select: { id: true } });
    if (!grupo)
        throw new errorHandler_1.NotFoundError('Grupo');
    await identidadeService_1.IdentidadeService.exigirAprovada(userId);
    if (!(await grupoAuthService_1.GrupoAuthService.isMembro(userId, grupoId)))
        throw new errorHandler_1.ForbiddenError('Você não faz parte deste grupo');
    return grupoId;
}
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
            const { nome, valor, descricao, data_gasto, responsavel_pessoa_id, imagem_ids } = req.body ?? {};
            const created = await gastoService_1.GastoService.add(userId, tipo, req.params[idParam], {
                nome: nome ?? '',
                valor,
                descricao: typeof descricao === 'string' ? descricao : null,
                data_gasto: typeof data_gasto === 'string' ? data_gasto : null,
                responsavel_pessoa_id,
                imagem_ids,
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
    // Comprovante (2026-10-13): anexar / remover foto do gasto de produção.
    addImagem: async (req, res) => {
        try {
            const userId = requireAuth(req, res);
            if (!userId)
                return;
            const imagemId = typeof req.body?.imagem_id === 'string' ? req.body.imagem_id : '';
            if (!imagemId) {
                res.status(400).json({ error: 'imagem_id é obrigatório' });
                return;
            }
            res.status(201).json(await gastoService_1.GastoService.addImagemGasto(userId, tipo, req.params[idParam], req.params[gastoParam], imagemId));
        }
        catch (e) {
            (0, errorHandler_1.handleServiceError)(e, res);
        }
    },
    removeImagem: async (req, res) => {
        try {
            const userId = requireAuth(req, res);
            if (!userId)
                return;
            await gastoService_1.GastoService.removeImagemGasto(userId, tipo, req.params[idParam], req.params[gastoParam], req.params.imagemLinkId);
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
exports.addAtividadeGastoImagem = atividade.addImagem;
exports.removeAtividadeGastoImagem = atividade.removeImagem;
exports.listPlantaGastos = planta.list;
exports.addPlantaGasto = planta.add;
exports.updatePlantaGasto = planta.update;
exports.removePlantaGasto = planta.remove;
exports.addPlantaGastoImagem = planta.addImagem;
exports.removePlantaGastoImagem = planta.removeImagem;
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
/** Alvos a lançamento can attach to: the user's processos of a species/product.
 *  Próprio (membro sem grant financeiro): só os processos de planta/produto dele. */
const listGastoAlvos = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        const ctx = await (0, grupoContexto_1.resolveGrupoContextoFinanceiro)(req, userId, 'visualizar');
        res.json(await gastoService_1.GastoService.listAlvos(userId, {
            especieId: typeof req.query.especie_id === 'string' ? req.query.especie_id : null,
            produtoArtesanalId: typeof req.query.produto_artesanal_id === 'string' ? req.query.produto_artesanal_id : null,
            produtoVendaId: typeof req.query.produto_venda_id === 'string' ? req.query.produto_venda_id : null,
        }, ctx.grupoId, ctx.proprio ? { pessoaIds: ctx.pessoaIds } : null));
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
        const { especie_id, produto_artesanal_id, produto_venda_id, titulo, tipo } = req.body ?? {};
        const grupoId = await (0, grupoContexto_1.resolveGrupoContexto)(req, userId, 'financeiro', 'gerenciar');
        // D67: no card do anúncio a produção nova nasce vinculada a ele (caminho da D65).
        if (typeof produto_venda_id === 'string' && produto_venda_id) {
            const r = await producaoDoAnuncioService_1.ProducaoDoAnuncioService.criar(userId, produto_venda_id, { tipo: 'producao', subtipo: String(titulo ?? '').trim().slice(0, 30) || null }, grupoId);
            res.status(201).json({ tipo: 'atividade', id: r.atividade.id, atividade_tipo: r.atividade.tipo, rotulo: r.atividade.rotulo, data: r.atividade.data });
            return;
        }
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
        const { tipo, nome, valor, quantidade, valor_unitario, data_atividade, categoria, processo_rotulo, especie_id, produto_artesanal_id, produto_venda_id, atividade_id, imagem_ids, responsavel_pessoa_id } = req.body ?? {};
        // Lens: writing while in grupo context lands on the grupo's ledger
        // (requires a `financeiro / gerenciar` grant). Próprio (2026-10-14):
        // membro sem o grant lança só no que é dele, em nome próprio — a
        // face "Minhas finanças" da lente.
        const ctx = await (0, grupoContexto_1.resolveGrupoContextoFinanceiro)(req, userId, 'gerenciar');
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
            // D67: o card do anúncio. Sem isto o lançamento caía numa categoria
            // avulsa com o nome do gasto (corrigido 2026-10-23).
            produto_venda_id: typeof produto_venda_id === 'string' ? produto_venda_id : null,
            atividade_id: typeof atividade_id === 'string' ? atividade_id : null,
            imagem_ids: Array.isArray(imagem_ids) ? imagem_ids : null,
        }, ctx.grupoId, ctx.proprio ? { pessoaIds: ctx.pessoaIds } : null);
        res.status(201).json(created);
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.addAtividadeFinanceira = addAtividadeFinanceira;
/**
 * POST /gastos/mover (2026-10-23): move as despesas marcadas num card para
 * outro card (e, opcionalmente, outra "categoria" dentro dele). Lente do
 * grupo: financeiro/gerenciar — mexe no caixa de várias linhas de uma vez.
 */
const moverGastos = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        const grupoId = await (0, grupoContexto_1.resolveGrupoContexto)(req, userId, 'financeiro', 'gerenciar');
        const { ids, destino, atividade_id, processo_rotulo } = req.body ?? {};
        res.json(await gastoService_1.GastoService.moverGastos(userId, {
            ids,
            destino: {
                especie_id: typeof destino?.especie_id === 'string' ? destino.especie_id : null,
                produto_artesanal_id: typeof destino?.produto_artesanal_id === 'string' ? destino.produto_artesanal_id : null,
                produto_venda_id: typeof destino?.produto_venda_id === 'string' ? destino.produto_venda_id : null,
                categoria: typeof destino?.categoria === 'string' ? destino.categoria : null,
            },
            atividade_id: typeof atividade_id === 'string' ? atividade_id : null,
            ...(processo_rotulo !== undefined ? { processo_rotulo: typeof processo_rotulo === 'string' ? processo_rotulo : null } : {}),
        }, grupoId));
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.moverGastos = moverGastos;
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
        const { nome, imagem_ids, responsavel_pessoa_id } = req.body ?? {};
        const ctx = await (0, grupoContexto_1.resolveGrupoContextoFinanceiro)(req, userId, 'gerenciar');
        res.status(201).json(await gastoService_1.GastoService.createAtividadeAvulsa(userId, {
            nome: nome ?? '',
            imagem_ids: Array.isArray(imagem_ids) ? imagem_ids : null,
            responsavel_pessoa_id,
        }, ctx.grupoId, ctx.proprio ? { pessoaIds: ctx.pessoaIds } : null));
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.createAtividadeAvulsa = createAtividadeAvulsa;
/** D42 (2026-10-14): PUT /gastos/atividades-avulsas/:id/responsavel — troca "de quem é" (lente do grupo dono, financeiro/gerenciar). */
const setAtividadeAvulsaResponsavel = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        const grupoLente = await (0, grupoContexto_1.resolveGrupoContexto)(req, userId, 'financeiro', 'gerenciar');
        res.json(await gastoService_1.GastoService.setResponsavelAvulsa(userId, req.params.avulsaId, grupoLente, req.body?.responsavel_pessoa_id ?? null));
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.setAtividadeAvulsaResponsavel = setAtividadeAvulsaResponsavel;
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
        const { horas, hora_inicio, hora_fim, nota, data_trabalho, especie_id, produto_artesanal_id, produto_venda_id, atividade_id } = req.body ?? {};
        const grupoId = await resolveGrupoContextoHoras(req, userId);
        const created = await gastoService_1.GastoService.addHoras(userId, {
            horas, hora_inicio, hora_fim,
            nota: typeof nota === 'string' ? nota : null,
            data_trabalho: typeof data_trabalho === 'string' ? data_trabalho : null,
            especie_id: typeof especie_id === 'string' ? especie_id : null,
            produto_artesanal_id: typeof produto_artesanal_id === 'string' ? produto_artesanal_id : null,
            produto_venda_id: typeof produto_venda_id === 'string' ? produto_venda_id : null,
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
        const { horas, hora_inicio, hora_fim, nota, data_trabalho, atividade_id } = req.body ?? {};
        const patch = {};
        if (horas !== undefined)
            patch.horas = horas;
        if (hora_inicio !== undefined)
            patch.hora_inicio = hora_inicio;
        if (hora_fim !== undefined)
            patch.hora_fim = hora_fim;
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
/** Gráfico semanal (2026-10-23): as minhas horas num período, com horário e card. */
const listHorasPeriodo = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        const grupoId = await resolveGrupoContextoHoras(req, userId);
        const q = (k) => (typeof req.query[k] === 'string' ? req.query[k] : null);
        res.json(await gastoService_1.GastoService.horasPeriodo(userId, {
            de: q('de') ?? '', ate: q('ate') ?? '',
            especieId: q('especie_id'), produtoArtesanalId: q('produto_artesanal_id'), produtoVendaId: q('produto_venda_id'),
        }, grupoId));
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.listHorasPeriodo = listHorasPeriodo;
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
        // Filtro "de quem é" (2026-10-14): 'eu' | 'grupo' | id de pessoa.
        const dono = typeof req.query.dono === 'string' && req.query.dono.trim() ? req.query.dono.trim() : null;
        // Lens: with x-grupo-contexto the same route serves the grupo's shared
        // ledger (requires an accepted `financeiro` grant). `dono=eu` abre a
        // porta do próprio: todo membro vê a PRÓPRIA fatia do ledger (a face
        // "Minhas finanças"), sem grant — o serviço recorta por pessoa.
        if (dono === 'eu') {
            const ctx = await (0, grupoContexto_1.resolveGrupoContextoFinanceiro)(req, userId, 'visualizar');
            res.json(await gastoService_1.GastoService.resumo(userId, { from, to, dono }, ctx.grupoId, ctx.proprio ? { pessoaIds: ctx.pessoaIds } : null));
            return;
        }
        const grupoId = await (0, grupoContexto_1.resolveGrupoContexto)(req, userId, 'financeiro', 'visualizar');
        res.json(await gastoService_1.GastoService.resumo(userId, { from, to, dono }, grupoId));
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.getGastosResumo = getGastosResumo;
/**
 * Visão "Comissão" de Finanças do grupo (2026-10-13): a parte do grupo nas
 * vendas dos membros no período. Mesma autorização do ledger do grupo
 * (financeiro/visualizar pela lente); fora da lente não existe.
 */
const getGastosResumoComissao = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        const grupoId = await (0, grupoContexto_1.resolveGrupoContexto)(req, userId, 'financeiro', 'visualizar');
        if (!grupoId) {
            res.status(400).json({ error: 'Esta visão só existe no contexto de grupo' });
            return;
        }
        const from = typeof req.query.from === 'string' ? req.query.from : null;
        const to = typeof req.query.to === 'string' ? req.query.to : null;
        res.json(await gastoService_1.GastoService.resumoComissao(grupoId, { from, to }));
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.getGastosResumoComissao = getGastosResumoComissao;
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