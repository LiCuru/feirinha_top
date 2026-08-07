"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.unsubscribePush = exports.subscribePush = exports.getVapidKey = void 0;
const pushService_1 = require("../services/infra/pushService");
const errorHandler_1 = require("../middleware/errorHandler");
require("../middleware/sessionAuth");
const requireAuth = (req, res) => {
    if (!req.user) {
        res.status(401).json({ error: 'Usuário não autenticado' });
        return null;
    }
    return String(req.user.id);
};
/** Chave pública VAPID — o navegador precisa dela para assinar o push. */
const getVapidKey = async (_req, res) => {
    const key = pushService_1.PushService.getPublicKey();
    if (!key) {
        res.status(503).json({ error: 'Web push não está configurado' });
        return;
    }
    res.json({ public_key: key });
};
exports.getVapidKey = getVapidKey;
/** Registra a assinatura de push deste navegador para o usuário logado. */
const subscribePush = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        const sub = req.body?.subscription;
        if (!sub?.endpoint || !sub?.keys?.p256dh || !sub?.keys?.auth) {
            res.status(400).json({ error: 'Assinatura de push inválida' });
            return;
        }
        await pushService_1.PushService.subscribe(userId, sub, req.headers['user-agent']);
        res.json({ ok: true });
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.subscribePush = subscribePush;
/** Remove a assinatura deste navegador (usuário desligou os avisos). */
const unsubscribePush = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        const endpoint = req.body?.endpoint;
        if (!endpoint || typeof endpoint !== 'string') {
            res.status(400).json({ error: 'Endpoint obrigatório' });
            return;
        }
        await pushService_1.PushService.unsubscribe(userId, endpoint);
        res.json({ ok: true });
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.unsubscribePush = unsubscribePush;
//# sourceMappingURL=push.controllers.js.map