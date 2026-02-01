import { describe, it, expect, beforeEach, afterEach } from '@jest/globals';
import { prisma } from '../../src/prismaClient';
import { SecureSessionService } from '../../src/services/sessionServiceSecure';

describe('SecureSessionService', () => {
  let testUserId: string;
  let testSessionToken: string;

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
    await prisma.sessao.deleteMany({ where: { usuario_id: testUserId } });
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
});
