"use strict";
/**
 * Attack Pattern Detector
 *
 * Detects common attack patterns:
 * - Credential stuffing
 * - Password spray attacks
 * - Brute force attacks
 * - Account enumeration
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.AttackPatternDetector = void 0;
const prismaClient_1 = require("../../../prismaClient");
class AttackPatternDetector {
    /**
     * Detect attack patterns
     */
    static async detect(context) {
        if (!context.deviceDetailId && !context.ipAddress) {
            return { threatDetected: false, riskScore: 0 };
        }
        // Check for brute force pattern
        if (context.usuarioId) {
            const bruteForce = await this.detectBruteForce(context);
            if (bruteForce.detected) {
                return {
                    threatDetected: true,
                    reason: bruteForce.severity || 'brute_force_pattern_detected',
                    riskScore: bruteForce.riskScore || 7,
                    recommendedAction: bruteForce.action || 'rate_limited',
                    details: bruteForce,
                };
            }
        }
        // Check for credential stuffing
        const credentialStuffing = await this.detectCredentialStuffing(context);
        if (credentialStuffing.detected) {
            return {
                threatDetected: true,
                reason: 'credential_stuffing',
                riskScore: 9,
                recommendedAction: 'account_enumeration_blocked',
                details: credentialStuffing,
            };
        }
        // Check for password spray
        const passwordSpray = await this.detectPasswordSpray(context);
        if (passwordSpray.detected) {
            return {
                threatDetected: true,
                reason: 'password_spray_attack',
                riskScore: 8,
                recommendedAction: 'temporary_ip_block',
                details: passwordSpray,
            };
        }
        // Check for account enumeration
        const accountEnum = await this.detectAccountEnumeration(context);
        if (accountEnum.detected) {
            return {
                threatDetected: true,
                reason: 'account_enumeration',
                riskScore: 4,
                recommendedAction: 'captcha_required',
                details: accountEnum,
            };
        }
        return { threatDetected: false, riskScore: 0 };
    }
    /**
     * Detect brute force attack (repeated failed attempts on same account)
     */
    static async detectBruteForce(context) {
        if (!context.usuarioId) {
            return { detected: false };
        }
        // Count failed attempts in last 15 minutes
        const recentFailed = await prismaClient_1.prisma.loginAttempt.count({
            where: {
                usuario_id: context.usuarioId,
                success: false,
                attempt_time: {
                    gte: new Date(Date.now() - 15 * 60 * 1000),
                },
            },
        });
        // Escalating severity
        if (recentFailed >= 15) {
            return {
                detected: true,
                severity: 'brute_force_critical',
                riskScore: 10,
                action: 'device_blacklisted',
                failedAttempts: recentFailed,
            };
        }
        else if (recentFailed >= 10) {
            return {
                detected: true,
                severity: 'brute_force_attack',
                riskScore: 8,
                action: 'temporary_ip_block',
                failedAttempts: recentFailed,
            };
        }
        else if (recentFailed >= 5) {
            return {
                detected: true,
                severity: 'brute_force_pattern_detected',
                riskScore: 6,
                action: 'rate_limited',
                failedAttempts: recentFailed,
            };
        }
        return { detected: false };
    }
    /**
     * Detect credential stuffing (many failed attempts with unknown emails from same source)
     */
    static async detectCredentialStuffing(context) {
        if (!context.deviceDetailId && !context.ipAddress) {
            return { detected: false };
        }
        // Count failed attempts with "user_not_found" from this device/IP in last hour
        const whereClause = {
            success: false,
            failure_reason: 'user_not_found',
            attempt_time: {
                gte: new Date(Date.now() - 60 * 60 * 1000),
            },
        };
        if (context.deviceDetailId) {
            whereClause.device_detail_id = context.deviceDetailId;
        }
        else if (context.ipAddress) {
            whereClause.ip_address = context.ipAddress;
        }
        const attempts = await prismaClient_1.prisma.loginAttempt.findMany({
            where: whereClause,
            select: { email: true },
        });
        const uniqueEmails = new Set(attempts.map((a) => a.email)).size;
        // Credential stuffing: many attempts with different unknown emails
        if (attempts.length >= 10 && uniqueEmails >= 5) {
            return {
                detected: true,
                attempts: attempts.length,
                uniqueEmails,
            };
        }
        return { detected: false };
    }
    /**
     * Detect password spray (attempting same password across multiple accounts)
     */
    static async detectPasswordSpray(context) {
        if (!context.deviceDetailId && !context.ipAddress) {
            return { detected: false };
        }
        // Count failed attempts from this source across different users in last hour
        const whereClause = {
            success: false,
            usuario_id: { not: null },
            attempt_time: {
                gte: new Date(Date.now() - 60 * 60 * 1000),
            },
        };
        if (context.deviceDetailId) {
            whereClause.device_detail_id = context.deviceDetailId;
        }
        else if (context.ipAddress) {
            whereClause.ip_address = context.ipAddress;
        }
        const attempts = await prismaClient_1.prisma.loginAttempt.findMany({
            where: whereClause,
            select: { usuario_id: true },
        });
        const uniqueUsers = new Set(attempts.map((a) => a.usuario_id).filter(Boolean)).size;
        // Password spray: targeting multiple accounts with low frequency per account
        if (uniqueUsers >= 5 && attempts.length >= 10) {
            return {
                detected: true,
                targetAccounts: uniqueUsers,
                attempts: attempts.length,
            };
        }
        return { detected: false };
    }
    /**
     * Detect account enumeration (probing for valid accounts)
     */
    static async detectAccountEnumeration(context) {
        if (!context.deviceDetailId && !context.ipAddress) {
            return { detected: false };
        }
        // Count "user_not_found" attempts from this source in last 30 minutes
        const whereClause = {
            success: false,
            failure_reason: 'user_not_found',
            attempt_time: {
                gte: new Date(Date.now() - 30 * 60 * 1000),
            },
        };
        if (context.deviceDetailId) {
            whereClause.device_detail_id = context.deviceDetailId;
        }
        else if (context.ipAddress) {
            whereClause.ip_address = context.ipAddress;
        }
        const probeAttempts = await prismaClient_1.prisma.loginAttempt.count({ where: whereClause });
        // Account enumeration: multiple "user_not_found" responses
        if (probeAttempts >= 5) {
            return {
                detected: true,
                probeAttempts,
            };
        }
        return { detected: false };
    }
}
exports.AttackPatternDetector = AttackPatternDetector;
//# sourceMappingURL=AttackPatternDetector.js.map