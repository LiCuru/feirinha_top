import { Request, Response } from 'express';
import { PushService } from '../services/infra/pushService';
import { handleServiceError } from '../middleware/errorHandler';
import '../middleware/sessionAuth';

const requireAuth = (req: Request, res: Response): string | null => {
    if (!req.user) {
        res.status(401).json({ error: 'Usuário não autenticado' });
        return null;
    }
    return String(req.user.id);
};

/** Chave pública VAPID — o navegador precisa dela para assinar o push. */
export const getVapidKey = async (_req: Request, res: Response): Promise<void> => {
    const key = PushService.getPublicKey();
    if (!key) { res.status(503).json({ error: 'Web push não está configurado' }); return; }
    res.json({ public_key: key });
};

/** Registra a assinatura de push deste navegador para o usuário logado. */
export const subscribePush = async (req: Request, res: Response): Promise<void> => {
    try {
        const userId = requireAuth(req, res); if (!userId) return;
        const sub = req.body?.subscription;
        if (!sub?.endpoint || !sub?.keys?.p256dh || !sub?.keys?.auth) {
            res.status(400).json({ error: 'Assinatura de push inválida' });
            return;
        }
        await PushService.subscribe(userId, sub, req.headers['user-agent']);
        res.json({ ok: true });
    } catch (e) { handleServiceError(e, res); }
};

/** Remove a assinatura deste navegador (usuário desligou os avisos). */
export const unsubscribePush = async (req: Request, res: Response): Promise<void> => {
    try {
        const userId = requireAuth(req, res); if (!userId) return;
        const endpoint = req.body?.endpoint;
        if (!endpoint || typeof endpoint !== 'string') {
            res.status(400).json({ error: 'Endpoint obrigatório' });
            return;
        }
        await PushService.unsubscribe(userId, endpoint);
        res.json({ ok: true });
    } catch (e) { handleServiceError(e, res); }
};
