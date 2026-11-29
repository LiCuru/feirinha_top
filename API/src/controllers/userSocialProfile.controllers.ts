import { Request, Response } from 'express';
import { UserSocialProfileService } from '../services/user/userSocialProfileService';
import { handleServiceError } from '../middleware/errorHandler';
import '../middleware/sessionAuth';

export const listSocialProfiles = async (req: Request, res: Response): Promise<void> => {
    try {
        if (!req.user) { res.status(401).json({ error: 'Usuário não autenticado' }); return; }
        const data = await UserSocialProfileService.list(String(req.user.id));
        res.status(200).json(data);
    } catch (error) {
        handleServiceError(error, res);
    }
};

export const addSocialProfile = async (req: Request, res: Response): Promise<void> => {
    try {
        if (!req.user) { res.status(401).json({ error: 'Usuário não autenticado' }); return; }
        const { social_profile } = req.body;
        if (typeof social_profile !== 'string') {
            res.status(400).json({ error: 'social_profile é obrigatório' });
            return;
        }
        const result = await UserSocialProfileService.add(String(req.user.id), social_profile, req.body?.publico === true);
        res.status(201).json({ message: 'Perfil social adicionado', social_profile: result });
    } catch (error) {
        handleServiceError(error, res);
    }
};

export const removeSocialProfile = async (req: Request, res: Response): Promise<void> => {
    try {
        if (!req.user) { res.status(401).json({ error: 'Usuário não autenticado' }); return; }
        const { socialProfileId } = req.params;
        await UserSocialProfileService.remove(String(req.user.id), socialProfileId);
        res.status(200).json({ message: 'Perfil social removido' });
    } catch (error) {
        handleServiceError(error, res);
    }
};

/** Torna o contato público ou privado (2026-11-27). */
export const setSocialProfilePublico = async (req: Request, res: Response): Promise<void> => {
    try {
        if (!req.user) { res.status(401).json({ error: 'Usuário não autenticado' }); return; }
        await UserSocialProfileService.setPublico(String(req.user.id), req.params.socialProfileId, req.body?.publico === true);
        res.status(200).json({ message: 'Visibilidade atualizada', publico: req.body?.publico === true });
    } catch (error) {
        handleServiceError(error, res);
    }
};
