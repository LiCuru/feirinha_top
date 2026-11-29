import { Request, Response } from 'express';
import { UserWhatsappService } from '../services/user/userWhatsappService';
import { handleServiceError } from '../middleware/errorHandler';
import '../middleware/sessionAuth';

export const listWhatsapp = async (req: Request, res: Response): Promise<void> => {
    try {
        if (!req.user) { res.status(401).json({ error: 'Usuário não autenticado' }); return; }
        const data = await UserWhatsappService.list(String(req.user.id));
        res.status(200).json(data);
    } catch (error) {
        handleServiceError(error, res);
    }
};

export const addWhatsapp = async (req: Request, res: Response): Promise<void> => {
    try {
        if (!req.user) { res.status(401).json({ error: 'Usuário não autenticado' }); return; }
        const { whatsapp_number } = req.body;
        if (typeof whatsapp_number !== 'string') {
            res.status(400).json({ error: 'whatsapp_number é obrigatório' });
            return;
        }
        const result = await UserWhatsappService.add(String(req.user.id), whatsapp_number, req.body?.publico === true);
        res.status(201).json({ message: 'WhatsApp adicionado', whatsapp: result });
    } catch (error) {
        handleServiceError(error, res);
    }
};

export const removeWhatsapp = async (req: Request, res: Response): Promise<void> => {
    try {
        if (!req.user) { res.status(401).json({ error: 'Usuário não autenticado' }); return; }
        const { whatsappId } = req.params;
        await UserWhatsappService.remove(String(req.user.id), whatsappId);
        res.status(200).json({ message: 'WhatsApp removido' });
    } catch (error) {
        handleServiceError(error, res);
    }
};

/** Torna o contato público ou privado (2026-11-27). */
export const setWhatsappPublico = async (req: Request, res: Response): Promise<void> => {
    try {
        if (!req.user) { res.status(401).json({ error: 'Usuário não autenticado' }); return; }
        await UserWhatsappService.setPublico(String(req.user.id), req.params.whatsappId, req.body?.publico === true);
        res.status(200).json({ message: 'Visibilidade atualizada', publico: req.body?.publico === true });
    } catch (error) {
        handleServiceError(error, res);
    }
};
