"use strict";
/**
 * Session Threat Detector
 *
 * Detects threats based on session patterns:
 * - Concurrent session anomalies
 * - Device fingerprint mismatches
 * - Account takeover indicators
 * - 2FA bypass attempts
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.SessionThreatDetector = void 0;
const prismaClient_1 = require("../../../../prismaClient");
class SessionThreatDetector {
    /**
     * Detect session-based threats
     */
    static async detect(context) {
        if (!context.usuarioId) {
            return { threatDetected: false, riskScore: 0 };
        }
        // Check for concurrent session anomaly
        const concurrentAnomaly = await this.detectConcurrentSessionAnomaly(context);
        if (concurrentAnomaly.detected) {
            return {
                threatDetected: true,
                reason: 'concurrent_session_anomaly',
                riskScore: 7,
                recommendedAction: 'additional_verification_required',
                details: concurrentAnomaly,
            };
        }
        // Check for account takeover indicators
        const takeoverIndicator = await this.detectAccountTakeoverIndicator(context);
        if (takeoverIndicator.detected) {
            return {
                threatDetected: true,
                reason: 'account_takeover_indicator',
                riskScore: 9,
                recommendedAction: 'session_revoked',
                details: takeoverIndicator,
            };
        }
        // Check for 2FA abuse
        const tfaAbuse = await this.detect2FAAbuse(context);
        if (tfaAbuse.detected) {
            return {
                threatDetected: true,
                reason: tfaAbuse.reason || '2fa_bypass_attempt',
                riskScore: tfaAbuse.riskScore || 7,
                recommendedAction: tfaAbuse.action || 'rate_limited',
                details: tfaAbuse,
            };
        }
        return { threatDetected: false, riskScore: 0 };
    }
    /**
     * Detect suspicious concurrent sessions from different locations
     */
    static async detectConcurrentSessionAnomaly(context) {
        if (!context.usuarioId) {
            return { detected: false };
        }
        // Get active sessions for this user
        const activeSessions = await prismaClient_1.prisma.sessao.findMany({
            where: {
                usuario_id: context.usuarioId,
                revoked: false,
                expires_at: { gt: new Date() },
            },
            select: { ip_address: true, device_detail_id: true },
        });
        if (activeSessions.length < 2) {
            return { detected: false };
        }
        // Check for sessions from very different IPs
        const ipPrefixes = new Set(activeSessions
            .filter((s) => s.ip_address)
            .map((s) => s.ip_address.split('.').slice(0, 2).join('.')));
        // Multiple active sessions from different network ranges (suspicious)
        if (ipPrefixes.size >= 3) {
            return {
                detected: true,
                activeSessions: activeSessions.length,
                locations: Array.from(ipPrefixes),
            };
        }
        return { detected: false };
    }
    /**
     * Detect indicators of account takeover
     */
    static async detectAccountTakeoverIndicator(context) {
        if (!context.usuarioId || !context.isLoginSuccess) {
            return { detected: false };
        }
        const indicators = [];
        // Check for immediate password change after suspicious login.
        // OTPs (is_one_time = true) are set by admins intentionally and are NOT suspicious.
        const recentPasswordChange = await prismaClient_1.prisma.usuarioPassword.findFirst({
            where: {
                usuario_id: context.usuarioId,
                is_one_time: false,
                created_at: {
                    gte: new Date(Date.now() - 5 * 60 * 1000), // Last 5 minutes
                },
            },
        });
        if (recentPasswordChange) {
            indicators.push('immediate_password_change');
        }
        // Check for 2FA self-disable shortly after login.
        // Only count self-initiated disables (cancelled_by = usuario_id).
        // Admin-initiated disables (e.g. OTP setup) are legitimate and should not be flagged.
        const recent2FADisable = await prismaClient_1.prisma.usuarioTwoFactorMobileEnabled.findFirst({
            where: {
                usuario_id: context.usuarioId,
                enabled: false,
                cancelled_by: context.usuarioId,
                cancelled_at: {
                    gte: new Date(Date.now() - 5 * 60 * 1000),
                },
            },
        });
        if (recent2FADisable) {
            indicators.push('2fa_disabled_after_login');
        }
        // Check for login from previously forbidden device
        if (context.deviceDetailId) {
            const wasForbidden = await prismaClient_1.prisma.usuarioForbiddenDevice.findFirst({
                where: {
                    usuario_id: context.usuarioId,
                    device_detail_id: context.deviceDetailId,
                },
            });
            if (wasForbidden) {
                indicators.push('login_from_previously_forbidden_device');
            }
        }
        // Multiple indicators suggest takeover
        if (indicators.length >= 2) {
            return {
                detected: true,
                indicators,
            };
        }
        return { detected: false };
    }
    /**
     * Detect 2FA abuse patterns
     */
    static async detect2FAAbuse(context) {
        if (!context.usuarioId) {
            return { detected: false };
        }
        // Check for failed 2FA attempts in last 15 minutes
        const failed2FA = await prismaClient_1.prisma.twoFactorAttempt.count({
            where: {
                usuario_id: context.usuarioId,
                success: false,
                created_at: {
                    gte: new Date(Date.now() - 15 * 60 * 1000),
                },
            },
        });
        if (failed2FA >= 10) {
            return {
                detected: true,
                reason: '2fa_backup_code_brute_force',
                riskScore: 9,
                action: 'account_locked',
                failedAttempts: failed2FA,
            };
        }
        else if (failed2FA >= 5) {
            return {
                detected: true,
                reason: '2fa_bypass_attempt',
                riskScore: 7,
                action: 'rate_limited',
                failedAttempts: failed2FA,
            };
        }
        // Check for suspicious 2FA recovery attempts
        const failedRecovery = await prismaClient_1.prisma.twoFactorAttempt.count({
            where: {
                usuario_id: context.usuarioId,
                attempt_type: 'recovery_verify',
                success: false,
                created_at: {
                    gte: new Date(Date.now() - 60 * 60 * 1000), // Last hour
                },
            },
        });
        if (failedRecovery >= 3) {
            return {
                detected: true,
                reason: '2fa_recovery_abuse',
                riskScore: 9,
                action: 'account_locked',
                failedAttempts: failedRecovery,
            };
        }
        return { detected: false };
    }
}
exports.SessionThreatDetector = SessionThreatDetector;
//# sourceMappingURL=SessionThreatDetector.js.map