import { describe, it, expect, beforeEach, afterEach, beforeAll, afterAll } from '@jest/globals';
import { prisma } from '../../src/prismaClient';
import DeviceSecurityService from '../../src/services/deviceSecurityService';

describe('DeviceSecurityService', () => {
  let testUserId: string;
  let testUserId2: string;
  let testDeviceId: string;
  let testDeviceId2: string;
  let testSessaoId: string;
  let testLoginAttemptId: string;

  beforeAll(async () => {
    const user1 = await prisma.usuario.create({
      data: { email: `devsec-user1-${Date.now()}@example.com`, banned: false },
    });
    testUserId = user1.id;

    const user2 = await prisma.usuario.create({
      data: { email: `devsec-user2-${Date.now()}@example.com`, banned: false },
    });
    testUserId2 = user2.id;

    const device1 = await prisma.deviceDetail.create({
      data: { fingerprint_hash: `fp-devsec-1-${Date.now()}`, device_type: 'desktop' },
    });
    testDeviceId = device1.id;

    const device2 = await prisma.deviceDetail.create({
      data: { fingerprint_hash: `fp-devsec-2-${Date.now()}`, device_type: 'mobile' },
    });
    testDeviceId2 = device2.id;

    const sessao = await prisma.sessao.create({
      data: {
        usuario_id: testUserId,
        token: `test-token-devsec-${Date.now()}`,
        expires_at: new Date(Date.now() + 24 * 60 * 60 * 1000),
        device_detail_id: testDeviceId,
      },
    });
    testSessaoId = sessao.id;

    const loginAttempt = await prisma.loginAttempt.create({
      data: {
        usuario_id: testUserId,
        device_detail_id: testDeviceId,
        email: user1.email,
        success: false,
        failure_reason: 'wrong_password',
      },
    });
    testLoginAttemptId = loginAttempt.id;
  });

  afterAll(async () => {
    await prisma.suspiciousDeviceActivity.deleteMany({
      where: { device_detail_id: { in: [testDeviceId, testDeviceId2] } },
    });
    await prisma.usuarioForbiddenDevice.deleteMany({
      where: { device_detail_id: { in: [testDeviceId, testDeviceId2] } },
    });
    await prisma.loginAttempt.deleteMany({
      where: { id: testLoginAttemptId },
    });
    await prisma.sessao.deleteMany({
      where: { id: testSessaoId },
    });
    await prisma.deviceDetail.deleteMany({
      where: { id: { in: [testDeviceId, testDeviceId2] } },
    });
    await prisma.usuario.deleteMany({
      where: { id: { in: [testUserId, testUserId2] } },
    });
  });

  afterEach(async () => {
    await prisma.suspiciousDeviceActivity.deleteMany({
      where: { device_detail_id: { in: [testDeviceId, testDeviceId2] } },
    });
    await prisma.usuarioForbiddenDevice.deleteMany({
      where: { device_detail_id: { in: [testDeviceId, testDeviceId2] } },
    });
  });

  // ─── Blacklist ──────────────────────────────────────────────────────────────

  describe('blacklistDevice', () => {
    it('should create a new blacklist record', async () => {
      const record = await DeviceSecurityService.forbidDevice({
        usuarioId: testUserId,
        deviceDetailId: testDeviceId,
      });

      expect(record).toBeDefined();
      expect(record.usuario_id).toBe(testUserId);
      expect(record.device_detail_id).toBe(testDeviceId);
      expect(record.unforbidden).toBe(false);
      expect(record.unforbidden_by).toBeNull();
      expect(record.timestamp).toBeInstanceOf(Date);
    });

    it('should always create a new record — including when an active one already exists', async () => {
      const first = await DeviceSecurityService.forbidDevice({
        usuarioId: testUserId,
        deviceDetailId: testDeviceId,
      });
      const second = await DeviceSecurityService.forbidDevice({
        usuarioId: testUserId,
        deviceDetailId: testDeviceId,
      });

      expect(first.id).not.toBe(second.id);

      const count = await prisma.usuarioForbiddenDevice.count({
        where: { usuario_id: testUserId, device_detail_id: testDeviceId },
      });
      expect(count).toBe(2);
    });

    it('should create a new record even after a soft-deleted entry exists', async () => {
      await DeviceSecurityService.forbidDevice({
        usuarioId: testUserId,
        deviceDetailId: testDeviceId,
      });
      await DeviceSecurityService.unforbidDevice({
        usuarioId: testUserId,
        deviceDetailId: testDeviceId,
        unforbiddenBy: testUserId2,
      });

      const newRecord = await DeviceSecurityService.forbidDevice({
        usuarioId: testUserId,
        deviceDetailId: testDeviceId,
      });

      expect(newRecord.unforbidden).toBe(false);

      const total = await prisma.usuarioForbiddenDevice.count({
        where: { usuario_id: testUserId, device_detail_id: testDeviceId },
      });
      expect(total).toBe(2);
    });

    it('should allow different users to blacklist the same device independently', async () => {
      await DeviceSecurityService.forbidDevice({
        usuarioId: testUserId,
        deviceDetailId: testDeviceId,
      });
      await DeviceSecurityService.forbidDevice({
        usuarioId: testUserId2,
        deviceDetailId: testDeviceId,
      });

      const count = await prisma.usuarioForbiddenDevice.count({
        where: { device_detail_id: testDeviceId, unforbidden: false },
      });
      expect(count).toBe(2);
    });
  });

  describe('isDeviceBlacklisted', () => {
    it('should return true for an actively blacklisted device', async () => {
      await DeviceSecurityService.forbidDevice({
        usuarioId: testUserId,
        deviceDetailId: testDeviceId,
      });

      const result = await DeviceSecurityService.isDeviceForbidden(testUserId, testDeviceId);
      expect(result).toBe(true);
    });

    it('should return false for a device that was never blacklisted', async () => {
      const result = await DeviceSecurityService.isDeviceForbidden(testUserId, testDeviceId);
      expect(result).toBe(false);
    });

    it('should return false when all records for the pair are soft-deleted', async () => {
      await DeviceSecurityService.forbidDevice({
        usuarioId: testUserId,
        deviceDetailId: testDeviceId,
      });
      await DeviceSecurityService.unforbidDevice({
        usuarioId: testUserId,
        deviceDetailId: testDeviceId,
        unforbiddenBy: testUserId2,
      });

      const result = await DeviceSecurityService.isDeviceForbidden(testUserId, testDeviceId);
      expect(result).toBe(false);
    });

    it('should return true when at least one active record exists among soft-deleted ones', async () => {
      await DeviceSecurityService.forbidDevice({
        usuarioId: testUserId,
        deviceDetailId: testDeviceId,
      });
      await DeviceSecurityService.unforbidDevice({
        usuarioId: testUserId,
        deviceDetailId: testDeviceId,
        unforbiddenBy: testUserId2,
      });
      await DeviceSecurityService.forbidDevice({
        usuarioId: testUserId,
        deviceDetailId: testDeviceId,
      });

      const result = await DeviceSecurityService.isDeviceForbidden(testUserId, testDeviceId);
      expect(result).toBe(true);
    });

    it('should be scoped to the user — other user blacklisting should not affect result', async () => {
      await DeviceSecurityService.forbidDevice({
        usuarioId: testUserId2,
        deviceDetailId: testDeviceId,
      });

      const result = await DeviceSecurityService.isDeviceForbidden(testUserId, testDeviceId);
      expect(result).toBe(false);
    });
  });

  describe('removeFromBlacklist', () => {
    it('should soft-delete a blacklist entry and record who unblacklisted it', async () => {
      await DeviceSecurityService.forbidDevice({
        usuarioId: testUserId,
        deviceDetailId: testDeviceId,
      });

      await DeviceSecurityService.unforbidDevice({
        usuarioId: testUserId,
        deviceDetailId: testDeviceId,
        unforbiddenBy: testUserId2,
      });

      const record = await prisma.usuarioForbiddenDevice.findFirst({
        where: { usuario_id: testUserId, device_detail_id: testDeviceId },
      });
      expect(record).toBeDefined();
      expect(record!.unforbidden).toBe(true);
      expect(record!.unforbidden_by).toBe(testUserId2);
    });

    it('should not hard-delete the row — it must remain in the DB', async () => {
      await DeviceSecurityService.forbidDevice({
        usuarioId: testUserId,
        deviceDetailId: testDeviceId,
      });
      await DeviceSecurityService.unforbidDevice({
        usuarioId: testUserId,
        deviceDetailId: testDeviceId,
        unforbiddenBy: testUserId2,
      });

      const count = await prisma.usuarioForbiddenDevice.count({
        where: { usuario_id: testUserId, device_detail_id: testDeviceId },
      });
      expect(count).toBe(1);
    });

    it('should not affect other users blacklists when removing', async () => {
      await DeviceSecurityService.forbidDevice({
        usuarioId: testUserId,
        deviceDetailId: testDeviceId,
      });
      await DeviceSecurityService.forbidDevice({
        usuarioId: testUserId2,
        deviceDetailId: testDeviceId,
      });

      await DeviceSecurityService.unforbidDevice({
        usuarioId: testUserId,
        deviceDetailId: testDeviceId,
        unforbiddenBy: testUserId2,
      });

      const stillBlacklisted = await DeviceSecurityService.isDeviceForbidden(
        testUserId2,
        testDeviceId
      );
      expect(stillBlacklisted).toBe(true);
    });

    it('should be a no-op when device is not actively blacklisted', async () => {
      await expect(
        DeviceSecurityService.unforbidDevice({
          usuarioId: testUserId,
          deviceDetailId: testDeviceId,
          unforbiddenBy: testUserId2,
        })
      ).resolves.not.toThrow();
    });
  });

  describe('getBlacklistedDevicesByUser', () => {
    it('should return only active blacklist entries with device details', async () => {
      await DeviceSecurityService.forbidDevice({
        usuarioId: testUserId,
        deviceDetailId: testDeviceId,
      });
      await DeviceSecurityService.forbidDevice({
        usuarioId: testUserId,
        deviceDetailId: testDeviceId2,
      });
      await DeviceSecurityService.unforbidDevice({
        usuarioId: testUserId,
        deviceDetailId: testDeviceId2,
        unforbiddenBy: testUserId2,
      });

      const records = await DeviceSecurityService.getForbiddenDevicesByUser(testUserId);

      expect(records).toHaveLength(1);
      expect(records[0].device_detail_id).toBe(testDeviceId);
      expect(records[0].device_detail).toBeDefined();
    });

    it('should return empty array when user has no active blacklisted devices', async () => {
      const records = await DeviceSecurityService.getForbiddenDevicesByUser(testUserId);
      expect(records).toHaveLength(0);
    });
  });

  describe('getUsersWhoBlacklistedDevice', () => {
    it('should return only users with active blacklist entries', async () => {
      await DeviceSecurityService.forbidDevice({
        usuarioId: testUserId,
        deviceDetailId: testDeviceId,
      });
      await DeviceSecurityService.forbidDevice({
        usuarioId: testUserId2,
        deviceDetailId: testDeviceId,
      });
      await DeviceSecurityService.unforbidDevice({
        usuarioId: testUserId2,
        deviceDetailId: testDeviceId,
        unforbiddenBy: testUserId,
      });

      const records = await DeviceSecurityService.getUsersWhoForbiddenDevice(testDeviceId);

      expect(records).toHaveLength(1);
      expect(records[0].usuario.id).toBe(testUserId);
    });

    it('should return empty array when no user actively blacklisted the device', async () => {
      const records = await DeviceSecurityService.getUsersWhoForbiddenDevice(testDeviceId);
      expect(records).toHaveLength(0);
    });
  });

  describe('removeDeviceFromAllBlacklists', () => {
    it('should soft-delete all active entries for a device and return count', async () => {
      await DeviceSecurityService.forbidDevice({
        usuarioId: testUserId,
        deviceDetailId: testDeviceId,
      });
      await DeviceSecurityService.forbidDevice({
        usuarioId: testUserId2,
        deviceDetailId: testDeviceId,
      });

      const count = await DeviceSecurityService.unforbidDeviceForAllUsers(
        testDeviceId,
        testUserId
      );

      expect(count).toBe(2);

      const remaining = await prisma.usuarioForbiddenDevice.count({
        where: { device_detail_id: testDeviceId, unforbidden: false },
      });
      expect(remaining).toBe(0);

      const total = await prisma.usuarioForbiddenDevice.count({
        where: { device_detail_id: testDeviceId },
      });
      expect(total).toBe(2);
    });

    it('should return 0 when there are no active blacklist entries', async () => {
      const count = await DeviceSecurityService.unforbidDeviceForAllUsers(
        testDeviceId,
        testUserId
      );
      expect(count).toBe(0);
    });
  });

  // ─── Suspicious Activity ───────────────────────────────────────────────────

  describe('recordSuspiciousActivity', () => {
    it('should record a suspicious activity linked to a session', async () => {
      const record = await DeviceSecurityService.recordSuspiciousActivity({
        deviceDetailId: testDeviceId,
        sessaoId: testSessaoId,
      });

      expect(record).toBeDefined();
      expect(record.device_detail_id).toBe(testDeviceId);
      expect(record.sessao_id).toBe(testSessaoId);
      expect(record.login_attempt_id).toBeNull();
      expect(record.created_at).toBeInstanceOf(Date);
    });

    it('should record a suspicious activity linked to a login attempt', async () => {
      const record = await DeviceSecurityService.recordSuspiciousActivity({
        deviceDetailId: testDeviceId,
        loginAttemptId: testLoginAttemptId,
      });

      expect(record.login_attempt_id).toBe(testLoginAttemptId);
      expect(record.sessao_id).toBeNull();
    });

    it('should record a suspicious activity linked to multiple events', async () => {
      const record = await DeviceSecurityService.recordSuspiciousActivity({
        deviceDetailId: testDeviceId,
        sessaoId: testSessaoId,
        loginAttemptId: testLoginAttemptId,
      });

      expect(record.sessao_id).toBe(testSessaoId);
      expect(record.login_attempt_id).toBe(testLoginAttemptId);
    });

    it('should record with risk score and reason when provided', async () => {
      const record = await DeviceSecurityService.recordSuspiciousActivity({
        deviceDetailId: testDeviceId,
        loginAttemptId: testLoginAttemptId,
        riskScore: 8,
        reason: 'brute_force_attack',
        autoActionTaken: 'device_blacklisted',
      });

      expect(record.risk_score).toBe(8);
      expect(record.reason).toBe('brute_force_attack');
      expect(record.auto_action_taken).toBe('device_blacklisted');
      expect(record.reviewed_by).toBeNull();
      expect(record.reviewed_at).toBeNull();
    });

    it('should record admin review information when provided', async () => {
      const reviewedAt = new Date();
      const record = await DeviceSecurityService.recordSuspiciousActivity({
        deviceDetailId: testDeviceId,
        sessaoId: testSessaoId,
        riskScore: 9,
        reason: 'session_hijacking_detected',
        autoActionTaken: 'session_revoked',
        reviewedBy: testUserId,
        reviewedAt: reviewedAt,
      });

      expect(record.risk_score).toBe(9);
      expect(record.reason).toBe('session_hijacking_detected');
      expect(record.auto_action_taken).toBe('session_revoked');
      expect(record.reviewed_by).toBe(testUserId);
      expect(record.reviewed_at).toBeInstanceOf(Date);
    });

    it('should allow null/undefined for optional security fields', async () => {
      const record = await DeviceSecurityService.recordSuspiciousActivity({
        deviceDetailId: testDeviceId,
        loginAttemptId: testLoginAttemptId,
      });

      expect(record.risk_score).toBeNull();
      expect(record.reason).toBeNull();
      expect(record.auto_action_taken).toBeNull();
      expect(record.reviewed_by).toBeNull();
      expect(record.reviewed_at).toBeNull();
    });

    it('should throw when no FK link is provided', async () => {
      await expect(
        DeviceSecurityService.recordSuspiciousActivity({
          deviceDetailId: testDeviceId,
        })
      ).rejects.toThrow(
        'At least one of sessaoId, loginAttemptId, twoFactorAttemptId, ' +
        'passwordResetAttemptId, or forbiddenUserActivityLogId must be provided'
      );
    });

    it('should allow multiple records for the same device', async () => {
      await DeviceSecurityService.recordSuspiciousActivity({
        deviceDetailId: testDeviceId,
        sessaoId: testSessaoId,
      });
      await DeviceSecurityService.recordSuspiciousActivity({
        deviceDetailId: testDeviceId,
        loginAttemptId: testLoginAttemptId,
      });

      const records = await prisma.suspiciousDeviceActivity.findMany({
        where: { device_detail_id: testDeviceId },
      });
      expect(records).toHaveLength(2);
    });
  });

  describe('getSuspiciousActivitiesByDevice', () => {
    beforeEach(async () => {
      await DeviceSecurityService.recordSuspiciousActivity({
        deviceDetailId: testDeviceId,
        sessaoId: testSessaoId,
      });
      await DeviceSecurityService.recordSuspiciousActivity({
        deviceDetailId: testDeviceId,
        loginAttemptId: testLoginAttemptId,
      });
      await DeviceSecurityService.recordSuspiciousActivity({
        deviceDetailId: testDeviceId,
        sessaoId: testSessaoId,
        loginAttemptId: testLoginAttemptId,
      });
    });

    it('should return all activities for a device ordered newest first', async () => {
      const records = await DeviceSecurityService.getSuspiciousActivitiesByDevice(testDeviceId);

      expect(records).toHaveLength(3);
      records.forEach(r => expect(r.device_detail_id).toBe(testDeviceId));

      for (let i = 0; i < records.length - 1; i++) {
        expect(records[i].created_at.getTime()).toBeGreaterThanOrEqual(
          records[i + 1].created_at.getTime()
        );
      }
    });

    it('should include device_detail on every record', async () => {
      const records = await DeviceSecurityService.getSuspiciousActivitiesByDevice(testDeviceId);

      records.forEach(r => {
        expect(r.device_detail).toBeDefined();
        expect(r.device_detail.id).toBe(testDeviceId);
      });
    });

    it('should include linked sessao when set', async () => {
      const records = await DeviceSecurityService.getSuspiciousActivitiesByDevice(testDeviceId);

      const withSessao = records.filter(r => r.sessao_id !== null);
      expect(withSessao.length).toBeGreaterThanOrEqual(1);
      withSessao.forEach(r => {
        expect(r.sessao).toBeDefined();
        expect(r.sessao!.id).toBe(testSessaoId);
      });
    });

    it('should include linked login_attempt when set', async () => {
      const records = await DeviceSecurityService.getSuspiciousActivitiesByDevice(testDeviceId);

      const withLogin = records.filter(r => r.login_attempt_id !== null);
      expect(withLogin.length).toBeGreaterThanOrEqual(1);
      withLogin.forEach(r => {
        expect(r.login_attempt).toBeDefined();
        expect(r.login_attempt!.id).toBe(testLoginAttemptId);
        expect(r.login_attempt!.success).toBe(false);
        expect(r.login_attempt!.failure_reason).toBe('wrong_password');
      });
    });

    it('should return null for unset FK relations', async () => {
      const records = await DeviceSecurityService.getSuspiciousActivitiesByDevice(testDeviceId);

      // The first record links only sessaoId — no login/2fa/passwordReset/forbidden
      const sessaoOnly = records.find(r => r.sessao_id !== null && r.login_attempt_id === null);
      expect(sessaoOnly).toBeDefined();
      expect(sessaoOnly!.login_attempt).toBeNull();
      expect(sessaoOnly!.two_factor_attempt).toBeNull();
      expect(sessaoOnly!.password_reset_attempt).toBeNull();
      expect(sessaoOnly!.forbidden_activity_log).toBeNull();
    });

    it('should respect limit and offset', async () => {
      const page1 = await DeviceSecurityService.getSuspiciousActivitiesByDevice(testDeviceId, 2, 0);
      const page2 = await DeviceSecurityService.getSuspiciousActivitiesByDevice(testDeviceId, 2, 2);

      expect(page1).toHaveLength(2);
      expect(page2).toHaveLength(1);
      expect(page1[0].id).not.toBe(page2[0].id);
    });

    it('should return empty array for device with no activity', async () => {
      const records = await DeviceSecurityService.getSuspiciousActivitiesByDevice(testDeviceId2);
      expect(records).toHaveLength(0);
    });
  });

  describe('getSuspiciousActivitiesBySessao', () => {
    it('should return activities linked to a specific session', async () => {
      await DeviceSecurityService.recordSuspiciousActivity({
        deviceDetailId: testDeviceId,
        sessaoId: testSessaoId,
      });
      await DeviceSecurityService.recordSuspiciousActivity({
        deviceDetailId: testDeviceId,
        loginAttemptId: testLoginAttemptId,
      });

      const records = await DeviceSecurityService.getSuspiciousActivitiesBySessao(testSessaoId);

      expect(records).toHaveLength(1);
      expect(records[0].sessao_id).toBe(testSessaoId);
      expect(records[0].device_detail).toBeDefined();
    });

    it('should return empty array for session with no suspicious activity', async () => {
      const fakeSessionId = '00000000-0000-0000-0000-000000000001';
      const records = await DeviceSecurityService.getSuspiciousActivitiesBySessao(fakeSessionId);
      expect(records).toHaveLength(0);
    });
  });

  describe('getSuspiciousActivitiesByLoginAttempt', () => {
    it('should return activities linked to a specific login attempt', async () => {
      await DeviceSecurityService.recordSuspiciousActivity({
        deviceDetailId: testDeviceId,
        loginAttemptId: testLoginAttemptId,
      });
      await DeviceSecurityService.recordSuspiciousActivity({
        deviceDetailId: testDeviceId,
        sessaoId: testSessaoId,
      });

      const records = await DeviceSecurityService.getSuspiciousActivitiesByLoginAttempt(
        testLoginAttemptId
      );

      expect(records).toHaveLength(1);
      expect(records[0].login_attempt_id).toBe(testLoginAttemptId);
      expect(records[0].device_detail).toBeDefined();
    });
  });

  describe('getDeviceSuspiciousEventCount', () => {
    it('should return 0 for a device with no suspicious activity', async () => {
      const count = await DeviceSecurityService.getDeviceSuspiciousEventCount(testDeviceId);
      expect(count).toBe(0);
    });

    it('should return the correct count of suspicious events', async () => {
      await DeviceSecurityService.recordSuspiciousActivity({
        deviceDetailId: testDeviceId,
        sessaoId: testSessaoId,
      });
      await DeviceSecurityService.recordSuspiciousActivity({
        deviceDetailId: testDeviceId,
        loginAttemptId: testLoginAttemptId,
      });

      const count = await DeviceSecurityService.getDeviceSuspiciousEventCount(testDeviceId);
      expect(count).toBe(2);
    });
  });

  describe('cleanupOldSuspiciousActivity', () => {
    it('should return 0 when there are no old records to delete', async () => {
      await DeviceSecurityService.recordSuspiciousActivity({
        deviceDetailId: testDeviceId,
        sessaoId: testSessaoId,
      });

      const deleted = await DeviceSecurityService.cleanupOldSuspiciousActivity(90);
      expect(deleted).toBe(0);
    });

    it('should not delete recent records', async () => {
      await DeviceSecurityService.recordSuspiciousActivity({
        deviceDetailId: testDeviceId,
        sessaoId: testSessaoId,
      });

      await DeviceSecurityService.cleanupOldSuspiciousActivity(90);

      const remaining = await prisma.suspiciousDeviceActivity.count({
        where: { device_detail_id: testDeviceId },
      });
      expect(remaining).toBe(1);
    });
  });
});
