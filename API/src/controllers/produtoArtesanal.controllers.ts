import { Request, Response } from 'express';
import { ProdutoArtesanalService } from '../services/produtoArtesanal/produtoArtesanalService';
import { ProdutoArtesanalNomeService } from '../services/produtoArtesanal/produtoArtesanalNomeService';
import { ProdutoArtesanalDescricaoService } from '../services/produtoArtesanal/produtoArtesanalDescricaoService';
import { ProdutoArtesanalImagemService } from '../services/produtoArtesanal/produtoArtesanalImagemService';
import { handleServiceError } from '../middleware/errorHandler';
import '../middleware/sessionAuth';

const requireAuth = (req: Request, res: Response): string | null => {
    if (!req.user) {
        res.status(401).json({ error: 'Usuário não autenticado' });
        return null;
    }
    return String(req.user.id);
};

// ── Produto artesanal CRUD ───────────────────────────────────────────────────

export const createProdutoArtesanal = async (req: Request, res: Response): Promise<void> => {
    try {
        const userId = requireAuth(req, res);
        if (!userId) return;
        const { nome, descricao, imagem_id, imagem_ids } = req.body ?? {};
        const produto = await ProdutoArtesanalService.create(userId, {
            nome,
            descricao: typeof descricao === 'string' ? descricao : null,
            imagem_id: typeof imagem_id === 'string' ? imagem_id : undefined,
            imagem_ids: Array.isArray(imagem_ids) ? imagem_ids : undefined,
        });
        res.status(201).json({ message: 'Produto artesanal criado com sucesso', produto });
    } catch (e) { handleServiceError(e, res); }
};

export const listMyProdutosArtesanais = async (req: Request, res: Response): Promise<void> => {
    try {
        const userId = requireAuth(req, res);
        if (!userId) return;
        res.json(await ProdutoArtesanalService.listMine(userId));
    } catch (e) { handleServiceError(e, res); }
};

export const listPublicProdutosArtesanais = async (req: Request, res: Response): Promise<void> => {
    try {
        const userId = requireAuth(req, res);
        if (!userId) return;
        res.json(await ProdutoArtesanalService.listPublic(userId));
    } catch (e) { handleServiceError(e, res); }
};

export const listDeletedProdutosArtesanais = async (req: Request, res: Response): Promise<void> => {
    try {
        const userId = requireAuth(req, res);
        if (!userId) return;
        res.json(await ProdutoArtesanalService.listDeleted(userId));
    } catch (e) { handleServiceError(e, res); }
};

export const getProdutoArtesanal = async (req: Request, res: Response): Promise<void> => {
    try {
        const userId = requireAuth(req, res);
        if (!userId) return;
        res.json(await ProdutoArtesanalService.getById(req.params.produtoArtesanalId, userId));
    } catch (e) { handleServiceError(e, res); }
};

export const setProdutoArtesanalPublic = async (req: Request, res: Response): Promise<void> => {
    try {
        const userId = requireAuth(req, res);
        if (!userId) return;
        res.json(await ProdutoArtesanalService.setPublic(req.params.produtoArtesanalId, userId, !!req.body?.public));
    } catch (e) { handleServiceError(e, res); }
};

export const setProdutoArtesanalVisibility = async (req: Request, res: Response): Promise<void> => {
    try {
        const userId = requireAuth(req, res);
        if (!userId) return;
        res.json(await ProdutoArtesanalService.setVisibility(req.params.produtoArtesanalId, userId, req.body?.visibility));
    } catch (e) { handleServiceError(e, res); }
};

export const removeProdutoArtesanal = async (req: Request, res: Response): Promise<void> => {
    try {
        const userId = requireAuth(req, res);
        if (!userId) return;
        await ProdutoArtesanalService.remove(req.params.produtoArtesanalId, userId);
        res.status(204).end();
    } catch (e) { handleServiceError(e, res); }
};

export const restoreProdutoArtesanal = async (req: Request, res: Response): Promise<void> => {
    try {
        const userId = requireAuth(req, res);
        if (!userId) return;
        await ProdutoArtesanalService.restore(req.params.produtoArtesanalId, userId);
        res.status(204).end();
    } catch (e) { handleServiceError(e, res); }
};

// ── Sub-resources ────────────────────────────────────────────────────────────

export const updateProdutoArtesanalNome = async (req: Request, res: Response): Promise<void> => {
    try {
        const userId = requireAuth(req, res);
        if (!userId) return;
        res.json(await ProdutoArtesanalNomeService.update(req.params.produtoArtesanalId, userId, req.body?.nome ?? ''));
    } catch (e) { handleServiceError(e, res); }
};

export const updateProdutoArtesanalDescricao = async (req: Request, res: Response): Promise<void> => {
    try {
        const userId = requireAuth(req, res);
        if (!userId) return;
        res.json(await ProdutoArtesanalDescricaoService.update(req.params.produtoArtesanalId, userId, req.body?.descricao ?? ''));
    } catch (e) { handleServiceError(e, res); }
};

export const listProdutoArtesanalImagens = async (req: Request, res: Response): Promise<void> => {
    try {
        const userId = requireAuth(req, res);
        if (!userId) return;
        res.json(await ProdutoArtesanalImagemService.list(userId, req.params.produtoArtesanalId));
    } catch (e) { handleServiceError(e, res); }
};

export const addProdutoArtesanalImagem = async (req: Request, res: Response): Promise<void> => {
    try {
        const userId = requireAuth(req, res);
        if (!userId) return;
        const { imagem_id, principal } = req.body ?? {};
        const img = await ProdutoArtesanalImagemService.add(userId, req.params.produtoArtesanalId, imagem_id, !!principal);
        res.status(201).json(img);
    } catch (e) { handleServiceError(e, res); }
};

export const setProdutoArtesanalImagemPrincipal = async (req: Request, res: Response): Promise<void> => {
    try {
        const userId = requireAuth(req, res);
        if (!userId) return;
        await ProdutoArtesanalImagemService.setPrincipal(userId, req.params.produtoArtesanalId, req.params.produtoArtesanalImagemId);
        res.status(204).end();
    } catch (e) { handleServiceError(e, res); }
};

export const removeProdutoArtesanalImagem = async (req: Request, res: Response): Promise<void> => {
    try {
        const userId = requireAuth(req, res);
        if (!userId) return;
        await ProdutoArtesanalImagemService.remove(userId, req.params.produtoArtesanalId, req.params.produtoArtesanalImagemId);
        res.status(204).end();
    } catch (e) { handleServiceError(e, res); }
};
