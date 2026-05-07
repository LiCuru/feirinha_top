// Two-Factor Authentication controller
import { Request, Response } from 'express';
import { TwoFactorService } from '../services/auth/twoFactorService';
import { getClientIP } from '../utils/getClientIP';
import { handleServiceError } from '../middleware/errorHandler';
import { prisma } from '../prismaClient';
import { PasswordService } from '../services/auth/passwordService';
import { DeviceDetailService } from '../services/security/deviceDetailService';
import { UserService } from '../services/user/userService';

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

        const { senha } = req.body;
        if (!senha) {
            res.status(400).json({ error: 'Senha é obrigatória para ativar o 2FA' });
            return;
        }

        const usuarioId = req.user!.id;
        const email = req.user.email;

        const passwordRecord = await PasswordService.getLatestPassword(String(usuarioId));
        if (!passwordRecord) {
            res.status(404).json({ error: 'Usuário não encontrado' });
            return;
        }

        const validPassword = await PasswordService.verifyPassword(senha, passwordRecord.senha_hash);
        if (!validPassword) {
            res.status(401).json({ error: 'Senha incorreta' });
            return;
        }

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
        const ip = getClientIP(req);
        const ipCountry = req.headers['cf-ipcountry'] as string;
        const ipRegion = req.headers['cf-region'] as string;
        const ipCity = req.headers['cf-ipcity'] as string;
        const userAgent = req.headers['user-agent'];

        // Parse device info from the request header (same as sessionAuth middleware)
        let deviceInfo: Parameters<typeof UserService.completeTwoFactorLogin>[1] = {
            ip,
            userAgent: userAgent || null,
        };
        const deviceInfoHeader = req.headers['x-device-info'];
        if (deviceInfoHeader) {
            try {
                const parsed = JSON.parse(deviceInfoHeader as string);
                deviceInfo = {
                    ip,
                    userAgent:        parsed.user_agent         || userAgent || null,
                    deviceType:       parsed.device_type                      || null,
                    screenResolution: parsed.screen_resolution                || null,
                    screenColorDepth: parsed.screen_color_depth               ?? null,
                    pixelRatio:       parsed.pixel_ratio                      ?? null,
                    macAddress:       parsed.mac_address || parsed.MAC_address || null,
                };
            } catch { /* malformed header — use UA-only fallback */ }
        }

        await TwoFactorService.verifyTwoFactorLogin({
            usuarioId,
            token,
            ipCountry,
            ipRegion,
            ipCity,
            userAgent
        });

        // Create session after successful 2FA verification, using the device fingerprint
        // so subsequent requests pass the same fingerprint check.
        const loginResult = await UserService.completeTwoFactorLogin(email, deviceInfo);

        // Check whether this device is already trusted for the user so the frontend
        // knows whether to offer the "trust this device" prompt.
        let deviceAlreadyTrusted = false;
        if (loginResult.deviceDetailId) {
            const trust = await prisma.usuarioTrustedDevice.findFirst({
                where: {
                    usuario_id:       loginResult.userId,
                    device_detail_id: loginResult.deviceDetailId,
                    trusted:          true,
                },
                select: { id: true },
            });
            deviceAlreadyTrusted = trust !== null;
        }

        res.status(200).json({
            message: '2FA verificado com sucesso!',
            sessionToken:        loginResult.sessionToken,
            user:                loginResult.user,
            isAdmin:             loginResult.isAdmin,
            deviceAlreadyTrusted,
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

        // Resolve device detail for audit trail
        const deviceInfoHeader = req.headers['x-device-info'];
        let deviceDetailId: string | null = null;
        if (deviceInfoHeader) {
            try {
                const parsed = JSON.parse(deviceInfoHeader as string);
                const deviceInfo = {
                    userAgent:        parsed.user_agent         || req.headers['user-agent'] || null,
                    deviceType:       parsed.device_type        || null,
                    screenResolution: parsed.screen_resolution  || null,
                    screenColorDepth: parsed.screen_color_depth ?? null,
                    pixelRatio:       parsed.pixel_ratio        ?? null,
                    macAddress:       parsed.mac_address        || parsed.MAC_address || null,
                };
                if (deviceInfo.userAgent) {
                    const fingerprint = parsed.fingerprint || parsed.fingerprint_hash || null;
                    const detail = await DeviceDetailService.findOrCreate(fingerprint || 'unknown', deviceInfo);
                    deviceDetailId = detail.id;
                }
            } catch {
                // Non-fatal — proceed without device detail
            }
        }

        // Verify password before disabling
        const passwordRecord = await PasswordService.getLatestPassword(String(usuarioId));
        if (!passwordRecord) {
            res.status(404).json({ error: 'Usuário não encontrado' });
            return;
        }

        const validPassword = await PasswordService.verifyPassword(senha, passwordRecord.senha_hash);
        if (!validPassword) {
            await prisma.twoFactorAttempt.create({
                data: {
                    usuario_id: String(usuarioId),
                    device_detail_id: deviceDetailId,
                    attempt_type: 'disable',
                    success: false,
                    failure_reason: 'Invalid password'
                }
            });
            res.status(401).json({ error: 'Senha incorreta' });
            return;
        }

        await TwoFactorService.disableTwoFactor(String(usuarioId), deviceDetailId || undefined);

        res.status(200).json({ message: '2FA desativado com sucesso' });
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

        const { senha } = req.body;
        if (!senha) {
            res.status(400).json({ error: 'Senha é obrigatória para gerar novos códigos de backup' });
            return;
        }

        const usuarioId = req.user!.id;

        const passwordRecord = await PasswordService.getLatestPassword(String(usuarioId));
        if (!passwordRecord) {
            res.status(404).json({ error: 'Usuário não encontrado' });
            return;
        }

        const validPassword = await PasswordService.verifyPassword(senha, passwordRecord.senha_hash);
        if (!validPassword) {
            res.status(401).json({ error: 'Senha incorreta' });
            return;
        }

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

