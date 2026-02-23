import { describe, it, expect, beforeEach, afterEach } from '@jest/globals';
import { prisma } from '../../src/prismaClient';
import { SecureSessionService } from '../../src/services/sessionServiceSecure';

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
      const result = await SecureSessionService.createSession(testUserId, {
        ip: '192.168.1.100',
        deviceType: 'desktop'
      });

      testSessionToken = result.sessionToken;

      expect(result).toBeDefined();
      expect(result.sessionToken).toBeDefined();
      expect(result.sessionId).toBeDefined();
      expect(typeof result.sessionToken).toBe('string');
      expect(result.sessionToken.length).toBeGreaterThan(0);
    });
  });

  describe('validateSession', () => {
    it('should validate a valid session', async () => {
      const createResult = await SecureSessionService.createSession(testUserId, {
        ip: '192.168.1.100',
        deviceType: 'desktop'
      });

      testSessionToken = createResult.sessionToken;

      const validationResult = await SecureSessionService.validateSession(
        testSessionToken,
        '192.168.1.100'
      );

      expect(validationResult).toBeDefined();
      expect(validationResult.valid).toBe(true);
      expect(validationResult.user).toBeDefined();
      expect(validationResult.user.id).toBe(testUserId);
    });

    it('should reject invalid token', async () => {
      const validationResult = await SecureSessionService.validateSession(
        'invalid-token-12345',
        '192.168.1.100'
      );

      expect(validationResult.valid).toBe(false);
    });
  });

  describe('deleteSession', () => {
    it('should delete a session', async () => {
      const createResult = await SecureSessionService.createSession(testUserId, {
        ip: '192.168.1.100',
        deviceType: 'desktop'
      });

      testSessionToken = createResult.sessionToken;

      const deleted = await SecureSessionService.deleteSession(testSessionToken);
      expect(deleted).toBe(true);

      const validationResult = await SecureSessionService.validateSession(
        testSessionToken,
        '192.168.1.100'
      );
      expect(validationResult.valid).toBe(false);
    });
  });

  describe('deleteAllUserSessions', () => {
    it('should delete all sessions for a user', async () => {
      const session1 = await SecureSessionService.createSession(testUserId, {
        ip: '192.168.1.100',
        deviceType: 'desktop'
      });

      const session2 = await SecureSessionService.createSession(testUserId, {
        ip: '192.168.1.101',
        deviceType: 'mobile'
      });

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
      const session1 = await SecureSessionService.createSession(testUserId, {
        ip: '192.168.1.100',
        deviceType: 'desktop'
      });

      testSessionToken = session1.sessionToken;

      const sessions = await SecureSessionService.getUserSessions(testUserId);
      expect(sessions).toBeDefined();
      expect(sessions.length).toBeGreaterThan(0);
    });
  });

  describe('rotateToken', () => {
    it('should rotate session token', async () => {
      const createResult = await SecureSessionService.createSession(testUserId, {
        ip: '192.168.1.100',
        deviceType: 'desktop'
      });

      const oldToken = createResult.sessionToken;
      testSessionToken = oldToken;

      const newToken = await SecureSessionService.rotateToken(oldToken);
      
      expect(newToken).toBeDefined();
      expect(newToken).not.toBe(oldToken);

      if (newToken) {
        testSessionToken = newToken;

        const oldValidation = await SecureSessionService.validateSession(
          oldToken,
          '192.168.1.100'
        );
        expect(oldValidation.valid).toBe(false);

        const newValidation = await SecureSessionService.validateSession(
          newToken,
          '192.168.1.100'
        );
        expect(newValidation.valid).toBe(true);
      }
    });
  });

  describe('trustDevice', () => {
    it('should mark device as trusted', async () => {
      const createResult = await SecureSessionService.createSession(testUserId, {
        ip: '192.168.1.100',
        deviceType: 'desktop'
      });

      testSessionToken = createResult.sessionToken;

      await SecureSessionService.trustDevice(createResult.sessionId);

      const updatedSession = await prisma.sessao.findUnique({
        where: { id: createResult.sessionId }
      });

      expect(updatedSession?.trusted_device).toBe(true);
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
      // Create a login attempt first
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
        { ip: '192.168.1.100', deviceType: 'desktop' },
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
        { ip: '192.168.1.100', deviceType: 'desktop' },
        { twoFactorAttemptId: twoFactorAttempt.id }
      );

      testSessionToken = result.sessionToken;

      const sessaoDetail = await prisma.sessaoDetail.findFirst({
        where: { sessao_id: result.sessionId }
      });

      expect(sessaoDetail).not.toBeNull();
      expect(sessaoDetail!.two_factor_attempt_id).toBe(twoFactorAttempt.id);

      // Cleanup
      await prisma.twoFactorAttempt.delete({ where: { id: twoFactorAttempt.id } }).catch(() => {});
    });

    it('should return deviceDetailId when session created with device info', async () => {
      const result = await SecureSessionService.createSession(
        testUserId,
        {
          ip: '192.168.1.100',
          deviceType: 'desktop',
          userAgent: 'Mozilla/5.0 (Test)',
          screenResolution: '1920x1080'
        }
      );

      testSessionToken = result.sessionToken;

      expect(result.deviceDetailId).not.toBeNull();

      // Verify device_detail exists
      const deviceDetail = await prisma.deviceDetail.findUnique({
        where: { id: result.deviceDetailId! }
      });
      expect(deviceDetail).not.toBeNull();
    });

    it('should set logout_time in sessaoDetail when session deleted', async () => {
      const result = await SecureSessionService.createSession(
        testUserId,
        { ip: '192.168.1.100', deviceType: 'desktop' }
      );

      const sessionId = result.sessionId;
      testSessionToken = result.sessionToken;

      // Verify logout_time is null before deletion
      const detailBefore = await prisma.sessaoDetail.findFirst({
        where: { sessao_id: sessionId }
      });
      expect(detailBefore).not.toBeNull();
      expect(detailBefore!.logout_time).toBeNull();

      // Delete session
      await SecureSessionService.deleteSession(result.sessionToken);

      // Verify logout_time is set after deletion
      const detailAfter = await prisma.sessaoDetail.findFirst({
        where: { sessao_id: sessionId }
      });
      expect(detailAfter).not.toBeNull();
      expect(detailAfter!.logout_time).not.toBeNull();
    });

    it('should set logout_time for all sessaoDetails when deleteAllUserSessions called', async () => {
      const session1 = await SecureSessionService.createSession(
        testUserId,
        { ip: '192.168.1.100', deviceType: 'desktop' }
      );
      const session2 = await SecureSessionService.createSession(
        testUserId,
        { ip: '192.168.1.101', deviceType: 'mobile' }
      );

      testSessionToken = session1.sessionToken;

      // Verify logout_time is null before deletion
      const detailsBefore = await prisma.sessaoDetail.findMany({
        where: { sessao_id: { in: [session1.sessionId, session2.sessionId] } }
      });
      expect(detailsBefore.length).toBe(2);
      expect(detailsBefore.every(d => d.logout_time === null)).toBe(true);

      // Delete all sessions
      await SecureSessionService.deleteAllUserSessions(testUserId);

      // Verify logout_time is set for all
      const detailsAfter = await prisma.sessaoDetail.findMany({
        where: { sessao_id: { in: [session1.sessionId, session2.sessionId] } }
      });
      expect(detailsAfter.length).toBe(2);
      expect(detailsAfter.every(d => d.logout_time !== null)).toBe(true);
    });

    it('should preserve existing logout_time when deleting sessions', async () => {
      const session1 = await SecureSessionService.createSession(
        testUserId,
        { ip: '192.168.1.100', deviceType: 'desktop' }
      );
      const session2 = await SecureSessionService.createSession(
        testUserId,
        { ip: '192.168.1.101', deviceType: 'mobile' }
      );

      testSessionToken = session1.sessionToken;

      // Manually set logout_time for session1 (simulating it was already logged out)
      const originalLogoutTime = new Date(Date.now() - 60000); // 1 minute ago
      await prisma.sessaoDetail.updateMany({
        where: { sessao_id: session1.sessionId },
        data: { logout_time: originalLogoutTime }
      });

      // Delete all sessions
      await SecureSessionService.deleteAllUserSessions(testUserId);

      // Verify session1's logout_time is preserved (not overwritten)
      const detail1 = await prisma.sessaoDetail.findFirst({
        where: { sessao_id: session1.sessionId }
      });
      expect(detail1).not.toBeNull();
      expect(detail1!.logout_time!.getTime()).toBe(originalLogoutTime.getTime());

      // Verify session2's logout_time is set (it was null before)
      const detail2 = await prisma.sessaoDetail.findFirst({
        where: { sessao_id: session2.sessionId }
      });
      expect(detail2).not.toBeNull();
      expect(detail2!.logout_time).not.toBeNull();
      expect(detail2!.logout_time!.getTime()).toBeGreaterThan(originalLogoutTime.getTime());
    });
  });

  describe('Session Revocation', () => {
    it('should revoke a session and mark it with revoked_by and revoked_at', async () => {
      const createResult = await SecureSessionService.createSession(testUserId, {
        ip: '192.168.1.100',
        deviceType: 'desktop'
      });

      testSessionToken = createResult.sessionToken;

      // Revoke the session
      const revoked = await SecureSessionService.revokeSession(createResult.sessionId, testUserId);
      expect(revoked).toBe(true);

      // Verify the session is marked as revoked
      const session = await prisma.sessao.findUnique({
        where: { id: createResult.sessionId }
      });

      expect(session).not.toBeNull();
      expect(session!.revoked).toBe(true);
      expect(session!.revoked_by).toBe(testUserId);
      expect(session!.revoked_at).not.toBeNull();
    });

    it('should not validate a revoked session', async () => {
      const createResult = await SecureSessionService.createSession(testUserId, {
        ip: '192.168.1.100',
        deviceType: 'desktop'
      });

      testSessionToken = createResult.sessionToken;

      // Revoke the session
      await SecureSessionService.revokeSession(createResult.sessionId, testUserId);

      // Try to validate the revoked session
      const validationResult = await SecureSessionService.validateSession(
        createResult.sessionToken,
        '192.168.1.100'
      );

      expect(validationResult.valid).toBe(false);
    });

    it('should set logout_time in sessao_detail when revoking', async () => {
      const createResult = await SecureSessionService.createSession(testUserId, {
        ip: '192.168.1.100',
        deviceType: 'desktop'
      });

      testSessionToken = createResult.sessionToken;

      // Revoke the session
      await SecureSessionService.revokeSession(createResult.sessionId, testUserId);

      // Verify logout_time is set
      const detail = await prisma.sessaoDetail.findFirst({
        where: { sessao_id: createResult.sessionId }
      });

      expect(detail).not.toBeNull();
      expect(detail!.logout_time).not.toBeNull();
    });

    it('should not revoke an already revoked session', async () => {
      const createResult = await SecureSessionService.createSession(testUserId, {
        ip: '192.168.1.100',
        deviceType: 'desktop'
      });

      testSessionToken = createResult.sessionToken;

      // Revoke twice
      const firstRevoke = await SecureSessionService.revokeSession(createResult.sessionId, testUserId);
      const secondRevoke = await SecureSessionService.revokeSession(createResult.sessionId, testUserId);

      expect(firstRevoke).toBe(true);
      expect(secondRevoke).toBe(false);
    });

    it('should revoke all user sessions with revokeAllUserSessions', async () => {
      const session1 = await SecureSessionService.createSession(testUserId, {
        ip: '192.168.1.100',
        deviceType: 'desktop'
      });
      const session2 = await SecureSessionService.createSession(testUserId, {
        ip: '192.168.1.101',
        deviceType: 'mobile'
      });

      testSessionToken = session1.sessionToken;

      // Revoke all sessions
      const revokedCount = await SecureSessionService.revokeAllUserSessions(testUserId, testUserId);
      expect(revokedCount).toBe(2);

      // Verify both sessions are revoked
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
      const session1 = await SecureSessionService.createSession(testUserId, {
        ip: '192.168.1.100',
        deviceType: 'desktop'
      });
      const session2 = await SecureSessionService.createSession(testUserId, {
        ip: '192.168.1.101',
        deviceType: 'mobile'
      });

      testSessionToken = session1.sessionToken;

      // Revoke all except session1
      const revokedCount = await SecureSessionService.revokeAllUserSessions(
        testUserId, 
        testUserId, 
        session1.sessionId
      );
      expect(revokedCount).toBe(1);

      // Verify session1 is not revoked, session2 is revoked
      const sess1 = await prisma.sessao.findUnique({ where: { id: session1.sessionId } });
      const sess2 = await prisma.sessao.findUnique({ where: { id: session2.sessionId } });

      expect(sess1!.revoked).toBe(false);
      expect(sess2!.revoked).toBe(true);
    });

    it('should allow admin to revoke any session', async () => {
      // Create admin user
      const adminUser = await prisma.usuario.create({
        data: {
          email: `admin-${Date.now()}@example.com`,
          email_validado: true
        }
      });

      const createResult = await SecureSessionService.createSession(testUserId, {
        ip: '192.168.1.100',
        deviceType: 'desktop'
      });

      testSessionToken = createResult.sessionToken;

      // Admin revokes user's session
      const revoked = await SecureSessionService.adminRevokeSession(createResult.sessionId, adminUser.id);
      expect(revoked).toBe(true);

      // Verify session is revoked by admin
      const session = await prisma.sessao.findUnique({
        where: { id: createResult.sessionId }
      });

      expect(session!.revoked).toBe(true);
      expect(session!.revoked_by).toBe(adminUser.id);

      // Cleanup: delete session first (due to revoked_by FK constraint), then admin user
      await prisma.sessaoDetail.deleteMany({ where: { sessao_id: createResult.sessionId } });
      await prisma.sessao.delete({ where: { id: createResult.sessionId } });
      await prisma.usuario.delete({ where: { id: adminUser.id } });
    });

    it('should return revoked sessions for audit', async () => {
      const session = await SecureSessionService.createSession(testUserId, {
        ip: '192.168.1.100',
        deviceType: 'desktop'
      });

      testSessionToken = session.sessionToken;

      // Revoke the session
      await SecureSessionService.revokeSession(session.sessionId, testUserId);

      // Get revoked sessions
      const revokedSessions = await SecureSessionService.getRevokedSessions(testUserId);

      expect(revokedSessions.length).toBeGreaterThan(0);
      expect(revokedSessions[0].id).toBe(session.sessionId);
      expect(revokedSessions[0].revoked_by).toBe(testUserId);
      expect(revokedSessions[0].revoked_at).not.toBeNull();
    });
  });
});
