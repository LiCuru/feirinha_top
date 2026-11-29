/**
 * ThreatDetectionService Integration Tests
 */

import { ThreatDetectionContext } from '../../src/services/security/threatDetection/types';
import { NetworkThreatDetector } from '../../src/services/security/threatDetection/detectors/NetworkThreatDetector';
import { BehaviorThreatDetector } from '../../src/services/security/threatDetection/detectors/BehaviorThreatDetector';
import { GeographicThreatDetector } from '../../src/services/security/threatDetection/detectors/GeographicThreatDetector';
import { AttackPatternDetector } from '../../src/services/security/threatDetection/detectors/AttackPatternDetector';
import { SessionThreatDetector } from '../../src/services/security/threatDetection/detectors/SessionThreatDetector';
import * as DeviceSecurityServiceModule from '../../src/services/security/deviceSecurityService';
import * as SuspiciousActivityAutoActionServiceModule from '../../src/services/security/suspiciousActivityAutoActionService';

// Mock all detectors
jest.mock('../../src/services/security/threatDetection/detectors/NetworkThreatDetector');
jest.mock('../../src/services/security/threatDetection/detectors/BehaviorThreatDetector');
jest.mock('../../src/services/security/threatDetection/detectors/GeographicThreatDetector');
jest.mock('../../src/services/security/threatDetection/detectors/AttackPatternDetector');
jest.mock('../../src/services/security/threatDetection/detectors/SessionThreatDetector');

// Now import ThreatDetectionService after setting up spies
import { ThreatDetectionService } from '../../src/services/security/threatDetection/ThreatDetectionService';

describe('ThreatDetectionService', () => {
  let isIPBlockedSpy: jest.SpyInstance;
  let isDeviceRateLimitedSpy: jest.SpyInstance;
  let isDeviceForbiddenSpy: jest.SpyInstance;
  let isDeviceGloballyForbiddenSpy: jest.SpyInstance;
  let recordSuspiciousActivitySpy: jest.SpyInstance;

  beforeEach(() => {
    jest.clearAllMocks();

    // Spy on service methods
    isIPBlockedSpy = jest.spyOn(SuspiciousActivityAutoActionServiceModule.SuspiciousActivityAutoActionService, 'isIPBlocked').mockResolvedValue(false);
    isDeviceRateLimitedSpy = jest.spyOn(SuspiciousActivityAutoActionServiceModule.SuspiciousActivityAutoActionService, 'isDeviceRateLimited').mockResolvedValue(false);
    isDeviceForbiddenSpy = jest.spyOn(DeviceSecurityServiceModule.DeviceSecurityService, 'isDeviceForbidden').mockResolvedValue(false);
    isDeviceGloballyForbiddenSpy = jest.spyOn(DeviceSecurityServiceModule.DeviceSecurityService, 'isDeviceGloballyForbidden').mockResolvedValue(false);
    recordSuspiciousActivitySpy = jest.spyOn(DeviceSecurityServiceModule.DeviceSecurityService, 'recordSuspiciousActivity').mockResolvedValue({ id: 'activity-id' } as any);

    // Default: no threats detected
    (NetworkThreatDetector.detect as jest.Mock).mockResolvedValue({ threatDetected: false, riskScore: 0 });
    (BehaviorThreatDetector.detect as jest.Mock).mockResolvedValue({ threatDetected: false, riskScore: 0 });
    (GeographicThreatDetector.detect as jest.Mock).mockResolvedValue({ threatDetected: false, riskScore: 0 });
    (AttackPatternDetector.detect as jest.Mock).mockResolvedValue({ threatDetected: false, riskScore: 0 });
    (SessionThreatDetector.detect as jest.Mock).mockResolvedValue({ threatDetected: false, riskScore: 0 });
  });

  afterEach(() => {
    // Restore all spies
    isIPBlockedSpy?.mockRestore();
    isDeviceRateLimitedSpy?.mockRestore();
    isDeviceForbiddenSpy?.mockRestore();
    isDeviceGloballyForbiddenSpy?.mockRestore();
    recordSuspiciousActivitySpy?.mockRestore();
  });

  describe('detectThreats', () => {
    it('should run all detectors in parallel', async () => {
      const context: ThreatDetectionContext = {
        usuarioId: 'test-user',
        ipAddress: '1.2.3.4',
      };

      await ThreatDetectionService.detectThreats(context);

      expect(NetworkThreatDetector.detect).toHaveBeenCalledWith(context);
      expect(BehaviorThreatDetector.detect).toHaveBeenCalledWith(context);
      expect(GeographicThreatDetector.detect).toHaveBeenCalledWith(context);
      expect(AttackPatternDetector.detect).toHaveBeenCalledWith(context);
      expect(SessionThreatDetector.detect).toHaveBeenCalledWith(context);
    });

    it('should return no threat when all detectors pass', async () => {
      const context: ThreatDetectionContext = {
        usuarioId: 'test-user',
      };

      const result = await ThreatDetectionService.detectThreats(context);

      expect(result.threatDetected).toBe(false);
      expect(result.riskScore).toBe(0);
      expect(result.details).toBeDefined();
      expect(result.details!.count).toBe(0);
    });

    it('should detect single threat', async () => {
      (NetworkThreatDetector.detect as jest.Mock).mockResolvedValue({
        threatDetected: true,
        reason: 'tor_network_access',
        riskScore: 7,
        recommendedAction: 'additional_verification_required',
      });

      const context: ThreatDetectionContext = {
        ipAddress: '176.10.99.200',
      };

      const result = await ThreatDetectionService.detectThreats(context);

      expect(result.threatDetected).toBe(true);
      expect(result.reason).toBe('tor_network_access');
      expect(result.riskScore).toBe(7);
      expect(result.recommendedAction).toBe('additional_verification_required');
      expect(result.details).toBeDefined();
      expect(result.details!.count).toBe(1);
    });

    it('should aggregate multiple threats and return highest risk', async () => {
      (NetworkThreatDetector.detect as jest.Mock).mockResolvedValue({
        threatDetected: true,
        reason: 'vpn_proxy_detected',
        riskScore: 5,
        recommendedAction: 'additional_verification_required',
      });

      (AttackPatternDetector.detect as jest.Mock).mockResolvedValue({
        threatDetected: true,
        reason: 'brute_force_critical',
        riskScore: 10,
        recommendedAction: 'device_blacklisted',
      });

      const context: ThreatDetectionContext = {
        usuarioId: 'test-user',
        ipAddress: '104.16.50.100',
      };

      const result = await ThreatDetectionService.detectThreats(context);

      expect(result.threatDetected).toBe(true);
      expect(result.reason).toBe('brute_force_critical'); // Highest risk
      expect(result.riskScore).toBe(10);
      expect(result.recommendedAction).toBe('device_blacklisted');
      expect(result.details).toBeDefined();
      expect(result.details!.count).toBe(2);
    });

    it('should handle detector failures gracefully', async () => {
      (NetworkThreatDetector.detect as jest.Mock).mockRejectedValue(new Error('Network error'));

      (BehaviorThreatDetector.detect as jest.Mock).mockResolvedValue({
        threatDetected: true,
        reason: 'bot_detected',
        riskScore: 6,
        recommendedAction: 'captcha_required',
      });

      const context: ThreatDetectionContext = {
        userAgent: 'curl/7.68.0',
      };

      const result = await ThreatDetectionService.detectThreats(context);

      // Should still detect threat from BehaviorThreatDetector
      expect(result.threatDetected).toBe(true);
      expect(result.reason).toBe('bot_detected');
      expect(result.riskScore).toBe(6);
    });
  });

  describe('shouldBlockAccess', () => {
    it('should block access for blocked IP', async () => {
      isIPBlockedSpy.mockResolvedValueOnce(true);

      const context: ThreatDetectionContext = {
        ipAddress: '1.2.3.4',
      };

      const result = await ThreatDetectionService.shouldBlockAccess(context);

      expect(isIPBlockedSpy).toHaveBeenCalledWith('1.2.3.4');
      expect(result.blocked).toBe(true);
      expect(result.reason).toBe('IP temporariamente bloqueado');
    });

    it('should block access for rate-limited device', async () => {
      isDeviceRateLimitedSpy.mockResolvedValueOnce(true);

      const context: ThreatDetectionContext = {
        deviceDetailId: 'test-device',
      };

      const result = await ThreatDetectionService.shouldBlockAccess(context);

      expect(result.blocked).toBe(true);
      expect(result.reason).toBe('Dispositivo temporariamente bloqueado');
    });

    it('should block access for forbidden device', async () => {
      isDeviceForbiddenSpy.mockResolvedValueOnce(true);

      const context: ThreatDetectionContext = {
        usuarioId: 'test-user',
        deviceDetailId: 'test-device',
      };

      const result = await ThreatDetectionService.shouldBlockAccess(context);

      expect(result.blocked).toBe(true);
      expect(result.reason).toBe('Dispositivo proibido para este usuário');
    });

    it('should block access for globally forbidden device', async () => {
      isDeviceGloballyForbiddenSpy.mockResolvedValueOnce(true);

      const context: ThreatDetectionContext = {
        deviceDetailId: 'test-device',
      };

      const result = await ThreatDetectionService.shouldBlockAccess(context);

      expect(result.blocked).toBe(true);
      expect(result.reason).toBe('Dispositivo globalmente proibido');
    });

    it('should allow access when no blocks apply', async () => {
      const context: ThreatDetectionContext = {
        usuarioId: 'test-user',
        deviceDetailId: 'test-device',
        ipAddress: '1.2.3.4',
      };

      const result = await ThreatDetectionService.shouldBlockAccess(context);

      expect(result.blocked).toBe(false);
    });
  });

  describe('recordAndRespondToThreat', () => {
    it('should record threat with all details', async () => {
      const threat = {
        threatDetected: true,
        reason: 'brute_force_attack',
        riskScore: 8,
        recommendedAction: 'temporary_ip_block',
      };

      const context: ThreatDetectionContext = {
        usuarioId: 'test-user',
        deviceDetailId: 'test-device',
        ipAddress: '1.2.3.4',
        loginAttemptId: 'login-123',
      };

      await ThreatDetectionService.recordAndRespondToThreat(threat, context);

      expect(recordSuspiciousActivitySpy).toHaveBeenCalledWith(
        expect.objectContaining({
          deviceDetailId: 'test-device',
          loginAttemptId: 'login-123',
          riskScore: 8,
          reason: 'brute_force_attack',
          autoActionTaken: 'temporary_ip_block',
        }),
        expect.objectContaining({
          executeAction: true,
          ipAddress: '1.2.3.4',
          usuarioId: 'test-user',
        })
      );
    });

    it('should not record when no threat detected', async () => {
      const threat = {
        threatDetected: false,
        riskScore: 0,
      };

      const context: ThreatDetectionContext = {
        usuarioId: 'test-user',
      };

      await ThreatDetectionService.recordAndRespondToThreat(threat, context);

      expect(recordSuspiciousActivitySpy).not.toHaveBeenCalled();
    });

    it('should not record without device detail ID', async () => {
      const threat = {
        threatDetected: true,
        reason: 'some_threat',
        riskScore: 5,
      };

      const context: ThreatDetectionContext = {
        usuarioId: 'test-user',
        // No deviceDetailId
      };

      await ThreatDetectionService.recordAndRespondToThreat(threat, context);

      expect(recordSuspiciousActivitySpy).not.toHaveBeenCalled();
    });
  });

  describe('Edge Cases', () => {
    it('should handle empty context', async () => {
      const context: ThreatDetectionContext = {};

      const result = await ThreatDetectionService.detectThreats(context);

      expect(result.threatDetected).toBe(false);
    });

    it('should handle all detectors failing', async () => {
      (NetworkThreatDetector.detect as jest.Mock).mockRejectedValue(new Error('Error 1'));
      (BehaviorThreatDetector.detect as jest.Mock).mockRejectedValue(new Error('Error 2'));
      (GeographicThreatDetector.detect as jest.Mock).mockRejectedValue(new Error('Error 3'));
      (AttackPatternDetector.detect as jest.Mock).mockRejectedValue(new Error('Error 4'));
      (SessionThreatDetector.detect as jest.Mock).mockRejectedValue(new Error('Error 5'));

      const context: ThreatDetectionContext = {
        usuarioId: 'test-user',
      };

      const result = await ThreatDetectionService.detectThreats(context);

      expect(result.threatDetected).toBe(false);
      expect(result.riskScore).toBe(0);
    });
  });

  describe('Auto Action Strategy Integration', () => {
    it('should use AutoActionStrategy to determine action based on threat and risk', async () => {
      const threat = {
        threatDetected: true,
        reason: 'brute_force_critical',
        riskScore: 10,
        recommendedAction: 'some_action', // Should be overridden
      };

      const context: ThreatDetectionContext = {
        usuarioId: 'test-user',
        deviceDetailId: 'test-device',
        ipAddress: '1.2.3.4',
        loginAttemptId: 'login-123',
      };

      await ThreatDetectionService.recordAndRespondToThreat(threat, context);

      // Should use AutoActionStrategy to decide action (account_locked for critical brute force)
      expect(recordSuspiciousActivitySpy).toHaveBeenCalledWith(
        expect.objectContaining({
          autoActionTaken: 'account_locked', // Not 'some_action'
        }),
        expect.anything()
      );
    });

    it('should use fallback action when primary action lacks required context', async () => {
      const threat = {
        threatDetected: true,
        reason: 'impossible_travel',
        riskScore: 8,
        recommendedAction: 'session_revoked',
      };

      // No session ID provided
      const context: ThreatDetectionContext = {
        usuarioId: 'test-user',
        deviceDetailId: 'test-device',
        ipAddress: '1.2.3.4',
        loginAttemptId: 'login-123',
      };

      await ThreatDetectionService.recordAndRespondToThreat(threat, context);

      // Should fallback to additional_verification_required since no session
      expect(recordSuspiciousActivitySpy).toHaveBeenCalledWith(
        expect.objectContaining({
          autoActionTaken: 'additional_verification_required',
        }),
        expect.anything()
      );
    });

    it('should apply correct action for different risk levels', async () => {
      // Test medium risk
      const mediumThreat = {
        threatDetected: true,
        reason: 'brute_force_pattern_detected',
        riskScore: 6,
        recommendedAction: 'whatever',
      };

      const context: ThreatDetectionContext = {
        usuarioId: 'test-user',
        deviceDetailId: 'test-device',
        ipAddress: '1.2.3.4',
        loginAttemptId: 'login-123',
      };

      await ThreatDetectionService.recordAndRespondToThreat(mediumThreat, context);

      // 2026-11-28: senha errada numa conta só fica registrada, sem segurar o
      // aparelho — o bloqueio da própria conta já cobre o caso.
      expect(recordSuspiciousActivitySpy).toHaveBeenCalledWith(
        expect.objectContaining({
          autoActionTaken: 'additional_verification_required',
        }),
        expect.anything()
      );
    });
  });
});
