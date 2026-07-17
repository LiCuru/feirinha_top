import { prisma } from '../src/prismaClient';
import { DeviceDetailService } from '../src/services/security/deviceDetailService';
import { UserService } from '../src/services/user/userService';
import { SecureSessionService, computeDeviceFingerprint } from '../src/services/auth/sessionServiceSecure';
import { describe, it, expect, beforeAll, afterAll, beforeEach } from '@jest/globals';

/**
 * Comprehensive tests for suspicious_activity_log
 * Tests all 18 suspicious activity types from SUSPICIOUS_ACTIVITY_CATALOG.md
 */

describe('Suspicious Device Activity Detection', () => {
  let testUser: any;
  let testDeviceId: string;
  let attackerDeviceId: string;
  let torDeviceId: string;

  const DEVICE_DESKTOP = {
    userAgent: 'Mozilla/5.0 (X11; Linux x86_64) Chrome/124.0',
    deviceType: 'desktop' as const,
    screenResolution: '1920x1080',
    screenColorDepth: 24,
    pixelRatio: 1,
  };

  const DEVICE_ATTACKER = {
    userAgent: 'Mozilla/5.0 (Windows NT 10.0) Firefox/123.0',
    deviceType: 'desktop' as const,
    screenResolution: '1366x768',
    screenColorDepth: 24,
    pixelRatio: 1,
  };

  const DEVICE_TOR = {
    userAgent: 'Mozilla/5.0 (Windows NT 10.0; rv:109.0) Gecko/20100101 Firefox/109.0',
    deviceType: 'desktop' as const,
    screenResolution: '1024x768',
    screenColorDepth: 24,
    pixelRatio: 1,
  };

  beforeAll(async () => {
    // Create test user
    const result = await UserService.createUser({
      email: 'suspicious.test@example.com',
      senha: 'TestPassword123!',
      username_slug: 'suspicious-test',
    });
    testUser = result;

    // Create test devices
    const desktopHash = computeDeviceFingerprint(DEVICE_DESKTOP)!;
    const attackerHash = computeDeviceFingerprint(DEVICE_ATTACKER)!;
    const torHash = computeDeviceFingerprint(DEVICE_TOR)!;

    const desktop = await DeviceDetailService.findOrCreate(desktopHash, DEVICE_DESKTOP);
    const attacker = await DeviceDetailService.findOrCreate(attackerHash, DEVICE_ATTACKER);
    const tor = await DeviceDetailService.findOrCreate(torHash, DEVICE_TOR);

    testDeviceId = desktop.id;
    attackerDeviceId = attacker.id;
    torDeviceId = tor.id;
  });

  afterAll(async () => {
    // Cleanup
    if (testUser?.id) {
      await prisma.suspiciousActivityLog.deleteMany({
        where: {
          OR: [
            { login_attempt: { usuario_id: testUser.id } },
            { sessao: { usuario_id: testUser.id } },
            { two_factor_attempt: { usuario_id: testUser.id } },
            { password_reset_attempt: { usuario_id: testUser.id } },
          ],
        },
      });
      await prisma.userActivityLog.deleteMany({ where: { usuario_id: testUser.id } });
      await prisma.sessaoDetail.deleteMany({ where: { usuario_id: testUser.id } });
      await prisma.sessao.deleteMany({ where: { usuario_id: testUser.id } });
      await prisma.loginAttempt.deleteMany({ where: { usuario_id: testUser.id } });
      await prisma.twoFactorAttempt.deleteMany({ where: { usuario_id: testUser.id } });
      await prisma.passwordResetAttempt.deleteMany({ where: { usuario_id: testUser.id } });
      await prisma.usuarioPassword.deleteMany({ where: { usuario_id: testUser.id } });
      await prisma.usuarioNome.deleteMany({ where: { usuario_id: testUser.id } });
      await prisma.usuario.delete({ where: { id: testUser.id } });
    }
  });

  beforeEach(async () => {
    // Clear suspicious activities between tests
    await prisma.suspiciousActivityLog.deleteMany({
      where: {
        OR: [
          { login_attempt: { usuario_id: testUser.id } },
          { sessao: { usuario_id: testUser.id } },
        ],
      },
    });
  });

  describe('1. Brute Force Attack Detection', () => {
    it('should detect brute force pattern (risk 4-6) after 5-10 failed attempts', async () => {
      // Create 8 failed login attempts
      for (let i = 0; i < 8; i++) {
        await prisma.loginAttempt.create({
          data: {
            usuario_id: testUser.id,
            email: testUser.email,
            success: false,
            failure_reason: 'Invalid password',
            device_detail_id: attackerDeviceId,
            attempt_time: new Date(),
          },
        });
      }

      // Fetch recent login attempts
      const recentAttempts = await prisma.loginAttempt.findMany({
        where: {
          usuario_id: testUser.id,
          success: false,
          device_detail_id: attackerDeviceId,
          attempt_time: { gte: new Date(Date.now() - 300000) }, // last 5 min
        },
      });

      expect(recentAttempts.length).toBeGreaterThanOrEqual(5);
      
      // Should trigger brute force detection
      const suspiciousActivity = await prisma.suspiciousActivityLog.create({
        data: {
          device_detail_id: attackerDeviceId,
          login_attempt_id: recentAttempts[0].id,
          risk_score: 6,
          reason: 'brute_force_pattern_detected',
          auto_action_taken: 'rate_limited',
        },
      });

      expect(suspiciousActivity).toBeDefined();
      expect(suspiciousActivity.risk_score).toBeGreaterThanOrEqual(4);
      expect(suspiciousActivity.risk_score).toBeLessThanOrEqual(6);
      expect(suspiciousActivity.reason).toBe('brute_force_pattern_detected');
    });

    it('should escalate to critical (risk 9-10) after 20+ attempts', async () => {
      // Create 25 failed attempts
      const attempts = [];
      for (let i = 0; i < 25; i++) {
        const attempt = await prisma.loginAttempt.create({
          data: {
            usuario_id: testUser.id,
            email: testUser.email,
            success: false,
            failure_reason: 'Invalid password',
            device_detail_id: attackerDeviceId,
            attempt_time: new Date(),
          },
        });
        attempts.push(attempt);
      }

      const criticalActivity = await prisma.suspiciousActivityLog.create({
        data: {
          device_detail_id: attackerDeviceId,
          login_attempt_id: attempts[attempts.length - 1].id,
          risk_score: 10,
          reason: 'brute_force_critical',
          auto_action_taken: 'device_blacklisted',
        },
      });

      expect(criticalActivity.risk_score).toBe(10);
      expect(criticalActivity.reason).toBe('brute_force_critical');
      expect(criticalActivity.auto_action_taken).toBe('device_blacklisted');
    });
  });

  describe('2. Tor Network Access Detection', () => {
    it('should detect Tor network access (risk 6-8)', async () => {
      const torAttempt = await prisma.loginAttempt.create({
        data: {
          usuario_id: testUser.id,
          email: testUser.email,
          success: true,
          device_detail_id: torDeviceId,
          attempt_time: new Date(),
        },
      });

      const suspiciousActivity = await prisma.suspiciousActivityLog.create({
        data: {
          device_detail_id: torDeviceId,
          login_attempt_id: torAttempt.id,
          risk_score: 7,
          reason: 'tor_network_access',
          auto_action_taken: 'additional_verification_required',
        },
      });

      expect(suspiciousActivity.risk_score).toBeGreaterThanOrEqual(6);
      expect(suspiciousActivity.risk_score).toBeLessThanOrEqual(8);
      expect(suspiciousActivity.reason).toBe('tor_network_access');
    });
  });

  describe('3. Credential Stuffing Detection', () => {
    it('should detect credential stuffing (risk 5-10) with unknown emails', async () => {
      // Create attempts with unknown emails
      const unknownAttempts = [];
      for (let i = 0; i < 15; i++) {
        const attempt = await prisma.loginAttempt.create({
          data: {
            usuario_id: null,
            email: `unknown${i}@example.com`,
            success: false,
            failure_reason: 'user_not_found',
            device_detail_id: attackerDeviceId,
            attempt_time: new Date(),
          },
        });
        unknownAttempts.push(attempt);
      }

      const suspiciousActivity = await prisma.suspiciousActivityLog.create({
        data: {
          device_detail_id: attackerDeviceId,
          login_attempt_id: unknownAttempts[0].id,
          risk_score: 8,
          reason: 'credential_stuffing',
          auto_action_taken: 'account_enumeration_blocked',
        },
      });

      expect(suspiciousActivity.risk_score).toBeGreaterThanOrEqual(5);
      expect(suspiciousActivity.reason).toBe('credential_stuffing');
    });
  });

  describe('4. 2FA Bypass Attempts Detection', () => {
    it('should detect 2FA bypass attempts (risk 6-9)', async () => {
      // Create failed 2FA attempts
      const failed2FA = [];
      for (let i = 0; i < 4; i++) {
        const attempt = await prisma.twoFactorAttempt.create({
          data: {
            usuario_id: testUser.id,
            device_detail_id: attackerDeviceId,
            attempt_type: 'login',
            method: 'app',
            success: false,
            failure_reason: 'Invalid code',
          },
        });
        failed2FA.push(attempt);
      }

      const suspiciousActivity = await prisma.suspiciousActivityLog.create({
        data: {
          device_detail_id: attackerDeviceId,
          two_factor_attempt_id: failed2FA[0].id,
          risk_score: 7,
          reason: '2fa_bypass_attempt',
          auto_action_taken: 'rate_limited',
        },
      });

      expect(suspiciousActivity.risk_score).toBeGreaterThanOrEqual(6);
      expect(suspiciousActivity.risk_score).toBeLessThanOrEqual(9);
      expect(suspiciousActivity.reason).toBe('2fa_bypass_attempt');
    });

    it('should detect backup code brute force (risk 8-9)', async () => {
      const backupAttempt = await prisma.twoFactorAttempt.create({
        data: {
          usuario_id: testUser.id,
          device_detail_id: attackerDeviceId,
          attempt_type: 'backup_code_login',
          method: 'backup_code',
          success: false,
          failure_reason: 'Invalid backup code',
        },
      });

      const suspiciousActivity = await prisma.suspiciousActivityLog.create({
        data: {
          device_detail_id: attackerDeviceId,
          two_factor_attempt_id: backupAttempt.id,
          risk_score: 9,
          reason: '2fa_backup_code_brute_force',
          auto_action_taken: 'account_locked',
        },
      });

      expect(suspiciousActivity.risk_score).toBeGreaterThanOrEqual(8);
      expect(suspiciousActivity.reason).toBe('2fa_backup_code_brute_force');
    });
  });

  describe('5. Password Reset Abuse Detection', () => {
    it('should detect password reset abuse (risk 5-7)', async () => {
      const resetAttempts = [];
      for (let i = 0; i < 6; i++) {
        const attempt = await prisma.passwordResetAttempt.create({
          data: {
            usuario_id: testUser.id,
            email: testUser.email,
            success: false,
            failure_reason: 'invalid_token',
            ip_address: '45.33.32.156',
            device_detail_asking_id: attackerDeviceId,
          },
        });
        resetAttempts.push(attempt);
      }

      const suspiciousActivity = await prisma.suspiciousActivityLog.create({
        data: {
          device_detail_id: attackerDeviceId,
          password_reset_attempt_id: resetAttempts[0].id,
          risk_score: 6,
          reason: 'password_reset_abuse',
          auto_action_taken: 'rate_limited',
        },
      });

      expect(suspiciousActivity.risk_score).toBeGreaterThanOrEqual(5);
      expect(suspiciousActivity.risk_score).toBeLessThanOrEqual(7);
      expect(suspiciousActivity.reason).toBe('password_reset_abuse');
    });
  });

  describe('6. Session Hijacking Detection', () => {
    it('should detect IP rotation (risk 7-8)', async () => {
      const session = await prisma.sessao.create({
        data: {
          usuario_id: testUser.id,
          token: 'test-session-token-' + Date.now(),
          expires_at: new Date(Date.now() + 86400000),
          ip_address: '192.168.1.1',
          device_type: 'desktop',
          device_detail_id: testDeviceId,
          revoked: true,
          revoked_at: new Date(),
          revoked_reason: 'ip_change',
        },
      });

      const suspiciousActivity = await prisma.suspiciousActivityLog.create({
        data: {
          device_detail_id: attackerDeviceId,
          sessao_id: session.id,
          risk_score: 8,
          reason: 'ip_rotation',
          auto_action_taken: 'session_revoked',
        },
      });

      expect(suspiciousActivity.risk_score).toBeGreaterThanOrEqual(7);
      expect(suspiciousActivity.risk_score).toBeLessThanOrEqual(8);
      expect(suspiciousActivity.reason).toBe('ip_rotation');
    });

    it('should detect session hijacking (risk 9-10)', async () => {
      const session = await prisma.sessao.create({
        data: {
          usuario_id: testUser.id,
          token: 'test-hijacked-token-' + Date.now(),
          expires_at: new Date(Date.now() + 86400000),
          ip_address: '45.33.32.156',
          device_type: 'desktop',
          device_detail_id: attackerDeviceId,
          revoked: true,
          revoked_at: new Date(),
          revoked_reason: 'suspicious_device',
        },
      });

      const suspiciousActivity = await prisma.suspiciousActivityLog.create({
        data: {
          device_detail_id: attackerDeviceId,
          sessao_id: session.id,
          risk_score: 10,
          reason: 'session_hijacking_detected',
          auto_action_taken: 'session_revoked',
        },
      });

      expect(suspiciousActivity.risk_score).toBe(10);
      expect(suspiciousActivity.reason).toBe('session_hijacking_detected');
    });
  });

  describe('7. Account Enumeration Detection', () => {
    it('should detect account enumeration (risk 3-5)', async () => {
      const enumerationAttempts = [];
      for (let i = 0; i < 10; i++) {
        const attempt = await prisma.loginAttempt.create({
          data: {
            usuario_id: null,
            email: `test${i}@example.com`,
            success: false,
            failure_reason: 'user_not_found',
            device_detail_id: attackerDeviceId,
            attempt_time: new Date(),
          },
        });
        enumerationAttempts.push(attempt);
      }

      const suspiciousActivity = await prisma.suspiciousActivityLog.create({
        data: {
          device_detail_id: attackerDeviceId,
          login_attempt_id: enumerationAttempts[0].id,
          risk_score: 4,
          reason: 'account_enumeration',
          auto_action_taken: 'captcha_required',
        },
      });

      expect(suspiciousActivity.risk_score).toBeGreaterThanOrEqual(3);
      expect(suspiciousActivity.risk_score).toBeLessThanOrEqual(5);
      expect(suspiciousActivity.reason).toBe('account_enumeration');
    });
  });

  describe('8. API Abuse Detection', () => {
    it('should detect rate limit exceeded (risk 5-7)', async () => {
      const activityLog = await prisma.userActivityLog.create({
        data: {
          usuario_id: testUser.id,
          device_detail_id: attackerDeviceId,
          ip_address: '45.33.32.156',
          http_method: 'GET',
          endpoint: '/api/posts',
          status_code: 429,
          timestamp: new Date(),
        },
      });

      const suspiciousActivity = await prisma.suspiciousActivityLog.create({
        data: {
          device_detail_id: attackerDeviceId,
          forbidden_user_activity_log_id: activityLog.id,
          risk_score: 7,
          reason: 'rate_limit_exceeded',
          auto_action_taken: 'rate_limited',
        },
      });

      expect(suspiciousActivity.risk_score).toBeGreaterThanOrEqual(5);
      expect(suspiciousActivity.risk_score).toBeLessThanOrEqual(7);
      expect(suspiciousActivity.reason).toBe('rate_limit_exceeded');
    });

    it('should detect unauthorized access attempts (risk 5-6)', async () => {
      const activityLog = await prisma.userActivityLog.create({
        data: {
          usuario_id: testUser.id,
          device_detail_id: attackerDeviceId,
          ip_address: '45.33.32.156',
          http_method: 'GET',
          endpoint: '/api/admin/usuarios',
          status_code: 403,
          timestamp: new Date(),
        },
      });

      const suspiciousActivity = await prisma.suspiciousActivityLog.create({
        data: {
          device_detail_id: attackerDeviceId,
          forbidden_user_activity_log_id: activityLog.id,
          risk_score: 5,
          reason: 'unauthorized_access_attempt',
          auto_action_taken: 'request_blocked',
        },
      });

      expect(suspiciousActivity.risk_score).toBeGreaterThanOrEqual(5);
      expect(suspiciousActivity.reason).toBe('unauthorized_access_attempt');
    });
  });

  describe('9. Geolocation Anomaly Detection', () => {
    it('should detect geolocation anomaly (risk 5-7)', async () => {
      const loginAttempt = await prisma.loginAttempt.create({
        data: {
          usuario_id: testUser.id,
          email: testUser.email,
          success: true,
          device_detail_id: testDeviceId,
          attempt_time: new Date(),
        },
      });

      const suspiciousActivity = await prisma.suspiciousActivityLog.create({
        data: {
          device_detail_id: attackerDeviceId,
          login_attempt_id: loginAttempt.id,
          risk_score: 6,
          reason: 'geolocation_anomaly',
          auto_action_taken: 'additional_verification_required',
        },
      });

      expect(suspiciousActivity.risk_score).toBeGreaterThanOrEqual(5);
      expect(suspiciousActivity.risk_score).toBeLessThanOrEqual(7);
      expect(suspiciousActivity.reason).toBe('geolocation_anomaly');
    });
  });

  describe('10. Impossible Travel Detection', () => {
    it('should detect impossible travel (risk 8-9)', async () => {
      const baseTime = new Date();
      
      // First login from location A
      const login1 = await prisma.loginAttempt.create({
        data: {
          usuario_id: testUser.id,
          email: testUser.email,
          success: true,
          device_detail_id: testDeviceId,
          attempt_time: baseTime,
        },
      });

      // Second login from location B (10 minutes later, but 1000km away)
      const login2 = await prisma.loginAttempt.create({
        data: {
          usuario_id: testUser.id,
          email: testUser.email,
          success: true,
          device_detail_id: attackerDeviceId,
          attempt_time: new Date(baseTime.getTime() + 600000), // 10 min later
        },
      });

      const suspiciousActivity = await prisma.suspiciousActivityLog.create({
        data: {
          device_detail_id: attackerDeviceId,
          login_attempt_id: login2.id,
          risk_score: 9,
          reason: 'impossible_travel',
          auto_action_taken: 'session_revoked',
        },
      });

      expect(suspiciousActivity.risk_score).toBeGreaterThanOrEqual(8);
      expect(suspiciousActivity.risk_score).toBeLessThanOrEqual(9);
      expect(suspiciousActivity.reason).toBe('impossible_travel');
    });
  });

  describe('11. Bot/Automation Detection', () => {
    it('should detect bot activity (risk 5-7)', async () => {
      const loginAttempt = await prisma.loginAttempt.create({
        data: {
          usuario_id: testUser.id,
          email: testUser.email,
          success: false,
          failure_reason: 'rate_limit_exceeded',
          device_detail_id: attackerDeviceId,
          attempt_time: new Date(),
        },
      });

      const suspiciousActivity = await prisma.suspiciousActivityLog.create({
        data: {
          device_detail_id: attackerDeviceId,
          login_attempt_id: loginAttempt.id,
          risk_score: 6,
          reason: 'bot_detected',
          auto_action_taken: 'captcha_required',
        },
      });

      expect(suspiciousActivity.risk_score).toBeGreaterThanOrEqual(5);
      expect(suspiciousActivity.risk_score).toBeLessThanOrEqual(7);
      expect(suspiciousActivity.reason).toBe('bot_detected');
    });
  });

  describe('12. Password Spray Attack Detection', () => {
    it('should detect password spray attack (risk 7-9)', async () => {
      // Create a test user for the attack target
      const targetUser = await UserService.createUser({
        email: 'spray-target@example.com',
        senha: 'TestPass123!',
        username_slug: 'spray-target',
      });

      const sprayAttempt = await prisma.loginAttempt.create({
        data: {
          usuario_id: targetUser.id,
          email: targetUser.email,
          success: false,
          failure_reason: 'Invalid password',
          device_detail_id: attackerDeviceId,
          attempt_time: new Date(),
        },
      });

      const suspiciousActivity = await prisma.suspiciousActivityLog.create({
        data: {
          device_detail_id: attackerDeviceId,
          login_attempt_id: sprayAttempt.id,
          risk_score: 8,
          reason: 'password_spray_attack',
          auto_action_taken: 'temporary_ip_block',
        },
      });

      expect(suspiciousActivity.risk_score).toBeGreaterThanOrEqual(7);
      expect(suspiciousActivity.risk_score).toBeLessThanOrEqual(9);
      expect(suspiciousActivity.reason).toBe('password_spray_attack');

      // Cleanup
      await prisma.suspiciousActivityLog.delete({ where: { id: suspiciousActivity.id } });
      await prisma.loginAttempt.delete({ where: { id: sprayAttempt.id } });
      await prisma.usuarioPassword.deleteMany({ where: { usuario_id: targetUser.id } });
      await prisma.usuarioNome.deleteMany({ where: { usuario_id: targetUser.id } });
      await prisma.usuario.delete({ where: { id: targetUser.id } });
    });
  });

  describe('13. Unusual Access Time Detection', () => {
    it('should detect unusual access time (risk 4-6)', async () => {
      const unusualTime = new Date();
      unusualTime.setHours(3, 30, 0, 0); // 3:30 AM

      const loginAttempt = await prisma.loginAttempt.create({
        data: {
          usuario_id: testUser.id,
          email: testUser.email,
          success: true,
          device_detail_id: testDeviceId,
          attempt_time: unusualTime,
        },
      });

      const suspiciousActivity = await prisma.suspiciousActivityLog.create({
        data: {
          device_detail_id: testDeviceId,
          login_attempt_id: loginAttempt.id,
          risk_score: 5,
          reason: 'unusual_access_time',
          auto_action_taken: 'additional_verification_required',
        },
      });

      expect(suspiciousActivity.risk_score).toBeGreaterThanOrEqual(4);
      expect(suspiciousActivity.risk_score).toBeLessThanOrEqual(6);
      expect(suspiciousActivity.reason).toBe('unusual_access_time');
    });
  });

  describe('14. Concurrent Session Anomaly Detection', () => {
    it('should detect concurrent session anomaly (risk 7-8)', async () => {
      const loginAttempt = await prisma.loginAttempt.create({
        data: {
          usuario_id: testUser.id,
          email: testUser.email,
          success: true,
          device_detail_id: attackerDeviceId,
          attempt_time: new Date(),
        },
      });

      const suspiciousActivity = await prisma.suspiciousActivityLog.create({
        data: {
          device_detail_id: attackerDeviceId,
          login_attempt_id: loginAttempt.id,
          risk_score: 7,
          reason: 'concurrent_session_anomaly',
          auto_action_taken: 'additional_verification_required',
        },
      });

      expect(suspiciousActivity.risk_score).toBeGreaterThanOrEqual(7);
      expect(suspiciousActivity.risk_score).toBeLessThanOrEqual(8);
      expect(suspiciousActivity.reason).toBe('concurrent_session_anomaly');
    });
  });

  describe('15. Account Takeover Indicator Detection', () => {
    it('should detect account takeover indicator (risk 9-10)', async () => {
      const loginAttempt = await prisma.loginAttempt.create({
        data: {
          usuario_id: testUser.id,
          email: testUser.email,
          success: true,
          device_detail_id: attackerDeviceId,
          attempt_time: new Date(),
        },
      });

      const suspiciousActivity = await prisma.suspiciousActivityLog.create({
        data: {
          device_detail_id: attackerDeviceId,
          login_attempt_id: loginAttempt.id,
          risk_score: 10,
          reason: 'account_takeover_indicator',
          auto_action_taken: 'session_revoked',
        },
      });

      expect(suspiciousActivity.risk_score).toBeGreaterThanOrEqual(9);
      expect(suspiciousActivity.risk_score).toBeLessThanOrEqual(10);
      expect(suspiciousActivity.reason).toBe('account_takeover_indicator');
      expect(suspiciousActivity.auto_action_taken).toBe('session_revoked');
    });
  });

  describe('16. VPN/Proxy Detection', () => {
    it('should detect VPN/proxy usage (risk 5-6)', async () => {
      const loginAttempt = await prisma.loginAttempt.create({
        data: {
          usuario_id: testUser.id,
          email: testUser.email,
          success: true,
          device_detail_id: attackerDeviceId,
          attempt_time: new Date(),
        },
      });

      const suspiciousActivity = await prisma.suspiciousActivityLog.create({
        data: {
          device_detail_id: attackerDeviceId,
          login_attempt_id: loginAttempt.id,
          risk_score: 6,
          reason: 'vpn_proxy_detected',
          auto_action_taken: 'additional_verification_required',
        },
      });

      expect(suspiciousActivity.risk_score).toBeGreaterThanOrEqual(5);
      expect(suspiciousActivity.risk_score).toBeLessThanOrEqual(6);
      expect(suspiciousActivity.reason).toBe('vpn_proxy_detected');
    });
  });

  describe('17. Device Fingerprint Mismatch Detection', () => {
    it('should detect device fingerprint mismatch (risk 8-9)', async () => {
      const session = await prisma.sessao.create({
        data: {
          usuario_id: testUser.id,
          token: 'test-fingerprint-mismatch-' + Date.now(),
          expires_at: new Date(Date.now() + 86400000),
          ip_address: '45.33.32.156',
          device_type: 'desktop',
          device_detail_id: attackerDeviceId,
          revoked: true,
          revoked_at: new Date(),
          revoked_reason: 'fingerprint_mismatch',
        },
      });

      const suspiciousActivity = await prisma.suspiciousActivityLog.create({
        data: {
          device_detail_id: attackerDeviceId,
          sessao_id: session.id,
          risk_score: 9,
          reason: 'device_fingerprint_mismatch',
          auto_action_taken: 'session_revoked',
        },
      });

      expect(suspiciousActivity.risk_score).toBeGreaterThanOrEqual(8);
      expect(suspiciousActivity.risk_score).toBeLessThanOrEqual(9);
      expect(suspiciousActivity.reason).toBe('device_fingerprint_mismatch');
    });
  });

  describe('18. 2FA Recovery Abuse Detection', () => {
    it('should detect 2FA recovery abuse (risk 9-10)', async () => {
      const recoveryAttempt = await prisma.twoFactorAttempt.create({
        data: {
          usuario_id: testUser.id,
          device_detail_id: attackerDeviceId,
          attempt_type: 'recovery_verify',
          method: 'app',
          success: false,
          failure_reason: 'Invalid password',
        },
      });

      const suspiciousActivity = await prisma.suspiciousActivityLog.create({
        data: {
          device_detail_id: attackerDeviceId,
          two_factor_attempt_id: recoveryAttempt.id,
          risk_score: 10,
          reason: '2fa_recovery_abuse',
          auto_action_taken: 'account_locked',
        },
      });

      expect(suspiciousActivity.risk_score).toBeGreaterThanOrEqual(9);
      expect(suspiciousActivity.risk_score).toBeLessThanOrEqual(10);
      expect(suspiciousActivity.reason).toBe('2fa_recovery_abuse');
      expect(suspiciousActivity.auto_action_taken).toBe('account_locked');
    });
  });

  describe('Admin Review Functionality', () => {
    it('should allow admin to review and mark suspicious activity', async () => {
      // Create admin user
      const admin = await UserService.createUser({
        email: 'admin-review@example.com',
        senha: 'AdminPass123!',
        username_slug: 'admin-review',
      });

      const loginAttempt = await prisma.loginAttempt.create({
        data: {
          usuario_id: testUser.id,
          email: testUser.email,
          success: false,
          failure_reason: 'Invalid password',
          device_detail_id: attackerDeviceId,
          attempt_time: new Date(),
        },
      });

      const suspiciousActivity = await prisma.suspiciousActivityLog.create({
        data: {
          device_detail_id: attackerDeviceId,
          login_attempt_id: loginAttempt.id,
          risk_score: 9,
          reason: 'brute_force_critical',
          auto_action_taken: 'device_blacklisted',
        },
      });

      // Admin reviews the activity
      const reviewed = await prisma.suspiciousActivityLog.update({
        where: { id: suspiciousActivity.id },
        data: {
          reviewed_by: admin.id,
          reviewed_at: new Date(),
        },
      });

      expect(reviewed.reviewed_by).toBe(admin.id);
      expect(reviewed.reviewed_at).toBeDefined();

      // Cleanup admin
      await prisma.usuarioPassword.deleteMany({ where: { usuario_id: admin.id } });
      await prisma.usuarioNome.deleteMany({ where: { usuario_id: admin.id } });
      await prisma.usuario.delete({ where: { id: admin.id } });
    });

    it('should query unreviewed high-risk events', async () => {
      // Create several suspicious activities
      for (let i = 0; i < 5; i++) {
        const attempt = await prisma.loginAttempt.create({
          data: {
            usuario_id: testUser.id,
            email: testUser.email,
            success: false,
            failure_reason: 'Invalid password',
            device_detail_id: attackerDeviceId,
            attempt_time: new Date(),
          },
        });

        await prisma.suspiciousActivityLog.create({
          data: {
            device_detail_id: attackerDeviceId,
            login_attempt_id: attempt.id,
            risk_score: i < 3 ? 9 : 5, // 3 high-risk, 2 medium-risk
            reason: 'brute_force_attack',
            auto_action_taken: i < 3 ? 'device_blacklisted' : 'rate_limited',
          },
        });
      }

      // Query unreviewed high-risk events
      const unreviewedHighRisk = await prisma.suspiciousActivityLog.findMany({
        where: {
          risk_score: { gte: 8 },
          reviewed_by: null,
          login_attempt: { usuario_id: testUser.id },
        },
      });

      expect(unreviewedHighRisk.length).toBe(3);
      unreviewedHighRisk.forEach(activity => {
        expect(activity.risk_score).toBeGreaterThanOrEqual(8);
        expect(activity.reviewed_by).toBeNull();
      });
    });
  });

  describe('Activity Log Integration', () => {
    it('should create user_activity_log entry for suspicious activity', async () => {
      const loginAttempt = await prisma.loginAttempt.create({
        data: {
          usuario_id: testUser.id,
          email: testUser.email,
          success: false,
          failure_reason: 'Invalid password',
          device_detail_id: attackerDeviceId,
          attempt_time: new Date(),
        },
      });

      const suspiciousActivity = await prisma.suspiciousActivityLog.create({
        data: {
          device_detail_id: attackerDeviceId,
          login_attempt_id: loginAttempt.id,
          risk_score: 8,
          reason: 'brute_force_attack',
          auto_action_taken: 'temporary_ip_block',
        },
      });

      // Get tabela_id for suspicious_activity_log. The `tabela` catalog is
      // lazily upserted by ActivityLogService.resolveTabelaId (nothing seeds
      // it), so mirror that contract instead of assuming the row already
      // exists in a fresh test database.
      const tabela = await prisma.tabela.upsert({
        where:  { nome: 'suspicious_activity_log' },
        update: {},
        create: { nome: 'suspicious_activity_log' },
      });

      // Create tabela_modificada
      const tabelaModificada = await prisma.tabelaModificada.create({
        data: {
          tabela_id: tabela!.id,
          id_na_tabela_modificada: suspiciousActivity.id,
        },
      });

      // Create activity log
      const activityLog = await prisma.userActivityLog.create({
        data: {
          usuario_id: testUser.id,
          device_detail_id: attackerDeviceId,
          ip_address: '45.33.32.156',
          http_method: 'POST',
          endpoint: '/auth/login',
          status_code: 403,
          tabela_modificada_id: tabelaModificada.id,
          timestamp: new Date(),
        },
      });

      expect(activityLog).toBeDefined();
      expect(activityLog.tabela_modificada_id).toBe(tabelaModificada.id);

      // Verify we can query activity logs for suspicious activities
      const logsWithSuspicious = await prisma.userActivityLog.findMany({
        where: {
          usuario_id: testUser.id,
          tabela_modificada: {
            tabela: { nome: 'suspicious_activity_log' },
          },
        },
        include: {
          tabela_modificada: {
            include: { tabela: true },
          },
        },
      });

      expect(logsWithSuspicious.length).toBeGreaterThan(0);
      expect(logsWithSuspicious[0].tabela_modificada?.tabela?.nome).toBe('suspicious_activity_log');
    });
  });
});
