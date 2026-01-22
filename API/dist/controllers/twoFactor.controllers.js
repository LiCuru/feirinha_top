"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.get2FAStatus = exports.regenerateBackupCodes = exports.disable2FA = exports.verify2FALogin = exports.verifySetup2FA = exports.setup2FA = void 0;
const twoFactorService_1 = require("../services/twoFactorService");
const errorHandler_1 = require("../middleware/errorHandler");
const prismaClient_1 = require("../prismaClient");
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
        const usuarioId = req.user.id;
        const email = req.user.email;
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
        const ipCountry = req.headers['cf-ipcountry'];
        const ipRegion = req.headers['cf-region'];
        const ipCity = req.headers['cf-ipcity'];
        const userAgent = req.headers['user-agent'];
        await twoFactorService_1.TwoFactorService.verifyTwoFactorLogin({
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
        // TODO: Verify password first (implement in UserService)
        // const UserService = require('../services/userService').UserService;
        // await UserService.verifyPassword(usuarioId, senha);
        await twoFactorService_1.TwoFactorService.disableTwoFactor(usuarioId);
        res.status(200).json({
            message: '2FA desativado com sucesso'
        });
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
        const usuarioId = req.user.id;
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
//# sourceMappingURL=twoFactor.controllers.js.map