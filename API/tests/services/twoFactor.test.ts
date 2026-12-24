import { describe, it, expect, beforeEach, afterEach } from '@jest/globals';
import { prisma } from '../../src/prismaClient';
import { TwoFactorService } from '../../src/services/auth/twoFactorService';
import bcrypt from 'bcrypt';
import { setTwoFactorEnabled, getTwoFactorEnabled } from '../../src/services/auth/twoFactorHistoryService';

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
      await setTwoFactorEnabled(testUserId, true, testUserId);

      await TwoFactorService.disableTwoFactor(testUserId, testDeviceDetailId ?? undefined);

      // Verify 2FA is disabled
      const twoFactorEnabled = await getTwoFactorEnabled(testUserId);
      expect(twoFactorEnabled).toBe(false);
      const user = await prisma.usuario.findUnique({ where: { id: testUserId } });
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
      await setTwoFactorEnabled(testUserId, true, testUserId);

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

  describe('requestTwoFactorRecovery', () => {
    it('should silently succeed for non-existent email (no enumeration)', async () => {
      // Should not throw even when the email doesn't exist
      await expect(
        TwoFactorService.requestTwoFactorRecovery('nobody@example.com')
      ).resolves.toBeUndefined();
    });

    it('should silently succeed when user does not have 2FA enabled', async () => {
      await expect(
        TwoFactorService.requestTwoFactorRecovery(testEmail)
      ).resolves.toBeUndefined();

      // No recovery record should be created
      const records = await prisma.twoFactorRecovery.findMany({ where: { usuario_id: testUserId } });
      expect(records).toHaveLength(0);
    });

    it('should create a pending recovery record when 2FA is enabled', async () => {
      await setTwoFactorEnabled(testUserId, true, testUserId);
      await prisma.usuario.update({
        where: { id: testUserId },
        data: { two_factor_secret: 'FAKESECRET' }
      });

      await TwoFactorService.requestTwoFactorRecovery(testEmail);

      const record = await prisma.twoFactorRecovery.findFirst({ where: { usuario_id: testUserId } });
      expect(record).not.toBeNull();
      expect(record!.status).toBe('pending');
      expect(record!.expires_at.getTime()).toBeGreaterThan(Date.now());
      expect(record!.token_hash).not.toBe(''); // stored as hash, never plain
    });

    it('should log a recovery_request attempt', async () => {
      await setTwoFactorEnabled(testUserId, true, testUserId);
      await prisma.usuario.update({
        where: { id: testUserId },
        data: { two_factor_secret: 'FAKESECRET' }
      });

      await TwoFactorService.requestTwoFactorRecovery(testEmail);

      const attempt = await prisma.twoFactorAttempt.findFirst({
        where: { usuario_id: testUserId, attempt_type: 'recovery_request' }
      });
      expect(attempt).not.toBeNull();
      expect(attempt!.success).toBe(true);
    });

    it('should expire existing pending records before creating a new one', async () => {
      await setTwoFactorEnabled(testUserId, true, testUserId);
      await prisma.usuario.update({
        where: { id: testUserId },
        data: { two_factor_secret: 'FAKESECRET' }
      });

      // First request
      await TwoFactorService.requestTwoFactorRecovery(testEmail);
      // Second request — should expire the first
      await TwoFactorService.requestTwoFactorRecovery(testEmail);

      const records = await prisma.twoFactorRecovery.findMany({ where: { usuario_id: testUserId } });
      expect(records).toHaveLength(2);

      const statuses = records.map(r => r.status).sort();
      expect(statuses).toEqual(['expired', 'pending']);
    });
  });

  describe('verifyTwoFactorRecovery', () => {
    const testPassword = 'TestPass123@';

    beforeEach(async () => {
      // Give the user a password and enable 2FA
      const hash = await bcrypt.hash(testPassword, 10);
      await prisma.usuarioPassword.create({
        data: { usuario_id: testUserId, senha_hash: hash, created_by: testUserId }
      });
      await setTwoFactorEnabled(testUserId, true, testUserId);
      await prisma.usuario.update({
        where: { id: testUserId },
        data: {
          two_factor_secret:  'FAKESECRET',
          two_factor_backup_codes: '["hash1","hash2"]',
        }
      });
    });

    afterEach(async () => {
      await prisma.usuarioPassword.deleteMany({ where: { usuario_id: testUserId } });
    });

    /** Helper: plant a known plain token as a bcrypt-hashed pending recovery record. */
    // Desde 2026-12-21 (A07-3) o link leva `<id da linha>.<segredo>`.
    let ultimoRegistroId = '';
    const linkDe = (segredo: string) => `${ultimoRegistroId}.${segredo}`;
    async function plantRecovery(plainToken: string, expiresInMs = 60 * 60 * 1000) {
      const tokenHash = await bcrypt.hash(plainToken, 10);
      const r = await prisma.twoFactorRecovery.create({
        data: {
          usuario_id: testUserId,
          token_hash:  tokenHash,
          status:      'pending',
          expires_at:  new Date(Date.now() + expiresInMs),
        }
      });
      ultimoRegistroId = r.id;
      return r;
    }

    it('should reject an invalid token', async () => {
      await plantRecovery('VALIDTOKEN');
      await expect(
        TwoFactorService.verifyTwoFactorRecovery(linkDe('WRONGTOKEN'), testPassword)
      ).rejects.toThrow('Token de recuperação inválido ou expirado');
    });

    it('should reject an expired token', async () => {
      await plantRecovery('EXPIREDTOKEN', -1000); // already in the past
      await expect(
        TwoFactorService.verifyTwoFactorRecovery(linkDe('EXPIREDTOKEN'), testPassword)
      ).rejects.toThrow('Token de recuperação inválido ou expirado');
    });

    it('should reject a wrong password', async () => {
      await plantRecovery('MYTOKEN');
      await expect(
        TwoFactorService.verifyTwoFactorRecovery(linkDe('MYTOKEN'), 'WrongPassword!')
      ).rejects.toThrow('Senha incorreta');

      // Failure attempt should be logged
      const attempt = await prisma.twoFactorAttempt.findFirst({
        where: { usuario_id: testUserId, attempt_type: 'recovery_verify', success: false }
      });
      expect(attempt).not.toBeNull();
      expect(attempt!.failure_reason).toBe('Invalid password');
    });

    it('should disable 2FA on successful recovery', async () => {
      await plantRecovery('GOODTOKEN');
      const result = await TwoFactorService.verifyTwoFactorRecovery(linkDe('GOODTOKEN'), testPassword);

      expect(result.success).toBe(true);

      const twoFactorEnabled = await getTwoFactorEnabled(testUserId);
      expect(twoFactorEnabled).toBe(false);
      const user = await prisma.usuario.findUnique({ where: { id: testUserId } });
      expect(user!.two_factor_secret).toBeNull();
      expect(user!.two_factor_backup_codes).toBeNull();
      expect(user!.two_factor_used_backup_codes).toBeNull();
    });

    it('should mark the recovery record as completed', async () => {
      const record = await plantRecovery('MYTOKEN2');
      await TwoFactorService.verifyTwoFactorRecovery(linkDe('MYTOKEN2'), testPassword);

      const updated = await prisma.twoFactorRecovery.findUnique({ where: { id: record.id } });
      expect(updated!.status).toBe('completed');
      expect(updated!.completed_at).not.toBeNull();
    });

    it('should revoke all active sessions on recovery', async () => {
      // Create a dummy session for the test user
      const session = await prisma.sessao.create({
        data: {
          usuario_id: testUserId,
          token:      `dummy-recovery-token-${Date.now()}`,
          expires_at: new Date(Date.now() + 60 * 60 * 1000),
          revoked:    false,
        }
      });

      await plantRecovery('REVOKETOKEN');
      await TwoFactorService.verifyTwoFactorRecovery(linkDe('REVOKETOKEN'), testPassword);

      const updatedSession = await prisma.sessao.findUnique({ where: { id: session.id } });
      expect(updatedSession!.revoked).toBe(true);
      expect(updatedSession!.revoked_reason).toBe('2fa_recovery');

      // Cleanup
      await prisma.sessao.delete({ where: { id: session.id } }).catch(() => {});
    });

    it('should log a successful recovery_verify attempt', async () => {
      await plantRecovery('LOGTOKEN');
      await TwoFactorService.verifyTwoFactorRecovery(linkDe('LOGTOKEN'), testPassword);

      const attempt = await prisma.twoFactorAttempt.findFirst({
        where: { usuario_id: testUserId, attempt_type: 'recovery_verify', success: true }
      });
      expect(attempt).not.toBeNull();
    });

    it('should not allow token reuse (already completed)', async () => {
      await plantRecovery('ONCETOKEN');
      await TwoFactorService.verifyTwoFactorRecovery(linkDe('ONCETOKEN'), testPassword);

      // Re-enable 2FA so the service doesn't bail out for a different reason
      await setTwoFactorEnabled(testUserId, true, testUserId);
      await prisma.usuario.update({
        where: { id: testUserId },
        data: { two_factor_secret: 'FAKESECRET' }
      });

      await expect(
        TwoFactorService.verifyTwoFactorRecovery(linkDe('ONCETOKEN'), testPassword)
      ).rejects.toThrow('Token de recuperação inválido ou expirado');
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
