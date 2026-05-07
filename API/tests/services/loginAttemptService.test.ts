import { describe, it, expect, beforeEach, afterEach } from '@jest/globals';
import { prisma } from '../../src/prismaClient';
import { LoginAttemptService } from '../../src/services/auth/loginAttemptService';

describe('LoginAttemptService', () => {
  let testUserId: string;
  let testDeviceId: string;

  beforeEach(async () => {
    const user = await prisma.usuario.create({
      data: {
        email: `test-login-${Date.now()}@example.com`,
        email_validado: true
      }
    });
    testUserId = user.id;

    const device = await prisma.deviceDetail.create({
      data: {
        fingerprint_hash: `test-hash-${Date.now()}`,
        device_type: 'desktop'
      }
    });
    testDeviceId = device.id;
  });

  afterEach(async () => {
    // Give fire-and-forget activity log writes a chance to settle before cleanup.
    await new Promise(r => setTimeout(r, 300));
    await prisma.userActivityLog.deleteMany({ where: { usuario_id: testUserId } });
    await prisma.loginAttempt.deleteMany({ where: { usuario_id: testUserId } });
    await prisma.usuarioLockout.deleteMany({ where: { usuario_id: testUserId } });
    await prisma.deviceDetail.delete({ where: { id: testDeviceId } });
    await prisma.usuario.delete({ where: { id: testUserId } });
  });

  describe('recordLoginAttempt', () => {
    it('should record a successful login attempt', async () => {
      const attempt = await LoginAttemptService.recordLoginAttempt({
        usuario_id: testUserId,
        email: 'test@example.com',
        success: true
      });

      expect(attempt).toBeDefined();
      expect(attempt.success).toBe(true);
      expect(attempt.usuario_id).toBe(testUserId);
      expect(attempt.failure_reason).toBeNull();
    });

    it('should record a failed login attempt with reason', async () => {
      const attempt = await LoginAttemptService.recordLoginAttempt({
        usuario_id: testUserId,
        email: 'test@example.com',
        success: false,
        failure_reason: 'invalid_password'
      });

      expect(attempt.success).toBe(false);
      expect(attempt.failure_reason).toBe('invalid_password');
    });

    it('should record attempt without device detail', async () => {
      const attempt = await LoginAttemptService.recordLoginAttempt({
        usuario_id: testUserId,
        email: 'test@example.com',
        success: false,
        failure_reason: 'account_locked'
      });

      expect(attempt).toBeDefined();
    });

    it('should return the attempt id for audit trail linkage', async () => {
      const attempt = await LoginAttemptService.recordLoginAttempt({
        usuario_id: testUserId,
        email: 'test@example.com',
        success: true
      });

      expect(attempt.id).toBeDefined();
      expect(typeof attempt.id).toBe('string');

      // Verify the attempt can be found by ID
      const found = await prisma.loginAttempt.findUnique({
        where: { id: attempt.id }
      });
      expect(found).not.toBeNull();
    });

    it('should record attempt with device_detail_id', async () => {
      const attempt = await LoginAttemptService.recordLoginAttempt({
        usuario_id: testUserId,
        email: 'test@example.com',
        success: true,
        device_detail_id: testDeviceId
      });

      expect(attempt.device_detail_id).toBe(testDeviceId);

      const found = await prisma.loginAttempt.findUnique({ where: { id: attempt.id } });
      expect(found!.device_detail_id).toBe(testDeviceId);
    });

    it('accepts logContext for failed attempts without throwing', async () => {
      await expect(
        LoginAttemptService.recordLoginAttempt({
          usuario_id: testUserId,
          email: 'test@example.com',
          success: false,
          failure_reason: 'Invalid password',
          logContext: { ipAddress: '5.6.7.8', endpoint: '/auth/login' },
        })
      ).resolves.toBeDefined();
    });

    it('does not write a user_activity_log row for successful attempts (no logContext needed)', async () => {
      // Successful logins are logged by the controller separately; logContext is
      // intentionally not passed for success=true in the service contract.
      const before = await prisma.userActivityLog.count({ where: { usuario_id: testUserId } });
      await LoginAttemptService.recordLoginAttempt({
        usuario_id: testUserId,
        email: 'test@example.com',
        success: true,
      });
      // Allow async fire-and-forget to settle
      await new Promise(r => setTimeout(r, 200));
      const after = await prisma.userActivityLog.count({ where: { usuario_id: testUserId } });
      expect(after).toBe(before); // no extra rows
    });
  });

  describe('getFailedAttemptCount', () => {
    it('should count failed attempts within time window', async () => {
      await LoginAttemptService.recordLoginAttempt({
        usuario_id: testUserId,
        email: 'test@example.com',
        success: false,
        failure_reason: 'invalid_password'
      });
      await LoginAttemptService.recordLoginAttempt({
        usuario_id: testUserId,
        email: 'test@example.com',
        success: false,
        failure_reason: 'invalid_password'
      });
      await LoginAttemptService.recordLoginAttempt({
        usuario_id: testUserId,
        email: 'test@example.com',
        success: true
      });

      const count = await LoginAttemptService.getFailedAttemptCount(
        testUserId,
        15
      );

      expect(count).toBe(2);
    });

    it('should return 0 when no failed attempts', async () => {
      await LoginAttemptService.recordLoginAttempt({
        usuario_id: testUserId,
        email: 'test@example.com',
        success: true
      });

      const count = await LoginAttemptService.getFailedAttemptCount(testUserId);

      expect(count).toBe(0);
    });

    it('should respect time window', async () => {
      const oldAttempt = await prisma.loginAttempt.create({
        data: {
          usuario_id: testUserId,
          email: 'test@example.com',
          success: false,
          failure_reason: 'old_attempt',
          attempt_time: new Date(Date.now() - 30 * 60 * 1000)
        }
      });

      const count = await LoginAttemptService.getFailedAttemptCount(
        testUserId,
        15
      );

      expect(count).toBe(0);
    });
  });

  describe('getRecentAttempts', () => {
    it('should return recent attempts with device details', async () => {
      await LoginAttemptService.recordLoginAttempt({
        usuario_id: testUserId,
        email: 'test@example.com',
        success: true
      });
      await LoginAttemptService.recordLoginAttempt({
        usuario_id: testUserId,
        email: 'test@example.com',
        success: false,
        failure_reason: 'test'
      });

      const attempts = await LoginAttemptService.getRecentAttempts(
        testUserId,
        10
      );

      expect(attempts).toHaveLength(2);
      expect(attempts[0].attempt_time).toBeDefined();
    });

    it('should limit number of results', async () => {
      for (let i = 0; i < 5; i++) {
        await LoginAttemptService.recordLoginAttempt({
          usuario_id: testUserId,
          email: 'test@example.com',
          success: i % 2 === 0
        });
      }

      const attempts = await LoginAttemptService.getRecentAttempts(
        testUserId,
        3
      );

      expect(attempts).toHaveLength(3);
    });
  });

  describe('checkLockoutStatus', () => {
    it('should return not locked when no active lockout', async () => {
      const status = await LoginAttemptService.checkLockoutStatus(testUserId);

      expect(status.isLocked).toBe(false);
      expect(status.lockoutUntil).toBeUndefined();
    });

    it('should return locked when active lockout exists', async () => {
      const lockoutUntil = new Date(Date.now() + 30 * 60 * 1000);
      await prisma.usuarioLockout.create({
        data: {
          usuario_id: testUserId,
          locked_until: lockoutUntil,
        }
      });

      const status = await LoginAttemptService.checkLockoutStatus(testUserId);

      expect(status.isLocked).toBe(true);
      expect(status.lockoutUntil).toBeDefined();
    });

    it('should return not locked when lockout has expired', async () => {
      await prisma.usuarioLockout.create({
        data: {
          usuario_id: testUserId,
          locked_until: new Date(Date.now() - 1000),
        }
      });

      const status = await LoginAttemptService.checkLockoutStatus(testUserId);

      expect(status.isLocked).toBe(false);
    });
  });

  describe('lockAccount', () => {
    it('should create a lockout record', async () => {
      const lockout = await LoginAttemptService.lockAccount(
        testUserId,
        30,
        testDeviceId
      );

      expect(lockout).toBeDefined();
      expect(lockout.usuario_id).toBe(testUserId);
      expect(lockout.device_detail_id).toBe(testDeviceId);
      expect(lockout.locked_until.getTime()).toBeGreaterThan(Date.now());
    });

    it('should lock for specified duration', async () => {
      const durationMinutes = 60;
      const lockout = await LoginAttemptService.lockAccount(
        testUserId,
        durationMinutes
      );

      const expectedTime = Date.now() + durationMinutes * 60 * 1000;
      expect(Math.abs(lockout.locked_until.getTime() - expectedTime)).toBeLessThan(5000);
    });

    it('accepts optional logContext without throwing', async () => {
      await expect(
        LoginAttemptService.lockAccount(testUserId, 5, testDeviceId, { ipAddress: '1.2.3.4' })
      ).resolves.toBeDefined();
    });
  });

  describe('unlockAccount', () => {
    it('should unlock an active lockout', async () => {
      await LoginAttemptService.lockAccount(testUserId, 30);

      await LoginAttemptService.unlockAccount(testUserId);

      const status = await LoginAttemptService.checkLockoutStatus(testUserId);
      expect(status.isLocked).toBe(false);
    });

    it('should write unlocked_at timestamp when unlocking', async () => {
      await LoginAttemptService.lockAccount(testUserId, 30);
      const before = new Date();
      await LoginAttemptService.unlockAccount(testUserId);
      const after = new Date();

      const row = await prisma.usuarioLockout.findFirst({
        where: { usuario_id: testUserId },
        orderBy: { locked_at: 'desc' },
      });
      expect(row).not.toBeNull();
      expect(row!.unlocked_at).not.toBeNull();
      expect(row!.unlocked_at!.getTime()).toBeGreaterThanOrEqual(before.getTime());
      expect(row!.unlocked_at!.getTime()).toBeLessThanOrEqual(after.getTime());
    });

    it('should write unlocked_by when a userId is supplied', async () => {
      await LoginAttemptService.lockAccount(testUserId, 30);
      await LoginAttemptService.unlockAccount(testUserId, testUserId);

      const row = await prisma.usuarioLockout.findFirst({
        where: { usuario_id: testUserId },
        orderBy: { locked_at: 'desc' },
      });
      expect(row!.unlocked_by).toBe(testUserId);
    });

    it('should handle unlocking when no lockout exists', async () => {
      await expect(
        LoginAttemptService.unlockAccount(testUserId)
      ).resolves.not.toThrow();
    });
  });

  describe('shouldLockAccount', () => {
    it('should recommend locking after threshold reached', async () => {
      for (let i = 0; i < 5; i++) {
        await LoginAttemptService.recordLoginAttempt({
          usuario_id: testUserId,
          email: 'test@example.com',
          success: false,
          failure_reason: 'invalid_password'
        });
      }

      const result = await LoginAttemptService.shouldLockAccount(
        testUserId,
        5,
        15
      );

      expect(result.shouldLock).toBe(true);
      expect(result.failedAttempts).toBe(5);
    });

    it('should not recommend locking below threshold', async () => {
      for (let i = 0; i < 3; i++) {
        await LoginAttemptService.recordLoginAttempt({
          usuario_id: testUserId,
          email: 'test@example.com',
          success: false,
          failure_reason: 'invalid_password'
        });
      }

      const result = await LoginAttemptService.shouldLockAccount(
        testUserId,
        5,
        15
      );

      expect(result.shouldLock).toBe(false);
      expect(result.failedAttempts).toBe(3);
    });

    it('should not recommend locking when already locked', async () => {
      await LoginAttemptService.lockAccount(testUserId, 30);

      const result = await LoginAttemptService.shouldLockAccount(testUserId);

      expect(result.shouldLock).toBe(false);
    });
  });

});
