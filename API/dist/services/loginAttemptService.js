"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.LoginAttemptService = void 0;
const prismaClient_1 = require("../prismaClient");
class LoginAttemptService {
    static async recordLoginAttempt(data) {
        return await prismaClient_1.prisma.loginAttempt.create({
            data: {
                usuario_id: data.usuario_id,
                device_detail_id: data.device_detail_id,
                success: data.success,
                failure_reason: data.failure_reason
            }
        });
    }
    static async getFailedAttemptCount(userId, timeWindowMinutes = 15) {
        const cutoffTime = new Date(Date.now() - timeWindowMinutes * 60 * 1000);
        const count = await prismaClient_1.prisma.loginAttempt.count({
            where: {
                usuario_id: userId,
                success: false,
                attempt_time: {
                    gte: cutoffTime
                }
            }
        });
        return count;
    }
    static async getRecentAttempts(userId, limit = 10) {
        return await prismaClient_1.prisma.loginAttempt.findMany({
            where: { usuario_id: userId },
            orderBy: { attempt_time: 'desc' },
            take: limit,
            include: {
                device_detail: true
            }
        });
    }
    static async checkLockoutStatus(userId) {
        const activeLockout = await prismaClient_1.prisma.usuarioLockout.findFirst({
            where: {
                usuario_id: userId,
                lockout_until: {
                    gt: new Date()
                }
            },
            orderBy: { locked_at: 'desc' }
        });
        if (activeLockout) {
            return {
                isLocked: true,
                lockoutUntil: activeLockout.lockout_until,
                failedAttempts: activeLockout.failed_attempts_count
            };
        }
        return { isLocked: false };
    }
    static async lockAccount(userId, durationMinutes, failedAttempts, deviceId) {
        const lockoutUntil = new Date(Date.now() + durationMinutes * 60 * 1000);
        return await prismaClient_1.prisma.usuarioLockout.create({
            data: {
                usuario_id: userId,
                lockout_until: lockoutUntil,
                failed_attempts_count: failedAttempts,
                device_detail_id: deviceId
            }
        });
    }
    static async unlockAccount(userId) {
        await prismaClient_1.prisma.usuarioLockout.updateMany({
            where: {
                usuario_id: userId,
                lockout_until: {
                    gt: new Date()
                }
            },
            data: {
                lockout_until: new Date()
            }
        });
    }
    static async shouldLockAccount(userId, threshold = 5, timeWindowMinutes = 15) {
        const lockoutStatus = await this.checkLockoutStatus(userId);
        if (lockoutStatus.isLocked) {
            return { shouldLock: false, failedAttempts: 0 };
        }
        const failedAttempts = await this.getFailedAttemptCount(userId, timeWindowMinutes);
        return {
            shouldLock: failedAttempts >= threshold,
            failedAttempts
        };
    }
    static async cleanupOldAttempts(daysToKeep = 90) {
        const cutoffDate = new Date(Date.now() - daysToKeep * 24 * 60 * 60 * 1000);
        const result = await prismaClient_1.prisma.loginAttempt.deleteMany({
            where: {
                attempt_time: {
                    lt: cutoffDate
                }
            }
        });
        return result.count;
    }
}
exports.LoginAttemptService = LoginAttemptService;
//# sourceMappingURL=loginAttemptService.js.map