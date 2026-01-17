// tests/sessionService.test.ts
import { SessionService } from '../src/services/sessionService';
import { TestSetup } from './setup';
import { prisma } from '../src/prismaClient';
import { afterEach, beforeEach, describe, it, expect } from '@jest/globals';

describe('SessionService', () => {
  let testData: any;

  beforeEach(async () => {
    await TestSetup.clearDatabase();
    testData = await TestSetup.seedTestData();
  });

  afterEach(async () => {
    await TestSetup.clearDatabase();
  });

  describe('createSession', () => {
    it('should create a session with valid token and expiration', async () => {
      const userId: string = testData.users[0].id;

      const sessionToken = await SessionService.createSession(userId);

      expect(sessionToken).toBeTruthy();
      expect(typeof sessionToken).toBe('string');
      expect(sessionToken.length).toBe(64); // 32 bytes in hex = 64 characters

      // Verify session was created in database
      const session = await prisma.sessao.findUnique({
        where: { token: sessionToken }
      });

      expect(session).toBeTruthy();
      expect(session?.usuario_id).toBe(userId);
      expect(session?.created_at).toBeTruthy();
      expect(session?.last_used_at).toBeTruthy();
      expect(session?.expires_at).toBeTruthy();
      
      // Verify expiration is ~24 hours from now
      const now = new Date();
      const expiresAt = session!.expires_at;
      const hoursDiff = (expiresAt.getTime() - now.getTime()) / (1000 * 60 * 60);
      expect(hoursDiff).toBeGreaterThan(23.9);
      expect(hoursDiff).toBeLessThan(24.1);
    });
  });


  describe('validateSession', () => {
    it('should update last_used_at when validating a session', async () => {
      const userId: string = testData.users[0].id;

      const sessionToken = await SessionService.createSession(userId);

      // Get initial last_used_at
      const initialSession = await prisma.sessao.findUnique({
        where: { token: sessionToken }
      });
      expect(initialSession).toBeTruthy();
      
      if (!initialSession || !initialSession.last_used_at) {
        throw new Error('Session not found or last_used_at is null');
      }
      
      const initialLastUsed = initialSession.last_used_at;

      // Wait a bit to ensure timestamp difference
      await new Promise(resolve => setTimeout(resolve, 100));

      // Validate session
      const validatedSession = await SessionService.validateSession(sessionToken);

      expect(validatedSession).toBeTruthy();
      expect(validatedSession?.usuario.id).toBe(userId);

      // Check that last_used_at was updated
      const updatedSession = await prisma.sessao.findUnique({
        where: { token: sessionToken }
      });
      
      expect(updatedSession).toBeTruthy();
      
      if (!updatedSession || !updatedSession.last_used_at) {
        throw new Error('Updated session not found or last_used_at is null');
      }
      
      expect(updatedSession.last_used_at.getTime()).toBeGreaterThan(initialLastUsed.getTime());
    });

    it('should return null for invalid session token', async () => {
      const result = await SessionService.validateSession('invalid-token-123');
      expect(result).toBeNull();
    });

    it('should delete and return null for expired session', async () => {
      const userId: string = testData.users[0].id;
      const sessionToken = await SessionService.createSession(userId);

      // Manually expire the session
      await prisma.sessao.update({
        where: { token: sessionToken },
        data: {
          expires_at: new Date(Date.now() - 1000) // 1 second ago
        }
      });

      const result = await SessionService.validateSession(sessionToken);
      expect(result).toBeNull();

      // Verify session was deleted
      const session = await prisma.sessao.findUnique({
        where: { token: sessionToken }
      });
      expect(session).toBeNull();
    });

    it('should return null for revoked session', async () => {
      const userId: string = testData.users[0].id;
      const sessionToken = await SessionService.createSession(userId);

      // Revoke the session
      await SessionService.revokeSession(sessionToken);

      const result = await SessionService.validateSession(sessionToken);
      expect(result).toBeNull();
    });

    it('should revoke session and mark device suspicious when fingerprint changes', async () => {
      const userId: string = testData.users[0].id;
      const originalFingerprint = 'fingerprint-abc123';
      const newFingerprint = 'fingerprint-xyz789';

      // Create session with original fingerprint
      const sessionToken = await SessionService.createSession(userId, originalFingerprint);

      // Get session ID
      const session = await prisma.sessao.findUnique({
        where: { token: sessionToken }
      });
      expect(session).toBeTruthy();
      const sessionId = session!.id;

      // Try to validate with different fingerprint
      const result = await SessionService.validateSession(sessionToken, newFingerprint);
      
      // Should return null due to suspicious activity
      expect(result).toBeNull();

      // Verify session was revoked
      const revokedSession = await prisma.sessao.findUnique({
        where: { token: sessionToken }
      });
      expect(revokedSession?.revoked).toBe(true);

      // Verify device was marked as suspicious
      const suspiciousDevice = await prisma.suspiciousDevice.findFirst({
        where: { sessao_id: sessionId }
      });
      expect(suspiciousDevice).toBeTruthy();
    });

    it('should allow validation when fingerprint matches', async () => {
      const userId: string = testData.users[0].id;
      const fingerprint = 'fingerprint-abc123';

      // Create session with fingerprint
      const sessionToken = await SessionService.createSession(userId, fingerprint);

      // Validate with same fingerprint
      const result = await SessionService.validateSession(sessionToken, fingerprint);
      
      expect(result).toBeTruthy();
      expect(result?.usuario.id).toBe(userId);
    });

    it('should allow validation when no fingerprint is provided', async () => {
      const userId: string = testData.users[0].id;

      // Create session without fingerprint
      const sessionToken = await SessionService.createSession(userId);

      // Validate without fingerprint
      const result = await SessionService.validateSession(sessionToken);
      
      expect(result).toBeTruthy();
      expect(result?.usuario.id).toBe(userId);
    });
  });

  describe('deleteSession', () => {
    it('should delete a session', async () => {
      const userId: string = testData.users[0].id;

      const sessionToken = await SessionService.createSession(userId);

      // Verify session exists
      let session = await prisma.sessao.findUnique({
        where: { token: sessionToken }
      });
      expect(session).toBeTruthy();

      // Delete session
      await SessionService.deleteSession(sessionToken);

      // Verify session is deleted
      session = await prisma.sessao.findUnique({
        where: { token: sessionToken }
      });
      expect(session).toBeNull();
    });

    it('should not throw error when deleting non-existent session', async () => {
      await expect(
        SessionService.deleteSession('non-existent-token')
      ).resolves.not.toThrow();
    });
  });

  describe('deleteAllUserSessions', () => {
    it('should delete all sessions for a user', async () => {
      const userId: string = testData.users[0].id;

      // Create multiple sessions
      await SessionService.createSession(userId);
      await SessionService.createSession(userId);
      await SessionService.createSession(userId);

      // Verify sessions were created
      let sessions = await prisma.sessao.findMany({
        where: { usuario_id: userId }
      });
      expect(sessions.length).toBe(3);

      // Delete all sessions
      await SessionService.deleteAllUserSessions(userId);

      // Verify all sessions are deleted
      sessions = await prisma.sessao.findMany({
        where: { usuario_id: userId }
      });
      expect(sessions.length).toBe(0);
    });
  });

  describe('cleanupExpiredSessions', () => {
    it('should delete expired sessions while preserving active sessions', async () => {
      const userId: string = testData.users[0].id;

      // Create an active session
      const activeToken = await SessionService.createSession(userId);

      // Create an expired session
      const expiredToken = await SessionService.createSession(userId);

      // Manually expire one session
      await prisma.sessao.update({
        where: { token: expiredToken },
        data: {
          expires_at: new Date(Date.now() - 1000) // 1 second ago
        }
      });

      // Cleanup expired sessions
      await SessionService.cleanupExpiredSessions();

      // Verify expired session is deleted
      const expiredSession = await prisma.sessao.findUnique({
        where: { token: expiredToken }
      });
      expect(expiredSession).toBeNull();

      // Verify active session still exists
      const activeSession = await prisma.sessao.findUnique({
        where: { token: activeToken }
      });
      expect(activeSession).toBeTruthy();
    });
  });

  describe('Multiple Users', () => {
    it('should manage sessions for different users independently', async () => {
      const user1Id = testData.users[0].id;
      const user2Id = testData.users[1].id;

      // User 1 creates sessions
      await SessionService.createSession(user1Id);
      await SessionService.createSession(user1Id);

      // User 2 creates session
      await SessionService.createSession(user2Id);

      // Verify User 1 has 2 sessions
      const user1Sessions = await prisma.sessao.findMany({
        where: { usuario_id: user1Id }
      });
      expect(user1Sessions.length).toBe(2);

      // Verify User 2 has 1 session
      const user2Sessions = await prisma.sessao.findMany({
        where: { usuario_id: user2Id }
      });
      expect(user2Sessions.length).toBe(1);
    });
  });
});

