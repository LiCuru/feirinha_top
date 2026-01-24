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
            // Map data to available schema fields
            const description = [
                data.description,
                data.actionType && `Action: ${data.actionType}`,
                data.resourceType && `Resource: ${data.resourceType}`,
                data.resourceId && `ID: ${data.resourceId}`,
                data.urlPath && `Path: ${data.urlPath}`,
                data.httpMethod && `Method: ${data.httpMethod}`,
                data.statusCode && `Status: ${data.statusCode}`
            ].filter(Boolean).join(' | ');
            const activityLog = await prismaClient_1.prisma.userActivityLog.create({
                data: {
                    sessao_detail_id: data.sessaoDetailId,
                    usuario_id: data.usuarioId,
                    activity_type: data.actionType || 'activity',
                    description: description || undefined,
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
                    created_at: 'desc'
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
                    created_at: 'asc'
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
            if (filters.actionType) {
                where.activity_type = filters.actionType;
            }
            if (filters.startDate || filters.endDate) {
                where.created_at = {};
                if (filters.startDate) {
                    where.created_at.gte = filters.startDate;
                }
                if (filters.endDate) {
                    where.created_at.lte = filters.endDate;
                }
            }
            const activities = await prismaClient_1.prisma.userActivityLog.findMany({
                where,
                orderBy: {
                    created_at: 'desc'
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
     * Note: Limited functionality due to minimal schema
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
                    created_at: { gte: startDate }
                },
                select: {
                    activity_type: true,
                    created_at: true
                }
            });
            // Calculate statistics
            const stats = {
                totalActivities: activities.length,
                activityTypes: {},
                firstActivity: activities.length > 0 ? activities[activities.length - 1].created_at : null,
                lastActivity: activities.length > 0 ? activities[0].created_at : null
            };
            activities.forEach((activity) => {
                if (activity.activity_type) {
                    stats.activityTypes[activity.activity_type] =
                        (stats.activityTypes[activity.activity_type] || 0) + 1;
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
                    created_at: { lt: cutoffDate }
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
                created_at: { gte: startDate }
            };
            if (usuarioId) {
                where.usuario_id = usuarioId;
            }
            const activities = await prismaClient_1.prisma.userActivityLog.findMany({
                where,
                select: {
                    created_at: true,
                    activity_type: true
                },
                orderBy: {
                    created_at: 'asc'
                }
            });
            // Group by day
            const timeline = {};
            activities.forEach((activity) => {
                const dateKey = activity.created_at.toISOString().split('T')[0];
                if (!timeline[dateKey]) {
                    timeline[dateKey] = {
                        date: dateKey,
                        count: 0,
                        actions: {}
                    };
                }
                timeline[dateKey].count++;
                const actionKey = activity.activity_type || 'unknown';
                timeline[dateKey].actions[actionKey] =
                    (timeline[dateKey].actions[actionKey] || 0) + 1;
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