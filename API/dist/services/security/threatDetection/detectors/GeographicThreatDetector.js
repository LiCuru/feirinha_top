"use strict";
/**
 * Geographic Threat Detector
 *
 * Detects threats based on geographic patterns:
 * - Impossible travel (login from distant locations in short time)
 * - Geolocation anomalies (unusual location for user)
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.GeographicThreatDetector = void 0;
const prismaClient_1 = require("../../../../prismaClient");
// Simple IP to country mapping (in production, use a proper GeoIP database)
const IP_LOCATION_MAP = {
    '177.': { country: 'BR', city: 'São Paulo' },
    '200.': { country: 'BR', city: 'Rio de Janeiro' },
    '189.': { country: 'BR', city: 'Brasília' },
    '45.': { country: 'US', city: 'New York' },
    '134.': { country: 'US', city: 'San Francisco' },
    '167.': { country: 'US', city: 'Los Angeles' },
    '185.': { country: 'DE', city: 'Frankfurt' },
    '176.': { country: 'RU', city: 'Moscow' },
    '192.': { country: 'CN', city: 'Beijing' },
};
// Approximate distances between major cities (km)
const CITY_DISTANCES = {
    'São Paulo': { 'Rio de Janeiro': 430, 'Brasília': 1015, 'New York': 7700, 'Moscow': 11300 },
    'Rio de Janeiro': { 'São Paulo': 430, 'Brasília': 1150, 'New York': 7700, 'Moscow': 11400 },
    'Brasília': { 'São Paulo': 1015, 'Rio de Janeiro': 1150, 'New York': 7500, 'Moscow': 10800 },
    'New York': { 'São Paulo': 7700, 'Moscow': 7500, 'Beijing': 11000 },
    'Moscow': { 'São Paulo': 11300, 'New York': 7500, 'Beijing': 5800 },
};
class GeographicThreatDetector {
    /**
     * Detect geographic-based threats
     */
    static async detect(context) {
        if (!context.ipAddress || !context.usuarioId) {
            return { threatDetected: false, riskScore: 0 };
        }
        // Check for impossible travel
        const impossibleTravel = await this.detectImpossibleTravel(context);
        if (impossibleTravel.detected) {
            return {
                threatDetected: true,
                reason: 'impossible_travel',
                riskScore: 8,
                recommendedAction: 'session_revoked',
                details: impossibleTravel,
            };
        }
        // Check for geolocation anomaly
        const geoAnomaly = await this.detectGeolocationAnomaly(context);
        if (geoAnomaly.detected) {
            return {
                threatDetected: true,
                reason: 'geolocation_anomaly',
                riskScore: 6,
                recommendedAction: 'additional_verification_required',
                details: geoAnomaly,
            };
        }
        return { threatDetected: false, riskScore: 0 };
    }
    /**
     * Detect impossible travel - user accessing from distant locations in short time
     */
    static async detectImpossibleTravel(context) {
        if (!context.usuarioId || !context.ipAddress) {
            return { detected: false };
        }
        // Get the most recent login attempt before this one with device details
        const recentAttempt = await prismaClient_1.prisma.loginAttempt.findFirst({
            where: {
                usuario_id: context.usuarioId,
                success: true,
                device_detail_id: { not: null },
                attempt_time: {
                    gte: new Date(Date.now() - 24 * 60 * 60 * 1000), // Last 24 hours
                },
            },
            orderBy: { attempt_time: 'desc' },
            include: {
                device_detail: true,
            },
        });
        if (!recentAttempt || !recentAttempt.device_detail) {
            return { detected: false };
        }
        // Get IP from session or user_activity_log associated with this login
        const recentSession = await prismaClient_1.prisma.sessao.findFirst({
            where: {
                usuario_id: context.usuarioId,
                created_at: {
                    gte: new Date(recentAttempt.attempt_time.getTime() - 5 * 60 * 1000),
                    lte: new Date(recentAttempt.attempt_time.getTime() + 5 * 60 * 1000),
                },
            },
            select: { ip_address: true },
        });
        const previousIP = recentSession?.ip_address;
        if (!previousIP) {
            return { detected: false };
        }
        const currentLocation = this.getLocationFromIP(context.ipAddress);
        const previousLocation = this.getLocationFromIP(previousIP);
        if (!currentLocation || !previousLocation) {
            return { detected: false };
        }
        // If different countries, check time difference
        if (currentLocation.country !== previousLocation.country) {
            const timeDiffMinutes = (Date.now() - recentAttempt.attempt_time.getTime()) / (1000 * 60);
            // Get distance between cities
            const distance = this.getDistance(previousLocation.city || previousLocation.country, currentLocation.city || currentLocation.country);
            // Impossible travel: > 1000km in < 60 minutes
            if (distance > 1000 && timeDiffMinutes < 60) {
                return {
                    detected: true,
                    previousLocation: `${previousLocation.city}, ${previousLocation.country}`,
                    currentLocation: `${currentLocation.city}, ${currentLocation.country}`,
                    distance,
                    timeDiff: timeDiffMinutes,
                };
            }
            // Suspicious travel: > 5000km in < 6 hours
            if (distance > 5000 && timeDiffMinutes < 360) {
                return {
                    detected: true,
                    previousLocation: `${previousLocation.city}, ${previousLocation.country}`,
                    currentLocation: `${currentLocation.city}, ${currentLocation.country}`,
                    distance,
                    timeDiff: timeDiffMinutes,
                };
            }
        }
        return { detected: false };
    }
    /**
     * Detect access from unusual location for this user
     */
    static async detectGeolocationAnomaly(context) {
        if (!context.usuarioId || !context.ipAddress) {
            return { detected: false };
        }
        // Get user's typical locations from recent sessions (which have IP addresses)
        const recentSessions = await prismaClient_1.prisma.sessao.findMany({
            where: {
                usuario_id: context.usuarioId,
                created_at: {
                    gte: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000), // Last 30 days
                },
                ip_address: { not: null },
            },
            select: { ip_address: true },
        });
        if (recentSessions.length < 3) {
            return { detected: false };
        }
        const currentLocation = this.getLocationFromIP(context.ipAddress);
        if (!currentLocation) {
            return { detected: false };
        }
        // Get unique countries from session history
        const loginCountries = new Set(recentSessions
            .map((s) => (s.ip_address ? this.getLocationFromIP(s.ip_address) : null))
            .filter((loc) => loc !== null)
            .map((loc) => loc.country));
        // If current country is new and user has established pattern
        if (loginCountries.size > 0 && !loginCountries.has(currentLocation.country)) {
            return {
                detected: true,
                unusualLocation: `${currentLocation.city}, ${currentLocation.country}`,
                typicalLocations: Array.from(loginCountries),
            };
        }
        return { detected: false };
    }
    /**
     * Get location from IP address (simplified)
     */
    /** Localidade aproximada por prefixo de IP (tabela interna; sem GeoIP de verdade). */
    static localidadeDoIP(ip) {
        return this.getLocationFromIP(ip);
    }
    static getLocationFromIP(ip) {
        for (const [prefix, location] of Object.entries(IP_LOCATION_MAP)) {
            if (ip.startsWith(prefix)) {
                return location;
            }
        }
        return null;
    }
    /**
     * Get distance between two cities (simplified)
     */
    static getDistance(from, to) {
        if (CITY_DISTANCES[from] && CITY_DISTANCES[from][to]) {
            return CITY_DISTANCES[from][to];
        }
        if (CITY_DISTANCES[to] && CITY_DISTANCES[to][from]) {
            return CITY_DISTANCES[to][from];
        }
        // Default for unknown city pairs
        return from === to ? 0 : 5000;
    }
}
exports.GeographicThreatDetector = GeographicThreatDetector;
//# sourceMappingURL=GeographicThreatDetector.js.map