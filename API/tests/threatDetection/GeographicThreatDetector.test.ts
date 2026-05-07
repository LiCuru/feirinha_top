/**
 * GeographicThreatDetector Tests
 */

import { GeographicThreatDetector } from '../../src/services/security/threatDetection/detectors/GeographicThreatDetector';
import { ThreatDetectionContext } from '../../src/services/security/threatDetection/types';
import { prisma } from '../../src/prismaClient';

jest.mock('../../src/prismaClient', () => ({
  prisma: {
    loginAttempt: {
      findFirst: jest.fn(),
      findMany: jest.fn(),
    },
    sessao: {
      findFirst: jest.fn(),
      findMany: jest.fn(),
    },
  },
}));

describe('GeographicThreatDetector', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('Impossible Travel Detection', () => {
    it('should detect impossible travel (>1000km in <60 min)', async () => {
      const recentLoginTime = new Date(Date.now() - 30 * 60 * 1000); // 30 minutes ago

      (prisma.loginAttempt.findFirst as jest.Mock).mockResolvedValue({
        id: 'recent-login',
        usuario_id: 'test-user',
        attempt_time: recentLoginTime,
        success: true,
        device_detail_id: 'device-1',
        device_detail: { id: 'device-1' },
      });

      (prisma.sessao.findFirst as jest.Mock).mockResolvedValue({
        ip_address: '177.68.10.1', // São Paulo, Brazil
      });

      const context: ThreatDetectionContext = {
        usuarioId: 'test-user',
        ipAddress: '45.33.32.156', // New York, USA (7700km away)
      };

      const result = await GeographicThreatDetector.detect(context);

      expect(result.threatDetected).toBe(true);
      expect(result.reason).toBe('impossible_travel');
      expect(result.riskScore).toBe(8);
      expect(result.recommendedAction).toBe('session_revoked');
      expect(result.details).toHaveProperty('distance');
      expect(result.details).toHaveProperty('timeDiff');
    });

    it('should detect suspicious travel (>5000km in <6 hours)', async () => {
      const recentLoginTime = new Date(Date.now() - 4 * 60 * 60 * 1000); // 4 hours ago

      (prisma.loginAttempt.findFirst as jest.Mock).mockResolvedValue({
        id: 'recent-login',
        usuario_id: 'test-user',
        attempt_time: recentLoginTime,
        success: true,
        device_detail_id: 'device-1',
        device_detail: { id: 'device-1' },
      });

      (prisma.sessao.findFirst as jest.Mock).mockResolvedValue({
        ip_address: '177.68.10.1', // São Paulo
      });

      const context: ThreatDetectionContext = {
        usuarioId: 'test-user',
        ipAddress: '176.10.99.200', // Moscow (11300km away)
      };

      const result = await GeographicThreatDetector.detect(context);

      expect(result.threatDetected).toBe(true);
      expect(result.reason).toBe('impossible_travel');
      expect(result.riskScore).toBe(8);
    });

    it('should not flag travel with sufficient time', async () => {
      const recentLoginTime = new Date(Date.now() - 24 * 60 * 60 * 1000); // 24 hours ago

      (prisma.loginAttempt.findFirst as jest.Mock).mockResolvedValue({
        id: 'recent-login',
        usuario_id: 'test-user',
        attempt_time: recentLoginTime,
        success: true,
        device_detail_id: 'device-1',
        device_detail: { id: 'device-1' },
      });

      (prisma.sessao.findFirst as jest.Mock).mockResolvedValue({
        ip_address: '177.68.10.1', // São Paulo
      });

      (prisma.sessao.findMany as jest.Mock).mockResolvedValue([]);

      const context: ThreatDetectionContext = {
        usuarioId: 'test-user',
        ipAddress: '45.33.32.156', // New York
      };

      const result = await GeographicThreatDetector.detect(context);

      expect(result.threatDetected).toBe(false);
    });

    it('should not flag travel within same country', async () => {
      const recentLoginTime = new Date(Date.now() - 10 * 60 * 1000); // 10 minutes ago

      (prisma.loginAttempt.findFirst as jest.Mock).mockResolvedValue({
        id: 'recent-login',
        usuario_id: 'test-user',
        attempt_time: recentLoginTime,
        success: true,
        device_detail_id: 'device-1',
        device_detail: { id: 'device-1' },
      });

      (prisma.sessao.findFirst as jest.Mock).mockResolvedValue({
        ip_address: '177.68.10.1', // São Paulo, Brazil
      });

      (prisma.sessao.findMany as jest.Mock).mockResolvedValue([]);

      const context: ThreatDetectionContext = {
        usuarioId: 'test-user',
        ipAddress: '200.201.50.22', // Rio de Janeiro, Brazil
      };

      const result = await GeographicThreatDetector.detect(context);

      expect(result.threatDetected).toBe(false);
    });

    it('should handle no previous login history', async () => {
      (prisma.loginAttempt.findFirst as jest.Mock).mockResolvedValue(null);
      (prisma.sessao.findMany as jest.Mock).mockResolvedValue([]);

      const context: ThreatDetectionContext = {
        usuarioId: 'test-user',
        ipAddress: '177.68.10.1',
      };

      const result = await GeographicThreatDetector.detect(context);

      expect(result.threatDetected).toBe(false);
    });
  });

  describe('Geolocation Anomaly Detection', () => {
    it('should detect access from new country', async () => {
      (prisma.sessao.findMany as jest.Mock).mockResolvedValue([
        { ip_address: '177.68.10.1' }, // Brazil
        { ip_address: '177.68.10.5' }, // Brazil
        { ip_address: '200.201.50.22' }, // Brazil
      ]);

      const context: ThreatDetectionContext = {
        usuarioId: 'test-user',
        ipAddress: '45.33.32.156', // USA (new country)
      };

      const result = await GeographicThreatDetector.detect(context);

      expect(result.threatDetected).toBe(true);
      expect(result.reason).toBe('geolocation_anomaly');
      expect(result.riskScore).toBe(6);
      expect(result.recommendedAction).toBe('additional_verification_required');
      expect(result.details).toHaveProperty('unusualLocation');
      expect(result.details).toHaveProperty('typicalLocations');
    });

    it('should not flag access from typical country', async () => {
      (prisma.sessao.findMany as jest.Mock).mockResolvedValue([
        { ip_address: '177.68.10.1' }, // Brazil
        { ip_address: '200.201.50.22' }, // Brazil
        { ip_address: '189.45.20.100' }, // Brazil
      ]);

      const context: ThreatDetectionContext = {
        usuarioId: 'test-user',
        ipAddress: '177.68.20.50', // Still Brazil
      };

      const result = await GeographicThreatDetector.detect(context);

      expect(result.threatDetected).toBe(false);
    });

    it('should not flag new users without history', async () => {
      (prisma.sessao.findMany as jest.Mock).mockResolvedValue([]);

      const context: ThreatDetectionContext = {
        usuarioId: 'test-user',
        ipAddress: '45.33.32.156',
      };

      const result = await GeographicThreatDetector.detect(context);

      expect(result.threatDetected).toBe(false);
    });

    it('should not flag users with insufficient history (<3 logins)', async () => {
      (prisma.sessao.findMany as jest.Mock).mockResolvedValue([
        { ip_address: '177.68.10.1' },
        { ip_address: '177.68.10.5' },
      ]);

      const context: ThreatDetectionContext = {
        usuarioId: 'test-user',
        ipAddress: '45.33.32.156',
      };

      const result = await GeographicThreatDetector.detect(context);

      expect(result.threatDetected).toBe(false);
    });
  });

  describe('Edge Cases', () => {
    it('should handle missing IP address', async () => {
      const context: ThreatDetectionContext = {
        usuarioId: 'test-user',
      };

      const result = await GeographicThreatDetector.detect(context);

      expect(result.threatDetected).toBe(false);
    });

    it('should handle missing user ID', async () => {
      const context: ThreatDetectionContext = {
        ipAddress: '177.68.10.1',
      };

      const result = await GeographicThreatDetector.detect(context);

      expect(result.threatDetected).toBe(false);
    });

    it('should handle unknown IP location', async () => {
      (prisma.loginAttempt.findFirst as jest.Mock).mockResolvedValue({
        id: 'recent-login',
        usuario_id: 'test-user',
        attempt_time: new Date(Date.now() - 30 * 60 * 1000),
        success: true,
        device_detail_id: 'device-1',
        device_detail: { id: 'device-1' },
      });

      (prisma.sessao.findFirst as jest.Mock).mockResolvedValue({
        ip_address: '177.68.10.1',
      });

      (prisma.sessao.findMany as jest.Mock).mockResolvedValue([]);

      const context: ThreatDetectionContext = {
        usuarioId: 'test-user',
        ipAddress: '255.255.255.255', // Unknown/invalid IP
      };

      const result = await GeographicThreatDetector.detect(context);

      expect(result.threatDetected).toBe(false);
    });

    it('should handle database errors gracefully', async () => {
      (prisma.loginAttempt.findFirst as jest.Mock).mockRejectedValue(new Error('Database error'));

      const context: ThreatDetectionContext = {
        usuarioId: 'test-user',
        ipAddress: '177.68.10.1',
      };

      await expect(GeographicThreatDetector.detect(context)).rejects.toThrow('Database error');
    });
  });

  describe('Detection Priority', () => {
    it('should check impossible travel before geolocation anomaly', async () => {
      // Both conditions would be true, but impossible travel should be returned
      const recentLoginTime = new Date(Date.now() - 30 * 60 * 1000);

      (prisma.loginAttempt.findFirst as jest.Mock).mockResolvedValue({
        id: 'recent-login',
        usuario_id: 'test-user',
        attempt_time: recentLoginTime,
        success: true,
        device_detail_id: 'device-1',
        device_detail: { id: 'device-1' },
      });

      (prisma.sessao.findFirst as jest.Mock).mockResolvedValue({
        ip_address: '177.68.10.1', // Brazil
      });

      (prisma.sessao.findMany as jest.Mock).mockResolvedValue([
        { ip_address: '177.68.10.1' },
        { ip_address: '177.68.10.5' },
        { ip_address: '177.68.10.10' },
      ]);

      const context: ThreatDetectionContext = {
        usuarioId: 'test-user',
        ipAddress: '45.33.32.156', // USA
      };

      const result = await GeographicThreatDetector.detect(context);

      expect(result.reason).toBe('impossible_travel');
      expect(result.riskScore).toBe(8);
    });
  });
});
