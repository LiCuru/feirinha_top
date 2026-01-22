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
                successful: true,
                created_at: new Date()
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
                ip_country: ipCountry,
                ip_region: ipRegion,
                ip_city: ipCity,
                user_agent: userAgent,
                successful: verified,
                created_at: new Date()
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
                ip_country: ipCountry,
                ip_region: ipRegion,
                ip_city: ipCity,
                user_agent: userAgent,
                successful: successful,
                created_at: new Date()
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
                            successful: true,
                            created_at: new Date()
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
}
exports.TwoFactorService = TwoFactorService;
//# sourceMappingURL=twoFactorService.js.map