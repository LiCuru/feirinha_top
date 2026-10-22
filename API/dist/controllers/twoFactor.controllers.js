"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.get2FARecoveryStatus = exports.verify2FARecovery = exports.request2FARecovery = void 0;
const twoFactorService_1 = require("../services/auth/twoFactorService");
const errorHandler_1 = require("../middleware/errorHandler");
// 2026-10-21: só a RECUPERAÇÃO de 2FA vive aqui. Os outros handlers deste
// arquivo (setup, verify-setup, verify-login, disable, regenerate, status)
// eram cópias antigas não montadas em index.ts — e a de verify-login
// identificava a conta pelo e-mail do corpo, o desenho que ALT-1 corrigiu.
// Foram apagados para a cópia insegura não voltar por engano; os handlers
// em uso estão em auth.controllers.ts.
/**
 * Request 2FA account recovery
 * POST /api/auth/2fa/request-recovery
 * No authentication required (user is locked out)
 *
 * Use case: User lost both TOTP device and backup codes
 * Security: Sends recovery link to registered email
 */
const request2FARecovery = async (req, res) => {
    try {
        const { email } = req.body;
        if (!email) {
            res.status(400).json({ error: 'Email é obrigatório' });
            return;
        }
        await twoFactorService_1.TwoFactorService.requestTwoFactorRecovery(email);
        // Always return success (don't reveal if email exists)
        res.status(200).json({
            message: 'Se uma conta com 2FA ativo existir para este email, um link de recuperação foi enviado.'
        });
    }
    catch (error) {
        (0, errorHandler_1.handleServiceError)(error, res);
    }
};
exports.request2FARecovery = request2FARecovery;
/**
 * Verify 2FA recovery token and disable 2FA
 * POST /api/auth/2fa/verify-recovery
 * No authentication required (user is locked out)
 *
 * Requires:
 * - Recovery token (from email)
 * - Current password (security measure)
 *
 * Effect:
 * - Disables 2FA completely
 * - Clears TOTP secret and backup codes
 * - Invalidates all sessions (forces re-login)
 */
const verify2FARecovery = async (req, res) => {
    try {
        const { token, senha } = req.body;
        if (!token || !senha) {
            res.status(400).json({ error: 'Token e senha são obrigatórios' });
            return;
        }
        const result = await twoFactorService_1.TwoFactorService.verifyTwoFactorRecovery(token, senha);
        res.status(200).json(result);
    }
    catch (error) {
        (0, errorHandler_1.handleServiceError)(error, res);
    }
};
exports.verify2FARecovery = verify2FARecovery;
/**
 * Get 2FA recovery status
 * GET /api/auth/2fa/recovery-status
 * Requires authentication
 */
const get2FARecoveryStatus = async (req, res) => {
    try {
        if (!req.user) {
            res.status(401).json({ error: 'Não autenticado' });
            return;
        }
        const usuarioId = req.user.id;
        const status = await twoFactorService_1.TwoFactorService.getRecoveryStatus(usuarioId);
        res.status(200).json(status);
    }
    catch (error) {
        (0, errorHandler_1.handleServiceError)(error, res);
    }
};
exports.get2FARecoveryStatus = get2FARecoveryStatus;
//# sourceMappingURL=twoFactor.controllers.js.map