import { Request, Response } from 'express';
import { ColheitaService } from '../services/colheita/colheitaService';
import { resolveGrupoContexto } from '../middleware/grupoContexto';
import { ColheitaImagemService } from '../services/colheita/colheitaImagemService';
import { ColheitaComentarioService } from '../services/colheita/colheitaComentarioService';
import { UnidadeService } from '../services/colheita/unidadeService';
import { handleServiceError } from '../middleware/errorHandler';
import '../middleware/sessionAuth';

const requireAuth = (req: Request, res: Response): string | null => {
    if (!req.user) {
        res.status(401).json({ error: 'Usuário não autenticado' });
        return null;
    }
    return String(req.user.id);
};

export const createColheita = async (req: Request, res: Response): Promise<void> => {
    try {
        const userId = requireAuth(req, res);
        if (!userId) return;
        const {
            plantio_id, especie_id, especie_nome_cientifico, grupo_id,
            data_colheita, quantidade_colhida, unidade_id, descricao, imagem_id, imagem_ids,
        } = req.body ?? {};
        const colheita = await ColheitaService.create(userId, {
            plantio_id: typeof plantio_id === 'string' ? plantio_id : undefined,
            especie_id: typeof especie_id === 'string' ? especie_id : undefined,
            especie_nome_cientifico: typeof especie_nome_cientifico === 'string' ? especie_nome_cientifico : undefined,
            grupo_id: grupo_id ?? null,
            data_colheita: typeof data_colheita === 'string' ? data_colheita : null,
            quantidade_colhida: quantidade_colhida ?? null,
            unidade_id: typeof unidade_id === 'string' ? unidade_id : null,
            descricao: typeof descricao === 'string' ? descricao : null,
            imagem_id: typeof imagem_id === 'string' ? imagem_id : undefined,
            imagem_ids: Array.isArray(imagem_ids) ? imagem_ids : undefined,
        });
        res.status(201).json({ message: 'Colheita criada com sucesso', colheita });
    } catch (e) { handleServiceError(e, res); }
};

export const listUnidades = async (_req: Request, res: Response): Promise<void> => {
    try {
        res.json(await UnidadeService.list());
    } catch (e) { handleServiceError(e, res); }
};

export const setColheitaUnidade = async (req: Request, res: Response): Promise<void> => {
    try {
        const userId = requireAuth(req, res);
        if (!userId) return;
        res.json(await ColheitaService.setUnidade(req.params.colheitaId, userId, req.body?.unidade_id));
    } catch (e) { handleServiceError(e, res); }
};

export const listMyColheitas = async (req: Request, res: Response): Promise<void> => {
    try {
        const userId = requireAuth(req, res);
        if (!userId) return;
        // Lente: pessoal = só colheitas fora de grupo; grupo = as do grupo +
        // as pessoais do usuário (ponte da vinculação de produção).
        const grupoId = await resolveGrupoContexto(req, userId, 'producao', 'visualizar');
        res.json(await ColheitaService.listMine(userId, grupoId));
    } catch (e) { handleServiceError(e, res); }
};

export const listPublicColheitas = async (req: Request, res: Response): Promise<void> => {
    try {
        const userId = requireAuth(req, res);
        if (!userId) return;
        res.json(await ColheitaService.listPublic(userId));
    } catch (e) { handleServiceError(e, res); }
};

export const listColheitasByPlantio = async (req: Request, res: Response): Promise<void> => {
    try {
        const userId = requireAuth(req, res);
        if (!userId) return;
        res.json(await ColheitaService.listByPlantio(userId, req.params.plantioId));
    } catch (e) { handleServiceError(e, res); }
};

export const listColheitasByPlanta = async (req: Request, res: Response): Promise<void> => {
    try {
        const userId = requireAuth(req, res);
        if (!userId) return;
        res.json(await ColheitaService.listByPlanta(userId, req.params.plantaId));
    } catch (e) { handleServiceError(e, res); }
};

export const listDeletedColheitasByPlanta = async (req: Request, res: Response): Promise<void> => {
    try {
        const userId = requireAuth(req, res);
        if (!userId) return;
        res.json(await ColheitaService.listDeletedByPlanta(userId, req.params.plantaId));
    } catch (e) { handleServiceError(e, res); }
};

export const listDeletedColheitasByPlantio = async (req: Request, res: Response): Promise<void> => {
    try {
        const userId = requireAuth(req, res);
        if (!userId) return;
        res.json(await ColheitaService.listDeletedByPlantio(userId, req.params.plantioId));
    } catch (e) { handleServiceError(e, res); }
};

export const getColheita = async (req: Request, res: Response): Promise<void> => {
    try {
        const userId = requireAuth(req, res);
        if (!userId) return;
        res.json(await ColheitaService.getById(req.params.colheitaId, userId));
    } catch (e) { handleServiceError(e, res); }
};

export const setColheitaPublic = async (req: Request, res: Response): Promise<void> => {
    try {
        const userId = requireAuth(req, res);
        if (!userId) return;
        res.json(await ColheitaService.setPublic(req.params.colheitaId, userId, !!req.body?.public));
    } catch (e) { handleServiceError(e, res); }
};

export const setColheitaQuantidade = async (req: Request, res: Response): Promise<void> => {
    try {
        const userId = requireAuth(req, res);
        if (!userId) return;
        res.json(await ColheitaService.setQuantidade(req.params.colheitaId, userId, req.body?.quantidade_colhida));
    } catch (e) { handleServiceError(e, res); }
};

export const setColheitaVisibility = async (req: Request, res: Response): Promise<void> => {
    try {
        const userId = requireAuth(req, res);
        if (!userId) return;
        res.json(await ColheitaService.setVisibility(req.params.colheitaId, userId, req.body?.visibility));
    } catch (e) { handleServiceError(e, res); }
};

export const removeColheita = async (req: Request, res: Response): Promise<void> => {
    try {
        const userId = requireAuth(req, res);
        if (!userId) return;
        await ColheitaService.remove(req.params.colheitaId, userId);
        res.status(204).end();
    } catch (e) { handleServiceError(e, res); }
};

export const linkColheitaPlantio = async (req: Request, res: Response): Promise<void> => {
    try {
        const userId = requireAuth(req, res);
        if (!userId) return;
        await ColheitaService.linkPlantio(req.params.colheitaId, userId, req.body?.plantio_id);
        res.status(204).end();
    } catch (e) { handleServiceError(e, res); }
};

export const unlinkColheitaPlantio = async (req: Request, res: Response): Promise<void> => {
    try {
        const userId = requireAuth(req, res);
        if (!userId) return;
        await ColheitaService.unlinkPlantio(req.params.colheitaId, userId);
        res.status(204).end();
    } catch (e) { handleServiceError(e, res); }
};

export const restoreColheita = async (req: Request, res: Response): Promise<void> => {
    try {
        const userId = requireAuth(req, res);
        if (!userId) return;
        await ColheitaService.restore(req.params.colheitaId, userId);
        res.status(204).end();
    } catch (e) { handleServiceError(e, res); }
};

// ── Imagens ────────────────────────────────────────────────────────────────

export const listColheitaImagens = async (req: Request, res: Response): Promise<void> => {
    try {
        const userId = requireAuth(req, res);
        if (!userId) return;
        res.json(await ColheitaImagemService.list(userId, req.params.colheitaId));
    } catch (e) { handleServiceError(e, res); }
};

export const addColheitaImagem = async (req: Request, res: Response): Promise<void> => {
    try {
        const userId = requireAuth(req, res);
        if (!userId) return;
        const { imagem_id, principal, data_da_imagem } = req.body ?? {};
        const img = await ColheitaImagemService.add(userId, req.params.colheitaId, imagem_id, {
            makePrincipal: !!principal,
            dataDaImagem: typeof data_da_imagem === 'string' ? data_da_imagem : null,
        });
        res.status(201).json(img);
    } catch (e) { handleServiceError(e, res); }
};

export const setColheitaImagemPrincipal = async (req: Request, res: Response): Promise<void> => {
    try {
        const userId = requireAuth(req, res);
        if (!userId) return;
        await ColheitaImagemService.setPrincipal(userId, req.params.colheitaId, req.params.colheitaImagemId);
        res.status(204).end();
    } catch (e) { handleServiceError(e, res); }
};

export const removeColheitaImagem = async (req: Request, res: Response): Promise<void> => {
    try {
        const userId = requireAuth(req, res);
        if (!userId) return;
        await ColheitaImagemService.remove(userId, req.params.colheitaId, req.params.colheitaImagemId);
        res.status(204).end();
    } catch (e) { handleServiceError(e, res); }
};

// ── Comentários ────────────────────────────────────────────────────────────

export const listColheitaComentarios = async (req: Request, res: Response): Promise<void> => {
    try {
        const userId = requireAuth(req, res);
        if (!userId) return;
        res.json(await ColheitaComentarioService.list(userId, req.params.colheitaId));
    } catch (e) { handleServiceError(e, res); }
};

export const addColheitaComentario = async (req: Request, res: Response): Promise<void> => {
    try {
        const userId = requireAuth(req, res);
        if (!userId) return;
        const { comentario, data_do_comentario } = req.body ?? {};
        const created = await ColheitaComentarioService.add(
            userId,
            req.params.colheitaId,
            comentario ?? '',
            typeof data_do_comentario === 'string' ? data_do_comentario : null,
        );
        res.status(201).json(created);
    } catch (e) { handleServiceError(e, res); }
};

export const removeColheitaComentario = async (req: Request, res: Response): Promise<void> => {
    try {
        const userId = requireAuth(req, res);
        if (!userId) return;
        await ColheitaComentarioService.remove(userId, req.params.colheitaId, req.params.colheitaComentarioId);
        res.status(204).end();
    } catch (e) { handleServiceError(e, res); }
};

// ── Vitrine deslogada ────────────────────────────────────────────────────────
// Mesma regra do plantio: leitura sem login, só do que é super_public.

export const getColheitaPublic = async (req: Request, res: Response): Promise<void> => {
    try { res.json(await ColheitaService.getById(req.params.colheitaId, null)); }
    catch (e) { handleServiceError(e, res); }
};

export const listColheitaImagensPublic = async (req: Request, res: Response): Promise<void> => {
    try { res.json(await ColheitaImagemService.list(null, req.params.colheitaId)); }
    catch (e) { handleServiceError(e, res); }
};

export const listColheitaComentariosPublic = async (req: Request, res: Response): Promise<void> => {
    try { res.json(await ColheitaComentarioService.list(null, req.params.colheitaId)); }
    catch (e) { handleServiceError(e, res); }
};

export const listColheitasByPlantioPublic = async (req: Request, res: Response): Promise<void> => {
    try { res.json(await ColheitaService.listByPlantio(null, req.params.plantioId)); }
    catch (e) { handleServiceError(e, res); }
};
