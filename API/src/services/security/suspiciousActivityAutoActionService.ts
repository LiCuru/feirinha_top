/**
 * Suspicious Activity Auto-Action Service
 * 
 * Executes automated security actions based on suspicious activity detection.
 * All actions are logged to user_activity_log for complete audit trail.
 */

import { prisma } from '../../prismaClient';
import { DeviceSecurityService } from './deviceSecurityService';
import { motivoDaAmeaca, resumoDoMotivo } from './motivoBloqueio';
import { faixaEstreita } from '../../utils/faixaDeRede';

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
  deviceDetailId: string | null; // Made optional for IP spoofing from unknown devices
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
    ipBlockId?: string;
    blockExpiresAt?: Date;
    blockDurationMinutes?: number;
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
    // Cannot blacklist device if deviceDetailId is not available
    if (!context.deviceDetailId) {
      console.warn('[AutoAction] Cannot blacklist device - no device detail ID');
      result.details.deviceBlacklisted = false;
      return;
    }

    // O identificador descreve o tipo de aparelho, não o exemplar (2026-11-28):
    // se outras contas usam o mesmo, proibi-lo para todo mundo barraria gente
    // que não tem nada com o ataque. Nesse caso o sistema não proíbe sozinho:
    // encerra só as sessões da conta envolvida neste aparelho e deixa a
    // decisão de proibir para uma pessoa, no painel (que mostra quantas
    // contas seriam barradas). Bloqueio de IP e de conta seguem valendo.
    const outrasContas = await DeviceSecurityService.contasQueUsam(context.deviceDetailId, context.usuarioId);
    if (outrasContas > 0) {
      console.warn(`[AutoAction] Aparelho ${context.deviceDetailId} é usado por outras ${outrasContas} conta(s) — não proibido automaticamente`);
      result.details.deviceBlacklisted = false;
      result.details.sessionsRevokedCount = 0;
      if (context.usuarioId) {
        const r = await prisma.sessao.updateMany({
          where: { device_detail_id: context.deviceDetailId, usuario_id: context.usuarioId, revoked: false },
          data: { revoked: true, revoked_at: new Date(), revoked_reason: 'device_blacklisted', revoked_by: null },
        });
        result.details.sessionsRevokedCount = r.count;
      }
      return;
    }

    // D110: fica gravado por que o sistema proibiu o aparelho para todo mundo.
    const motivoProibicao = motivoDaAmeaca(context, 'Aparelho proibido para todas as contas', {
      outras_contas_no_identificador: 0,
    });
    await prisma.forbiddenDevice.create({
      data: {
        device_detail_id: context.deviceDetailId,
        forbidden_by: null, // Auto-forbidden by system
        timestamp: new Date(),
        reason: resumoDoMotivo(motivoProibicao),
        detalhes: motivoProibicao as any,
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
        device_detail_id: context.deviceDetailId ?? undefined,
        // D110: o porquê completo (a ameaça, o risco, o registro que serviu de base).
        detalhes: motivoDaAmeaca(context, 'Conta bloqueada por 24 horas, para todos os aparelhos, e sessões encerradas', { duracao_horas: 24 }) as any,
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
    if (!context.ipAddress) {
      console.warn('[AutoAction] temporary_ip_block requested but no IP address provided');
      return;
    }

    // Determine block duration based on risk score
    const blockDurationMs = this.getBlockDuration(context.riskScore);
    const expiresAt = new Date(Date.now() + blockDurationMs);

    try {
      // Create IP block record
      const ipBlock = await prisma.ipBlock.create({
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
    } catch (error: any) {
      console.error('[AutoAction] Failed to create IP block:', error.message);
      result.details.ipBlocked = false;
    }
  }

  /**
   * Determine IP block duration based on risk score
   */
  private static getBlockDuration(riskScore: number): number {
    if (riskScore >= 9) {
      return 24 * 60 * 60 * 1000; // 24 hours for critical threats
    } else if (riskScore >= 7) {
      return 4 * 60 * 60 * 1000; // 4 hours for high-risk threats
    } else if (riskScore >= 5) {
      return 1 * 60 * 60 * 1000; // 1 hour for medium-risk threats
    } else {
      return 15 * 60 * 1000; // 15 minutes for low-risk threats
    }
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
          device_detail_id: context.deviceDetailId ?? null,
          usuario_id: context.usuarioId ?? null,
          ip_address: context.ipAddress ?? null,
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

      // If IP was blocked, link the ip_block record to this auto_action_log
      if (context.action === 'temporary_ip_block' && result.details.ipBlockId) {
        await prisma.ipBlock.update({
          where: { id: result.details.ipBlockId as string },
          data: { auto_action_log_id: autoActionLog.id },
        });
      }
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
  static async isDeviceRateLimited(deviceDetailId: string, ipAtual?: string | null): Promise<boolean> {
    // Check auto_action_log table for recent rate limits
    const recentes = await prisma.autoActionLog.findMany({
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
      select: { ip_address: true },
      take: 50,
    });
    if (recentes.length === 0) return false;

    // O identificador é do tipo de aparelho (2026-11-28). Usado por uma conta
    // só, a espera vale para ele inteiro. Usado por várias contas, vale só
    // para quem vem da MESMA faixa de rede de onde partiu o ataque — quem só
    // tem um aparelho igual, em outra rede, não espera.
    if (!(await DeviceSecurityService.identificadorCompartilhado(deviceDetailId))) return true;
    if (!ipAtual) return false;
    const faixa = faixaEstreita(ipAtual);
    return recentes.some((r) => r.ip_address && faixaEstreita(r.ip_address) === faixa);
  }

  /**
   * Check if an IP is currently blocked based on recent suspicious activity
   */
  static async isIPBlocked(ipAddress: string): Promise<boolean> {
    try {
      // Check ip_block table for active (non-expired, non-unblocked) blocks
      const now = new Date();
      
      // Handle case where Prisma client hasn't been regenerated yet
      if (!(prisma as any).ipBlock) {
        console.warn('[Security] ipBlock model not available - skipping IP block check (run: npx prisma generate)');
        return false;
      }
      
      const activeBlock = await prisma.ipBlock.findFirst({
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
    } catch (error: any) {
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

  /**
   * Manually block an IP address
   */
  static async manuallyBlockIP(
    ipAddress: string,
    reason: string,
    blockedBy: string,
    durationHours: number = 24
  ): Promise<string> {
    const expiresAt = new Date(Date.now() + durationHours * 60 * 60 * 1000);

    const ipBlock = await prisma.ipBlock.create({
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
  static async manuallyUnblockIP(
    ipAddress: string,
    unblockedBy: string,
    unblockReason: string
  ): Promise<number> {
    const result = await prisma.ipBlock.updateMany({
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
  static async getActiveIPBlocks(): Promise<any[]> {
    const now = new Date();
    return await prisma.ipBlock.findMany({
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
  static async getIPBlockHistory(ipAddress: string): Promise<any[]> {
    return await prisma.ipBlock.findMany({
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
  static async cleanupExpiredIPBlocks(): Promise<number> {
    const now = new Date();
    const result = await prisma.ipBlock.deleteMany({
      where: {
        expires_at: { lt: now },
        unblocked_at: null,
      },
    });

    return result.count;
  }
}

export default SuspiciousActivityAutoActionService;
