import { prisma } from '../prismaClient';

// ─── Blacklist ────────────────────────────────────────────────────────────────

export interface BlacklistDeviceInput {
  usuarioId: string;
  deviceDetailId: string;
}

export interface UnblacklistDeviceInput {
  usuarioId: string;
  deviceDetailId: string;
  unblacklistedBy: string;
}

// ─── Suspicious Activity ──────────────────────────────────────────────────────

/**
 * At least one of the optional FK fields must be provided so the record is
 * meaningful for auditing (it must be linked to a concrete security event).
 */
export interface SuspiciousActivityInput {
  deviceDetailId: string;
  sessaoId?: string | null;
  loginAttemptId?: string | null;
  twoFactorAttemptId?: string | null;
  passwordResetAttemptId?: string | null;
  forbiddenUserActivityLogId?: string | null;
}

export class DeviceSecurityService {
  // ─── Blacklist ──────────────────────────────────────────────────────────────

  /**
   * Blacklist a device for a specific user.
   * Always creates a new record — duplicates are allowed to preserve the full
   * blacklist history alongside soft-deleted entries.
   */
  static async blacklistDevice(input: BlacklistDeviceInput) {
    return await prisma.usuarioBlacklistedDevice.create({
      data: {
        usuario_id: input.usuarioId,
        device_detail_id: input.deviceDetailId,
      },
    });
  }

  /**
   * Soft-delete a blacklist entry: marks it as unblacklisted and records who did it.
   * No-op if the device is not actively blacklisted for this user.
   */
  static async removeFromBlacklist(input: UnblacklistDeviceInput): Promise<void> {
    await prisma.usuarioBlacklistedDevice.updateMany({
      where: {
        usuario_id: input.usuarioId,
        device_detail_id: input.deviceDetailId,
        unblacklisted: false,
      },
      data: {
        unblacklisted: true,
        unblacklisted_by: input.unblacklistedBy,
      },
    });
  }

  /**
   * Check whether a device is actively blacklisted for a specific user
   * (ignores soft-deleted entries).
   */
  static async isDeviceBlacklisted(
    usuarioId: string,
    deviceDetailId: string
  ): Promise<boolean> {
    const record = await prisma.usuarioBlacklistedDevice.findFirst({
      where: {
        usuario_id: usuarioId,
        device_detail_id: deviceDetailId,
        unblacklisted: false,
      },
    });

    return record !== null;
  }

  /**
   * Get all actively blacklisted devices for a user, including device details.
   */
  static async getBlacklistedDevicesByUser(usuarioId: string) {
    return await prisma.usuarioBlacklistedDevice.findMany({
      where: { usuario_id: usuarioId, unblacklisted: false },
      include: { device_detail: true },
      orderBy: { timestamp: 'desc' },
    });
  }

  /**
   * Get all users who have actively blacklisted a given device.
   */
  static async getUsersWhoBlacklistedDevice(deviceDetailId: string) {
    return await prisma.usuarioBlacklistedDevice.findMany({
      where: { device_detail_id: deviceDetailId, unblacklisted: false },
      include: {
        usuario: {
          select: {
            id: true,
            email: true,
            usuario_nomes: {
              orderBy: { timestamp: 'desc' },
              take: 1,
              select: { nome: true },
            },
          },
        },
      },
      orderBy: { timestamp: 'desc' },
    });
  }

  /**
   * Soft-delete all active blacklist entries for a device across all users.
   * Returns the number of updated records.
   */
  static async removeDeviceFromAllBlacklists(
    deviceDetailId: string,
    unblacklistedBy: string
  ): Promise<number> {
    const result = await prisma.usuarioBlacklistedDevice.updateMany({
      where: { device_detail_id: deviceDetailId, unblacklisted: false },
      data: { unblacklisted: true, unblacklisted_by: unblacklistedBy },
    });

    return result.count;
  }

  // ─── Suspicious Device Activity ─────────────────────────────────────────────

  /**
   * Record a suspicious device activity event linked to one or more security
   * event FKs (session, login attempt, 2FA attempt, password reset attempt,
   * or a forbidden activity log entry).
   */
  static async recordSuspiciousActivity(input: SuspiciousActivityInput) {
    const hasAtLeastOneLink =
      input.sessaoId ||
      input.loginAttemptId ||
      input.twoFactorAttemptId ||
      input.passwordResetAttemptId ||
      input.forbiddenUserActivityLogId;

    if (!hasAtLeastOneLink) {
      throw new Error(
        'At least one of sessaoId, loginAttemptId, twoFactorAttemptId, ' +
        'passwordResetAttemptId, or forbiddenUserActivityLogId must be provided'
      );
    }

    return await prisma.suspiciousDeviceActivity.create({
      data: {
        device_detail_id:               input.deviceDetailId,
        sessao_id:                       input.sessaoId ?? null,
        login_attempt_id:                input.loginAttemptId ?? null,
        two_factor_attempt_id:           input.twoFactorAttemptId ?? null,
        password_reset_attempt_id:       input.passwordResetAttemptId ?? null,
        forbidden_user_activity_log_id:  input.forbiddenUserActivityLogId ?? null,
      },
    });
  }

  /**
   * Get all suspicious activity records for a device, newest first.
   * Includes the linked security event rows (session, login attempt, 2FA attempt,
   * password reset attempt, and forbidden activity log) so callers get full context
   * without extra queries.
   */
  static async getSuspiciousActivitiesByDevice(
    deviceDetailId: string,
    limit: number = 50,
    offset: number = 0
  ) {
    return await prisma.suspiciousDeviceActivity.findMany({
      where: { device_detail_id: deviceDetailId },
      orderBy: { created_at: 'desc' },
      take: limit,
      skip: offset,
      include: {
        device_detail: true,
        sessao: {
          select: {
            id: true,
            usuario_id: true,
            ip_address: true,
            device_type: true,
            revoked: true,
            revoked_reason: true,
            revoked_at: true,
            created_at: true,
          },
        },
        login_attempt: {
          select: {
            id: true,
            usuario_id: true,
            email: true,
            success: true,
            failure_reason: true,
            attempt_time: true,
          },
        },
        two_factor_attempt: {
          select: {
            id: true,
            usuario_id: true,
            attempt_type: true,
            success: true,
            failure_reason: true,
            created_at: true,
          },
        },
        password_reset_attempt: {
          select: {
            id: true,
            usuario_id: true,
            email: true,
            success: true,
            failure_reason: true,
            attempted_at: true,
          },
        },
        forbidden_activity_log: {
          select: {
            id: true,
            usuario_id: true,
            http_method: true,
            endpoint: true,
            status_code: true,
            ip_address: true,
            timestamp: true,
          },
        },
      },
    });
  }

  /**
   * Get suspicious activity records linked to a specific session.
   */
  static async getSuspiciousActivitiesBySessao(sessaoId: string) {
    return await prisma.suspiciousDeviceActivity.findMany({
      where: { sessao_id: sessaoId },
      orderBy: { created_at: 'desc' },
      include: { device_detail: true },
    });
  }

  /**
   * Get suspicious activity records linked to a specific login attempt.
   */
  static async getSuspiciousActivitiesByLoginAttempt(loginAttemptId: string) {
    return await prisma.suspiciousDeviceActivity.findMany({
      where: { login_attempt_id: loginAttemptId },
      orderBy: { created_at: 'desc' },
      include: { device_detail: true },
    });
  }

  /**
   * Get the total count of suspicious events flagged for a device.
   */
  static async getDeviceSuspiciousEventCount(deviceDetailId: string): Promise<number> {
    return await prisma.suspiciousDeviceActivity.count({
      where: { device_detail_id: deviceDetailId },
    });
  }

  /**
   * Delete suspicious activity records older than a given number of days.
   * Returns the count of deleted records.
   */
  static async cleanupOldSuspiciousActivity(daysToKeep: number = 90): Promise<number> {
    const cutoff = new Date(Date.now() - daysToKeep * 24 * 60 * 60 * 1000);

    const result = await prisma.suspiciousDeviceActivity.deleteMany({
      where: { created_at: { lt: cutoff } },
    });

    return result.count;
  }
}

export default DeviceSecurityService;
