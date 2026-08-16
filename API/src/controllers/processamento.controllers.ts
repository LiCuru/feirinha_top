import { Request, Response } from 'express';
import { ProcessamentoService } from '../services/processamento/processamentoService';
import { resolveGrupoContexto } from '../middleware/grupoContexto';
import { ProcessamentoImagemService } from '../services/processamento/processamentoImagemService';
import { ProcessamentoComentarioService } from '../services/processamento/processamentoComentarioService';
import { handleServiceError } from '../middleware/errorHandler';
import '../middleware/sessionAuth';

const requireAuth = (req: Request, res: Response): string | null => {
    if (!req.user) {
        res.status(401).json({ error: 'Usuário não autenticado' });
        return null;
    }
    return String(req.user.id);
};

export const createProcessamento = async (req: Request, res: Response): Promise<void> => {
    try {
        const userId = requireAuth(req, res);
        if (!userId) return;
        const {
            colheita_id, produto_artesanal_id, especie_id, especie_nome_cientifico, grupo_id,
            tipo, data_processamento, taxa_germinacao, lote, descricao, imagem_id, imagem_ids,
        } = req.body ?? {};
        const processamento = await ProcessamentoService.create(userId, {
            colheita_id: typeof colheita_id === 'string' ? colheita_id : undefined,
            produto_artesanal_id: typeof produto_artesanal_id === 'string' ? produto_artesanal_id : undefined,
            especie_id: typeof especie_id === 'string' ? especie_id : undefined,
            especie_nome_cientifico: typeof especie_nome_cientifico === 'string' ? especie_nome_cientifico : undefined,
            grupo_id: grupo_id ?? null,
            tipo: typeof tipo === 'string' ? tipo : null,
            data_processamento: typeof data_processamento === 'string' ? data_processamento : null,
            taxa_germinacao: taxa_germinacao ?? null,
            lote: typeof lote === 'string' ? lote : null,
            descricao: typeof descricao === 'string' ? descricao : null,
            imagem_id: typeof imagem_id === 'string' ? imagem_id : undefined,
            imagem_ids: Array.isArray(imagem_ids) ? imagem_ids : undefined,
        });
        res.status(201).json({ message: 'Processamento criado com sucesso', processamento });
    } catch (e) { handleServiceError(e, res); }
};

export const listMyProcessamentos = async (req: Request, res: Response): Promise<void> => {
    try {
        const userId = requireAuth(req, res);
        if (!userId) return;
        // Lente: pessoal = só processamentos fora de grupo; grupo = os do
        // grupo + os pessoais do usuário (ponte da vinculação de produção).
        const grupoId = await resolveGrupoContexto(req, userId, 'producao', 'visualizar');
        res.json(await ProcessamentoService.listMine(userId, grupoId));
    } catch (e) { handleServiceError(e, res); }
};

export const listPublicProcessamentos = async (req: Request, res: Response): Promise<void> => {
    try {
        const userId = requireAuth(req, res);
        if (!userId) return;
        res.json(await ProcessamentoService.listPublic(userId));
    } catch (e) { handleServiceError(e, res); }
};

export const listProcessamentosByColheita = async (req: Request, res: Response): Promise<void> => {
    try {
        const userId = requireAuth(req, res);
        if (!userId) return;
        res.json(await ProcessamentoService.listByColheita(userId, req.params.colheitaId));
    } catch (e) { handleServiceError(e, res); }
};

export const listDeletedProcessamentosByColheita = async (req: Request, res: Response): Promise<void> => {
    try {
        const userId = requireAuth(req, res);
        if (!userId) return;
        res.json(await ProcessamentoService.listDeletedByColheita(userId, req.params.colheitaId));
    } catch (e) { handleServiceError(e, res); }
};

export const listProcessamentosByPlanta = async (req: Request, res: Response): Promise<void> => {
    try {
        const userId = requireAuth(req, res);
        if (!userId) return;
        res.json(await ProcessamentoService.listByPlanta(userId, req.params.plantaId));
    } catch (e) { handleServiceError(e, res); }
};

export const listDeletedProcessamentosByPlanta = async (req: Request, res: Response): Promise<void> => {
    try {
        const userId = requireAuth(req, res);
        if (!userId) return;
        res.json(await ProcessamentoService.listDeletedByPlanta(userId, req.params.plantaId));
    } catch (e) { handleServiceError(e, res); }
};

export const getProcessamento = async (req: Request, res: Response): Promise<void> => {
    try {
        const userId = requireAuth(req, res);
        if (!userId) return;
        res.json(await ProcessamentoService.getById(req.params.processamentoId, userId));
    } catch (e) { handleServiceError(e, res); }
};

export const setProcessamentoPublic = async (req: Request, res: Response): Promise<void> => {
    try {
        const userId = requireAuth(req, res);
        if (!userId) return;
        res.json(await ProcessamentoService.setPublic(req.params.processamentoId, userId, !!req.body?.public));
    } catch (e) { handleServiceError(e, res); }
};

export const setProcessamentoVisibility = async (req: Request, res: Response): Promise<void> => {
    try {
        const userId = requireAuth(req, res);
        if (!userId) return;
        res.json(await ProcessamentoService.setVisibility(req.params.processamentoId, userId, req.body?.visibility));
    } catch (e) { handleServiceError(e, res); }
};

export const setProcessamentoTaxa = async (req: Request, res: Response): Promise<void> => {
    try {
        const userId = requireAuth(req, res);
        if (!userId) return;
        res.json(await ProcessamentoService.setTaxaGerminacao(req.params.processamentoId, userId, req.body?.taxa_germinacao));
    } catch (e) { handleServiceError(e, res); }
};

export const setProcessamentoLote = async (req: Request, res: Response): Promise<void> => {
    try {
        const userId = requireAuth(req, res);
        if (!userId) return;
        res.json(await ProcessamentoService.setLote(req.params.processamentoId, userId, req.body?.lote));
    } catch (e) { handleServiceError(e, res); }
};

export const removeProcessamento = async (req: Request, res: Response): Promise<void> => {
    try {
        const userId = requireAuth(req, res);
        if (!userId) return;
        await ProcessamentoService.remove(req.params.processamentoId, userId);
        res.status(204).end();
    } catch (e) { handleServiceError(e, res); }
};

export const restoreProcessamento = async (req: Request, res: Response): Promise<void> => {
    try {
        const userId = requireAuth(req, res);
        if (!userId) return;
        await ProcessamentoService.restore(req.params.processamentoId, userId);
        res.status(204).end();
    } catch (e) { handleServiceError(e, res); }
};

export const linkProcessamentoColheita = async (req: Request, res: Response): Promise<void> => {
    try {
        const userId = requireAuth(req, res);
        if (!userId) return;
        await ProcessamentoService.linkColheita(req.params.processamentoId, userId, req.body?.colheita_id);
        res.status(204).end();
    } catch (e) { handleServiceError(e, res); }
};

export const unlinkProcessamentoColheita = async (req: Request, res: Response): Promise<void> => {
    try {
        const userId = requireAuth(req, res);
        if (!userId) return;
        await ProcessamentoService.unlinkColheita(req.params.processamentoId, userId);
        res.status(204).end();
    } catch (e) { handleServiceError(e, res); }
};

export const linkProcessamentoProdutoArtesanal = async (req: Request, res: Response): Promise<void> => {
    try {
        const userId = requireAuth(req, res);
        if (!userId) return;
        await ProcessamentoService.linkProdutoArtesanal(req.params.processamentoId, userId, req.body?.produto_artesanal_id);
        res.status(204).end();
    } catch (e) { handleServiceError(e, res); }
};

export const unlinkProcessamentoProdutoArtesanal = async (req: Request, res: Response): Promise<void> => {
    try {
        const userId = requireAuth(req, res);
        if (!userId) return;
        await ProcessamentoService.unlinkProdutoArtesanal(req.params.processamentoId, userId);
        res.status(204).end();
    } catch (e) { handleServiceError(e, res); }
};

// Produto-artesanal-scoped processamento listings.
export const listProcessamentosByProdutoArtesanal = async (req: Request, res: Response): Promise<void> => {
    try {
        const userId = requireAuth(req, res);
        if (!userId) return;
        res.json(await ProcessamentoService.listByProdutoArtesanal(userId, req.params.produtoArtesanalId));
    } catch (e) { handleServiceError(e, res); }
};

export const listDeletedProcessamentosByProdutoArtesanal = async (req: Request, res: Response): Promise<void> => {
    try {
        const userId = requireAuth(req, res);
        if (!userId) return;
        res.json(await ProcessamentoService.listDeletedByProdutoArtesanal(userId, req.params.produtoArtesanalId));
    } catch (e) { handleServiceError(e, res); }
};

// ── Imagens ────────────────────────────────────────────────────────────────

export const listProcessamentoImagens = async (req: Request, res: Response): Promise<void> => {
    try {
        const userId = requireAuth(req, res);
        if (!userId) return;
        res.json(await ProcessamentoImagemService.list(userId, req.params.processamentoId));
    } catch (e) { handleServiceError(e, res); }
};

export const addProcessamentoImagem = async (req: Request, res: Response): Promise<void> => {
    try {
        const userId = requireAuth(req, res);
        if (!userId) return;
        const { imagem_id, principal, data_da_imagem } = req.body ?? {};
        const img = await ProcessamentoImagemService.add(userId, req.params.processamentoId, imagem_id, {
            makePrincipal: !!principal,
            dataDaImagem: typeof data_da_imagem === 'string' ? data_da_imagem : null,
        });
        res.status(201).json(img);
    } catch (e) { handleServiceError(e, res); }
};

export const setProcessamentoImagemPrincipal = async (req: Request, res: Response): Promise<void> => {
    try {
        const userId = requireAuth(req, res);
        if (!userId) return;
        await ProcessamentoImagemService.setPrincipal(userId, req.params.processamentoId, req.params.processamentoImagemId);
        res.status(204).end();
    } catch (e) { handleServiceError(e, res); }
};

export const removeProcessamentoImagem = async (req: Request, res: Response): Promise<void> => {
    try {
        const userId = requireAuth(req, res);
        if (!userId) return;
        await ProcessamentoImagemService.remove(userId, req.params.processamentoId, req.params.processamentoImagemId);
        res.status(204).end();
    } catch (e) { handleServiceError(e, res); }
};

// ── Comentários ────────────────────────────────────────────────────────────

export const listProcessamentoComentarios = async (req: Request, res: Response): Promise<void> => {
    try {
        const userId = requireAuth(req, res);
        if (!userId) return;
        res.json(await ProcessamentoComentarioService.list(userId, req.params.processamentoId));
    } catch (e) { handleServiceError(e, res); }
};

export const addProcessamentoComentario = async (req: Request, res: Response): Promise<void> => {
    try {
        const userId = requireAuth(req, res);
        if (!userId) return;
        const { comentario, data_do_comentario } = req.body ?? {};
        const created = await ProcessamentoComentarioService.add(
            userId,
            req.params.processamentoId,
            comentario ?? '',
            typeof data_do_comentario === 'string' ? data_do_comentario : null,
        );
        res.status(201).json(created);
    } catch (e) { handleServiceError(e, res); }
};

export const removeProcessamentoComentario = async (req: Request, res: Response): Promise<void> => {
    try {
        const userId = requireAuth(req, res);
        if (!userId) return;
        await ProcessamentoComentarioService.remove(userId, req.params.processamentoId, req.params.processamentoComentarioId);
        res.status(204).end();
    } catch (e) { handleServiceError(e, res); }
};

// ── Vitrine deslogada ────────────────────────────────────────────────────────
// Mesma regra do plantio: leitura sem login, só do que é super_public.

export const getProcessamentoPublic = async (req: Request, res: Response): Promise<void> => {
    try { res.json(await ProcessamentoService.getById(req.params.processamentoId, null)); }
    catch (e) { handleServiceError(e, res); }
};

export const listProcessamentoImagensPublic = async (req: Request, res: Response): Promise<void> => {
    try { res.json(await ProcessamentoImagemService.list(null, req.params.processamentoId)); }
    catch (e) { handleServiceError(e, res); }
};

export const listProcessamentoComentariosPublic = async (req: Request, res: Response): Promise<void> => {
    try { res.json(await ProcessamentoComentarioService.list(null, req.params.processamentoId)); }
    catch (e) { handleServiceError(e, res); }
};

export const listProcessamentosByColheitaPublic = async (req: Request, res: Response): Promise<void> => {
    try { res.json(await ProcessamentoService.listByColheita(null, req.params.colheitaId)); }
    catch (e) { handleServiceError(e, res); }
};
