"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.TwoFactorService = void 0;
const speakeasy_1 = __importDefault(require("speakeasy"));
const qrcode_1 = __importDefault(require("qrcode"));
const bcrypt_1 = __importDefault(require("bcrypt"));
const prismaClient_1 = require("../prismaClient");
const errorHandler_1 = require("../middleware/errorHandler");
class TwoFactorService {
    /**
     * Generate a new TOTP secret and QR code for 2FA setup
     */
    static async setupTwoFactor(usuarioId, email) {
        // Check if user exists
        const user = await prismaClient_1.prisma.usuario.findUnique({
            where: { id: usuarioId }
        });
        if (!user) {
            throw new errorHandler_1.NotFoundError('Usuário não encontrado');
        }
        // Generate secret
        const secret = speakeasy_1.default.generateSecret({
            name: `Esquerda Compra (${email})`,
            issuer: 'Esquerda Compra',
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
                two_factor_enabled: false // Will be enabled after verification
            }
        });
        // Log setup attempt
        await prismaClient_1.prisma.twoFactorAttempt.create({
            data: {
                usuario_id: usuarioId,
                attempt_type: 'setup',
                success: true
            }
        });
        return {
            secret: secret.base32,
            qrCodeUrl,
            backupCodes
        };
    }
    /**
     * Verify TOTP token and enable 2FA
     */
    static async verifyAndEnableTwoFactor(options) {
        const { usuarioId, token, ipCountry, ipRegion, ipCity, userAgent } = options;
        const user = await prismaClient_1.prisma.usuario.findUnique({
            where: { id: usuarioId },
            select: {
                id: true,
                two_factor_secret: true,
                two_factor_enabled: true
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
        // Log verification attempt
        await prismaClient_1.prisma.twoFactorAttempt.create({
            data: {
                usuario_id: usuarioId,
                attempt_type: 'verify',
                success: verified
            }
        });
        if (!verified) {
            throw new errorHandler_1.UnauthorizedError('Código 2FA inválido');
        }
        // Enable 2FA
        await prismaClient_1.prisma.usuario.update({
            where: { id: usuarioId },
            data: {
                two_factor_enabled: true
            }
        });
    }
    /**
     * Verify TOTP token during login
     */
    static async verifyTwoFactorLogin(options) {
        const { usuarioId, token, ipCountry, ipRegion, ipCity, userAgent } = options;
        const user = await prismaClient_1.prisma.usuario.findUnique({
            where: { id: usuarioId },
            select: {
                id: true,
                two_factor_secret: true,
                two_factor_enabled: true,
                two_factor_backup_codes: true
            }
        });
        if (!user) {
            throw new errorHandler_1.NotFoundError('Usuário não encontrado');
        }
        if (!user.two_factor_enabled || !user.two_factor_secret) {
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
            const backupCodeVerified = await this.verifyBackupCode(usuarioId, token);
            successful = backupCodeVerified;
            if (backupCodeVerified) {
                method = 'backup_code';
            }
        }
        // Log login verification attempt
        await prismaClient_1.prisma.twoFactorAttempt.create({
            data: {
                usuario_id: usuarioId,
                attempt_type: 'verify',
                success: successful
            }
        });
        if (!successful) {
            throw new errorHandler_1.UnauthorizedError('Código 2FA inválido');
        }
        return successful;
    }
    /**
     * Verify a backup code and remove it after use
     */
    static async verifyBackupCode(usuarioId, code) {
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
                    // Log backup code usage
                    await prismaClient_1.prisma.twoFactorAttempt.create({
                        data: {
                            usuario_id: usuarioId,
                            attempt_type: 'recovery',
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
     * Disable 2FA for a user
     */
    static async disableTwoFactor(usuarioId) {
        const user = await prismaClient_1.prisma.usuario.findUnique({
            where: { id: usuarioId }
        });
        if (!user) {
            throw new errorHandler_1.NotFoundError('Usuário não encontrado');
        }
        await prismaClient_1.prisma.usuario.update({
            where: { id: usuarioId },
            data: {
                two_factor_enabled: false,
                two_factor_secret: null,
                two_factor_backup_codes: null
            }
        });
    }
    /**
     * Regenerate backup codes
     */
    static async regenerateBackupCodes(usuarioId) {
        const user = await prismaClient_1.prisma.usuario.findUnique({
            where: { id: usuarioId },
            select: {
                two_factor_enabled: true
            }
        });
        if (!user) {
            throw new errorHandler_1.NotFoundError('Usuário não encontrado');
        }
        if (!user.two_factor_enabled) {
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
        const user = await prismaClient_1.prisma.usuario.findUnique({
            where: { id: usuarioId },
            select: {
                two_factor_enabled: true
            }
        });
        return user?.two_factor_enabled || false;
    }
    /**
     * Get 2FA status for user
     */
    static async getTwoFactorStatus(usuarioId) {
        const user = await prismaClient_1.prisma.usuario.findUnique({
            where: { id: usuarioId },
            select: {
                two_factor_enabled: true,
                two_factor_required: true,
                two_factor_backup_codes: true
            }
        });
        if (!user) {
            throw new errorHandler_1.NotFoundError('Usuário não encontrado');
        }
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
        return {
            enabled: user.two_factor_enabled || false,
            required: user.two_factor_required || false,
            backupCodesRemaining
        };
    }
    /**
     * Generate a random backup code (8 characters, alphanumeric)
     */
    static generateBackupCode() {
        const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
        let code = '';
        for (let i = 0; i < 8; i++) {
            code += chars.charAt(Math.floor(Math.random() * chars.length));
        }
        return code;
    }
    /**
     * Request 2FA account recovery - Generates a secure recovery token
     * User must provide email - we'll send a recovery link
     * This is used when user loses both TOTP device and backup codes
     *
     * Security measures:
     * - Token is cryptographically random (32 bytes)
     * - Token is hashed with Argon2id before storage
     * - Token expires in 1 hour
     * - One-time use only
     * - Logged for audit trail
     */
    static async requestTwoFactorRecovery(email) {
        const user = await prismaClient_1.prisma.usuario.findUnique({
            where: { email },
            select: {
                id: true,
                email: true,
                two_factor_enabled: true
            }
        });
        // Always return success message (don't reveal if email exists - security)
        // But only process if user exists and has 2FA enabled
        if (!user || !user.two_factor_enabled) {
            return; // Silent fail - no error to prevent user enumeration
        }
        // Import password reset service for token generation
        const { createPasswordResetToken } = require('./passwordResetService');
        // Generate secure recovery token (reuses password reset token infrastructure)
        // This is cryptographically secure: random 32 bytes, Argon2id hashed
        const recoveryToken = await createPasswordResetToken(user.id, 60 * 60); // 1 hour expiry
        // Store recovery request in separate table for audit
        await prismaClient_1.prisma.twoFactorRecovery.create({
            data: {
                usuario_id: user.id,
                token_hash: recoveryToken, // Note: This gets re-hashed in passwordResetToken table
                expires_at: new Date(Date.now() + 60 * 60 * 1000),
                status: 'pending'
            }
        });
        // Log recovery request
        await prismaClient_1.prisma.twoFactorAttempt.create({
            data: {
                usuario_id: user.id,
                attempt_type: 'recovery_request',
                success: true
            }
        });
        // TODO: Send recovery email with token
        // Email should contain link: https://esquerdacompra.com/2fa-recovery?token={recoveryToken}
        // For now, we just generate and store the token
        console.log(`2FA Recovery requested for ${email}`);
        console.log(`Recovery token: ${recoveryToken}`);
    }
    /**
     * Verify 2FA recovery token and disable 2FA
     * User must also provide current password as additional security layer
     *
     * This will:
     * - Verify recovery token validity
     * - Verify user's password
     * - Disable 2FA completely
     * - Clear TOTP secret and backup codes
     * - Invalidate all sessions (force re-login)
     * - Log recovery for audit
     */
    static async verifyTwoFactorRecovery(token, senha) {
        // Verify token using password reset service infrastructure
        const { verifyPasswordResetToken } = require('./passwordResetService');
        const tokenVerification = await verifyPasswordResetToken(token);
        if (!tokenVerification.valid || !tokenVerification.userId) {
            throw new errorHandler_1.UnauthorizedError('Token de recuperação inválido ou expirado');
        }
        const userId = tokenVerification.userId;
        // Get user and verify they have 2FA enabled
        const user = await prismaClient_1.prisma.usuario.findUnique({
            where: { id: userId },
            select: {
                id: true,
                email: true,
                two_factor_enabled: true,
                password: {
                    select: {
                        senha_hash: true
                    }
                }
            }
        });
        if (!user || !user.two_factor_enabled) {
            throw new errorHandler_1.ValidationError('2FA não está habilitado para este usuário');
        }
        // Verify password as additional security measure
        if (!user.password?.senha_hash) {
            throw new errorHandler_1.ValidationError('Usuário não possui senha configurada');
        }
        const passwordValid = await bcrypt_1.default.compare(senha, user.password.senha_hash);
        if (!passwordValid) {
            // Log failed attempt
            await prismaClient_1.prisma.twoFactorAttempt.create({
                data: {
                    usuario_id: userId,
                    attempt_type: 'recovery_verify',
                    success: false
                }
            });
            throw new errorHandler_1.UnauthorizedError('Senha incorreta');
        }
        // All verifications passed - disable 2FA
        await prismaClient_1.prisma.$transaction(async (tx) => {
            // Disable 2FA and clear secrets
            await tx.usuario.update({
                where: { id: userId },
                data: {
                    two_factor_enabled: false,
                    two_factor_secret: null,
                    two_factor_backup_codes: null,
                    two_factor_required: false
                }
            });
            // Mark recovery as completed
            await tx.twoFactorRecovery.updateMany({
                where: {
                    usuario_id: userId,
                    status: 'pending'
                },
                data: {
                    status: 'completed',
                    completed_at: new Date()
                }
            });
            // Mark password reset token as used (to prevent reuse)
            const { verifyAndConsumeToken } = require('./passwordResetService');
            // We don't actually change the password, but we mark token as used
            await tx.passwordResetToken.updateMany({
                where: {
                    usuario_id: userId,
                    used_at: null
                },
                data: {
                    used_at: new Date()
                }
            });
            // Invalidate all active sessions (force re-login for security)
            await tx.sessao.updateMany({
                where: {
                    usuario_id: userId,
                    revoked: false
                },
                data: {
                    revoked: true
                }
            });
            // Log successful recovery
            await tx.twoFactorAttempt.create({
                data: {
                    usuario_id: userId,
                    attempt_type: 'recovery_verify',
                    success: true
                }
            });
        });
        return {
            success: true,
            message: '2FA foi desativado com sucesso. Por segurança, todas as sessões ativas foram encerradas. Faça login novamente.'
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