/**
 * NetworkThreatDetector Tests
 */

import { NetworkThreatDetector } from '../../src/services/security/threatDetection/detectors/NetworkThreatDetector';
import { ThreatDetectionContext } from '../../src/services/security/threatDetection/types';

describe('NetworkThreatDetector', () => {
  describe('Tor Network Detection', () => {
    it('should detect Tor exit node IPs', async () => {
      const context: ThreatDetectionContext = {
        ipAddress: '176.10.99.200',
        usuarioId: 'test-user-id',
      };

      const result = await NetworkThreatDetector.detect(context);

      expect(result.threatDetected).toBe(true);
      expect(result.reason).toBe('tor_network_access');
      expect(result.riskScore).toBe(7);
      expect(result.recommendedAction).toBe('additional_verification_required');
      expect(result.details).toHaveProperty('detected', true);
      expect(result.details).toHaveProperty('type', 'tor_exit_node');
    });

    it('should detect multiple Tor IP ranges', async () => {
      const torIPs = ['176.10.99.1', '185.220.100.5', '185.220.101.10', '45.61.185.50'];

      for (const ip of torIPs) {
        const context: ThreatDetectionContext = { ipAddress: ip };
        const result = await NetworkThreatDetector.detect(context);
        expect(result.threatDetected).toBe(true);
        expect(result.reason).toBe('tor_network_access');
      }
    });

    it('should not flag normal IPs as Tor', async () => {
      const context: ThreatDetectionContext = {
        ipAddress: '192.168.1.1',
      };

      const result = await NetworkThreatDetector.detect(context);

      expect(result.threatDetected).toBe(false);
    });
  });

  describe('VPN/Proxy Detection', () => {
    it('should detect known VPN/Proxy providers', async () => {
      const context: ThreatDetectionContext = {
        ipAddress: '104.16.50.100',
      };

      const result = await NetworkThreatDetector.detect(context);

      expect(result.threatDetected).toBe(true);
      expect(result.reason).toBe('vpn_proxy_detected');
      expect(result.riskScore).toBe(5);
      expect(result.recommendedAction).toBe('additional_verification_required');
    });

    it('should detect multiple VPN ranges', async () => {
      const vpnIPs = ['104.16.1.1', '172.67.50.50', '104.21.100.100'];

      for (const ip of vpnIPs) {
        const context: ThreatDetectionContext = { ipAddress: ip };
        const result = await NetworkThreatDetector.detect(context);
        expect(result.threatDetected).toBe(true);
        expect(result.reason).toBe('vpn_proxy_detected');
      }
    });
  });

  describe('Malicious IP Detection', () => {
    it('should detect known malicious IPs', async () => {
      const context: ThreatDetectionContext = {
        ipAddress: '45.33.32.156',
      };

      const result = await NetworkThreatDetector.detect(context);

      expect(result.threatDetected).toBe(true);
      expect(result.reason).toBe('brute_force_attack');
      expect(result.riskScore).toBe(9);
      expect(result.recommendedAction).toBe('temporary_ip_block');
    });

    it('should detect multiple malicious IP ranges', async () => {
      const maliciousIPs = ['45.33.32.1', '192.241.50.50', '134.122.100.100'];

      for (const ip of maliciousIPs) {
        const context: ThreatDetectionContext = { ipAddress: ip };
        const result = await NetworkThreatDetector.detect(context);
        expect(result.threatDetected).toBe(true);
        expect(result.reason).toBe('brute_force_attack');
        expect(result.riskScore).toBe(9);
      }
    });
  });

  describe('Priority Detection', () => {
    it('should prioritize Tor detection over VPN', async () => {
      // If an IP matches both Tor and VPN (unlikely but possible), Tor should be detected first
      const context: ThreatDetectionContext = {
        ipAddress: '176.10.99.1',
      };

      const result = await NetworkThreatDetector.detect(context);

      expect(result.reason).toBe('tor_network_access');
    });

    it('should prioritize malicious IP detection over VPN', async () => {
      const context: ThreatDetectionContext = {
        ipAddress: '45.33.32.50',
      };

      const result = await NetworkThreatDetector.detect(context);

      expect(result.reason).toBe('brute_force_attack');
      expect(result.riskScore).toBe(9);
    });
  });

  describe('Edge Cases', () => {
    it('should handle missing IP address', async () => {
      const context: ThreatDetectionContext = {};

      const result = await NetworkThreatDetector.detect(context);

      expect(result.threatDetected).toBe(false);
      expect(result.riskScore).toBe(0);
    });

    it('should handle null IP address', async () => {
      const context: ThreatDetectionContext = {
        ipAddress: null as any,
      };

      const result = await NetworkThreatDetector.detect(context);

      expect(result.threatDetected).toBe(false);
    });

    it('should not detect clean IPs', async () => {
      const cleanIPs = ['8.8.8.8', '1.1.1.1', '192.168.1.100', '10.0.0.1'];

      for (const ip of cleanIPs) {
        const context: ThreatDetectionContext = { ipAddress: ip };
        const result = await NetworkThreatDetector.detect(context);
        expect(result.threatDetected).toBe(false);
      }
    });
  });
});
