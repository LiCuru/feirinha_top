import { Request, Response } from 'express';
import { AtividadeService, isAtividadeTipo, AtividadeTipo } from '../services/atividade/atividadeService';
import { AtividadeImagemService } from '../services/atividade/atividadeImagemService';
import { AtividadeComentarioService } from '../services/atividade/atividadeComentarioService';
import { UnidadeService } from '../services/colheita/unidadeService';
import { resolveGrupoContexto } from '../middleware/grupoContexto';
import { handleServiceError } from '../middleware/errorHandler';
import '../middleware/sessionAuth';

const requireAuth = (req: Request, res: Response): string | null => {
    if (!req.user) {
        res.status(401).json({ error: 'Usuário não autenticado' });
        return null;
    }
    return String(req.user.id);
};

const str = (v: unknown): string | undefined => (typeof v === 'string' ? v : undefined);
const strOrNull = (v: unknown): string | null => (typeof v === 'string' ? v : null);
const tipoQuery = (req: Request): AtividadeTipo | null => (isAtividadeTipo(req.query.tipo) ? req.query.tipo : null);

// ── CRUD ─────────────────────────────────────────────────────────────────────

export const createAtividade = async (req: Request, res: Response): Promise<void> => {
    try {
        const userId = requireAuth(req, res);
        if (!userId) return;
        // Lente: o pertencimento (grupo_id) vem SÓ do header x-grupo-contexto,
        // autorizado aqui — nunca do body, que deixava qualquer um carimbar um
        // grupo alheio. O serviço confere que o pai está na mesma lente.
        const grupoId = await resolveGrupoContexto(req, userId, 'producao', 'gerenciar');
        const b = req.body ?? {};
        const atividade = await AtividadeService.create(userId, {
            tipo: b.tipo,
            subtipo: strOrNull(b.subtipo),
            planta_ou_semente_id: str(b.planta_ou_semente_id) ?? null,
            produto_artesanal_id: str(b.produto_artesanal_id) ?? null,
            origem_id: str(b.origem_id) ?? null,
            especie_id: str(b.especie_id) ?? null,
            especie_nome_cientifico: str(b.especie_nome_cientifico) ?? null,
            localizacao_id: str(b.localizacao_id) ?? null,
            data: strOrNull(b.data),
            quantidade: b.quantidade ?? null,
            unidade_id: str(b.unidade_id) ?? null,
            lote: strOrNull(b.lote),
            taxa_germinacao: b.taxa_germinacao ?? null,
            descricao: strOrNull(b.descricao),
            imagem_id: str(b.imagem_id),
            imagem_ids: Array.isArray(b.imagem_ids) ? b.imagem_ids : undefined,
            horas: b.horas ?? null,
        }, grupoId);
        res.status(201).json({ message: 'Atividade criada com sucesso', atividade });
    } catch (e) { handleServiceError(e, res); }
};

export const listMyAtividades = async (req: Request, res: Response): Promise<void> => {
    try {
        const userId = requireAuth(req, res);
        if (!userId) return;
        // Lente: pessoal = só fora de grupo; com x-grupo-contexto (grant
        // producao) = só as do grupo — partição estrita, como nas finanças.
        const grupoId = await resolveGrupoContexto(req, userId, 'producao', 'visualizar');
        res.json(await AtividadeService.listMine(userId, grupoId, tipoQuery(req)));
    } catch (e) { handleServiceError(e, res); }
};

export const listPublicAtividades = async (req: Request, res: Response): Promise<void> => {
    try {
        const userId = requireAuth(req, res);
        if (!userId) return;
        res.json(await AtividadeService.listPublic(userId, 50, tipoQuery(req)));
    } catch (e) { handleServiceError(e, res); }
};

export const getAtividade = async (req: Request, res: Response): Promise<void> => {
    try {
        const userId = requireAuth(req, res);
        if (!userId) return;
        res.json(await AtividadeService.getById(req.params.atividadeId, userId));
    } catch (e) { handleServiceError(e, res); }
};

export const updateAtividade = async (req: Request, res: Response): Promise<void> => {
    try {
        const userId = requireAuth(req, res);
        if (!userId) return;
        const b = req.body ?? {};
        const patch: Record<string, unknown> = {};
        for (const k of ['subtipo', 'data', 'quantidade', 'unidade_id', 'lote', 'taxa_germinacao', 'descricao', 'localizacao_id']) {
            if (b[k] !== undefined) patch[k] = b[k];
        }
        res.json(await AtividadeService.update(req.params.atividadeId, userId, patch));
    } catch (e) { handleServiceError(e, res); }
};

export const setAtividadePublic = async (req: Request, res: Response): Promise<void> => {
    try {
        const userId = requireAuth(req, res);
        if (!userId) return;
        res.json(await AtividadeService.setPublic(req.params.atividadeId, userId, !!req.body?.public));
    } catch (e) { handleServiceError(e, res); }
};

export const setAtividadeVisibility = async (req: Request, res: Response): Promise<void> => {
    try {
        const userId = requireAuth(req, res);
        if (!userId) return;
        res.json(await AtividadeService.setVisibility(req.params.atividadeId, userId, req.body?.visibility));
    } catch (e) { handleServiceError(e, res); }
};

export const linkAtividadeOrigem = async (req: Request, res: Response): Promise<void> => {
    try {
        const userId = requireAuth(req, res);
        if (!userId) return;
        await AtividadeService.setOrigem(req.params.atividadeId, userId, req.body?.origem_id);
        res.status(204).end();
    } catch (e) { handleServiceError(e, res); }
};

export const unlinkAtividadeOrigem = async (req: Request, res: Response): Promise<void> => {
    try {
        const userId = requireAuth(req, res);
        if (!userId) return;
        await AtividadeService.unlinkOrigem(req.params.atividadeId, userId);
        res.status(204).end();
    } catch (e) { handleServiceError(e, res); }
};

export const linkAtividadeProdutoArtesanal = async (req: Request, res: Response): Promise<void> => {
    try {
        const userId = requireAuth(req, res);
        if (!userId) return;
        await AtividadeService.setProdutoArtesanal(req.params.atividadeId, userId, req.body?.produto_artesanal_id);
        res.status(204).end();
    } catch (e) { handleServiceError(e, res); }
};

export const unlinkAtividadeProdutoArtesanal = async (req: Request, res: Response): Promise<void> => {
    try {
        const userId = requireAuth(req, res);
        if (!userId) return;
        await AtividadeService.unlinkProdutoArtesanal(req.params.atividadeId, userId);
        res.status(204).end();
    } catch (e) { handleServiceError(e, res); }
};

export const removeAtividade = async (req: Request, res: Response): Promise<void> => {
    try {
        const userId = requireAuth(req, res);
        if (!userId) return;
        await AtividadeService.remove(req.params.atividadeId, userId);
        res.status(204).end();
    } catch (e) { handleServiceError(e, res); }
};

export const restoreAtividade = async (req: Request, res: Response): Promise<void> => {
    try {
        const userId = requireAuth(req, res);
        if (!userId) return;
        await AtividadeService.restore(req.params.atividadeId, userId);
        res.status(204).end();
    } catch (e) { handleServiceError(e, res); }
};

/** Catálogo de unidades (kg, maço, …) para a quantidade da colheita. */
export const listUnidades = async (req: Request, res: Response): Promise<void> => {
    try {
        const userId = requireAuth(req, res);
        if (!userId) return;
        res.json(await UnidadeService.list());
    } catch (e) { handleServiceError(e, res); }
};

// ── Listas escopadas ─────────────────────────────────────────────────────────

export const listAtividadesByPlanta = async (req: Request, res: Response): Promise<void> => {
    try {
        const userId = requireAuth(req, res);
        if (!userId) return;
        res.json(await AtividadeService.listByPlanta(userId, req.params.plantaId, tipoQuery(req)));
    } catch (e) { handleServiceError(e, res); }
};

export const listDeletedAtividadesByPlanta = async (req: Request, res: Response): Promise<void> => {
    try {
        const userId = requireAuth(req, res);
        if (!userId) return;
        res.json(await AtividadeService.listDeletedByPlanta(userId, req.params.plantaId, tipoQuery(req)));
    } catch (e) { handleServiceError(e, res); }
};

export const listAtividadesByProdutoArtesanal = async (req: Request, res: Response): Promise<void> => {
    try {
        const userId = requireAuth(req, res);
        if (!userId) return;
        res.json(await AtividadeService.listByProdutoArtesanal(userId, req.params.produtoArtesanalId));
    } catch (e) { handleServiceError(e, res); }
};

export const listDeletedAtividadesByProdutoArtesanal = async (req: Request, res: Response): Promise<void> => {
    try {
        const userId = requireAuth(req, res);
        if (!userId) return;
        res.json(await AtividadeService.listDeletedByProdutoArtesanal(userId, req.params.produtoArtesanalId));
    } catch (e) { handleServiceError(e, res); }
};

export const listAtividadeDerivadas = async (req: Request, res: Response): Promise<void> => {
    try {
        const userId = requireAuth(req, res);
        if (!userId) return;
        res.json(await AtividadeService.listDerivadas(userId, req.params.atividadeId));
    } catch (e) { handleServiceError(e, res); }
};

export const listDeletedAtividadeDerivadas = async (req: Request, res: Response): Promise<void> => {
    try {
        const userId = requireAuth(req, res);
        if (!userId) return;
        res.json(await AtividadeService.listDeletedDerivadas(userId, req.params.atividadeId));
    } catch (e) { handleServiceError(e, res); }
};

// ── Imagens ──────────────────────────────────────────────────────────────────

export const listAtividadeImagens = async (req: Request, res: Response): Promise<void> => {
    try {
        const userId = requireAuth(req, res);
        if (!userId) return;
        res.json(await AtividadeImagemService.list(userId, req.params.atividadeId));
    } catch (e) { handleServiceError(e, res); }
};

export const addAtividadeImagem = async (req: Request, res: Response): Promise<void> => {
    try {
        const userId = requireAuth(req, res);
        if (!userId) return;
        const { imagem_id, principal, data_da_imagem } = req.body ?? {};
        const img = await AtividadeImagemService.add(userId, req.params.atividadeId, imagem_id, {
            makePrincipal: !!principal,
            dataDaImagem: strOrNull(data_da_imagem),
        });
        res.status(201).json(img);
    } catch (e) { handleServiceError(e, res); }
};

export const setAtividadeImagemPrincipal = async (req: Request, res: Response): Promise<void> => {
    try {
        const userId = requireAuth(req, res);
        if (!userId) return;
        await AtividadeImagemService.setPrincipal(userId, req.params.atividadeId, req.params.atividadeImagemId);
        res.status(204).end();
    } catch (e) { handleServiceError(e, res); }
};

export const removeAtividadeImagem = async (req: Request, res: Response): Promise<void> => {
    try {
        const userId = requireAuth(req, res);
        if (!userId) return;
        await AtividadeImagemService.remove(userId, req.params.atividadeId, req.params.atividadeImagemId);
        res.status(204).end();
    } catch (e) { handleServiceError(e, res); }
};

// ── Comentários ──────────────────────────────────────────────────────────────

export const listAtividadeComentarios = async (req: Request, res: Response): Promise<void> => {
    try {
        const userId = requireAuth(req, res);
        if (!userId) return;
        res.json(await AtividadeComentarioService.list(userId, req.params.atividadeId));
    } catch (e) { handleServiceError(e, res); }
};

export const addAtividadeComentario = async (req: Request, res: Response): Promise<void> => {
    try {
        const userId = requireAuth(req, res);
        if (!userId) return;
        const { comentario, data_do_comentario } = req.body ?? {};
        res.status(201).json(await AtividadeComentarioService.add(userId, req.params.atividadeId, comentario ?? '', strOrNull(data_do_comentario)));
    } catch (e) { handleServiceError(e, res); }
};

export const removeAtividadeComentario = async (req: Request, res: Response): Promise<void> => {
    try {
        const userId = requireAuth(req, res);
        if (!userId) return;
        await AtividadeComentarioService.remove(userId, req.params.atividadeId, req.params.atividadeComentarioId);
        res.status(204).end();
    } catch (e) { handleServiceError(e, res); }
};

// ── Horas trabalhadas ────────────────────────────────────────────────────────

export const listAtividadeHoras = async (req: Request, res: Response): Promise<void> => {
    try {
        const userId = requireAuth(req, res);
        if (!userId) return;
        res.json(await AtividadeService.listHoras(userId, req.params.atividadeId));
    } catch (e) { handleServiceError(e, res); }
};

export const addAtividadeHoras = async (req: Request, res: Response): Promise<void> => {
    try {
        const userId = requireAuth(req, res);
        if (!userId) return;
        const { horas, nota, data_trabalho } = req.body ?? {};
        res.status(201).json(await AtividadeService.addHoras(userId, req.params.atividadeId, {
            horas, nota: strOrNull(nota), data_trabalho: strOrNull(data_trabalho),
        }));
    } catch (e) { handleServiceError(e, res); }
};

// ── Vitrine deslogada ────────────────────────────────────────────────────────
// Leitura SEM autenticação dos registros de proveniência linkados em anúncios
// (promovidos a public ao vincular). viewer null → só o degrau public.

export const getAtividadePublic = async (req: Request, res: Response): Promise<void> => {
    try { res.json(await AtividadeService.getById(req.params.atividadeId, null)); }
    catch (e) { handleServiceError(e, res); }
};

export const listAtividadeImagensPublic = async (req: Request, res: Response): Promise<void> => {
    try { res.json(await AtividadeImagemService.list(null, req.params.atividadeId)); }
    catch (e) { handleServiceError(e, res); }
};

export const listAtividadeComentariosPublic = async (req: Request, res: Response): Promise<void> => {
    try { res.json(await AtividadeComentarioService.list(null, req.params.atividadeId)); }
    catch (e) { handleServiceError(e, res); }
};

export const listAtividadeDerivadasPublic = async (req: Request, res: Response): Promise<void> => {
    try { res.json(await AtividadeService.listDerivadas(null, req.params.atividadeId)); }
    catch (e) { handleServiceError(e, res); }
};
