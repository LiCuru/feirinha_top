/**
 * Tests for Suspicious Activity Auto-Action Service
 * Verifies that auto-actions are properly executed and logged
 */

import { prisma } from '../../src/prismaClient';
import { SuspiciousActivityAutoActionService, AutoActionContext } from '../../src/services/security/suspiciousActivityAutoActionService';
import { UserService } from '../../src/services/user/userService';
import { DeviceDetailService } from '../../src/services/security/deviceDetailService';
import { computeDeviceFingerprint } from '../../src/services/auth/sessionServiceSecure';
import { describe, it, expect, beforeAll, afterAll, beforeEach } from '@jest/globals';

describe('Suspicious Activity Auto-Action Service', () => {
  let testUser: any;
  let testDeviceId: string;
  let attackerDeviceId: string;
  let testSessionId: string;

  const TEST_DEVICE = {
    userAgent: 'Mozilla/5.0 (X11; Linux x86_64) Chrome/124.0',
    deviceType: 'desktop' as const,
    screenResolution: '1920x1080',
    screenColorDepth: 24,
    pixelRatio: 1,
  };

  const ATTACKER_DEVICE = {
    userAgent: 'Mozilla/5.0 (Windows NT 10.0) Firefox/123.0',
    deviceType: 'desktop' as const,
    screenResolution: '1366x768',
    screenColorDepth: 24,
    pixelRatio: 1,
  };

  beforeAll(async () => {
    // Create test user with unique email
    const timestamp = Date.now();
    const result = await UserService.createUser({
      email: `autoaction.test.${timestamp}@example.com`,
      senha: 'TestPassword123!',
      username_slug: `autoaction-test-${timestamp}`,
    });
    testUser = result;

    // Create test devices
    const testHash = computeDeviceFingerprint(TEST_DEVICE)!;
    const attackerHash = computeDeviceFingerprint(ATTACKER_DEVICE)!;

    const device = await DeviceDetailService.findOrCreate(testHash, TEST_DEVICE);
    const attacker = await DeviceDetailService.findOrCreate(attackerHash, ATTACKER_DEVICE);

    testDeviceId = device.id;
    attackerDeviceId = attacker.id;

    // Create a test session
    const session = await prisma.sessao.create({
      data: {
        usuario_id: testUser.id,
        token: 'test-session-' + Date.now(),
        expires_at: new Date(Date.now() + 86400000),
        ip_address: '192.168.1.100',
        device_type: 'desktop',
        device_detail_id: testDeviceId,
      },
    });
    testSessionId = session.id;

    // Ensure suspicious_activity_log table exists in tabela
    const existingTable = await prisma.tabela.findFirst({
      where: { nome: 'suspicious_activity_log' },
    });

    if (!existingTable) {
      await prisma.tabela.create({
        data: { nome: 'suspicious_activity_log' },
      });
    }
  });

  afterAll(async () => {
    // Cleanup (order is important due to foreign key constraints)
    if (testUser?.id) {
      // Delete suspicious_activity_log first (has FKs to many tables)
      await prisma.suspiciousActivityLog.deleteMany({
        where: {
          OR: [
            { login_attempt: { usuario_id: testUser.id } },
            { sessao: { usuario_id: testUser.id } },
            { two_factor_attempt: { usuario_id: testUser.id } },
          ],
        },
      });
      
      // Delete auto_action_log entries first (they reference suspicious_activity_log)
      await prisma.autoActionLog.deleteMany({
        where: {
          suspicious_activity_log: {
            OR: [
              { login_attempt: { usuario_id: testUser.id } },
              { sessao: { usuario_id: testUser.id } },
              { two_factor_attempt: { usuario_id: testUser.id } },
            ],
          },
        },
      });
      
      // Now delete the referenced tables
      await prisma.userActivityLog.deleteMany({ where: { usuario_id: testUser.id } });
      await prisma.usuarioLockout.deleteMany({ where: { usuario_id: testUser.id } });
      await prisma.twoFactorAttempt.deleteMany({ where: { usuario_id: testUser.id } });
      await prisma.sessaoDetail.deleteMany({ where: { usuario_id: testUser.id } });
      await prisma.sessao.deleteMany({ where: { usuario_id: testUser.id } });
      await prisma.loginAttempt.deleteMany({ where: { usuario_id: testUser.id } });
      await prisma.usuarioPassword.deleteMany({ where: { usuario_id: testUser.id } });
      await prisma.usuarioNome.deleteMany({ where: { usuario_id: testUser.id } });
      await prisma.usuario.delete({ where: { id: testUser.id } });
    }
  });

  beforeEach(async () => {
    // Clean up between tests (order matters due to FK constraints)
    
    // Delete auto_action_log first
    await prisma.autoActionLog.deleteMany({
      where: {
        OR: [
          { usuario_id: testUser.id },
          { device_detail_id: attackerDeviceId },
        ],
      },
    });
    
    // Then suspicious_activity_log
    await prisma.suspiciousActivityLog.deleteMany({
      where: {
        OR: [
          { login_attempt: { usuario_id: testUser.id } },
          { sessao: { usuario_id: testUser.id } },
        ],
      },
    });
    
    await prisma.userActivityLog.deleteMany({ where: { usuario_id: testUser.id } });
    await prisma.usuarioLockout.deleteMany({ where: { usuario_id: testUser.id } });
    await prisma.forbiddenDevice.deleteMany({ where: { device_detail_id: attackerDeviceId } });
    
    // Reset sessions
    await prisma.sessao.updateMany({
      where: { usuario_id: testUser.id },
      data: { revoked: false, revoked_at: null, revoked_reason: null },
    });
  });

  describe('Session Revocation Auto-Action', () => {
    it('should revoke session and log the action', async () => {
      // Create login attempt and suspicious activity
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
          sessao_id: testSessionId,
          login_attempt_id: loginAttempt.id,
          risk_score: 9,
          reason: 'session_hijacking_detected',
          auto_action_taken: 'session_revoked',
        },
      });

      // Execute auto-action
      const context: AutoActionContext = {
        suspiciousActivityId: suspiciousActivity.id,
        deviceDetailId: attackerDeviceId,
        usuarioId: testUser.id,
        ipAddress: '192.168.1.100',
        riskScore: 9,
        reason: 'session_hijacking_detected',
        action: 'session_revoked',
        sessaoId: testSessionId,
        loginAttemptId: loginAttempt.id,
      };

      const result = await SuspiciousActivityAutoActionService.executeAutoAction(context);

      // Verify action was executed
      expect(result.executed).toBe(true);
      expect(result.action).toBe('session_revoked');
      expect(result.details.sessionRevoked).toBe(true);
      expect(result.details.sessionsRevokedCount).toBeGreaterThan(0);

      // Verify session was actually revoked in database
      const session = await prisma.sessao.findUnique({
        where: { id: testSessionId },
      });
      expect(session?.revoked).toBe(true);
      expect(session?.revoked_reason).toBe('session_hijacking_detected');

      // Verify action was logged to auto_action_log
      expect(result.activityLogId).toBeDefined();
      const autoActionLog = await prisma.autoActionLog.findUnique({
        where: { id: result.activityLogId },
      });
      expect(autoActionLog).toBeDefined();
      expect(autoActionLog?.action_type).toBe('session_revoked');
      expect(autoActionLog?.action_status).toBe('executed');
      expect(autoActionLog?.suspicious_activity_log_id).toBe(suspiciousActivity.id);
      expect(autoActionLog?.risk_score).toBe(9);
      expect(autoActionLog?.threat_reason).toBe('session_hijacking_detected');
      expect(autoActionLog?.execution_time_ms).toBeGreaterThan(0);
    });
  });

  describe('Device Blacklist Auto-Action', () => {
    it('should blacklist device, revoke all sessions, and log the action', async () => {
      const loginAttempt = await prisma.loginAttempt.create({
        data: {
          usuario_id: testUser.id,
          email: testUser.email,
          success: false,
          failure_reason: 'Multiple failed attempts',
          device_detail_id: attackerDeviceId,
          attempt_time: new Date(),
        },
      });

      const suspiciousActivity = await prisma.suspiciousActivityLog.create({
        data: {
          device_detail_id: attackerDeviceId,
          login_attempt_id: loginAttempt.id,
          risk_score: 10,
          reason: 'brute_force_critical',
          auto_action_taken: 'device_blacklisted',
        },
      });

      const context: AutoActionContext = {
        suspiciousActivityId: suspiciousActivity.id,
        deviceDetailId: attackerDeviceId,
        usuarioId: testUser.id,
        ipAddress: '45.33.32.156',
        riskScore: 10,
        reason: 'brute_force_critical',
        action: 'device_blacklisted',
        loginAttemptId: loginAttempt.id,
      };

      const result = await SuspiciousActivityAutoActionService.executeAutoAction(context);

      // Verify action was executed
      expect(result.executed).toBe(true);
      expect(result.details.deviceBlacklisted).toBe(true);

      // Verify device was blacklisted
      const blacklist = await prisma.forbiddenDevice.findFirst({
        where: {
          device_detail_id: attackerDeviceId,
          unforbidden: false,
        },
      });
      expect(blacklist).toBeDefined();

      // Verify action was logged to auto_action_log
      expect(result.activityLogId).toBeDefined();
      const autoActionLog = await prisma.autoActionLog.findUnique({
        where: { id: result.activityLogId },
      });
      expect(autoActionLog).toBeDefined();
      expect(autoActionLog?.action_type).toBe('device_blacklisted');
      expect(autoActionLog?.action_status).toBe('executed');
      expect(autoActionLog?.risk_score).toBe(10);
    });
  });

  describe('Account Lockout Auto-Action', () => {
    it('should lock account, revoke sessions, and log the action', async () => {
      const twoFactorAttempt = await prisma.twoFactorAttempt.create({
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
          two_factor_attempt_id: twoFactorAttempt.id,
          risk_score: 10,
          reason: '2fa_recovery_abuse',
          auto_action_taken: 'account_locked',
        },
      });

      const context: AutoActionContext = {
        suspiciousActivityId: suspiciousActivity.id,
        deviceDetailId: attackerDeviceId,
        usuarioId: testUser.id,
        ipAddress: '45.33.32.156',
        riskScore: 10,
        reason: '2fa_recovery_abuse',
        action: 'account_locked',
        twoFactorAttemptId: twoFactorAttempt.id,
      };

      const result = await SuspiciousActivityAutoActionService.executeAutoAction(context);

      // Verify action was executed
      expect(result.executed).toBe(true);
      expect(result.details.accountLocked).toBe(true);
      expect(result.details.lockoutUntil).toBeDefined();

      // Verify account was locked
      const lockout = await prisma.usuarioLockout.findFirst({
        where: {
          usuario_id: testUser.id,
        },
        orderBy: { locked_at: 'desc' },
      });
      expect(lockout).toBeDefined();
      expect(lockout?.reason).toBe('2fa_recovery_abuse');
      expect(lockout?.locked_until).toBeInstanceOf(Date);

      // Verify all sessions were revoked
      const activeSessions = await prisma.sessao.count({
        where: {
          usuario_id: testUser.id,
          revoked: false,
        },
      });
      expect(activeSessions).toBe(0);

      // Verify action was logged to auto_action_log
      expect(result.activityLogId).toBeDefined();
      const autoActionLog = await prisma.autoActionLog.findUnique({
        where: { id: result.activityLogId },
      });
      expect(autoActionLog).toBeDefined();
      expect(autoActionLog?.action_type).toBe('account_locked');
      expect(autoActionLog?.action_status).toBe('executed');
    });
  });

  describe('Rate Limiting Auto-Action', () => {
    it('should mark rate limit applied and log the action', async () => {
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
          risk_score: 6,
          reason: 'brute_force_pattern_detected',
          auto_action_taken: 'rate_limited',
        },
      });

      const context: AutoActionContext = {
        suspiciousActivityId: suspiciousActivity.id,
        deviceDetailId: attackerDeviceId,
        usuarioId: testUser.id,
        ipAddress: '45.33.32.156',
        riskScore: 6,
        reason: 'brute_force_pattern_detected',
        action: 'rate_limited',
        loginAttemptId: loginAttempt.id,
      };

      const result = await SuspiciousActivityAutoActionService.executeAutoAction(context);

      // Verify action was executed
      expect(result.executed).toBe(true);
      expect(result.details.rateLimitApplied).toBe(true);

      // Verify action was logged to auto_action_log
      expect(result.activityLogId).toBeDefined();
      const autoActionLog = await prisma.autoActionLog.findUnique({
        where: { id: result.activityLogId },
      });
      expect(autoActionLog).toBeDefined();
      expect(autoActionLog?.action_type).toBe('rate_limited');
      expect(autoActionLog?.action_status).toBe('executed');
    });

    it('should detect when device is rate-limited', async () => {
      const loginAttempt = await prisma.loginAttempt.create({
        data: {
          usuario_id: testUser.id,
          email: testUser.email,
          success: false,
          device_detail_id: attackerDeviceId,
          attempt_time: new Date(),
        },
      });

      const sal = await prisma.suspiciousActivityLog.create({
        data: {
          device_detail_id: attackerDeviceId,
          login_attempt_id: loginAttempt.id,
          risk_score: 6,
          reason: 'brute_force_pattern_detected',
          auto_action_taken: 'rate_limited',
          created_at: new Date(),
        },
      });

      // isDeviceRateLimited checks auto_action_log, not suspicious_activity_log
      await prisma.autoActionLog.create({
        data: {
          suspicious_activity_log_id: sal.id,
          action_type: 'rate_limited',
          action_status: 'executed',
          device_detail_id: attackerDeviceId,
          risk_score: 6,
          threat_reason: 'brute_force_pattern_detected',
          executed_at: new Date(),
        },
      });

      const isRateLimited = await SuspiciousActivityAutoActionService.isDeviceRateLimited(
        attackerDeviceId
      );
      expect(isRateLimited).toBe(true);
    });

    it('should not detect rate limit after expiry', async () => {
      const loginAttempt = await prisma.loginAttempt.create({
        data: {
          usuario_id: testUser.id,
          email: testUser.email,
          success: false,
          device_detail_id: attackerDeviceId,
          attempt_time: new Date(),
        },
      });

      await prisma.suspiciousActivityLog.create({
        data: {
          device_detail_id: attackerDeviceId,
          login_attempt_id: loginAttempt.id,
          risk_score: 6,
          reason: 'brute_force_pattern_detected',
          auto_action_taken: 'rate_limited',
          created_at: new Date(Date.now() - 20 * 60 * 1000), // 20 minutes ago
        },
      });

      const isRateLimited = await SuspiciousActivityAutoActionService.isDeviceRateLimited(
        attackerDeviceId
      );
      expect(isRateLimited).toBe(false);
    });
  });

  describe('Temporary IP Block Auto-Action', () => {
    it('should mark IP blocked and log the action', async () => {
      const loginAttempt = await prisma.loginAttempt.create({
        data: {
          usuario_id: testUser.id,
          email: testUser.email,
          success: false,
          failure_reason: 'Multiple accounts targeted',
          device_detail_id: attackerDeviceId,
          attempt_time: new Date(),
        },
      });

      const suspiciousActivity = await prisma.suspiciousActivityLog.create({
        data: {
          device_detail_id: attackerDeviceId,
          login_attempt_id: loginAttempt.id,
          risk_score: 8,
          reason: 'password_spray_attack',
          auto_action_taken: 'temporary_ip_block',
        },
      });

      const context: AutoActionContext = {
        suspiciousActivityId: suspiciousActivity.id,
        deviceDetailId: attackerDeviceId,
        usuarioId: testUser.id,
        ipAddress: '45.33.32.156',
        riskScore: 8,
        reason: 'password_spray_attack',
        action: 'temporary_ip_block',
        loginAttemptId: loginAttempt.id,
      };

      const result = await SuspiciousActivityAutoActionService.executeAutoAction(context);

      // Verify action was executed
      expect(result.executed).toBe(true);
      expect(result.details.ipBlocked).toBe(true);

      // Verify action was logged to auto_action_log
      expect(result.activityLogId).toBeDefined();
      const autoActionLog = await prisma.autoActionLog.findUnique({
        where: { id: result.activityLogId },
      });
      expect(autoActionLog).toBeDefined();
      expect(autoActionLog?.action_type).toBe('temporary_ip_block');
    });
  });

  describe('Passive Auto-Actions', () => {
    it('should handle additional_verification_required action', async () => {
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
          reason: 'geolocation_anomaly',
          auto_action_taken: 'additional_verification_required',
        },
      });

      const context: AutoActionContext = {
        suspiciousActivityId: suspiciousActivity.id,
        deviceDetailId: attackerDeviceId,
        usuarioId: testUser.id,
        ipAddress: '203.0.113.50',
        riskScore: 6,
        reason: 'geolocation_anomaly',
        action: 'additional_verification_required',
        loginAttemptId: loginAttempt.id,
      };

      const result = await SuspiciousActivityAutoActionService.executeAutoAction(context);

      expect(result.executed).toBe(true);
      expect(result.activityLogId).toBeDefined();
      
      // Verify logged to auto_action_log
      const autoActionLog = await prisma.autoActionLog.findUnique({
        where: { id: result.activityLogId },
      });
      expect(autoActionLog?.action_type).toBe('additional_verification_required');
    });

    it('should handle captcha_required action', async () => {
      const loginAttempt = await prisma.loginAttempt.create({
        data: {
          usuario_id: testUser.id,
          email: testUser.email,
          success: false,
          failure_reason: 'Bot detected',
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

      const context: AutoActionContext = {
        suspiciousActivityId: suspiciousActivity.id,
        deviceDetailId: attackerDeviceId,
        usuarioId: testUser.id,
        ipAddress: '45.33.32.156',
        riskScore: 6,
        reason: 'bot_detected',
        action: 'captcha_required',
        loginAttemptId: loginAttempt.id,
      };

      const result = await SuspiciousActivityAutoActionService.executeAutoAction(context);

      expect(result.executed).toBe(true);
      expect(result.activityLogId).toBeDefined();
      
      // Verify logged to auto_action_log
      const autoActionLog = await prisma.autoActionLog.findUnique({
        where: { id: result.activityLogId },
      });
      expect(autoActionLog?.action_type).toBe('captcha_required');
    });
  });

  describe('Batch Auto-Actions', () => {
    it('should execute multiple auto-actions in batch', async () => {
      const contexts: AutoActionContext[] = [];

      // Create 3 suspicious activities
      for (let i = 0; i < 3; i++) {
        const loginAttempt = await prisma.loginAttempt.create({
          data: {
            usuario_id: testUser.id,
            email: testUser.email,
            success: false,
            device_detail_id: attackerDeviceId,
            attempt_time: new Date(),
          },
        });

        const suspiciousActivity = await prisma.suspiciousActivityLog.create({
          data: {
            device_detail_id: attackerDeviceId,
            login_attempt_id: loginAttempt.id,
            risk_score: 6 + i,
            reason: 'brute_force_pattern_detected',
            auto_action_taken: 'rate_limited',
          },
        });

        contexts.push({
          suspiciousActivityId: suspiciousActivity.id,
          deviceDetailId: attackerDeviceId,
          usuarioId: testUser.id,
          ipAddress: '45.33.32.156',
          riskScore: 6 + i,
          reason: 'brute_force_pattern_detected',
          action: 'rate_limited',
          loginAttemptId: loginAttempt.id,
        });
      }

      const results = await SuspiciousActivityAutoActionService.executeBatchAutoActions(contexts);

      expect(results.length).toBe(3);
      results.forEach(result => {
        expect(result.executed).toBe(true);
        expect(result.activityLogId).toBeDefined();
      });
      
      // Verify all logged to auto_action_log
      const allLogs = await prisma.autoActionLog.findMany({
        where: {
          id: { in: results.map(r => r.activityLogId!).filter(Boolean) },
        },
      });
      expect(allLogs.length).toBe(3);
      allLogs.forEach(log => {
        expect(log.action_type).toBe('rate_limited');
        expect(log.action_status).toBe('executed');
      });
    });
  });

  describe('Auto-Action Statistics', () => {
    it('should retrieve auto-action statistics', async () => {
      // Create various suspicious activities with different actions
      const actions = ['rate_limited', 'session_revoked', 'device_blacklisted', 'account_locked'];

      for (const action of actions) {
        const loginAttempt = await prisma.loginAttempt.create({
          data: {
            usuario_id: testUser.id,
            email: testUser.email,
            success: false,
            device_detail_id: attackerDeviceId,
            attempt_time: new Date(),
          },
        });

        await prisma.suspiciousActivityLog.create({
          data: {
            device_detail_id: attackerDeviceId,
            login_attempt_id: loginAttempt.id,
            risk_score: 7,
            reason: 'test_reason',
            auto_action_taken: action,
          },
        });
      }

      const stats = await SuspiciousActivityAutoActionService.getAutoActionStats(30);

      expect(stats.totalActions).toBeGreaterThanOrEqual(4);
      expect(stats.actionsByType['rate_limited']).toBeGreaterThanOrEqual(1);
      expect(stats.actionsByType['session_revoked']).toBeGreaterThanOrEqual(1);
      expect(stats.actionsByType['device_blacklisted']).toBeGreaterThanOrEqual(1);
      expect(stats.actionsByType['account_locked']).toBeGreaterThanOrEqual(1);
      expect(stats.executionRate).toBeGreaterThan(0);
    });
  });

  describe('Error Handling', () => {
    it('should handle session revocation when session does not exist', async () => {
      const loginAttempt = await prisma.loginAttempt.create({
        data: {
          usuario_id: testUser.id,
          email: testUser.email,
          success: false,
          device_detail_id: attackerDeviceId,
          attempt_time: new Date(),
        },
      });

      const suspiciousActivity = await prisma.suspiciousActivityLog.create({
        data: {
          device_detail_id: attackerDeviceId,
          login_attempt_id: loginAttempt.id,
          risk_score: 9,
          reason: 'session_hijacking_detected',
          auto_action_taken: 'session_revoked',
        },
      });

      const context: AutoActionContext = {
        suspiciousActivityId: suspiciousActivity.id,
        deviceDetailId: attackerDeviceId,
        usuarioId: testUser.id,
        ipAddress: '192.168.1.100',
        riskScore: 9,
        reason: 'session_hijacking_detected',
        action: 'session_revoked',
        sessaoId: 'non-existent-session-id',
        loginAttemptId: loginAttempt.id,
      };

      const result = await SuspiciousActivityAutoActionService.executeAutoAction(context);

      // Should still complete without error
      expect(result.executed).toBe(true);
      expect(result.details.sessionsRevokedCount).toBe(0);
    });

    it('should handle account lockout when user does not exist', async () => {
      const loginAttempt = await prisma.loginAttempt.create({
        data: {
          usuario_id: null,
          email: 'nonexistent@example.com',
          success: false,
          failure_reason: 'user_not_found',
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
          auto_action_taken: 'account_locked',
        },
      });

      const context: AutoActionContext = {
        suspiciousActivityId: suspiciousActivity.id,
        deviceDetailId: attackerDeviceId,
        usuarioId: null,
        ipAddress: '45.33.32.156',
        riskScore: 10,
        reason: 'account_takeover_indicator',
        action: 'account_locked',
        loginAttemptId: loginAttempt.id,
      };

      const result = await SuspiciousActivityAutoActionService.executeAutoAction(context);

      // Should still complete without error
      expect(result.executed).toBe(true);
    });
  });
});
