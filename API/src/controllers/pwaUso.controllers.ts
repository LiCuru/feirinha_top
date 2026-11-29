import { Response } from 'express';
import { AuthenticatedRequest } from '../middleware/sessionAuth';
import { PwaUsoService } from '../services/security/pwaUsoService';

/**
 * Aviso do app instalado (PWA): "fui aberto pelo ícone" / "fui instalado".
 * Não recebe corpo e não grava nada aqui — o registro é a própria linha que
 * o activityLogger escreve em user_activity_log para esta requisição. Ver
 * PwaUsoService.
 */
export const registrarUsoPwa = (_req: AuthenticatedRequest, res: Response): void => {
    res.status(204).end();
};

/** Painel de segurança: quantas pessoas usam o app instalado. */
export const getPwaUso = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
    try {
        const dias = Math.min(730, Math.max(1, Number(req.query.days) || 30));
        res.json(await PwaUsoService.resumo(dias));
    } catch (e) {
        console.error('[pwaUso] getPwaUso:', e);
        res.status(500).json({ error: 'Erro interno do servidor' });
    }
};
