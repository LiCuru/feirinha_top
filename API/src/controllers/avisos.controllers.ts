import { Request, Response } from 'express';
import { handleServiceError } from '../middleware/errorHandler';
import { EmailAvisoService } from '../services/infra/emailAvisoService';
import '../middleware/sessionAuth';

/** Público: o link "parar de receber" do rodapé do e-mail (token assinado). */
export const descadastrarEmailAviso = async (req: Request, res: Response): Promise<void> => {
    try {
        const token = typeof req.body?.token === 'string' ? req.body.token : (typeof req.query.token === 'string' ? req.query.token : '');
        const r = await EmailAvisoService.descadastrarPorToken(token);
        res.json({ message: 'Pronto — você não receberá mais e-mails desta categoria. Os avisos continuam no sino do aplicativo.', ...r });
    } catch (e) { handleServiceError(e, res); }
};

/** Conta: estado dos e-mails por categoria. */
export const getEmailAvisos = async (req: Request, res: Response): Promise<void> => {
    try {
        if (!req.user) { res.status(401).json({ error: 'Usuário não autenticado' }); return; }
        res.json(await EmailAvisoService.estado(String(req.user.id)));
    } catch (e) { handleServiceError(e, res); }
};

/** Conta: liga/desliga o e-mail de uma categoria. */
export const setEmailAviso = async (req: Request, res: Response): Promise<void> => {
    try {
        if (!req.user) { res.status(401).json({ error: 'Usuário não autenticado' }); return; }
        const ativo = req.body?.ativo;
        if (typeof ativo !== 'boolean') { res.status(400).json({ error: 'Informe ativo: true|false' }); return; }
        await EmailAvisoService.definir(String(req.user.id), String(req.params.categoria), ativo);
        res.json(await EmailAvisoService.estado(String(req.user.id)));
    } catch (e) { handleServiceError(e, res); }
};
