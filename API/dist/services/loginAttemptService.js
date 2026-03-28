"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.LoginAttemptService = void 0;
const prismaClient_1 = require("../prismaClient");
const activityLogService_1 = require("./activityLogService");
class LoginAttemptService {
    /**
     * Record a login attempt and return the created record with ID
     * The ID can be used to link to sessao_detail for audit trail
     */
    static async recordLoginAttempt(data) {
        const attempt = await prismaClient_1.prisma.loginAttempt.create({
            data: {
                usuario_id: data.usuario_id,
                email: data.email,
                success: data.success,
                failure_reason: data.failure_reason,
                device_detail_id: data.device_detail_id
            }
        });
        // Write to user_activity_log for failed attempts when we have a user id.
        // Successful logins are logged separately by the controller after the session is created.
        if (!data.success && data.usuario_id && data.logContext) {
            activityLogService_1.ActivityLogService.logActivity({
                usuarioId: data.usuario_id,
                deviceDetailId: data.logContext.deviceDetailId ?? data.device_detail_id ?? null,
                ipAddress: data.logContext.ipAddress ?? null,
                httpMethod: 'POST',
                endpoint: data.logContext.endpoint ?? '/auth/login',
                statusCode: 401,
                touchedTables: [{ tableName: 'login_attempt', rowId: attempt.id, operation: 'create' }],
            }).catch(() => { });
        }
        return attempt;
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
            take: limit
        });
    }
    static async checkLockoutStatus(userId) {
        const activeLockout = await prismaClient_1.prisma.usuarioLockout.findFirst({
            where: {
                usuario_id: userId,
                locked_until: {
                    gt: new Date()
                }
            },
            orderBy: { locked_at: 'desc' }
        });
        if (activeLockout) {
            return {
                isLocked: true,
                lockoutUntil: activeLockout.locked_until
            };
        }
        return { isLocked: false };
    }
    static async lockAccount(userId, durationMinutes, failedAttempts, deviceDetailId, logContext) {
        const lockoutUntil = new Date(Date.now() + durationMinutes * 60 * 1000);
        const lockout = await prismaClient_1.prisma.usuarioLockout.create({
            data: {
                usuario_id: userId,
                locked_until: lockoutUntil,
                failed_attempts_count: failedAttempts,
                device_detail_id: deviceDetailId
            }
        });
        if (logContext) {
            activityLogService_1.ActivityLogService.logActivity({
                usuarioId: userId,
                deviceDetailId: deviceDetailId ?? null,
                ipAddress: logContext.ipAddress ?? null,
                httpMethod: 'POST',
                endpoint: logContext.endpoint ?? '/auth/login',
                statusCode: 429,
                touchedTables: [{ tableName: 'usuario_lockout', rowId: lockout.id, operation: 'create' }],
            }).catch(() => { });
        }
        return lockout;
    }
    static async unlockAccount(userId) {
        await prismaClient_1.prisma.usuarioLockout.updateMany({
            where: {
                usuario_id: userId,
                locked_until: {
                    gt: new Date()
                }
            },
            data: {
                locked_until: new Date()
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
}
exports.LoginAttemptService = LoginAttemptService;
//# sourceMappingURL=loginAttemptService.js.map