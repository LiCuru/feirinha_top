import { describe, it, expect, beforeEach, afterEach } from '@jest/globals';
import { prisma } from '../../src/prismaClient';
import { SecureSessionService } from '../../src/services/sessionServiceSecure';

const DESKTOP_UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36';
const MOBILE_UA  = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1';

const desktopDevice = {
  ip: '192.168.1.100',
  userAgent: DESKTOP_UA,
  deviceType: 'desktop' as const,
  screenResolution: '1920x1080',
  screenColorDepth: 24,
  pixelRatio: 1
};

const mobileDevice = {
  ip: '10.0.0.1',
  userAgent: MOBILE_UA,
  deviceType: 'mobile' as const,
  screenResolution: '390x844',
  screenColorDepth: 32,
  pixelRatio: 3
};

describe('SecureSessionService', () => {
  let testUserId: string;
  let testSessionToken: string;
  let testLoginAttemptId: string | null = null;

  beforeEach(async () => {
    const user = await prisma.usuario.create({
      data: {
        email: `test-session-${Date.now()}@example.com`,
        email_validado: true
      }
    });
    testUserId = user.id;
  });

  afterEach(async () => {
    if (testSessionToken) {
      await SecureSessionService.deleteSession(testSessionToken).catch(() => {});
    }
    await prisma.sessaoDetail.deleteMany({ where: { usuario_id: testUserId } });
    await prisma.sessao.deleteMany({ where: { usuario_id: testUserId } });
    if (testLoginAttemptId) {
      await prisma.loginAttempt.deleteMany({ where: { id: testLoginAttemptId } }).catch(() => {});
      testLoginAttemptId = null;
    }
    await prisma.loginAttempt.deleteMany({ where: { usuario_id: testUserId } }).catch(() => {});
    await prisma.usuario.delete({ where: { id: testUserId } }).catch(() => {});
  });

  describe('createSession', () => {
    it('should create a new session with token', async () => {
      const result = await SecureSessionService.createSession(testUserId, desktopDevice);

      testSessionToken = result.sessionToken;

      expect(result).toBeDefined();
      expect(result.sessionToken).toBeDefined();
      expect(result.sessionId).toBeDefined();
      expect(typeof result.sessionToken).toBe('string');
      expect(result.sessionToken.length).toBeGreaterThan(0);
    });

    it('should create a session immediately revoked when userAgent is missing', async () => {
      const result = await SecureSessionService.createSession(testUserId, { ip: '192.168.1.100', deviceType: 'desktop' });

      // Token is issued but the session is revoked straight away — it cannot be used
      const session = await prisma.sessao.findUnique({ where: { id: result.sessionId } });
      expect(session).not.toBeNull();
      expect(session!.revoked).toBe(true);

      // Cleanup
      await prisma.sessaoDetail.deleteMany({ where: { sessao_id: result.sessionId } });
      await prisma.sessao.delete({ where: { id: result.sessionId } });
    });
  });

  describe('validateSession', () => {
    it('should accept the exact same device used at creation (desktop)', async () => {
      const device = {
        ip: '10.20.30.40',
        userAgent: DESKTOP_UA,
        deviceType: 'desktop' as const,
        screenResolution: '2560x1440',
        screenColorDepth: 30,
        pixelRatio: 2,
      };

      const createResult = await SecureSessionService.createSession(testUserId, device);
      testSessionToken = createResult.sessionToken;

      const validationResult = await SecureSessionService.validateSession(
        testSessionToken,
        device // exact same DeviceInfo as creation
      );

      expect(validationResult.valid).toBe(true);
      expect(validationResult.suspicious).toBe(false);
      expect(validationResult.session?.device_detail_id).toBe(createResult.deviceDetailId);
    });

    it('should accept the exact same device used at creation (mobile, different IP)', async () => {
      const createResult = await SecureSessionService.createSession(testUserId, mobileDevice);
      testSessionToken = createResult.sessionToken;

      // Mobile: IP change is normal — fingerprint still matches
      const validationResult = await SecureSessionService.validateSession(
        testSessionToken,
        { ...mobileDevice, ip: '10.20.30.99' } // different IP, same everything else
      );

      expect(validationResult.valid).toBe(true);
      expect(validationResult.suspicious).toBe(false);
      expect(validationResult.session?.device_detail_id).toBe(createResult.deviceDetailId);
    });

    it('should reject and revoke when UA changes (device change)', async () => {
      const createResult = await SecureSessionService.createSession(testUserId, desktopDevice);
      testSessionToken = createResult.sessionToken;

      const validationResult = await SecureSessionService.validateSession(
        testSessionToken,
        { ...desktopDevice, userAgent: MOBILE_UA }
      );

      expect(validationResult.valid).toBe(false);
      expect(validationResult.requiresReauth).toBe(true);

      const session = await prisma.sessao.findUnique({ where: { id: createResult.sessionId } });
      expect(session!.revoked).toBe(true);
    });

    it('should reject and revoke when screenResolution changes (different hardware)', async () => {
      const createResult = await SecureSessionService.createSession(testUserId, desktopDevice);
      testSessionToken = createResult.sessionToken;

      const validationResult = await SecureSessionService.validateSession(
        testSessionToken,
        { ...desktopDevice, screenResolution: '1280x720' }
      );

      expect(validationResult.valid).toBe(false);
      expect(validationResult.requiresReauth).toBe(true);

      const session = await prisma.sessao.findUnique({ where: { id: createResult.sessionId } });
      expect(session!.revoked).toBe(true);
    });

    it('should reject and revoke when pixelRatio changes (different hardware)', async () => {
      const createResult = await SecureSessionService.createSession(testUserId, desktopDevice);
      testSessionToken = createResult.sessionToken;

      const validationResult = await SecureSessionService.validateSession(
        testSessionToken,
        { ...desktopDevice, pixelRatio: 2 }
      );

      expect(validationResult.valid).toBe(false);
      expect(validationResult.requiresReauth).toBe(true);

      const session = await prisma.sessao.findUnique({ where: { id: createResult.sessionId } });
      expect(session!.revoked).toBe(true);
    });

    it('should reject and revoke when screenColorDepth changes (different display)', async () => {
      const createResult = await SecureSessionService.createSession(testUserId, desktopDevice);
      testSessionToken = createResult.sessionToken;

      const validationResult = await SecureSessionService.validateSession(
        testSessionToken,
        { ...desktopDevice, screenColorDepth: 30 } // originally 24
      );

      expect(validationResult.valid).toBe(false);
      expect(validationResult.requiresReauth).toBe(true);

      const session = await prisma.sessao.findUnique({ where: { id: createResult.sessionId } });
      expect(session!.revoked).toBe(true);
    });

    it('should reject and revoke a stolen token even when attacker spoofs the same UA', async () => {
      const originalDevice = {
        ip: '10.0.0.1',
        userAgent: DESKTOP_UA,
        deviceType: 'desktop' as const,
        screenResolution: '3840x2160',
        screenColorDepth: 30,
        pixelRatio: 2,
      };

      const createResult = await SecureSessionService.createSession(testUserId, originalDevice);
      testSessionToken = createResult.sessionToken;

      const validationResult = await SecureSessionService.validateSession(
        testSessionToken,
        {
          ip: '99.99.99.99',
          userAgent: DESKTOP_UA,          // spoofed — same UA
          deviceType: 'desktop' as const,
          screenResolution: '1920x1080',  // different
          screenColorDepth: 24,           // different
          pixelRatio: 1,                  // different
        }
      );

      expect(validationResult.valid).toBe(false);
      expect(validationResult.requiresReauth).toBe(true);

      // Session must be revoked — not just rejected
      const session = await prisma.sessao.findUnique({ where: { id: createResult.sessionId } });
      expect(session!.revoked).toBe(true);
      expect(session!.revoked_at).not.toBeNull();
    });

    it('should reject invalid token', async () => {
      const validationResult = await SecureSessionService.validateSession(
        'invalid-token-12345',
        desktopDevice
      );

      expect(validationResult.valid).toBe(false);
    });
  });

  describe('deleteSession', () => {
    it('should delete a session', async () => {
      const createResult = await SecureSessionService.createSession(testUserId, desktopDevice);
      testSessionToken = createResult.sessionToken;

      const deleted = await SecureSessionService.deleteSession(testSessionToken);
      expect(deleted).toBe(true);

      const validationResult = await SecureSessionService.validateSession(
        testSessionToken,
        desktopDevice
      );
      expect(validationResult.valid).toBe(false);
    });
  });

  describe('deleteAllUserSessions', () => {
    it('should delete all sessions for a user', async () => {
      const session1 = await SecureSessionService.createSession(testUserId, desktopDevice);
      const session2 = await SecureSessionService.createSession(testUserId, mobileDevice);

      testSessionToken = session1.sessionToken;

      const deletedCount = await SecureSessionService.deleteAllUserSessions(testUserId);
      expect(deletedCount).toBeGreaterThanOrEqual(2);

      const sessions = await prisma.sessao.findMany({
        where: { usuario_id: testUserId }
      });
      expect(sessions.length).toBe(0);
    });
  });

  describe('getUserSessions', () => {
    it('should get all sessions for a user', async () => {
      const session1 = await SecureSessionService.createSession(testUserId, desktopDevice);
      testSessionToken = session1.sessionToken;

      const sessions = await SecureSessionService.getUserSessions(testUserId);
      expect(sessions).toBeDefined();
      expect(sessions.length).toBeGreaterThan(0);
    });
  });

  describe('rotateToken', () => {
    it('should rotate session token', async () => {
      const createResult = await SecureSessionService.createSession(testUserId, desktopDevice);

      const oldToken = createResult.sessionToken;
      testSessionToken = oldToken;

      const newToken = await SecureSessionService.rotateToken(oldToken);

      expect(newToken).toBeDefined();
      expect(newToken).not.toBe(oldToken);

      if (newToken) {
        testSessionToken = newToken;

        const oldValidation = await SecureSessionService.validateSession(
          oldToken,
          desktopDevice
        );
        expect(oldValidation.valid).toBe(false);

        const newValidation = await SecureSessionService.validateSession(
          newToken,
          desktopDevice
        );
        expect(newValidation.valid).toBe(true);
      }
    });
  });

  describe('trustDevice', () => {
    it('should mark device as trusted', async () => {
      const createResult = await SecureSessionService.createSession(testUserId, desktopDevice);
      testSessionToken = createResult.sessionToken;

      await SecureSessionService.trustDevice(createResult.sessionId);

      const updatedSession = await prisma.sessao.findUnique({
        where: { id: createResult.sessionId }
      });

      expect(updatedSession?.trusted_device).toBe(true);
    });

    it('should skip device checks for trusted sessions even with a completely different device', async () => {
      const createResult = await SecureSessionService.createSession(testUserId, desktopDevice);
      testSessionToken = createResult.sessionToken;

      await SecureSessionService.trustDevice(createResult.sessionId);

      const validationResult = await SecureSessionService.validateSession(
        testSessionToken,
        mobileDevice // totally different device — trusted skips fingerprint check
      );

      expect(validationResult.valid).toBe(true);
    });
  });

  describe('cleanupExpiredSessions', () => {
    it('should delete expired sessions', async () => {
      const expiredSession = await prisma.sessao.create({
        data: {
          usuario_id: testUserId,
          token: 'expired-token-hash',
          expires_at: new Date(Date.now() - 1000 * 60 * 60),
          ip_address: '192.168.1.1'
        }
      });

      const deletedCount = await SecureSessionService.cleanupExpiredSessions();
      expect(deletedCount).toBeGreaterThanOrEqual(1);

      const foundSession = await prisma.sessao.findUnique({
        where: { id: expiredSession.id }
      });
      expect(foundSession).toBeNull();
    });
  });

  describe('Audit Trail - Session Details', () => {
    it('should create sessaoDetail with login_attempt_id when auditInfo provided', async () => {
      const loginAttempt = await prisma.loginAttempt.create({
        data: {
          usuario_id: testUserId,
          email: 'test@example.com',
          success: true
        }
      });
      testLoginAttemptId = loginAttempt.id;

      const result = await SecureSessionService.createSession(
        testUserId,
        desktopDevice,
        { loginAttemptId: loginAttempt.id }
      );

      testSessionToken = result.sessionToken;

      const sessaoDetail = await prisma.sessaoDetail.findFirst({
        where: { sessao_id: result.sessionId }
      });

      expect(sessaoDetail).not.toBeNull();
      expect(sessaoDetail!.login_attempt_id).toBe(loginAttempt.id);
    });

    it('should create sessaoDetail with two_factor_attempt_id when auditInfo provided', async () => {
      const twoFactorAttempt = await prisma.twoFactorAttempt.create({
        data: {
          usuario_id: testUserId,
          attempt_type: 'totp',
          success: true
        }
      });

      const result = await SecureSessionService.createSession(
        testUserId,
        desktopDevice,
        { twoFactorAttemptId: twoFactorAttempt.id }
      );

      testSessionToken = result.sessionToken;

      const sessaoDetail = await prisma.sessaoDetail.findFirst({
        where: { sessao_id: result.sessionId }
      });

      expect(sessaoDetail).not.toBeNull();
      expect(sessaoDetail!.two_factor_attempt_id).toBe(twoFactorAttempt.id);

      await prisma.twoFactorAttempt.delete({ where: { id: twoFactorAttempt.id } }).catch(() => {});
    });

    it('should always record deviceDetailId in sessaoDetail', async () => {
      const result = await SecureSessionService.createSession(testUserId, desktopDevice);
      testSessionToken = result.sessionToken;

      expect(result.deviceDetailId).toBeDefined();

      const sessaoDetail = await prisma.sessaoDetail.findFirst({
        where: { sessao_id: result.sessionId }
      });

      expect(sessaoDetail).not.toBeNull();
      expect(sessaoDetail!.device_detail_id).toBe(result.deviceDetailId);
    });

    it('should return deviceDetailId when session created with device info', async () => {
      const result = await SecureSessionService.createSession(testUserId, desktopDevice);
      testSessionToken = result.sessionToken;

      expect(result.deviceDetailId).not.toBeNull();

      const deviceDetail = await prisma.deviceDetail.findUnique({
        where: { id: result.deviceDetailId }
      });
      expect(deviceDetail).not.toBeNull();
    });

    it('should set logout_time in sessaoDetail when session deleted', async () => {
      const result = await SecureSessionService.createSession(testUserId, desktopDevice);

      const sessionId = result.sessionId;
      testSessionToken = result.sessionToken;

      const detailBefore = await prisma.sessaoDetail.findFirst({
        where: { sessao_id: sessionId }
      });
      expect(detailBefore).not.toBeNull();
      expect(detailBefore!.logout_time).toBeNull();

      await SecureSessionService.deleteSession(result.sessionToken);

      const detailAfter = await prisma.sessaoDetail.findUnique({
        where: { id: detailBefore!.id }
      });
      expect(detailAfter).not.toBeNull();
      expect(detailAfter!.logout_time).not.toBeNull();
      expect(detailAfter!.sessao_id).toBeNull();
    });

    it('should set logout_time for all sessaoDetails when deleteAllUserSessions called', async () => {
      const session1 = await SecureSessionService.createSession(testUserId, desktopDevice);
      const session2 = await SecureSessionService.createSession(testUserId, mobileDevice);

      testSessionToken = session1.sessionToken;

      const detailsBefore = await prisma.sessaoDetail.findMany({
        where: { sessao_id: { in: [session1.sessionId, session2.sessionId] } }
      });
      expect(detailsBefore.length).toBe(2);
      expect(detailsBefore.every(d => d.logout_time === null)).toBe(true);

      const detailIds = detailsBefore.map(d => d.id);

      await SecureSessionService.deleteAllUserSessions(testUserId);

      const detailsAfter = await prisma.sessaoDetail.findMany({
        where: { id: { in: detailIds } }
      });
      expect(detailsAfter.length).toBe(2);
      expect(detailsAfter.every(d => d.logout_time !== null)).toBe(true);
      expect(detailsAfter.every(d => d.sessao_id === null)).toBe(true);
    });

    it('should preserve existing logout_time when deleting sessions', async () => {
      const session1 = await SecureSessionService.createSession(testUserId, desktopDevice);
      const session2 = await SecureSessionService.createSession(testUserId, mobileDevice);

      testSessionToken = session1.sessionToken;

      const detailForSession1 = await prisma.sessaoDetail.findFirst({
        where: { sessao_id: session1.sessionId }
      });
      const detailForSession2 = await prisma.sessaoDetail.findFirst({
        where: { sessao_id: session2.sessionId }
      });
      expect(detailForSession1).not.toBeNull();
      expect(detailForSession2).not.toBeNull();

      const originalLogoutTime = new Date(Date.now() - 60000);
      await prisma.sessaoDetail.updateMany({
        where: { sessao_id: session1.sessionId },
        data: { logout_time: originalLogoutTime }
      });

      await SecureSessionService.deleteAllUserSessions(testUserId);

      const detail1 = await prisma.sessaoDetail.findUnique({
        where: { id: detailForSession1!.id }
      });
      expect(detail1).not.toBeNull();
      expect(detail1!.logout_time!.getTime()).toBe(originalLogoutTime.getTime());

      const detail2 = await prisma.sessaoDetail.findUnique({
        where: { id: detailForSession2!.id }
      });
      expect(detail2).not.toBeNull();
      expect(detail2!.logout_time).not.toBeNull();
      expect(detail2!.logout_time!.getTime()).toBeGreaterThan(originalLogoutTime.getTime());
    });
  });

  describe('Blacklisted device check', () => {
    it('rejects and revokes a session whose device is blacklisted for that user', async () => {
      const createResult = await SecureSessionService.createSession(testUserId, desktopDevice);
      testSessionToken = createResult.sessionToken;

      // Blacklist the device
      await prisma.usuarioBlacklistedDevice.create({
        data: {
          usuario_id:       testUserId,
          device_detail_id: createResult.deviceDetailId,
          unblacklisted:    false,
        },
      });

      const result = await SecureSessionService.validateSession(testSessionToken, desktopDevice);

      expect(result.valid).toBe(false);
      expect(result.requiresReauth).toBe(true);
      expect(result.reason).toMatch(/bloqueado/i);

      // Session must be revoked in the DB with the correct reason
      const session = await prisma.sessao.findUnique({ where: { id: createResult.sessionId } });
      expect(session!.revoked).toBe(true);
      expect(session!.revoked_reason).toBe('blacklisted_device');

      // Cleanup blacklist entry
      await prisma.usuarioBlacklistedDevice.deleteMany({
        where: { usuario_id: testUserId, device_detail_id: createResult.deviceDetailId },
      });
    });

    it('accepts a session after the device is removed from the blacklist', async () => {
      const createResult = await SecureSessionService.createSession(testUserId, desktopDevice);
      testSessionToken = createResult.sessionToken;

      // Blacklist then immediately un-blacklist
      const entry = await prisma.usuarioBlacklistedDevice.create({
        data: {
          usuario_id:       testUserId,
          device_detail_id: createResult.deviceDetailId,
          unblacklisted:    false,
        },
      });
      await prisma.usuarioBlacklistedDevice.update({
        where: { id: entry.id },
        data:  { unblacklisted: true, unblacklisted_by: testUserId },
      });

      const result = await SecureSessionService.validateSession(testSessionToken, desktopDevice);
      expect(result.valid).toBe(true);

      // Cleanup
      await prisma.usuarioBlacklistedDevice.deleteMany({ where: { id: entry.id } });
    });

    it('blacklist on one user does not affect a session belonging to a different user on the same device', async () => {
      const otherUser = await prisma.usuario.create({
        data: { email: `bl-other-${Date.now()}@example.com`, email_validado: true },
      });

      try {
        const createResult = await SecureSessionService.createSession(testUserId, desktopDevice);
        testSessionToken = createResult.sessionToken;

        // Blacklist the device only for otherUser
        const entry = await prisma.usuarioBlacklistedDevice.create({
          data: {
            usuario_id:       otherUser.id,
            device_detail_id: createResult.deviceDetailId,
            unblacklisted:    false,
          },
        });

        // testUserId's session should still be valid
        const result = await SecureSessionService.validateSession(testSessionToken, desktopDevice);
        expect(result.valid).toBe(true);

        // Cleanup
        await prisma.usuarioBlacklistedDevice.deleteMany({ where: { id: entry.id } });
      } finally {
        await prisma.sessaoDetail.deleteMany({ where: { usuario_id: otherUser.id } });
        await prisma.sessao.deleteMany({ where: { usuario_id: otherUser.id } });
        await prisma.usuario.delete({ where: { id: otherUser.id } });
      }
    });

    it('trusted device bypasses the blacklist check', async () => {
      const createResult = await SecureSessionService.createSession(testUserId, desktopDevice);
      testSessionToken = createResult.sessionToken;

      // Trust the device first
      await SecureSessionService.trustDevice(createResult.sessionId);

      // Blacklist it
      const entry = await prisma.usuarioBlacklistedDevice.create({
        data: {
          usuario_id:       testUserId,
          device_detail_id: createResult.deviceDetailId,
          unblacklisted:    false,
        },
      });

      // Trusted sessions skip all device checks — should still be valid
      const result = await SecureSessionService.validateSession(testSessionToken, desktopDevice);
      expect(result.valid).toBe(true);

      // Cleanup
      await prisma.usuarioBlacklistedDevice.deleteMany({ where: { id: entry.id } });
    });
  });

  describe('Global device blacklist check (device_detail.blacklisted)', () => {
    it('rejects and revokes a session when the device is globally blacklisted', async () => {
      const createResult = await SecureSessionService.createSession(testUserId, desktopDevice);
      testSessionToken = createResult.sessionToken;

      await prisma.deviceDetail.update({
        where: { id: createResult.deviceDetailId },
        data:  { blacklisted: true, blacklisted_by: testUserId },
      });

      const result = await SecureSessionService.validateSession(testSessionToken, desktopDevice);

      expect(result.valid).toBe(false);
      expect(result.requiresReauth).toBe(true);
      expect(result.reason).toMatch(/globalmente/i);

      const session = await prisma.sessao.findUnique({ where: { id: createResult.sessionId } });
      expect(session!.revoked).toBe(true);
      expect(session!.revoked_reason).toBe('global_device_blacklist');

      // Cleanup
      await prisma.deviceDetail.update({
        where: { id: createResult.deviceDetailId },
        data:  { blacklisted: false, blacklisted_by: null },
      });
    });

    it('global blacklist blocks ALL users sharing the same device', async () => {
      const otherUser = await prisma.usuario.create({
        data: { email: `gbl-other-${Date.now()}@example.com`, email_validado: true },
      });

      try {
        // Two sessions on the same physical device fingerprint — reuse desktopDevice
        // so both map to the same device_detail row.
        const r1 = await SecureSessionService.createSession(testUserId, desktopDevice);
        testSessionToken = r1.sessionToken;
        const r2 = await SecureSessionService.createSession(otherUser.id, desktopDevice);

        // Both share the same device_detail row
        expect(r1.deviceDetailId).toBe(r2.deviceDetailId);

        // Globally blacklist
        await prisma.deviceDetail.update({
          where: { id: r1.deviceDetailId },
          data:  { blacklisted: true, blacklisted_by: testUserId },
        });

        const res1 = await SecureSessionService.validateSession(r1.sessionToken, desktopDevice);
        const res2 = await SecureSessionService.validateSession(r2.sessionToken, desktopDevice);

        expect(res1.valid).toBe(false);
        expect(res2.valid).toBe(false);

        // Cleanup
        await prisma.deviceDetail.update({
          where: { id: r1.deviceDetailId },
          data:  { blacklisted: false, blacklisted_by: null },
        });
        await prisma.sessaoDetail.deleteMany({ where: { usuario_id: otherUser.id } });
        await prisma.sessao.deleteMany({ where: { usuario_id: otherUser.id } });
      } finally {
        await prisma.usuario.delete({ where: { id: otherUser.id } });
      }
    });

    it('global blacklist check runs before per-user blacklist check', async () => {
      const createResult = await SecureSessionService.createSession(testUserId, desktopDevice);
      testSessionToken = createResult.sessionToken;

      // Set both blacklists simultaneously
      await prisma.deviceDetail.update({
        where: { id: createResult.deviceDetailId },
        data:  { blacklisted: true, blacklisted_by: testUserId },
      });
      await prisma.usuarioBlacklistedDevice.create({
        data: {
          usuario_id:       testUserId,
          device_detail_id: createResult.deviceDetailId,
          unblacklisted:    false,
        },
      });

      const result = await SecureSessionService.validateSession(testSessionToken, desktopDevice);

      expect(result.valid).toBe(false);
      // Global reason wins
      expect(result.reason).toMatch(/globalmente/i);

      const session = await prisma.sessao.findUnique({ where: { id: createResult.sessionId } });
      expect(session!.revoked_reason).toBe('global_device_blacklist');

      // Cleanup
      await prisma.usuarioBlacklistedDevice.deleteMany({
        where: { usuario_id: testUserId, device_detail_id: createResult.deviceDetailId },
      });
      await prisma.deviceDetail.update({
        where: { id: createResult.deviceDetailId },
        data:  { blacklisted: false, blacklisted_by: null },
      });
    });

    it('session is valid again after the global blacklist is lifted', async () => {
      const createResult = await SecureSessionService.createSession(testUserId, desktopDevice);
      testSessionToken = createResult.sessionToken;

      await prisma.deviceDetail.update({
        where: { id: createResult.deviceDetailId },
        data:  { blacklisted: true, blacklisted_by: testUserId },
      });

      const rejected = await SecureSessionService.validateSession(testSessionToken, desktopDevice);
      expect(rejected.valid).toBe(false);

      // Lift the global blacklist and create a new session (old one was revoked)
      await prisma.deviceDetail.update({
        where: { id: createResult.deviceDetailId },
        data:  { blacklisted: false, blacklisted_by: null },
      });

      const r2 = await SecureSessionService.createSession(testUserId, desktopDevice);
      testSessionToken = r2.sessionToken;
      const accepted = await SecureSessionService.validateSession(r2.sessionToken, desktopDevice);
      expect(accepted.valid).toBe(true);
    });
  });

  describe('Session Revocation', () => {
    it('should revoke a session and mark it with revoked_by and revoked_at', async () => {
      const createResult = await SecureSessionService.createSession(testUserId, desktopDevice);
      testSessionToken = createResult.sessionToken;

      const revoked = await SecureSessionService.revokeSession(createResult.sessionId, testUserId);
      expect(revoked).toBe(true);

      const session = await prisma.sessao.findUnique({
        where: { id: createResult.sessionId }
      });

      expect(session).not.toBeNull();
      expect(session!.revoked).toBe(true);
      expect(session!.revoked_by).toBe(testUserId);
      expect(session!.revoked_at).not.toBeNull();
    });

    it('should not validate a revoked session', async () => {
      const createResult = await SecureSessionService.createSession(testUserId, desktopDevice);
      testSessionToken = createResult.sessionToken;

      await SecureSessionService.revokeSession(createResult.sessionId, testUserId);

      const validationResult = await SecureSessionService.validateSession(
        createResult.sessionToken,
        desktopDevice
      );

      expect(validationResult.valid).toBe(false);
    });

    it('should set logout_time in sessao_detail when revoking', async () => {
      const createResult = await SecureSessionService.createSession(testUserId, desktopDevice);
      testSessionToken = createResult.sessionToken;

      await SecureSessionService.revokeSession(createResult.sessionId, testUserId);

      const detail = await prisma.sessaoDetail.findFirst({
        where: { sessao_id: createResult.sessionId }
      });

      expect(detail).not.toBeNull();
      expect(detail!.logout_time).not.toBeNull();
    });

    it('should not revoke an already revoked session', async () => {
      const createResult = await SecureSessionService.createSession(testUserId, desktopDevice);
      testSessionToken = createResult.sessionToken;

      const firstRevoke = await SecureSessionService.revokeSession(createResult.sessionId, testUserId);
      const secondRevoke = await SecureSessionService.revokeSession(createResult.sessionId, testUserId);

      expect(firstRevoke).toBe(true);
      expect(secondRevoke).toBe(false);
    });

    it('should revoke all user sessions with revokeAllUserSessions', async () => {
      const session1 = await SecureSessionService.createSession(testUserId, desktopDevice);
      const session2 = await SecureSessionService.createSession(testUserId, mobileDevice);

      testSessionToken = session1.sessionToken;

      const revokedCount = await SecureSessionService.revokeAllUserSessions(testUserId, testUserId);
      expect(revokedCount).toBe(2);

      const sessions = await prisma.sessao.findMany({
        where: { usuario_id: testUserId }
      });

      expect(sessions.length).toBe(2);
      sessions.forEach(session => {
        expect(session.revoked).toBe(true);
        expect(session.revoked_by).toBe(testUserId);
        expect(session.revoked_at).not.toBeNull();
      });
    });

    it('should exclude specified session when revoking all', async () => {
      const session1 = await SecureSessionService.createSession(testUserId, desktopDevice);
      const session2 = await SecureSessionService.createSession(testUserId, mobileDevice);

      testSessionToken = session1.sessionToken;

      const revokedCount = await SecureSessionService.revokeAllUserSessions(
        testUserId,
        testUserId,
        session1.sessionId
      );
      expect(revokedCount).toBe(1);

      const sess1 = await prisma.sessao.findUnique({ where: { id: session1.sessionId } });
      const sess2 = await prisma.sessao.findUnique({ where: { id: session2.sessionId } });

      expect(sess1!.revoked).toBe(false);
      expect(sess2!.revoked).toBe(true);
    });

    it('should allow admin to revoke any session', async () => {
      const adminUser = await prisma.usuario.create({
        data: {
          email: `admin-${Date.now()}@example.com`,
          email_validado: true
        }
      });

      const createResult = await SecureSessionService.createSession(testUserId, desktopDevice);
      testSessionToken = createResult.sessionToken;

      const revoked = await SecureSessionService.adminRevokeSession(createResult.sessionId, adminUser.id);
      expect(revoked).toBe(true);

      const session = await prisma.sessao.findUnique({
        where: { id: createResult.sessionId }
      });

      expect(session!.revoked).toBe(true);
      expect(session!.revoked_by).toBe(adminUser.id);

      await prisma.sessaoDetail.deleteMany({ where: { sessao_id: createResult.sessionId } });
      await prisma.sessao.delete({ where: { id: createResult.sessionId } });
      await prisma.usuario.delete({ where: { id: adminUser.id } });
    });

    it('should return revoked sessions for audit', async () => {
      const session = await SecureSessionService.createSession(testUserId, desktopDevice);
      testSessionToken = session.sessionToken;

      await SecureSessionService.revokeSession(session.sessionId, testUserId);

      const revokedSessions = await SecureSessionService.getRevokedSessions(testUserId);

      expect(revokedSessions.length).toBeGreaterThan(0);
      expect(revokedSessions[0].id).toBe(session.sessionId);
      expect(revokedSessions[0].revoked_by).toBe(testUserId);
      expect(revokedSessions[0].revoked_at).not.toBeNull();
    });
  });
});
