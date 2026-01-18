// Service for managing password history
import { prisma } from '../prismaClient';
import bcrypt from 'bcrypt';

export class PasswordHistoryService {
    // Number of previous passwords to check (configurable)
    private static readonly HISTORY_LIMIT = parseInt(process.env.PASSWORD_HISTORY_LIMIT || '5', 10);

    /**
     * Check if a password has been used before by this user
     * @param userId - User ID
     * @param newPassword - Plain text password to check
     * @returns true if password was used before, false if it's new
     */
    static async isPasswordReused(userId: string, newPassword: string): Promise<boolean> {
        // Get the last N passwords for this user
        const passwordHistory = await prisma.usuarioPassword.findMany({
            where: { usuario_id: userId },
            orderBy: { created_at: 'desc' },
            take: this.HISTORY_LIMIT
        });

        // Check if new password matches any historical password
        for (const record of passwordHistory) {
            const matches = await bcrypt.compare(newPassword, record.senha_hash);
            if (matches) {
                return true; // Password was used before
            }
        }

        return false; // Password is new
    }

    /**
     * Store the current password in history
     * @param userId - User ID
     * @param passwordHash - bcrypt hash of the password
     */
    static async addToHistory(userId: string, passwordHash: string): Promise<void> {
        await prisma.usuarioPassword.create({
            data: {
                usuario_id: userId,
                senha_hash: passwordHash
            }
        });

        // Optional: Clean up old entries beyond the limit to prevent unbounded growth
        await this.cleanupOldPasswords(userId);
    }

    /**
     * Clean up password history beyond the configured limit
     * @param userId - User ID
     */
    private static async cleanupOldPasswords(userId: string): Promise<void> {
        // Get all password history for user, ordered by date
        const allHistory = await prisma.usuarioPassword.findMany({
            where: { usuario_id: userId },
            orderBy: { created_at: 'desc' },
            select: { id: true }
        });

        // If we have more than the limit, delete the oldest ones
        if (allHistory.length > this.HISTORY_LIMIT) {
            const idsToKeep = allHistory.slice(0, this.HISTORY_LIMIT).map(h => h.id);
            
            await prisma.usuarioPassword.deleteMany({
                where: {
                    usuario_id: userId,
                    id: { notIn: idsToKeep }
                }
            });
        }
    }

    /**
     * Initialize password history for a new user with their first password
     * @param userId - User ID
     * @param passwordHash - bcrypt hash of the initial password
     */
    static async initializeForUser(userId: string, passwordHash: string): Promise<void> {
        await this.addToHistory(userId, passwordHash);
    }

    /**
     * Get password history count for a user (for debugging/admin)
     * @param userId - User ID
     * @returns Number of stored passwords
     */
    static async getHistoryCount(userId: string): Promise<number> {
        return await prisma.usuarioPassword.count({
            where: { usuario_id: userId }
        });
    }
}
