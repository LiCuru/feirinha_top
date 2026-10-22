// Two-Factor Authentication controller
import { Request, Response } from 'express';
import { TwoFactorService } from '../services/auth/twoFactorService';
import { getClientIP } from '../utils/getClientIP';
import { handleServiceError } from '../middleware/errorHandler';
import { prisma } from '../prismaClient';
import { PasswordService } from '../services/auth/passwordService';
import { DeviceDetailService } from '../services/security/deviceDetailService';
import { UserService } from '../services/user/userService';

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
export const request2FARecovery = async (req: Request, res: Response): Promise<void> => {
    try {
        const { email } = req.body;

        if (!email) {
            res.status(400).json({ error: 'Email é obrigatório' });
            return;
        }

        await TwoFactorService.requestTwoFactorRecovery(email);

        // Always return success (don't reveal if email exists)
        res.status(200).json({
            message: 'Se uma conta com 2FA ativo existir para este email, um link de recuperação foi enviado.'
        });
    } catch (error) {
        handleServiceError(error, res);
    }
};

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
export const verify2FARecovery = async (req: Request, res: Response): Promise<void> => {
    try {
        const { token, senha } = req.body;

        if (!token || !senha) {
            res.status(400).json({ error: 'Token e senha são obrigatórios' });
            return;
        }

        const result = await TwoFactorService.verifyTwoFactorRecovery(token, senha);

        res.status(200).json(result);
    } catch (error) {
        handleServiceError(error, res);
    }
};

/**
 * Get 2FA recovery status
 * GET /api/auth/2fa/recovery-status
 * Requires authentication
 */
export const get2FARecoveryStatus = async (req: Request, res: Response): Promise<void> => {
    try {
        if (!req.user) {
            res.status(401).json({ error: 'Não autenticado' });
            return;
        }

        const usuarioId = req.user!.id;
        const status = await TwoFactorService.getRecoveryStatus(usuarioId);

        res.status(200).json(status);
    } catch (error) {
        handleServiceError(error, res);
    }
};

