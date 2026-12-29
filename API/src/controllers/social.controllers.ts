import { Request, Response } from 'express';
import { UsuarioFollowService } from '../services/social/usuarioFollowService';
import { UsuarioBlockService } from '../services/social/usuarioBlockService';
import { DenunciaService } from '../services/social/denunciaService';
import { handleServiceError } from '../middleware/errorHandler';
import '../middleware/sessionAuth';

const requireAuth = (req: Request, res: Response): string | null => {
    if (!req.user) {
        res.status(401).json({ error: 'Usuário não autenticado' });
        return null;
    }
    return String(req.user.id);
};

// ── Follow ──────────────────────────────────────────────────────────────────

export const followUser = async (req: Request, res: Response): Promise<void> => {
    try {
        const userId = requireAuth(req, res);
        if (!userId) return;
        const f = await UsuarioFollowService.follow(userId, req.params.targetUserId);
        res.status(201).json(f);
    } catch (e) { handleServiceError(e, res); }
};

export const unfollowUser = async (req: Request, res: Response): Promise<void> => {
    try {
        const userId = requireAuth(req, res);
        if (!userId) return;
        await UsuarioFollowService.unfollow(userId, req.params.targetUserId);
        res.status(204).end();
    } catch (e) { handleServiceError(e, res); }
};

export const listFollowing = async (req: Request, res: Response): Promise<void> => {
    try {
        const userId = requireAuth(req, res);
        if (!userId) return;
        res.json(await UsuarioFollowService.listFollowing(userId));
    } catch (e) { handleServiceError(e, res); }
};

export const listFollowers = async (req: Request, res: Response): Promise<void> => {
    try {
        const userId = requireAuth(req, res);
        if (!userId) return;
        res.json(await UsuarioFollowService.listFollowers(userId));
    } catch (e) { handleServiceError(e, res); }
};

// ── Block ───────────────────────────────────────────────────────────────────

export const blockUser = async (req: Request, res: Response): Promise<void> => {
    try {
        const userId = requireAuth(req, res);
        if (!userId) return;
        const reason = typeof req.body?.reason === 'string' ? req.body.reason : null;
        const b = await UsuarioBlockService.block(userId, req.params.targetUserId, reason);
        res.status(201).json(b);
    } catch (e) { handleServiceError(e, res); }
};

export const unblockUser = async (req: Request, res: Response): Promise<void> => {
    try {
        const userId = requireAuth(req, res);
        if (!userId) return;
        await UsuarioBlockService.unblock(userId, req.params.targetUserId);
        res.status(204).end();
    } catch (e) { handleServiceError(e, res); }
};

export const listBlocked = async (req: Request, res: Response): Promise<void> => {
    try {
        const userId = requireAuth(req, res);
        if (!userId) return;
        res.json(await UsuarioBlockService.listBlocked(userId));
    } catch (e) { handleServiceError(e, res); }
};

// ── Report (denúncia de usuário) ──────────────────────────────────────────────

export const reportUser = async (req: Request, res: Response): Promise<void> => {
    try {
        const userId = requireAuth(req, res);
        if (!userId) return;
        const b = req.body ?? {};
        const r = await DenunciaService.file(userId, 'usuario', req.params.targetUserId, {
            motivo: b.motivo,
            detalhe: typeof b.detalhe === 'string' ? b.detalhe : null,
            // D56: denúncia saída de um pedido (vendedor ↔ comprador).
            compraId: typeof b.compra_id === 'string' ? b.compra_id : null,
        });
        res.status(201).json(r);
    } catch (e) { handleServiceError(e, res); }
};

/** D180: denúncia contra um grupo (perfil público do grupo ou pedido de quem comprou). */
export const reportGrupo = async (req: Request, res: Response): Promise<void> => {
    try {
        const userId = requireAuth(req, res);
        if (!userId) return;
        const b = req.body ?? {};
        res.status(201).json(await DenunciaService.file(userId, 'grupo', req.params.grupoId, {
            motivo: b.motivo,
            detalhe: typeof b.detalhe === 'string' ? b.detalhe : null,
            compraId: typeof b.compra_id === 'string' ? b.compra_id : null,
        }));
    } catch (e) { handleServiceError(e, res); }
};

/** Contas e grupos denunciados: a mesma fila da tela. */
export const listDenunciasUsuario = async (req: Request, res: Response): Promise<void> => {
    try {
        const userId = requireAuth(req, res);
        if (!userId) return;
        const status = typeof req.query.status === 'string' ? req.query.status : null;
        res.json(await DenunciaService.list({ status, tipo: ['usuario', 'grupo'] }));
    } catch (e) { handleServiceError(e, res); }
};

export const reviewDenunciaUsuario = async (req: Request, res: Response): Promise<void> => {
    try {
        const userId = requireAuth(req, res);
        if (!userId) return;
        const b = req.body ?? {};
        res.json(await DenunciaService.review(req.params.denunciaId, userId, b.status, b.action_taken ?? null, b.nota ?? null));
    } catch (e) { handleServiceError(e, res); }
};
