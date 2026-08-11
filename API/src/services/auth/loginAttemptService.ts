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
   * Per-account throttling policy: LOCKOUT_THRESHOLD failed attempts within
   * LOCKOUT_WINDOW_MINUTES locks the account for LOCKOUT_DURATION_MINUTES.
   * Applied by UserService.login (password) and verifyLogin2FA (OTP/backup code).
   * Window == duration so a naturally expired lockout starts with a clean counter.
   */
  static readonly LOCKOUT_THRESHOLD = 5;
  static readonly LOCKOUT_WINDOW_MINUTES = 15;
  static readonly LOCKOUT_DURATION_MINUTES = 15;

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
        },
        // Attempts refused because the account was already locked must not
        // count toward re-locking it the moment the lockout expires.
        OR: [
          { failure_reason: null },
          { failure_reason: { not: 'account_locked' } }
        ]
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
    logContext?: { ipAddress?: string | null; endpoint?: string },
    reason?: string
  ) {
    const lockoutUntil = new Date(Date.now() + durationMinutes * 60 * 1000);

    const lockout = await prisma.usuarioLockout.create({
      data: {
        usuario_id: userId,
        locked_until: lockoutUntil,
        device_detail_id: deviceDetailId,
        reason: reason ?? null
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

  /**
   * After a failed attempt has been recorded, lock the account if the failure
   * count within the window reached the policy threshold.
   * Returns the lock state so callers can respond with 429.
   */
  static async lockIfThresholdReached(
    userId: string,
    deviceDetailId?: string | null,
    logContext?: { ipAddress?: string | null; endpoint?: string }
  ): Promise<{ locked: boolean; lockedUntil?: Date }> {
    const { shouldLock } = await this.shouldLockAccount(
      userId,
      this.LOCKOUT_THRESHOLD,
      this.LOCKOUT_WINDOW_MINUTES
    );

    if (!shouldLock) return { locked: false };

    const lockout = await this.lockAccount(
      userId,
      this.LOCKOUT_DURATION_MINUTES,
      deviceDetailId ?? undefined,
      logContext,
      'too_many_failed_attempts'
    );

    return { locked: true, lockedUntil: lockout.locked_until };
  }

  /** Seconds until a lockout expires — for Retry-After style responses. */
  static secondsUntil(date: Date): number {
    return Math.max(1, Math.ceil((date.getTime() - Date.now()) / 1000));
  }

}
