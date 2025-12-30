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
                    action_type: data.actionType,
                    resource_type: data.resourceType,
                    resource_id: data.resourceId,
                    description: data.description,
                    url_path: data.urlPath,
                    http_method: data.httpMethod,
                    status_code: data.statusCode,
                    timestamp: new Date()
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
                            nomes: {
                                orderBy: {
                                    timestamp: 'desc'
                                },
                                take: 1,
                                select: {
                                    nome: true
                                }
                            }
                        }
                    },
                    sessao_detail: {
                        select: {
                            id: true,
                            device_type: true,
                            browser_family: true,
                            ip_country: true,
                            login_time: true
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
            const sessionDetailIdBigInt = BigInt(sessaoDetailId);
            const activities = await prismaClient_1.prisma.userActivityLog.findMany({
                where: {
                    sessao_detail_id: sessionDetailIdBigInt
                },
                orderBy: {
                    timestamp: 'asc'
                },
                include: {
                    usuario: {
                        select: {
                            id: true,
                            email: true,
                            nomes: {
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
                where.action_type = filters.actionType;
            }
            if (filters.resourceType) {
                where.resource_type = filters.resourceType;
            }
            if (filters.resourceId) {
                where.resource_id = filters.resourceId;
            }
            if (filters.httpMethod) {
                where.http_method = filters.httpMethod;
            }
            if (filters.statusCode) {
                where.status_code = filters.statusCode;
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
                            nomes: {
                                orderBy: {
                                    timestamp: 'desc'
                                },
                                take: 1,
                                select: {
                                    nome: true
                                }
                            }
                        }
                    },
                    sessao_detail: {
                        select: {
                            id: true,
                            device_type: true,
                            browser_family: true,
                            ip_country: true,
                            login_time: true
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
     * Get suspicious activities (e.g., multiple failed requests, unusual patterns)
     * @param usuarioId Optional user ID to filter by
     * @param hours Number of hours to look back (default: 24)
     * @returns List of potentially suspicious activities
     */
    static async getSuspiciousActivities(usuarioId, hours = 24) {
        try {
            const startTime = new Date(Date.now() - hours * 60 * 60 * 1000);
            const where = {
                timestamp: {
                    gte: startTime
                },
                OR: [
                    { status_code: { gte: 400 } }, // Client and server errors
                    { action_type: { contains: 'FAILED' } },
                    { action_type: { contains: 'UNAUTHORIZED' } }
                ]
            };
            if (usuarioId) {
                where.usuario_id = usuarioId;
            }
            const suspiciousActivities = await prismaClient_1.prisma.userActivityLog.findMany({
                where,
                orderBy: {
                    timestamp: 'desc'
                },
                include: {
                    usuario: {
                        select: {
                            id: true,
                            email: true,
                            nomes: {
                                orderBy: {
                                    timestamp: 'desc'
                                },
                                take: 1,
                                select: {
                                    nome: true
                                }
                            }
                        }
                    },
                    sessao_detail: {
                        select: {
                            id: true,
                            device_type: true,
                            browser_family: true,
                            ip_country: true,
                            ip_region: true,
                            ip_city: true
                        }
                    }
                }
            });
            return suspiciousActivities;
        }
        catch (error) {
            console.error('[ActivityLogService] Error getting suspicious activities:', error);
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
                    timestamp: {
                        gte: startDate
                    }
                },
                select: {
                    action_type: true,
                    resource_type: true,
                    http_method: true,
                    status_code: true,
                    timestamp: true
                }
            });
            // Calculate statistics
            const stats = {
                totalActivities: activities.length,
                actionTypes: {},
                resourceTypes: {},
                httpMethods: {},
                statusCodes: {},
                successRate: 0,
                errorCount: 0,
                firstActivity: activities.length > 0 ? activities[activities.length - 1].timestamp : null,
                lastActivity: activities.length > 0 ? activities[0].timestamp : null
            };
            activities.forEach((activity) => {
                // Count action types
                if (activity.action_type) {
                    stats.actionTypes[activity.action_type] = (stats.actionTypes[activity.action_type] || 0) + 1;
                }
                // Count resource types
                if (activity.resource_type) {
                    stats.resourceTypes[activity.resource_type] = (stats.resourceTypes[activity.resource_type] || 0) + 1;
                }
                // Count HTTP methods
                if (activity.http_method) {
                    stats.httpMethods[activity.http_method] = (stats.httpMethods[activity.http_method] || 0) + 1;
                }
                // Count status codes
                if (activity.status_code) {
                    const statusCode = activity.status_code.toString();
                    stats.statusCodes[statusCode] = (stats.statusCodes[statusCode] || 0) + 1;
                    // Count errors (4xx and 5xx)
                    if (activity.status_code >= 400) {
                        stats.errorCount++;
                    }
                }
            });
            // Calculate success rate
            if (stats.totalActivities > 0) {
                stats.successRate = ((stats.totalActivities - stats.errorCount) / stats.totalActivities) * 100;
            }
            return stats;
        }
        catch (error) {
            console.error('[ActivityLogService] Error getting user activity stats:', error);
            throw error;
        }
    }
    /**
     * Get recent activities for a specific resource
     * @param resourceType Resource type (e.g., 'post', 'usuario', 'imagem')
     * @param resourceId Resource ID
     * @param limit Maximum number of records (default: 50)
     * @returns List of activities for the resource
     */
    static async getResourceActivities(resourceType, resourceId, limit = 50) {
        try {
            const resourceIdNum = parseInt(resourceId);
            if (isNaN(resourceIdNum)) {
                throw new Error('Invalid resource ID');
            }
            const activities = await prismaClient_1.prisma.userActivityLog.findMany({
                where: {
                    resource_type: resourceType,
                    resource_id: resourceIdNum
                },
                orderBy: {
                    timestamp: 'desc'
                },
                take: limit,
                include: {
                    usuario: {
                        select: {
                            id: true,
                            email: true,
                            nomes: {
                                orderBy: {
                                    timestamp: 'desc'
                                },
                                take: 1,
                                select: {
                                    nome: true
                                }
                            }
                        }
                    },
                    sessao_detail: {
                        select: {
                            id: true,
                            device_type: true,
                            browser_family: true,
                            ip_country: true
                        }
                    }
                }
            });
            return activities;
        }
        catch (error) {
            console.error('[ActivityLogService] Error getting resource activities:', error);
            throw error;
        }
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
                    timestamp: {
                        lt: cutoffDate
                    }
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
                timestamp: {
                    gte: startDate
                }
            };
            if (usuarioId) {
                where.usuario_id = usuarioId;
            }
            const activities = await prismaClient_1.prisma.userActivityLog.findMany({
                where,
                select: {
                    timestamp: true,
                    action_type: true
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
                        actions: {}
                    };
                }
                timeline[dateKey].count++;
                if (activity.action_type) {
                    timeline[dateKey].actions[activity.action_type] =
                        (timeline[dateKey].actions[activity.action_type] || 0) + 1;
                }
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