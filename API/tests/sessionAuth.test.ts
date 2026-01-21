
// tests/sessionAuth.test.ts
import request from 'supertest';
import { app } from './test-app';
import { TestSetup } from './setup';
import { describe, it, expect, beforeEach, afterEach } from '@jest/globals';

describe('Session Authentication Middleware - Token Validation', () => {
  let testData: any;
  let sessionToken: string;
  let userId: string;

  beforeEach(async () => {
    await TestSetup.clearDatabase();
    testData = await TestSetup.seedTestData();
    userId = testData.users[0].id;
    sessionToken = await TestSetup.createTestSession(userId);
  });

  afterEach(async () => {
    await TestSetup.clearDatabase();
  });

  describe('Token Mismatch Detection', () => {
    it('should accept request with only Authorization header', async () => {
      const response = await request(app)
        .get('/auth/me')
        .set('Authorization', `Bearer ${sessionToken}`)
        .expect(200);

      expect(response.body).toHaveProperty('user');
      expect(response.body.user.id).toBe(userId);
    });

    it('should accept request with only session cookie', async () => {
      const response = await request(app)
        .get('/auth/me')
        .set('Cookie', `session=${sessionToken}`)
        .expect(200);

      expect(response.body).toHaveProperty('user');
      expect(response.body.user.id).toBe(userId);
    });

    it('should accept request when both header and cookie contain same token', async () => {
      const response = await request(app)
        .get('/auth/me')
        .set('Authorization', `Bearer ${sessionToken}`)
        .set('Cookie', `session=${sessionToken}`)
        .expect(200);

      expect(response.body).toHaveProperty('user');
      expect(response.body.user.id).toBe(userId);
    });

    it('should reject request when header and cookie contain different tokens', async () => {
      const differentToken = await TestSetup.createTestSession(userId);

      const response = await request(app)
        .get('/auth/me')
        .set('Authorization', `Bearer ${sessionToken}`)
        .set('Cookie', `session=${differentToken}`)
        .expect(401);

      expect(response.body).toHaveProperty('error', 'Token mismatch entre header e cookie');
    });

    it('should reject token mismatch on authenticated POST request', async () => {
      const differentToken = await TestSetup.createTestSession(userId);

      const response = await request(app)
        .post('/auth/logout')
        .set('Authorization', `Bearer ${sessionToken}`)
        .set('Cookie', `session=${differentToken}`)
        .expect(401);

      expect(response.body).toHaveProperty('error', 'Token mismatch entre header e cookie');
    });

    it('should reject token mismatch on authenticated PUT request', async () => {
      const differentToken = await TestSetup.createTestSession(userId);

      const response = await request(app)
        .put('/auth/change-password')
        .set('Authorization', `Bearer ${sessionToken}`)
        .set('Cookie', `session=${differentToken}`)
        .send({
          senhaAtual: 'TestPass123@',
          novaSenha: 'NewPass456@'
        })
        .expect(401);

      expect(response.body).toHaveProperty('error', 'Token mismatch entre header e cookie');
    });

    it('should reject token mismatch on authenticated DELETE request', async () => {
      const differentToken = await TestSetup.createTestSession(userId);

      const response = await request(app)
        .delete('/auth/me')
        .set('Authorization', `Bearer ${sessionToken}`)
        .set('Cookie', `session=${differentToken}`)
        .expect(401);

      expect(response.body).toHaveProperty('error', 'Token mismatch entre header e cookie');
    });
  });

  describe('Optional Authentication - Token Mismatch', () => {
    it('should skip authentication on token mismatch for optional auth endpoints', async () => {
      const differentToken = await TestSetup.createTestSession(userId);

      // GET /posts is a public endpoint with optional auth
      const response = await request(app)
        .get('/posts')
        .set('Authorization', `Bearer ${sessionToken}`)
        .set('Cookie', `session=${differentToken}`)
        .expect(200);

      // Should succeed but not be authenticated (no user context)
      expect(response.body).toBeDefined();
      // Response should not include user-specific data when auth fails
    });
  });

  describe('Security - Prevent Token Confusion Attacks', () => {
    it('should prevent session fixation via mismatched tokens', async () => {
      // Create a session for a different user
      const otherUserId = testData.users[1].id;
      const otherUserToken = await TestSetup.createTestSession(otherUserId);

      // Try to authenticate with user1's header token and user2's cookie
      const response = await request(app)
        .get('/auth/me')
        .set('Authorization', `Bearer ${sessionToken}`) // User 1's token
        .set('Cookie', `session=${otherUserToken}`)    // User 2's token
        .expect(401);

      expect(response.body).toHaveProperty('error', 'Token mismatch entre header e cookie');
    });

    it('should prevent CSRF via token validation', async () => {
      // Attacker tries to use stolen cookie with their own header token
      const attackerToken = 'fake_token_12345';

      const response = await request(app)
        .get('/auth/me')
        .set('Authorization', `Bearer ${attackerToken}`)
        .set('Cookie', `session=${sessionToken}`)
        .expect(401);

      expect(response.body).toHaveProperty('error', 'Token mismatch entre header e cookie');
    });
  });

  describe('Backward Compatibility', () => {
    it('should work with legacy clients using only Authorization header', async () => {
      const response = await request(app)
        .get('/auth/me')
        .set('Authorization', `Bearer ${sessionToken}`)
        .expect(200);

      expect(response.body).toHaveProperty('user');
      expect(response.body.user.id).toBe(userId);
    });

    it('should work with web clients using only cookies', async () => {
      const response = await request(app)
        .get('/auth/me')
        .set('Cookie', `session=${sessionToken}`)
        .expect(200);

      expect(response.body).toHaveProperty('user');
      expect(response.body.user.id).toBe(userId);
    });

    it('should work with clients that send both (same token)', async () => {
      const response = await request(app)
        .get('/auth/me')
        .set('Authorization', `Bearer ${sessionToken}`)
        .set('Cookie', `session=${sessionToken}`)
        .expect(200);

      expect(response.body).toHaveProperty('user');
      expect(response.body.user.id).toBe(userId);
    });
  });

  describe('Error Cases', () => {
    it('should return 401 when no token provided', async () => {
      const response = await request(app)
        .get('/auth/me')
        .expect(401);

      expect(response.body).toHaveProperty('error', 'Token de sessão não fornecido');
    });

    it('should return 401 for invalid token in header', async () => {
      const response = await request(app)
        .get('/auth/me')
        .set('Authorization', 'Bearer invalid_token_123')
        .expect(401);

      expect(response.body).toHaveProperty('error', 'Token de sessão inválido');
    });

    it('should return 401 for invalid token in cookie', async () => {
      const response = await request(app)
        .get('/auth/me')
        .set('Cookie', 'session=invalid_token_123')
        .expect(401);

      expect(response.body).toHaveProperty('error', 'Token de sessão inválido');
    });

    it('should detect token mismatch before validating either token', async () => {
      // Both tokens are invalid, but mismatch should be detected first
      const response = await request(app)
        .get('/auth/me')
        .set('Authorization', 'Bearer invalid_token_1')
        .set('Cookie', 'session=invalid_token_2')
        .expect(401);

      expect(response.body).toHaveProperty('error', 'Token mismatch entre header e cookie');
    });
  });
});
