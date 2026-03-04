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
exports.PasswordService = void 0;
const prismaClient_1 = require("../prismaClient");
const errorHandler_1 = require("../middleware/errorHandler");
const bcrypt = __importStar(require("bcrypt"));
const passwordResetService_1 = require("./passwordResetService");
const deviceDetailService_1 = require("./deviceDetailService");
const crypto_1 = __importDefault(require("crypto"));
class PasswordService {
    /**
     * Hash a password
     */
    static async hashPassword(password) {
        return bcrypt.hash(password, this.SALT_ROUNDS);
    }
    /**
     * Verify a password against a hash
     */
    static async verifyPassword(password, hash) {
        return bcrypt.compare(password, hash);
    }
    /**
     * Create a new password record for a user
     * @param userId - The user ID
     * @param password - The plain text password to hash
     * @param deviceDetailId - Optional: existing device_detail ID to link
     * @param deviceFingerprintHash - Optional: fingerprint hash to find existing device
     */
    static async createPassword(userId, password, deviceDetailId, deviceFingerprintHash) {
        const hashedPassword = await this.hashPassword(password);
        const data = {
            usuario_id: userId,
            senha_hash: hashedPassword
        };
        // If deviceDetailId is provided, use it directly
        if (deviceDetailId) {
            data.device_detail_id = deviceDetailId;
        }
        // Otherwise, if fingerprint hash is provided, look up existing device
        else if (deviceFingerprintHash) {
            const device = await deviceDetailService_1.DeviceDetailService.findByHash(deviceFingerprintHash);
            if (device) {
                data.device_detail_id = device.id;
            }
        }
        return prismaClient_1.prisma.usuarioPassword.create({ data });
    }
    /**
     * Get the latest password for a user
     */
    static async getLatestPassword(userId) {
        return prismaClient_1.prisma.usuarioPassword.findFirst({
            where: { usuario_id: userId },
            orderBy: { created_at: 'desc' }
        });
    }
    /**
     * Get password history for a user
     */
    static async getPasswordHistory(userId, count = this.PASSWORD_HISTORY_COUNT) {
        return prismaClient_1.prisma.usuarioPassword.findMany({
            where: { usuario_id: userId },
            orderBy: { created_at: 'desc' },
            take: count
        });
    }
    /**
     * Check if a password has been used recently
     */
    static async isPasswordReused(userId, newPassword) {
        const history = await this.getPasswordHistory(userId);
        for (const oldPassword of history) {
            if (await this.verifyPassword(newPassword, oldPassword.senha_hash)) {
                return true;
            }
        }
        return false;
    }
    /**
     * Verify user credentials (email + password)
     */
    static async verifyCredentials(email, senha) {
        const user = await prismaClient_1.prisma.usuario.findUnique({
            where: { email },
            select: {
                id: true,
                email: true,
                username_slug: true,
                email_validado: true
            }
        });
        if (!user) {
            return null;
        }
        const password = await this.getLatestPassword(user.id);
        if (!password) {
            return null;
        }
        const valid = await this.verifyPassword(senha, password.senha_hash);
        if (!valid) {
            return null;
        }
        return {
            id: user.id,
            email: user.email,
            username_slug: user.username_slug,
            email_validado: user.email_validado
        };
    }
    /**
     * Update user password (requires current password)
     */
    static async updatePassword(userId, passwordData) {
        const user = await prismaClient_1.prisma.usuario.findUnique({
            where: { id: userId }
        });
        if (!user) {
            throw new errorHandler_1.NotFoundError('Usuário não encontrado');
        }
        const latestPassword = await this.getLatestPassword(userId);
        if (!latestPassword) {
            throw new errorHandler_1.NotFoundError('Usuário não encontrado');
        }
        // Verify current password
        const valid = await this.verifyPassword(passwordData.senhaAtual, latestPassword.senha_hash);
        if (!valid) {
            throw new errorHandler_1.ValidationError('Senha atual incorreta');
        }
        // Check if new password matches any recent passwords
        if (await this.isPasswordReused(userId, passwordData.novaSenha)) {
            throw new errorHandler_1.ValidationError('Esta senha já foi utilizada recentemente. Por favor, escolha uma senha diferente.');
        }
        // Create new password record
        await this.createPassword(userId, passwordData.novaSenha);
        return {
            message: 'Senha alterada com sucesso'
        };
    }
    /**
     * Change password (alias for updatePassword)
     */
    static async changePassword(userId, passwordData) {
        return this.updatePassword(userId, passwordData);
    }
    /**
     * Resolve or create a device_detail record from a DeviceInfo object.
     * Returns the device_detail id, or null if device info is absent.
     */
    static async resolveDeviceDetailId(deviceInfo) {
        if (!deviceInfo?.userAgent)
            return null;
        try {
            const fingerprintHash = crypto_1.default
                .createHash('sha256')
                .update([
                deviceInfo.userAgent,
                deviceInfo.deviceType ?? '',
                deviceInfo.screenResolution ?? '',
                deviceInfo.screenColorDepth != null ? String(deviceInfo.screenColorDepth) : '',
                deviceInfo.pixelRatio != null ? String(deviceInfo.pixelRatio) : '',
            ].join('|'))
                .digest('hex');
            const device = await deviceDetailService_1.DeviceDetailService.findOrCreate(fingerprintHash, deviceInfo);
            return device.id;
        }
        catch {
            return null;
        }
    }
    /**
     * Request password reset (sends email with reset link).
     * Records a password_reset_attempt row with device_detail_asking_id.
     */
    static async requestPasswordReset(email, deviceInfo) {
        const user = await prismaClient_1.prisma.usuario.findUnique({ where: { email } });
        const askingDeviceId = await this.resolveDeviceDetailId(deviceInfo);
        if (!user) {
            // Record the failed attempt (user not found) — still return success to caller
            // so we don't leak whether the email exists.
            await prismaClient_1.prisma.passwordResetAttempt.create({
                data: {
                    email,
                    success: false,
                    ip_address: deviceInfo?.ip ?? null,
                    failure_reason: 'user_not_found',
                    device_detail_asking_id: askingDeviceId,
                }
            });
            return { message: 'Se o email existir, um link de recuperação será enviado' };
        }
        const token = await (0, passwordResetService_1.createPasswordResetToken)(user.id);
        await prismaClient_1.prisma.passwordResetAttempt.create({
            data: {
                usuario_id: user.id,
                email,
                success: true,
                ip_address: deviceInfo?.ip ?? null,
                device_detail_asking_id: askingDeviceId,
            }
        });
        const frontendBaseUrl = (process.env.FRONTEND_BASE_URL || 'http://localhost:5173').replace(/\/$/, '');
        const resetUrl = `${frontendBaseUrl}/reset-password?token=${token}`;
        try {
            const { sendPasswordResetEmail } = await Promise.resolve().then(() => __importStar(require('./emailService')));
            await sendPasswordResetEmail(email, resetUrl);
            console.log(`✅ Password reset email sent to ${email}`);
        }
        catch (error) {
            console.error(`❌ Failed to send password reset email to ${email}:`, error);
            if (process.env.NODE_ENV === 'development') {
                console.log(`Password reset token for ${email}: ${token}`);
                console.log(`Reset URL: ${resetUrl}`);
            }
        }
        return {
            message: 'Se o email existir, um link de recuperação será enviado',
            ...(process.env.NODE_ENV === 'development' && { token })
        };
    }
    /**
     * Generate password reset token (alias for requestPasswordReset)
     */
    static async generatePasswordResetToken(email, deviceInfo) {
        return this.requestPasswordReset(email, deviceInfo);
    }
    /**
     * Reset password with token (no current password required).
     * Records a password_reset_attempt row with device_detail_confirmation_id.
     * @param userId       - Resolved from the validated token
     * @param newPassword  - The new plain-text password
     * @param email        - Email of the user (for the attempt record)
     * @param deviceInfo   - Device that submitted the token
     */
    static async resetPassword(userId, newPassword, email, deviceInfo) {
        const user = await prismaClient_1.prisma.usuario.findUnique({ where: { id: userId } });
        if (!user) {
            throw new errorHandler_1.NotFoundError('Usuário não encontrado');
        }
        const confirmationDeviceId = await this.resolveDeviceDetailId(deviceInfo);
        const attemptEmail = email ?? user.email;
        if (await this.isPasswordReused(userId, newPassword)) {
            await prismaClient_1.prisma.passwordResetAttempt.create({
                data: {
                    usuario_id: userId,
                    email: attemptEmail,
                    success: false,
                    ip_address: deviceInfo?.ip ?? null,
                    failure_reason: 'password_reused',
                    device_detail_confirmation_id: confirmationDeviceId,
                }
            });
            throw new errorHandler_1.ValidationError('Esta senha já foi utilizada recentemente. Por favor, escolha uma senha diferente.');
        }
        await this.createPassword(userId, newPassword);
        await prismaClient_1.prisma.passwordResetAttempt.create({
            data: {
                usuario_id: userId,
                email: attemptEmail,
                success: true,
                ip_address: deviceInfo?.ip ?? null,
                device_detail_confirmation_id: confirmationDeviceId,
            }
        });
        return { message: 'Senha redefinida com sucesso' };
    }
}
exports.PasswordService = PasswordService;
PasswordService.SALT_ROUNDS = 10;
PasswordService.PASSWORD_HISTORY_COUNT = 5;
//# sourceMappingURL=passwordService.js.map