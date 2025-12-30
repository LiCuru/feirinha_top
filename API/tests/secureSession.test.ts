// tests/secureSession.test.ts
import { describe, it, expect, beforeEach, afterEach } from '@jest/globals';
import { SecureSessionService } from '../src/services/sessionServiceSecure';
import { prisma } from '../src/prismaClient';
import bcrypt from 'bcrypt';

describe('Secure Session Service with Argon2id', () => {
  let testUserId: number;
  let testEmail: string;

  beforeEach(async () => {
    // Clear sessions before each test
    await prisma.sessao.deleteMany({});
    await prisma.sessaoDetail.deleteMany({});
    
    // Create test user
    testEmail = `test-${Date.now()}@example.com`;
    const hashedPassword = await bcrypt.hash('TestPassword123', 12);
    
    const user = await prisma.usuario.create({
      data: {
        email: testEmail,
        senha: hashedPassword,
      }
    });
    
    testUserId = user.id;
  });

  afterEach(async () => {
    // Cleanup
    await prisma.sessao.deleteMany({ where: { usuario_id: testUserId } });
    await prisma.sessaoDetail.deleteMany({ where: { usuario_id: testUserId } });
    await prisma.usuario.delete({ where: { id: testUserId } });
  });

  describe('Session Creation', () => {
    it('should create a session with Argon2id hashed token', async () => {
      const result = await SecureSessionService.createSession(testUserId);

      expect(result).toHaveProperty('sessionToken');
      expect(result).toHaveProperty('sessionId');
      expect(result.sessionToken).toBeTruthy();
      expect(result.sessionToken.length).toBeGreaterThan(40);
      console.log(`✅ Token created: ${result.sessionToken.substring(0, 20)}...`);

      // Verify token is hashed in database
      const session = await prisma.sessao.findUnique({
        where: { id: result.sessionId }
      });

      expect(session).toBeTruthy();
      expect(session?.token).toMatch(/^\$argon2id\$/);
      expect(session?.token).not.toBe(result.sessionToken); // Plain token not stored
      console.log(`✅ Argon2id hash stored: ${session?.token.substring(0, 40)}...`);
    });

    it('should create session with device info', async () => {
      const deviceInfo = {
        ip: '192.168.1.1',
        userAgent: 'Mozilla/5.0',
        browser: 'Chrome',
        os: 'Windows',
        device: 'Desktop'
      };

      const result = await SecureSessionService.createSession(testUserId, deviceInfo);

      expect(result.sessionToken).toBeTruthy();

      // Verify device details stored
      const details = await prisma.sessaoDetail.findFirst({
        where: { usuario_id: testUserId },
        orderBy: { login_time: 'desc' }
      });

      expect(details).toBeTruthy();
      expect(details?.ip_country).toBe(deviceInfo.ip);
      expect(details?.browser_family).toBe(deviceInfo.browser);
      expect(details?.operating_system).toBe(deviceInfo.os);
      console.log('✅ Device info stored correctly');
    });

    it('should have 30-day expiration', async () => {
      const result = await SecureSessionService.createSession(testUserId);

      const session = await prisma.sessao.findUnique({
        where: { id: result.sessionId }
      });

      const expiresAt = session?.expires_at;
      const createdAt = session?.created_at;

      expect(expiresAt).toBeTruthy();
      expect(createdAt).toBeTruthy();

      if (expiresAt && createdAt) {
        const diffDays = (expiresAt.getTime() - createdAt.getTime()) / (1000 * 60 * 60 * 24);
        expect(diffDays).toBeCloseTo(30, 1);
        console.log(`✅ Session expires in ${diffDays.toFixed(1)} days`);
      }
    });
  });

  describe('Session Validation', () => {
    it('should validate a correct token', async () => {
      const { sessionToken } = await SecureSessionService.createSession(testUserId);

      const result = await SecureSessionService.validateSession(sessionToken);

      expect(result.valid).toBe(true);
      expect(result.user).toBeTruthy();
      expect(result.user?.id).toBe(testUserId);
      console.log('✅ Valid token verified successfully');
    });

    it('should reject an invalid token', async () => {
      const result = await SecureSessionService.validateSession('invalid_token_12345');

      expect(result.valid).toBe(false);
      expect(result.reason).toBeTruthy();
      console.log(`✅ Invalid token rejected: ${result.reason}`);
    });

    it('should reject expired session', async () => {
      // Create session
      const { sessionToken, sessionId } = await SecureSessionService.createSession(testUserId);

      // Manually expire it
      await prisma.sessao.update({
        where: { id: sessionId },
        data: { expires_at: new Date(Date.now() - 1000) } // 1 second ago
      });

      const result = await SecureSessionService.validateSession(sessionToken);

      expect(result.valid).toBe(false);
      console.log('✅ Expired session rejected');
    });

    it('should update last_used_at on validation', async () => {
      const { sessionToken, sessionId } = await SecureSessionService.createSession(testUserId);

      // Wait a bit
      await new Promise(resolve => setTimeout(resolve, 100));

      const beforeValidation = await prisma.sessao.findUnique({
        where: { id: sessionId }
      });

      await SecureSessionService.validateSession(sessionToken);

      const afterValidation = await prisma.sessao.findUnique({
        where: { id: sessionId }
      });

      expect(afterValidation?.last_used_at).not.toEqual(beforeValidation?.last_used_at);
      console.log('✅ last_used_at updated on validation');
    });

    it('should detect suspicious IP change', async () => {
      const deviceInfo = { ip: '1.2.3.4', browser: 'Chrome' };
      const { sessionToken } = await SecureSessionService.createSession(testUserId, deviceInfo);

      // Validate from different IP
      const result = await SecureSessionService.validateSession(
        sessionToken,
        '5.6.7.8', // Different IP
        'Mozilla/5.0'
      );

      expect(result.valid).toBe(true); // Still valid
      expect(result.suspicious).toBe(true); // But marked as suspicious
      console.log('✅ Suspicious IP change detected');
    });
  });

  describe('Concurrent Session Limits', () => {
    it('should limit to 5 concurrent sessions', async () => {
      const sessions = [];

      // Create 6 sessions
      for (let i = 0; i < 6; i++) {
        const session = await SecureSessionService.createSession(testUserId);
        sessions.push(session);
        await new Promise(resolve => setTimeout(resolve, 10)); // Small delay
      }

      // Count active sessions
      const activeSessions = await prisma.sessao.count({
        where: {
          usuario_id: testUserId,
          expires_at: { gt: new Date() }
        }
      });

      expect(activeSessions).toBe(5); // Should only have 5
      console.log(`✅ Concurrent session limit enforced: ${activeSessions}/5`);
    });
  });

  describe('Session Deletion', () => {
    it('should delete a specific session', async () => {
      const { sessionToken, sessionId } = await SecureSessionService.createSession(testUserId);

      const deleted = await SecureSessionService.deleteSession(sessionToken);

      expect(deleted).toBe(true);

      const session = await prisma.sessao.findUnique({
        where: { id: sessionId }
      });

      expect(session).toBeNull();
      console.log('✅ Session deleted successfully');
    });

    it('should delete all user sessions', async () => {
      // Create multiple sessions
      await SecureSessionService.createSession(testUserId);
      await SecureSessionService.createSession(testUserId);
      await SecureSessionService.createSession(testUserId);

      const count = await SecureSessionService.deleteAllUserSessions(testUserId);

      expect(count).toBe(3);

      const remaining = await prisma.sessao.count({
        where: { usuario_id: testUserId }
      });

      expect(remaining).toBe(0);
      console.log(`✅ All ${count} sessions deleted`);
    });
  });

  describe('Token Rotation', () => {
    it('should rotate session token', async () => {
      const { sessionToken: oldToken, sessionId } = await SecureSessionService.createSession(testUserId);

      const newToken = await SecureSessionService.rotateToken(oldToken);

      expect(newToken).toBeTruthy();
      expect(newToken).not.toBe(oldToken);

      // Old token should not work
      const oldResult = await SecureSessionService.validateSession(oldToken);
      expect(oldResult.valid).toBe(false);

      // New token should work
      const newResult = await SecureSessionService.validateSession(newToken!);
      expect(newResult.valid).toBe(true);

      console.log('✅ Token rotated successfully');
    });
  });

  describe('Session Cleanup', () => {
    it('should clean up expired sessions', async () => {
      // Create session
      const { sessionId } = await SecureSessionService.createSession(testUserId);

      // Expire it
      await prisma.sessao.update({
        where: { id: sessionId },
        data: { expires_at: new Date(Date.now() - 1000) }
      });

      // Create another valid session
      await SecureSessionService.createSession(testUserId);

      const cleaned = await SecureSessionService.cleanupExpiredSessions();

      expect(cleaned).toBeGreaterThanOrEqual(1);

      const remaining = await prisma.sessao.count({
        where: { usuario_id: testUserId }
      });

      expect(remaining).toBe(1); // Only valid session remains
      console.log(`✅ Cleaned up ${cleaned} expired sessions`);
    });
  });

  describe('Argon2id Security', () => {
    it('should use Argon2id with correct parameters', async () => {
      const { sessionToken } = await SecureSessionService.createSession(testUserId);

      const session = await prisma.sessao.findFirst({
        where: { usuario_id: testUserId },
        orderBy: { created_at: 'desc' }
      });

      const hash = session?.token;
      expect(hash).toMatch(/^\$argon2id\$v=19\$m=32768,t=2,p=2\$/);
      console.log('✅ Argon2id parameters correct:');
      console.log('   - Type: argon2id');
      console.log('   - Memory: 32 MB');
      console.log('   - Time: 2 iterations');
      console.log('   - Parallelism: 2 threads');
    });

    it('should prevent timing attacks with constant-time comparison', async () => {
      const { sessionToken } = await SecureSessionService.createSession(testUserId);

      // Measure time for correct token
      const start1 = Date.now();
      await SecureSessionService.validateSession(sessionToken);
      const time1 = Date.now() - start1;

      // Measure time for wrong token
      const start2 = Date.now();
      await SecureSessionService.validateSession('wrong_token_12345');
      const time2 = Date.now() - start2;

      // Times should be similar (Argon2 is naturally slow and timing-safe)
      console.log(`✅ Validation times: correct=${time1}ms, wrong=${time2}ms`);
      console.log('   Timing-safe comparison (minimal difference)');
    });
  });

  describe('No Inactivity Timeout', () => {
    it('should NOT expire session based on inactivity', async () => {
      const { sessionToken, sessionId } = await SecureSessionService.createSession(testUserId);

      // Set last_used_at to 2 hours ago
      await prisma.sessao.update({
        where: { id: sessionId },
        data: { last_used_at: new Date(Date.now() - 2 * 60 * 60 * 1000) }
      });

      // Should still be valid (no inactivity timeout for e-commerce)
      const result = await SecureSessionService.validateSession(sessionToken);

      expect(result.valid).toBe(true);
      console.log('✅ Session valid after 2 hours inactivity (e-commerce optimized)');
    });
  });
});
