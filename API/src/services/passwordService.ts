import { prisma } from '../prismaClient';
import { NotFoundError, ValidationError } from '../middleware/errorHandler';
import * as bcrypt from 'bcrypt';
import { createPasswordResetToken as generateResetToken } from './passwordResetService';
import { DeviceDetailService, DeviceInfo } from './deviceDetailService';
import crypto from 'crypto';

export interface UpdatePasswordData {
    senhaAtual: string;
    novaSenha: string;
}

export class PasswordService {
    private static SALT_ROUNDS = 10;
    private static PASSWORD_HISTORY_COUNT = 5;

    /**
     * Hash a password
     */
    static async hashPassword(password: string): Promise<string> {
        return bcrypt.hash(password, this.SALT_ROUNDS);
    }

    /**
     * Verify a password against a hash
     */
    static async verifyPassword(password: string, hash: string): Promise<boolean> {
        return bcrypt.compare(password, hash);
    }

    /**
     * Create a new password record for a user
     * @param userId - The user ID
     * @param password - The plain text password to hash
     * @param deviceDetailId - Optional: existing device_detail ID to link
     * @param deviceFingerprintHash - Optional: fingerprint hash to find existing device
     */
    static async createPassword(
        userId: string, 
        password: string, 
        deviceDetailId?: string,
        deviceFingerprintHash?: string
    ) {
        const hashedPassword = await this.hashPassword(password);
        
        const data: any = {
            usuario_id: userId,
            senha_hash: hashedPassword
        };
        
        // If deviceDetailId is provided, use it directly
        if (deviceDetailId) {
            data.device_detail_id = deviceDetailId;
        } 
        // Otherwise, if fingerprint hash is provided, look up existing device
        else if (deviceFingerprintHash) {
            const device = await DeviceDetailService.findByHash(deviceFingerprintHash);
            if (device) {
                data.device_detail_id = device.id;
            }
        }
        
        return prisma.usuarioPassword.create({ data });
    }

    /**
     * Get the latest password for a user
     */
    static async getLatestPassword(userId: string) {
        return prisma.usuarioPassword.findFirst({
            where: { usuario_id: userId },
            orderBy: { created_at: 'desc' }
        });
    }

    /**
     * Get password history for a user
     */
    static async getPasswordHistory(userId: string, count = this.PASSWORD_HISTORY_COUNT) {
        return prisma.usuarioPassword.findMany({
            where: { usuario_id: userId },
            orderBy: { created_at: 'desc' },
            take: count
        });
    }

    /**
     * Check if a password has been used recently
     */
    static async isPasswordReused(userId: string, newPassword: string): Promise<boolean> {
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
    static async verifyCredentials(email: string, senha: string) {
        const user = await prisma.usuario.findUnique({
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
    static async updatePassword(userId: string, passwordData: UpdatePasswordData) {
        const user = await prisma.usuario.findUnique({
            where: { id: userId }
        });

        if (!user) {
            throw new NotFoundError('Usuário não encontrado');
        }

        const latestPassword = await this.getLatestPassword(userId);

        if (!latestPassword) {
            throw new NotFoundError('Usuário não encontrado');
        }

        // Verify current password
        const valid = await this.verifyPassword(passwordData.senhaAtual, latestPassword.senha_hash);

        if (!valid) {
            throw new ValidationError('Senha atual incorreta');
        }

        // Check if new password matches any recent passwords
        if (await this.isPasswordReused(userId, passwordData.novaSenha)) {
            throw new ValidationError('Esta senha já foi utilizada recentemente. Por favor, escolha uma senha diferente.');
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
    static async changePassword(userId: string, passwordData: { senhaAtual: string; novaSenha: string }) {
        return this.updatePassword(userId, passwordData);
    }

    /**
     * Resolve or create a device_detail record from a DeviceInfo object.
     * Returns the device_detail id, or null if device info is absent.
     */
    private static async resolveDeviceDetailId(
        deviceInfo?: (DeviceInfo & { ip?: string }) | null
    ): Promise<string | null> {
        if (!deviceInfo?.userAgent) return null;
        try {
            const fingerprintHash = crypto
                .createHash('sha256')
                .update([
                    deviceInfo.userAgent,
                    deviceInfo.deviceType        ?? '',
                    deviceInfo.screenResolution  ?? '',
                    deviceInfo.screenColorDepth != null ? String(deviceInfo.screenColorDepth) : '',
                    deviceInfo.pixelRatio       != null ? String(deviceInfo.pixelRatio)       : '',
                ].join('|'))
                .digest('hex');
            const device = await DeviceDetailService.findOrCreate(fingerprintHash, deviceInfo);
            return device.id;
        } catch {
            return null;
        }
    }

    /**
     * Request password reset (sends email with reset link).
     * Records a password_reset_attempt row with device_detail_asking_id.
     */
    static async requestPasswordReset(
        email: string,
        deviceInfo?: (DeviceInfo & { ip?: string }) | null
    ) {
        const user = await prisma.usuario.findUnique({ where: { email } });

        const askingDeviceId = await this.resolveDeviceDetailId(deviceInfo);

        if (!user) {
            // Record the failed attempt (user not found) — still return success to caller
            // so we don't leak whether the email exists.
            await prisma.passwordResetAttempt.create({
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

        const token = await generateResetToken(user.id);

        await prisma.passwordResetAttempt.create({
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
            const { sendPasswordResetEmail } = await import('./emailService');
            await sendPasswordResetEmail(email, resetUrl);
            console.log(`✅ Password reset email sent to ${email}`);
        } catch (error) {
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
    static async generatePasswordResetToken(
        email: string,
        deviceInfo?: (DeviceInfo & { ip?: string }) | null
    ) {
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
    static async resetPassword(
        userId: string,
        newPassword: string,
        email?: string,
        deviceInfo?: (DeviceInfo & { ip?: string }) | null
    ) {
        const user = await prisma.usuario.findUnique({ where: { id: userId } });

        if (!user) {
            throw new NotFoundError('Usuário não encontrado');
        }

        const confirmationDeviceId = await this.resolveDeviceDetailId(deviceInfo);
        const attemptEmail = email ?? user.email;

        if (await this.isPasswordReused(userId, newPassword)) {
            await prisma.passwordResetAttempt.create({
                data: {
                    usuario_id: userId,
                    email: attemptEmail,
                    success: false,
                    ip_address: deviceInfo?.ip ?? null,
                    failure_reason: 'password_reused',
                    device_detail_confirmation_id: confirmationDeviceId,
                }
            });
            throw new ValidationError('Esta senha já foi utilizada recentemente. Por favor, escolha uma senha diferente.');
        }

        await this.createPassword(userId, newPassword);

        await prisma.passwordResetAttempt.create({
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
