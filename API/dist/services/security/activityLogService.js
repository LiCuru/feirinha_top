"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.ActivityLogService = void 0;
exports.buildLogFromRequest = buildLogFromRequest;
exports.safeLog = safeLog;
const prismaClient_1 = require("../../prismaClient");
const getClientIP_1 = require("../../utils/getClientIP");
// In-memory cache: SQL table name → tabela.id  (populated lazily, survives restarts only in process)
const tabelaIdCache = new Map();
/**
 * Resolve or create a `tabela` row for the given SQL table name.
 * Uses an in-process cache to avoid repeated DB lookups for the same table name.
 */
async function resolveTabelaId(tableName) {
    if (tabelaIdCache.has(tableName))
        return tabelaIdCache.get(tableName);
    try {
        const row = await prismaClient_1.prisma.$queryRaw `
      SELECT id FROM tabela WHERE nome = ${tableName} LIMIT 1
    `;
        if (row.length > 0) {
            tabelaIdCache.set(tableName, row[0].id);
            return row[0].id;
        }
        // Not seeded yet — insert on the fly so logging never breaks.
        const inserted = await prismaClient_1.prisma.$queryRaw `
      INSERT INTO tabela (nome) VALUES (${tableName})
      ON CONFLICT (nome) DO UPDATE SET nome = EXCLUDED.nome
      RETURNING id
    `;
        if (inserted.length > 0) {
            tabelaIdCache.set(tableName, inserted[0].id);
            return inserted[0].id;
        }
    }
    catch { /* non-fatal */ }
    return null;
}
class ActivityLogService {
    /**
     * Log a user activity. One `user_activity_log` row is written per unique
     * (tableName, rowId) touched during the request so that each row in the
     * dashboard represents exactly one table. When no tables were touched a
     * single log row without a tabela_modificada link is still written so the
     * request always appears in the audit trail.
     */
    static async logActivity(data) {
        try {
            // Deduplicate touched tables: keep one entry per (tableName, rowId) pair.
            const unique = new Map();
            for (const t of data.touchedTables ?? []) {
                const key = `${t.tableName}::${t.rowId ?? ''}`;
                if (!unique.has(key))
                    unique.set(key, t);
            }
            const entries = [...unique.values()];
            const baseValues = {
                sessaoDetailId: data.sessaoDetailId ?? null,
                usuarioId: data.usuarioId,
                deviceDetailId: data.deviceDetailId ?? null,
                ipAddress: data.ipAddress ?? null,
                httpMethod: data.httpMethod ?? null,
                endpoint: data.endpoint ?? null,
                statusCode: data.statusCode ?? null,
            };
            const insertLog = async (tabelaModificadaId) => prismaClient_1.prisma.$queryRaw `
          INSERT INTO user_activity_log
            (sessao_detail_id, usuario_id, device_detail_id, ip_address,
             http_method, endpoint, status_code, tabela_modificada_id)
          VALUES
            (${baseValues.sessaoDetailId}::uuid,
             ${baseValues.usuarioId}::uuid,
             ${baseValues.deviceDetailId}::uuid,
             ${baseValues.ipAddress},
             ${baseValues.httpMethod},
             ${baseValues.endpoint},
             ${baseValues.statusCode},
             ${tabelaModificadaId}::uuid)
          RETURNING id
        `;
            if (entries.length === 0) {
                // No tables touched — write one row with no table link.
                const rows = await insertLog(null);
                return rows[0] ?? null;
            }
            // One log row per unique touched table.
            let firstId = null;
            for (const entry of entries) {
                const tabelaId = await resolveTabelaId(entry.tableName);
                let tabelaModificadaId = null;
                if (tabelaId) {
                    console.log(`[ActivityLogService] Inserting tabela_modificada for ${entry.tableName}:`, {
                        tableName: entry.tableName,
                        rowId: entry.rowId,
                        tabelaId,
                    });
                    const tmRows = await prismaClient_1.prisma.$queryRaw `
            INSERT INTO tabela_modificada (tabela_id, id_na_tabela_modificada)
            VALUES (${tabelaId}::uuid, ${entry.rowId ?? null}::uuid)
            RETURNING id
          `;
                    tabelaModificadaId = tmRows[0]?.id ?? null;
                    console.log(`[ActivityLogService] Created tabela_modificada:`, {
                        tabelaModificadaId,
                        returnedRows: tmRows.length,
                    });
                }
                else {
                    console.warn(`[ActivityLogService] Could not resolve tabelaId for table: ${entry.tableName}`);
                }
                const logRows = await insertLog(tabelaModificadaId);
                if (!firstId && logRows[0])
                    firstId = logRows[0].id;
            }
            return { id: firstId };
        }
        catch (error) {
            console.error('[ActivityLogService] Error logging activity:', error);
            throw error;
        }
    }
    /**
     * Get activities by user ID
     */
    static async getActivitiesByUser(usuarioId, limit = 100, offset = 0) {
        try {
            const activities = await prismaClient_1.prisma.userActivityLog.findMany({
                where: { usuario_id: usuarioId },
                orderBy: { timestamp: 'desc' },
                take: limit,
                skip: offset,
                include: {
                    usuario: {
                        select: {
                            id: true,
                            email: true,
                            usuario_nomes: {
                                orderBy: { timestamp: 'desc' },
                                take: 1,
                                select: { nome: true },
                            },
                        },
                    },
                    tabela_modificada: {
                        include: { tabela: true },
                    },
                },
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
     */
    static async getActivitiesBySession(sessaoDetailId) {
        try {
            const activities = await prismaClient_1.prisma.userActivityLog.findMany({
                where: { sessao_detail_id: sessaoDetailId },
                orderBy: { timestamp: 'asc' },
                include: {
                    usuario: {
                        select: {
                            id: true,
                            email: true,
                            usuario_nomes: {
                                orderBy: { timestamp: 'desc' },
                                take: 1,
                                select: { nome: true },
                            },
                        },
                    },
                    tabela_modificada: {
                        include: { tabela: true },
                    },
                },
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
     */
    static async getActivitiesWithFilters(filters) {
        try {
            const where = {};
            if (filters.usuarioId)
                where.usuario_id = filters.usuarioId;
            if (filters.sessaoDetailId)
                where.sessao_detail_id = filters.sessaoDetailId;
            if (filters.httpMethod)
                where.http_method = filters.httpMethod;
            if (filters.endpoint)
                where.endpoint = filters.endpoint;
            if (filters.startDate || filters.endDate) {
                where.timestamp = {};
                if (filters.startDate)
                    where.timestamp.gte = filters.startDate;
                if (filters.endDate)
                    where.timestamp.lte = filters.endDate;
            }
            const activities = await prismaClient_1.prisma.userActivityLog.findMany({
                where,
                orderBy: { timestamp: 'desc' },
                take: filters.limit || 100,
                skip: filters.offset || 0,
                include: {
                    usuario: {
                        select: {
                            id: true,
                            email: true,
                            usuario_nomes: {
                                orderBy: { timestamp: 'desc' },
                                take: 1,
                                select: { nome: true },
                            },
                        },
                    },
                    tabela_modificada: {
                        include: { tabela: true },
                    },
                },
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
                    select: { locked_at: true, locked_until: true },
                    orderBy: { locked_at: 'desc' },
                }),
                prismaClient_1.prisma.suspiciousActivityLog.findMany({
                    where: {
                        device_detail: { usuario_forbidden: { some: { usuario_id: usuarioId } } },
                        created_at: { gte: startDate },
                    },
                    select: { created_at: true, device_detail_id: true },
                    orderBy: { created_at: 'desc' },
                }),
            ]);
            const methodCounts = {};
            const endpointCounts = {};
            activities.forEach(a => {
                if (a.http_method)
                    methodCounts[a.http_method] = (methodCounts[a.http_method] || 0) + 1;
                if (a.endpoint)
                    endpointCounts[a.endpoint] = (endpointCounts[a.endpoint] || 0) + 1;
            });
            const successfulLogins = loginAttempts.filter(a => a.success);
            const failedLogins = loginAttempts.filter(a => !a.success);
            const successful2fa = twoFactorAttempts.filter(a => a.success);
            const failed2fa = twoFactorAttempts.filter(a => !a.success);
            const successfulResets = passwordResetAttempts.filter(a => a.success);
            const failedResets = passwordResetAttempts.filter(a => !a.success);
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
                    successfulCount: successfulResets.length,
                    failedCount: failedResets.length,
                    lastSuccessAt: successfulResets[0]?.attempted_at ?? null,
                    lastFailureAt: failedResets[0]?.attempted_at ?? null,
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
    /** @deprecated */
    static async getResourceActivities(_resourceType, _resourceId, _limit = 50) {
        console.warn('[ActivityLogService] getResourceActivities is deprecated');
        return [];
    }
    static async cleanupOldLogs(daysToKeep = 90) {
        try {
            const cutoffDate = new Date(Date.now() - daysToKeep * 24 * 60 * 60 * 1000);
            const result = await prismaClient_1.prisma.userActivityLog.deleteMany({
                where: { timestamp: { lt: cutoffDate } },
            });
            console.log(`[ActivityLogService] Deleted ${result.count} old activity logs`);
            return result.count;
        }
        catch (error) {
            console.error('[ActivityLogService] Error cleaning up old logs:', error);
            throw error;
        }
    }
    static async getActivityTimeline(usuarioId, days = 7) {
        try {
            const startDate = new Date(Date.now() - days * 24 * 60 * 60 * 1000);
            startDate.setHours(0, 0, 0, 0);
            const where = { timestamp: { gte: startDate } };
            if (usuarioId)
                where.usuario_id = usuarioId;
            const activities = await prismaClient_1.prisma.userActivityLog.findMany({
                where,
                select: { timestamp: true, http_method: true },
                orderBy: { timestamp: 'asc' },
            });
            const timeline = {};
            activities.forEach((activity) => {
                const dateKey = activity.timestamp.toISOString().split('T')[0];
                if (!timeline[dateKey])
                    timeline[dateKey] = { date: dateKey, count: 0, methods: {} };
                timeline[dateKey].count++;
                const m = activity.http_method || 'unknown';
                timeline[dateKey].methods[m] = (timeline[dateKey].methods[m] || 0) + 1;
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
function buildLogFromRequest(req, extra = {}) {
    if (!req.user?.id)
        return null;
    return {
        usuarioId: String(req.user.id),
        deviceDetailId: req.deviceDetailId ?? null,
        ipAddress: (0, getClientIP_1.getClientIP)(req) || null,
        httpMethod: req.method,
        endpoint: req.originalUrl,
        statusCode: extra.statusCode ?? null,
    };
}
function safeLog(req, extra = {}) {
    const entry = buildLogFromRequest(req, extra);
    if (!entry)
        return;
    ActivityLogService.logActivity(entry).catch((err) => {
        console.error('[ActivityLog] background log failed:', err?.message ?? err);
    });
}
//# sourceMappingURL=activityLogService.js.map