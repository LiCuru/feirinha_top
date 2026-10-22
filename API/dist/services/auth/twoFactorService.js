"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.TwoFactorService = void 0;
const speakeasy_1 = __importDefault(require("speakeasy"));
const qrcode_1 = __importDefault(require("qrcode"));
const bcrypt_1 = __importDefault(require("bcrypt"));
const crypto_1 = require("crypto");
const prismaClient_1 = require("../../prismaClient");
const errorHandler_1 = require("../../middleware/errorHandler");
const twoFactorHistoryService_1 = require("./twoFactorHistoryService");
class TwoFactorService {
    /**
     * Generate a new TOTP secret and QR code for 2FA setup
     */
    static async setupTwoFactor(usuarioId, email, deviceDetailId) {
        // Check if user exists
        const user = await prismaClient_1.prisma.usuario.findUnique({
            where: { id: usuarioId }
        });
        if (!user) {
            throw new errorHandler_1.NotFoundError('Usuário não encontrado');
        }
        // Generate secret
        const secret = speakeasy_1.default.generateSecret({
            name: `Feirinha Top (${email})`,
            issuer: 'Feirinha Top',
            length: 32
        });
        if (!secret.base32) {
            throw new Error('Failed to generate 2FA secret');
        }
        // Generate QR code
        const qrCodeUrl = await qrcode_1.default.toDataURL(secret.otpauth_url || '');
        // Generate 10 backup codes
        const backupCodes = [];
        const hashedBackupCodes = [];
        for (let i = 0; i < 10; i++) {
            const code = this.generateBackupCode();
            backupCodes.push(code);
            const hashedCode = await bcrypt_1.default.hash(code, 10);
            hashedBackupCodes.push(hashedCode);
        }
        // Store secret and backup codes (not yet enabled)
        await prismaClient_1.prisma.usuario.update({
            where: { id: usuarioId },
            data: {
                two_factor_secret: secret.base32,
                two_factor_backup_codes: JSON.stringify(hashedBackupCodes),
            }
        });
        // Log setup attempt with device detail
        const attempt = await prismaClient_1.prisma.twoFactorAttempt.create({
            data: {
                usuario_id: usuarioId,
                device_detail_id: deviceDetailId || null,
                attempt_type: 'setup',
                success: true
            }
        });
        return {
            secret: secret.base32,
            qrCodeUrl,
            backupCodes,
            attemptId: attempt.id
        };
    }
    /**
     * Verify TOTP token and enable 2FA
     * Returns the attempt ID for linking to sessao_detail
     */
    static async verifyAndEnableTwoFactor(options) {
        const { usuarioId, token, deviceDetailId } = options;
        const user = await prismaClient_1.prisma.usuario.findUnique({
            where: { id: usuarioId },
            select: {
                id: true,
                two_factor_secret: true,
            }
        });
        if (!user) {
            throw new errorHandler_1.NotFoundError('Usuário não encontrado');
        }
        if (!user.two_factor_secret) {
            throw new errorHandler_1.ValidationError('2FA não foi configurado. Execute o setup primeiro.');
        }
        // Verify TOTP token
        const verified = speakeasy_1.default.totp.verify({
            secret: user.two_factor_secret,
            encoding: 'base32',
            token: token,
            window: 2 // Allow 2 time steps before/after for clock skew
        });
        // Log verification attempt with device detail
        const attempt = await prismaClient_1.prisma.twoFactorAttempt.create({
            data: {
                usuario_id: usuarioId,
                device_detail_id: deviceDetailId || null,
                attempt_type: 'verify',
                success: verified,
                failure_reason: verified ? null : 'Invalid TOTP token'
            }
        });
        if (!verified) {
            throw new errorHandler_1.UnauthorizedError('Código 2FA inválido');
        }
        // Enable mobile 2FA (write history row)
        await (0, twoFactorHistoryService_1.setMobileEnabled)(usuarioId, true, usuarioId);
        return { attemptId: attempt.id };
    }
    /**
     * Verify TOTP token during login
     * Returns the attempt ID for linking to sessao_detail
     */
    static async verifyTwoFactorLogin(options) {
        const { usuarioId, token, deviceDetailId } = options;
        const user = await prismaClient_1.prisma.usuario.findUnique({
            where: { id: usuarioId },
            select: {
                id: true,
                two_factor_secret: true,
                two_factor_backup_codes: true
            }
        });
        if (!user) {
            throw new errorHandler_1.NotFoundError('Usuário não encontrado');
        }
        const twoFactorEnabled = await (0, twoFactorHistoryService_1.getTwoFactorEnabled)(usuarioId);
        if (!twoFactorEnabled || !user.two_factor_secret) {
            throw new errorHandler_1.ValidationError('2FA não está habilitado');
        }
        // Try TOTP verification first
        const verified = speakeasy_1.default.totp.verify({
            secret: user.two_factor_secret,
            encoding: 'base32',
            token: token,
            window: 2
        });
        let method = 'totp';
        let successful = verified;
        // If TOTP fails, try backup codes
        if (!verified) {
            const backupCodeVerified = await this.verifyBackupCode(usuarioId, token, deviceDetailId);
            successful = backupCodeVerified;
            if (backupCodeVerified) {
                method = 'backup_code';
            }
        }
        // Log login verification attempt with device detail
        const attempt = await prismaClient_1.prisma.twoFactorAttempt.create({
            data: {
                usuario_id: usuarioId,
                device_detail_id: deviceDetailId || null,
                attempt_type: method === 'backup_code' ? 'backup_code_login' : 'login',
                success: successful,
                failure_reason: successful ? null : 'Invalid 2FA token'
            }
        });
        if (!successful) {
            throw new errorHandler_1.UnauthorizedError('Código 2FA inválido');
        }
        return {
            success: successful,
            attemptId: attempt.id,
            method
        };
    }
    /**
     * Emite um código de uso único por e-mail (6 dígitos, 10 minutos) e
     * invalida os anteriores ainda não usados. Serve ao login com 2FA por
     * e-mail, à redefinição de senha e à desativação do 2FA por e-mail — o
     * mesmo código, conferido por `conferirCodigo('email')`.
     */
    static async emitirOtpPorEmail(user) {
        await prismaClient_1.prisma.twoFactorEmailOtp.updateMany({
            where: { usuario_id: user.id, used_at: null },
            data: { used_at: new Date() },
        });
        // CSPRNG — nunca Math.random para um segredo.
        const code = String((0, crypto_1.randomInt)(100000, 1000000));
        const codeHash = await bcrypt_1.default.hash(code, 10);
        const expiresAt = new Date(Date.now() + 10 * 60 * 1000);
        await prismaClient_1.prisma.twoFactorEmailOtp.create({
            data: { usuario_id: user.id, code_hash: codeHash, expires_at: expiresAt },
        });
        const { sendTwoFactorOtpEmail } = await Promise.resolve().then(() => __importStar(require('../infra/emailService')));
        await sendTwoFactorOtpEmail(user.email, code);
    }
    /**
     * Confere um código do 2º fator FORA do login — redefinição de senha e
     * desativação do 2FA (2026-10-13). `mobile` aceita o código do
     * aplicativo (TOTP) ou um código de backup, que é consumido; `email`
     * aceita o último OTP enviado e ainda válido, que é marcado como usado.
     * Não registra tentativa nem bloqueia: isso é de quem chama.
     */
    static async conferirCodigo(usuarioId, metodo, codigo) {
        const token = String(codigo ?? '').trim();
        if (!token || token.length > 64)
            return { ok: false };
        if (metodo === 'email') {
            const otp = await prismaClient_1.prisma.twoFactorEmailOtp.findFirst({
                where: { usuario_id: usuarioId, used_at: null, expires_at: { gt: new Date() } },
                orderBy: { created_at: 'desc' },
            });
            if (!otp || !(await bcrypt_1.default.compare(token, otp.code_hash)))
                return { ok: false };
            await prismaClient_1.prisma.twoFactorEmailOtp.update({ where: { id: otp.id }, data: { used_at: new Date() } });
            return { ok: true, metodoUsado: 'email_otp' };
        }
        const user = await prismaClient_1.prisma.usuario.findUnique({
            where: { id: usuarioId },
            select: { two_factor_secret: true },
        });
        if (!user?.two_factor_secret)
            return { ok: false };
        const totpOk = speakeasy_1.default.totp.verify({
            secret: user.two_factor_secret, encoding: 'base32', token, window: 2,
        });
        if (totpOk)
            return { ok: true, metodoUsado: 'totp' };
        if (await this.verifyBackupCode(usuarioId, token))
            return { ok: true, metodoUsado: 'backup_code' };
        return { ok: false };
    }
    /**
     * Verify a backup code and remove it after use
     */
    static async verifyBackupCode(usuarioId, code, deviceDetailId) {
        const user = await prismaClient_1.prisma.usuario.findUnique({
            where: { id: usuarioId },
            select: {
                two_factor_backup_codes: true
            }
        });
        if (!user || !user.two_factor_backup_codes) {
            return false;
        }
        try {
            const backupCodes = JSON.parse(user.two_factor_backup_codes);
            // Check each backup code
            for (let i = 0; i < backupCodes.length; i++) {
                const isMatch = await bcrypt_1.default.compare(code, backupCodes[i]);
                if (isMatch) {
                    // Remove used backup code
                    backupCodes.splice(i, 1);
                    await prismaClient_1.prisma.usuario.update({
                        where: { id: usuarioId },
                        data: {
                            two_factor_backup_codes: JSON.stringify(backupCodes)
                        }
                    });
                    // Log backup code usage with device detail
                    await prismaClient_1.prisma.twoFactorAttempt.create({
                        data: {
                            usuario_id: usuarioId,
                            device_detail_id: deviceDetailId || null,
                            attempt_type: 'backup_code_used',
                            success: true
                        }
                    });
                    return true;
                }
            }
            return false;
        }
        catch (error) {
            console.error('Error verifying backup code:', error);
            return false;
        }
    }
    /**
     * Disable 2FA for a user.
     * Returns the attempt ID for linking to sessao_detail.
     */
    static async disableTwoFactor(usuarioId, deviceDetailId) {
        const user = await prismaClient_1.prisma.usuario.findUnique({
            where: { id: usuarioId },
            select: { id: true }
        });
        if (!user) {
            throw new errorHandler_1.NotFoundError('Usuário não encontrado');
        }
        const twoFactorEnabled = await (0, twoFactorHistoryService_1.getTwoFactorEnabled)(usuarioId);
        if (!twoFactorEnabled) {
            throw new errorHandler_1.ValidationError('2FA não está habilitado');
        }
        await (0, twoFactorHistoryService_1.setMobileEnabled)(usuarioId, false, usuarioId);
        await prismaClient_1.prisma.usuario.update({
            where: { id: usuarioId },
            data: {
                two_factor_secret: null,
                two_factor_backup_codes: null
            }
        });
        const attempt = await prismaClient_1.prisma.twoFactorAttempt.create({
            data: {
                usuario_id: usuarioId,
                device_detail_id: deviceDetailId || null,
                attempt_type: 'disable',
                success: true
            }
        });
        return { attemptId: attempt.id };
    }
    /**
     * Regenerate backup codes
     */
    static async regenerateBackupCodes(usuarioId) {
        const userExists = await prismaClient_1.prisma.usuario.findUnique({
            where: { id: usuarioId },
            select: { id: true }
        });
        if (!userExists) {
            throw new errorHandler_1.NotFoundError('Usuário não encontrado');
        }
        const twoFactorEnabled = await (0, twoFactorHistoryService_1.getTwoFactorEnabled)(usuarioId);
        if (!twoFactorEnabled) {
            throw new errorHandler_1.ValidationError('2FA não está habilitado');
        }
        // Generate new backup codes
        const backupCodes = [];
        const hashedBackupCodes = [];
        for (let i = 0; i < 10; i++) {
            const code = this.generateBackupCode();
            backupCodes.push(code);
            const hashedCode = await bcrypt_1.default.hash(code, 10);
            hashedBackupCodes.push(hashedCode);
        }
        // Update backup codes
        await prismaClient_1.prisma.usuario.update({
            where: { id: usuarioId },
            data: {
                two_factor_backup_codes: JSON.stringify(hashedBackupCodes)
            }
        });
        return backupCodes;
    }
    /**
     * Check if user has 2FA enabled
     */
    static async isTwoFactorEnabled(usuarioId) {
        return (0, twoFactorHistoryService_1.getTwoFactorEnabled)(usuarioId);
    }
    /**
     * Get 2FA status for user
     */
    static async getTwoFactorStatus(usuarioId) {
        const user = await prismaClient_1.prisma.usuario.findUnique({
            where: { id: usuarioId },
            select: { two_factor_backup_codes: true }
        });
        if (!user) {
            throw new errorHandler_1.NotFoundError('Usuário não encontrado');
        }
        const { enabled, required } = await (0, twoFactorHistoryService_1.getTwoFactorStatus)(usuarioId);
        let backupCodesRemaining = 0;
        if (user.two_factor_backup_codes) {
            try {
                const codes = JSON.parse(user.two_factor_backup_codes);
                backupCodesRemaining = codes.length;
            }
            catch (error) {
                console.error('Error parsing backup codes:', error);
            }
        }
        return { enabled, required, backupCodesRemaining };
    }
    /**
     * Generate a random backup code (8 characters, alphanumeric)
     */
    static generateBackupCode() {
        const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
        let code = '';
        // CSPRNG: código de backup é segredo de login — Math.random é previsível.
        for (let i = 0; i < 8; i++) {
            code += chars.charAt((0, crypto_1.randomInt)(chars.length));
        }
        return code;
    }
    /**
     * Request 2FA account recovery.
     * Sends a signed recovery link to the user's email.
     * Silent fail when the email is not found or 2FA is not enabled (prevents enumeration).
     */
    static async requestTwoFactorRecovery(email) {
        const user = await prismaClient_1.prisma.usuario.findUnique({
            where: { email },
            select: { id: true, email: true }
        });
        if (!user)
            return;
        const twoFactorEnabled = await (0, twoFactorHistoryService_1.getTwoFactorEnabled)(user.id);
        if (!twoFactorEnabled) {
            return;
        }
        // Expire any existing pending recovery records for this user
        await prismaClient_1.prisma.twoFactorRecovery.updateMany({
            where: { usuario_id: user.id, status: 'pending' },
            data: { status: 'expired' }
        });
        // Generate a cryptographically secure random token (32 bytes → URL-safe base64)
        const crypto = await Promise.resolve().then(() => __importStar(require('crypto')));
        const rawToken = crypto.randomBytes(32).toString('base64url');
        // Hash the token with bcrypt before storing (never store the plain token)
        const tokenHash = await bcrypt_1.default.hash(rawToken, 12);
        const expiresAt = new Date(Date.now() + 60 * 60 * 1000); // 1 hour
        await prismaClient_1.prisma.twoFactorRecovery.create({
            data: {
                usuario_id: user.id,
                token_hash: tokenHash,
                expires_at: expiresAt,
                status: 'pending',
            }
        });
        await prismaClient_1.prisma.twoFactorAttempt.create({
            data: {
                usuario_id: user.id,
                device_detail_id: null,
                attempt_type: 'recovery_request',
                success: true,
            }
        });
        const frontendBaseUrl = (process.env.FRONTEND_BASE_URL || 'http://localhost:5173').replace(/\/$/, '');
        const recoveryUrl = `${frontendBaseUrl}/2fa-recovery?token=${rawToken}`;
        try {
            const { sendTwoFactorRecoveryEmail } = await Promise.resolve().then(() => __importStar(require('../infra/emailService')));
            await sendTwoFactorRecoveryEmail(user.email, recoveryUrl);
        }
        catch (err) {
            console.error('[2FA Recovery] Failed to send recovery email:', err);
        }
        // Sem o link no log (2026-10-21): o token de recuperação vale uma
        // desativação do 2FA; quem lê o log não pode usá-lo.
        console.log(`[2FA Recovery] requested for ${email}`);
    }
    /**
     * Verify a 2FA recovery token and disable 2FA.
     * The token comes from the recovery email link.
     * The user must also supply their account password as an additional security layer.
     */
    static async verifyTwoFactorRecovery(token, senha) {
        // Find all non-expired pending recovery records and check each token
        const pending = await prismaClient_1.prisma.twoFactorRecovery.findMany({
            where: {
                status: 'pending',
                expires_at: { gt: new Date() },
            },
            select: { id: true, usuario_id: true, token_hash: true }
        });
        let matchedRecord = null;
        for (const record of pending) {
            if (await bcrypt_1.default.compare(token, record.token_hash)) {
                matchedRecord = record;
                break;
            }
        }
        if (!matchedRecord) {
            throw new errorHandler_1.UnauthorizedError('Token de recuperação inválido ou expirado');
        }
        const userId = matchedRecord.usuario_id;
        const user = await prismaClient_1.prisma.usuario.findUnique({
            where: { id: userId },
            select: { id: true, email: true }
        });
        if (!user)
            throw new errorHandler_1.ValidationError('2FA não está habilitado para este usuário');
        const twoFactorEnabled = await (0, twoFactorHistoryService_1.getTwoFactorEnabled)(userId);
        if (!twoFactorEnabled) {
            throw new errorHandler_1.ValidationError('2FA não está habilitado para este usuário');
        }
        const { PasswordService } = require('./passwordService');
        const latestPassword = await PasswordService.getLatestPassword(userId);
        if (!latestPassword?.senha_hash) {
            throw new errorHandler_1.ValidationError('Usuário não possui senha configurada');
        }
        const passwordValid = await PasswordService.verifyPassword(senha, latestPassword.senha_hash);
        if (!passwordValid) {
            await prismaClient_1.prisma.twoFactorAttempt.create({
                data: {
                    usuario_id: userId,
                    device_detail_id: null,
                    attempt_type: 'recovery_verify',
                    success: false,
                    failure_reason: 'Invalid password',
                }
            });
            throw new errorHandler_1.UnauthorizedError('Senha incorreta');
        }
        const now = new Date();
        await prismaClient_1.prisma.$transaction(async (tx) => {
            // Disable 2FA and wipe all 2FA data
            await tx.usuario.update({
                where: { id: userId },
                data: {
                    two_factor_secret: null,
                    two_factor_backup_codes: null,
                    two_factor_used_backup_codes: null,
                    two_factor_recovery_token: null,
                    two_factor_recovery_expires: null,
                }
            });
            // Write history rows — disable both mobile and email 2FA
            const now2 = new Date();
            await tx.usuarioTwoFactorMobileEnabled.create({
                data: { usuario_id: userId, enabled: false, cancelled_by: userId, cancelled_at: now2 },
            });
            // A EXIGÊNCIA (mobile_required) fica como está (2026-10-21): a
            // recuperação desliga o 2FA de hoje, não a política da conta.
            // Com required=true o próximo login cai em requiresTwoFactorSetup
            // e a pessoa reconfigura — antes a exigência sumia em silêncio.
            await tx.usuarioTwoFactorEmailEnabled.create({
                data: { usuario_id: userId, enabled: false, cancelled_by: userId, cancelled_at: now2 },
            });
            // Mark this recovery record as completed
            await tx.twoFactorRecovery.update({
                where: { id: matchedRecord.id },
                data: { status: 'completed', completed_at: now }
            });
            // Expire any remaining pending recovery records for this user
            await tx.twoFactorRecovery.updateMany({
                where: { usuario_id: userId, status: 'pending' },
                data: { status: 'expired' }
            });
            // Revoke all active sessions
            await tx.sessao.updateMany({
                where: { usuario_id: userId, revoked: false },
                data: { revoked: true, revoked_at: now, revoked_reason: '2fa_recovery' }
            });
            await tx.twoFactorAttempt.create({
                data: {
                    usuario_id: userId,
                    device_detail_id: null,
                    attempt_type: 'recovery_verify',
                    success: true,
                }
            });
        });
        return {
            success: true,
            message: '2FA desativado com sucesso. Por segurança, todas as sessões ativas foram encerradas. Faça login novamente.'
        };
    }
    /**
     * Check recovery status for a user
     */
    static async getRecoveryStatus(userId) {
        const pendingRecovery = await prismaClient_1.prisma.twoFactorRecovery.findFirst({
            where: {
                usuario_id: userId,
                status: 'pending',
                expires_at: { gt: new Date() }
            },
            select: {
                expires_at: true
            }
        });
        return {
            hasPendingRecovery: !!pendingRecovery,
            pendingRecoveryExpiry: pendingRecovery?.expires_at
        };
    }
}
exports.TwoFactorService = TwoFactorService;
//# sourceMappingURL=twoFactorService.js.map