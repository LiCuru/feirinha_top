"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.PasswordHistoryService = void 0;
// Service for managing password history
const prismaClient_1 = require("../prismaClient");
const bcrypt_1 = __importDefault(require("bcrypt"));
class PasswordHistoryService {
    /**
     * Check if a password has been used before by this user
     * @param userId - User ID
     * @param newPassword - Plain text password to check
     * @returns true if password was used before, false if it's new
     */
    static async isPasswordReused(userId, newPassword) {
        // Get the last N passwords for this user
        const passwordHistory = await prismaClient_1.prisma.usuarioPassword.findMany({
            where: { usuario_id: userId },
            orderBy: { created_at: 'desc' },
            take: this.HISTORY_LIMIT
        });
        // Check if new password matches any historical password
        for (const record of passwordHistory) {
            const matches = await bcrypt_1.default.compare(newPassword, record.senha_hash);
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
    static async addToHistory(userId, passwordHash) {
        await prismaClient_1.prisma.usuarioPassword.create({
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
    static async cleanupOldPasswords(userId) {
        // Get all password history for user, ordered by date
        const allHistory = await prismaClient_1.prisma.usuarioPassword.findMany({
            where: { usuario_id: userId },
            orderBy: { created_at: 'desc' },
            select: { id: true }
        });
        // If we have more than the limit, delete the oldest ones
        if (allHistory.length > this.HISTORY_LIMIT) {
            const idsToKeep = allHistory.slice(0, this.HISTORY_LIMIT).map(h => h.id);
            await prismaClient_1.prisma.usuarioPassword.deleteMany({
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
    static async initializeForUser(userId, passwordHash) {
        await this.addToHistory(userId, passwordHash);
    }
    /**
     * Get password history count for a user (for debugging/admin)
     * @param userId - User ID
     * @returns Number of stored passwords
     */
    static async getHistoryCount(userId) {
        return await prismaClient_1.prisma.usuarioPassword.count({
            where: { usuario_id: userId }
        });
    }
}
exports.PasswordHistoryService = PasswordHistoryService;
// Number of previous passwords to check (configurable)
PasswordHistoryService.HISTORY_LIMIT = parseInt(process.env.PASSWORD_HISTORY_LIMIT || '5', 10);
//# sourceMappingURL=passwordHistoryService.js.map