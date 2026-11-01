import { Request, Response } from 'express';
import { ModeracaoEventoService } from '../services/security/moderacaoEventoService';
import { handleServiceError } from '../middleware/errorHandler';
import '../middleware/sessionAuth';

/** D81 (2026-11-01): tudo que a moderação fez (e o que foi denunciado) sobre um anúncio ou uma conta. */
export const getLinhaDoTempoProduto = async (req: Request, res: Response): Promise<void> => {
    try {
        if (!req.user) { res.status(401).json({ error: 'Usuário não autenticado' }); return; }
        res.json(await ModeracaoEventoService.linhaDoTempo('produto', req.params.produtoId));
    } catch (e) { handleServiceError(e, res); }
};

export const getLinhaDoTempoUsuario = async (req: Request, res: Response): Promise<void> => {
    try {
        if (!req.user) { res.status(401).json({ error: 'Usuário não autenticado' }); return; }
        res.json(await ModeracaoEventoService.linhaDoTempo('usuario', req.params.usuarioId));
    } catch (e) { handleServiceError(e, res); }
};
