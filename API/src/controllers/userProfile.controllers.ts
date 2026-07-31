import { Request, Response } from 'express';
import { UserProfileService } from '../services/user/userProfileService';
import { handleServiceError } from '../middleware/errorHandler';
import '../middleware/sessionAuth';

export const getFullProfile = async (req: Request, res: Response): Promise<void> => {
    try {
        if (!req.user) { res.status(401).json({ error: 'Usuário não autenticado' }); return; }
        const data = await UserProfileService.getFullProfile(String(req.user.id));
        res.status(200).json(data);
    } catch (error) {
        handleServiceError(error, res);
    }
};

export const updateNome = async (req: Request, res: Response): Promise<void> => {
    try {
        if (!req.user) { res.status(401).json({ error: 'Usuário não autenticado' }); return; }
        const { nome } = req.body;
        if (typeof nome !== 'string') {
            res.status(400).json({ error: 'Nome é obrigatório' });
            return;
        }
        const result = await UserProfileService.updateNome(String(req.user.id), nome);
        res.status(200).json({ message: 'Nome atualizado com sucesso', ...result });
    } catch (error) {
        handleServiceError(error, res);
    }
};

export const updateBio = async (req: Request, res: Response): Promise<void> => {
    try {
        if (!req.user) { res.status(401).json({ error: 'Usuário não autenticado' }); return; }
        const { bio } = req.body;
        if (typeof bio !== 'string') {
            res.status(400).json({ error: 'Bio é obrigatória' });
            return;
        }
        const result = await UserProfileService.updateBio(String(req.user.id), bio);
        res.status(200).json({ message: 'Bio atualizada com sucesso', ...result });
    } catch (error) {
        handleServiceError(error, res);
    }
};

export const updateSlug = async (req: Request, res: Response): Promise<void> => {
    try {
        if (!req.user) { res.status(401).json({ error: 'Usuário não autenticado' }); return; }
        const { slug } = req.body;
        if (typeof slug !== 'string') {
            res.status(400).json({ error: 'Slug é obrigatório' });
            return;
        }
        const result = await UserProfileService.updateSlug(String(req.user.id), slug);
        res.status(200).json({ message: 'Slug atualizado com sucesso', ...result });
    } catch (error) {
        handleServiceError(error, res);
    }
};

export const updateHorarios = async (req: Request, res: Response): Promise<void> => {
    try {
        if (!req.user) { res.status(401).json({ error: 'Usuário não autenticado' }); return; }
        const result = await UserProfileService.updateHorarios(String(req.user.id), req.body ?? {});
        res.status(200).json({ message: 'Horários atualizados com sucesso', ...result });
    } catch (error) {
        handleServiceError(error, res);
    }
};

/** Configuração de entrega do vendedor: taxa local fixa + opt-in Correios. */
export const updateEntrega = async (req: Request, res: Response): Promise<void> => {
    try {
        if (!req.user) { res.status(401).json({ error: 'Usuário não autenticado' }); return; }
        const result = await UserProfileService.updateEntrega(String(req.user.id), req.body ?? {});
        res.status(200).json({ message: 'Configuração de entrega atualizada', ...result });
    } catch (error) {
        handleServiceError(error, res);
    }
};

/** Dados de recebimento do vendedor: CPF + chave Pix + conta Efí (split nativo). */
export const updateRecebimento = async (req: Request, res: Response): Promise<void> => {
    try {
        if (!req.user) { res.status(401).json({ error: 'Usuário não autenticado' }); return; }
        const result = await UserProfileService.updateRecebimento(String(req.user.id), req.body ?? {});
        res.status(200).json({ message: 'Dados de recebimento atualizados', ...result });
    } catch (error) {
        handleServiceError(error, res);
    }
};

export const setAvatar = async (req: Request, res: Response): Promise<void> => {
    try {
        if (!req.user) { res.status(401).json({ error: 'Usuário não autenticado' }); return; }
        const { imagem_id } = req.body;
        if (typeof imagem_id !== 'string') {
            res.status(400).json({ error: 'imagem_id é obrigatório' });
            return;
        }
        const result = await UserProfileService.setAvatar(String(req.user.id), imagem_id);
        res.status(200).json({ message: 'Foto de perfil atualizada', ...result });
    } catch (error) {
        handleServiceError(error, res);
    }
};
