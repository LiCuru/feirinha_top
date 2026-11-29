import { Request, Response } from 'express';
import { UserEnderecoService } from '../services/user/userEnderecoService';
import { handleServiceError } from '../middleware/errorHandler';
import '../middleware/sessionAuth';

export const previewCep = async (req: Request, res: Response): Promise<void> => {
    try {
        if (!req.user) { res.status(401).json({ error: 'Usuário não autenticado' }); return; }
        const { cep } = req.body;
        if (typeof cep !== 'string') {
            res.status(400).json({ error: 'CEP é obrigatório' });
            return;
        }
        const result = await UserEnderecoService.previewCep(cep);
        res.status(200).json(result);
    } catch (error) {
        handleServiceError(error, res);
    }
};

export const listEnderecos = async (req: Request, res: Response): Promise<void> => {
    try {
        if (!req.user) { res.status(401).json({ error: 'Usuário não autenticado' }); return; }
        const data = await UserEnderecoService.listEnderecos(String(req.user.id));
        res.status(200).json(data);
    } catch (error) {
        handleServiceError(error, res);
    }
};

export const addEndereco = async (req: Request, res: Response): Promise<void> => {
    try {
        if (!req.user) { res.status(401).json({ error: 'Usuário não autenticado' }); return; }
        const { cep, complemento, nome } = req.body;
        if (typeof cep !== 'string') {
            res.status(400).json({ error: 'CEP é obrigatório' });
            return;
        }
        const result = await UserEnderecoService.addEndereco(
            String(req.user.id),
            cep,
            typeof complemento === 'string' && complemento.trim() ? complemento.trim() : undefined,
            typeof nome === 'string' && nome.trim() ? nome.trim() : undefined,
            req.body?.publico === true,
        );
        res.status(201).json({ message: 'Endereço adicionado com sucesso', endereco: result });
    } catch (error) {
        handleServiceError(error, res);
    }
};

export const removeEndereco = async (req: Request, res: Response): Promise<void> => {
    try {
        if (!req.user) { res.status(401).json({ error: 'Usuário não autenticado' }); return; }
        const { enderecoId } = req.params;
        await UserEnderecoService.removeEndereco(String(req.user.id), enderecoId);
        res.status(200).json({ message: 'Endereço removido com sucesso' });
    } catch (error) {
        handleServiceError(error, res);
    }
};

/** Torna o contato público ou privado (2026-11-27). */
export const setEnderecoPublico = async (req: Request, res: Response): Promise<void> => {
    try {
        if (!req.user) { res.status(401).json({ error: 'Usuário não autenticado' }); return; }
        await UserEnderecoService.setPublico(String(req.user.id), req.params.enderecoId, req.body?.publico === true);
        res.status(200).json({ message: 'Visibilidade atualizada', publico: req.body?.publico === true });
    } catch (error) {
        handleServiceError(error, res);
    }
};
