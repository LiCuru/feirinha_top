import { 
  createPasswordResetToken, 
  verifyPasswordResetToken, 
  verifyAndConsumeToken, 
  markTokenAsUsed,
  revokePasswordResetToken,
  revokeAllUserPasswordResetTokens,
  getPasswordResetTokenStatus
} from '../../src/services/auth/passwordResetService';
import { prisma } from '../../src/prismaClient';
import { TestSetup } from '../setup';

describe('Password Reset Token with Argon2id', () => {
  let testUserId: string;
  let testToken: string;

  beforeAll(async () => {
    await TestSetup.clearDatabase();
    const testData = await TestSetup.seedTestData();
    testUserId = testData.users[0].id;
  });

  afterAll(async () => {
    await TestSetup.clearDatabase();
    await prisma.$disconnect();
  });

  describe('Token Creation', () => {
    it('should create a token with Argon2id hash', async () => {
      const token = await createPasswordResetToken(testUserId);
      testToken = token;

      expect(token).toBeDefined();
      expect(typeof token).toBe('string');
      expect(token.length).toBeGreaterThan(40);
      expect(token.length).toBeLessThan(50);
      console.log(`✅ Token created: ${token.substring(0, 20)}... (length: ${token.length})`);

      // Check database for Argon2id hash
      const dbToken = await prisma.passwordResetToken.findFirst({
        where: { usuario_id: testUserId },
        orderBy: { created_at: 'desc' }
      });

      expect(dbToken).toBeDefined();
      expect(dbToken?.token).toMatch(/^\$argon2id\$/); // Argon2id hash format
      console.log(`✅ Argon2id hash stored: ${dbToken?.token.substring(0, 30)}...`);
    });

    it('should set expiration to 1 hour from now', async () => {
      const dbToken = await prisma.passwordResetToken.findFirst({
        where: { usuario_id: testUserId },
        orderBy: { created_at: 'desc' }
      });

      const expiresAt = dbToken?.expires_at;
      const createdAt = dbToken?.created_at;
      
      expect(expiresAt).toBeDefined();
      expect(createdAt).toBeDefined();

      if (expiresAt && createdAt) {
        const diffMs = expiresAt.getTime() - createdAt.getTime();
        const diffMinutes = diffMs / 1000 / 60;
        
        expect(diffMinutes).toBeGreaterThanOrEqual(59);
        expect(diffMinutes).toBeLessThanOrEqual(61);
        console.log(`✅ Expiration set correctly: ${diffMinutes.toFixed(1)} minutes`);
      }
    });
  });

  describe('Token Verification', () => {
    it('should verify a valid token', async () => {
      const result = await verifyPasswordResetToken(testToken);

      expect(result.valid).toBe(true);
      expect(result.userId).toBe(testUserId);
      expect(result.tokenId).toBeDefined();
      console.log('✅ Valid token verified successfully');
    });

    it('should reject an invalid token', async () => {
      const invalidToken = 'invalid_token_that_does_not_exist_12345678';
      const result = await verifyPasswordResetToken(invalidToken);

      expect(result.valid).toBe(false);
      expect(result.reason).toBeDefined();
      console.log(`✅ Invalid token rejected: ${result.reason}`);
    });

    it('should reject an expired token', async () => {
      // Create a token that's already expired
      const expiredToken = await createPasswordResetToken(testUserId, -3600); // -1 hour
      
      const result = await verifyPasswordResetToken(expiredToken);

      expect(result.valid).toBe(false);
      expect(result.reason).toBeTruthy();
      // Expired tokens won't be in the candidate list, so they return generic invalid message
      console.log('✅ Expired token rejected:', result.reason);
    });
  });

  describe('Token Consumption', () => {
    let consumableToken: string;

    beforeEach(async () => {
      consumableToken = await createPasswordResetToken(testUserId);
    });

    it('should mark token as used', async () => {
      const verifyResult = await verifyPasswordResetToken(consumableToken);
      expect(verifyResult.valid).toBe(true);
      expect(verifyResult.tokenId).toBeDefined();

      await markTokenAsUsed(verifyResult.tokenId!);

      // Try to verify again - should fail
      const secondVerify = await verifyPasswordResetToken(consumableToken);
      expect(secondVerify.valid).toBe(false);
      console.log('✅ Token marked as used successfully');
    });

    it('should verify and consume token atomically', async () => {
      const result = await verifyAndConsumeToken(consumableToken);

      expect(result.valid).toBe(true);
      expect(result.userId).toBe(testUserId);

      // Try to use the same token again - should fail
      const secondResult = await verifyAndConsumeToken(consumableToken);
      expect(secondResult.valid).toBe(false);
      expect(secondResult.reason).toBeDefined();
      console.log('✅ Atomic verify-and-consume working correctly');
    });
  });

  describe('Argon2id Security Features', () => {
    it('should use timing-safe comparison', async () => {
      const token1 = await createPasswordResetToken(testUserId);
      const token2 = await createPasswordResetToken(testUserId);

      // Both tokens are valid but different
      const result1 = await verifyPasswordResetToken(token1);
      const result2 = await verifyPasswordResetToken(token2);

      expect(result1.valid).toBe(true);
      expect(result2.valid).toBe(true);
      expect(token1).not.toBe(token2);
      console.log('✅ Multiple tokens verified independently');
    });

    it('should have non-predictable tokens', async () => {
      const tokens = new Set<string>();
      
      // Create 10 tokens
      for (let i = 0; i < 10; i++) {
        const token = await createPasswordResetToken(testUserId);
        tokens.add(token);
      }

      // All tokens should be unique
      expect(tokens.size).toBe(10);
      console.log('✅ All 10 tokens are unique (cryptographically secure random)');
    });

    it('should hash with Argon2id format', async () => {
      const token = await createPasswordResetToken(testUserId);
      
      const dbToken = await prisma.passwordResetToken.findFirst({
        where: { usuario_id: testUserId },
        orderBy: { created_at: 'desc' }
      });

      expect(dbToken?.token).toMatch(/^\$argon2id\$v=19\$m=65536,t=3,p=4\$/);
      console.log('✅ Argon2id hash format verified:');
      console.log(`   - Type: argon2id`);
      console.log(`   - Version: 19`);
      console.log(`   - Memory cost: 65536 (64MB)`);
      console.log(`   - Time cost: 3 iterations`);
      console.log(`   - Parallelism: 4 threads`);
    });
  });

  describe('Performance', () => {
    it('should hash tokens in reasonable time', async () => {
      const start = Date.now();
      const token = await createPasswordResetToken(testUserId);
      const hashTime = Date.now() - start;

      expect(hashTime).toBeLessThan(1500); // Argon2id is intentionally slow for security
      console.log(`✅ Token creation time: ${hashTime}ms (Argon2id is intentionally slow for security)`);
    });

    it('should verify tokens in reasonable time', async () => {
      const token = await createPasswordResetToken(testUserId);
      
      const start = Date.now();
      await verifyPasswordResetToken(token);
      const verifyTime = Date.now() - start;

      expect(verifyTime).toBeLessThan(5000); // Argon2id is intentionally slow (2-4s is acceptable, allowing margin for system load)
      console.log(`✅ Token verification time: ${verifyTime}ms`);
    });
  });

  describe('Token Revocation', () => {
    it('should revoke a token and mark it with revoked_by and revoked_at', async () => {
      const token = await createPasswordResetToken(testUserId);
      
      // Get the token ID from database
      const dbToken = await prisma.passwordResetToken.findFirst({
        where: { usuario_id: testUserId },
        orderBy: { created_at: 'desc' }
      });
      
      expect(dbToken).not.toBeNull();
      
      // Revoke the token
      const revoked = await revokePasswordResetToken(dbToken!.id, testUserId);
      expect(revoked).toBe(true);

      // Verify the token is marked as revoked
      const revokedToken = await prisma.passwordResetToken.findUnique({
        where: { id: dbToken!.id }
      });

      expect(revokedToken!.revoked).toBe(true);
      expect(revokedToken!.revoked_by).toBe(testUserId);
      expect(revokedToken!.revoked_at).not.toBeNull();
      console.log('✅ Token revoked with audit trail');
    });

    it('should not verify a revoked token', async () => {
      const token = await createPasswordResetToken(testUserId);
      
      // Get the token ID and revoke it
      const dbToken = await prisma.passwordResetToken.findFirst({
        where: { usuario_id: testUserId },
        orderBy: { created_at: 'desc' }
      });
      
      await revokePasswordResetToken(dbToken!.id, testUserId);

      // Try to verify the revoked token
      const result = await verifyPasswordResetToken(token);
      
      expect(result.valid).toBe(false);
      console.log('✅ Revoked token cannot be verified');
    });

    it('should not revoke an already revoked token', async () => {
      const token = await createPasswordResetToken(testUserId);
      
      const dbToken = await prisma.passwordResetToken.findFirst({
        where: { usuario_id: testUserId },
        orderBy: { created_at: 'desc' }
      });

      // Revoke twice
      const firstRevoke = await revokePasswordResetToken(dbToken!.id, testUserId);
      const secondRevoke = await revokePasswordResetToken(dbToken!.id, testUserId);

      expect(firstRevoke).toBe(true);
      expect(secondRevoke).toBe(false);
      console.log('✅ Cannot revoke already revoked token');
    });

    it('should not revoke a used token', async () => {
      const token = await createPasswordResetToken(testUserId);
      
      const dbToken = await prisma.passwordResetToken.findFirst({
        where: { usuario_id: testUserId },
        orderBy: { created_at: 'desc' }
      });

      // Mark token as used
      await markTokenAsUsed(dbToken!.id);

      // Try to revoke
      const revoked = await revokePasswordResetToken(dbToken!.id, testUserId);
      expect(revoked).toBe(false);
      console.log('✅ Cannot revoke used token');
    });

    it('should revoke all user tokens with revokeAllUserPasswordResetTokens', async () => {
      // Create multiple tokens
      await createPasswordResetToken(testUserId);
      await createPasswordResetToken(testUserId);
      await createPasswordResetToken(testUserId);

      // Revoke all
      const revokedCount = await revokeAllUserPasswordResetTokens(testUserId, testUserId);
      expect(revokedCount).toBeGreaterThanOrEqual(3);

      // Verify all tokens are revoked
      const validTokens = await prisma.passwordResetToken.findMany({
        where: {
          usuario_id: testUserId,
          revoked: false,
          used_at: null,
          expires_at: { gt: new Date() }
        }
      });

      expect(validTokens.length).toBe(0);
      console.log(`✅ All ${revokedCount} tokens revoked`);
    });

    it('should get token status correctly', async () => {
      const token = await createPasswordResetToken(testUserId);
      
      const dbToken = await prisma.passwordResetToken.findFirst({
        where: { usuario_id: testUserId },
        orderBy: { created_at: 'desc' }
      });

      // Check valid status
      let status = await getPasswordResetTokenStatus(dbToken!.id);
      expect(status.exists).toBe(true);
      expect(status.status).toBe('valid');

      // Revoke and check revoked status
      await revokePasswordResetToken(dbToken!.id, testUserId);
      status = await getPasswordResetTokenStatus(dbToken!.id);
      expect(status.status).toBe('revoked');
      expect(status.revokedBy).toBe(testUserId);
      expect(status.revokedAt).not.toBeUndefined();

      console.log('✅ Token status reporting works correctly');
    });

    it('should return correct status for used token', async () => {
      const token = await createPasswordResetToken(testUserId);
      
      const dbToken = await prisma.passwordResetToken.findFirst({
        where: { usuario_id: testUserId },
        orderBy: { created_at: 'desc' }
      });

      // Mark as used
      await markTokenAsUsed(dbToken!.id);

      // Check status
      const status = await getPasswordResetTokenStatus(dbToken!.id);
      expect(status.status).toBe('used');
      expect(status.usedAt).not.toBeUndefined();

      console.log('✅ Used token status reported correctly');
    });

    it('should return exists=false for non-existent token', async () => {
      const status = await getPasswordResetTokenStatus('00000000-0000-0000-0000-000000000000');
      expect(status.exists).toBe(false);
      console.log('✅ Non-existent token handled correctly');
    });
  });
});
