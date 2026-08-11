"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.LoginAttemptService = void 0;
const prismaClient_1 = require("../../prismaClient");
const activityLogService_1 = require("../security/activityLogService");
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
                },
                // Attempts refused because the account was already locked must not
                // count toward re-locking it the moment the lockout expires.
                OR: [
                    { failure_reason: null },
                    { failure_reason: { not: 'account_locked' } }
                ]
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
    static async lockAccount(userId, durationMinutes, deviceDetailId, logContext, reason) {
        const lockoutUntil = new Date(Date.now() + durationMinutes * 60 * 1000);
        const lockout = await prismaClient_1.prisma.usuarioLockout.create({
            data: {
                usuario_id: userId,
                locked_until: lockoutUntil,
                device_detail_id: deviceDetailId,
                reason: reason ?? null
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
    static async unlockAccount(userId, unlockedBy) {
        const now = new Date();
        await prismaClient_1.prisma.usuarioLockout.updateMany({
            where: { usuario_id: userId, locked_until: { gt: now } },
            data: {
                locked_until: now,
                unlocked_at: now,
                ...(unlockedBy ? { unlocked_by: unlockedBy } : {}),
            },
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
    /**
     * After a failed attempt has been recorded, lock the account if the failure
     * count within the window reached the policy threshold.
     * Returns the lock state so callers can respond with 429.
     */
    static async lockIfThresholdReached(userId, deviceDetailId, logContext) {
        const { shouldLock } = await this.shouldLockAccount(userId, this.LOCKOUT_THRESHOLD, this.LOCKOUT_WINDOW_MINUTES);
        if (!shouldLock)
            return { locked: false };
        const lockout = await this.lockAccount(userId, this.LOCKOUT_DURATION_MINUTES, deviceDetailId ?? undefined, logContext, 'too_many_failed_attempts');
        return { locked: true, lockedUntil: lockout.locked_until };
    }
    /** Seconds until a lockout expires — for Retry-After style responses. */
    static secondsUntil(date) {
        return Math.max(1, Math.ceil((date.getTime() - Date.now()) / 1000));
    }
}
exports.LoginAttemptService = LoginAttemptService;
/**
 * Per-account throttling policy: LOCKOUT_THRESHOLD failed attempts within
 * LOCKOUT_WINDOW_MINUTES locks the account for LOCKOUT_DURATION_MINUTES.
 * Applied by UserService.login (password) and verifyLogin2FA (OTP/backup code).
 * Window == duration so a naturally expired lockout starts with a clean counter.
 */
LoginAttemptService.LOCKOUT_THRESHOLD = 5;
LoginAttemptService.LOCKOUT_WINDOW_MINUTES = 15;
LoginAttemptService.LOCKOUT_DURATION_MINUTES = 15;
//# sourceMappingURL=loginAttemptService.js.map