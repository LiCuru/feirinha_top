import { Request, Response } from 'express';
import { PlantioService } from '../services/plantio/plantioService';
import { resolveGrupoContexto } from '../middleware/grupoContexto';
import { PlantioImagemService } from '../services/plantio/plantioImagemService';
import { PlantioComentarioService } from '../services/plantio/plantioComentarioService';
import { handleServiceError } from '../middleware/errorHandler';
import '../middleware/sessionAuth';

const requireAuth = (req: Request, res: Response): string | null => {
    if (!req.user) {
        res.status(401).json({ error: 'Usuário não autenticado' });
        return null;
    }
    return String(req.user.id);
};

export const createPlantio = async (req: Request, res: Response): Promise<void> => {
    try {
        const userId = requireAuth(req, res);
        if (!userId) return;
        const {
            planta_ou_semente_id,
            especie_id,
            especie_nome_cientifico,
            grupo_id,
            localizacao_id,
            data_plantio,
            descricao,
            imagem_id,
            imagem_ids,
        } = req.body ?? {};
        const plantio = await PlantioService.create(userId, {
            planta_ou_semente_id: typeof planta_ou_semente_id === 'string' ? planta_ou_semente_id : undefined,
            especie_id: typeof especie_id === 'string' ? especie_id : undefined,
            especie_nome_cientifico: typeof especie_nome_cientifico === 'string' ? especie_nome_cientifico : undefined,
            grupo_id: grupo_id ?? null,
            localizacao_id: typeof localizacao_id === 'string' ? localizacao_id : null,
            data_plantio: typeof data_plantio === 'string' ? data_plantio : null,
            descricao: typeof descricao === 'string' ? descricao : null,
            imagem_id: typeof imagem_id === 'string' ? imagem_id : undefined,
            imagem_ids: Array.isArray(imagem_ids) ? imagem_ids : undefined,
        });
        res.status(201).json({ message: 'Plantio criado com sucesso', plantio });
    } catch (e) { handleServiceError(e, res); }
};

export const listMyPlantios = async (req: Request, res: Response): Promise<void> => {
    try {
        const userId = requireAuth(req, res);
        if (!userId) return;
        // Lente: pessoal = só plantios fora de grupo; com x-grupo-contexto
        // (grant `plantas`) = os do grupo + os pessoais do usuário (a ponte
        // da vinculação de produção nos anúncios do grupo).
        const grupoId = await resolveGrupoContexto(req, userId, 'producao', 'visualizar');
        res.json(await PlantioService.listMine(userId, grupoId));
    } catch (e) { handleServiceError(e, res); }
};

export const listPublicPlantios = async (req: Request, res: Response): Promise<void> => {
    try {
        const userId = requireAuth(req, res);
        if (!userId) return;
        res.json(await PlantioService.listPublic(userId));
    } catch (e) { handleServiceError(e, res); }
};

export const listPlantiosByPlanta = async (req: Request, res: Response): Promise<void> => {
    try {
        const userId = requireAuth(req, res);
        if (!userId) return;
        res.json(await PlantioService.listByPlanta(userId, req.params.plantaId));
    } catch (e) { handleServiceError(e, res); }
};

export const getPlantio = async (req: Request, res: Response): Promise<void> => {
    try {
        const userId = requireAuth(req, res);
        if (!userId) return;
        res.json(await PlantioService.getById(req.params.plantioId, userId));
    } catch (e) { handleServiceError(e, res); }
};

export const setPlantioPublic = async (req: Request, res: Response): Promise<void> => {
    try {
        const userId = requireAuth(req, res);
        if (!userId) return;
        const isPublic = !!req.body?.public;
        res.json(await PlantioService.setPublic(req.params.plantioId, userId, isPublic));
    } catch (e) { handleServiceError(e, res); }
};

export const setPlantioVisibility = async (req: Request, res: Response): Promise<void> => {
    try {
        const userId = requireAuth(req, res);
        if (!userId) return;
        res.json(await PlantioService.setVisibility(req.params.plantioId, userId, req.body?.visibility));
    } catch (e) { handleServiceError(e, res); }
};

export const removePlantio = async (req: Request, res: Response): Promise<void> => {
    try {
        const userId = requireAuth(req, res);
        if (!userId) return;
        await PlantioService.remove(req.params.plantioId, userId);
        res.status(204).end();
    } catch (e) { handleServiceError(e, res); }
};

export const restorePlantio = async (req: Request, res: Response): Promise<void> => {
    try {
        const userId = requireAuth(req, res);
        if (!userId) return;
        await PlantioService.restore(req.params.plantioId, userId);
        res.status(204).end();
    } catch (e) { handleServiceError(e, res); }
};

export const listDeletedPlantiosByPlanta = async (req: Request, res: Response): Promise<void> => {
    try {
        const userId = requireAuth(req, res);
        if (!userId) return;
        res.json(await PlantioService.listDeletedByPlanta(userId, req.params.plantaId));
    } catch (e) { handleServiceError(e, res); }
};

export const listPlantioImagens = async (req: Request, res: Response): Promise<void> => {
    try {
        const userId = requireAuth(req, res);
        if (!userId) return;
        res.json(await PlantioImagemService.list(userId, req.params.plantioId));
    } catch (e) { handleServiceError(e, res); }
};

export const addPlantioImagem = async (req: Request, res: Response): Promise<void> => {
    try {
        const userId = requireAuth(req, res);
        if (!userId) return;
        const { imagem_id, principal, data_da_imagem } = req.body ?? {};
        const img = await PlantioImagemService.add(userId, req.params.plantioId, imagem_id, {
            makePrincipal: !!principal,
            dataDaImagem: typeof data_da_imagem === 'string' ? data_da_imagem : null,
        });
        res.status(201).json(img);
    } catch (e) { handleServiceError(e, res); }
};

export const setPlantioImagemPrincipal = async (req: Request, res: Response): Promise<void> => {
    try {
        const userId = requireAuth(req, res);
        if (!userId) return;
        await PlantioImagemService.setPrincipal(userId, req.params.plantioId, req.params.plantioImagemId);
        res.status(204).end();
    } catch (e) { handleServiceError(e, res); }
};

export const removePlantioImagem = async (req: Request, res: Response): Promise<void> => {
    try {
        const userId = requireAuth(req, res);
        if (!userId) return;
        await PlantioImagemService.remove(userId, req.params.plantioId, req.params.plantioImagemId);
        res.status(204).end();
    } catch (e) { handleServiceError(e, res); }
};

// ── Plantio comentários ─────────────────────────────────────────────────────

export const listPlantioComentarios = async (req: Request, res: Response): Promise<void> => {
    try {
        const userId = requireAuth(req, res);
        if (!userId) return;
        res.json(await PlantioComentarioService.list(userId, req.params.plantioId));
    } catch (e) { handleServiceError(e, res); }
};

export const addPlantioComentario = async (req: Request, res: Response): Promise<void> => {
    try {
        const userId = requireAuth(req, res);
        if (!userId) return;
        const { comentario, data_do_comentario } = req.body ?? {};
        const created = await PlantioComentarioService.add(
            userId,
            req.params.plantioId,
            comentario ?? '',
            typeof data_do_comentario === 'string' ? data_do_comentario : null,
        );
        res.status(201).json(created);
    } catch (e) { handleServiceError(e, res); }
};

export const removePlantioComentario = async (req: Request, res: Response): Promise<void> => {
    try {
        const userId = requireAuth(req, res);
        if (!userId) return;
        await PlantioComentarioService.remove(userId, req.params.plantioId, req.params.plantioComentarioId);
        res.status(204).end();
    } catch (e) { handleServiceError(e, res); }
};

// ── Vitrine deslogada ────────────────────────────────────────────────────────
// Leitura SEM autenticação dos registros de proveniência linkados em anúncios
// (promovidos a super_public ao vincular). viewer null → o ResourceAuthService
// só abre o degrau super_public; privado/public/denunciado seguem 403.

export const getPlantioPublic = async (req: Request, res: Response): Promise<void> => {
    try { res.json(await PlantioService.getById(req.params.plantioId, null)); }
    catch (e) { handleServiceError(e, res); }
};

export const listPlantioImagensPublic = async (req: Request, res: Response): Promise<void> => {
    try { res.json(await PlantioImagemService.list(null, req.params.plantioId)); }
    catch (e) { handleServiceError(e, res); }
};

export const listPlantioComentariosPublic = async (req: Request, res: Response): Promise<void> => {
    try { res.json(await PlantioComentarioService.list(null, req.params.plantioId)); }
    catch (e) { handleServiceError(e, res); }
};
