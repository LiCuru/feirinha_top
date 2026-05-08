/**
 * IP Spoofing Detection Integration Test
 * 
 * Tests the actual HTTP flow with IP spoofing detection middleware
 */

import request from 'supertest';
import { app } from '../../src/index';
import { prisma } from '../testPrismaClient';

// Supertest always connects from 127.0.0.1, which is trusted by the middleware.
// Each request below sets X-Test-Socket-IP so the middleware treats the
// connection as coming from an external, untrusted IP while under NODE_ENV=test.
const EXTERNAL_IP = '203.0.113.99';

describe('IP Spoofing Detection - Integration', () => {
  let testServer: any;

  beforeAll(() => {
    // Start the server
    testServer = app.listen(0); // Random port
  });

  afterAll(async () => {
    await new Promise<void>((resolve) => testServer.close(() => resolve()));
  });

  beforeEach(async () => {
    // Clean up test data
    await prisma.suspiciousActivityLog.deleteMany({
      where: {
        reason: {
          contains: 'IP spoofing',
        },
      },
    });
  });

  describe('GET /usuarios (public endpoint)', () => {
    it('should detect and log IP spoofing when X-Forwarded-For is sent from non-Cloudflare IP', async () => {
      // Make request with spoofed header
      const response = await request(app)
        .get('/usuarios')
        .set('X-Test-Socket-IP', EXTERNAL_IP)
        .set('X-Forwarded-For', '8.8.8.8')
        .set('User-Agent', 'SpoofingBot/1.0');

      // Request should still succeed (non-blocking)
      expect(response.status).toBe(200);

      // Wait a bit for async logging
      await new Promise(resolve => setTimeout(resolve, 100));

      // Check if spoofing was logged
      const logs = await prisma.suspiciousActivityLog.findMany({
        where: {
          reason: {
            contains: 'IP spoofing',
          },
        },
        orderBy: {
          created_at: 'desc',
        },
        take: 1,
      });

      expect(logs.length).toBe(1);
      expect(logs[0].risk_score).toBe(80);
      expect(logs[0].reason).toContain('X-Forwarded-For');
      expect(logs[0].reason).toContain('8.8.8.8');
    });

    it('should NOT log when request comes from localhost without spoofing', async () => {
      // Make normal request
      const response = await request(app)
        .get('/usuarios')
        .set('X-Test-Socket-IP', EXTERNAL_IP)
        .set('User-Agent', 'LegitClient/1.0');

      expect(response.status).toBe(200);

      await new Promise(resolve => setTimeout(resolve, 100));

      // Check no spoofing was logged
      const logs = await prisma.suspiciousActivityLog.findMany({
        where: {
          reason: {
            contains: 'IP spoofing',
          },
        },
        orderBy: {
          created_at: 'desc',
        },
      });

      // Should either be empty or not have recent logs
      expect(logs.length).toBe(0);
    });

    it('should detect spoofing with X-Real-IP header', async () => {
      const response = await request(app)
        .get('/usuarios')
        .set('X-Test-Socket-IP', EXTERNAL_IP)
        .set('X-Real-IP', '1.1.1.1')
        .set('User-Agent', 'SpoofingBot/2.0');

      expect(response.status).toBe(200);

      await new Promise(resolve => setTimeout(resolve, 100));

      const logs = await prisma.suspiciousActivityLog.findMany({
        where: {
          AND: [
            { reason: { contains: 'IP spoofing' } },
            { reason: { contains: 'X-Real-IP' } },
          ],
        },
        orderBy: {
          created_at: 'desc',
        },
        take: 1,
      });

      expect(logs.length).toBe(1);
      expect(logs[0].risk_score).toBe(80);
    });

    it('should detect spoofing with CF-Connecting-IP header (without CF-Ray)', async () => {
      const response = await request(app)
        .get('/usuarios')
        .set('X-Test-Socket-IP', EXTERNAL_IP)
        .set('CF-Connecting-IP', '9.9.9.9')
        .set('User-Agent', 'SpoofingBot/3.0');

      expect(response.status).toBe(200);

      await new Promise(resolve => setTimeout(resolve, 100));

      const logs = await prisma.suspiciousActivityLog.findMany({
        where: {
          AND: [
            { reason: { contains: 'IP spoofing' } },
            { reason: { contains: 'CF-Connecting-IP' } },
          ],
        },
        orderBy: {
          created_at: 'desc',
        },
        take: 1,
      });

      expect(logs.length).toBe(1);
      expect(logs[0].risk_score).toBe(80);
    });

    it('should detect multiple spoofed headers', async () => {
      const response = await request(app)
        .get('/usuarios')
        .set('X-Test-Socket-IP', EXTERNAL_IP)
        .set('X-Forwarded-For', '8.8.8.8')
        .set('X-Real-IP', '1.1.1.1')
        .set('CF-Connecting-IP', '9.9.9.9')
        .set('User-Agent', 'MaliciousBot/1.0');

      expect(response.status).toBe(200);

      await new Promise(resolve => setTimeout(resolve, 100));

      const logs = await prisma.suspiciousActivityLog.findMany({
        where: {
          reason: {
            contains: 'IP spoofing',
          },
        },
        orderBy: {
          created_at: 'desc',
        },
        take: 1,
      });

      expect(logs.length).toBe(1);
      expect(logs[0].reason).toContain('X-Forwarded-For');
      expect(logs[0].reason).toContain('X-Real-IP');
      expect(logs[0].reason).toContain('CF-Connecting-IP');
    });
  });

  describe('Query suspicious activity logs via API', () => {
    it('should be able to query logged IP spoofing attempts', async () => {
      // First, trigger spoofing detection
      await request(app)
        .get('/usuarios')
        .set('X-Test-Socket-IP', EXTERNAL_IP)
        .set('X-Forwarded-For', '203.0.113.5')
        .set('User-Agent', 'TestBot/1.0');

      await new Promise(resolve => setTimeout(resolve, 100));

      // Now query suspicious activity logs
      // Note: This would require authentication in real scenario
      const logs = await prisma.suspiciousActivityLog.findMany({
        where: {
          reason: {
            contains: 'IP spoofing',
          },
        },
        orderBy: {
          created_at: 'desc',
        },
        take: 5,
      });

      expect(logs.length).toBeGreaterThan(0);
      expect(logs[0].risk_score).toBe(80);
      expect(logs[0].reason).toContain('203.0.113.5');
    });
  });
});
