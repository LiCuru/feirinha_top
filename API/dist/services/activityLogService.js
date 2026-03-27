"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.ActivityLogService = void 0;
exports.buildLogFromRequest = buildLogFromRequest;
exports.safeLog = safeLog;
const prismaClient_1 = require("../prismaClient");
class ActivityLogService {
    /**
     * Log a user activity
     * @param data Activity data to log
     * @returns Created activity log entry
     */
    static async logActivity(data) {
        try {
            const activityLog = await prismaClient_1.prisma.userActivityLog.create({
                data: {
                    sessao_detail_id: data.sessaoDetailId,
                    usuario_id: data.usuarioId,
                    device_detail_id: data.deviceDetailId,
                    ip_address: data.ipAddress,
                    http_method: data.httpMethod,
                    endpoint: data.endpoint,
                    status_code: data.statusCode,
                    table_name: data.tableName,
                    table_id: data.tableId,
                }
            });
            return activityLog;
        }
        catch (error) {
            console.error('[ActivityLogService] Error logging activity:', error);
            throw error;
        }
    }
    /**
     * Get activities by user ID
     * @param usuarioId User ID
     * @param limit Maximum number of records (default: 100)
     * @param offset Number of records to skip (default: 0)
     * @returns List of activity logs for the user
     */
    static async getActivitiesByUser(usuarioId, limit = 100, offset = 0) {
        try {
            const activities = await prismaClient_1.prisma.userActivityLog.findMany({
                where: {
                    usuario_id: usuarioId
                },
                orderBy: {
                    timestamp: 'desc'
                },
                take: limit,
                skip: offset,
                include: {
                    usuario: {
                        select: {
                            id: true,
                            email: true,
                            usuario_nomes: {
                                orderBy: {
                                    timestamp: 'desc'
                                },
                                take: 1,
                                select: {
                                    nome: true
                                }
                            }
                        }
                    }
                }
            });
            return activities;
        }
        catch (error) {
            console.error('[ActivityLogService] Error getting activities by user:', error);
            throw error;
        }
    }
    /**
     * Get activities by session detail ID
     * @param sessaoDetailId Session detail ID
     * @returns List of activity logs for the session
     */
    static async getActivitiesBySession(sessaoDetailId) {
        try {
            const activities = await prismaClient_1.prisma.userActivityLog.findMany({
                where: {
                    sessao_detail_id: sessaoDetailId
                },
                orderBy: {
                    timestamp: 'asc'
                },
                include: {
                    usuario: {
                        select: {
                            id: true,
                            email: true,
                            usuario_nomes: {
                                orderBy: {
                                    timestamp: 'desc'
                                },
                                take: 1,
                                select: {
                                    nome: true
                                }
                            }
                        }
                    }
                }
            });
            return activities;
        }
        catch (error) {
            console.error('[ActivityLogService] Error getting activities by session:', error);
            throw error;
        }
    }
    /**
     * Get activities with advanced filtering
     * @param filters Filter criteria
     * @returns Filtered list of activity logs
     */
    static async getActivitiesWithFilters(filters) {
        try {
            const where = {};
            if (filters.usuarioId) {
                where.usuario_id = filters.usuarioId;
            }
            if (filters.sessaoDetailId) {
                where.sessao_detail_id = filters.sessaoDetailId;
            }
            if (filters.httpMethod) {
                where.http_method = filters.httpMethod;
            }
            if (filters.endpoint) {
                where.endpoint = filters.endpoint;
            }
            if (filters.startDate || filters.endDate) {
                where.timestamp = {};
                if (filters.startDate) {
                    where.timestamp.gte = filters.startDate;
                }
                if (filters.endDate) {
                    where.timestamp.lte = filters.endDate;
                }
            }
            const activities = await prismaClient_1.prisma.userActivityLog.findMany({
                where,
                orderBy: {
                    timestamp: 'desc'
                },
                take: filters.limit || 100,
                skip: filters.offset || 0,
                include: {
                    usuario: {
                        select: {
                            id: true,
                            email: true,
                            usuario_nomes: {
                                orderBy: {
                                    timestamp: 'desc'
                                },
                                take: 1,
                                select: {
                                    nome: true
                                }
                            }
                        }
                    }
                }
            });
            return activities;
        }
        catch (error) {
            console.error('[ActivityLogService] Error getting activities with filters:', error);
            throw error;
        }
    }
    /**
     * Get a comprehensive security and activity summary for a user over a time window.
     *
     * Replaces the dropped weekly_user_security_profile table by computing all
     * equivalent metrics live from the source tables:
     *   - HTTP activity counts and endpoint breakdown (from user_activity_log)
     *   - Login attempts: total, successful, failed, last success, last failure
     *   - 2FA attempts: total, successful, failed, last success, last failure
     *   - Password reset attempts: total, successful, failed
     *   - Account lockouts: count and most recent
     *   - Suspicious device events: count and most recent
     *
     * @param usuarioId User ID
     * @param days Number of days to look back (default: 7)
     */
    static async getUserActivityStats(usuarioId, days = 7) {
        try {
            const startDate = new Date(Date.now() - days * 24 * 60 * 60 * 1000);
            const [activities, loginAttempts, twoFactorAttempts, passwordResetAttempts, lockouts, suspiciousEvents,] = await Promise.all([
                prismaClient_1.prisma.userActivityLog.findMany({
                    where: { usuario_id: usuarioId, timestamp: { gte: startDate } },
                    select: { http_method: true, endpoint: true, timestamp: true },
                    orderBy: { timestamp: 'desc' },
                }),
                prismaClient_1.prisma.loginAttempt.findMany({
                    where: { usuario_id: usuarioId, attempt_time: { gte: startDate } },
                    select: { success: true, attempt_time: true, failure_reason: true },
                    orderBy: { attempt_time: 'desc' },
                }),
                prismaClient_1.prisma.twoFactorAttempt.findMany({
                    where: { usuario_id: usuarioId, created_at: { gte: startDate } },
                    select: { success: true, created_at: true, failure_reason: true },
                    orderBy: { created_at: 'desc' },
                }),
                prismaClient_1.prisma.passwordResetAttempt.findMany({
                    where: { usuario_id: usuarioId, attempted_at: { gte: startDate } },
                    select: { success: true, attempted_at: true, failure_reason: true },
                    orderBy: { attempted_at: 'desc' },
                }),
                prismaClient_1.prisma.usuarioLockout.findMany({
                    where: { usuario_id: usuarioId, locked_at: { gte: startDate } },
                    select: { locked_at: true, locked_until: true, failed_attempts_count: true },
                    orderBy: { locked_at: 'desc' },
                }),
                prismaClient_1.prisma.suspiciousDeviceActivity.findMany({
                    where: {
                        device_detail: { usuario_blacklisted: { some: { usuario_id: usuarioId } } },
                        created_at: { gte: startDate },
                    },
                    select: { created_at: true, device_detail_id: true },
                    orderBy: { created_at: 'desc' },
                }),
            ]);
            // HTTP activity breakdown
            const methodCounts = {};
            const endpointCounts = {};
            activities.forEach(a => {
                if (a.http_method)
                    methodCounts[a.http_method] = (methodCounts[a.http_method] || 0) + 1;
                if (a.endpoint)
                    endpointCounts[a.endpoint] = (endpointCounts[a.endpoint] || 0) + 1;
            });
            // Login breakdown
            const successfulLogins = loginAttempts.filter(a => a.success);
            const failedLogins = loginAttempts.filter(a => !a.success);
            // 2FA breakdown
            const successful2fa = twoFactorAttempts.filter(a => a.success);
            const failed2fa = twoFactorAttempts.filter(a => !a.success);
            // Password reset breakdown
            const successfulPasswordResets = passwordResetAttempts.filter(a => a.success);
            const failedPasswordResets = passwordResetAttempts.filter(a => !a.success);
            return {
                periodDays: days,
                periodStart: startDate,
                httpActivity: {
                    total: activities.length,
                    methodCounts,
                    endpointCounts,
                    firstAt: activities.length > 0 ? activities[activities.length - 1].timestamp : null,
                    lastAt: activities.length > 0 ? activities[0].timestamp : null,
                },
                loginAttempts: {
                    total: loginAttempts.length,
                    successfulCount: successfulLogins.length,
                    failedCount: failedLogins.length,
                    lastSuccessAt: successfulLogins[0]?.attempt_time ?? null,
                    lastFailureAt: failedLogins[0]?.attempt_time ?? null,
                    lastFailureReason: failedLogins[0]?.failure_reason ?? null,
                },
                twoFactorAttempts: {
                    total: twoFactorAttempts.length,
                    successfulCount: successful2fa.length,
                    failedCount: failed2fa.length,
                    lastSuccessAt: successful2fa[0]?.created_at ?? null,
                    lastFailureAt: failed2fa[0]?.created_at ?? null,
                    lastFailureReason: failed2fa[0]?.failure_reason ?? null,
                },
                passwordResetAttempts: {
                    total: passwordResetAttempts.length,
                    successfulCount: successfulPasswordResets.length,
                    failedCount: failedPasswordResets.length,
                    lastSuccessAt: successfulPasswordResets[0]?.attempted_at ?? null,
                    lastFailureAt: failedPasswordResets[0]?.attempted_at ?? null,
                },
                lockouts: {
                    count: lockouts.length,
                    lastLockedAt: lockouts[0]?.locked_at ?? null,
                    lastLockedUntil: lockouts[0]?.locked_until ?? null,
                },
                suspiciousDeviceEvents: {
                    count: suspiciousEvents.length,
                    lastDetectedAt: suspiciousEvents[0]?.created_at ?? null,
                },
            };
        }
        catch (error) {
            console.error('[ActivityLogService] Error getting user activity stats:', error);
            throw error;
        }
    }
    /**
     * @deprecated Resource tracking is not supported by the current database schema
     */
    static async getResourceActivities(resourceType, resourceId, limit = 50) {
        console.warn('[ActivityLogService] getResourceActivities is deprecated - resource tracking not supported');
        return [];
    }
    /**
     * Delete old activity logs (data retention/cleanup)
     * @param daysToKeep Number of days to keep logs (default: 90)
     * @returns Number of deleted records
     */
    static async cleanupOldLogs(daysToKeep = 90) {
        try {
            const cutoffDate = new Date(Date.now() - daysToKeep * 24 * 60 * 60 * 1000);
            const result = await prismaClient_1.prisma.userActivityLog.deleteMany({
                where: {
                    timestamp: { lt: cutoffDate }
                }
            });
            console.log(`[ActivityLogService] Deleted ${result.count} old activity logs`);
            return result.count;
        }
        catch (error) {
            console.error('[ActivityLogService] Error cleaning up old logs:', error);
            throw error;
        }
    }
    /**
     * Get activity count by time period
     * @param usuarioId Optional user ID to filter by
     * @param days Number of days to analyze (default: 7)
     * @returns Activity counts grouped by day
     */
    static async getActivityTimeline(usuarioId, days = 7) {
        try {
            const startDate = new Date(Date.now() - days * 24 * 60 * 60 * 1000);
            startDate.setHours(0, 0, 0, 0);
            const where = {
                timestamp: { gte: startDate }
            };
            if (usuarioId) {
                where.usuario_id = usuarioId;
            }
            const activities = await prismaClient_1.prisma.userActivityLog.findMany({
                where,
                select: {
                    timestamp: true,
                    http_method: true,
                },
                orderBy: {
                    timestamp: 'asc'
                }
            });
            // Group by day
            const timeline = {};
            activities.forEach((activity) => {
                const dateKey = activity.timestamp.toISOString().split('T')[0];
                if (!timeline[dateKey]) {
                    timeline[dateKey] = {
                        date: dateKey,
                        count: 0,
                        methods: {}
                    };
                }
                timeline[dateKey].count++;
                const methodKey = activity.http_method || 'unknown';
                timeline[dateKey].methods[methodKey] =
                    (timeline[dateKey].methods[methodKey] || 0) + 1;
            });
            return Object.values(timeline);
        }
        catch (error) {
            console.error('[ActivityLogService] Error getting activity timeline:', error);
            throw error;
        }
    }
}
exports.ActivityLogService = ActivityLogService;
exports.default = ActivityLogService;
/**
 * Build an `ActivityLogInput` from an Express `Request` that has already
 * passed through `authenticateSession`.  Call this after the business logic
 * is done so you can include the final `statusCode`.
 */
function buildLogFromRequest(req, extra = {}) {
    if (!req.user?.id)
        return null;
    return {
        usuarioId: req.user.id,
        deviceDetailId: req.deviceDetailId ?? null,
        ipAddress: req.ip ?? req.socket?.remoteAddress ?? null,
        httpMethod: req.method,
        endpoint: req.originalUrl,
        statusCode: extra.statusCode ?? null,
        tableName: extra.tableName ?? null,
        tableId: extra.tableId ?? null,
    };
}
/**
 * Fire-and-forget activity log — never throws, never delays the response.
 * Intended to be the single call controllers make:
 *
 *   ```ts
 *   safeLog(req, { statusCode: 201, tableName: 'produto', tableId: produto.id });
 *   res.status(201).json(produto);
 *   ```
 */
function safeLog(req, extra = {}) {
    const entry = buildLogFromRequest(req, extra);
    if (!entry)
        return;
    ActivityLogService.logActivity(entry).catch((err) => {
        console.error('[ActivityLog] background log failed:', err?.message ?? err);
    });
}
//# sourceMappingURL=activityLogService.js.map