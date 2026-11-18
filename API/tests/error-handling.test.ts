
// tests/error-handling.test.ts
import request from 'supertest';
import { afterEach, beforeEach, describe, it, expect } from '@jest/globals';
// Enable rate limiting only for this suite before importing the app
process.env.TEST_ENABLE_RATE_LIMIT = 'true';
const { app } = require('./test-app');
import { TestSetup } from './setup';
import { prisma } from '../src/prismaClient';

// Test device info for authenticated requests — must match TestSetup.TEST_DEVICE
// so that session fingerprint validation passes.
const TEST_DEVICE_INFO = JSON.stringify({
  user_agent: 'Test Agent',
  device_type: 'test',
  screen_resolution: '1920x1080',
  screen_color_depth: 24,
  pixel_ratio: 1,
});

// Helper to create an auth header for a given user index from seeded data
async function getAuthHeaderForUser(userId: string) {
  const token = await TestSetup.createTestSession(userId);
  return { Authorization: `Bearer ${token}` };
}

// O limitador de cadastro é POR IP e o bloco "Rate Limiting" acima o esgota de
// propósito. Os casos abaixo testam validação, não o limitador: cada requisição
// chega com um IP próprio. (Nos testes a conexão vem de 127.0.0.1, que é um
// proxy confiável para o Express — por isso o X-Forwarded-For vale aqui; de
// uma origem não confiável ele é ignorado. Ver utils/getClientIP.ts.)
let _ip = 0;
const ipProprio = () => `198.51.100.${(_ip++ % 250) + 1}`;


describe('Error Handling and Edge Cases', () => {
  let testData: any;
  let authHeaderUser1: { Authorization: string };

  beforeEach(async () => {
    await TestSetup.clearDatabase();
    testData = await TestSetup.seedTestData();
    authHeaderUser1 = await getAuthHeaderForUser(testData.users[0].id);
  });

  afterEach(async () => {
    await TestSetup.clearDatabase();
  });

  describe('Rate Limiting', () => {
    it('should apply rate limiting to registration endpoint', async () => {
      const userData = {
        nome: 'Rate Test User',
        email: 'ratetest@example.com',
        senha: 'RateTest123@'
      };

      // Make multiple rapid requests (should trigger rate limiting)
      const requests = Array(6).fill(null).map((_, i) => 
        request(app)
          .post('/register')
          .send({
            ...userData,
            email: `ratetest${i}@example.com`
          })
      );

      const responses = await Promise.all(requests);
      
      // Some requests should be rate limited (429 status)
      const rateLimitedResponses = responses.filter(res => res.status === 429);
      expect(rateLimitedResponses.length).toBeGreaterThan(0);
    }, 10000); // Increase timeout for this test

    it('should apply rate limiting to login endpoint', async () => {
      // Make multiple rapid login attempts with wrong credentials
      const loginAttempts = Array(11).fill(null).map(() =>
        request(app)
          .post('/auth/login')
          .send({
            email: 'test@example.com',
            senha: 'WrongPassword123@'
          })
      );

      const responses = await Promise.all(loginAttempts);
      
      // Should see 429 responses after limit is exceeded (max 10)
      const rateLimitedResponses = responses.filter(res => res.status === 429);
      expect(rateLimitedResponses.length).toBeGreaterThan(0);
    }, 10000);

    it('should apply rate limiting to password reset requests', async () => {
      const responses = [];
      
      // Make requests sequentially to ensure rate limiter sees them all
      for (let i = 0; i < 5; i++) {
        const response = await request(app)
          .post('/auth/reset-password-request')
          .send({
            email: 'test@example.com'
          });
        responses.push(response);
      }
      
      // Should see 429 after 3 requests
      const rateLimitedResponses = responses.filter(res => res.status === 429);
      expect(rateLimitedResponses.length).toBeGreaterThan(0);
    }, 10000);

    it('should apply rate limiting to 2FA setup attempts', async () => {
      const responses = [];
      
      // Make requests sequentially to ensure rate limiter sees them all
      for (let i = 0; i < 11; i++) {
        const response = await request(app)
          .post('/auth/2fa/setup')
          .set(authHeaderUser1)
          .set('x-device-info', TEST_DEVICE_INFO);
        responses.push(response);
      }
      
      // Should see 429 after limit is exceeded
      const rateLimitedResponses = responses.filter(res => res.status === 429);
      expect(rateLimitedResponses.length).toBeGreaterThan(0);
    }, 15000);
  });

  // Estes casos usavam POST /usuarios, removida na revisão de segurança de
  // 2026-10-06 (MED-20: criava conta sem verificação de e-mail e só não estava
  // aberta porque um limitador respondia 401). A porta pública de criação de
  // conta é POST /register, e é nela que as bordas de validação são testadas.
  describe('Input Validation Edge Cases', () => {
    it('should handle extremely long input strings', async () => {
      const longString = 'a'.repeat(1000); // 1000 characters

      const response = await request(app)
        .post('/register')
        .set('X-Forwarded-For', ipProprio())
        .send({
          email: 'test-long@example.com',
          senha: `Aa1@${longString}`
        });

      expect(response.status).toBe(400);
      expect(response.body).toHaveProperty('error');
    });

    it('should handle special characters in the e-mail', async () => {
      const response = await request(app)
        .post('/register')
        .set('X-Forwarded-For', ipProprio())
        .send({
          email: "jose.o'connor+feira@example.com",
          senha: 'SpecialPass123@'
        });

      // Should succeed or fail gracefully — never a 500.
      expect([201, 400]).toContain(response.status);
    });

    it('should never store markup carried in an e-mail', async () => {
      const response = await request(app)
        .post('/register')
        .set('X-Forwarded-For', ipProprio())
        .send({
          email: "user<script>alert('xss')</script>@example.com",
          senha: 'ValidPass123@'
        });

      // sanitizeBody strips the tags before validation, so the request is either
      // refused or registers the cleaned address — what matters is that no
      // markup reaches the table.
      expect([201, 400]).toContain(response.status);
      expect(await prisma.usuario.count({ where: { email: { contains: '<' } } })).toBe(0);
      expect(await prisma.usuario.count({ where: { email: { contains: 'script' } } })).toBe(0);
    });

    it('the old unauthenticated account-creation route is gone', async () => {
      const response = await request(app)
        .post('/usuarios')
        .send({ nome: 'Qualquer', email: 'sem-verificacao@example.com', senha: 'ValidPass123@' });

      expect(response.status).toBe(404);
      expect(await prisma.usuario.count({ where: { email: 'sem-verificacao@example.com' } })).toBe(0);
    });

    // Note: Product price tests removed - posts feature being redone
  });

  describe('Content-Type Handling', () => {
    it('should reject requests with invalid Content-Type', async () => {
      const response = await request(app)
        .post('/register')
        .set('X-Forwarded-For', ipProprio())
        .set('Content-Type', 'text/plain')
        .send('invalid data');

      // Should reject - either 400 (validation) or 401 (other)
      expect([400, 401, 415]).toContain(response.status);
      expect(response.body).toHaveProperty('error');
    });

    it('should handle missing Content-Type header', async () => {
      const response = await request(app)
        .post('/register')
        .set('X-Forwarded-For', ipProprio())
        .send({
          email: 'content-type-test@example.com',
          senha: 'TestPass123@'
        });

      // Should handle gracefully
      expect([201, 400]).toContain(response.status);
    });
  });

  describe('Database Connection Edge Cases', () => {
  it('should handle database constraint violations gracefully', async () => {
      // First create a user
      const firstUser = {
        email: 'duplicate@example.com',
        senha: 'TestPass123@'
      };

      const firstResponse = await request(app)
        .post('/register')
        .set('X-Forwarded-For', ipProprio())
        .send(firstUser);
      expect(firstResponse.status).toBe(201);

      // Um e-mail só é "duplicado" depois de VERIFICADO (cadastro não
      // verificado pode ser refeito — é a saída de quem perdeu o link).
      await prisma.usuario.update({ where: { email: 'duplicate@example.com' }, data: { email_validado: true } });

      const response = await request(app)
        .post('/register')
        .set('X-Forwarded-For', ipProprio())
        .send({ email: 'duplicate@example.com', senha: 'OutraPass123@' });

      expect(response.status).toBe(409);
    });

    // Note: Product creation test removed - posts feature being redone
  });

  describe('Authentication Edge Cases', () => {
    it('should handle malformed Authorization header', async () => {
      const response = await request(app)
        .get('/auth/me')
        .set('Authorization', 'Invalid header format')
        .expect(401);

      expect(response.body).toHaveProperty('error');
    });

    it('should handle Authorization header without Bearer prefix', async () => {
      const response = await request(app)
        .get('/auth/me')
        .set('Authorization', 'just-a-token')
        .expect(401);

      expect(response.body).toHaveProperty('error');
    });

    it('should handle expired sessions gracefully', async () => {
      // Create an expired session with valid UUID
      const { prisma } = require('./testPrismaClient');
      const crypto = require('crypto');
      const expiredSessionId = crypto.randomUUID();
      const expiredSession = await prisma.sessao.create({
        data: {
          id: expiredSessionId,
          usuario_id: testData.users[0].id,
          token: 'expired-session-token-hash',
          expires_at: new Date(Date.now() - 1000), // 1 second ago
          ip_address: '127.0.0.1'
        }
      });

      const response = await request(app)
        .get('/auth/me')
        .set('Authorization', 'Bearer expired-session-token')
        .set('x-device-info', TEST_DEVICE_INFO)
        .expect(401);

      expect(response.body).toHaveProperty('error');
    });
  });

  describe('HTTP Method Validation', () => {
    it('should reject unsupported HTTP methods', async () => {
      const response = await request(app)
        .patch('/usuarios/1') // PATCH not supported
        .send({ nome: 'Updated Name' });

      expect(response.status).toBe(404); // Method not allowed or not found
    });

    it('should handle OPTIONS requests for CORS', async () => {
      const response = await request(app)
        .options('/usuarios')
        .expect(204); // CORS typically returns 204 No Content

      expect(response.headers).toHaveProperty('access-control-allow-methods');
    });
  });

  describe('Large Data Handling', () => {
    it('should handle requests with many fields', async () => {
      const requestBody = {
        email: 'large-data-test@example.com',
        senha: 'TestPass123@',
        // Add many extra fields
        ...Object.fromEntries(
          Array(50).fill(null).map((_, i) => [`extra_field_${i}`, `value_${i}`])
        )
      };

      const response = await request(app)
        .post('/register')
        .set('X-Forwarded-For', ipProprio())
        .send(requestBody);

      // Campos desconhecidos são descartados pela validação: o cadastro segue.
      expect([201, 400]).toContain(response.status);
    });
  });

  describe('Concurrent Request Handling', () => {
    it('should handle multiple concurrent requests', async () => {
      const requests = Array(10).fill(null).map((_, i) =>
        request(app)
          .post('/register')
        .set('X-Forwarded-For', ipProprio())
          .send({
            email: `concurrent${i}@example.com`,
            senha: 'ConcurrentPass123@'
          })
      );

      const responses = await Promise.all(requests);
      
      // All requests should complete (either success or validation error)
      responses.forEach(response => {
        expect([201, 400, 409]).toContain(response.status);
      });
    }, 15000);
  });

  describe('Cleanup and Resource Management', () => {
    it('should not leak database connections', async () => {
      // Make many requests to test connection pooling
      const requests = Array(20).fill(null).map(() =>
        request(app).get('/usuarios')
      );

      const responses = await Promise.all(requests);
      
      // All should succeed
      responses.forEach(response => {
        expect(response.status).toBe(200);
      });
    }, 10000);
  });
});
