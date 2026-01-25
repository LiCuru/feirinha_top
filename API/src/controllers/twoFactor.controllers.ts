// Two-Factor Authentication controller
import { Request, Response } from 'express';
import { TwoFactorService } from '../services/twoFactorService';
import { handleServiceError } from '../middleware/errorHandler';
import { prisma } from '../prismaClient';

/**
 * Setup 2FA - Generate secret and QR code
 * POST /api/auth/2fa/setup
 * Requires authentication
 */
export const setup2FA = async (req: Request, res: Response): Promise<void> => {
    try {
        if (!req.user) {
            res.status(401).json({ error: 'Não autenticado' });
            return;
        }

        const usuarioId = req.user!.id;
        const email = req.user.email;

        const result = await TwoFactorService.setupTwoFactor(usuarioId, email);

        res.status(200).json({
            message: '2FA configurado com sucesso. Escaneie o QR code e verifique com um código.',
            secret: result.secret,
            qrCodeUrl: result.qrCodeUrl,
            backupCodes: result.backupCodes
        });
    } catch (error) {
        handleServiceError(error, res);
    }
};

/**
 * Verify setup token and enable 2FA
 * POST /api/auth/2fa/verify-setup
 * Requires authentication
 */
export const verifySetup2FA = async (req: Request, res: Response): Promise<void> => {
    try {
        if (!req.user) {
            res.status(401).json({ error: 'Não autenticado' });
            return;
        }

        const { token } = req.body;

        if (!token) {
            res.status(400).json({ error: 'Token é obrigatório' });
            return;
        }

        const usuarioId = req.user!.id;
        const ipCountry = req.headers['cf-ipcountry'] as string;
        const ipRegion = req.headers['cf-region'] as string;
        const ipCity = req.headers['cf-ipcity'] as string;
        const userAgent = req.headers['user-agent'];

        await TwoFactorService.verifyAndEnableTwoFactor({
            usuarioId,
            token,
            ipCountry,
            ipRegion,
            ipCity,
            userAgent
        });

        res.status(200).json({
            message: '2FA ativado com sucesso!'
        });
    } catch (error) {
        handleServiceError(error, res);
    }
};

/**
 * Verify 2FA token during login
 * POST /api/auth/2fa/verify-login
 * This endpoint is called AFTER password verification but BEFORE full session creation
 */
export const verify2FALogin = async (req: Request, res: Response): Promise<void> => {
    try {
        const { email, token } = req.body;

        if (!email || !token) {
            res.status(400).json({ error: 'Email e token são obrigatórios' });
            return;
        }

        // Get user by email
        const user = await prisma.usuario.findUnique({
            where: { email },
            select: { id: true }
        });

        if (!user) {
            res.status(404).json({ error: 'Usuário não encontrado' });
            return;
        }

        const usuarioId = user.id;
        const ipCountry = req.headers['cf-ipcountry'] as string;
        const ipRegion = req.headers['cf-region'] as string;
        const ipCity = req.headers['cf-ipcity'] as string;
        const userAgent = req.headers['user-agent'];

        await TwoFactorService.verifyTwoFactorLogin({
            usuarioId,
            token,
            ipCountry,
            ipRegion,
            ipCity,
            userAgent
        });

        // Create session after successful 2FA verification
        const { UserService } = require('../services/userService');
        const loginResult = await UserService.completeTwoFactorLogin(email);

        res.status(200).json({
            message: '2FA verificado com sucesso!',
            sessionToken: loginResult.sessionToken,
            user: loginResult.user
        });
    } catch (error) {
        handleServiceError(error, res);
    }
};

/**
 * Disable 2FA
 * POST /api/auth/2fa/disable
 * Requires authentication and password confirmation
 */
export const disable2FA = async (req: Request, res: Response): Promise<void> => {
    try {
        if (!req.user) {
            res.status(401).json({ error: 'Não autenticado' });
            return;
        }

        const { senha } = req.body;

        if (!senha) {
            res.status(400).json({ error: 'Senha é obrigatória para desativar 2FA' });
            return;
        }

        const usuarioId = req.user!.id;

        // TODO: Verify password first (implement in UserService)
        // const UserService = require('../services/userService').UserService;
        // await UserService.verifyPassword(usuarioId, senha);

        await TwoFactorService.disableTwoFactor(usuarioId);

        res.status(200).json({
            message: '2FA desativado com sucesso'
        });
    } catch (error) {
        handleServiceError(error, res);
    }
};

/**
 * Regenerate backup codes
 * POST /api/auth/2fa/regenerate-backup-codes
 * Requires authentication
 */
export const regenerateBackupCodes = async (req: Request, res: Response): Promise<void> => {
    try {
        if (!req.user) {
            res.status(401).json({ error: 'Não autenticado' });
            return;
        }

        const usuarioId = req.user!.id;

        const backupCodes = await TwoFactorService.regenerateBackupCodes(usuarioId);

        res.status(200).json({
            message: 'Novos códigos de backup gerados com sucesso',
            backupCodes
        });
    } catch (error) {
        handleServiceError(error, res);
    }
};

/**
 * Get 2FA status
 * GET /api/auth/2fa/status
 * Requires authentication
 */
export const get2FAStatus = async (req: Request, res: Response): Promise<void> => {
    try {
        if (!req.user) {
            res.status(401).json({ error: 'Não autenticado' });
            return;
        }

        const usuarioId = req.user!.id;

        const status = await TwoFactorService.getTwoFactorStatus(usuarioId);

        res.status(200).json(status);
    } catch (error) {
        handleServiceError(error, res);
    }
};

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

