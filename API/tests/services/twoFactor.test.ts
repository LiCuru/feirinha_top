import { describe, it, expect, beforeEach, afterEach } from '@jest/globals';
import { prisma } from '../../src/prismaClient';
import { TwoFactorService } from '../../src/services/twoFactorService';

describe('TwoFactorService', () => {
  let testUserId: string;
  let testEmail: string;
  let testDeviceDetailId: string | null = null;

  beforeEach(async () => {
    testEmail = `test-2fa-${Date.now()}@example.com`;
    const user = await prisma.usuario.create({
      data: {
        email: testEmail,
        email_validado: true
      }
    });
    testUserId = user.id;

    // Create a test device detail for audit trail tests
    const device = await prisma.deviceDetail.create({
      data: {
        fingerprint_hash: `test-2fa-device-${Date.now()}`,
        device_type: 'desktop',
        user_agent: 'Mozilla/5.0 (Test 2FA)'
      }
    });
    testDeviceDetailId = device.id;
  });

  afterEach(async () => {
    await prisma.twoFactorRecovery.deleteMany({ where: { usuario_id: testUserId } });
    await prisma.twoFactorAttempt.deleteMany({ where: { usuario_id: testUserId } });
    if (testDeviceDetailId) {
      await prisma.deviceDetail.delete({ where: { id: testDeviceDetailId } }).catch(() => {});
      testDeviceDetailId = null;
    }
    await prisma.usuario.delete({ where: { id: testUserId } }).catch(() => {});
  });

  describe('setupTwoFactor', () => {
    it('should generate 2FA secret and QR code URL', async () => {
      const result = await TwoFactorService.setupTwoFactor(testUserId, testEmail);

      expect(result).toBeDefined();
      expect(result.secret).toBeDefined();
      expect(result.qrCodeUrl).toBeDefined();
      expect(result.backupCodes).toBeDefined();
      expect(result.backupCodes.length).toBe(10);
      expect(result.secret.length).toBeGreaterThan(0);
      expect(result.qrCodeUrl).toContain('data:image/png');
    });

    it('should generate unique backup codes', async () => {
      const result = await TwoFactorService.setupTwoFactor(testUserId, testEmail);

      const uniqueCodes = new Set(result.backupCodes);
      expect(uniqueCodes.size).toBe(result.backupCodes.length);
    });

    it('should return attemptId for audit trail', async () => {
      const result = await TwoFactorService.setupTwoFactor(testUserId, testEmail, testDeviceDetailId ?? undefined);

      expect(result.attemptId).toBeDefined();
      expect(typeof result.attemptId).toBe('string');

      // Verify the attempt was recorded
      const attempt = await prisma.twoFactorAttempt.findUnique({
        where: { id: result.attemptId }
      });
      expect(attempt).not.toBeNull();
      expect(attempt!.attempt_type).toBe('setup');
      expect(attempt!.success).toBe(true);
      expect(attempt!.device_detail_id).toBe(testDeviceDetailId);
    });
  });

  describe('isTwoFactorEnabled', () => {
    it('should return false for user without 2FA', async () => {
      const isEnabled = await TwoFactorService.isTwoFactorEnabled(testUserId);
      expect(isEnabled).toBe(false);
    });
  });

  describe('getTwoFactorStatus', () => {
    it('should return status for user without 2FA', async () => {
      const status = await TwoFactorService.getTwoFactorStatus(testUserId);

      expect(status).toBeDefined();
      expect(status.enabled).toBe(false);
      expect(status.backupCodesRemaining).toBe(0);
    });
  });

  describe('disableTwoFactor', () => {
    it('should record a successful disable attempt with device_detail_id', async () => {
      // Setup and manually enable 2FA
      await TwoFactorService.setupTwoFactor(testUserId, testEmail, testDeviceDetailId ?? undefined);
      await prisma.usuario.update({
        where: { id: testUserId },
        data: { two_factor_enabled: true }
      });

      await TwoFactorService.disableTwoFactor(testUserId, testDeviceDetailId ?? undefined);

      // Verify 2FA is disabled
      const user = await prisma.usuario.findUnique({ where: { id: testUserId } });
      expect(user!.two_factor_enabled).toBe(false);
      expect(user!.two_factor_secret).toBeNull();
      expect(user!.two_factor_backup_codes).toBeNull();

      // Verify the disable attempt was recorded
      const attempt = await prisma.twoFactorAttempt.findFirst({
        where: {
          usuario_id: testUserId,
          attempt_type: 'disable',
          success: true
        }
      });
      expect(attempt).not.toBeNull();
      expect(attempt!.device_detail_id).toBe(testDeviceDetailId);
    });

    it('should record a successful disable attempt without device_detail_id', async () => {
      await TwoFactorService.setupTwoFactor(testUserId, testEmail);
      await prisma.usuario.update({
        where: { id: testUserId },
        data: { two_factor_enabled: true }
      });

      await TwoFactorService.disableTwoFactor(testUserId);

      const attempt = await prisma.twoFactorAttempt.findFirst({
        where: {
          usuario_id: testUserId,
          attempt_type: 'disable',
          success: true
        }
      });
      expect(attempt).not.toBeNull();
      expect(attempt!.device_detail_id).toBeNull();
    });

    it('should throw NotFoundError for non-existent user', async () => {
      const fakeUserId = '00000000-0000-0000-0000-000000000000';
      await expect(
        TwoFactorService.disableTwoFactor(fakeUserId)
      ).rejects.toThrow('Usuário não encontrado');
    });
  });

  describe('Audit Trail - Two Factor Attempts', () => {
    it('should record device_detail_id in two_factor_attempt', async () => {
      const result = await TwoFactorService.setupTwoFactor(testUserId, testEmail, testDeviceDetailId ?? undefined);

      const attempt = await prisma.twoFactorAttempt.findUnique({
        where: { id: result.attemptId }
      });

      expect(attempt).not.toBeNull();
      expect(attempt!.device_detail_id).toBe(testDeviceDetailId);
    });

    it('should record failure_reason when 2FA verification fails', async () => {
      // Setup 2FA first
      await TwoFactorService.setupTwoFactor(testUserId, testEmail, testDeviceDetailId ?? undefined);

      // Try to verify with invalid code (this will fail)
      try {
        await TwoFactorService.verifyAndEnableTwoFactor({
          usuarioId: testUserId,
          token: '000000', // Invalid code
          deviceDetailId: testDeviceDetailId ?? undefined
        });
      } catch (error) {
        // Expected to fail
      }

      // Find the failed attempt
      const failedAttempt = await prisma.twoFactorAttempt.findFirst({
        where: {
          usuario_id: testUserId,
          attempt_type: 'verify',
          success: false
        },
        orderBy: { created_at: 'desc' }
      });

      expect(failedAttempt).not.toBeNull();
      expect(failedAttempt!.failure_reason).toBeDefined();
      expect(failedAttempt!.failure_reason).toBe('Invalid TOTP token');
    });
  });
});
