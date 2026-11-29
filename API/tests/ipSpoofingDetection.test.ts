/**
 * IP Spoofing Detection Tests
 * 
 * Tests for detecting and logging IP spoofing attempts when clients
 * send X-Forwarded-For or similar headers from untrusted IPs.
 */

import { Request } from 'express';
import { 
  detectIPSpoofing, 
  isTrustedProxy, 
  CLOUDFLARE_IP_RANGES,
  IPSpoofingDetection 
} from '../src/utils/getClientIP';
import { detectAndLogIPSpoofing, checkAndLogIPSpoofing } from '../src/middleware/ipSpoofingDetection';
import { prisma } from '../src/prismaClient';
import { DeviceDetailService } from '../src/services/security/deviceDetailService';
import { fingerprintDoPedido } from '../src/services/auth/sessionServiceSecure';

// Mock prisma
jest.mock('../src/prismaClient', () => ({
  prisma: {
    suspiciousActivityLog: {
      create: jest.fn(),
    },
    deviceDetail: {
      findFirst: jest.fn(),
    },
  },
}));

// Mock device services
jest.mock('../src/services/security/deviceDetailService');
jest.mock('../src/services/auth/sessionServiceSecure');

describe('IP Spoofing Detection', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('isTrustedProxy', () => {
    it('should trust localhost IPs', () => {
      expect(isTrustedProxy('127.0.0.1')).toBe(true);
      expect(isTrustedProxy('::1')).toBe(true);
      expect(isTrustedProxy('::ffff:127.0.0.1')).toBe(true);
    });

    it('should trust Cloudflare IP ranges', () => {
      // Test a few known Cloudflare IPs
      expect(isTrustedProxy('173.245.48.1')).toBe(true);
      expect(isTrustedProxy('103.21.244.1')).toBe(true);
      expect(isTrustedProxy('104.16.0.1')).toBe(true);
    });

    it('should not trust random public IPs', () => {
      expect(isTrustedProxy('8.8.8.8')).toBe(false);
      expect(isTrustedProxy('1.1.1.1')).toBe(false);
      // 192.168.0.0/16 is intentionally trusted as a private/internal proxy
      // range (nginx, Docker bridge, k8s node IPs). See getClientIP.ts.
      expect(isTrustedProxy('203.0.113.5')).toBe(false);   // TEST-NET-3
      expect(isTrustedProxy('198.51.100.5')).toBe(false);  // TEST-NET-2
    });

    it('should trust RFC 1918 private ranges (internal proxies)', () => {
      // The runtime deliberately trusts 10/8, 172.16/12, 192.168/16 because
      // internal nginx / Docker / k8s traffic arrives via those ranges.
      expect(isTrustedProxy('10.0.0.1')).toBe(true);
      expect(isTrustedProxy('172.16.0.1')).toBe(true);
      expect(isTrustedProxy('192.168.1.1')).toBe(true);
    });

    it('should return false for undefined', () => {
      expect(isTrustedProxy(undefined)).toBe(false);
    });
  });

  describe('detectIPSpoofing', () => {
    function createMockRequest(options: {
      socketIP: string;
      xForwardedFor?: string;
      xRealIP?: string;
      cfConnectingIP?: string;
    }): Request {
      return {
        socket: {
          remoteAddress: options.socketIP,
        },
        headers: {
          ...(options.xForwardedFor && { 'x-forwarded-for': options.xForwardedFor }),
          ...(options.xRealIP && { 'x-real-ip': options.xRealIP }),
          ...(options.cfConnectingIP && { 'cf-connecting-ip': options.cfConnectingIP }),
        },
      } as any;
    }

    it('should not detect spoofing from trusted proxy (Cloudflare)', () => {
      const req = createMockRequest({
        socketIP: '104.16.0.1', // Cloudflare IP
        xForwardedFor: '203.0.113.5',
      });

      const result = detectIPSpoofing(req);

      expect(result.spoofingDetected).toBe(false);
      expect(result.socketIP).toBe('104.16.0.1');
      expect(result.spoofedHeaders).toEqual([]);
    });

    it('should not detect spoofing from localhost', () => {
      const req = createMockRequest({
        socketIP: '127.0.0.1',
        xForwardedFor: '203.0.113.5',
      });

      const result = detectIPSpoofing(req);

      expect(result.spoofingDetected).toBe(false);
      expect(result.socketIP).toBe('127.0.0.1');
    });

    it('should detect spoofing with X-Forwarded-For from untrusted IP', () => {
      const req = createMockRequest({
        socketIP: '203.0.113.99', // Attacker's real IP
        xForwardedFor: '8.8.8.8', // Spoofed IP
      });

      const result = detectIPSpoofing(req);

      expect(result.spoofingDetected).toBe(true);
      expect(result.socketIP).toBe('203.0.113.99');
      expect(result.attemptedIP).toBe('8.8.8.8');
      expect(result.spoofedHeaders).toContain('X-Forwarded-For');
      expect(result.reason).toContain('203.0.113.99');
      expect(result.reason).toContain('8.8.8.8');
    });

    it('should detect spoofing with X-Real-IP from untrusted IP', () => {
      // Use a TEST-NET range (203.0.113.0/24, RFC 5737) for the socket IP —
      // it's a real, untrusted public range. The earlier 192.168.1.100 socket
      // IP was a private address which the runtime treats as a trusted
      // internal proxy, so the spoof check correctly returned `false`.
      const req = createMockRequest({
        socketIP: '203.0.113.100',
        xRealIP: '1.1.1.1',
      });

      const result = detectIPSpoofing(req);

      expect(result.spoofingDetected).toBe(true);
      expect(result.socketIP).toBe('203.0.113.100');
      expect(result.attemptedIP).toBe('1.1.1.1');
      expect(result.spoofedHeaders).toContain('X-Real-IP');
    });

    it('should detect spoofing with CF-Connecting-IP from untrusted IP', () => {
      // 198.51.100.0/24 is TEST-NET-2 (RFC 5737) — a real untrusted public
      // range. Previous version used 10.0.0.1 which is a trusted private IP.
      const req = createMockRequest({
        socketIP: '198.51.100.1',
        cfConnectingIP: '203.0.113.5',
      });

      const result = detectIPSpoofing(req);

      expect(result.spoofingDetected).toBe(true);
      expect(result.socketIP).toBe('198.51.100.1');
      expect(result.attemptedIP).toBe('203.0.113.5');
      expect(result.spoofedHeaders).toContain('CF-Connecting-IP');
    });

    it('should detect multiple spoofed headers', () => {
      const req = createMockRequest({
        socketIP: '198.51.100.1',
        xForwardedFor: '8.8.8.8',
        xRealIP: '1.1.1.1',
        cfConnectingIP: '9.9.9.9',
      });

      const result = detectIPSpoofing(req);

      expect(result.spoofingDetected).toBe(true);
      expect(result.socketIP).toBe('198.51.100.1');
      expect(result.attemptedIP).toBe('8.8.8.8'); // First header wins
      expect(result.spoofedHeaders).toContain('X-Forwarded-For');
      expect(result.spoofedHeaders).toContain('X-Real-IP');
      expect(result.spoofedHeaders).toContain('CF-Connecting-IP');
      expect(result.spoofedHeaders.length).toBe(3);
    });

    it('should not detect spoofing when no proxy headers present', () => {
      const req = createMockRequest({
        socketIP: '203.0.113.5',
      });

      const result = detectIPSpoofing(req);

      expect(result.spoofingDetected).toBe(false);
      expect(result.socketIP).toBe('203.0.113.5');
      expect(result.spoofedHeaders).toEqual([]);
    });

    it('should handle X-Forwarded-For with multiple IPs', () => {
      const req = createMockRequest({
        socketIP: '198.51.100.50',
        xForwardedFor: '203.0.113.1, 198.51.100.2, 198.51.100.3',
      });

      const result = detectIPSpoofing(req);

      expect(result.spoofingDetected).toBe(true);
      expect(result.attemptedIP).toBe('203.0.113.1'); // First IP in chain
    });
  });

  describe('detectAndLogIPSpoofing middleware', () => {
    let mockReq: any;
    let mockRes: any;
    let mockNext: jest.Mock;

    beforeEach(() => {
      mockReq = {
        socket: { remoteAddress: '203.0.113.99' },
        headers: {},
        originalUrl: '/api/test',
        method: 'GET',
      };
      mockRes = {};
      mockNext = jest.fn();

      (prisma.suspiciousActivityLog.create as jest.Mock).mockResolvedValue({
        id: 'log-id-123',
      });
      (prisma.deviceDetail.findFirst as jest.Mock).mockResolvedValue(null);
      // 2026-11-28: o middleware busca o aparelho pelo identificador do pedido,
      // sem um segundo resumo por cima (era o que fazia a busca nunca achar).
      (fingerprintDoPedido as jest.Mock).mockReturnValue('fingerprint-hash');
    });

    it('should not log when no spoofing detected', async () => {
      // No proxy headers = no spoofing
      mockReq.socket.remoteAddress = '203.0.113.5';

      await detectAndLogIPSpoofing(mockReq, mockRes, mockNext);

      expect(prisma.suspiciousActivityLog.create).not.toHaveBeenCalled();
      expect(mockNext).toHaveBeenCalled();
    });

    it('should log spoofing attempt to database', async () => {
      mockReq.headers = {
        'x-forwarded-for': '8.8.8.8',
        'user-agent': 'Mozilla/5.0 Test',
      };

      await detectAndLogIPSpoofing(mockReq, mockRes, mockNext);

      expect(prisma.suspiciousActivityLog.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          risk_score: 8,
          reason: expect.stringContaining('IP spoofing'),
          auto_action_taken: null,
        }),
      });
      expect(mockNext).toHaveBeenCalled();
    });

    it('should include device details when available', async () => {
      mockReq.headers = {
        'x-forwarded-for': '1.1.1.1',
        'x-device-info': JSON.stringify({
          user_agent: 'Chrome/100',
          device_type: 'mobile',
        }),
      };

      const mockDevice = { id: 'device-123' };
      (prisma.deviceDetail.findFirst as jest.Mock).mockResolvedValue(mockDevice);

      await detectAndLogIPSpoofing(mockReq, mockRes, mockNext);

      expect(prisma.deviceDetail.findFirst).toHaveBeenCalledWith({ where: { fingerprint_hash: 'fingerprint-hash' } });

      expect(prisma.suspiciousActivityLog.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          device_detail_id: 'device-123',
          risk_score: 8,
        }),
      });
    });

    it('should include session ID when authenticated', async () => {
      mockReq.headers = { 'x-real-ip': '9.9.9.9' };
      mockReq.user = { id: 'user-456' };
      mockReq.sessionId = 'session-789';

      await detectAndLogIPSpoofing(mockReq, mockRes, mockNext);

      expect(prisma.suspiciousActivityLog.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          sessao_id: 'session-789',
          risk_score: 8,
        }),
      });
    });

    it('should handle database errors gracefully', async () => {
      mockReq.headers = { 'x-forwarded-for': '8.8.8.8' };
      (prisma.suspiciousActivityLog.create as jest.Mock).mockRejectedValue(
        new Error('Database error')
      );

      await detectAndLogIPSpoofing(mockReq, mockRes, mockNext);

      // Should still call next() even on error (fail open)
      expect(mockNext).toHaveBeenCalled();
    });

    it('should not log for trusted Cloudflare IPs', async () => {
      mockReq.socket.remoteAddress = '104.16.0.1'; // Cloudflare IP
      mockReq.headers = { 'x-forwarded-for': '203.0.113.5' };

      await detectAndLogIPSpoofing(mockReq, mockRes, mockNext);

      expect(prisma.suspiciousActivityLog.create).not.toHaveBeenCalled();
      expect(mockNext).toHaveBeenCalled();
    });

    it('should not log for localhost', async () => {
      mockReq.socket.remoteAddress = '127.0.0.1';
      mockReq.headers = { 'x-forwarded-for': '203.0.113.5' };

      await detectAndLogIPSpoofing(mockReq, mockRes, mockNext);

      expect(prisma.suspiciousActivityLog.create).not.toHaveBeenCalled();
      expect(mockNext).toHaveBeenCalled();
    });
  });

  describe('checkAndLogIPSpoofing', () => {
    let mockReq: any;

    beforeEach(() => {
      mockReq = {
        socket: { remoteAddress: '198.51.100.1' },
        headers: {},
        originalUrl: '/api/test',
        method: 'POST',
      };

      (prisma.suspiciousActivityLog.create as jest.Mock).mockResolvedValue({
        id: 'log-id-456',
      });
      (prisma.deviceDetail.findFirst as jest.Mock).mockResolvedValue(null);
    });

    it('should return false when no spoofing detected', async () => {
      const result = await checkAndLogIPSpoofing(mockReq);

      expect(result).toBe(false);
      expect(prisma.suspiciousActivityLog.create).not.toHaveBeenCalled();
    });

    it('should return true and log when spoofing detected', async () => {
      mockReq.headers = { 'x-forwarded-for': '8.8.8.8' };

      const result = await checkAndLogIPSpoofing(
        mockReq,
        'session-123'
      );

      expect(result).toBe(true);
      expect(prisma.suspiciousActivityLog.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          sessao_id: 'session-123',
          risk_score: 8,
        }),
      });
    });

    it('should handle errors gracefully and return false', async () => {
      mockReq.headers = { 'x-real-ip': '1.1.1.1' };
      (prisma.suspiciousActivityLog.create as jest.Mock).mockRejectedValue(
        new Error('DB error')
      );

      const result = await checkAndLogIPSpoofing(mockReq);

      expect(result).toBe(false);
    });
  });

  describe('CIDR range checking', () => {
    it('should correctly identify IPs in Cloudflare ranges', () => {
      // Test IPs from different Cloudflare ranges
      const cloudflareIPs = [
        '173.245.48.50',   // In 173.245.48.0/20
        '103.21.244.100',  // In 103.21.244.0/22
        '104.16.100.50',   // In 104.16.0.0/13
        '141.101.64.1',    // In 141.101.64.0/18
      ];

      cloudflareIPs.forEach(ip => {
        expect(isTrustedProxy(ip)).toBe(true);
      });
    });

    it('should correctly reject IPs outside Cloudflare ranges', () => {
      // Untrusted: public IPs that are NOT in Cloudflare's published ranges
      // AND not in RFC 1918 private space (which the runtime trusts as
      // internal proxies). Use TEST-NET ranges to keep this test stable.
      const nonCloudflareIPs = [
        '173.245.0.1',     // Outside 173.245.48.0/20
        '103.21.248.1',    // Outside 103.21.244.0/22 (which covers 244-247)
        '8.8.8.8',         // Google DNS
        '9.9.9.9',         // Quad9 DNS
        '203.0.113.5',     // TEST-NET-3 (RFC 5737)
      ];

      nonCloudflareIPs.forEach(ip => {
        expect(isTrustedProxy(ip)).toBe(false);
      });
    });
  });
});
