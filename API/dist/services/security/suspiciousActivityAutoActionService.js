"use strict";
/**
 * Suspicious Activity Auto-Action Service
 *
 * Executes automated security actions based on suspicious activity detection.
 * All actions are logged to user_activity_log for complete audit trail.
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.SuspiciousActivityAutoActionService = void 0;
const prismaClient_1 = require("../../prismaClient");
class SuspiciousActivityAutoActionService {
    /**
     * Execute the appropriate auto-action based on suspicious activity detection
     */
    static async executeAutoAction(context) {
        const startTime = Date.now();
        const result = {
            executed: false,
            action: context.action,
            details: {},
        };
        let errorMessage = null;
        try {
            switch (context.action) {
                case 'session_revoked':
                    await this.revokeSession(context, result);
                    break;
                case 'device_blacklisted':
                    await this.blacklistDevice(context, result);
                    break;
                case 'account_locked':
                    await this.lockAccount(context, result);
                    break;
                case 'rate_limited':
                    await this.applyRateLimit(context, result);
                    break;
                case 'temporary_ip_block':
                    await this.blockIP(context, result);
                    break;
                case 'additional_verification_required':
                case 'captcha_required':
                case 'account_enumeration_blocked':
                case 'request_blocked':
                    // These are passive flags - no direct action needed
                    result.executed = true;
                    break;
                case 'none':
                default:
                    result.executed = false;
                    return result;
            }
            result.executed = true;
        }
        catch (error) {
            console.error(`[AutoAction] Failed to execute ${context.action}:`, error.message);
            result.executed = false;
            errorMessage = error.message;
        }
        // Calculate execution time
        const executionTimeMs = Date.now() - startTime;
        // Log the auto-action to dedicated auto_action_log table
        await this.logAutoAction(context, result, executionTimeMs, errorMessage);
        return result;
    }
    /**
     * Revoke the session associated with suspicious activity
     */
    static async revokeSession(context, result) {
        if (!context.sessaoId) {
            console.warn(`[AutoAction] session_revoked requested but no sessaoId provided`);
            return;
        }
        try {
            const updated = await prismaClient_1.prisma.sessao.updateMany({
                where: {
                    id: context.sessaoId,
                    revoked: false,
                },
                data: {
                    revoked: true,
                    revoked_at: new Date(),
                    revoked_reason: context.reason,
                    revoked_by: null, // Auto-revoked by system
                },
            });
            result.details.sessionRevoked = updated.count > 0;
            result.details.sessionsRevokedCount = updated.count;
        }
        catch (error) {
            console.error(`[AutoAction] Failed to revoke session:`, error.message);
            result.details.sessionRevoked = false;
            result.details.sessionsRevokedCount = 0;
        }
    }
    /**
     * Globally blacklist the device (forbid for all users)
     */
    static async blacklistDevice(context, result) {
        // Cannot blacklist device if deviceDetailId is not available
        if (!context.deviceDetailId) {
            console.warn('[AutoAction] Cannot blacklist device - no device detail ID');
            result.details.deviceBlacklisted = false;
            return;
        }
        await prismaClient_1.prisma.forbiddenDevice.create({
            data: {
                device_detail_id: context.deviceDetailId,
                forbidden_by: null, // Auto-forbidden by system
                timestamp: new Date(),
            },
        });
        result.details.deviceBlacklisted = true;
        // Also revoke all active sessions from this device
        const revoked = await prismaClient_1.prisma.sessao.updateMany({
            where: {
                device_detail_id: context.deviceDetailId,
                revoked: false,
            },
            data: {
                revoked: true,
                revoked_at: new Date(),
                revoked_reason: 'device_blacklisted',
                revoked_by: null,
            },
        });
        result.details.sessionsRevokedCount = revoked.count;
    }
    /**
     * Lock the user account
     */
    static async lockAccount(context, result) {
        if (!context.usuarioId) {
            console.warn(`[AutoAction] account_locked requested but no usuarioId provided`);
            return;
        }
        // Lock account for 24 hours
        const lockoutUntil = new Date(Date.now() + 24 * 60 * 60 * 1000);
        await prismaClient_1.prisma.usuarioLockout.create({
            data: {
                usuario_id: context.usuarioId,
                locked_until: lockoutUntil,
                reason: context.reason,
                locked_by: null, // Auto-locked by system
            },
        });
        result.details.accountLocked = true;
        result.details.lockoutUntil = lockoutUntil;
        // Revoke all active sessions
        const revoked = await prismaClient_1.prisma.sessao.updateMany({
            where: {
                usuario_id: context.usuarioId,
                revoked: false,
            },
            data: {
                revoked: true,
                revoked_at: new Date(),
                revoked_reason: 'account_locked',
                revoked_by: null,
            },
        });
        result.details.sessionsRevokedCount = revoked.count;
    }
    /**
     * Apply rate limiting (logged for monitoring, actual enforcement in middleware)
     */
    static async applyRateLimit(context, result) {
        // Rate limiting is enforced by middleware based on suspicious_activity_log records
        // This just marks that rate limiting should be applied
        result.details.rateLimitApplied = true;
    }
    /**
     * Block IP address temporarily (logged for monitoring, actual enforcement in middleware)
     */
    static async blockIP(context, result) {
        if (!context.ipAddress) {
            console.warn('[AutoAction] temporary_ip_block requested but no IP address provided');
            return;
        }
        // Determine block duration based on risk score
        const blockDurationMs = this.getBlockDuration(context.riskScore);
        const expiresAt = new Date(Date.now() + blockDurationMs);
        try {
            // Create IP block record
            const ipBlock = await prismaClient_1.prisma.ipBlock.create({
                data: {
                    ip_address: context.ipAddress,
                    blocked_at: new Date(),
                    expires_at: expiresAt,
                    reason: context.reason,
                    risk_score: context.riskScore,
                    blocked_by: null, // Auto-blocked by system
                    auto_action_log_id: null, // Will be updated after auto_action_log is created
                },
            });
            result.details.ipBlocked = true;
            result.details.ipBlockId = ipBlock.id;
            result.details.blockExpiresAt = expiresAt;
            result.details.blockDurationMinutes = Math.round(blockDurationMs / 60000);
        }
        catch (error) {
            console.error('[AutoAction] Failed to create IP block:', error.message);
            result.details.ipBlocked = false;
        }
    }
    /**
     * Determine IP block duration based on risk score
     */
    static getBlockDuration(riskScore) {
        if (riskScore >= 9) {
            return 24 * 60 * 60 * 1000; // 24 hours for critical threats
        }
        else if (riskScore >= 7) {
            return 4 * 60 * 60 * 1000; // 4 hours for high-risk threats
        }
        else if (riskScore >= 5) {
            return 1 * 60 * 60 * 1000; // 1 hour for medium-risk threats
        }
        else {
            return 15 * 60 * 1000; // 15 minutes for low-risk threats
        }
    }
    /**
     * Log the auto-action to dedicated auto_action_log table
     */
    static async logAutoAction(context, result, executionTimeMs, errorMessage) {
        try {
            const autoActionLog = await prismaClient_1.prisma.autoActionLog.create({
                data: {
                    suspicious_activity_log_id: context.suspiciousActivityId,
                    action_type: context.action,
                    action_status: result.executed ? 'executed' : 'failed',
                    device_detail_id: context.deviceDetailId ?? null,
                    usuario_id: context.usuarioId ?? null,
                    ip_address: context.ipAddress ?? null,
                    risk_score: context.riskScore,
                    threat_reason: context.reason,
                    action_result: result.details,
                    sessao_id: context.sessaoId || null,
                    login_attempt_id: context.loginAttemptId || null,
                    two_factor_attempt_id: context.twoFactorAttemptId || null,
                    password_reset_attempt_id: context.passwordResetAttemptId || null,
                    executed_at: new Date(),
                    execution_time_ms: executionTimeMs,
                    error_message: errorMessage,
                },
            });
            result.activityLogId = autoActionLog.id;
            // If IP was blocked, link the ip_block record to this auto_action_log
            if (context.action === 'temporary_ip_block' && result.details.ipBlockId) {
                await prismaClient_1.prisma.ipBlock.update({
                    where: { id: result.details.ipBlockId },
                    data: { auto_action_log_id: autoActionLog.id },
                });
            }
        }
        catch (error) {
            console.error('[AutoAction] Failed to log action:', error.message);
            // Don't throw - action was already executed
        }
    }
    /**
     * Batch execute auto-actions for multiple suspicious activities
     */
    static async executeBatchAutoActions(contexts) {
        const results = [];
        for (const context of contexts) {
            const result = await this.executeAutoAction(context);
            results.push(result);
        }
        return results;
    }
    /**
     * Check if a device is currently rate-limited based on recent suspicious activity
     */
    static async isDeviceRateLimited(deviceDetailId) {
        // Check auto_action_log table for recent rate limits
        const recentRateLimit = await prismaClient_1.prisma.autoActionLog.findFirst({
            where: {
                action_type: 'rate_limited',
                device_detail_id: deviceDetailId,
                action_status: 'executed',
                executed_at: {
                    gte: new Date(Date.now() - 15 * 60 * 1000), // Last 15 minutes
                },
            },
            orderBy: {
                executed_at: 'desc',
            },
        });
        return recentRateLimit !== null;
    }
    /**
     * Check if an IP is currently blocked based on recent suspicious activity
     */
    static async isIPBlocked(ipAddress) {
        try {
            // Check ip_block table for active (non-expired, non-unblocked) blocks
            const now = new Date();
            // Handle case where Prisma client hasn't been regenerated yet
            if (!prismaClient_1.prisma.ipBlock) {
                console.warn('[Security] ipBlock model not available - skipping IP block check (run: npx prisma generate)');
                return false;
            }
            const activeBlock = await prismaClient_1.prisma.ipBlock.findFirst({
                where: {
                    ip_address: ipAddress,
                    expires_at: {
                        gt: now, // Not yet expired
                    },
                    unblocked_at: null, // Not manually unblocked
                },
                orderBy: {
                    blocked_at: 'desc',
                },
            });
            return activeBlock !== null;
        }
        catch (error) {
            console.error('[Security] Error checking IP block:', error.message);
            // Fail open in development to avoid blocking legitimate users
            if (process.env.NODE_ENV === 'development') {
                return false;
            }
            throw error;
        }
    }
    /**
     * Get statistics on auto-actions taken in the last N days
     */
    static async getAutoActionStats(days = 30) {
        const cutoff = new Date(Date.now() - days * 24 * 60 * 60 * 1000);
        const activities = await prismaClient_1.prisma.suspiciousActivityLog.findMany({
            where: {
                created_at: { gte: cutoff },
                auto_action_taken: { not: null },
            },
            select: {
                auto_action_taken: true,
            },
        });
        const actionsByType = {};
        activities.forEach(activity => {
            const action = activity.auto_action_taken || 'none';
            actionsByType[action] = (actionsByType[action] || 0) + 1;
        });
        return {
            totalActions: activities.length,
            actionsByType: actionsByType,
            executionRate: activities.length / Math.max(days, 1),
        };
    }
    /**
     * Manually block an IP address
     */
    static async manuallyBlockIP(ipAddress, reason, blockedBy, durationHours = 24) {
        const expiresAt = new Date(Date.now() + durationHours * 60 * 60 * 1000);
        const ipBlock = await prismaClient_1.prisma.ipBlock.create({
            data: {
                ip_address: ipAddress,
                blocked_at: new Date(),
                expires_at: expiresAt,
                reason,
                risk_score: 10, // Manual blocks are considered critical
                blocked_by: blockedBy,
                auto_action_log_id: null, // Manual block, not triggered by auto-action
            },
        });
        return ipBlock.id;
    }
    /**
     * Manually unblock an IP address
     */
    static async manuallyUnblockIP(ipAddress, unblockedBy, unblockReason) {
        const result = await prismaClient_1.prisma.ipBlock.updateMany({
            where: {
                ip_address: ipAddress,
                unblocked_at: null, // Only unblock active blocks
            },
            data: {
                unblocked_at: new Date(),
                unblocked_by: unblockedBy,
                unblock_reason: unblockReason,
            },
        });
        return result.count;
    }
    /**
     * Get all active IP blocks
     */
    static async getActiveIPBlocks() {
        const now = new Date();
        return await prismaClient_1.prisma.ipBlock.findMany({
            where: {
                expires_at: { gt: now },
                unblocked_at: null,
            },
            orderBy: {
                blocked_at: 'desc',
            },
            include: {
                blocked_by_user: {
                    select: {
                        email: true,
                        username_slug: true,
                    },
                },
                auto_action_log: {
                    select: {
                        threat_reason: true,
                        risk_score: true,
                    },
                },
            },
        });
    }
    /**
     * Get IP block history for a specific IP
     */
    static async getIPBlockHistory(ipAddress) {
        return await prismaClient_1.prisma.ipBlock.findMany({
            where: {
                ip_address: ipAddress,
            },
            orderBy: {
                blocked_at: 'desc',
            },
            include: {
                blocked_by_user: {
                    select: {
                        email: true,
                        username_slug: true,
                    },
                },
                unblocked_by_user: {
                    select: {
                        email: true,
                        username_slug: true,
                    },
                },
                auto_action_log: {
                    select: {
                        threat_reason: true,
                        risk_score: true,
                        executed_at: true,
                    },
                },
            },
        });
    }
    /**
     * Clean up expired IP blocks (for maintenance)
     */
    static async cleanupExpiredIPBlocks() {
        const now = new Date();
        const result = await prismaClient_1.prisma.ipBlock.deleteMany({
            where: {
                expires_at: { lt: now },
                unblocked_at: null,
            },
        });
        return result.count;
    }
}
exports.SuspiciousActivityAutoActionService = SuspiciousActivityAutoActionService;
exports.default = SuspiciousActivityAutoActionService;
//# sourceMappingURL=suspiciousActivityAutoActionService.js.map