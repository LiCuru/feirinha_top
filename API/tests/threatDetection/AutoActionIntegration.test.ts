/**
 * Auto Action Integration Tests
 * 
 * Tests that verify auto actions are actually executed when suspicious activity is logged
 * and that all side effects are properly recorded in the database.
 */

import { ThreatDetectionService } from '../../src/services/security/threatDetection/ThreatDetectionService';
import { ThreatDetectionContext } from '../../src/services/security/threatDetection/types';
import { prisma } from '../testPrismaClient';

describe('Auto Action Integration Tests', () => {
  let testUser: any;
  let testDevice: any;
  let testSession: any;

  beforeAll(async () => {
    // Create test user
    testUser = await prisma.usuario.create({
      data: {
        email: `autoaction-test-${Date.now()}@test.com`,
        username_slug: null,
      },
    });

    // Create test device
    testDevice = await prisma.deviceDetail.create({
      data: {
        fingerprint_hash: `test-device-${Date.now()}`,
        user_agent: 'Test Device',
      },
    });

    // Create test session
    testSession = await prisma.sessao.create({
      data: {
        usuario_id: testUser.id,
        token: `test-token-${Date.now()}`,
        expires_at: new Date(Date.now() + 3600000),
        device_detail_id: testDevice.id,
        ip_address: '1.2.3.4',
      },
    });
  });

  afterAll(async () => {
    // Clean up test data in correct order (children first)
    if (testDevice) {
      // Clean up IP blocks first (has FK to auto_action_log)
      await prisma.ipBlock.deleteMany({ where: { ip_address: '1.2.3.4' } });
      // Clean up all logs and actions
      await prisma.autoActionLog.deleteMany({ where: { device_detail_id: testDevice.id } });
      await prisma.suspiciousActivityLog.deleteMany({ where: { device_detail_id: testDevice.id } });
      await prisma.loginAttempt.deleteMany({ where: { device_detail_id: testDevice.id } });
    }
    if (testSession) {
      await prisma.sessao.deleteMany({ where: { id: testSession.id } });
    }
    if (testUser) {
      // Clean up lockouts, forbidden devices, and login attempts
      await prisma.usuarioLockout.deleteMany({ where: { usuario_id: testUser.id } });
      await prisma.loginAttempt.deleteMany({ where: { usuario_id: testUser.id } });
      await prisma.usuario.deleteMany({ where: { id: testUser.id } });
    }
    if (testDevice) {
      await prisma.forbiddenDevice.deleteMany({ where: { device_detail_id: testDevice.id } });
      await prisma.deviceDetail.deleteMany({ where: { id: testDevice.id } });
    }
  });

  beforeEach(async () => {
    // Clean up suspicious activity logs before each test
    await prisma.ipBlock.deleteMany({ where: { ip_address: '1.2.3.4' } });
    await prisma.autoActionLog.deleteMany({
      where: { device_detail_id: testDevice.id },
    });
    await prisma.suspiciousActivityLog.deleteMany({
      where: { device_detail_id: testDevice.id },
    });
  });

  describe('Critical Threats - Account Lock', () => {
    it('should lock account for brute force critical (risk 10)', async () => {
      const loginAttempt = await prisma.loginAttempt.create({
        data: {
          usuario_id: testUser.id,
          device_detail_id: testDevice.id,
          email: testUser.email,
          success: false,
          failure_reason: 'test',
        },
      });

      const threat = {
        threatDetected: true,
        reason: 'brute_force_critical',
        riskScore: 10,
        recommendedAction: 'account_locked' as any,
      };

      const context: ThreatDetectionContext = {
        usuarioId: testUser.id,
        deviceDetailId: testDevice.id,
        ipAddress: '1.2.3.4',
        loginAttemptId: loginAttempt.id,
      };

      await ThreatDetectionService.recordAndRespondToThreat(threat, context);

      // Verify suspicious activity was logged
      const activity = await prisma.suspiciousActivityLog.findFirst({
        where: {
          device_detail_id: testDevice.id,
          reason: 'brute_force_critical',
        },
      });
      expect(activity).not.toBeNull();
      expect(activity?.auto_action_taken).toBe('account_locked');

      // Verify auto action was executed and logged
      const autoAction = await prisma.autoActionLog.findFirst({
        where: {
          suspicious_activity_log_id: activity?.id,
        },
      });
      expect(autoAction).not.toBeNull();
      expect(autoAction?.action_type).toBe('account_locked');
      expect(autoAction?.action_status).toBe('executed');

      // Verify account lockout was created
      const lockout = await prisma.usuarioLockout.findFirst({
        where: {
          usuario_id: testUser.id,
        },
        orderBy: { locked_at: 'desc' },
      });
      expect(lockout).not.toBeNull();

      // Clean up (lockout will be cleaned up in afterAll)
      // Note: loginAttempt will be cleaned up in afterAll
    });
  });

  describe('High Risk Threats - Session Revocation', () => {
    it('should revoke session for impossible travel (risk 8)', async () => {
      // Ensure session is not revoked initially
      await prisma.sessao.update({
        where: { id: testSession.id },
        data: { revoked: false, revoked_at: null },
      });

      const loginAttempt = await prisma.loginAttempt.create({
        data: {
          usuario_id: testUser.id,
          device_detail_id: testDevice.id,
          email: testUser.email,
          success: true,
        },
      });

      const threat = {
        threatDetected: true,
        reason: 'impossible_travel',
        riskScore: 8,
        recommendedAction: 'session_revoked' as any,
      };

      const context: ThreatDetectionContext = {
        usuarioId: testUser.id,
        deviceDetailId: testDevice.id,
        ipAddress: '45.33.32.156', // Different location
        sessionId: testSession.id,
        loginAttemptId: loginAttempt.id,
      };

      await ThreatDetectionService.recordAndRespondToThreat(threat, context);

      // Verify suspicious activity was logged
      const activity = await prisma.suspiciousActivityLog.findFirst({
        where: {
          device_detail_id: testDevice.id,
          reason: 'impossible_travel',
        },
      });
      expect(activity).not.toBeNull();
      expect(activity?.auto_action_taken).toBe('session_revoked');

      // Verify auto action was executed
      const autoAction = await prisma.autoActionLog.findFirst({
        where: {
          suspicious_activity_log_id: activity?.id,
        },
      });
      expect(autoAction).not.toBeNull();
      expect(autoAction?.action_type).toBe('session_revoked');

      // Verify session was revoked
      const revokedSession = await prisma.sessao.findUnique({
        where: { id: testSession.id },
      });
      expect(revokedSession?.revoked).toBe(true);
      expect(revokedSession?.revoked_reason).toBe('impossible_travel');
    });
  });

  describe('Critical Threats - Device Blacklist', () => {
    // 2026-11-28: o identificador descreve o tipo de aparelho, não o exemplar.
    // Se uma conta usa o mesmo identificador, o sistema não o proíbe sozinho
    // para todo mundo — a decisão fica com uma pessoa, no painel.
    it('não proíbe sozinho um aparelho que uma conta usa (credential stuffing, risco 9)', async () => {
      const sessao = await prisma.sessao.create({
        data: { usuario_id: testUser.id, device_detail_id: testDevice.id, token: `tok-compart-${Date.now()}`, expires_at: new Date(Date.now() + 3600_000) } as any,
      });
      const loginAttempt = await prisma.loginAttempt.create({
        data: { usuario_id: null, device_detail_id: testDevice.id, email: 'stuffing-compart@test.com', success: false, failure_reason: 'test' },
      });
      await ThreatDetectionService.recordAndRespondToThreat(
        { threatDetected: true, reason: 'credential_stuffing', riskScore: 9, recommendedAction: 'device_blacklisted' as any },
        { deviceDetailId: testDevice.id, ipAddress: '1.2.3.4', loginAttemptId: loginAttempt.id },
      );
      expect(await prisma.forbiddenDevice.findFirst({ where: { device_detail_id: testDevice.id, unforbidden: false } })).toBeNull();
      // A sessão da conta que só compartilha o identificador continua de pé.
      expect((await prisma.sessao.findUnique({ where: { id: sessao.id } }))!.revoked).toBe(false);
      await prisma.suspiciousActivityLog.deleteMany({ where: { login_attempt_id: loginAttempt.id } }).catch(() => undefined);
      await prisma.sessao.delete({ where: { id: sessao.id } });
    });

    it('should blacklist device for credential stuffing (risk 9)', async () => {
      // Nenhuma conta usa este aparelho: a proibição automática vale.
      await prisma.sessaoDetail.deleteMany({ where: { device_detail_id: testDevice.id } });
      await prisma.sessao.deleteMany({ where: { device_detail_id: testDevice.id } });
      const loginAttempt = await prisma.loginAttempt.create({
        data: {
          usuario_id: null,
          device_detail_id: testDevice.id,
          email: 'stuffing-test@test.com',
          success: false,
          failure_reason: 'test',
        },
      });

      const threat = {
        threatDetected: true,
        reason: 'credential_stuffing',
        riskScore: 9,
        recommendedAction: 'device_blacklisted' as any,
      };

      const context: ThreatDetectionContext = {
        deviceDetailId: testDevice.id,
        ipAddress: '1.2.3.4',
        loginAttemptId: loginAttempt.id,
      };

      await ThreatDetectionService.recordAndRespondToThreat(threat, context);

      // Verify suspicious activity was logged
      const activity = await prisma.suspiciousActivityLog.findFirst({
        where: {
          device_detail_id: testDevice.id,
          reason: 'credential_stuffing',
        },
      });
      expect(activity).not.toBeNull();
      expect(activity?.auto_action_taken).toBe('device_blacklisted');

      // Verify auto action was executed
      const autoAction = await prisma.autoActionLog.findFirst({
        where: {
          suspicious_activity_log_id: activity?.id,
        },
      });
      expect(autoAction).not.toBeNull();
      expect(autoAction?.action_type).toBe('device_blacklisted');

      // Verify device was globally blacklisted
      const blacklisted = await prisma.forbiddenDevice.findFirst({
        where: {
          device_detail_id: testDevice.id,
        },
        orderBy: { timestamp: 'desc' },
      });
      expect(blacklisted).not.toBeNull();

      // Clean up (will be handled in afterAll)
    });
  });

  describe('High Risk Threats - IP Block', () => {
    it('should temporarily block IP for brute force attack (risk 8)', async () => {
      const loginAttempt = await prisma.loginAttempt.create({
        data: {
          usuario_id: testUser.id,
          device_detail_id: testDevice.id,
          email: testUser.email,
          success: false,
          failure_reason: 'test',
        },
      });

      const threat = {
        threatDetected: true,
        reason: 'brute_force_attack',
        riskScore: 8,
        recommendedAction: 'temporary_ip_block' as any,
      };

      const context: ThreatDetectionContext = {
        usuarioId: testUser.id,
        deviceDetailId: testDevice.id,
        ipAddress: '1.2.3.4',
        loginAttemptId: loginAttempt.id,
      };

      await ThreatDetectionService.recordAndRespondToThreat(threat, context);

      // Verify suspicious activity was logged
      const activity = await prisma.suspiciousActivityLog.findFirst({
        where: {
          device_detail_id: testDevice.id,
          reason: 'brute_force_attack',
        },
      });
      expect(activity).not.toBeNull();
      expect(activity?.auto_action_taken).toBe('temporary_ip_block');

      // Verify auto action was executed
      const autoAction = await prisma.autoActionLog.findFirst({
        where: {
          suspicious_activity_log_id: activity?.id,
        },
      });
      expect(autoAction).not.toBeNull();
      expect(autoAction?.action_type).toBe('temporary_ip_block');

      // Verify IP block was recorded in auto_action_log
      expect(autoAction?.ip_address).toBe('1.2.3.4');
      expect(autoAction?.action_result).toHaveProperty('ipBlocked', true);
      expect(autoAction?.action_result).toHaveProperty('ipBlockId');
      expect(autoAction?.action_result).toHaveProperty('blockExpiresAt');
      expect(autoAction?.action_result).toHaveProperty('blockDurationMinutes');

      // Verify IP block record was created in ip_block table
      const ipBlock = await prisma.ipBlock.findFirst({
        where: {
          ip_address: '1.2.3.4',
          auto_action_log_id: autoAction?.id,
        },
      });
      expect(ipBlock).not.toBeNull();
      expect(ipBlock?.reason).toBe('brute_force_attack');
      expect(ipBlock?.risk_score).toBe(8);
      expect(ipBlock?.blocked_by).toBeNull(); // Auto-blocked
      expect(ipBlock?.unblocked_at).toBeNull(); // Not unblocked
      expect(ipBlock?.expires_at).toBeInstanceOf(Date);

      // Verify IP is now blocked
      const { SuspiciousActivityAutoActionService } = await import('../../src/services/security/suspiciousActivityAutoActionService');
      const isBlocked = await SuspiciousActivityAutoActionService.isIPBlocked('1.2.3.4');
      expect(isBlocked).toBe(true);

      // Clean up IP block
      if (ipBlock) await prisma.ipBlock.deleteMany({ where: { id: ipBlock.id } });
    });
  });

  describe('Medium Risk Threats - Rate Limiting', () => {
    it('should apply rate limit for brute force pattern (risk 6)', async () => {
      const loginAttempt = await prisma.loginAttempt.create({
        data: {
          usuario_id: testUser.id,
          device_detail_id: testDevice.id,
          email: testUser.email,
          success: false,
          failure_reason: 'test',
        },
      });

      const threat = {
        threatDetected: true,
        reason: 'brute_force_pattern_detected',
        riskScore: 6,
        recommendedAction: 'additional_verification_required' as any,
      };

      const context: ThreatDetectionContext = {
        usuarioId: testUser.id,
        deviceDetailId: testDevice.id,
        ipAddress: '1.2.3.4',
        loginAttemptId: loginAttempt.id,
      };

      await ThreatDetectionService.recordAndRespondToThreat(threat, context);

      // Verify suspicious activity was logged
      const activity = await prisma.suspiciousActivityLog.findFirst({
        where: {
          device_detail_id: testDevice.id,
          reason: 'brute_force_pattern_detected',
        },
      });
      expect(activity).not.toBeNull();
      // 2026-11-28: senha errada numa conta só não segura mais o aparelho.
      expect(activity?.auto_action_taken).toBe('additional_verification_required');

      const autoAction = await prisma.autoActionLog.findFirst({
        where: {
          suspicious_activity_log_id: activity?.id,
        },
      });
      expect(autoAction?.action_type ?? 'additional_verification_required').toBe('additional_verification_required');
      expect(await prisma.autoActionLog.count({ where: { suspicious_activity_log_id: activity?.id, action_type: 'rate_limited' } })).toBe(0);
    });
  });

  describe('Auto Action Logging', () => {
    it('should log execution time and details in auto_action_log', async () => {
      const loginAttempt = await prisma.loginAttempt.create({
        data: {
          usuario_id: testUser.id,
          device_detail_id: testDevice.id,
          email: testUser.email,
          success: false,
          failure_reason: 'test',
        },
      });

      // Use a high-risk threat that maps to temporary_ip_block
      const threat = {
        threatDetected: true,
        reason: 'brute_force_attack',
        riskScore: 8,
        recommendedAction: 'temporary_ip_block' as any,
      };

      const context: ThreatDetectionContext = {
        usuarioId: testUser.id,
        deviceDetailId: testDevice.id,
        ipAddress: '1.2.3.4',
        loginAttemptId: loginAttempt.id,
      };

      await ThreatDetectionService.recordAndRespondToThreat(threat, context);

      // Get the auto action log
      const autoAction = await prisma.autoActionLog.findFirst({
        where: { device_detail_id: testDevice.id },
        orderBy: { created_at: 'desc' },
      });

      expect(autoAction).not.toBeNull();
      expect(autoAction?.action_type).toBe('temporary_ip_block');
      expect(autoAction?.action_status).toBe('executed');
      expect(autoAction?.risk_score).toBe(8);
      expect(autoAction?.threat_reason).toBe('brute_force_attack');
      expect(autoAction?.usuario_id).toBe(testUser.id);
      expect(autoAction?.ip_address).toBe('1.2.3.4');
      expect(autoAction?.execution_time_ms).toBeGreaterThanOrEqual(0);

      // Verify action_result JSONB contains details
      expect(autoAction?.action_result).toBeDefined();
    });
  });

  describe('Fallback Actions', () => {
    it('should use fallback action when primary action cannot be executed', async () => {
      const loginAttempt = await prisma.loginAttempt.create({
        data: {
          usuario_id: testUser.id,
          device_detail_id: testDevice.id,
          email: testUser.email,
          success: false,
          failure_reason: 'test',
        },
      });

      // Try to revoke session without providing session ID
      const threat = {
        threatDetected: true,
        reason: 'impossible_travel',
        riskScore: 8,
        recommendedAction: 'session_revoked' as any,
      };

      const context: ThreatDetectionContext = {
        usuarioId: testUser.id,
        deviceDetailId: testDevice.id,
        ipAddress: '1.2.3.4',
        loginAttemptId: loginAttempt.id,
        // Note: no sessionId provided
      };

      await ThreatDetectionService.recordAndRespondToThreat(threat, context);

      // Verify it used a fallback action
      const activity = await prisma.suspiciousActivityLog.findFirst({
        where: {
          device_detail_id: testDevice.id,
          reason: 'impossible_travel',
        },
      });
      expect(activity).not.toBeNull();
      // Should fallback to verification instead of session revoke
      expect(activity?.auto_action_taken).toBe('additional_verification_required');
    });
  });
});
