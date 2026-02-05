import { prisma } from '../prismaClient';
import { NotFoundError, ValidationError } from '../middleware/errorHandler';
import * as bcrypt from 'bcrypt';
import { createPasswordResetToken as generateResetToken } from './passwordResetService';
import { DeviceDetailService } from './deviceDetailService';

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
     * Request password reset (sends email with reset link)
     */
    static async requestPasswordReset(email: string) {
        const user = await prisma.usuario.findUnique({
            where: { email }
        });

        if (!user) {
            // Return success even if user not found (security best practice)
            return {
                message: 'Se o email existir, um link de recuperação será enviado'
            };
        }

        const token = await generateResetToken(user.id);

        // Send password reset email
        const frontendBaseUrl = (process.env.FRONTEND_BASE_URL || 'http://localhost:5173').replace(/\/$/, '');
        const resetUrl = `${frontendBaseUrl}/reset-password?token=${token}`;
        
        try {
            const { sendPasswordResetEmail } = await import('./emailService');
            await sendPasswordResetEmail(email, resetUrl);
            console.log(`✅ Password reset email sent to ${email}`);
        } catch (error) {
            console.error(`❌ Failed to send password reset email to ${email}:`, error);
            // Log the token in development mode even if email fails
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
    static async generatePasswordResetToken(email: string) {
        return this.requestPasswordReset(email);
    }

    /**
     * Reset password with token (no current password required)
     */
    static async resetPassword(userId: string, newPassword: string) {
        const user = await prisma.usuario.findUnique({
            where: { id: userId }
        });

        if (!user) {
            throw new NotFoundError('Usuário não encontrado');
        }

        // Check if new password matches any recent passwords
        if (await this.isPasswordReused(userId, newPassword)) {
            throw new ValidationError('Esta senha já foi utilizada recentemente. Por favor, escolha uma senha diferente.');
        }

        // Create new password record
        await this.createPassword(userId, newPassword);

        return {
            message: 'Senha redefinida com sucesso'
        };
    }
}
