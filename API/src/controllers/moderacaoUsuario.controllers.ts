import { Request, Response } from 'express';
import { UsuarioSuspensaoService } from '../services/user/usuarioSuspensaoService';
import { handleServiceError } from '../middleware/errorHandler';
import { getClientIP } from '../utils/getClientIP';
import '../middleware/sessionAuth';

function requireAuth(req: Request, res: Response): string | null {
    const id = (req as any).user?.id as string | undefined;
    if (!id) { res.status(401).json({ error: 'Não autenticado' }); return null; }
    return id;
}

/** Moderação suspende um usuário (grant moderacao/gerenciar), com motivo. */
export const suspenderUsuario = async (req: Request, res: Response): Promise<void> => {
    try {
        const userId = requireAuth(req, res); if (!userId) return;
        res.json(await UsuarioSuspensaoService.suspender(req.params.usuarioId, userId, req.body?.motivo ?? '', getClientIP(req)));
    } catch (e) { handleServiceError(e, res); }
};

export const reativarUsuario = async (req: Request, res: Response): Promise<void> => {
    try {
        const userId = requireAuth(req, res); if (!userId) return;
        res.json(await UsuarioSuspensaoService.reativar(req.params.usuarioId, userId, req.body?.motivo ?? '', getClientIP(req)));
    } catch (e) { handleServiceError(e, res); }
};

export const getSuspensaoUsuario = async (req: Request, res: Response): Promise<void> => {
    try {
        const userId = requireAuth(req, res); if (!userId) return;
        res.json(await UsuarioSuspensaoService.status(req.params.usuarioId));
    } catch (e) { handleServiceError(e, res); }
};

export const listUsuariosSuspensos = async (req: Request, res: Response): Promise<void> => {
    try {
        const userId = requireAuth(req, res); if (!userId) return;
        res.json(await UsuarioSuspensaoService.listSuspensos());
    } catch (e) { handleServiceError(e, res); }
};
