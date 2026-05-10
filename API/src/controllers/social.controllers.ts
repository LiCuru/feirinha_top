import { Request, Response } from 'express';
import { UsuarioFollowService } from '../services/social/usuarioFollowService';
import { UsuarioBlockService } from '../services/social/usuarioBlockService';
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
