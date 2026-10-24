import { Request, Response } from 'express';
import { ProducaoDoAnuncioService } from '../services/atividade/producaoDoAnuncioService';
import { GastoService, GastoAlvoTipo } from '../services/gasto/gastoService';
import { handleServiceError, ForbiddenError, NotFoundError } from '../middleware/errorHandler';
import { resolveGrupoContexto, resolveGrupoContextoFinanceiro } from '../middleware/grupoContexto';
import { GrupoAuthService } from '../services/grupo/grupoAuthService';
import { IdentidadeService } from '../services/user/identidadeService';
import { prisma } from '../prismaClient';

/**
 * Lente para HORAS (2026-10-23): as horas são da pessoa (created_by), não do
 * grupo — todo membro registra as suas no anúncio do grupo pela face "Minhas
 * finanças", sem precisar de financeiro/gerenciar. A porta é pertencer ao
 * grupo (com identidade aprovada, como toda ação na lente).
 */
async function resolveGrupoContextoHoras(req: Request, userId: string): Promise<string | null> {
    const raw = req.headers['x-grupo-contexto'];
    const grupoId = typeof raw === 'string' ? raw.trim() : '';
    if (!grupoId) return null;
    if (!/^[0-9a-f-]{36}$/i.test(grupoId)) throw new ForbiddenError('Contexto de grupo inválido');
    const grupo = await prisma.grupo.findUnique({ where: { id: grupoId }, select: { id: true } });
    if (!grupo) throw new NotFoundError('Grupo');
    await IdentidadeService.exigirAprovada(userId);
    if (!(await GrupoAuthService.isMembro(userId, grupoId))) throw new ForbiddenError('Você não faz parte deste grupo');
    return grupoId;
}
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
            const { nome, valor, descricao, data_gasto, responsavel_pessoa_id, imagem_ids } = req.body ?? {};
            const created = await GastoService.add(userId, tipo, req.params[idParam], {
                nome: nome ?? '',
                valor,
                descricao: typeof descricao === 'string' ? descricao : null,
                data_gasto: typeof data_gasto === 'string' ? data_gasto : null,
                responsavel_pessoa_id,
                imagem_ids,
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
    // Comprovante (2026-10-13): anexar / remover foto do gasto de produção.
    addImagem: async (req: Request, res: Response): Promise<void> => {
        try {
            const userId = requireAuth(req, res);
            if (!userId) return;
            const imagemId = typeof req.body?.imagem_id === 'string' ? req.body.imagem_id : '';
            if (!imagemId) { res.status(400).json({ error: 'imagem_id é obrigatório' }); return; }
            res.status(201).json(await GastoService.addImagemGasto(userId, tipo, req.params[idParam], req.params[gastoParam], imagemId));
        } catch (e) { handleServiceError(e, res); }
    },
    removeImagem: async (req: Request, res: Response): Promise<void> => {
        try {
            const userId = requireAuth(req, res);
            if (!userId) return;
            await GastoService.removeImagemGasto(userId, tipo, req.params[idParam], req.params[gastoParam], req.params.imagemLinkId);
            res.status(204).end();
        } catch (e) { handleServiceError(e, res); }
    },
});

const atividade = makeHandlers('atividade', 'atividadeId', 'gastoId');
const planta = makeHandlers('planta', 'plantaId', 'gastoId');

export const listAtividadeGastos = atividade.list;
export const addAtividadeGasto = atividade.add;
export const updateAtividadeGasto = atividade.update;
export const removeAtividadeGasto = atividade.remove;
export const addAtividadeGastoImagem = atividade.addImagem;
export const removeAtividadeGastoImagem = atividade.removeImagem;

export const listPlantaGastos = planta.list;
export const addPlantaGasto = planta.add;
export const updatePlantaGasto = planta.update;
export const removePlantaGasto = planta.remove;
export const addPlantaGastoImagem = planta.addImagem;
export const removePlantaGastoImagem = planta.removeImagem;

/** Undo a soft delete of a gasto (any target type) — author-only. */
export const restoreGasto = async (req: Request, res: Response): Promise<void> => {
    try {
        const userId = requireAuth(req, res);
        if (!userId) return;
        res.json(await GastoService.restoreGasto(userId, req.params.gastoId));
    } catch (e) { handleServiceError(e, res); }
};

/** Soft-deleted gastos + atividades, for the recovery modal. Lente: com
 *  x-grupo-contexto lista os excluídos do grupo (partição do resumo). */
export const listGastosExcluidos = async (req: Request, res: Response): Promise<void> => {
    try {
        const userId = requireAuth(req, res);
        if (!userId) return;
        const grupoId = await resolveGrupoContexto(req, userId, 'financeiro', 'visualizar');
        res.json(await GastoService.listExcluidos(userId, grupoId));
    } catch (e) { handleServiceError(e, res); }
};

/** Alvos a lançamento can attach to: the user's processos of a species/product.
 *  Próprio (membro sem grant financeiro): só os processos de planta/produto dele. */
export const listGastoAlvos = async (req: Request, res: Response): Promise<void> => {
    try {
        const userId = requireAuth(req, res);
        if (!userId) return;
        const ctx = await resolveGrupoContextoFinanceiro(req, userId, 'visualizar');
        res.json(await GastoService.listAlvos(userId, {
            especieId: typeof req.query.especie_id === 'string' ? req.query.especie_id : null,
            produtoArtesanalId: typeof req.query.produto_artesanal_id === 'string' ? req.query.produto_artesanal_id : null,
            produtoVendaId: typeof req.query.produto_venda_id === 'string' ? req.query.produto_venda_id : null,
        }, ctx.grupoId, ctx.proprio ? { pessoaIds: ctx.pessoaIds } : null));
    } catch (e) { handleServiceError(e, res); }
};

/** Inline "add a new one" on the alvo dropdown — creates a bare atividade. */
export const createGastoAlvoAtividade = async (req: Request, res: Response): Promise<void> => {
    try {
        const userId = requireAuth(req, res);
        if (!userId) return;
        const { especie_id, produto_artesanal_id, produto_venda_id, titulo, tipo } = req.body ?? {};
        const grupoId = await resolveGrupoContexto(req, userId, 'financeiro', 'gerenciar');
        // D67: no card do anúncio a produção nova nasce vinculada a ele (caminho da D65).
        if (typeof produto_venda_id === 'string' && produto_venda_id) {
            const r = await ProducaoDoAnuncioService.criar(userId, produto_venda_id, { tipo: 'producao', subtipo: String(titulo ?? '').trim().slice(0, 30) || null }, grupoId);
            res.status(201).json({ tipo: 'atividade', id: r.atividade.id, atividade_tipo: r.atividade.tipo, rotulo: r.atividade.rotulo, data: r.atividade.data });
            return;
        }
        const created = await GastoService.createAtividadeAlvo(userId, {
            especie_id: typeof especie_id === 'string' ? especie_id : null,
            produto_artesanal_id: typeof produto_artesanal_id === 'string' ? produto_artesanal_id : null,
            titulo: titulo ?? '',
            tipo: typeof tipo === 'string' ? tipo : null,
        }, grupoId);
        res.status(201).json(created);
    } catch (e) { handleServiceError(e, res); }
};

/** Manual finance entry ("+ Atividade" on Minhas finanças): a standalone gasto or ganho. */
export const addAtividadeFinanceira = async (req: Request, res: Response): Promise<void> => {
    try {
        const userId = requireAuth(req, res);
        if (!userId) return;
        const { tipo, nome, valor, quantidade, valor_unitario, data_atividade, categoria, processo_rotulo, especie_id, produto_artesanal_id, produto_venda_id, atividade_id, imagem_ids, responsavel_pessoa_id } = req.body ?? {};
        // Lens: writing while in grupo context lands on the grupo's ledger
        // (requires a `financeiro / gerenciar` grant). Próprio (2026-10-14):
        // membro sem o grant lança só no que é dele, em nome próprio — a
        // face "Minhas finanças" da lente.
        const ctx = await resolveGrupoContextoFinanceiro(req, userId, 'gerenciar');
        const created = await GastoService.addAtividade(userId, {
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
    } catch (e) { handleServiceError(e, res); }
};

/**
 * POST /gastos/mover (2026-10-23): move as despesas marcadas num card para
 * outro card (e, opcionalmente, outra "categoria" dentro dele). Lente do
 * grupo: financeiro/gerenciar — mexe no caixa de várias linhas de uma vez.
 */
export const moverGastos = async (req: Request, res: Response): Promise<void> => {
    try {
        const userId = requireAuth(req, res);
        if (!userId) return;
        const grupoId = await resolveGrupoContexto(req, userId, 'financeiro', 'gerenciar');
        const { ids, destino, atividade_id, processo_rotulo } = req.body ?? {};
        res.json(await GastoService.moverGastos(userId, {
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
    } catch (e) { handleServiceError(e, res); }
};

export const updateAtividadeFinanceira = async (req: Request, res: Response): Promise<void> => {
    try {
        const userId = requireAuth(req, res);
        if (!userId) return;
        const { tipo, nome, valor, quantidade, valor_unitario, data_atividade, categoria, processo_rotulo, responsavel_pessoa_id } = req.body ?? {};
        const patch: { tipo?: unknown; nome?: string; valor?: unknown; quantidade?: unknown; valor_unitario?: unknown; data_atividade?: string | null; categoria?: string | null; processo_rotulo?: string | null; responsavel_pessoa_id?: unknown } = {};
        if (responsavel_pessoa_id !== undefined) patch.responsavel_pessoa_id = responsavel_pessoa_id;
        if (tipo !== undefined) patch.tipo = tipo;
        if (nome !== undefined) patch.nome = nome;
        if (valor !== undefined) patch.valor = valor;
        if (quantidade !== undefined) patch.quantidade = quantidade;
        if (valor_unitario !== undefined) patch.valor_unitario = valor_unitario;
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

// ── Atividade avulsa (categoria do ledger com vida própria) ──────────────────
/** "+ atividade econômica": cria a categoria como entidade na hora (find-or-create). */
export const createAtividadeAvulsa = async (req: Request, res: Response): Promise<void> => {
    try {
        const userId = requireAuth(req, res);
        if (!userId) return;
        const { nome, imagem_ids, responsavel_pessoa_id } = req.body ?? {};
        const ctx = await resolveGrupoContextoFinanceiro(req, userId, 'gerenciar');
        res.status(201).json(await GastoService.createAtividadeAvulsa(userId, {
            nome: nome ?? '',
            imagem_ids: Array.isArray(imagem_ids) ? imagem_ids : null,
            responsavel_pessoa_id,
        }, ctx.grupoId, ctx.proprio ? { pessoaIds: ctx.pessoaIds } : null));
    } catch (e) { handleServiceError(e, res); }
};

/** D42 (2026-10-14): PUT /gastos/atividades-avulsas/:id/responsavel — troca "de quem é" (lente do grupo dono, financeiro/gerenciar). */
export const setAtividadeAvulsaResponsavel = async (req: Request, res: Response): Promise<void> => {
    try {
        const userId = requireAuth(req, res);
        if (!userId) return;
        const grupoLente = await resolveGrupoContexto(req, userId, 'financeiro', 'gerenciar');
        res.json(await GastoService.setResponsavelAvulsa(userId, req.params.avulsaId, grupoLente, req.body?.responsavel_pessoa_id ?? null));
    } catch (e) { handleServiceError(e, res); }
};

/** Renomeia a categoria — um UPDATE só; os lançamentos apontam por id. */
export const renameAtividadeAvulsa = async (req: Request, res: Response): Promise<void> => {
    try {
        const userId = requireAuth(req, res);
        if (!userId) return;
        const { nome } = req.body ?? {};
        res.json(await GastoService.renameAtividadeAvulsa(userId, req.params.avulsaId, nome ?? ''));
    } catch (e) { handleServiceError(e, res); }
};

/** Exclui a categoria e move os lançamentos dela para os excluídos. */
export const removeAtividadeAvulsa = async (req: Request, res: Response): Promise<void> => {
    try {
        const userId = requireAuth(req, res);
        if (!userId) return;
        await GastoService.removeAtividadeAvulsa(userId, req.params.avulsaId);
        res.status(204).end();
    } catch (e) { handleServiceError(e, res); }
};

export const addImagemAtividadeAvulsa = async (req: Request, res: Response): Promise<void> => {
    try {
        const userId = requireAuth(req, res); if (!userId) return;
        const { imagem_id } = req.body ?? {};
        if (typeof imagem_id !== 'string') { res.status(400).json({ error: 'imagem_id é obrigatório' }); return; }
        res.status(201).json(await GastoService.addImagemAvulsa(userId, req.params.avulsaId, imagem_id));
    } catch (e) { handleServiceError(e, res); }
};

export const removeImagemAtividadeAvulsa = async (req: Request, res: Response): Promise<void> => {
    try {
        const userId = requireAuth(req, res); if (!userId) return;
        await GastoService.removeImagemAvulsa(userId, req.params.avulsaId, req.params.imagemLinkId);
        res.status(204).end();
    } catch (e) { handleServiceError(e, res); }
};

// ── Horas trabalhadas ("+ hr trabalhada" no card de Minhas finanças) ─────────
export const addHorasTrabalhadas = async (req: Request, res: Response): Promise<void> => {
    try {
        const userId = requireAuth(req, res);
        if (!userId) return;
        const { horas, hora_inicio, hora_fim, nota, data_trabalho, especie_id, produto_artesanal_id, produto_venda_id, atividade_id } = req.body ?? {};
        const grupoId = await resolveGrupoContextoHoras(req, userId);
        const created = await GastoService.addHoras(userId, {
            horas, hora_inicio, hora_fim,
            nota: typeof nota === 'string' ? nota : null,
            data_trabalho: typeof data_trabalho === 'string' ? data_trabalho : null,
            especie_id: typeof especie_id === 'string' ? especie_id : null,
            produto_artesanal_id: typeof produto_artesanal_id === 'string' ? produto_artesanal_id : null,
            produto_venda_id: typeof produto_venda_id === 'string' ? produto_venda_id : null,
            atividade_id: typeof atividade_id === 'string' ? atividade_id : null,
        }, grupoId);
        res.status(201).json(created);
    } catch (e) { handleServiceError(e, res); }
};

export const updateHorasTrabalhadas = async (req: Request, res: Response): Promise<void> => {
    try {
        const userId = requireAuth(req, res);
        if (!userId) return;
        const { horas, hora_inicio, hora_fim, nota, data_trabalho, atividade_id } = req.body ?? {};
        const patch: { horas?: unknown; hora_inicio?: unknown; hora_fim?: unknown; nota?: string | null; data_trabalho?: string | null; atividade_id?: string | null } = {};
        if (horas !== undefined) patch.horas = horas;
        if (hora_inicio !== undefined) patch.hora_inicio = hora_inicio;
        if (hora_fim !== undefined) patch.hora_fim = hora_fim;
        if (nota !== undefined) patch.nota = typeof nota === 'string' ? nota : null;
        if (data_trabalho !== undefined) patch.data_trabalho = typeof data_trabalho === 'string' ? data_trabalho : null;
        if (atividade_id !== undefined) patch.atividade_id = typeof atividade_id === 'string' ? atividade_id : null;
        res.json(await GastoService.updateHoras(userId, req.params.registroId, patch));
    } catch (e) { handleServiceError(e, res); }
};

/** Gráfico semanal (2026-10-23): as minhas horas num período, com horário e card. */
export const listHorasPeriodo = async (req: Request, res: Response): Promise<void> => {
    try {
        const userId = requireAuth(req, res);
        if (!userId) return;
        const grupoId = await resolveGrupoContextoHoras(req, userId);
        const q = (k: string) => (typeof req.query[k] === 'string' ? req.query[k] as string : null);
        res.json(await GastoService.horasPeriodo(userId, {
            de: q('de') ?? '', ate: q('ate') ?? '',
            especieId: q('especie_id'), produtoArtesanalId: q('produto_artesanal_id'), produtoVendaId: q('produto_venda_id'),
        }, grupoId));
    } catch (e) { handleServiceError(e, res); }
};

export const removeHorasTrabalhadas = async (req: Request, res: Response): Promise<void> => {
    try {
        const userId = requireAuth(req, res);
        if (!userId) return;
        await GastoService.removeHoras(userId, req.params.registroId);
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
        // Filtro "de quem é" (2026-10-14): 'eu' | 'grupo' | id de pessoa.
        const dono = typeof req.query.dono === 'string' && req.query.dono.trim() ? req.query.dono.trim() : null;
        // Lens: with x-grupo-contexto the same route serves the grupo's shared
        // ledger (requires an accepted `financeiro` grant). `dono=eu` abre a
        // porta do próprio: todo membro vê a PRÓPRIA fatia do ledger (a face
        // "Minhas finanças"), sem grant — o serviço recorta por pessoa.
        if (dono === 'eu') {
            const ctx = await resolveGrupoContextoFinanceiro(req, userId, 'visualizar');
            res.json(await GastoService.resumo(userId, { from, to, dono }, ctx.grupoId, ctx.proprio ? { pessoaIds: ctx.pessoaIds } : null));
            return;
        }
        const grupoId = await resolveGrupoContexto(req, userId, 'financeiro', 'visualizar');
        res.json(await GastoService.resumo(userId, { from, to, dono }, grupoId));
    } catch (e) { handleServiceError(e, res); }
};


/**
 * Visão "Comissão" de Finanças do grupo (2026-10-13): a parte do grupo nas
 * vendas dos membros no período. Mesma autorização do ledger do grupo
 * (financeiro/visualizar pela lente); fora da lente não existe.
 */
export const getGastosResumoComissao = async (req: Request, res: Response): Promise<void> => {
    try {
        const userId = requireAuth(req, res);
        if (!userId) return;
        const grupoId = await resolveGrupoContexto(req, userId, 'financeiro', 'visualizar');
        if (!grupoId) {
            res.status(400).json({ error: 'Esta visão só existe no contexto de grupo' });
            return;
        }
        const from = typeof req.query.from === 'string' ? req.query.from : null;
        const to = typeof req.query.to === 'string' ? req.query.to : null;
        res.json(await GastoService.resumoComissao(grupoId, { from, to }));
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
