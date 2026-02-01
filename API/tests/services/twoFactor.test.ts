import { describe, it, expect, beforeEach, afterEach } from '@jest/globals';
import { prisma } from '../../src/prismaClient';
import { TwoFactorService } from '../../src/services/twoFactorService';

describe('TwoFactorService', () => {
  let testUserId: string;
  let testEmail: string;

  beforeEach(async () => {
    testEmail = `test-2fa-${Date.now()}@example.com`;
    const user = await prisma.usuario.create({
      data: {
        email: testEmail,
        email_validado: true
      }
    });
    testUserId = user.id;
  });

  afterEach(async () => {
    await prisma.twoFactorRecovery.deleteMany({ where: { usuario_id: testUserId } });
    await prisma.twoFactorAttempt.deleteMany({ where: { usuario_id: testUserId } });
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
});
