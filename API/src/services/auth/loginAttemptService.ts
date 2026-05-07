import { prisma } from '../../prismaClient';
import { ActivityLogService } from '../security/activityLogService';

export interface LoginAttemptData {
  usuario_id?: string | null;
  email: string;
  success: boolean;
  failure_reason?: string;
  device_detail_id?: string;
  /** When provided, a user_activity_log row is written for security audit. */
  logContext?: {
    ipAddress?: string | null;
    endpoint?: string;
    deviceDetailId?: string | null;
  };
}

export interface LoginAttemptResult {
  id: string;
  usuario_id: string | null;
  email: string | null;
  success: boolean;
  attempt_time: Date;
  failure_reason: string | null;
  device_detail_id: string | null;
}

export class LoginAttemptService {
  /**
   * Record a login attempt and return the created record with ID
   * The ID can be used to link to sessao_detail for audit trail
   */
  static async recordLoginAttempt(data: LoginAttemptData): Promise<LoginAttemptResult> {
    const attempt = await prisma.loginAttempt.create({
      data: {
        usuario_id: data.usuario_id,
        email: data.email,
        success: data.success,
        failure_reason: data.failure_reason,
        device_detail_id: data.device_detail_id
      }
    });

    // Write to user_activity_log for failed attempts when we have a user id.
    // Successful logins are logged separately by the controller after the session is created.
    if (!data.success && data.usuario_id && data.logContext) {
      ActivityLogService.logActivity({
        usuarioId:      data.usuario_id,
        deviceDetailId: data.logContext.deviceDetailId ?? data.device_detail_id ?? null,
        ipAddress:      data.logContext.ipAddress ?? null,
        httpMethod:     'POST',
        endpoint:       data.logContext.endpoint ?? '/auth/login',
        statusCode:     401,
        touchedTables:  [{ tableName: 'login_attempt', rowId: attempt.id, operation: 'create' }],
      }).catch(() => { /* non-fatal */ });
    }

    return attempt;
  }

  static async getFailedAttemptCount(
    userId: string,
    timeWindowMinutes: number = 15
  ): Promise<number> {
    const cutoffTime = new Date(Date.now() - timeWindowMinutes * 60 * 1000);

    const count = await prisma.loginAttempt.count({
      where: {
        usuario_id: userId,
        success: false,
        attempt_time: {
          gte: cutoffTime
        }
      }
    });

    return count;
  }

  static async getRecentAttempts(userId: string, limit: number = 10) {
    return await prisma.loginAttempt.findMany({
      where: { usuario_id: userId },
      orderBy: { attempt_time: 'desc' },
      take: limit
    });
  }

  static async checkLockoutStatus(userId: string) {
    const activeLockout = await prisma.usuarioLockout.findFirst({
      where: {
        usuario_id: userId,
        locked_until: {
          gt: new Date()
        }
      },
      orderBy: { locked_at: 'desc' }
    });

    if (activeLockout) {
      return {
        isLocked: true,
        lockoutUntil: activeLockout.locked_until
      };
    }

    return { isLocked: false };
  }

  static async lockAccount(
    userId: string,
    durationMinutes: number,
    deviceDetailId?: string,
    logContext?: { ipAddress?: string | null; endpoint?: string }
  ) {
    const lockoutUntil = new Date(Date.now() + durationMinutes * 60 * 1000);

    const lockout = await prisma.usuarioLockout.create({
      data: {
        usuario_id: userId,
        locked_until: lockoutUntil,
        device_detail_id: deviceDetailId
      }
    });

    if (logContext) {
      ActivityLogService.logActivity({
        usuarioId:      userId,
        deviceDetailId: deviceDetailId ?? null,
        ipAddress:      logContext.ipAddress ?? null,
        httpMethod:     'POST',
        endpoint:       logContext.endpoint ?? '/auth/login',
        statusCode:     429,
        touchedTables:  [{ tableName: 'usuario_lockout', rowId: lockout.id, operation: 'create' }],
      }).catch(() => { /* non-fatal */ });
    }

    return lockout;
  }

  static async unlockAccount(userId: string, unlockedBy?: string) {
    const now = new Date();
    await prisma.usuarioLockout.updateMany({
      where: { usuario_id: userId, locked_until: { gt: now } },
      data: {
        locked_until: now,
        unlocked_at: now,
        ...(unlockedBy ? { unlocked_by: unlockedBy } : {}),
      },
    });
  }

  static async shouldLockAccount(
    userId: string,
    threshold: number = 5,
    timeWindowMinutes: number = 15
  ): Promise<{ shouldLock: boolean; failedAttempts: number }> {
    const lockoutStatus = await this.checkLockoutStatus(userId);
    
    if (lockoutStatus.isLocked) {
      return { shouldLock: false, failedAttempts: 0 };
    }

    const failedAttempts = await this.getFailedAttemptCount(userId, timeWindowMinutes);

    return {
      shouldLock: failedAttempts >= threshold,
      failedAttempts
    };
  }

}
