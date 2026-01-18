import { prisma } from '../prismaClient';

// Helper function to parse device info from User-Agent string
function parseUserAgent(userAgent: string) {
    const ua = userAgent.toLowerCase();
    
    // Detect device type
    let deviceType: string | null = null;
    if (ua.includes('mobile') || ua.includes('iphone') || ua.includes('ipod') || (ua.includes('android') && !ua.includes('tablet'))) {
        deviceType = 'mobile';
    } else if (ua.includes('tablet') || ua.includes('ipad')) {
        deviceType = 'tablet';
    } else {
        deviceType = 'desktop';
    }
    
    // Detect operating system
    let operatingSystem: string | null = null;
    if (ua.includes('iphone') || ua.includes('ipad') || ua.includes('ipod')) {
        operatingSystem = 'iOS';
    } else if (ua.includes('android')) {
        operatingSystem = 'Android';
    } else if (ua.includes('windows')) {
        operatingSystem = 'Windows';
    } else if (ua.includes('mac')) {
        operatingSystem = 'macOS';
    } else if (ua.includes('linux')) {
        operatingSystem = 'Linux';
    }
    
    // Detect browser family
    let browserFamily: string | null = null;
    if (ua.includes('edg/') || ua.includes('edge')) {
        browserFamily = 'Chromium';
    } else if (ua.includes('chrome') || ua.includes('crios')) {
        browserFamily = 'Chromium';
    } else if (ua.includes('firefox') || ua.includes('fxios')) {
        browserFamily = 'Gecko';
    } else if (ua.includes('safari') && !ua.includes('chrome')) {
        browserFamily = 'WebKit';
    } else if (ua.includes('trident') || ua.includes('msie')) {
        browserFamily = 'Trident';
    } else if (ua.includes('opera') || ua.includes('opr/')) {
        browserFamily = 'Presto';
    }
    
    return {
        deviceType,
        operatingSystem,
        browserFamily
    };
}

export interface SessionDetailData {
    usuarioId: string;
    ipCountry?: string;
    ipRegion?: string;
    ipCity?: string;
    deviceType?: string;
    browserFamily?: string;
    operatingSystem?: string;
}

export interface SessionDetailWithLocation extends SessionDetailData {
    ipAddress?: string;
}

export class SessionDetailService {
    /**
     * Create a detailed session record with device and location information
     * @param usuarioId - The user ID
     * @param userAgent - The User-Agent header from the request
     * @param ipAddress - The client's IP address
     * @param ipLocation - Optional IP geolocation data
     * @returns The created session detail ID
     */
    static async createSessionDetail(
        usuarioId: string,
        userAgent?: string,
        ipAddress?: string,
        ipLocation?: {
            country?: string;
            region?: string;
            city?: string;
        }
    ): Promise<string> {
        // Extract device info from User-Agent if provided
        const deviceInfo = userAgent ? parseUserAgent(userAgent) : null;

        const sessionDetail = await prisma.sessaoDetail.create({
            data: {
                usuario_id: usuarioId,
                device_type: deviceInfo?.deviceType || null,
                browser_family: deviceInfo?.browserFamily || null,
                operating_system: deviceInfo?.operatingSystem || null,
                ip_country: ipLocation?.country || null,
                ip_region: ipLocation?.region || null,
                ip_city: ipLocation?.city || null,
                login_time: new Date(),
                logout_time: null,
                last_activity_time: new Date(),
                session_duration_seconds: null,
            },
        });

        return sessionDetail.id;
    }

    /**
     * Update the logout time and calculate session duration
     * @param sessionDetailId - The session detail ID
     */
    static async recordLogout(sessionDetailId: string): Promise<void> {
        const sessionDetail = await prisma.sessaoDetail.findUnique({
            where: {
                id: sessionDetailId,
            },
        });

        if (!sessionDetail) {
            return; // No session detail found
        }

        const now = new Date();
        const durationSeconds = Math.floor(
            (now.getTime() - sessionDetail.login_time.getTime()) / 1000
        );

        await prisma.sessaoDetail.update({
            where: {
                id: sessionDetailId,
            },
            data: {
                logout_time: now,
                session_duration_seconds: durationSeconds,
            },
        });
    }

    /**
     * Update the last activity time for a session detail
     * @param sessionDetailId - The session detail ID
     */
    static async updateLastActivity(sessionDetailId: string): Promise<void> {
        await prisma.sessaoDetail.update({
            where: {
                id: sessionDetailId,
            },
            data: {
                last_activity_time: new Date(),
            },
        }).catch(() => {
            // Ignore if session detail doesn't exist
        });
    }

    /**
     * Get all session details for a user
     * @param usuarioId - The user ID
     * @param limit - Maximum number of records to return
     * @returns Array of session details
     */
    static async getUserSessionHistory(
        usuarioId: string,
        limit: number = 50
    ) {
        return await prisma.sessaoDetail.findMany({
            where: {
                usuario_id: usuarioId,
            },
            orderBy: {
                login_time: 'desc',
            },
            take: limit,
        });
    }

    /**
     * Get active sessions for a user with detailed information
     * @param usuarioId - The user ID
     * @returns Array of active session details
     */
    static async getActiveUserSessions(usuarioId: string) {
        return await prisma.sessaoDetail.findMany({
            where: {
                usuario_id: usuarioId,
                logout_time: null,
            },
            orderBy: {
                last_activity_time: 'desc',
            },
        });
    }

    /**
     * Get session statistics for a user
     * @param usuarioId - The user ID
     * @returns Session statistics
     */
    static async getUserSessionStats(usuarioId: string) {
        const sessions = await prisma.sessaoDetail.findMany({
            where: {
                usuario_id: usuarioId,
            },
            select: {
                device_type: true,
                browser_family: true,
                ip_country: true,
                login_time: true,
                session_duration_seconds: true,
            },
        });

        // Count sessions by device type
        const deviceTypeCounts: Record<string, number> = {};
        sessions.forEach(session => {
            if (session.device_type) {
                deviceTypeCounts[session.device_type] =
                    (deviceTypeCounts[session.device_type] || 0) + 1;
            }
        });

        // Count sessions by browser family
        const browserFamilyCounts: Record<string, number> = {};
        sessions.forEach(session => {
            if (session.browser_family) {
                browserFamilyCounts[session.browser_family] =
                    (browserFamilyCounts[session.browser_family] || 0) + 1;
            }
        });

        // Count sessions by country
        const countryCounts: Record<string, number> = {};
        sessions.forEach(session => {
            if (session.ip_country) {
                countryCounts[session.ip_country] =
                    (countryCounts[session.ip_country] || 0) + 1;
            }
        });

        // Calculate average session duration
        const completedSessions = sessions.filter(
            s => s.session_duration_seconds !== null
        );
        const avgDuration =
            completedSessions.length > 0
                ? completedSessions.reduce(
                      (sum, s) => sum + (s.session_duration_seconds || 0),
                      0
                  ) / completedSessions.length
                : 0;

        return {
            totalSessions: sessions.length,
            deviceTypes: deviceTypeCounts,
            browserFamilies: browserFamilyCounts,
            countries: countryCounts,
            averageSessionDurationSeconds: Math.floor(avgDuration),
            completedSessions: completedSessions.length,
        };
    }

    /**
     * Detect potentially suspicious login patterns
     * @param usuarioId - The user ID
     * @param recentMinutes - Time window to check (default: 60 minutes)
     * @returns Suspicious activity indicators
     */
    static async detectSuspiciousActivity(
        usuarioId: string,
        recentMinutes: number = 60
    ) {
        const since = new Date(Date.now() - recentMinutes * 60 * 1000);

        const recentSessions = await prisma.sessaoDetail.findMany({
            where: {
                usuario_id: usuarioId,
                login_time: {
                    gte: since,
                },
            },
            select: {
                ip_country: true,
                ip_city: true,
                device_type: true,
                browser_family: true,
                login_time: true,
            },
            orderBy: {
                login_time: 'asc',
            },
        });

        // Detect multiple countries
        const countries = new Set(
            recentSessions
                .map(s => s.ip_country)
                .filter(c => c !== null)
        );

        // Detect multiple cities
        const cities = new Set(
            recentSessions
                .map(s => s.ip_city)
                .filter(c => c !== null)
        );

        // Detect multiple device types
        const deviceTypes = new Set(
            recentSessions
                .map(s => s.device_type)
                .filter(d => d !== null)
        );

        return {
            recentSessionCount: recentSessions.length,
            multipleCountries: countries.size > 1,
            countriesCount: countries.size,
            countries: Array.from(countries),
            multipleCities: cities.size > 2,
            citiesCount: cities.size,
            multipleDeviceTypes: deviceTypes.size > 2,
            deviceTypesCount: deviceTypes.size,
            deviceTypes: Array.from(deviceTypes),
            suspiciousActivityDetected:
                countries.size > 1 || cities.size > 3 || recentSessions.length > 5,
        };
    }

    /**
     * Clean up old session details (retention policy)
     * @param daysToKeep - Number of days to retain session details (default: 90)
     * @returns Number of deleted records
     */
    static async cleanupOldSessionDetails(daysToKeep: number = 90): Promise<number> {
        const cutoffDate = new Date();
        cutoffDate.setDate(cutoffDate.getDate() - daysToKeep);

        const result = await prisma.sessaoDetail.deleteMany({
            where: {
                login_time: {
                    lt: cutoffDate,
                },
            },
        });

        return result.count;
    }

    /**
     * Get session detail by session detail ID
     * @param sessionDetailId - The session detail ID
     * @returns Session detail or null
     */
    static async getSessionDetail(sessionDetailId: string) {
        return await prisma.sessaoDetail.findUnique({
            where: {
                id: sessionDetailId,
            },
            include: {
                usuario: {
                    select: {
                        id: true,
                        email: true,
                        usuario_nomes: {
                            orderBy: {
                                timestamp: 'desc',
                            },
                            take: 1,
                        },
                    },
                },
            },
        });
    }
}
