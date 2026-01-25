"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.ActivityLogService = void 0;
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
     * Get activity statistics for a user
     * @param usuarioId User ID
     * @param days Number of days to analyze (default: 30)
     * @returns Activity statistics
     */
    static async getUserActivityStats(usuarioId, days = 30) {
        try {
            const startDate = new Date(Date.now() - days * 24 * 60 * 60 * 1000);
            const activities = await prismaClient_1.prisma.userActivityLog.findMany({
                where: {
                    usuario_id: usuarioId,
                    timestamp: { gte: startDate }
                },
                select: {
                    http_method: true,
                    endpoint: true,
                    timestamp: true
                },
                orderBy: {
                    timestamp: 'desc'
                }
            });
            // Calculate statistics
            const stats = {
                totalActivities: activities.length,
                methodCounts: {},
                endpointCounts: {},
                firstActivity: activities.length > 0 ? activities[activities.length - 1].timestamp : null,
                lastActivity: activities.length > 0 ? activities[0].timestamp : null
            };
            activities.forEach((activity) => {
                if (activity.http_method) {
                    stats.methodCounts[activity.http_method] =
                        (stats.methodCounts[activity.http_method] || 0) + 1;
                }
                if (activity.endpoint) {
                    stats.endpointCounts[activity.endpoint] =
                        (stats.endpointCounts[activity.endpoint] || 0) + 1;
                }
            });
            return stats;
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
                    endpoint: true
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
//# sourceMappingURL=activityLogService.js.map