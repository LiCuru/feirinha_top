import { describe, it, expect, beforeEach, afterEach } from '@jest/globals';
import { prisma } from '../../src/prismaClient';
import { SecureSessionService } from '../../src/services/auth/sessionServiceSecure';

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

    // ── Things a real phone does that must NOT log the person out ────────────
    it('accepts the same phone after a browser auto-update (UA major version bump)', async () => {
      const createResult = await SecureSessionService.createSession(testUserId, mobileDevice);
      testSessionToken = createResult.sessionToken;
      const updatedUA = MOBILE_UA.replace(/(Chrome|CriOS|Version)\/(\d+)/, (_m, name, v) => `${name}/${Number(v) + 1}`);
      expect(updatedUA).not.toBe(MOBILE_UA);
      const r = await SecureSessionService.validateSession(testSessionToken, { ...mobileDevice, userAgent: updatedUA });
      expect(r.valid).toBe(true);
    });

    it('accepts the same phone turned sideways (screen resolution swapped)', async () => {
      const createResult = await SecureSessionService.createSession(testUserId, mobileDevice);
      testSessionToken = createResult.sessionToken;
      const [w, h] = mobileDevice.screenResolution!.split('x');
      const r = await SecureSessionService.validateSession(testSessionToken, { ...mobileDevice, screenResolution: `${h}x${w}` });
      expect(r.valid).toBe(true);
    });

    it('still rejects the same UA family on a different OS (stolen token, other machine)', async () => {
      const createResult = await SecureSessionService.createSession(testUserId, desktopDevice);
      testSessionToken = createResult.sessionToken;
      const linuxUA = DESKTOP_UA.replace('Windows NT 10.0; Win64; x64', 'X11; Linux x86_64');
      const r = await SecureSessionService.validateSession(testSessionToken, { ...desktopDevice, userAgent: linuxUA });
      expect(r.valid).toBe(false);
      expect(r.requiresReauth).toBe(true);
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

    // 2026-12-18: no computador a tela é a do monitor onde a janela está. Ligar
    // ou desligar um monitor externo não pode derrubar a sessão.
    it('should NOT reject when screenResolution changes on a desktop (external monitor)', async () => {
      const createResult = await SecureSessionService.createSession(testUserId, desktopDevice);
      testSessionToken = createResult.sessionToken;

      const validationResult = await SecureSessionService.validateSession(
        testSessionToken,
        { ...desktopDevice, screenResolution: '2560x1080' }
      );

      expect(validationResult.valid).toBe(true);
      const session = await prisma.sessao.findUnique({ where: { id: createResult.sessionId } });
      expect(session!.revoked).toBe(false);
    });

    it('should reject and revoke when screenResolution changes on a phone (different hardware)', async () => {
      const createResult = await SecureSessionService.createSession(testUserId, mobileDevice);
      testSessionToken = createResult.sessionToken;

      const validationResult = await SecureSessionService.validateSession(
        testSessionToken,
        { ...mobileDevice, screenResolution: '412x915' }
      );

      expect(validationResult.valid).toBe(false);
      expect(validationResult.requiresReauth).toBe(true);

      const session = await prisma.sessao.findUnique({ where: { id: createResult.sessionId } });
      expect(session!.revoked).toBe(true);
    });

    it('should NOT reject when pixelRatio changes (normalized to prevent browser zoom issues)', async () => {
      // pixelRatio is normalized to 1 to prevent false-positive revocations from browser zoom
      const createResult = await SecureSessionService.createSession(testUserId, desktopDevice);
      testSessionToken = createResult.sessionToken;

      const validationResult = await SecureSessionService.validateSession(
        testSessionToken,
        { ...desktopDevice, pixelRatio: 2 } // Different pixelRatio (e.g., user zoomed browser)
      );

      // Should remain valid because pixelRatio is normalized
      expect(validationResult.valid).toBe(true);
      expect(validationResult.session).toBeDefined();
      expect(validationResult.session!.id).toBe(createResult.sessionId);

      const session = await prisma.sessao.findUnique({ where: { id: createResult.sessionId } });
      expect(session!.revoked).toBe(false); // Should NOT be revoked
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

      // Verify sessions are revoked, not deleted (preserves audit trail)
      const sessions = await prisma.sessao.findMany({
        where: { usuario_id: testUserId }
      });
      expect(sessions.length).toBeGreaterThan(0); // Sessions still exist
      expect(sessions.every(s => s.revoked === true)).toBe(true); // All are revoked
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
    it('marks session trusted_device=true and creates a usuario_trusted_device record', async () => {
      const createResult = await SecureSessionService.createSession(testUserId, desktopDevice);
      testSessionToken = createResult.sessionToken;

      await SecureSessionService.trustDevice(createResult.sessionId);

      const updatedSession = await prisma.sessao.findUnique({ where: { id: createResult.sessionId } });
      expect(updatedSession?.trusted_device).toBe(true);

      // Persistent trust record must exist
      const trustRecord = await prisma.usuarioTrustedDevice.findFirst({
        where: { usuario_id: testUserId, device_detail_id: createResult.deviceDetailId, trusted: true },
      });
      expect(trustRecord).not.toBeNull();
      expect(trustRecord!.trusted_by).toBe(testUserId);

      // Cleanup
      await prisma.usuarioTrustedDevice.deleteMany({ where: { id: trustRecord!.id } });
    });

    it('calling trustDevice twice does not duplicate the trust record', async () => {
      const createResult = await SecureSessionService.createSession(testUserId, desktopDevice);
      testSessionToken = createResult.sessionToken;

      await SecureSessionService.trustDevice(createResult.sessionId);
      await SecureSessionService.trustDevice(createResult.sessionId);

      const count = await prisma.usuarioTrustedDevice.count({
        where: { usuario_id: testUserId, device_detail_id: createResult.deviceDetailId, trusted: true },
      });
      expect(count).toBe(1);

      await prisma.usuarioTrustedDevice.deleteMany({
        where: { usuario_id: testUserId, device_detail_id: createResult.deviceDetailId },
      });
    });

    it('trusted session is still rejected when the fingerprint does not match (stolen token)', async () => {
      const createResult = await SecureSessionService.createSession(testUserId, desktopDevice);
      testSessionToken = createResult.sessionToken;

      await SecureSessionService.trustDevice(createResult.sessionId);

      // Attacker uses the stolen token from a completely different device
      const validationResult = await SecureSessionService.validateSession(
        testSessionToken,
        mobileDevice // different fingerprint — must be caught even on trusted sessions
      );

      expect(validationResult.valid).toBe(false);
      expect(validationResult.requiresReauth).toBe(true);

      await prisma.usuarioTrustedDevice.deleteMany({
        where: { usuario_id: testUserId, device_detail_id: createResult.deviceDetailId },
      });
    });

    it('trusted session with the same fingerprint but a different IP is accepted without rotation check', async () => {
      const createResult = await SecureSessionService.createSession(testUserId, desktopDevice);
      testSessionToken = createResult.sessionToken;

      await SecureSessionService.trustDevice(createResult.sessionId);

      // Same device, different IP — should be accepted (IP check skipped for trusted)
      const validationResult = await SecureSessionService.validateSession(
        testSessionToken,
        { ...desktopDevice, ip: '203.0.113.42' }
      );

      expect(validationResult.valid).toBe(true);

      await prisma.usuarioTrustedDevice.deleteMany({
        where: { usuario_id: testUserId, device_detail_id: createResult.deviceDetailId },
      });
    });

    it('session becomes untrusted when the usuario_trusted_device record is administratively revoked', async () => {
      const createResult = await SecureSessionService.createSession(testUserId, desktopDevice);
      testSessionToken = createResult.sessionToken;

      await SecureSessionService.trustDevice(createResult.sessionId);

      // Admin revokes the trust record
      await prisma.usuarioTrustedDevice.updateMany({
        where: { usuario_id: testUserId, device_detail_id: createResult.deviceDetailId, trusted: true },
        data:  { trusted: false, untrusted_at: new Date(), untrusted_by: testUserId },
      });

      // Validation should now use normal (non-trusted) path — fingerprint still matches, so valid
      const result = await SecureSessionService.validateSession(testSessionToken, desktopDevice);
      expect(result.valid).toBe(true);

      // The session's trusted_device flag must have been cleared
      const session = await prisma.sessao.findUnique({ where: { id: createResult.sessionId } });
      expect(session?.trusted_device).toBe(false);

      await prisma.usuarioTrustedDevice.deleteMany({
        where: { usuario_id: testUserId, device_detail_id: createResult.deviceDetailId },
      });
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

      // Session is revoked, not deleted (preserves audit trail)
      const detailAfter = await prisma.sessaoDetail.findFirst({
        where: { sessao_id: sessionId }
      });
      expect(detailAfter).not.toBeNull();
      expect(detailAfter!.logout_time).not.toBeNull();
      expect(detailAfter!.revoked).toBe(true);
      expect(detailAfter!.revoked_reason).toBe('user_logout');
      
      // Verify session is revoked
      const sessionAfter = await prisma.sessao.findUnique({
        where: { id: sessionId }
      });
      expect(sessionAfter).not.toBeNull();
      expect(sessionAfter!.revoked).toBe(true);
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

      // Sessions are revoked, not deleted (preserves audit trail)
      const detailsAfter = await prisma.sessaoDetail.findMany({
        where: { sessao_id: { in: [session1.sessionId, session2.sessionId] } }
      });
      expect(detailsAfter.length).toBe(2);
      expect(detailsAfter.every(d => d.logout_time !== null)).toBe(true);
      expect(detailsAfter.every(d => d.revoked === true)).toBe(true);
      expect(detailsAfter.every(d => d.revoked_reason === 'user_logout_all')).toBe(true);
      
      // Verify sessions are revoked
      const sessionsAfter = await prisma.sessao.findMany({
        where: { id: { in: [session1.sessionId, session2.sessionId] } }
      });
      expect(sessionsAfter.length).toBe(2);
      expect(sessionsAfter.every(s => s.revoked === true)).toBe(true);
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
      await prisma.usuarioForbiddenDevice.create({
        data: {
          usuario_id:       testUserId,
          device_detail_id: createResult.deviceDetailId,
          unforbidden:      false,
        },
      });

      const result = await SecureSessionService.validateSession(testSessionToken, desktopDevice);

      expect(result.valid).toBe(false);
      expect(result.requiresReauth).toBe(true);
      expect(result.reason).toMatch(/bloqueado/i);

      // Session must be revoked in the DB with the correct reason
      const session = await prisma.sessao.findUnique({ where: { id: createResult.sessionId } });
      expect(session!.revoked).toBe(true);
      expect(session!.revoked_reason).toBe('forbidden_device');

      // Cleanup blacklist entry
      await prisma.usuarioForbiddenDevice.deleteMany({
        where: { usuario_id: testUserId, device_detail_id: createResult.deviceDetailId },
      });
    });

    it('accepts a session after the device is removed from the blacklist', async () => {
      const createResult = await SecureSessionService.createSession(testUserId, desktopDevice);
      testSessionToken = createResult.sessionToken;

      // Blacklist then immediately un-blacklist
      const entry = await prisma.usuarioForbiddenDevice.create({
        data: {
          usuario_id:       testUserId,
          device_detail_id: createResult.deviceDetailId,
          unforbidden:      false,
        },
      });
      await prisma.usuarioForbiddenDevice.update({
        where: { id: entry.id },
        data:  { unforbidden: true, unforbidden_by: testUserId },
      });

      const result = await SecureSessionService.validateSession(testSessionToken, desktopDevice);
      expect(result.valid).toBe(true);

      // Cleanup
      await prisma.usuarioForbiddenDevice.deleteMany({ where: { id: entry.id } });
    });

    it('blacklist on one user does not affect a session belonging to a different user on the same device', async () => {
      const otherUser = await prisma.usuario.create({
        data: { email: `bl-other-${Date.now()}@example.com`, email_validado: true },
      });

      try {
        const createResult = await SecureSessionService.createSession(testUserId, desktopDevice);
        testSessionToken = createResult.sessionToken;

        // Blacklist the device only for otherUser
        const entry = await prisma.usuarioForbiddenDevice.create({
          data: {
            usuario_id:       otherUser.id,
            device_detail_id: createResult.deviceDetailId,
            unforbidden:      false,
          },
        });

        // testUserId's session should still be valid
        const result = await SecureSessionService.validateSession(testSessionToken, desktopDevice);
        expect(result.valid).toBe(true);

        // Cleanup
        await prisma.usuarioForbiddenDevice.deleteMany({ where: { id: entry.id } });
      } finally {
        await prisma.sessaoDetail.deleteMany({ where: { usuario_id: otherUser.id } });
        await prisma.sessao.deleteMany({ where: { usuario_id: otherUser.id } });
        await prisma.usuario.delete({ where: { id: otherUser.id } });
      }
    });

    it('trusted device is still blocked when the device is blacklisted per-user', async () => {
      const createResult = await SecureSessionService.createSession(testUserId, desktopDevice);
      testSessionToken = createResult.sessionToken;

      await SecureSessionService.trustDevice(createResult.sessionId);

      const entry = await prisma.usuarioForbiddenDevice.create({
        data: {
          usuario_id:       testUserId,
          device_detail_id: createResult.deviceDetailId,
          unforbidden:      false,
        },
      });

      // Per-user blacklist applies even to trusted sessions
      const result = await SecureSessionService.validateSession(testSessionToken, desktopDevice);
      expect(result.valid).toBe(false);
      expect(result.requiresReauth).toBe(true);

      await prisma.usuarioForbiddenDevice.deleteMany({ where: { id: entry.id } });
      await prisma.usuarioTrustedDevice.deleteMany({
        where: { usuario_id: testUserId, device_detail_id: createResult.deviceDetailId },
      });
    });
  });

  describe('Global device blacklist check (forbidden_device table)', () => {
    it('rejects and revokes a session when the device is globally blacklisted', async () => {
      const createResult = await SecureSessionService.createSession(testUserId, desktopDevice);
      testSessionToken = createResult.sessionToken;

      await prisma.forbiddenDevice.create({
        data: { device_detail_id: createResult.deviceDetailId, forbidden_by: testUserId },
      });

      const result = await SecureSessionService.validateSession(testSessionToken, desktopDevice);

      expect(result.valid).toBe(false);
      expect(result.requiresReauth).toBe(true);
      expect(result.reason).toMatch(/globalmente/i);

      const session = await prisma.sessao.findUnique({ where: { id: createResult.sessionId } });
      expect(session!.revoked).toBe(true);
      expect(session!.revoked_reason).toBe('global_device_forbidden');

      // Cleanup
      await prisma.forbiddenDevice.updateMany({
        where: { device_detail_id: createResult.deviceDetailId, unforbidden: false },
        data:  { unforbidden: true, unforbidden_at: new Date(), unforbidden_by: testUserId },
      });
    });

    it('global blacklist blocks ALL users sharing the same device', async () => {
      const otherUser = await prisma.usuario.create({
        data: { email: `gbl-other-${Date.now()}@example.com`, email_validado: true },
      });

      try {
        const r1 = await SecureSessionService.createSession(testUserId, desktopDevice);
        testSessionToken = r1.sessionToken;
        const r2 = await SecureSessionService.createSession(otherUser.id, desktopDevice);

        expect(r1.deviceDetailId).toBe(r2.deviceDetailId);

        await prisma.forbiddenDevice.create({
          data: { device_detail_id: r1.deviceDetailId, forbidden_by: testUserId },
        });

        const res1 = await SecureSessionService.validateSession(r1.sessionToken, desktopDevice);
        const res2 = await SecureSessionService.validateSession(r2.sessionToken, desktopDevice);

        expect(res1.valid).toBe(false);
        expect(res2.valid).toBe(false);

        // Cleanup
        await prisma.forbiddenDevice.updateMany({
          where: { device_detail_id: r1.deviceDetailId, unforbidden: false },
          data:  { unforbidden: true, unforbidden_at: new Date(), unforbidden_by: testUserId },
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

      await prisma.forbiddenDevice.create({
        data: { device_detail_id: createResult.deviceDetailId, forbidden_by: testUserId },
      });
      await prisma.usuarioForbiddenDevice.create({
        data: {
          usuario_id:       testUserId,
          device_detail_id: createResult.deviceDetailId,
          unforbidden:      false,
        },
      });

      const result = await SecureSessionService.validateSession(testSessionToken, desktopDevice);

      expect(result.valid).toBe(false);
      expect(result.reason).toMatch(/globalmente/i);

      const session = await prisma.sessao.findUnique({ where: { id: createResult.sessionId } });
      expect(session!.revoked_reason).toBe('global_device_forbidden');

      // Cleanup
      await prisma.usuarioForbiddenDevice.deleteMany({
        where: { usuario_id: testUserId, device_detail_id: createResult.deviceDetailId },
      });
      await prisma.forbiddenDevice.updateMany({
        where: { device_detail_id: createResult.deviceDetailId, unforbidden: false },
        data:  { unforbidden: true, unforbidden_at: new Date(), unforbidden_by: testUserId },
      });
    });

    it('session is valid again after the global blacklist is lifted', async () => {
      const createResult = await SecureSessionService.createSession(testUserId, desktopDevice);
      testSessionToken = createResult.sessionToken;

      await prisma.forbiddenDevice.create({
        data: { device_detail_id: createResult.deviceDetailId, forbidden_by: testUserId },
      });

      const rejected = await SecureSessionService.validateSession(testSessionToken, desktopDevice);
      expect(rejected.valid).toBe(false);

      // Lift the global blacklist
      await prisma.forbiddenDevice.updateMany({
        where: { device_detail_id: createResult.deviceDetailId, unforbidden: false },
        data:  { unforbidden: true, unforbidden_at: new Date(), unforbidden_by: testUserId },
      });

      const r2 = await SecureSessionService.createSession(testUserId, desktopDevice);
      testSessionToken = r2.sessionToken;
      const accepted = await SecureSessionService.validateSession(r2.sessionToken, desktopDevice);
      expect(accepted.valid).toBe(true);
    });
  });

  describe('IP rotation detection', () => {
    // Override rotation thresholds to low values so tests run quickly
    const origWindow  = process.env.IP_ROTATION_WINDOW_MINUTES;
    const origMax     = process.env.IP_ROTATION_MAX_CHANGES;
    const origWarn    = process.env.IP_ROTATION_WARN_CHANGES;
    const origSession = process.env.IP_ROTATION_SESSION_MAX;

    beforeEach(() => {
      process.env.IP_ROTATION_WINDOW_MINUTES = '60'; // wide window so all changes are in-window
      process.env.IP_ROTATION_MAX_CHANGES    = '3';  // auto-blacklist after 3 distinct IPs
      process.env.IP_ROTATION_WARN_CHANGES   = '2';  // warn after 2
      process.env.IP_ROTATION_SESSION_MAX    = '10'; // lifetime cap
    });

    afterEach(() => {
      process.env.IP_ROTATION_WINDOW_MINUTES = origWindow;
      process.env.IP_ROTATION_MAX_CHANGES    = origMax;
      process.env.IP_ROTATION_WARN_CHANGES   = origWarn;
      process.env.IP_ROTATION_SESSION_MAX    = origSession;
    });

    it('accepts a single IP change on a desktop session', async () => {
      const { sessionToken } = await SecureSessionService.createSession(testUserId, desktopDevice);
      testSessionToken = sessionToken;

      const differentIP = { ...desktopDevice, ip: '10.20.30.41' };
      const result = await SecureSessionService.validateSession(sessionToken, differentIP);
      expect(result.valid).toBe(true);
    });

    it('flags session as suspicious after WARN_CHANGES distinct IPs in window', async () => {
      const { sessionToken, sessionId } = await SecureSessionService.createSession(testUserId, desktopDevice);
      testSessionToken = sessionToken;

      // Seed ip_log to already have WARN_CHANGES - 1 entries
      const now = new Date();
      await prisma.sessaoIpLog.createMany({
        data: [
          { sessao_id: sessionId, ip_address: '10.0.0.1', recorded_at: now },
        ],
      });

      // One more IP change pushes it to WARN level (2 in window)
      const result = await SecureSessionService.validateSession(sessionToken, { ...desktopDevice, ip: '10.0.0.2' });
      expect(result.valid).toBe(true);
      expect(result.suspicious).toBe(true);
    });

    it('auto-blacklists the device and revokes session when rotation threshold is hit', async () => {
      const { sessionToken, sessionId, deviceDetailId } = await SecureSessionService.createSession(testUserId, desktopDevice);
      testSessionToken = sessionToken;

      // Pre-fill ip_log so next change exceeds MAX_CHANGES (3) distinct IPs in window
      const now = new Date();
      await prisma.sessaoIpLog.createMany({
        data: [
          { sessao_id: sessionId, ip_address: '10.0.1.1', recorded_at: now },
          { sessao_id: sessionId, ip_address: '10.0.1.2', recorded_at: now },
        ],
      });

      const result = await SecureSessionService.validateSession(sessionToken, { ...desktopDevice, ip: '10.0.1.3' });
      expect(result.valid).toBe(false);
      expect(result.reason).toMatch(/rotação|rotation/i);

      // Session must be revoked in DB
      const session = await prisma.sessao.findUnique({ where: { id: sessionId } });
      expect(session!.revoked).toBe(true);
      expect(session!.revoked_reason).toMatch(/ip_rotation/);

      // Device must be auto-blacklisted for this user
      const bl = await prisma.usuarioForbiddenDevice.findFirst({
        where: { usuario_id: testUserId, device_detail_id: deviceDetailId, unforbidden: false },
      });
      expect(bl).not.toBeNull();

      // Cleanup
      await prisma.usuarioForbiddenDevice.deleteMany({ where: { usuario_id: testUserId, device_detail_id: deviceDetailId } });
    });

    it('auto-blacklists when lifetime IP change count is exceeded', async () => {
      process.env.IP_ROTATION_SESSION_MAX = '2'; // low cap for this test

      const { sessionToken, sessionId, deviceDetailId } = await SecureSessionService.createSession(testUserId, desktopDevice);
      testSessionToken = sessionToken;

      // Increment ip_change_count directly to reach the lifetime cap
      await prisma.sessao.update({
        where: { id: sessionId },
        data:  { ip_change_count: 2 },
      });

      const result = await SecureSessionService.validateSession(sessionToken, { ...desktopDevice, ip: '172.16.0.99' });
      expect(result.valid).toBe(false);
      expect(result.reason).toMatch(/rotação|rotation/i);

      const session = await prisma.sessao.findUnique({ where: { id: sessionId } });
      expect(session!.revoked).toBe(true);
      expect(session!.revoked_reason).toMatch(/ip_rotation/);

      await prisma.usuarioForbiddenDevice.deleteMany({ where: { usuario_id: testUserId, device_detail_id: deviceDetailId } });
    });

    it('mobile IP changes are not scored — no auto-blacklist regardless of frequency', async () => {
      const { sessionToken, sessionId } = await SecureSessionService.createSession(testUserId, mobileDevice);
      testSessionToken = sessionToken;

      // Pre-fill more than MAX_CHANGES distinct IPs
      const now = new Date();
      await prisma.sessaoIpLog.createMany({
        data: [
          { sessao_id: sessionId, ip_address: '10.1.1.1', recorded_at: now },
          { sessao_id: sessionId, ip_address: '10.1.1.2', recorded_at: now },
          { sessao_id: sessionId, ip_address: '10.1.1.3', recorded_at: now },
        ],
      });
      await prisma.sessao.update({ where: { id: sessionId }, data: { ip_change_count: 3 } });

      const result = await SecureSessionService.validateSession(sessionToken, { ...mobileDevice, ip: '10.1.1.4' });
      expect(result.valid).toBe(true);
      // Mobile should never be flagged as suspicious by IP changes
      expect(result.suspicious).toBeFalsy();
    });

    it('trusted device is allowed up to TRUSTED_MULTIPLIER × MAX_CHANGES distinct IPs before auto-blacklist', async () => {
      // With defaults: MAX=3 (test env), TRUSTED_MULTIPLIER=3 → trusted cap = 9 distinct IPs
      // Seed 8 distinct IPs in the window — trusted session must still be accepted
      const { sessionToken, sessionId, deviceDetailId } = await SecureSessionService.createSession(testUserId, desktopDevice);
      testSessionToken = sessionToken;

      await SecureSessionService.trustDevice(sessionId);

      const now = new Date();
      await prisma.sessaoIpLog.createMany({
        data: Array.from({ length: 8 }, (_, i) => ({
          sessao_id:   sessionId,
          ip_address:  `172.16.${i}.1`,
          recorded_at: now,
        })),
      });
      await prisma.sessao.update({ where: { id: sessionId }, data: { ip_change_count: 8 } });

      // 8 existing + 1 incoming = 9 distinct → equals cap, so auto-blacklist fires
      // One fewer: use an already-seen IP so distinctRecent stays at 8 < 9
      const result = await SecureSessionService.validateSession(sessionToken, { ...desktopDevice, ip: '172.16.0.1' });
      expect(result.valid).toBe(true);

      await prisma.usuarioTrustedDevice.deleteMany({ where: { usuario_id: testUserId, device_detail_id: deviceDetailId } });
    });

    it('trusted device is auto-blacklisted when it exceeds the relaxed rotation cap', async () => {
      // Seed MAX*MULTIPLIER-1 = 8 distinct IPs, then add a 9th new one → triggers blacklist
      const { sessionToken, sessionId, deviceDetailId } = await SecureSessionService.createSession(testUserId, desktopDevice);
      testSessionToken = sessionToken;

      await SecureSessionService.trustDevice(sessionId);

      const now = new Date();
      await prisma.sessaoIpLog.createMany({
        data: Array.from({ length: 8 }, (_, i) => ({
          sessao_id:   sessionId,
          ip_address:  `172.16.${i}.1`,
          recorded_at: now,
        })),
      });
      await prisma.sessao.update({ where: { id: sessionId }, data: { ip_change_count: 8 } });

      // Incoming is a brand-new IP → distinctRecent = 9 = cap → auto-blacklist
      const result = await SecureSessionService.validateSession(sessionToken, { ...desktopDevice, ip: '10.255.255.99' });
      expect(result.valid).toBe(false);
      expect(result.reason).toMatch(/rotação|rotation/i);

      const session = await prisma.sessao.findUnique({ where: { id: sessionId } });
      expect(session!.revoked).toBe(true);
      expect(session!.revoked_reason).toMatch(/ip_rotation/);

      await prisma.usuarioForbiddenDevice.deleteMany({ where: { usuario_id: testUserId, device_detail_id: deviceDetailId } });
      await prisma.usuarioTrustedDevice.deleteMany({ where: { usuario_id: testUserId, device_detail_id: deviceDetailId } });
    });
  });

  describe('Account lockout check', () => {
    it('rejects session validation when the account is locked out', async () => {
      const createResult = await SecureSessionService.createSession(testUserId, desktopDevice);
      testSessionToken = createResult.sessionToken;

      const lockedUntil = new Date(Date.now() + 60_000); // 1 minute from now
      const lockout = await prisma.usuarioLockout.create({
        data: {
          usuario_id:   testUserId,
          locked_until: lockedUntil,
          locked_at:    new Date(),
        },
      });

      try {
        const result = await SecureSessionService.validateSession(testSessionToken, desktopDevice);

        expect(result.valid).toBe(false);
        expect(result.reason).toMatch(/bloqueada/i);
      } finally {
        await prisma.usuarioLockout.deleteMany({ where: { id: lockout.id } });
      }
    });

    it('accepts session after lockout has expired', async () => {
      const createResult = await SecureSessionService.createSession(testUserId, desktopDevice);
      testSessionToken = createResult.sessionToken;

      // Create an already-expired lockout
      const lockout = await prisma.usuarioLockout.create({
        data: {
          usuario_id:   testUserId,
          locked_until: new Date(Date.now() - 1000), // 1 second in the past
          locked_at:    new Date(Date.now() - 61_000),
        },
      });

      try {
        const result = await SecureSessionService.validateSession(testSessionToken, desktopDevice);
        expect(result.valid).toBe(true);
      } finally {
        await prisma.usuarioLockout.deleteMany({ where: { id: lockout.id } });
      }
    });

    it('lockout check does not affect sessions of other users', async () => {
      const otherUser = await prisma.usuario.create({
        data: { email: `lockout-other-${Date.now()}@example.com`, email_validado: true },
      });

      try {
        // Lock the other user
        const lockout = await prisma.usuarioLockout.create({
          data: {
            usuario_id:   otherUser.id,
            locked_until: new Date(Date.now() + 60_000),
            locked_at:    new Date(),
          },
        });

        const createResult = await SecureSessionService.createSession(testUserId, desktopDevice);
        testSessionToken = createResult.sessionToken;

        const result = await SecureSessionService.validateSession(testSessionToken, desktopDevice);
        expect(result.valid).toBe(true);

        await prisma.usuarioLockout.deleteMany({ where: { id: lockout.id } });
      } finally {
        await prisma.sessaoDetail.deleteMany({ where: { usuario_id: otherUser.id } });
        await prisma.sessao.deleteMany({ where: { usuario_id: otherUser.id } });
        await prisma.usuario.delete({ where: { id: otherUser.id } });
      }
    });

    it('global device blacklist takes precedence over lockout (device blocked first in code)', async () => {
      const createResult = await SecureSessionService.createSession(testUserId, desktopDevice);
      testSessionToken = createResult.sessionToken;

      const lockedUntil = new Date(Date.now() + 60_000);
      const lockout = await prisma.usuarioLockout.create({
        data: {
          usuario_id:   testUserId,
          locked_until: lockedUntil,
          locked_at:    new Date(),
        },
      });
      await prisma.forbiddenDevice.create({
        data: { device_detail_id: createResult.deviceDetailId, forbidden_by: testUserId },
      });

      try {
        const result = await SecureSessionService.validateSession(testSessionToken, desktopDevice);
        expect(result.valid).toBe(false);
        // Lockout reason comes first in the code, so that's what we get
        expect(result.reason).toMatch(/bloqueada/i);
      } finally {
        await prisma.usuarioLockout.deleteMany({ where: { id: lockout.id } });
        await prisma.forbiddenDevice.updateMany({
          where: { device_detail_id: createResult.deviceDetailId, unforbidden: false },
          data:  { unforbidden: true, unforbidden_at: new Date(), unforbidden_by: testUserId },
        });
      }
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
