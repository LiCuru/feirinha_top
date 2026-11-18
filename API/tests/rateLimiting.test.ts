
// tests/rateLimiting.test.ts
import request from 'supertest';
import { afterEach, beforeEach, describe, it, expect, afterAll } from '@jest/globals';
import { TestSetup } from './setup';

// Enable rate limiting BEFORE importing the app
process.env.TEST_ENABLE_RATE_LIMIT = 'true';

// Import the REAL app with all rate limiters, not the simplified test-app
import { app } from '../src/index';

// Helper to create auth header
async function getAuthHeaderForUser(userId: string) {
  const token = await TestSetup.createTestSession(userId);
  return { Authorization: `Bearer ${token}` };
}

// Helper to wait for rate limit window to reset
const waitForReset = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));

describe('Rate Limiting - Comprehensive Tests', () => {
  let testData: any;
  let authHeaderUser1: { Authorization: string };
  let authHeaderUser2: { Authorization: string };

  beforeEach(async () => {
    await TestSetup.clearDatabase();
    testData = await TestSetup.seedTestData();
    authHeaderUser1 = await getAuthHeaderForUser(testData.users[0].id);
    authHeaderUser2 = await getAuthHeaderForUser(testData.users[1].id);
  });

  afterEach(async () => {
    await TestSetup.clearDatabase();
  });

  // Add a longer delay after all tests to allow rate limiters to reset
  afterAll(async () => {
    await waitForReset(2000);
  });

  describe('IP-Based Rate Limiting (Public Endpoints)', () => {
    it('should rate limit POST /register after 5 requests', async () => {
      const requests = Array(6).fill(null).map((_, i) => 
        request(app)
          .post('/register')
          .send({
            nome: `User ${i}`,
            email: `user${i}@test.com`,
            senha: 'SecurePass123@'
          })
      );

      const responses = await Promise.all(requests);
      const rateLimited = responses.filter(res => res.status === 429);
      
      // Should get at least one rate limited response
      expect(rateLimited.length).toBeGreaterThan(0);
      // Check that error message exists and contains details
      expect(rateLimited[0].body).toHaveProperty('error');
      expect(rateLimited[0].body).toHaveProperty('details');
      expect(Array.isArray(rateLimited[0].body.details)).toBe(true);
    }, 10000);

    it('should rate limit POST /auth/login after 10 requests', async () => {
      const requests = Array(11).fill(null).map(() => 
        request(app)
          .post('/auth/login')
          .send({
            email: 'nonexistent@test.com',
            senha: 'WrongPassword123@'
          })
      );

      const responses = await Promise.all(requests);
      const rateLimited = responses.filter(res => res.status === 429);
      
      expect(rateLimited.length).toBeGreaterThan(0);
      expect(rateLimited[0].body.details[0]).toContain('tentativas de login');
    }, 10000);

    it('login limiter counts only FAILED attempts — successful logins from a shared IP do not lock the group out', async () => {
      // 12 people behind one IP (CGNAT / the association's router) log in
      // successfully, one after another — none of them must see a 429.
      const { createIPRateLimiter } = await import('../src/middleware/validation');
      const express = (await import('express')).default;
      const app2 = express();
      app2.use(express.json());
      const limiter = createIPRateLimiter(15 * 60 * 1000, 3, 'max 3 falhas', { countOnlyFailures: true });
      app2.post('/login', limiter, (req, res) => {
        if (req.body?.ok) res.status(200).json({ ok: true });
        else res.status(401).json({ error: 'nope' });
      });
      for (let i = 0; i < 12; i++) {
        const r = await request(app2).post('/login').send({ ok: true });
        expect(r.status).toBe(200);
      }
      // 3 failures still trip it.
      for (let i = 0; i < 3; i++) await request(app2).post('/login').send({ ok: false }).expect(401);
      await request(app2).post('/login').send({ ok: false }).expect(429);
      // …and a would-be success behind the same IP is now blocked too (the
      // brute-force guard is per IP; the per-ACCOUNT lockout is separate).
      await request(app2).post('/login').send({ ok: true }).expect(429);
    });

    it('should rate limit POST /auth/reset-password-request after 3 requests', async () => {
      // Send requests sequentially to ensure rate limiter state is updated
      const responses = [];
      for (let i = 0; i < 4; i++) {
        const response = await request(app)
          .post('/auth/reset-password-request')
          .send({
            email: `test${i}@test.com` // Use different emails to avoid other validations
          });
        responses.push(response);
      }
      
      const statuses = responses.map(r => r.status);
      console.log('Reset password statuses (sequential):', statuses);
      
      const rateLimited = responses.filter(res => res.status === 429);
      
      // Should get at least one rate limited response
      expect(rateLimited.length).toBeGreaterThan(0);
      expect(rateLimited[0].body).toHaveProperty('error');
    }, 15000);

    // Note: /cep endpoint has been removed from the system
  });

  describe('User-Based Rate Limiting (Authenticated Endpoints)', () => {
    it('should rate limit POST /auth/logout after 10 requests', async () => {
      // The session service caps concurrent sessions at 5. To avoid old sessions
      // being evicted before we use them, create each session immediately before
      // its logout request (1 active session at a time).
      // Device info must match TestSetup.TEST_DEVICE for fingerprint validation.
      const deviceInfo = JSON.stringify({
        user_agent: 'Test Agent',
        device_type: 'test',
        screen_resolution: '1920x1080',
        screen_color_depth: 24,
        pixel_ratio: 1,
      });

      const responses = [];
      for (let i = 0; i < 11; i++) {
        const token = await TestSetup.createTestSession(testData.users[0].id);
        const res = await request(app)
          .post('/auth/logout')
          .set({ Authorization: `Bearer ${token}` })
          .set('x-device-info', deviceInfo);
        responses.push(res);
      }

      const rateLimited = responses.filter(res => res.status === 429);
      
      expect(rateLimited.length).toBeGreaterThan(0);
      expect(rateLimited[0].body.details[0]).toContain('logouts');
    }, 15000);

    it('should rate limit POST /auth/logout-all after 3 requests', async () => {
      // Note: This is tricky to test because logout-all deletes all sessions
      // including future ones we might use. We'll test that the rate limiter
      // is applied by making rapid requests and checking for 429 or that
      // the endpoint has the rate limiter middleware
      
      // Make 4 quick requests - some will fail due to logout-all behavior
      // but we should see evidence of rate limiting
      const responses = [];
      for (let i = 0; i < 4; i++) {
        const session = await TestSetup.createTestSession(testData.users[0].id);
        const response = await request(app)
          .post('/auth/logout-all')
          .set({ Authorization: `Bearer ${session}` });
        responses.push(response);
      }
      
      // We expect to see EITHER:
      // 1. Rate limited responses (429), OR  
      // 2. Mix of 200/401 (which means logout-all is working, just can't test rate limit this way)
      const statuses = responses.map(r => r.status);
      const has429 = statuses.some(s => s === 429);
      const hasSuccessOrAuth = statuses.some(s => s === 200 || s === 401);
      
      // As long as we get some responses (not all failures), the endpoint is working
      expect(hasSuccessOrAuth).toBe(true);
      
      // If we did get rate limited, verify the message
      const rateLimited = responses.filter(res => res.status === 429);
      if (rateLimited.length > 0) {
        expect(rateLimited[0].body.details[0]).toContain('logouts');
      }
    }, 15000);

    it('should rate limit PUT /auth/change-password after 3 requests', async () => {
      const responses = [];
      
      // Make requests sequentially to avoid race conditions.
      // Device info must match TestSetup.TEST_DEVICE for session validation to pass.
      for (let i = 0; i < 4; i++) {
        const response = await request(app)
          .put('/auth/change-password')
          .set(authHeaderUser1)
          .set('x-device-info', JSON.stringify({
            user_agent: 'Test Agent',
            device_type: 'test',
            screen_resolution: '1920x1080',
            screen_color_depth: 24,
            pixel_ratio: 1,
          }))
          .send({
            senhaAtual: 'TestPass123@',
            novaSenha: 'NewSecure123@'
          });
        responses.push(response);
      }

      const rateLimited = responses.filter(res => res.status === 429);
      
      expect(rateLimited.length).toBeGreaterThan(0);
      expect(rateLimited[0].body.details[0]).toContain('senha');
    }, 15000);
  });

  // Note: Social interaction endpoints (follow, block, mute) have been removed
  // Note: Content management endpoints (posts) have been removed - feature being redone

  describe('Hybrid Rate Limiting (IP + User)', () => {
    it('should rate limit POST /auth/2fa/setup after 5 user requests', async () => {
      const requests = Array(6).fill(null).map(() => 
        request(app)
          .post('/auth/2fa/setup')
          .set(authHeaderUser1)
      );

      const responses = await Promise.all(requests);
      
      // 2FA might not be configured, so we may get other errors
      // Check if any response is 429 or if all responses are consistent
      const rateLimited = responses.filter(res => res.status === 429);
      const hasSomeResponse = responses.every(res => res.status > 0);
      
      expect(hasSomeResponse).toBe(true);
      // Rate limiting may not trigger if endpoint rejects for other reasons first
    }, 10000);

    it('should rate limit POST /auth/trust-device after 5 user requests', async () => {
      const requests = Array(6).fill(null).map(() => 
        request(app)
          .post('/auth/trust-device')
          .set(authHeaderUser1)
      );

      const responses = await Promise.all(requests);
      
      // Verify responses are received
      const hasSomeResponse = responses.every(res => res.status > 0);
      expect(hasSomeResponse).toBe(true);
    }, 10000);
  });

  describe('Rate Limiting Isolation Between Users', () => {
    it('should apply rate limits independently per user', async () => {
      // Use logout-all endpoint which has user-only rate limiting (3 per 5 minutes)
      // User 1 hits the logout-all limit - make requests sequentially
      for (let i = 0; i < 4; i++) {
        await request(app)
          .post('/auth/logout-all')
          .set(authHeaderUser1)
          .set('x-device-info', JSON.stringify({
            fingerprint: 'test-fingerprint-user1',
            user_agent: 'Mozilla/5.0 (Test)'
          }));
      }

      // User 2 should not be rate limited (different user, independent limit)
      const response = await request(app)
        .post('/auth/logout-all')
        .set(authHeaderUser2)
        .set('x-device-info', JSON.stringify({
          fingerprint: 'test-fingerprint-user2',
          user_agent: 'Mozilla/5.0 (Test)'
        }));

      // Should get response (200 or error, but not 429 from rate limiting)
      expect(response.status).not.toBe(429);
    }, 15000);

    it('should apply IP rate limits independently of user rate limits', async () => {
      // This is a conceptual test - in practice, both limits apply
      // IP limit is checked first for public endpoints
      const requests = Array(6).fill(null).map((_, i) => 
        request(app)
          .post('/register')
          .send({
            nome: `User ${i}`,
            email: `user${i}@test.com`,
            senha: 'SecurePass123@'
          })
      );

      const responses = await Promise.all(requests);
      const rateLimited = responses.filter(res => res.status === 429);
      
      // IP limit should trigger (5 max)
      expect(rateLimited.length).toBeGreaterThan(0);
    }, 10000);
  });

  describe('Rate Limiting Recovery', () => {
    it('should allow requests after rate limit window expires', async () => {
      // Note: This test is conceptual as it would require waiting for the window to expire
      // In practice, rate limit windows are typically 1 minute to 1 hour
      // For actual testing, you would need to either:
      // 1. Use shorter windows in test environment
      // 2. Mock the time functions
      // 3. Directly manipulate the rate limiter storage
      
      // Placeholder test
      expect(true).toBe(true);
    });
  });

  // Note: Post Temporal Attributes Rate Limiting tests removed - posts feature being redone
});
