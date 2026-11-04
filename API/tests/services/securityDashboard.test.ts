import { describe, it, expect, beforeAll, afterAll } from '@jest/globals';
import { prisma } from '../../src/prismaClient';
import SecurityDashboardService from '../../src/services/security/securityDashboardService';
import { setTwoFactorEnabled } from '../../src/services/auth/twoFactorHistoryService';

// ─── Test fixture IDs ─────────────────────────────────────────────────────────

let userId1: string;
let userId2: string;
let deviceId: string;
let sessaoId: string;
let loginAttemptId: string;
let lockoutId: string;
let tfaAttemptId: string;
let prAttemptId: string;
let suspiciousId: string;
let blacklistedEntryId: string;

// ─── Setup ────────────────────────────────────────────────────────────────────

beforeAll(async () => {
  const ts = Date.now();

  const [u1, u2] = await Promise.all([
    prisma.usuario.create({
      data: { email: `dash-u1-${ts}@test.com`, banned: false },
    }),
    prisma.usuario.create({
      data: { email: `dash-u2-${ts}@test.com`, banned: false },
    }),
  ]);
  userId1 = u1.id;
  userId2 = u2.id;
  // Manually enable 2FA for u1 via history table
  await setTwoFactorEnabled(userId1, true, userId1);

  const device = await prisma.deviceDetail.create({
    data: { fingerprint_hash: `fp-dash-${ts}`, device_type: 'desktop' },
  });
  deviceId = device.id;

  const sessao = await prisma.sessao.create({
    data: {
      usuario_id: userId1,
      token: `tok-dash-${ts}`,
      expires_at: new Date(Date.now() + 24 * 60 * 60 * 1000),
      device_detail_id: deviceId,
      revoked: true,
      revoked_at: new Date(),
      revoked_reason: 'fingerprint_mismatch',
    },
  });
  sessaoId = sessao.id;

  const loginAttempt = await prisma.loginAttempt.create({
    data: {
      usuario_id: userId1,
      device_detail_id: deviceId,
      email: u1.email,
      success: false,
      failure_reason: 'wrong_password',
    },
  });
  loginAttemptId = loginAttempt.id;

  const lockout = await prisma.usuarioLockout.create({
    data: {
      usuario_id: userId1,
      locked_until: new Date(Date.now() + 30 * 60 * 1000),
      device_detail_id: deviceId,
    },
  });
  lockoutId = lockout.id;

  const tfa = await prisma.twoFactorAttempt.create({
    data: {
      usuario_id: userId1,
      device_detail_id: deviceId,
      attempt_type: 'totp',
      success: false,
      failure_reason: 'invalid_code',
    },
  });
  tfaAttemptId = tfa.id;

  const pr = await prisma.passwordResetAttempt.create({
    data: {
      usuario_id: userId1,
      email: u1.email,
      success: false,
      failure_reason: 'token_expired',
      device_detail_asking_id: deviceId,
    },
  });
  prAttemptId = pr.id;

  const suspicious = await prisma.suspiciousActivityLog.create({
    data: {
      device_detail_id: deviceId,
      sessao_id: sessaoId,
      login_attempt_id: loginAttemptId,
      risk_score: 7,
      reason: 'brute_force_pattern_detected',
      auto_action_taken: 'rate_limited',
    },
  });
  suspiciousId = suspicious.id;

  const blacklisted = await prisma.usuarioForbiddenDevice.create({
    data: {
      usuario_id: userId1,
      device_detail_id: deviceId,
      unforbidden: false,
    },
  });
  blacklistedEntryId = blacklisted.id;
});

// ─── Teardown ─────────────────────────────────────────────────────────────────

afterAll(async () => {
  // Activity logs must be deleted before the security tables they reference.
  await prisma.userActivityLog.deleteMany({
    where: { usuario_id: { in: [userId1, userId2] } },
  });
  await prisma.suspiciousActivityLog.deleteMany({ where: { id: suspiciousId } });
  await prisma.usuarioForbiddenDevice.deleteMany({ where: { id: blacklistedEntryId } });
  await prisma.passwordResetAttempt.deleteMany({ where: { id: prAttemptId } });
  await prisma.twoFactorAttempt.deleteMany({ where: { id: tfaAttemptId } });
  await prisma.usuarioLockout.deleteMany({ where: { id: lockoutId } });
  await prisma.loginAttempt.deleteMany({ where: { id: loginAttemptId } });
  await prisma.sessao.deleteMany({ where: { id: sessaoId } });
  await prisma.deviceDetail.deleteMany({ where: { id: deviceId } });
  await prisma.usuario.deleteMany({ where: { id: { in: [userId1, userId2] } } });
});

// ─── Tests ────────────────────────────────────────────────────────────────────

describe('SecurityDashboardService', () => {
  describe('getSystemOverview', () => {
    it('returns correct shape', async () => {
      const overview = await SecurityDashboardService.getSystemOverview({ days: 365 });

      expect(overview).toHaveProperty('range');
      expect(overview).toHaveProperty('accounts');
      expect(overview).toHaveProperty('sessions');
      expect(overview).toHaveProperty('loginAttempts');
      expect(overview).toHaveProperty('twoFactorAttempts');
      expect(overview).toHaveProperty('passwordResets');
      expect(overview).toHaveProperty('lockouts');
      expect(overview).toHaveProperty('suspiciousActivity');
      expect(overview).toHaveProperty('forbiddenDevices');
    });

    it('counts total accounts correctly (>= 2 test users)', async () => {
      const overview = await SecurityDashboardService.getSystemOverview({ days: 365 });
      expect(overview.accounts.total).toBeGreaterThanOrEqual(2);
    });

    it('reports at least one revoked session in period', async () => {
      const overview = await SecurityDashboardService.getSystemOverview({ days: 365 });
      expect(overview.sessions.revokedInPeriod).toBeGreaterThanOrEqual(1);
    });

    it('includes fingerprint_mismatch in revocation breakdown', async () => {
      const overview = await SecurityDashboardService.getSystemOverview({ days: 365 });
      expect(overview.sessions.revocationBreakdown).toHaveProperty('fingerprint_mismatch');
    });

    it('counts at least one failed login', async () => {
      const overview = await SecurityDashboardService.getSystemOverview({ days: 365 });
      expect(overview.loginAttempts.failed).toBeGreaterThanOrEqual(1);
    });

    it('failureRate is between 0 and 100', async () => {
      const overview = await SecurityDashboardService.getSystemOverview({ days: 365 });
      expect(overview.loginAttempts.failureRate).toBeGreaterThanOrEqual(0);
      expect(overview.loginAttempts.failureRate).toBeLessThanOrEqual(100);
    });

    it('counts at least one lockout', async () => {
      const overview = await SecurityDashboardService.getSystemOverview({ days: 365 });
      expect(overview.lockouts.total).toBeGreaterThanOrEqual(1);
      expect(overview.lockouts.activeRightNow).toBeGreaterThanOrEqual(1);
    });

    it('counts at least one suspicious event', async () => {
      const overview = await SecurityDashboardService.getSystemOverview({ days: 365 });
      expect(overview.suspiciousActivity.total).toBeGreaterThanOrEqual(1);
    });

    it('counts at least one actively blacklisted device', async () => {
      const overview = await SecurityDashboardService.getSystemOverview({ days: 365 });
      expect(overview.forbiddenDevices.totalActive).toBeGreaterThanOrEqual(1);
    });

    it('twoFactorEnabledPct is >= 0', async () => {
      const overview = await SecurityDashboardService.getSystemOverview({ days: 365 });
      expect(overview.accounts.twoFactorEnabledPct).toBeGreaterThanOrEqual(0);
    });

    it('returns zero counts for empty future range', async () => {
      const future = new Date(Date.now() + 10 * 365 * 24 * 60 * 60 * 1000);
      const overview = await SecurityDashboardService.getSystemOverview({
        startDate: future,
        endDate: new Date(future.getTime() + 24 * 60 * 60 * 1000),
      });
      expect(overview.loginAttempts.total).toBe(0);
      expect(overview.loginAttempts.failureRate).toBe(0);
      expect(overview.sessions.revokedInPeriod).toBe(0);
    });
  });

  describe('getTopRiskUsers', () => {
    it('returns an array', async () => {
      const results = await SecurityDashboardService.getTopRiskUsers({ days: 365 });
      expect(Array.isArray(results)).toBe(true);
    });

    it('includes userId1 due to failed logins and lockouts', async () => {
      const results = await SecurityDashboardService.getTopRiskUsers({ days: 365 });
      const entry = results.find(r => r.usuarioId === userId1);
      expect(entry).toBeDefined();
      expect(entry!.riskScore).toBeGreaterThan(0);
      expect(entry!.failedLogins).toBeGreaterThanOrEqual(1);
      expect(entry!.lockouts).toBeGreaterThanOrEqual(1);
    });

    it('respects the limit parameter', async () => {
      const results = await SecurityDashboardService.getTopRiskUsers({ days: 365 }, 1);
      expect(results.length).toBeLessThanOrEqual(1);
    });

    it('results are ordered by riskScore descending', async () => {
      const results = await SecurityDashboardService.getTopRiskUsers({ days: 365 });
      for (let i = 1; i < results.length; i++) {
        expect(results[i - 1].riskScore).toBeGreaterThanOrEqual(results[i].riskScore);
      }
    });
  });

  describe('getLoginTimeline', () => {
    it('returns an array of daily stats', async () => {
      const timeline = await SecurityDashboardService.getLoginTimeline({ days: 365 });
      expect(Array.isArray(timeline)).toBe(true);
    });

    it('each entry has date, successful, failed, total', async () => {
      const timeline = await SecurityDashboardService.getLoginTimeline({ days: 365 });
      if (timeline.length > 0) {
        const entry = timeline[0];
        expect(entry).toHaveProperty('date');
        expect(entry).toHaveProperty('successful');
        expect(entry).toHaveProperty('failed');
        expect(entry).toHaveProperty('total');
        expect(entry.total).toBe(entry.successful + entry.failed);
      }
    });

    it('contains at least one entry (test data created today)', async () => {
      const timeline = await SecurityDashboardService.getLoginTimeline({ days: 1 });
      expect(timeline.length).toBeGreaterThanOrEqual(1);
    });
  });

  describe('getSuspiciousActivityTimeline', () => {
    it('returns an array', async () => {
      const timeline = await SecurityDashboardService.getSuspiciousActivityTimeline({ days: 365 });
      expect(Array.isArray(timeline)).toBe(true);
    });

    it('includes today with at least one event', async () => {
      const timeline = await SecurityDashboardService.getSuspiciousActivityTimeline({ days: 1 });
      const totalCount = timeline.reduce((acc, d) => acc + d.count, 0);
      expect(totalCount).toBeGreaterThanOrEqual(1);
    });

    it('uniqueDevices <= count per day', async () => {
      const timeline = await SecurityDashboardService.getSuspiciousActivityTimeline({ days: 365 });
      for (const day of timeline) {
        expect(day.uniqueDevices).toBeLessThanOrEqual(day.count);
      }
    });
  });

  describe('getRecentlyRevokedSessions', () => {
    it('returns an array', async () => {
      const rows = await SecurityDashboardService.getRecentlyRevokedSessions({ days: 365 });
      expect(Array.isArray(rows)).toBe(true);
    });

    it('includes the test revoked session', async () => {
      const rows = await SecurityDashboardService.getRecentlyRevokedSessions({ days: 365 });
      const entry = rows.find(r => r.sessionId === sessaoId);
      expect(entry).toBeDefined();
      expect(entry!.revokedReason).toBe('fingerprint_mismatch');
      expect(entry!.usuarioId).toBe(userId1);
    });

    it('respects limit', async () => {
      const rows = await SecurityDashboardService.getRecentlyRevokedSessions({ days: 365 }, 1);
      expect(rows.length).toBeLessThanOrEqual(1);
    });
  });

  describe('getActiveLockouts', () => {
    it('returns an array', async () => {
      const rows = await SecurityDashboardService.getActiveLockouts();
      expect(Array.isArray(rows)).toBe(true);
    });

    it('includes the test lockout (locked_until is in the future)', async () => {
      const rows = await SecurityDashboardService.getActiveLockouts();
      const entry = rows.find(r => r.lockoutId === lockoutId);
      expect(entry).toBeDefined();
      expect(entry!.usuarioId).toBe(userId1);
      expect(entry!.lockedUntil.getTime()).toBeGreaterThan(Date.now());
    });
  });

  describe('getActiveBlacklistedDevices', () => {
    it('returns an array', async () => {
      const rows = await SecurityDashboardService.getActiveBlacklistedDevices();
      expect(Array.isArray(rows)).toBe(true);
    });

    it('includes the test blacklisted device entry', async () => {
      const rows = await SecurityDashboardService.getActiveBlacklistedDevices();
      const entry = rows.find(r => r.entryId === blacklistedEntryId);
      expect(entry).toBeDefined();
      expect(entry!.usuarioId).toBe(userId1);
      expect(entry!.deviceDetailId).toBe(deviceId);
    });

    it('respects limit', async () => {
      const rows = await SecurityDashboardService.getActiveBlacklistedDevices(1);
      expect(rows.length).toBeLessThanOrEqual(1);
    });
  });

  describe('getUserSecurityProfile', () => {
    it('returns the correct user', async () => {
      const profile = await SecurityDashboardService.getUserSecurityProfile(userId1, 365);
      expect(profile.usuarioId).toBe(userId1);
      expect(profile.twoFactorEnabled).toBe(true);
      expect(profile.banned).toBe(false);
      expect(profile.deleted).toBe(false);
    });

    it('counts active blacklisted devices correctly', async () => {
      const profile = await SecurityDashboardService.getUserSecurityProfile(userId1, 365);
      expect(profile.activeForbiddenDevices).toBeGreaterThanOrEqual(1);
    });

    it('counts revoked sessions correctly', async () => {
      const profile = await SecurityDashboardService.getUserSecurityProfile(userId1, 365);
      expect(profile.revokedSessions).toBeGreaterThanOrEqual(1);
    });

    it('stats has the expected shape from ActivityLogService', async () => {
      const profile = await SecurityDashboardService.getUserSecurityProfile(userId1, 365);
      expect(profile.stats).toHaveProperty('loginAttempts');
      expect(profile.stats).toHaveProperty('twoFactorAttempts');
      expect(profile.stats).toHaveProperty('lockouts');
      expect(profile.stats).toHaveProperty('httpActivity');
      expect(profile.stats.loginAttempts.failedCount).toBeGreaterThanOrEqual(1);
    });

    it('throws for a non-existent user', async () => {
      await expect(
        SecurityDashboardService.getUserSecurityProfile('00000000-0000-0000-0000-000000000000', 7)
      ).rejects.toThrow();
    });
  });

  describe('getSuspiciousActivities', () => {
    it('returns an array', async () => {
      const activities = await SecurityDashboardService.getSuspiciousActivities({ days: 365 });
      expect(Array.isArray(activities)).toBe(true);
    });

    it('includes the test suspicious activity with security metadata', async () => {
      const activities = await SecurityDashboardService.getSuspiciousActivities({ days: 365 });
      const entry = activities.find(a => a.id === suspiciousId);
      expect(entry).toBeDefined();
      expect(entry!.deviceType).toBe('desktop');
    });

    it('respects the limit parameter', async () => {
      const activities = await SecurityDashboardService.getSuspiciousActivities({ days: 365 }, 1);
      expect(activities.length).toBeLessThanOrEqual(1);
    });
  });

  describe('getActivitiesWithFilters', () => {
    let logUserId: string;

    beforeAll(async () => {
      const ts = Date.now();
      const u = await prisma.usuario.create({ data: { email: `dash-log-${ts}@test.com` } });
      logUserId = u.id;

      // Log an activity that touches login_attempt (simulates a failed login)
      const attempt = await prisma.loginAttempt.create({
        data: { usuario_id: logUserId, email: u.email, success: false, failure_reason: 'Invalid password' },
      });

      const { ActivityLogService } = await import('../../src/services/security/activityLogService');
      await ActivityLogService.logActivity({
        usuarioId:     logUserId,
        httpMethod:    'POST',
        endpoint:      '/auth/login',
        statusCode:    401,
        touchedTables: [{ tableName: 'login_attempt', rowId: attempt.id, operation: 'create' }],
      });
    });

    afterAll(async () => {
      await prisma.userActivityLog.deleteMany({ where: { usuario_id: logUserId } });
      await prisma.loginAttempt.deleteMany({ where: { usuario_id: logUserId } });
      await prisma.usuario.deleteMany({ where: { id: logUserId } });
    });

    it('returns entries with tableName and tableId populated', async () => {
      const rows = await SecurityDashboardService.getActivityLogs(
        { days: 1 },
        10,
        { usuarioId: logUserId },
      );

      expect(rows.length).toBeGreaterThanOrEqual(1);
      const row = rows[0];
      expect(row).toHaveProperty('tableName');
      expect(row).toHaveProperty('tableId');
      expect(row.tableName).toBe('login_attempt');
      expect(row.statusCode).toBe(401);
    });

    it('filters by usuarioId correctly', async () => {
      const rows = await SecurityDashboardService.getActivityLogs(
        { days: 1 },
        10,
        { usuarioId: logUserId },
      );
      rows.forEach(r => expect(r.usuarioId).toBe(logUserId));
    });

    it('filters by sessaoId: only what that session did (2026-11-03)', async () => {
      const { ActivityLogService } = await import('../../src/services/security/activityLogService');
      const ts = Date.now();
      const mk = (n: number) => prisma.sessao.create({
        data: { usuario_id: logUserId, token: `dash-sess-${ts}-${n}`, expires_at: new Date(ts + 3_600_000), ip_address: '10.0.0.1' },
      });
      const sessA = await mk(1);
      const sessB = await mk(2);
      try {
        await ActivityLogService.logActivity({ usuarioId: logUserId, sessaoId: sessA.id, httpMethod: 'GET', endpoint: '/sessao-a', statusCode: 200 });
        await ActivityLogService.logActivity({ usuarioId: logUserId, sessaoId: sessB.id, httpMethod: 'GET', endpoint: '/sessao-b', statusCode: 200 });
        await ActivityLogService.logActivity({ usuarioId: logUserId, httpMethod: 'GET', endpoint: '/sem-sessao', statusCode: 200 });

        const rows = await SecurityDashboardService.getActivityLogs({ days: 1 }, 50, { sessaoId: sessA.id });
        expect(rows.length).toBe(1);
        expect(rows[0].endpoint).toBe('/sessao-a');
        expect(rows[0].sessaoId).toBe(sessA.id);

        // Without the filter the same user's rows carry their session (or null for the one logged without)
        const all = await SecurityDashboardService.getActivityLogs({ days: 1 }, 50, { usuarioId: logUserId });
        expect(all.find(r => r.endpoint === '/sessao-b')?.sessaoId).toBe(sessB.id);
        expect(all.find(r => r.endpoint === '/sem-sessao')?.sessaoId).toBeNull();
      } finally {
        await prisma.userActivityLog.deleteMany({ where: { sessao_id: { in: [sessA.id, sessB.id] } } });
        await prisma.sessao.deleteMany({ where: { id: { in: [sessA.id, sessB.id] } } });
      }
    });

    it('returns null tableName for logs with no tabela_modificada', async () => {
      const { ActivityLogService } = await import('../../src/services/security/activityLogService');
      await ActivityLogService.logActivity({
        usuarioId:  logUserId,
        httpMethod: 'GET',
        endpoint:   '/api/session',
        statusCode: 200,
      });

      const rows = await SecurityDashboardService.getActivityLogs(
        { days: 1 },
        10,
        { usuarioId: logUserId },
      );
      const noTable = rows.find(r => r.endpoint === '/api/session');
      expect(noTable).toBeDefined();
      expect(noTable!.tableName).toBeNull();
      expect(noTable!.tableId).toBeNull();
    });
  });
});
