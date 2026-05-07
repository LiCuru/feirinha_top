import { describe, it, expect, beforeEach } from '@jest/globals';
import { createEmailVerifyToken, verifyEmailVerifyToken } from '../../src/services/auth/emailVerificationService';
import { createPasswordResetToken, verifyPasswordResetToken, verifyAndConsumeToken } from '../../src/services/auth/passwordResetService';
import { TestSetup } from '../setup';
import { prisma } from '../../src/prismaClient';

describe('Email Services', () => {
  let testUserId: string;

  beforeEach(async () => {
    await TestSetup.clearDatabase();
    const testData = await TestSetup.seedTestData();
    testUserId = testData.users[0].id;
  });

  describe('Email Verification Token Service', () => {
    it('should create a valid email verification token', () => {
      const token = createEmailVerifyToken(testUserId, 3600);
      expect(token).toBeDefined();
      expect(typeof token).toBe('string');
      expect(token.split('.')).toHaveLength(3); // userId.expiry.signature
    });

    it('should verify a valid email verification token', () => {
      const token = createEmailVerifyToken(testUserId, 3600);
      const result = verifyEmailVerifyToken(token);
      
      expect(result.valid).toBe(true);
      expect(result.userId).toBe(testUserId);
      expect(result.reason).toBeUndefined();
    });

    it('should reject expired email verification token', () => {
      const token = createEmailVerifyToken(testUserId, -1); // Already expired
      const result = verifyEmailVerifyToken(token);
      
      expect(result.valid).toBe(false);
      expect(result.reason).toMatch(/expirado/i);
    });

    it('should reject tampered email verification token', () => {
      const token = createEmailVerifyToken(testUserId, 3600);
      const tamperedToken = token.slice(0, -5) + 'XXXXX'; // Tamper with signature
      const result = verifyEmailVerifyToken(tamperedToken);
      
      expect(result.valid).toBe(false);
      expect(result.reason).toBeDefined();
    });

    it('should reject invalid format email verification token', () => {
      const result = verifyEmailVerifyToken('invalid-token');
      
      expect(result.valid).toBe(false);
      expect(result.reason).toMatch(/Formato de token inválido/i);
    });
  });

  describe('Password Reset Token Service', () => {
    it('should create a valid password reset token', async () => {
      const token = await createPasswordResetToken(testUserId, 3600);
      expect(token).toBeDefined();
      expect(typeof token).toBe('string');
      expect(token.length).toBeGreaterThan(40); // Base64url encoded 32 bytes
      
      // Verify we can look it up and verify it
      const verifyResult = await verifyPasswordResetToken(token);
      expect(verifyResult.valid).toBe(true);
      expect(verifyResult.userId).toBe(testUserId);
    });

    it('should verify a valid password reset token', async () => {
      const token = await createPasswordResetToken(testUserId, 3600);
      const result = await verifyPasswordResetToken(token);
      
      expect(result.valid).toBe(true);
      expect(result.userId).toBe(testUserId);
      expect(result.reason).toBeUndefined();
    });

    it('should reject expired password reset token', async () => {
      const token = await createPasswordResetToken(testUserId, -1); // Already expired
      const result = await verifyPasswordResetToken(token);
      
      expect(result.valid).toBe(false);
      expect(result.reason).toBeDefined();
    });

    it('should reject non-existent password reset token', async () => {
      const result = await verifyPasswordResetToken('non-existent-token');
      
      expect(result.valid).toBe(false);
      expect(result.reason).toMatch(/Token inválido/i);
    });

    it('should reject already-used password reset token', async () => {
      const token = await createPasswordResetToken(testUserId, 3600);
      
      // Verify and consume token (marks as used)
      const consumeResult = await verifyAndConsumeToken(token);
      expect(consumeResult.valid).toBe(true);
      
      // Try to verify again - should fail
      const result = await verifyPasswordResetToken(token);
      
      expect(result.valid).toBe(false);
      expect(result.reason).toBeDefined();
      // Token could be "not found" or "already used" depending on implementation
    });

    it('should allow creating multiple tokens for same user', async () => {
      const token1 = await createPasswordResetToken(testUserId, 3600);
      const token2 = await createPasswordResetToken(testUserId, 3600);
      
      expect(token1).not.toBe(token2);
      
      const result1 = await verifyPasswordResetToken(token1);
      const result2 = await verifyPasswordResetToken(token2);
      
      expect(result1.valid).toBe(true);
      expect(result2.valid).toBe(true);
    });

    it('should clean up old expired tokens', async () => {
      // Create an expired token
      const expiredToken = await createPasswordResetToken(testUserId, -3600); // Expired 1 hour ago
      
      // Create a fresh token
      const validToken = await createPasswordResetToken(testUserId, 3600);
      
      // Simulate cleanup by manually deleting expired tokens
      const deleteResult = await prisma.passwordResetToken.deleteMany({
        where: {
          expires_at: {
            lt: new Date()
          }
        }
      });
      
      // Check that at least one expired token was deleted
      expect(deleteResult.count).toBeGreaterThan(0);
      
      // Check that valid token still works
      const validResult = await verifyPasswordResetToken(validToken);
      expect(validResult.valid).toBe(true);
    });
  });

  describe('Email Verification Integration', () => {
    it('should verify user email after token validation', async () => {
      // Create unverified user
      const { createUserWithPassword } = await import('../helpers/testHelpers');
      const user = await createUserWithPassword({
        email: 'integration-test@example.com',
        senha: 'TestPass123@'
      });

      // Create name entry
      await prisma.usuarioNome.create({
        data: {
          usuario_id: user.id,
          nome: 'Integration Test'
        }
      });

      // Verify user is unverified initially
      let userRecord = await prisma.usuario.findUnique({
        where: { id: user.id }
      });
      expect(userRecord?.email_validado).toBeFalsy();

      // Generate and verify token
      const token = createEmailVerifyToken(user.id, 3600);
      const verifyResult = verifyEmailVerifyToken(token);
      expect(verifyResult.valid).toBe(true);

      // Mark email as verified
      await prisma.usuario.update({
        where: { id: user.id },
        data: { email_validado: true }
      });

      // Verify user is now verified
      userRecord = await prisma.usuario.findUnique({
        where: { id: user.id }
      });
      expect(userRecord?.email_validado).toBe(true);
    });
  });

  describe('Password Reset Integration', () => {
    it('should complete password reset token lifecycle', async () => {      
      // Create reset token
      const token = await createPasswordResetToken(testUserId, 3600);
      
      // Verify and consume token in one operation
      const consumeResult = await verifyAndConsumeToken(token);
      expect(consumeResult.valid).toBe(true);
      expect(consumeResult.userId).toBe(testUserId);

      // Verify token can't be reused - should fail
      const reVerifyResult = await verifyPasswordResetToken(token);
      expect(reVerifyResult.valid).toBe(false);
      expect(reVerifyResult.reason).toBeDefined();
    });

    it('should allow multiple password reset tokens for same user', async () => {
      const token1 = await createPasswordResetToken(testUserId, 3600);
      const token2 = await createPasswordResetToken(testUserId, 3600);
      
      expect(token1).not.toBe(token2);
      
      // Both should be valid
      const result1 = await verifyPasswordResetToken(token1);
      const result2 = await verifyPasswordResetToken(token2);
      
      expect(result1.valid).toBe(true);
      expect(result2.valid).toBe(true);
      
      // Consume first token
      await verifyAndConsumeToken(token1);
      
      // First should be invalid, second still valid
      const result1Used = await verifyPasswordResetToken(token1);
      const result2Valid = await verifyPasswordResetToken(token2);
      
      expect(result1Used.valid).toBe(false);
      expect(result2Valid.valid).toBe(true);
    });
  });
});
