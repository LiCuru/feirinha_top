/**
 * Suspicious Activity Auto-Action Service
 * 
 * Executes automated security actions based on suspicious activity detection.
 * All actions are logged to user_activity_log for complete audit trail.
 */

import { prisma } from '../prismaClient';

export type AutoActionType =
  | 'rate_limited'
  | 'additional_verification_required'
  | 'session_revoked'
  | 'device_blacklisted'
  | 'account_locked'
  | 'captcha_required'
  | 'account_enumeration_blocked'
  | 'temporary_ip_block'
  | 'request_blocked'
  | 'none';

export interface AutoActionContext {
  suspiciousActivityId: string;
  deviceDetailId: string;
  usuarioId?: string | null;
  ipAddress?: string | null;
  riskScore: number;
  reason: string;
  action: AutoActionType;
  
  // Linked security events (for logging)
  sessaoId?: string | null;
  loginAttemptId?: string | null;
  twoFactorAttemptId?: string | null;
  passwordResetAttemptId?: string | null;
}

export interface AutoActionResult {
  executed: boolean;
  action: AutoActionType;
  details: {
    sessionRevoked?: boolean;
    sessionsRevokedCount?: number;
    deviceBlacklisted?: boolean;
    accountLocked?: boolean;
    lockoutUntil?: Date;
    rateLimitApplied?: boolean;
    ipBlocked?: boolean;
  };
  activityLogId?: string;
}

export class SuspiciousActivityAutoActionService {
  /**
   * Execute the appropriate auto-action based on suspicious activity detection
   */
  static async executeAutoAction(context: AutoActionContext): Promise<AutoActionResult> {
    const startTime = Date.now();
    const result: AutoActionResult = {
      executed: false,
      action: context.action,
      details: {},
    };

    let errorMessage: string | null = null;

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
    } catch (error: any) {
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
  private static async revokeSession(
    context: AutoActionContext,
    result: AutoActionResult
  ): Promise<void> {
    if (!context.sessaoId) {
      console.warn(`[AutoAction] session_revoked requested but no sessaoId provided`);
      return;
    }

    try {
      const updated = await prisma.sessao.updateMany({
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
    } catch (error: any) {
      console.error(`[AutoAction] Failed to revoke session:`, error.message);
      result.details.sessionRevoked = false;
      result.details.sessionsRevokedCount = 0;
    }
  }

  /**
   * Globally blacklist the device (forbid for all users)
   */
  private static async blacklistDevice(
    context: AutoActionContext,
    result: AutoActionResult
  ): Promise<void> {
    await prisma.forbiddenDevice.create({
      data: {
        device_detail_id: context.deviceDetailId,
        forbidden_by: null, // Auto-forbidden by system
        timestamp: new Date(),
      },
    });

    result.details.deviceBlacklisted = true;

    // Also revoke all active sessions from this device
    const revoked = await prisma.sessao.updateMany({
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
  private static async lockAccount(
    context: AutoActionContext,
    result: AutoActionResult
  ): Promise<void> {
    if (!context.usuarioId) {
      console.warn(`[AutoAction] account_locked requested but no usuarioId provided`);
      return;
    }

    // Lock account for 24 hours
    const lockoutUntil = new Date(Date.now() + 24 * 60 * 60 * 1000);

    await prisma.usuarioLockout.create({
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
    const revoked = await prisma.sessao.updateMany({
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
  private static async applyRateLimit(
    context: AutoActionContext,
    result: AutoActionResult
  ): Promise<void> {
    // Rate limiting is enforced by middleware based on suspicious_activity_log records
    // This just marks that rate limiting should be applied
    result.details.rateLimitApplied = true;
  }

  /**
   * Block IP address temporarily (logged for monitoring, actual enforcement in middleware)
   */
  private static async blockIP(
    context: AutoActionContext,
    result: AutoActionResult
  ): Promise<void> {
    // IP blocking is enforced by middleware based on suspicious_activity_log records
    // This just marks that IP should be blocked
    result.details.ipBlocked = true;
  }

  /**
   * Log the auto-action to dedicated auto_action_log table
   */
  private static async logAutoAction(
    context: AutoActionContext,
    result: AutoActionResult,
    executionTimeMs: number,
    errorMessage: string | null
  ): Promise<void> {
    try {
      const autoActionLog = await prisma.autoActionLog.create({
        data: {
          suspicious_activity_log_id: context.suspiciousActivityId,
          action_type: context.action,
          action_status: result.executed ? 'executed' : 'failed',
          device_detail_id: context.deviceDetailId,
          usuario_id: context.usuarioId || null,
          ip_address: context.ipAddress || null,
          risk_score: context.riskScore,
          threat_reason: context.reason,
          action_result: result.details as any,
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
    } catch (error: any) {
      console.error('[AutoAction] Failed to log action:', error.message);
      // Don't throw - action was already executed
    }
  }

  /**
   * Batch execute auto-actions for multiple suspicious activities
   */
  static async executeBatchAutoActions(
    contexts: AutoActionContext[]
  ): Promise<AutoActionResult[]> {
    const results: AutoActionResult[] = [];

    for (const context of contexts) {
      const result = await this.executeAutoAction(context);
      results.push(result);
    }

    return results;
  }

  /**
   * Check if a device is currently rate-limited based on recent suspicious activity
   */
  static async isDeviceRateLimited(deviceDetailId: string): Promise<boolean> {
    // Check auto_action_log table for recent rate limits
    const recentRateLimit = await prisma.autoActionLog.findFirst({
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
  static async isIPBlocked(ipAddress: string): Promise<boolean> {
    // Check auto_action_log table for recent IP blocks
    const recentBlock = await prisma.autoActionLog.findFirst({
      where: {
        action_type: 'temporary_ip_block',
        ip_address: ipAddress,
        action_status: 'executed',
        executed_at: {
          gte: new Date(Date.now() - 60 * 60 * 1000), // Last hour
        },
      },
      orderBy: {
        executed_at: 'desc',
      },
    });

    return recentBlock !== null;
  }

  /**
   * Get statistics on auto-actions taken in the last N days
   */
  static async getAutoActionStats(days: number = 30): Promise<{
    totalActions: number;
    actionsByType: Record<AutoActionType, number>;
    executionRate: number;
  }> {
    const cutoff = new Date(Date.now() - days * 24 * 60 * 60 * 1000);

    const activities = await prisma.suspiciousActivityLog.findMany({
      where: {
        created_at: { gte: cutoff },
        auto_action_taken: { not: null },
      },
      select: {
        auto_action_taken: true,
      },
    });

    const actionsByType: Record<string, number> = {};
    
    activities.forEach(activity => {
      const action = activity.auto_action_taken || 'none';
      actionsByType[action] = (actionsByType[action] || 0) + 1;
    });

    return {
      totalActions: activities.length,
      actionsByType: actionsByType as Record<AutoActionType, number>,
      executionRate: activities.length / Math.max(days, 1),
    };
  }
}

export default SuspiciousActivityAutoActionService;
