"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.get2FARecoveryStatus = exports.verify2FARecovery = exports.request2FARecovery = exports.get2FAStatus = exports.regenerateBackupCodes = exports.disable2FA = exports.verify2FALogin = exports.verifySetup2FA = exports.setup2FA = void 0;
const twoFactorService_1 = require("../services/auth/twoFactorService");
const getClientIP_1 = require("../utils/getClientIP");
const errorHandler_1 = require("../middleware/errorHandler");
const prismaClient_1 = require("../prismaClient");
const passwordService_1 = require("../services/auth/passwordService");
const deviceDetailService_1 = require("../services/security/deviceDetailService");
const userService_1 = require("../services/user/userService");
/**
 * Setup 2FA - Generate secret and QR code
 * POST /api/auth/2fa/setup
 * Requires authentication
 */
const setup2FA = async (req, res) => {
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
        const usuarioId = req.user.id;
        const email = req.user.email;
        const passwordRecord = await passwordService_1.PasswordService.getLatestPassword(String(usuarioId));
        if (!passwordRecord) {
            res.status(404).json({ error: 'Usuário não encontrado' });
            return;
        }
        const validPassword = await passwordService_1.PasswordService.verifyPassword(senha, passwordRecord.senha_hash);
        if (!validPassword) {
            res.status(401).json({ error: 'Senha incorreta' });
            return;
        }
        const result = await twoFactorService_1.TwoFactorService.setupTwoFactor(usuarioId, email);
        res.status(200).json({
            message: '2FA configurado com sucesso. Escaneie o QR code e verifique com um código.',
            secret: result.secret,
            qrCodeUrl: result.qrCodeUrl,
            backupCodes: result.backupCodes
        });
    }
    catch (error) {
        (0, errorHandler_1.handleServiceError)(error, res);
    }
};
exports.setup2FA = setup2FA;
/**
 * Verify setup token and enable 2FA
 * POST /api/auth/2fa/verify-setup
 * Requires authentication
 */
const verifySetup2FA = async (req, res) => {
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
        const usuarioId = req.user.id;
        const ipCountry = req.headers['cf-ipcountry'];
        const ipRegion = req.headers['cf-region'];
        const ipCity = req.headers['cf-ipcity'];
        const userAgent = req.headers['user-agent'];
        await twoFactorService_1.TwoFactorService.verifyAndEnableTwoFactor({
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
    }
    catch (error) {
        (0, errorHandler_1.handleServiceError)(error, res);
    }
};
exports.verifySetup2FA = verifySetup2FA;
/**
 * Verify 2FA token during login
 * POST /api/auth/2fa/verify-login
 * This endpoint is called AFTER password verification but BEFORE full session creation
 */
const verify2FALogin = async (req, res) => {
    try {
        const { email, token } = req.body;
        if (!email || !token) {
            res.status(400).json({ error: 'Email e token são obrigatórios' });
            return;
        }
        // Get user by email
        const user = await prismaClient_1.prisma.usuario.findUnique({
            where: { email },
            select: { id: true }
        });
        if (!user) {
            res.status(404).json({ error: 'Usuário não encontrado' });
            return;
        }
        const usuarioId = user.id;
        const ip = (0, getClientIP_1.getClientIP)(req);
        const ipCountry = req.headers['cf-ipcountry'];
        const ipRegion = req.headers['cf-region'];
        const ipCity = req.headers['cf-ipcity'];
        const userAgent = req.headers['user-agent'];
        // Parse device info from the request header (same as sessionAuth middleware)
        let deviceInfo = {
            ip,
            userAgent: userAgent || null,
        };
        const deviceInfoHeader = req.headers['x-device-info'];
        if (deviceInfoHeader) {
            try {
                const parsed = JSON.parse(deviceInfoHeader);
                deviceInfo = {
                    ip,
                    userAgent: parsed.user_agent || userAgent || null,
                    deviceType: parsed.device_type || null,
                    screenResolution: parsed.screen_resolution || null,
                    screenColorDepth: parsed.screen_color_depth ?? null,
                    pixelRatio: parsed.pixel_ratio ?? null,
                    macAddress: parsed.mac_address || parsed.MAC_address || null,
                };
            }
            catch { /* malformed header — use UA-only fallback */ }
        }
        await twoFactorService_1.TwoFactorService.verifyTwoFactorLogin({
            usuarioId,
            token,
            ipCountry,
            ipRegion,
            ipCity,
            userAgent
        });
        // Create session after successful 2FA verification, using the device fingerprint
        // so subsequent requests pass the same fingerprint check.
        const loginResult = await userService_1.UserService.completeTwoFactorLogin(email, deviceInfo);
        // Check whether this device is already trusted for the user so the frontend
        // knows whether to offer the "trust this device" prompt.
        let deviceAlreadyTrusted = false;
        if (loginResult.deviceDetailId) {
            const trust = await prismaClient_1.prisma.usuarioTrustedDevice.findFirst({
                where: {
                    usuario_id: loginResult.userId,
                    device_detail_id: loginResult.deviceDetailId,
                    trusted: true,
                },
                select: { id: true },
            });
            deviceAlreadyTrusted = trust !== null;
        }
        res.status(200).json({
            message: '2FA verificado com sucesso!',
            sessionToken: loginResult.sessionToken,
            user: loginResult.user,
            isAdmin: loginResult.isAdmin,
            deviceAlreadyTrusted,
        });
    }
    catch (error) {
        (0, errorHandler_1.handleServiceError)(error, res);
    }
};
exports.verify2FALogin = verify2FALogin;
/**
 * Disable 2FA
 * POST /api/auth/2fa/disable
 * Requires authentication and password confirmation
 */
const disable2FA = async (req, res) => {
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
        const usuarioId = req.user.id;
        // Resolve device detail for audit trail
        const deviceInfoHeader = req.headers['x-device-info'];
        let deviceDetailId = null;
        if (deviceInfoHeader) {
            try {
                const parsed = JSON.parse(deviceInfoHeader);
                const deviceInfo = {
                    userAgent: parsed.user_agent || req.headers['user-agent'] || null,
                    deviceType: parsed.device_type || null,
                    screenResolution: parsed.screen_resolution || null,
                    screenColorDepth: parsed.screen_color_depth ?? null,
                    pixelRatio: parsed.pixel_ratio ?? null,
                    macAddress: parsed.mac_address || parsed.MAC_address || null,
                };
                if (deviceInfo.userAgent) {
                    const fingerprint = parsed.fingerprint || parsed.fingerprint_hash || null;
                    const detail = await deviceDetailService_1.DeviceDetailService.findOrCreate(fingerprint || 'unknown', deviceInfo);
                    deviceDetailId = detail.id;
                }
            }
            catch {
                // Non-fatal — proceed without device detail
            }
        }
        // Verify password before disabling
        const passwordRecord = await passwordService_1.PasswordService.getLatestPassword(String(usuarioId));
        if (!passwordRecord) {
            res.status(404).json({ error: 'Usuário não encontrado' });
            return;
        }
        const validPassword = await passwordService_1.PasswordService.verifyPassword(senha, passwordRecord.senha_hash);
        if (!validPassword) {
            await prismaClient_1.prisma.twoFactorAttempt.create({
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
        await twoFactorService_1.TwoFactorService.disableTwoFactor(String(usuarioId), deviceDetailId || undefined);
        res.status(200).json({ message: '2FA desativado com sucesso' });
    }
    catch (error) {
        (0, errorHandler_1.handleServiceError)(error, res);
    }
};
exports.disable2FA = disable2FA;
/**
 * Regenerate backup codes
 * POST /api/auth/2fa/regenerate-backup-codes
 * Requires authentication
 */
const regenerateBackupCodes = async (req, res) => {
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
        const usuarioId = req.user.id;
        const passwordRecord = await passwordService_1.PasswordService.getLatestPassword(String(usuarioId));
        if (!passwordRecord) {
            res.status(404).json({ error: 'Usuário não encontrado' });
            return;
        }
        const validPassword = await passwordService_1.PasswordService.verifyPassword(senha, passwordRecord.senha_hash);
        if (!validPassword) {
            res.status(401).json({ error: 'Senha incorreta' });
            return;
        }
        const backupCodes = await twoFactorService_1.TwoFactorService.regenerateBackupCodes(usuarioId);
        res.status(200).json({
            message: 'Novos códigos de backup gerados com sucesso',
            backupCodes
        });
    }
    catch (error) {
        (0, errorHandler_1.handleServiceError)(error, res);
    }
};
exports.regenerateBackupCodes = regenerateBackupCodes;
/**
 * Get 2FA status
 * GET /api/auth/2fa/status
 * Requires authentication
 */
const get2FAStatus = async (req, res) => {
    try {
        if (!req.user) {
            res.status(401).json({ error: 'Não autenticado' });
            return;
        }
        const usuarioId = req.user.id;
        const status = await twoFactorService_1.TwoFactorService.getTwoFactorStatus(usuarioId);
        res.status(200).json(status);
    }
    catch (error) {
        (0, errorHandler_1.handleServiceError)(error, res);
    }
};
exports.get2FAStatus = get2FAStatus;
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