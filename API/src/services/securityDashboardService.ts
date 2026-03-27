import { prisma } from '../prismaClient';

// ─── Shared types ─────────────────────────────────────────────────────────────

export interface DashboardTimeRange {
  days?: number;
  startDate?: Date;
  endDate?: Date;
}

function resolveRange(range: DashboardTimeRange = {}): { start: Date; end: Date } {
  const end = range.endDate ?? new Date();
  const start =
    range.startDate ??
    new Date(end.getTime() - (range.days ?? 30) * 24 * 60 * 60 * 1000);
  return { start, end };
}

// ─── System-wide overview ─────────────────────────────────────────────────────

export interface SystemSecurityOverview {
  range: { start: Date; end: Date };

  accounts: {
    total: number;
    newInPeriod: number;
    banned: number;
    deleted: number;
    twoFactorEnabled: number;
    twoFactorEnabledPct: number;
  };

  sessions: {
    activeSessions: number;
    revokedInPeriod: number;
    revocationBreakdown: Record<string, number>;
    trustedDeviceSessions: number;
  };

  loginAttempts: {
    total: number;
    successful: number;
    failed: number;
    failureRate: number;
    failureBreakdown: Record<string, number>;
  };

  twoFactorAttempts: {
    total: number;
    successful: number;
    failed: number;
    failureRate: number;
    failureBreakdown: Record<string, number>;
  };

  passwordResets: {
    total: number;
    successful: number;
    failed: number;
    failureRate: number;
  };

  lockouts: {
    total: number;
    activeRightNow: number;
    uniqueUsers: number;
  };

  suspiciousActivity: {
    total: number;
    uniqueDevices: number;
    uniqueSessionsAffected: number;
  };

  blacklistedDevices: {
    totalActive: number;
    blacklistedInPeriod: number;
    unblacklistedInPeriod: number;
  };
}

// ─── Top-N risk users ─────────────────────────────────────────────────────────

export interface RiskUser {
  usuarioId: string;
  email: string;
  riskScore: number;
  failedLogins: number;
  lockouts: number;
  suspiciousDeviceEvents: number;
  revokedSessions: number;
  failedTwoFactor: number;
}

// ─── Login attempt timeline ───────────────────────────────────────────────────

export interface DailyLoginStats {
  date: string;
  successful: number;
  failed: number;
  total: number;
}

// ─── Suspicious activity timeline ────────────────────────────────────────────

export interface DailySuspiciousStats {
  date: string;
  count: number;
  uniqueDevices: number;
}

// ─── Recently revoked sessions ────────────────────────────────────────────────

export interface RevokedSessionEntry {
  sessionId: string;
  usuarioId: string;
  email: string;
  revokedAt: Date;
  revokedReason: string | null;
  ipAddress: string | null;
  deviceType: string | null;
}

// ─── Currently locked-out users ───────────────────────────────────────────────

export interface ActiveLockoutEntry {
  lockoutId: string;
  usuarioId: string;
  email: string;
  lockedAt: Date;
  lockedUntil: Date;
  failedAttemptsCount: number | null;
}

// ─── Blacklisted device summary ───────────────────────────────────────────────

export interface BlacklistedDeviceEntry {
  entryId: string;
  usuarioId: string;
  email: string;
  deviceDetailId: string;
  fingerprintHash: string | null;
  userAgent: string | null;
  blacklistedAt: Date;
}

// ─── Per-user security profile ────────────────────────────────────────────────

export interface UserSecurityProfile {
  usuarioId: string;
  email: string;
  banned: boolean;
  deleted: boolean;
  twoFactorEnabled: boolean;
  activeSessions: number;
  revokedSessions: number;
  activeBlacklistedDevices: number;
  stats: Awaited<ReturnType<typeof import('./activityLogService').ActivityLogService.getUserActivityStats>>;
}

// ─── Service ──────────────────────────────────────────────────────────────────

export class SecurityDashboardService {
  /**
   * System-wide security overview for the given time range.
   * Intended for admin dashboards — all users aggregated.
   */
  static async getSystemOverview(
    range: DashboardTimeRange = {}
  ): Promise<SystemSecurityOverview> {
    const { start, end } = resolveRange(range);

    const [
      totalAccounts,
      newAccounts,
      bannedAccounts,
      deletedAccounts,
      twoFactorEnabledCount,
      activeSessions,
      revokedSessions,
      trustedDeviceSessions,
      loginAttempts,
      twoFactorAttempts,
      passwordResets,
      lockoutsInPeriod,
      activeLockouts,
      uniqueLockedUsers,
      suspiciousEvents,
      activeBlacklisted,
      blacklistedInPeriod,
      unblacklistedInPeriod,
    ] = await Promise.all([
      prisma.usuario.count(),
      prisma.usuario.count({ where: { created_at: { gte: start, lte: end } } }),
      prisma.usuario.count({ where: { banned: true } }),
      prisma.usuario.count({ where: { deleted_at: { not: null } } }),
      prisma.usuario.count({ where: { two_factor_enabled: true } }),

      prisma.sessao.count({ where: { expires_at: { gt: new Date() }, revoked: false } }),
      prisma.sessao.findMany({
        where: { revoked: true, revoked_at: { gte: start, lte: end } },
        select: { revoked_reason: true },
      }),
      prisma.sessao.count({
        where: { trusted_device: true, expires_at: { gt: new Date() }, revoked: false },
      }),

      prisma.loginAttempt.findMany({
        where: { attempt_time: { gte: start, lte: end } },
        select: { success: true, failure_reason: true },
      }),
      prisma.twoFactorAttempt.findMany({
        where: { created_at: { gte: start, lte: end } },
        select: { success: true, failure_reason: true },
      }),
      prisma.passwordResetAttempt.findMany({
        where: { attempted_at: { gte: start, lte: end } },
        select: { success: true },
      }),

      prisma.usuarioLockout.count({ where: { locked_at: { gte: start, lte: end } } }),
      prisma.usuarioLockout.count({ where: { locked_until: { gt: new Date() } } }),
      prisma.usuarioLockout.findMany({
        where: { locked_at: { gte: start, lte: end } },
        select: { usuario_id: true },
        distinct: ['usuario_id'],
      }),

      prisma.suspiciousDeviceActivity.findMany({
        where: { created_at: { gte: start, lte: end } },
        select: { device_detail_id: true, sessao_id: true },
      }),

      prisma.usuarioBlacklistedDevice.count({ where: { unblacklisted: false } }),
      prisma.usuarioBlacklistedDevice.count({
        where: { timestamp: { gte: start, lte: end } },
      }),
      prisma.usuarioBlacklistedDevice.count({
        where: { unblacklisted: true, timestamp: { gte: start, lte: end } },
      }),
    ]);

    const revocationBreakdown: Record<string, number> = {};
    for (const s of revokedSessions) {
      const key = s.revoked_reason ?? 'unknown';
      revocationBreakdown[key] = (revocationBreakdown[key] ?? 0) + 1;
    }

    const loginFailureBreakdown: Record<string, number> = {};
    let loginSuccessful = 0;
    for (const a of loginAttempts) {
      if (a.success) {
        loginSuccessful++;
      } else {
        const key = a.failure_reason ?? 'unknown';
        loginFailureBreakdown[key] = (loginFailureBreakdown[key] ?? 0) + 1;
      }
    }

    const tfaFailureBreakdown: Record<string, number> = {};
    let tfaSuccessful = 0;
    for (const a of twoFactorAttempts) {
      if (a.success) {
        tfaSuccessful++;
      } else {
        const key = a.failure_reason ?? 'unknown';
        tfaFailureBreakdown[key] = (tfaFailureBreakdown[key] ?? 0) + 1;
      }
    }

    const prSuccessful = passwordResets.filter(p => p.success).length;

    const uniqueSuspiciousDevices = new Set(suspiciousEvents.map(e => e.device_detail_id)).size;
    const uniqueSuspiciousSessions = new Set(
      suspiciousEvents.filter(e => e.sessao_id != null).map(e => e.sessao_id!)
    ).size;

    return {
      range: { start, end },

      accounts: {
        total: totalAccounts,
        newInPeriod: newAccounts,
        banned: bannedAccounts,
        deleted: deletedAccounts,
        twoFactorEnabled: twoFactorEnabledCount,
        twoFactorEnabledPct:
          totalAccounts > 0
            ? Math.round((twoFactorEnabledCount / totalAccounts) * 100 * 10) / 10
            : 0,
      },

      sessions: {
        activeSessions,
        revokedInPeriod: revokedSessions.length,
        revocationBreakdown,
        trustedDeviceSessions,
      },

      loginAttempts: {
        total: loginAttempts.length,
        successful: loginSuccessful,
        failed: loginAttempts.length - loginSuccessful,
        failureRate:
          loginAttempts.length > 0
            ? Math.round(
                ((loginAttempts.length - loginSuccessful) / loginAttempts.length) * 100 * 10
              ) / 10
            : 0,
        failureBreakdown: loginFailureBreakdown,
      },

      twoFactorAttempts: {
        total: twoFactorAttempts.length,
        successful: tfaSuccessful,
        failed: twoFactorAttempts.length - tfaSuccessful,
        failureRate:
          twoFactorAttempts.length > 0
            ? Math.round(
                ((twoFactorAttempts.length - tfaSuccessful) / twoFactorAttempts.length) * 100 * 10
              ) / 10
            : 0,
        failureBreakdown: tfaFailureBreakdown,
      },

      passwordResets: {
        total: passwordResets.length,
        successful: prSuccessful,
        failed: passwordResets.length - prSuccessful,
        failureRate:
          passwordResets.length > 0
            ? Math.round(
                ((passwordResets.length - prSuccessful) / passwordResets.length) * 100 * 10
              ) / 10
            : 0,
      },

      lockouts: {
        total: lockoutsInPeriod,
        activeRightNow: activeLockouts,
        uniqueUsers: uniqueLockedUsers.length,
      },

      suspiciousActivity: {
        total: suspiciousEvents.length,
        uniqueDevices: uniqueSuspiciousDevices,
        uniqueSessionsAffected: uniqueSuspiciousSessions,
      },

      blacklistedDevices: {
        totalActive: activeBlacklisted,
        blacklistedInPeriod,
        unblacklistedInPeriod,
      },
    };
  }

  /**
   * Return the top `limit` users ordered by a composite risk score:
   *   failedLogins * 2  +  lockouts * 10  +  suspiciousDeviceEvents * 5
   *   + revokedSessions * 3  +  failedTwoFactor * 2
   */
  static async getTopRiskUsers(
    range: DashboardTimeRange = {},
    limit: number = 20
  ): Promise<RiskUser[]> {
    const { start, end } = resolveRange(range);

    const [users, loginFails, lockouts, revokedSessions, tfaFails] = await Promise.all([
      prisma.usuario.findMany({ select: { id: true, email: true } }),

      prisma.loginAttempt.groupBy({
        by: ['usuario_id'],
        where: { success: false, attempt_time: { gte: start, lte: end }, usuario_id: { not: null } },
        _count: { _all: true },
      }),

      prisma.usuarioLockout.groupBy({
        by: ['usuario_id'],
        where: { locked_at: { gte: start, lte: end } },
        _count: { _all: true },
      }),

      prisma.sessao.groupBy({
        by: ['usuario_id'],
        where: { revoked: true, revoked_at: { gte: start, lte: end } },
        _count: { _all: true },
      }),

      prisma.twoFactorAttempt.groupBy({
        by: ['usuario_id'],
        where: { success: false, created_at: { gte: start, lte: end } },
        _count: { _all: true },
      }),
    ]);

    // suspicious_device_activity links to device_detail, not directly to usuario —
    // resolve via linked session or login attempt
    const suspiciousRaw = await prisma.suspiciousDeviceActivity.findMany({
      where: { created_at: { gte: start, lte: end } },
      select: {
        sessao: { select: { usuario_id: true } },
        login_attempt: { select: { usuario_id: true } },
      },
    });

    const suspiciousCountByUser: Record<string, number> = {};
    for (const e of suspiciousRaw) {
      const uid = e.sessao?.usuario_id ?? e.login_attempt?.usuario_id;
      if (uid) suspiciousCountByUser[uid] = (suspiciousCountByUser[uid] ?? 0) + 1;
    }

    const loginFailMap: Record<string, number> = {};
    for (const r of loginFails) if (r.usuario_id) loginFailMap[r.usuario_id] = r._count._all;

    const lockoutMap: Record<string, number> = {};
    for (const r of lockouts) lockoutMap[r.usuario_id] = r._count._all;

    const revokedMap: Record<string, number> = {};
    for (const r of revokedSessions) revokedMap[r.usuario_id] = r._count._all;

    const tfaFailMap: Record<string, number> = {};
    for (const r of tfaFails) tfaFailMap[r.usuario_id] = r._count._all;

    const scored: RiskUser[] = users.map(u => {
      const failedLogins           = loginFailMap[u.id]            ?? 0;
      const userLockouts           = lockoutMap[u.id]              ?? 0;
      const suspiciousDeviceEvents = suspiciousCountByUser[u.id]   ?? 0;
      const userRevokedSessions    = revokedMap[u.id]              ?? 0;
      const failedTwoFactor        = tfaFailMap[u.id]              ?? 0;

      const riskScore =
        failedLogins * 2 +
        userLockouts * 10 +
        suspiciousDeviceEvents * 5 +
        userRevokedSessions * 3 +
        failedTwoFactor * 2;

      return {
        usuarioId: u.id,
        email: u.email,
        riskScore,
        failedLogins,
        lockouts: userLockouts,
        suspiciousDeviceEvents,
        revokedSessions: userRevokedSessions,
        failedTwoFactor,
      };
    });

    return scored
      .filter(u => u.riskScore > 0)
      .sort((a, b) => b.riskScore - a.riskScore)
      .slice(0, limit);
  }

  /**
   * Daily login attempt counts broken down by success/failure for the period.
   */
  static async getLoginTimeline(range: DashboardTimeRange = {}): Promise<DailyLoginStats[]> {
    const { start, end } = resolveRange(range);

    const attempts = await prisma.loginAttempt.findMany({
      where: { attempt_time: { gte: start, lte: end } },
      select: { success: true, attempt_time: true },
      orderBy: { attempt_time: 'asc' },
    });

    const map: Record<string, DailyLoginStats> = {};
    for (const a of attempts) {
      const day = a.attempt_time.toISOString().split('T')[0];
      if (!map[day]) map[day] = { date: day, successful: 0, failed: 0, total: 0 };
      map[day].total++;
      if (a.success) map[day].successful++; else map[day].failed++;
    }

    return Object.values(map);
  }

  /**
   * Daily suspicious device activity counts for the period.
   */
  static async getSuspiciousActivityTimeline(
    range: DashboardTimeRange = {}
  ): Promise<DailySuspiciousStats[]> {
    const { start, end } = resolveRange(range);

    const events = await prisma.suspiciousDeviceActivity.findMany({
      where: { created_at: { gte: start, lte: end } },
      select: { created_at: true, device_detail_id: true },
      orderBy: { created_at: 'asc' },
    });

    const map: Record<string, { count: number; devices: Set<string> }> = {};
    for (const e of events) {
      const day = e.created_at.toISOString().split('T')[0];
      if (!map[day]) map[day] = { count: 0, devices: new Set() };
      map[day].count++;
      map[day].devices.add(e.device_detail_id);
    }

    return Object.entries(map).map(([date, v]) => ({
      date,
      count: v.count,
      uniqueDevices: v.devices.size,
    }));
  }

  /**
   * The most recently revoked sessions across all users, ordered newest first.
   */
  static async getRecentlyRevokedSessions(
    range: DashboardTimeRange = {},
    limit: number = 50
  ): Promise<RevokedSessionEntry[]> {
    const { start, end } = resolveRange(range);

    const rows = await prisma.sessao.findMany({
      where: { revoked: true, revoked_at: { gte: start, lte: end } },
      orderBy: { revoked_at: 'desc' },
      take: limit,
      select: {
        id: true,
        usuario_id: true,
        revoked_at: true,
        revoked_reason: true,
        ip_address: true,
        device_type: true,
        usuario: { select: { email: true } },
      },
    });

    return rows.map(r => ({
      sessionId: r.id,
      usuarioId: r.usuario_id,
      email: r.usuario.email,
      revokedAt: r.revoked_at!,
      revokedReason: r.revoked_reason,
      ipAddress: r.ip_address,
      deviceType: r.device_type,
    }));
  }

  /**
   * Users whose accounts are locked right now (locked_until > now).
   */
  static async getActiveLockouts(): Promise<ActiveLockoutEntry[]> {
    const rows = await prisma.usuarioLockout.findMany({
      where: { locked_until: { gt: new Date() } },
      orderBy: { locked_at: 'desc' },
      include: { usuario: { select: { email: true } } },
    });

    return rows.map(r => ({
      lockoutId: r.id,
      usuarioId: r.usuario_id,
      email: r.usuario.email,
      lockedAt: r.locked_at,
      lockedUntil: r.locked_until,
      failedAttemptsCount: r.failed_attempts_count,
    }));
  }

  /**
   * All actively blacklisted devices across all users, newest first.
   */
  static async getActiveBlacklistedDevices(
    limit: number = 100
  ): Promise<BlacklistedDeviceEntry[]> {
    const rows = await prisma.usuarioBlacklistedDevice.findMany({
      where: { unblacklisted: false },
      orderBy: { timestamp: 'desc' },
      take: limit,
      include: {
        usuario: { select: { email: true } },
        device_detail: { select: { fingerprint_hash: true, user_agent: true } },
      },
    });

    return rows.map(r => ({
      entryId: r.id,
      usuarioId: r.usuario_id,
      email: r.usuario.email,
      deviceDetailId: r.device_detail_id,
      fingerprintHash: r.device_detail.fingerprint_hash,
      userAgent: r.device_detail.user_agent,
      blacklistedAt: r.timestamp,
    }));
  }

  /**
   * Full security profile for a single user.
   * Combines account status, session summary, blacklisted device count,
   * and the live activity stats from ActivityLogService.
   */
  static async getDeviceDetail(deviceDetailId: string): Promise<{
    id: string; fingerprintHash: string | null; macAddress: string | null;
    userAgent: string | null; deviceType: string | null;
    screenResolution: string | null; screenColorDepth: number | null;
    pixelRatio: string | null; createdAt: Date;
  } | null> {
    const row = await prisma.deviceDetail.findUnique({ where: { id: deviceDetailId } });
    if (!row) return null;
    return {
      id:               row.id,
      fingerprintHash:  row.fingerprint_hash ?? null,
      macAddress:       row.mac_address       ?? null,
      userAgent:        row.user_agent        ?? null,
      deviceType:       row.device_type       ?? null,
      screenResolution: row.screen_resolution ?? null,
      screenColorDepth: row.screen_color_depth ?? null,
      pixelRatio:       row.pixel_ratio != null ? String(row.pixel_ratio) : null,
      createdAt:        row.created_at,
    };
  }

  static async getTwoFactorAttempts(
    range: DashboardTimeRange = {},
    limit = 200
  ): Promise<{
    id: string; email: string; attemptType: string; success: boolean;
    failureReason: string | null; createdAt: Date;
  }[]> {
    const { start, end } = resolveRange(range);
    const rows = await prisma.twoFactorAttempt.findMany({
      where: { created_at: { gte: start, lte: end } },
      orderBy: { created_at: 'desc' },
      take: limit,
      include: {
        usuario: { select: { email: true } },
      },
    });
    return rows.map(r => ({
      id:            r.id,
      email:         r.usuario?.email ?? '—',
      attemptType:   r.attempt_type,
      success:       r.success,
      failureReason: r.failure_reason ?? null,
      createdAt:     r.created_at,
    }));
  }

  static async getSuspiciousActivities(
    range: DashboardTimeRange = {},
    limit = 200
  ): Promise<{
    id: string; email: string | null; activityType: string;
    description: string | null; ipAddress: string | null;
    deviceType: string | null; userAgent: string | null;
    createdAt: Date;
  }[]> {
    const { start, end } = resolveRange(range);
    const rows = await prisma.suspiciousDeviceActivity.findMany({
      where: { created_at: { gte: start, lte: end } },
      orderBy: { created_at: 'desc' },
      take: limit,
      include: {
        device_detail:         { select: { device_type: true, user_agent: true } },
        sessao:                { select: { ip_address: true, device_type: true } },
        login_attempt:         { select: { email: true, failure_reason: true } },
        two_factor_attempt:    { select: { attempt_type: true, failure_reason: true } },
        password_reset_attempt:{ select: { email: true, failure_reason: true } },
        forbidden_activity_log:{ select: { http_method: true, endpoint: true } },
      },
    });

    return rows.map(r => {
      // Derive activity type and description from whichever relation is populated
      let activityType = 'unknown';
      let description: string | null = null;
      let email: string | null = null;

      if (r.login_attempt) {
        activityType = 'login_attempt';
        email        = r.login_attempt.email ?? null;
        description  = r.login_attempt.failure_reason ?? null;
      } else if (r.two_factor_attempt) {
        activityType = `2fa_${r.two_factor_attempt.attempt_type ?? 'attempt'}`;
        description  = r.two_factor_attempt.failure_reason ?? null;
      } else if (r.password_reset_attempt) {
        activityType = 'password_reset';
        email        = r.password_reset_attempt.email ?? null;
        description  = r.password_reset_attempt.failure_reason ?? null;
      } else if (r.forbidden_activity_log) {
        activityType = 'forbidden_access';
        description  = `${r.forbidden_activity_log.http_method ?? ''} ${r.forbidden_activity_log.endpoint ?? ''}`.trim() || null;
      } else if (r.sessao_id) {
        activityType = 'session_anomaly';
      }

      return {
        id:           r.id,
        email,
        activityType,
        description,
        ipAddress:    r.sessao?.ip_address ?? null,
        deviceType:   r.device_detail?.device_type ?? r.sessao?.device_type ?? null,
        userAgent:    r.device_detail?.user_agent ?? null,
        createdAt:    r.created_at,
      };
    });
  }

  static async getUserDetail(usuarioId: string): Promise<{
    id: string; email: string; username_slug: string | null
    banned: boolean; email_validado: boolean; two_factor_enabled: boolean
    created_at: Date; deleted_at: Date | null
    nome: string | null
  } | null> {
    const row = await prisma.usuario.findUnique({
      where: { id: usuarioId },
      select: {
        id: true, email: true, username_slug: true,
        banned: true, email_validado: true, two_factor_enabled: true,
        created_at: true, deleted_at: true,
        usuario_nomes: { orderBy: { timestamp: 'desc' }, take: 1, select: { nome: true } },
      },
    });
    if (!row) return null;
    return {
      id:                 row.id,
      email:              row.email,
      username_slug:      row.username_slug,
      banned:             row.banned,
      email_validado:     row.email_validado,
      two_factor_enabled: row.two_factor_enabled,
      created_at:         row.created_at,
      deleted_at:         row.deleted_at,
      nome:               row.usuario_nomes[0]?.nome ?? null,
    };
  }

  static async getTableRecord(
    tableName: string,
    tableId: string,
  ): Promise<{ tableName: string; tableId: string; fields: Record<string, unknown> } | null> {
    // Only expose the tables that appear in user_activity_log.table_name.
    // Each query returns a flat key-value map suitable for display in a descriptions list.
    switch (tableName) {

      case 'usuario': {
        const row = await prisma.usuario.findUnique({
          where: { id: tableId },
          select: {
            id: true, email: true, username_slug: true,
            banned: true, email_validado: true, two_factor_enabled: true,
            created_at: true, deleted_at: true,
            usuario_nomes: { orderBy: { timestamp: 'desc' }, take: 1, select: { nome: true } },
          },
        });
        if (!row) return null;
        return { tableName, tableId, fields: {
          id: row.id,
          nome: row.usuario_nomes[0]?.nome ?? '—',
          email: row.email,
          username_slug: row.username_slug ?? '—',
          banned: row.banned,
          email_validado: row.email_validado,
          two_factor_enabled: row.two_factor_enabled,
          created_at: row.created_at,
          deleted_at: row.deleted_at ?? '—',
        }};
      }

      case 'imagem': {
        const row = await prisma.imagem.findUnique({
          where: { id: tableId },
          select: {
            id: true, imagem_url: true, uploaded_at: true,
            file_size: true, mime_type: true, approved: true, deleted: true,
            uploader: { select: { email: true } },
          },
        });
        if (!row) return null;
        return { tableName, tableId, fields: {
          id: row.id,
          imagem_url: row.imagem_url,
          mime_type: row.mime_type ?? '—',
          file_size: row.file_size != null ? `${Math.round(Number(row.file_size) / 1024)} KB` : '—',
          approved: row.approved,
          deleted: row.deleted,
          uploaded_by: row.uploader.email,
          uploaded_at: row.uploaded_at,
        }};
      }

      case 'produto': {
        const row = await prisma.produto.findUnique({
          where: { id: tableId },
          select: {
            id: true, certificado: true, validade_estimada_dias: true,
            deleted: true, modified_at: true,
            produto_nomes: { orderBy: { named_at: 'desc' }, take: 1, select: { nome: true } },
            produto_tipo: { select: { tipo: true } },
            especie: { select: { nome_cientifico: true } },
          },
        });
        if (!row) return null;
        return { tableName, tableId, fields: {
          id: row.id,
          nome: row.produto_nomes[0]?.nome ?? '—',
          tipo: row.produto_tipo.tipo,
          especie: row.especie?.nome_cientifico ?? '—',
          certificado: row.certificado ?? '—',
          validade_estimada_dias: row.validade_estimada_dias ?? '—',
          deleted: row.deleted,
          modified_at: row.modified_at,
        }};
      }

      case 'post': {
        const row = await prisma.post.findUnique({
          where: { id: tableId },
          select: {
            id: true, quantidade: true, a_venda: true, reprovado: true, modified_at: true,
            post_nomes:  { orderBy: { named_at: 'desc'  }, take: 1, select: { nome: true } },
            post_precos: { orderBy: { priced_at: 'desc' }, take: 1, select: { preco_unitario: true } },
            produto: { select: { produto_nomes: { orderBy: { named_at: 'desc' }, take: 1, select: { nome: true } } } },
          },
        });
        if (!row) return null;
        return { tableName, tableId, fields: {
          id: row.id,
          nome: row.post_nomes[0]?.nome ?? '—',
          produto: row.produto.produto_nomes[0]?.nome ?? '—',
          preco_unitario: row.post_precos[0]?.preco_unitario ?? '—',
          quantidade: row.quantidade,
          a_venda: row.a_venda,
          reprovado: row.reprovado,
          modified_at: row.modified_at,
        }};
      }

      case 'compra': {
        // compra uses the real DB column names (diverges from Prisma schema)
        const rows = await prisma.$queryRaw<{
          id: string; status: string; payment_method: string | null;
          total_amount: string | null; timestamp: Date;
          email: string | null;
        }[]>`
          SELECT c.id, c.status, c.payment_method, c.total_amount::text, c.timestamp,
                 u.email
          FROM compra c
          LEFT JOIN usuario u ON u.id = c.usuario_comprador_id
          WHERE c.id = ${tableId}::uuid
          LIMIT 1
        `;
        if (!rows.length) return null;
        const r = rows[0];
        return { tableName, tableId, fields: {
          id: r.id,
          status: r.status,
          payment_method: r.payment_method ?? '—',
          total_amount: r.total_amount ?? '—',
          timestamp: r.timestamp,
          comprador: r.email ?? '—',
        }};
      }

      default:
        return null;
    }
  }

  static async getActivityLogs(
    range: DashboardTimeRange = {},
    limit = 200,
    filters: { usuarioId?: string; deviceDetailId?: string } = {}
  ): Promise<{
    id: string;
    timestamp: Date;
    usuarioId: string;
    email: string | null;
    deviceDetailId: string | null;
    ipAddress: string | null;
    httpMethod: string | null;
    endpoint: string | null;
    statusCode: number | null;
    tableName: string | null;
    tableId: string | null;
  }[]> {
    const { start, end } = resolveRange(range);

    const where: any = { timestamp: { gte: start, lte: end } };
    if (filters.usuarioId)     where.usuario_id      = filters.usuarioId;
    if (filters.deviceDetailId) where.device_detail_id = filters.deviceDetailId;

    const rows = await prisma.userActivityLog.findMany({
      where,
      orderBy: { timestamp: 'desc' },
      take: limit,
      include: {
        usuario: {
          select: {
            email: true,
          },
        },
      },
    });

    return rows.map(r => ({
      id:             r.id,
      timestamp:      r.timestamp,
      usuarioId:      r.usuario_id,
      email:          r.usuario.email,
      deviceDetailId: r.device_detail_id,
      ipAddress:      r.ip_address,
      httpMethod:     r.http_method,
      endpoint:       r.endpoint,
      statusCode:     r.status_code,
      tableName:      r.table_name,
      tableId:        r.table_id,
    }));
  }

  static async getUserSecurityProfile(
    usuarioId: string,
    days: number = 30
  ): Promise<UserSecurityProfile> {
    const { ActivityLogService } = await import('./activityLogService');

    const [user, activeSessions, revokedSessions, blacklistedDevices, stats] =
      await Promise.all([
        prisma.usuario.findUniqueOrThrow({
          where: { id: usuarioId },
          select: {
            id: true,
            email: true,
            banned: true,
            deleted_at: true,
            two_factor_enabled: true,
          },
        }),
        prisma.sessao.count({
          where: { usuario_id: usuarioId, expires_at: { gt: new Date() }, revoked: false },
        }),
        prisma.sessao.count({
          where: { usuario_id: usuarioId, revoked: true },
        }),
        prisma.usuarioBlacklistedDevice.count({
          where: { usuario_id: usuarioId, unblacklisted: false },
        }),
        ActivityLogService.getUserActivityStats(usuarioId, days),
      ]);

    return {
      usuarioId: user.id,
      email: user.email,
      banned: user.banned,
      deleted: user.deleted_at !== null,
      twoFactorEnabled: user.two_factor_enabled,
      activeSessions,
      revokedSessions,
      activeBlacklistedDevices: blacklistedDevices,
      stats,
    };
  }
}

export default SecurityDashboardService;
