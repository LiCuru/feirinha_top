import request from 'supertest';
import express, { Express } from 'express';
import { getSecurityAlerts, getAlertStatistics, markAsReviewed, extendIPBlock } from '../../src/controllers/securityAlert.controller';
import { SecurityAlertService } from '../../src/services/security/securityAlertService';
import { prisma } from '../../src/prismaClient';

// Mock the SecurityAlertService
jest.mock('../../src/services/security/securityAlertService');

describe('Security Alert Controller', () => {
  let app: Express;
  let testUsuarioId: string;

  beforeAll(() => {
    app = express();
    app.use(express.json());

    // Mock authentication middleware
    app.use((req, res, next) => {
      req.user = {
        id: 'test-user-id',
        email: 'admin@test.com',
        role: 'admin',
      };
      next();
    });

    // Register routes
    app.get('/admin/security/alerts', getSecurityAlerts);
    app.get('/admin/security/alerts/statistics', getAlertStatistics);
    app.post('/admin/security/alerts/:activityId/review', markAsReviewed);
    app.post('/admin/security/alerts/ip-blocks/:blockId/extend', extendIPBlock);

    testUsuarioId = 'test-user-id';
  });

  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('GET /admin/security/alerts', () => {
    it('should return security alerts successfully', async () => {
      const mockAlerts = {
        alerts: [
          {
            id: 'alert-1',
            type: 'critical_unreviewed',
            severity: 'critical',
            title: 'Test Alert',
            description: 'Test Description',
            timestamp: new Date(),
            metadata: { riskScore: 85 },
          },
        ],
        summary: {
          critical: 1,
          warning: 0,
          info: 0,
          total: 1,
        },
      };

      (SecurityAlertService.getSecurityAlerts as jest.Mock).mockResolvedValue(mockAlerts);

      const response = await request(app).get('/admin/security/alerts');

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.data.alerts).toHaveLength(1);
      expect(response.body.data.summary.total).toBe(1);
    });

    it('should handle service errors gracefully', async () => {
      (SecurityAlertService.getSecurityAlerts as jest.Mock).mockRejectedValue(
        new Error('Database connection failed')
      );

      const response = await request(app).get('/admin/security/alerts');

      expect(response.status).toBe(500);
      expect(response.body.success).toBe(false);
      expect(response.body.message).toContain('Erro ao buscar alertas');
    });
  });

  describe('GET /admin/security/alerts/statistics', () => {
    it('should return alert statistics successfully', async () => {
      const mockStats = {
        unreviewedCount: 5,
        failedActionsCount: 2,
        expiringBlocksCount: 3,
        repeatedThreatsCount: 1,
      };

      (SecurityAlertService.getAlertStatistics as jest.Mock).mockResolvedValue(mockStats);

      const response = await request(app).get('/admin/security/alerts/statistics');

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.data.unreviewedCount).toBe(5);
      expect(response.body.data.failedActionsCount).toBe(2);
    });

    it('should handle service errors gracefully', async () => {
      (SecurityAlertService.getAlertStatistics as jest.Mock).mockRejectedValue(
        new Error('Query failed')
      );

      const response = await request(app).get('/admin/security/alerts/statistics');

      expect(response.status).toBe(500);
      expect(response.body.success).toBe(false);
    });
  });

  describe('POST /admin/security/alerts/:activityId/review', () => {
    it('should mark activity as reviewed successfully', async () => {
      (SecurityAlertService.markActivityAsReviewed as jest.Mock).mockResolvedValue({ revisadas: 3 });

      const response = await request(app)
        .post('/admin/security/alerts/test-activity-id/review')
        .send({});

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.message).toContain('revisada');
      expect(response.body.data.revisadas).toBe(3);
      expect(SecurityAlertService.markActivityAsReviewed).toHaveBeenCalledWith(
        'test-activity-id',
        testUsuarioId
      );
    });

    it('should return 401 if user is not authenticated', async () => {
      const appNoAuth = express();
      appNoAuth.use(express.json());
      appNoAuth.use((req, res, next) => {
        req.user = undefined;
        next();
      });
      appNoAuth.post('/admin/security/alerts/:activityId/review', markAsReviewed);

      const response = await request(appNoAuth)
        .post('/admin/security/alerts/test-activity-id/review')
        .send({});

      expect(response.status).toBe(401);
      expect(response.body.success).toBe(false);
      expect(response.body.message).toContain('não autenticado');
    });

    it('should handle service errors gracefully', async () => {
      (SecurityAlertService.markActivityAsReviewed as jest.Mock).mockRejectedValue(
        new Error('Update failed')
      );

      const response = await request(app)
        .post('/admin/security/alerts/test-activity-id/review')
        .send({});

      expect(response.status).toBe(500);
      expect(response.body.success).toBe(false);
    });
  });

  describe('POST /admin/security/alerts/ip-blocks/:blockId/extend', () => {
    it('should extend IP block successfully', async () => {
      (SecurityAlertService.extendIPBlock as jest.Mock).mockResolvedValue(undefined);

      const response = await request(app)
        .post('/admin/security/alerts/ip-blocks/test-block-id/extend')
        .send({ hours: 24 });

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.message).toContain('24 horas');
      expect(SecurityAlertService.extendIPBlock).toHaveBeenCalledWith('test-block-id', 24);
    });

    it('should validate hours parameter', async () => {
      const response = await request(app)
        .post('/admin/security/alerts/ip-blocks/test-block-id/extend')
        .send({ hours: 0 });

      expect(response.status).toBe(400);
      expect(response.body.success).toBe(false);
      expect(response.body.message).toContain('inválidas');
    });

    it('should reject hours > 168 (7 days)', async () => {
      const response = await request(app)
        .post('/admin/security/alerts/ip-blocks/test-block-id/extend')
        .send({ hours: 200 });

      expect(response.status).toBe(400);
      expect(response.body.success).toBe(false);
    });

    it('should reject missing hours parameter', async () => {
      const response = await request(app)
        .post('/admin/security/alerts/ip-blocks/test-block-id/extend')
        .send({});

      expect(response.status).toBe(400);
      expect(response.body.success).toBe(false);
    });

    it('should handle service errors gracefully', async () => {
      (SecurityAlertService.extendIPBlock as jest.Mock).mockRejectedValue(
        new Error('Extension failed')
      );

      const response = await request(app)
        .post('/admin/security/alerts/ip-blocks/test-block-id/extend')
        .send({ hours: 24 });

      expect(response.status).toBe(500);
      expect(response.body.success).toBe(false);
    });
  });
});
