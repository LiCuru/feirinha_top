/**
 * SessionThreatDetector Tests
 */

import { SessionThreatDetector } from '../../src/services/security/threatDetection/detectors/SessionThreatDetector';
import { ThreatDetectionContext } from '../../src/services/security/threatDetection/types';
import { prisma } from '../../src/prismaClient';

jest.mock('../../src/prismaClient', () => ({
  prisma: {
    sessao: {
      findMany: jest.fn(),
    },
    usuarioPassword: {
      findFirst: jest.fn(),
    },
    usuarioTwoFactorMobileEnabled: {
      findFirst: jest.fn(),
    },
    usuarioForbiddenDevice: {
      findFirst: jest.fn(),
    },
    twoFactorAttempt: {
      count: jest.fn(),
      create: jest.fn(),
    },
  },
}));

describe('SessionThreatDetector', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    // Default mock for concurrent session check (can be overridden by individual tests)
    (prisma.sessao.findMany as jest.Mock).mockResolvedValue([]);
  });

  describe('Concurrent Session Anomaly Detection', () => {
    it('should detect multiple sessions from different networks', async () => {
      (prisma.sessao.findMany as jest.Mock).mockResolvedValue([
        { ip_address: '177.68.10.1', device_detail_id: 'device1' }, // Brazil
        { ip_address: '45.33.32.156', device_detail_id: 'device2' }, // USA
        { ip_address: '176.10.99.200', device_detail_id: 'device3' }, // Russia
      ]);

      const context: ThreatDetectionContext = {
        usuarioId: 'test-user',
        isLoginSuccess: true,
      };

      const result = await SessionThreatDetector.detect(context);

      expect(result.threatDetected).toBe(true);
      expect(result.reason).toBe('concurrent_session_anomaly');
      expect(result.riskScore).toBe(7);
      expect(result.recommendedAction).toBe('additional_verification_required');
      expect(result.details).toHaveProperty('activeSessions', 3);
      expect(result.details).toHaveProperty('locations');
    });

    it('não reavalia fora do nascimento de sessão (requisição comum)', async () => {
      (prisma.sessao.findMany as jest.Mock).mockResolvedValue([
        { ip_address: '177.68.10.1', device_detail_id: 'device1' },
        { ip_address: '45.33.32.156', device_detail_id: 'device2' },
        { ip_address: '176.10.99.200', device_detail_id: 'device3' },
      ]);
      (prisma.usuarioPassword.findFirst as jest.Mock).mockResolvedValue(null);
      (prisma.usuarioTwoFactorMobileEnabled.findFirst as jest.Mock).mockResolvedValue(null);
      (prisma.usuarioForbiddenDevice.findFirst as jest.Mock).mockResolvedValue(null);
      (prisma.twoFactorAttempt.count as jest.Mock).mockResolvedValue(0);

      const result = await SessionThreatDetector.detect({ usuarioId: 'test-user', sessionId: 's1', isNewSession: false });

      expect(result.reason).not.toBe('concurrent_session_anomaly');
      expect(prisma.sessao.findMany).not.toHaveBeenCalled();
    });

    it('IPv6 agrupa por /32 e LAN/Docker/localhost colapsam em uma faixa', async () => {
      (prisma.sessao.findMany as jest.Mock).mockResolvedValue([
        { ip_address: '2804:389:c2c6:e7a2:df80:3d3d:ecf:6889', device_detail_id: 'd1' }, // celular 4G
        { ip_address: '2804:389:aaaa:1::7', device_detail_id: 'd2' },                    // mesma operadora
        { ip_address: '172.26.0.1', device_detail_id: 'd3' },                            // Docker gateway
        { ip_address: '192.168.2.25', device_detail_id: 'd4' },                          // Wi-Fi de casa
        { ip_address: '::ffff:127.0.0.1', device_detail_id: 'd5' },                      // localhost mapeado
      ]);
      (prisma.usuarioPassword.findFirst as jest.Mock).mockResolvedValue(null);
      (prisma.usuarioTwoFactorMobileEnabled.findFirst as jest.Mock).mockResolvedValue(null);
      (prisma.usuarioForbiddenDevice.findFirst as jest.Mock).mockResolvedValue(null);
      (prisma.twoFactorAttempt.count as jest.Mock).mockResolvedValue(0);

      const result = await SessionThreatDetector.detect({ usuarioId: 'test-user', isLoginSuccess: true });

      expect(result.reason).not.toBe('concurrent_session_anomaly');
    });

    it('CONCURRENT_SESSION_MIN_NETWORKS sobe o mínimo de faixas', async () => {
      process.env.CONCURRENT_SESSION_MIN_NETWORKS = '4';
      try {
        (prisma.sessao.findMany as jest.Mock).mockResolvedValue([
          { ip_address: '177.68.10.1', device_detail_id: 'device1' },
          { ip_address: '45.33.32.156', device_detail_id: 'device2' },
          { ip_address: '176.10.99.200', device_detail_id: 'device3' },
        ]);
        (prisma.usuarioPassword.findFirst as jest.Mock).mockResolvedValue(null);
        (prisma.usuarioTwoFactorMobileEnabled.findFirst as jest.Mock).mockResolvedValue(null);
        (prisma.usuarioForbiddenDevice.findFirst as jest.Mock).mockResolvedValue(null);
        (prisma.twoFactorAttempt.count as jest.Mock).mockResolvedValue(0);

        const result = await SessionThreatDetector.detect({ usuarioId: 'test-user', isLoginSuccess: true });
        expect(result.reason).not.toBe('concurrent_session_anomaly');
      } finally {
        delete process.env.CONCURRENT_SESSION_MIN_NETWORKS;
      }
    });

    it('should not flag sessions from similar networks', async () => {
      (prisma.sessao.findMany as jest.Mock).mockResolvedValue([
        { ip_address: '177.68.10.1', device_detail_id: 'device1' },
        { ip_address: '177.68.20.5', device_detail_id: 'device2' },
        { ip_address: '177.68.30.10', device_detail_id: 'device3' },
      ]);

      const context: ThreatDetectionContext = {
        usuarioId: 'test-user',
      };

      const result = await SessionThreatDetector.detect(context);

      expect(result.threatDetected).toBe(false);
    });

    it('should not flag single active session', async () => {
      (prisma.sessao.findMany as jest.Mock).mockResolvedValue([
        { ip_address: '177.68.10.1', device_detail_id: 'device1' },
      ]);

      const context: ThreatDetectionContext = {
        usuarioId: 'test-user',
      };

      const result = await SessionThreatDetector.detect(context);

      expect(result.threatDetected).toBe(false);
    });
  });

  describe('Account Takeover Indicator Detection', () => {
    it('should detect immediate password change after login', async () => {
      (prisma.usuarioPassword.findFirst as jest.Mock).mockResolvedValue({
        id: 'password-change',
        usuario_id: 'test-user',
        timestamp: new Date(Date.now() - 2 * 60 * 1000), // 2 min ago
      });

      (prisma.usuarioTwoFactorMobileEnabled.findFirst as jest.Mock).mockResolvedValue(null);
      (prisma.usuarioForbiddenDevice.findFirst as jest.Mock).mockResolvedValue(null);

      const context: ThreatDetectionContext = {
        usuarioId: 'test-user',
        isLoginSuccess: true,
      };

      const result = await SessionThreatDetector.detect(context);

      expect(result.threatDetected).toBe(false); // Need 2+ indicators
    });

    it('should detect multiple takeover indicators', async () => {
      (prisma.usuarioPassword.findFirst as jest.Mock).mockResolvedValue({
        id: 'password-change',
        usuario_id: 'test-user',
        timestamp: new Date(Date.now() - 2 * 60 * 1000),
      });

      (prisma.usuarioTwoFactorMobileEnabled.findFirst as jest.Mock).mockResolvedValue({
        id: '2fa-disable',
        usuario_id: 'test-user',
        enabled: false,
        cancelled_at: new Date(Date.now() - 3 * 60 * 1000),
      });

      (prisma.usuarioForbiddenDevice.findFirst as jest.Mock).mockResolvedValue(null);

      const context: ThreatDetectionContext = {
        usuarioId: 'test-user',
        deviceDetailId: 'test-device',
        isLoginSuccess: true,
      };

      const result = await SessionThreatDetector.detect(context);

      expect(result.threatDetected).toBe(true);
      expect(result.reason).toBe('account_takeover_indicator');
      expect(result.riskScore).toBe(9);
      expect(result.recommendedAction).toBe('session_revoked');
      expect(result.details).toBeDefined();
      expect(result.details).toHaveProperty('indicators');
      expect(result.details!.indicators).toContain('immediate_password_change');
      expect(result.details!.indicators).toContain('2fa_disabled_after_login');
    });

    it('should detect login from previously forbidden device', async () => {
      (prisma.usuarioPassword.findFirst as jest.Mock).mockResolvedValue(null);
      (prisma.usuarioTwoFactorMobileEnabled.findFirst as jest.Mock).mockResolvedValue(null);

      (prisma.usuarioForbiddenDevice.findFirst as jest.Mock).mockResolvedValue({
        id: 'forbidden-device',
        device_detail_id: 'test-device',
      });

      const context: ThreatDetectionContext = {
        usuarioId: 'test-user',
        deviceDetailId: 'test-device',
        isLoginSuccess: true,
      };

      const result = await SessionThreatDetector.detect(context);

      expect(result.threatDetected).toBe(false); // Need 2+ indicators
    });

    it('should not check indicators without successful login', async () => {
      const context: ThreatDetectionContext = {
        usuarioId: 'test-user',
        isLoginSuccess: false,
      };

      const result = await SessionThreatDetector.detect(context);

      expect(prisma.usuarioPassword.findFirst).not.toHaveBeenCalled();
    });
  });

  describe('2FA Abuse Detection', () => {
    it('should detect critical 2FA brute force (10+ failures)', async () => {
      (prisma.twoFactorAttempt.count as jest.Mock).mockResolvedValue(12);

      const context: ThreatDetectionContext = {
        usuarioId: 'test-user',
      };

      const result = await SessionThreatDetector.detect(context);

      expect(result.threatDetected).toBe(true);
      expect(result.reason).toBe('2fa_backup_code_brute_force');
      expect(result.riskScore).toBe(9);
      expect(result.recommendedAction).toBe('account_locked');
      expect(result.details).toHaveProperty('failedAttempts', 12);
    });

    it('should detect 2FA bypass attempts (5-9 failures)', async () => {
      (prisma.twoFactorAttempt.count as jest.Mock).mockResolvedValue(7);

      const context: ThreatDetectionContext = {
        usuarioId: 'test-user',
      };

      const result = await SessionThreatDetector.detect(context);

      expect(result.threatDetected).toBe(true);
      expect(result.reason).toBe('2fa_bypass_attempt');
      expect(result.riskScore).toBe(7);
      expect(result.recommendedAction).toBe('rate_limited');
    });

    it('should detect 2FA recovery abuse', async () => {
      // First call for general 2FA attempts
      (prisma.twoFactorAttempt.count as jest.Mock)
        .mockResolvedValueOnce(2) // General attempts
        .mockResolvedValueOnce(4); // Recovery attempts

      const context: ThreatDetectionContext = {
        usuarioId: 'test-user',
      };

      const result = await SessionThreatDetector.detect(context);

      expect(result.threatDetected).toBe(true);
      expect(result.reason).toBe('2fa_recovery_abuse');
      expect(result.riskScore).toBe(9);
      expect(result.recommendedAction).toBe('account_locked');
    });

    it('should not flag low 2FA failure count', async () => {
      // The beforeEach default of [] for sessao.findMany is sufficient for concurrent session check
      
      // Mock account takeover checks to return nothing
      (prisma.usuarioPassword.findFirst as jest.Mock).mockResolvedValue(null);
      (prisma.usuarioTwoFactorMobileEnabled.findFirst as jest.Mock).mockResolvedValue(null);
      (prisma.usuarioForbiddenDevice.findFirst as jest.Mock).mockResolvedValue(null);
      
      // Mock 2FA checks:
      // First call: general failed 2FA attempts (should not trigger - needs 5+)
      // Second call: recovery verify attempts (should not trigger - needs 3+)
      (prisma.twoFactorAttempt.count as jest.Mock)
        .mockResolvedValueOnce(3)  // General failures: 3 < 5, so no detection
        .mockResolvedValueOnce(2); // Recovery failures: 2 < 3, so no detection

      const context: ThreatDetectionContext = {
        usuarioId: 'test-user',
      };

      const result = await SessionThreatDetector.detect(context);

      expect(result.threatDetected).toBe(false);
    });
  });

  describe('Detection Priority', () => {
    it('should check concurrent sessions first', async () => {
      (prisma.sessao.findMany as jest.Mock).mockResolvedValue([
        { ip_address: '177.68.10.1', device_detail_id: 'device1' },
        { ip_address: '45.33.32.156', device_detail_id: 'device2' },
        { ip_address: '176.10.99.200', device_detail_id: 'device3' },
      ]);

      const context: ThreatDetectionContext = {
        usuarioId: 'test-user',
        isLoginSuccess: true,
      };

      const result = await SessionThreatDetector.detect(context);

      expect(result.reason).toBe('concurrent_session_anomaly');
    });
  });

  describe('Edge Cases', () => {
    it('should handle missing user ID', async () => {
      const context: ThreatDetectionContext = {
        deviceDetailId: 'test-device',
      };

      const result = await SessionThreatDetector.detect(context);

      expect(result.threatDetected).toBe(false);
    });

    it('should handle database errors', async () => {
      (prisma.sessao.findMany as jest.Mock).mockRejectedValue(new Error('DB error'));

      const context: ThreatDetectionContext = {
        usuarioId: 'test-user',
        isLoginSuccess: true,
      };

      await expect(SessionThreatDetector.detect(context)).rejects.toThrow('DB error');
    });

    it('should handle null IP addresses in sessions', async () => {
      (prisma.sessao.findMany as jest.Mock).mockResolvedValue([
        { ip_address: null, device_detail_id: 'device1' },
        { ip_address: null, device_detail_id: 'device2' },
      ]);

      const context: ThreatDetectionContext = {
        usuarioId: 'test-user',
      };

      const result = await SessionThreatDetector.detect(context);

      expect(result.threatDetected).toBe(false);
    });
  });
});
