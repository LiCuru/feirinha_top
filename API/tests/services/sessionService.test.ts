import { describe, it, expect, beforeEach, afterEach } from '@jest/globals';
import { prisma } from '../../src/prismaClient';
import { SessionService } from '../../src/services/sessionService';
import { DeviceDetailService } from '../../src/services/deviceDetailService';

describe('SessionService', () => {
  let testUserId: string;
  let testDeviceId: string;
  let testSessionId: string;
  let testToken: string;

  beforeEach(async () => {
    const user = await prisma.usuario.create({
      data: {
        email: `test-session-${Date.now()}@example.com`,
        email_validado: true
      }
    });
    testUserId = user.id;

    const device = await DeviceDetailService.createOrUpdateDevice(
      `test-fingerprint-${Date.now()}`,
      { ip_address: '192.168.1.1' }
    );
    testDeviceId = device.id;
  });

  afterEach(async () => {
    if (testSessionId) {
      await prisma.sessaoDetail.deleteMany({
        where: { sessao_id: testSessionId }
      });
      await prisma.sessao.deleteMany({
        where: { id: testSessionId }
      });
    }
    await prisma.sessao.deleteMany({ where: { usuario_id: testUserId } });
    await prisma.deviceDetail.deleteMany({ where: { id: testDeviceId } });
    await prisma.usuario.delete({ where: { id: testUserId } });
  });

  describe('generateToken', () => {
    it('should generate a unique token', () => {
      const token1 = SessionService.generateToken();
      const token2 = SessionService.generateToken();

      expect(token1).toBeDefined();
      expect(token2).toBeDefined();
      expect(token1).not.toBe(token2);
      expect(token1.length).toBe(64);
    });
  });

  describe('hashToken', () => {
    it('should generate consistent hashes', () => {
      const token = 'test-token';
      const hash1 = SessionService.hashToken(token);
      const hash2 = SessionService.hashToken(token);

      expect(hash1).toBe(hash2);
    });

    it('should generate different hashes for different tokens', () => {
      const hash1 = SessionService.hashToken('token1');
      const hash2 = SessionService.hashToken('token2');

      expect(hash1).not.toBe(hash2);
    });
  });

  describe('createSession', () => {
    it('should create a new session with token', async () => {
      const result = await SessionService.createSession({
        userId: testUserId,
        deviceDetailId: testDeviceId,
        ip_address: '192.168.1.100',
        device_type: 'desktop'
      });

      testSessionId = result.session.id;
      testToken = result.token;

      expect(result.session).toBeDefined();
      expect(result.token).toBeDefined();
      expect(result.session.usuario_id).toBe(testUserId);
      expect(result.session.ip_address).toBe('192.168.1.100');
      expect(result.session.device_type).toBe('desktop');
      expect(result.session.revoked).toBe(false);

      const sessionDetail = await prisma.sessaoDetail.findFirst({
        where: { sessao_id: result.session.id }
      });
      expect(sessionDetail).toBeDefined();
      expect(sessionDetail?.device_detail_id).toBe(testDeviceId);
    });

    it('should create session with custom expiration', async () => {
      const result = await SessionService.createSession({
        userId: testUserId,
        expiresInHours: 48
      });

      testSessionId = result.session.id;

      const expectedExpiration = new Date(Date.now() + 48 * 60 * 60 * 1000);
      const actualExpiration = result.session.expires_at;

      expect(Math.abs(
        actualExpiration.getTime() - expectedExpiration.getTime()
      )).toBeLessThan(5000);
    });

    it('should create session without device detail', async () => {
      const result = await SessionService.createSession({
        userId: testUserId,
        ip_address: '10.0.0.1'
      });

      testSessionId = result.session.id;

      const sessionDetail = await prisma.sessaoDetail.findFirst({
        where: { sessao_id: result.session.id }
      });
      expect(sessionDetail).toBeNull();
    });

    it('should mark trusted device', async () => {
      const result = await SessionService.createSession({
        userId: testUserId,
        trusted_device: true
      });

      testSessionId = result.session.id;

      expect(result.session.trusted_device).toBe(true);
    });
  });

  describe('validateSession', () => {
    beforeEach(async () => {
      const result = await SessionService.createSession({
        userId: testUserId,
        deviceDetailId: testDeviceId
      });
      testSessionId = result.session.id;
      testToken = result.token;
    });

    it('should validate a valid session', async () => {
      const session = await SessionService.validateSession(testToken);

      expect(session).toBeDefined();
      expect(session?.usuario_id).toBe(testUserId);
      expect(session?.usuario).toBeDefined();
      expect(session?.usuario.id).toBe(testUserId);
    });

    it('should return null for invalid token', async () => {
      const session = await SessionService.validateSession('invalid-token');

      expect(session).toBeNull();
    });

    it('should return null for revoked session', async () => {
      await SessionService.revokeSession(testSessionId);

      const session = await SessionService.validateSession(testToken);

      expect(session).toBeNull();
    });

    it('should return null for expired session', async () => {
      await prisma.sessao.update({
        where: { id: testSessionId },
        data: { expires_at: new Date(Date.now() - 1000) }
      });

      const session = await SessionService.validateSession(testToken);

      expect(session).toBeNull();
    });

    it('should return null for banned user', async () => {
      await prisma.usuario.update({
        where: { id: testUserId },
        data: { banned: true }
      });

      const session = await SessionService.validateSession(testToken);

      expect(session).toBeNull();
    });

    it('should update session activity on validation', async () => {
      const beforeValidation = await prisma.sessao.findUnique({
        where: { id: testSessionId }
      });

      await new Promise(resolve => setTimeout(resolve, 100));

      await SessionService.validateSession(testToken);

      const afterValidation = await prisma.sessao.findUnique({
        where: { id: testSessionId }
      });

      expect(afterValidation?.last_used_at?.getTime()).toBeGreaterThan(
        beforeValidation?.last_used_at?.getTime() || 0
      );
    });
  });

  describe('updateSessionActivity', () => {
    beforeEach(async () => {
      const result = await SessionService.createSession({
        userId: testUserId,
        ip_address: '192.168.1.1'
      });
      testSessionId = result.session.id;
    });

    it('should update last_used_at timestamp', async () => {
      const before = await prisma.sessao.findUnique({
        where: { id: testSessionId }
      });

      await new Promise(resolve => setTimeout(resolve, 100));

      await SessionService.updateSessionActivity(testSessionId);

      const after = await prisma.sessao.findUnique({
        where: { id: testSessionId }
      });

      expect(after?.last_used_at?.getTime()).toBeGreaterThan(
        before?.last_used_at?.getTime() || 0
      );
    });

    it('should increment IP change count on IP change', async () => {
      await SessionService.updateSessionActivity(
        testSessionId,
        '192.168.1.2'
      );

      const session = await prisma.sessao.findUnique({
        where: { id: testSessionId }
      });

      expect(session?.ip_change_count).toBe(1);
    });

    it('should not increment count if IP unchanged', async () => {
      await SessionService.updateSessionActivity(
        testSessionId,
        '192.168.1.1'
      );

      const session = await prisma.sessao.findUnique({
        where: { id: testSessionId }
      });

      expect(session?.ip_change_count).toBe(0);
    });
  });

  describe('revokeSession', () => {
    beforeEach(async () => {
      const result = await SessionService.createSession({
        userId: testUserId
      });
      testSessionId = result.session.id;
      testToken = result.token;
    });

    it('should revoke a session by ID', async () => {
      await SessionService.revokeSession(testSessionId);

      const session = await prisma.sessao.findUnique({
        where: { id: testSessionId }
      });

      expect(session?.revoked).toBe(true);
    });

    it('should revoke a session by token', async () => {
      await SessionService.revokeSessionByToken(testToken);

      const session = await prisma.sessao.findUnique({
        where: { id: testSessionId }
      });

      expect(session?.revoked).toBe(true);
    });
  });

  describe('revokeAllUserSessions', () => {
    it('should revoke all active sessions for a user', async () => {
      const session1 = await SessionService.createSession({
        userId: testUserId
      });
      const session2 = await SessionService.createSession({
        userId: testUserId
      });

      await SessionService.revokeAllUserSessions(testUserId);

      const sessions = await prisma.sessao.findMany({
        where: { usuario_id: testUserId }
      });

      expect(sessions.every(s => s.revoked)).toBe(true);
    });
  });

  describe('getActiveSessions', () => {
    it('should return only active sessions', async () => {
      const active1 = await SessionService.createSession({
        userId: testUserId
      });
      const active2 = await SessionService.createSession({
        userId: testUserId
      });
      const revoked = await SessionService.createSession({
        userId: testUserId
      });

      await SessionService.revokeSession(revoked.session.id);

      const sessions = await SessionService.getActiveSessions(testUserId);

      expect(sessions).toHaveLength(2);
      expect(sessions.every(s => !s.revoked)).toBe(true);
    });

    it('should exclude expired sessions', async () => {
      const expired = await SessionService.createSession({
        userId: testUserId,
        expiresInHours: -1
      });

      const sessions = await SessionService.getActiveSessions(testUserId);

      expect(sessions).toHaveLength(0);
    });
  });

  describe('cleanupExpiredSessions', () => {
    it('should delete expired sessions', async () => {
      await SessionService.createSession({
        userId: testUserId,
        expiresInHours: -1
      });

      const deletedCount = await SessionService.cleanupExpiredSessions();

      expect(deletedCount).toBeGreaterThanOrEqual(1);
    });

    it('should delete revoked sessions', async () => {
      const result = await SessionService.createSession({
        userId: testUserId
      });
      await SessionService.revokeSession(result.session.id);

      const deletedCount = await SessionService.cleanupExpiredSessions();

      expect(deletedCount).toBeGreaterThanOrEqual(1);
    });
  });

  describe('logoutSession', () => {
    beforeEach(async () => {
      const result = await SessionService.createSession({
        userId: testUserId,
        deviceDetailId: testDeviceId
      });
      testSessionId = result.session.id;
    });

    it('should logout session and record logout time', async () => {
      await SessionService.logoutSession(testSessionId);

      const sessionDetail = await prisma.sessaoDetail.findFirst({
        where: { sessao_id: testSessionId }
      });

      expect(sessionDetail?.logout_time).toBeDefined();

      const session = await prisma.sessao.findUnique({
        where: { id: testSessionId }
      });

      expect(session?.revoked).toBe(true);
    });
  });

  describe('extendSession', () => {
    beforeEach(async () => {
      const result = await SessionService.createSession({
        userId: testUserId,
        expiresInHours: 1
      });
      testSessionId = result.session.id;
    });

    it('should extend session expiration', async () => {
      const before = await prisma.sessao.findUnique({
        where: { id: testSessionId }
      });

      const extended = await SessionService.extendSession(testSessionId, 48);

      expect(extended?.expires_at.getTime()).toBeGreaterThan(
        before?.expires_at.getTime() || 0
      );
    });

    it('should return null for revoked session', async () => {
      await SessionService.revokeSession(testSessionId);

      const extended = await SessionService.extendSession(testSessionId);

      expect(extended).toBeNull();
    });
  });
});
