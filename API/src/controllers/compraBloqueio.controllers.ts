import { Request, Response } from 'express';
import { CompraBloqueioService } from '../services/marketplace/compraBloqueioService';
import { handleServiceError } from '../middleware/errorHandler';
import '../middleware/sessionAuth';

function requireAuth(req: Request, res: Response): string | null {
    const id = (req as any).user?.id as string | undefined;
    if (!id) { res.status(401).json({ error: 'Não autenticado' }); return null; }
    return id;
}

/**
 * D56 — compradores bloqueados pelo vendedor (pessoa) ou pelo grupo
 * (`?grupo_id=`; exige produtos/gerenciar no grupo). O bloqueio nasce na
 * recusa de comprovante (marketplace.controllers → recusarComprovanteCompra);
 * aqui só se lista e se desfaz.
 */
export const listBloqueiosComprador = async (req: Request, res: Response): Promise<void> => {
    try {
        const userId = requireAuth(req, res); if (!userId) return;
        const grupoId = typeof req.query.grupo_id === 'string' && req.query.grupo_id ? req.query.grupo_id : null;
        res.json(await CompraBloqueioService.listar(userId, grupoId));
    } catch (e) { handleServiceError(e, res); }
};

export const desbloquearComprador = async (req: Request, res: Response): Promise<void> => {
    try {
        const userId = requireAuth(req, res); if (!userId) return;
        res.json(await CompraBloqueioService.desbloquear(req.params.bloqueioId, userId));
    } catch (e) { handleServiceError(e, res); }
};
