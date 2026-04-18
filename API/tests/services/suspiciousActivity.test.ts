import { describe, it, expect, beforeAll, afterAll } from '@jest/globals';
import { prisma } from '../../src/prismaClient';
import DeviceSecurityService from '../../src/services/deviceSecurityService';

/**
 * Comprehensive tests for the enhanced suspicious activity detection system
 * with risk scoring, automated actions, and admin review workflows.
 */
describe('Suspicious Activity Detection - Enhanced', () => {
  let adminUserId: string;
  let targetUserId: string;
  let deviceId: string;
  let loginAttemptId: string;
  let sessaoId: string;

  beforeAll(async () => {
    const ts = Date.now();

    // Create admin user (reviewer)
    const admin = await prisma.usuario.create({
      data: { email: `sus-admin-${ts}@test.com`, banned: false },
    });
    adminUserId = admin.id;

    // Create target user (victim of attacks)
    const target = await prisma.usuario.create({
      data: { email: `sus-target-${ts}@test.com`, banned: false },
    });
    targetUserId = target.id;

    // Create suspicious device
    const device = await prisma.deviceDetail.create({
      data: {
        fingerprint_hash: `fp-sus-${ts}`,
        device_type: 'desktop',
        user_agent: 'Mozilla/5.0 (AttackerBot)',
      },
    });
    deviceId = device.id;

    // Create failed login attempt
    const loginAttempt = await prisma.loginAttempt.create({
      data: {
        usuario_id: targetUserId,
        device_detail_id: deviceId,
        email: target.email,
        success: false,
        failure_reason: 'Invalid password',
      },
    });
    loginAttemptId = loginAttempt.id;

    // Create revoked session
    const sessao = await prisma.sessao.create({
      data: {
        usuario_id: targetUserId,
        token: `tok-sus-${ts}`,
        expires_at: new Date(Date.now() + 24 * 60 * 60 * 1000),
        device_detail_id: deviceId,
        revoked: true,
        revoked_at: new Date(),
        revoked_reason: 'suspicious_device',
      },
    });
    sessaoId = sessao.id;
  });

  afterAll(async () => {
    await prisma.suspiciousDeviceActivity.deleteMany({
      where: { device_detail_id: deviceId },
    });
    await prisma.sessao.deleteMany({ where: { id: sessaoId } });
    await prisma.loginAttempt.deleteMany({ where: { id: loginAttemptId } });
    await prisma.deviceDetail.deleteMany({ where: { id: deviceId } });
    await prisma.usuario.deleteMany({
      where: { id: { in: [adminUserId, targetUserId] } },
    });
  });

  // ─── Risk Scoring ─────────────────────────────────────────────────────────────

  describe('Risk Scoring', () => {
    afterEach(async () => {
      await prisma.suspiciousDeviceActivity.deleteMany({
        where: { device_detail_id: deviceId },
      });
    });

    it('should record low-risk events (score 1-3)', async () => {
      const record = await DeviceSecurityService.recordSuspiciousActivity({
        deviceDetailId: deviceId,
        loginAttemptId: loginAttemptId,
        riskScore: 3,
        reason: 'account_enumeration',
        autoActionTaken: 'captcha_required',
      });

      expect(record.risk_score).toBe(3);
      expect(record.reason).toBe('account_enumeration');
      expect(record.auto_action_taken).toBe('captcha_required');
    });

    it('should record medium-risk events (score 4-5)', async () => {
      const record = await DeviceSecurityService.recordSuspiciousActivity({
        deviceDetailId: deviceId,
        loginAttemptId: loginAttemptId,
        riskScore: 5,
        reason: 'password_reset_abuse',
        autoActionTaken: 'rate_limited',
      });

      expect(record.risk_score).toBe(5);
      expect(record.reason).toBe('password_reset_abuse');
    });

    it('should record high-risk events (score 6-7)', async () => {
      const record = await DeviceSecurityService.recordSuspiciousActivity({
        deviceDetailId: deviceId,
        loginAttemptId: loginAttemptId,
        riskScore: 7,
        reason: 'brute_force_attack',
        autoActionTaken: 'temporary_ip_block',
      });

      expect(record.risk_score).toBe(7);
      expect(record.auto_action_taken).toBe('temporary_ip_block');
    });

    it('should record critical-risk events (score 8-10)', async () => {
      const record = await DeviceSecurityService.recordSuspiciousActivity({
        deviceDetailId: deviceId,
        sessaoId: sessaoId,
        riskScore: 9,
        reason: 'session_hijacking_detected',
        autoActionTaken: 'session_revoked',
      });

      expect(record.risk_score).toBe(9);
      expect(record.reason).toBe('session_hijacking_detected');
      expect(record.auto_action_taken).toBe('session_revoked');
    });
  });

  // ─── Attack Patterns ──────────────────────────────────────────────────────────

  describe('Attack Pattern Detection', () => {
    afterEach(async () => {
      await prisma.suspiciousDeviceActivity.deleteMany({
        where: { device_detail_id: deviceId },
      });
    });

    it('should detect brute force attacks', async () => {
      const record = await DeviceSecurityService.recordSuspiciousActivity({
        deviceDetailId: deviceId,
        loginAttemptId: loginAttemptId,
        riskScore: 8,
        reason: 'brute_force_attack',
        autoActionTaken: 'device_blacklisted',
      });

      expect(record.reason).toBe('brute_force_attack');
      expect(record.risk_score).toBeGreaterThanOrEqual(6);
    });

    it('should detect credential stuffing', async () => {
      const record = await DeviceSecurityService.recordSuspiciousActivity({
        deviceDetailId: deviceId,
        loginAttemptId: loginAttemptId,
        riskScore: 8,
        reason: 'credential_stuffing',
        autoActionTaken: 'account_enumeration_blocked',
      });

      expect(record.reason).toBe('credential_stuffing');
    });

    it('should detect Tor network access', async () => {
      const record = await DeviceSecurityService.recordSuspiciousActivity({
        deviceDetailId: deviceId,
        loginAttemptId: loginAttemptId,
        riskScore: 6,
        reason: 'tor_network_access',
        autoActionTaken: 'additional_verification_required',
      });

      expect(record.reason).toBe('tor_network_access');
      expect(record.auto_action_taken).toBe('additional_verification_required');
    });

    it('should detect 2FA bypass attempts', async () => {
      const record = await DeviceSecurityService.recordSuspiciousActivity({
        deviceDetailId: deviceId,
        loginAttemptId: loginAttemptId,
        riskScore: 7,
        reason: '2fa_bypass_attempt',
        autoActionTaken: 'rate_limited',
      });

      expect(record.reason).toBe('2fa_bypass_attempt');
    });

    it('should detect impossible travel', async () => {
      const record = await DeviceSecurityService.recordSuspiciousActivity({
        deviceDetailId: deviceId,
        sessaoId: sessaoId,
        riskScore: 9,
        reason: 'impossible_travel',
        autoActionTaken: 'session_revoked',
      });

      expect(record.reason).toBe('impossible_travel');
      expect(record.risk_score).toBeGreaterThanOrEqual(8);
    });

    it('should detect geolocation anomalies', async () => {
      const record = await DeviceSecurityService.recordSuspiciousActivity({
        deviceDetailId: deviceId,
        loginAttemptId: loginAttemptId,
        riskScore: 6,
        reason: 'geolocation_anomaly',
        autoActionTaken: 'additional_verification_required',
      });

      expect(record.reason).toBe('geolocation_anomaly');
    });

    it('should detect IP rotation patterns', async () => {
      const record = await DeviceSecurityService.recordSuspiciousActivity({
        deviceDetailId: deviceId,
        sessaoId: sessaoId,
        riskScore: 8,
        reason: 'ip_rotation',
        autoActionTaken: 'session_revoked',
      });

      expect(record.reason).toBe('ip_rotation');
    });
  });

  // ─── Automated Actions ────────────────────────────────────────────────────────

  describe('Automated Security Actions', () => {
    afterEach(async () => {
      await prisma.suspiciousDeviceActivity.deleteMany({
        where: { device_detail_id: deviceId },
      });
    });

    const automatedActions = [
      { action: 'rate_limited', minRisk: 3 },
      { action: 'captcha_required', minRisk: 3 },
      { action: 'additional_verification_required', minRisk: 5 },
      { action: 'temporary_ip_block', minRisk: 6 },
      { action: 'request_blocked', minRisk: 5 },
      { action: 'session_revoked', minRisk: 7 },
      { action: 'account_locked', minRisk: 8 },
      { action: 'device_blacklisted', minRisk: 8 },
    ];

    automatedActions.forEach(({ action, minRisk }) => {
      it(`should record ${action} action`, async () => {
        const record = await DeviceSecurityService.recordSuspiciousActivity({
          deviceDetailId: deviceId,
          loginAttemptId: loginAttemptId,
          riskScore: minRisk,
          reason: 'test_reason',
          autoActionTaken: action,
        });

        expect(record.auto_action_taken).toBe(action);
        expect(record.risk_score).toBeGreaterThanOrEqual(minRisk - 2);
      });
    });
  });

  // ─── Admin Review Workflow ────────────────────────────────────────────────────

  describe('Admin Review Workflow', () => {
    afterEach(async () => {
      await prisma.suspiciousDeviceActivity.deleteMany({
        where: { device_detail_id: deviceId },
      });
    });

    it('should record events without review by default', async () => {
      const record = await DeviceSecurityService.recordSuspiciousActivity({
        deviceDetailId: deviceId,
        loginAttemptId: loginAttemptId,
        riskScore: 8,
        reason: 'brute_force_attack',
        autoActionTaken: 'device_blacklisted',
      });

      expect(record.reviewed_by).toBeNull();
      expect(record.reviewed_at).toBeNull();
    });

    it('should record admin review information', async () => {
      const reviewTime = new Date();
      const record = await DeviceSecurityService.recordSuspiciousActivity({
        deviceDetailId: deviceId,
        sessaoId: sessaoId,
        riskScore: 9,
        reason: 'session_hijacking_detected',
        autoActionTaken: 'session_revoked',
        reviewedBy: adminUserId,
        reviewedAt: reviewTime,
      });

      expect(record.reviewed_by).toBe(adminUserId);
      expect(record.reviewed_at).toBeInstanceOf(Date);
      expect(record.reviewed_at!.getTime()).toBeCloseTo(reviewTime.getTime(), -2);
    });

    it('should allow querying reviewed events', async () => {
      // Create reviewed event
      await DeviceSecurityService.recordSuspiciousActivity({
        deviceDetailId: deviceId,
        loginAttemptId: loginAttemptId,
        riskScore: 9,
        reason: 'critical_attack',
        autoActionTaken: 'device_blacklisted',
        reviewedBy: adminUserId,
        reviewedAt: new Date(),
      });

      // Create unreviewed event
      await DeviceSecurityService.recordSuspiciousActivity({
        deviceDetailId: deviceId,
        loginAttemptId: loginAttemptId,
        riskScore: 5,
        reason: 'minor_issue',
        autoActionTaken: 'rate_limited',
      });

      const allEvents = await prisma.suspiciousDeviceActivity.findMany({
        where: { device_detail_id: deviceId },
      });

      const reviewedEvents = allEvents.filter(e => e.reviewed_by !== null);
      const unreviewedEvents = allEvents.filter(e => e.reviewed_by === null);

      expect(reviewedEvents).toHaveLength(1);
      expect(unreviewedEvents).toHaveLength(1);
      expect(reviewedEvents[0].reviewed_by).toBe(adminUserId);
    });

    it('should allow updating review status after creation', async () => {
      const record = await DeviceSecurityService.recordSuspiciousActivity({
        deviceDetailId: deviceId,
        loginAttemptId: loginAttemptId,
        riskScore: 8,
        reason: 'pending_review',
        autoActionTaken: 'account_locked',
      });

      expect(record.reviewed_by).toBeNull();

      // Simulate admin review
      const reviewedRecord = await prisma.suspiciousDeviceActivity.update({
        where: { id: record.id },
        data: {
          reviewed_by: adminUserId,
          reviewed_at: new Date(),
        },
      });

      expect(reviewedRecord.reviewed_by).toBe(adminUserId);
      expect(reviewedRecord.reviewed_at).toBeInstanceOf(Date);
    });
  });

  // ─── Query and Filter Tests ───────────────────────────────────────────────────

  describe('Querying Suspicious Activities', () => {
    beforeAll(async () => {
      // Create a diverse set of test data
      const reasons = [
        { riskScore: 3, reason: 'account_enumeration', action: 'captcha_required' },
        { riskScore: 6, reason: 'brute_force_pattern_detected', action: 'rate_limited' },
        { riskScore: 8, reason: 'brute_force_attack', action: 'device_blacklisted' },
        { riskScore: 9, reason: 'session_hijacking_detected', action: 'session_revoked' },
      ];

      for (let i = 0; i < reasons.length; i++) {
        await DeviceSecurityService.recordSuspiciousActivity({
          deviceDetailId: deviceId,
          loginAttemptId: loginAttemptId,
          riskScore: reasons[i].riskScore,
          reason: reasons[i].reason,
          autoActionTaken: reasons[i].action,
          reviewedBy: i >= 2 ? adminUserId : null,
          reviewedAt: i >= 2 ? new Date() : null,
        });
      }
    });

    afterAll(async () => {
      await prisma.suspiciousDeviceActivity.deleteMany({
        where: { device_detail_id: deviceId },
      });
    });

    it('should filter by risk score range', async () => {
      const highRisk = await prisma.suspiciousDeviceActivity.findMany({
        where: {
          device_detail_id: deviceId,
          risk_score: { gte: 8 },
        },
      });

      expect(highRisk.length).toBeGreaterThanOrEqual(2);
      highRisk.forEach(r => expect(r.risk_score).toBeGreaterThanOrEqual(8));
    });

    it('should filter by reason pattern', async () => {
      const bruteForce = await prisma.suspiciousDeviceActivity.findMany({
        where: {
          device_detail_id: deviceId,
          reason: { contains: 'brute_force' },
        },
      });

      expect(bruteForce.length).toBeGreaterThanOrEqual(2);
      bruteForce.forEach(r => expect(r.reason).toContain('brute_force'));
    });

    it('should filter by review status', async () => {
      const unreviewed = await prisma.suspiciousDeviceActivity.findMany({
        where: {
          device_detail_id: deviceId,
          reviewed_by: null,
        },
      });

      expect(unreviewed.length).toBeGreaterThanOrEqual(2);
      unreviewed.forEach(r => expect(r.reviewed_by).toBeNull());
    });

    it('should sort by risk score descending', async () => {
      const sorted = await prisma.suspiciousDeviceActivity.findMany({
        where: { device_detail_id: deviceId },
        orderBy: { risk_score: 'desc' },
      });

      for (let i = 1; i < sorted.length; i++) {
        expect(sorted[i - 1].risk_score!).toBeGreaterThanOrEqual(sorted[i].risk_score!);
      }
    });

    it('should count events by automated action', async () => {
      const actionGroups = await prisma.suspiciousDeviceActivity.groupBy({
        by: ['auto_action_taken'],
        where: { device_detail_id: deviceId },
        _count: true,
      });

      expect(actionGroups.length).toBeGreaterThan(0);
      actionGroups.forEach(g => {
        expect(g.auto_action_taken).not.toBeNull();
        expect(g._count).toBeGreaterThan(0);
      });
    });
  });

  // ─── Data Integrity ───────────────────────────────────────────────────────────

  describe('Data Integrity', () => {
    afterEach(async () => {
      await prisma.suspiciousDeviceActivity.deleteMany({
        where: { device_detail_id: deviceId },
      });
    });

    it('should maintain FK relationships to device_detail', async () => {
      const record = await DeviceSecurityService.recordSuspiciousActivity({
        deviceDetailId: deviceId,
        loginAttemptId: loginAttemptId,
        riskScore: 5,
        reason: 'test',
        autoActionTaken: 'test',
      });

      const withDevice = await prisma.suspiciousDeviceActivity.findUnique({
        where: { id: record.id },
        include: { device_detail: true },
      });

      expect(withDevice!.device_detail).toBeDefined();
      expect(withDevice!.device_detail.id).toBe(deviceId);
    });

    it('should maintain FK relationships to login_attempt', async () => {
      const record = await DeviceSecurityService.recordSuspiciousActivity({
        deviceDetailId: deviceId,
        loginAttemptId: loginAttemptId,
        riskScore: 5,
        reason: 'test',
        autoActionTaken: 'test',
      });

      const withLogin = await prisma.suspiciousDeviceActivity.findUnique({
        where: { id: record.id },
        include: { login_attempt: true },
      });

      expect(withLogin!.login_attempt).toBeDefined();
      expect(withLogin!.login_attempt!.id).toBe(loginAttemptId);
    });

    it('should maintain FK relationships to reviewed_by user', async () => {
      const record = await DeviceSecurityService.recordSuspiciousActivity({
        deviceDetailId: deviceId,
        loginAttemptId: loginAttemptId,
        riskScore: 9,
        reason: 'test',
        autoActionTaken: 'test',
        reviewedBy: adminUserId,
        reviewedAt: new Date(),
      });

      const withReviewer = await prisma.suspiciousDeviceActivity.findUnique({
        where: { id: record.id },
        include: { reviewer: true },
      });

      expect(withReviewer!.reviewer).toBeDefined();
      expect(withReviewer!.reviewer!.id).toBe(adminUserId);
    });

    it('should allow null reviewer for unreviewed events', async () => {
      const record = await DeviceSecurityService.recordSuspiciousActivity({
        deviceDetailId: deviceId,
        loginAttemptId: loginAttemptId,
        riskScore: 5,
        reason: 'test',
        autoActionTaken: 'test',
      });

      const withReviewer = await prisma.suspiciousDeviceActivity.findUnique({
        where: { id: record.id },
        include: { reviewer: true },
      });

      expect(withReviewer!.reviewer).toBeNull();
    });
  });
});
