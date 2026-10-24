import { Request, Response } from 'express';
import { handleServiceError } from '../middleware/errorHandler';
import { AfiliacaoService } from '../services/marketplace/afiliacaoService';
import '../middleware/sessionAuth';

const requireAuth = (req: Request, res: Response): string | null => {
    if (!req.user) {
        res.status(401).json({ error: 'Usuário não autenticado' });
        return null;
    }
    return String(req.user.id);
};

/** "Vender a Feirinha" (2026-10-23): contrato, aceite e o link de quem vende, no grupo da plataforma. */
export const getAfiliacao = async (req: Request, res: Response): Promise<void> => {
    try {
        const userId = requireAuth(req, res); if (!userId) return;
        res.json(await AfiliacaoService.status(userId, req.params.grupoId));
    } catch (e) { handleServiceError(e, res); }
};

export const aceitarAfiliacao = async (req: Request, res: Response): Promise<void> => {
    try {
        const userId = requireAuth(req, res); if (!userId) return;
        const ua = req.headers['user-agent'];
        res.json(await AfiliacaoService.aceitar(userId, req.params.grupoId, { ip: req.ip ?? null, userAgent: typeof ua === 'string' ? ua : null }));
    } catch (e) { handleServiceError(e, res); }
};
