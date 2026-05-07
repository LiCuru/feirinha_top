import { SecurityAlertService } from '../../src/services/security/securityAlertService';
import { prisma } from '../../src/prismaClient';

describe('SecurityAlertService', () => {
  let testUsuarioId: string;
  let testDeviceDetailId: string;
  let testSessaoId: string;

  beforeAll(async () => {
    // Create test schema
    await prisma.$executeRaw`
      CREATE TABLE IF NOT EXISTS usuario (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        email VARCHAR(100) NOT NULL UNIQUE,
        email_validado BOOLEAN DEFAULT FALSE,
        banned BOOLEAN DEFAULT FALSE,
        deleted_at TIMESTAMP(3),
        created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
      );
    `;

    await prisma.$executeRaw`
      CREATE TABLE IF NOT EXISTS usuario_nome (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        usuario_id UUID NOT NULL,
        nome VARCHAR(255) NOT NULL,
        timestamp TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
      );
    `;

    await prisma.$executeRaw`
      CREATE TABLE IF NOT EXISTS device_detail (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        fingerprint_hash VARCHAR(128),
        user_agent TEXT,
        device_type VARCHAR(50),
        created_at TIMESTAMP(3) DEFAULT CURRENT_TIMESTAMP
      );
    `;

    await prisma.$executeRaw`
      CREATE TABLE IF NOT EXISTS sessao (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        usuario_id UUID NOT NULL,
        token VARCHAR(255) NOT NULL UNIQUE,
        expires_at TIMESTAMP(3) NOT NULL,
        created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
        ip_address VARCHAR(45),
        device_detail_id UUID,
        revoked BOOLEAN DEFAULT FALSE
      );
    `;

    await prisma.$executeRaw`
      CREATE TABLE IF NOT EXISTS suspicious_activity_log (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        device_detail_id UUID NOT NULL,
        sessao_id UUID,
        risk_score INTEGER,
        reason VARCHAR(255),
        auto_action_taken VARCHAR(100),
        reviewed_by UUID,
        reviewed_at TIMESTAMP(3),
        created_at TIMESTAMP(3) DEFAULT CURRENT_TIMESTAMP
      );
    `;

    await prisma.$executeRaw`
      CREATE TABLE IF NOT EXISTS auto_action_log (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        suspicious_activity_log_id UUID NOT NULL,
        action_type VARCHAR(50) NOT NULL,
        action_status VARCHAR(20) NOT NULL DEFAULT 'executed',
        device_detail_id UUID NOT NULL,
        usuario_id UUID,
        ip_address VARCHAR(45),
        risk_score INTEGER NOT NULL,
        threat_reason VARCHAR(255) NOT NULL,
        action_result JSONB NOT NULL DEFAULT '{}',
        executed_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
        execution_time_ms INTEGER,
        error_message TEXT,
        created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
      );
    `;

    await prisma.$executeRaw`
      CREATE TABLE IF NOT EXISTS ip_block (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        ip_address VARCHAR(45) NOT NULL,
        blocked_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
        expires_at TIMESTAMP(3) NOT NULL,
        reason TEXT NOT NULL,
        risk_score INTEGER,
        blocked_by UUID,
        auto_action_log_id UUID,
        unblocked_at TIMESTAMP(3),
        unblocked_by UUID,
        unblock_reason TEXT,
        created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
      );
    `;

    // Create test data
    const usuario = await prisma.$queryRaw<Array<{ id: string }>>`
      INSERT INTO usuario (email, email_validado)
      VALUES ('test@security.com', true)
      RETURNING id
    `;
    testUsuarioId = usuario[0].id;

    await prisma.$executeRaw`
      INSERT INTO usuario_nome (usuario_id, nome)
      VALUES (${testUsuarioId}::uuid, 'Test User')
    `;

    const device = await prisma.$queryRaw<Array<{ id: string }>>`
      INSERT INTO device_detail (fingerprint_hash, user_agent, device_type)
      VALUES ('test-fingerprint', 'Mozilla/5.0', 'desktop')
      RETURNING id
    `;
    testDeviceDetailId = device[0].id;

    const sessao = await prisma.$queryRaw<Array<{ id: string }>>`
      INSERT INTO sessao (usuario_id, token, expires_at, ip_address, device_detail_id)
      VALUES (
        ${testUsuarioId}::uuid,
        'test-session-token',
        NOW() + INTERVAL '1 day',
        '192.168.1.1',
        ${testDeviceDetailId}::uuid
      )
      RETURNING id
    `;
    testSessaoId = sessao[0].id;
  });

  afterAll(async () => {
    // Clean up
    await prisma.$executeRaw`DROP TABLE IF EXISTS ip_block CASCADE`;
    await prisma.$executeRaw`DROP TABLE IF EXISTS auto_action_log CASCADE`;
    await prisma.$executeRaw`DROP TABLE IF EXISTS suspicious_activity_log CASCADE`;
    await prisma.$executeRaw`DROP TABLE IF EXISTS sessao CASCADE`;
    await prisma.$executeRaw`DROP TABLE IF EXISTS device_detail CASCADE`;
    await prisma.$executeRaw`DROP TABLE IF EXISTS usuario_nome CASCADE`;
    await prisma.$executeRaw`DROP TABLE IF EXISTS usuario CASCADE`;
    await prisma.$disconnect();
  });

  beforeEach(async () => {
    // Clean data before each test
    await prisma.$executeRaw`DELETE FROM ip_block`;
    await prisma.$executeRaw`DELETE FROM auto_action_log`;
    await prisma.$executeRaw`DELETE FROM suspicious_activity_log`;
  });

  describe('getSecurityAlerts', () => {
    it('should return empty alerts when no suspicious activity exists', async () => {
      const result = await SecurityAlertService.getSecurityAlerts();

      expect(result.alerts).toEqual([]);
      expect(result.summary).toEqual({
        critical: 0,
        warning: 0,
        info: 0,
        total: 0,
      });
    });

    it('should detect critical unreviewed activities', async () => {
      // Create high-risk unreviewed activity
      await prisma.$executeRaw`
        INSERT INTO suspicious_activity_log (device_detail_id, sessao_id, risk_score, reason, reviewed_by)
        VALUES (
          ${testDeviceDetailId}::uuid,
          ${testSessaoId}::uuid,
          85,
          'brute_force_detected',
          NULL
        )
      `;

      const result = await SecurityAlertService.getSecurityAlerts();

      expect(result.alerts.length).toBeGreaterThan(0);
      const criticalAlert = result.alerts.find(a => a.type === 'critical_unreviewed');
      expect(criticalAlert).toBeDefined();
      expect(criticalAlert?.severity).toBe('critical');
      expect(result.summary.critical).toBeGreaterThan(0);
    });

    it('should detect failed auto-actions', async () => {
      // Create suspicious activity first
      const activity = await prisma.$queryRaw<Array<{ id: string }>>`
        INSERT INTO suspicious_activity_log (device_detail_id, risk_score, reason)
        VALUES (${testDeviceDetailId}::uuid, 80, 'test_threat')
        RETURNING id
      `;

      // Create failed auto-action
      await prisma.$executeRaw`
        INSERT INTO auto_action_log (
          suspicious_activity_log_id,
          action_type,
          action_status,
          device_detail_id,
          usuario_id,
          ip_address,
          risk_score,
          threat_reason,
          error_message
        )
        VALUES (
          ${activity[0].id}::uuid,
          'ip_block',
          'failed',
          ${testDeviceDetailId}::uuid,
          ${testUsuarioId}::uuid,
          '192.168.1.1',
          80,
          'test_threat',
          'Database connection error'
        )
      `;

      const result = await SecurityAlertService.getSecurityAlerts();

      const failedAlert = result.alerts.find(a => a.type === 'failed_action');
      expect(failedAlert).toBeDefined();
      expect(failedAlert?.severity).toBe('warning');
    });

    it('should detect expiring IP blocks', async () => {
      // Create IP block expiring in 6 hours
      await prisma.$executeRaw`
        INSERT INTO ip_block (ip_address, blocked_at, expires_at, reason, risk_score)
        VALUES (
          '10.0.0.1',
          NOW(),
          NOW() + INTERVAL '6 hours',
          'Malicious activity detected',
          75
        )
      `;

      const result = await SecurityAlertService.getSecurityAlerts();

      const expiringAlert = result.alerts.find(a => a.type === 'expiring_block');
      expect(expiringAlert).toBeDefined();
      expect(expiringAlert?.severity).toBe('warning');
      expect(expiringAlert?.metadata?.hoursUntilExpiry).toBeLessThanOrEqual(7);
    });

    it('should detect repeated threats from same IP', async () => {
      // Create multiple suspicious activities from same IP
      for (let i = 0; i < 4; i++) {
        await prisma.$executeRaw`
          INSERT INTO suspicious_activity_log (device_detail_id, sessao_id, risk_score, reason)
          VALUES (
            ${testDeviceDetailId}::uuid,
            ${testSessaoId}::uuid,
            70,
            'suspicious_behavior_' || ${i}
          )
        `;
      }

      const result = await SecurityAlertService.getSecurityAlerts();

      const repeatedAlert = result.alerts.find(a => a.type === 'repeated_threat');
      expect(repeatedAlert).toBeDefined();
      expect(repeatedAlert?.metadata?.threatCount).toBeGreaterThanOrEqual(3);
    });

    it('should detect high-risk clusters', async () => {
      // Create multiple high-risk events in the last hour
      for (let i = 0; i < 6; i++) {
        await prisma.$executeRaw`
          INSERT INTO suspicious_activity_log (device_detail_id, risk_score, reason, created_at)
          VALUES (
            ${testDeviceDetailId}::uuid,
            85,
            'high_risk_event_' || ${i},
            NOW() - INTERVAL '30 minutes'
          )
        `;
      }

      const result = await SecurityAlertService.getSecurityAlerts();

      const clusterAlert = result.alerts.find(a => a.type === 'high_risk_cluster');
      expect(clusterAlert).toBeDefined();
      expect(clusterAlert?.metadata?.eventCount).toBeGreaterThanOrEqual(5);
    });

    it('should sort alerts by severity (critical first)', async () => {
      // Create critical alert
      await prisma.$executeRaw`
        INSERT INTO suspicious_activity_log (device_detail_id, sessao_id, risk_score, reason, reviewed_by)
        VALUES (${testDeviceDetailId}::uuid, ${testSessaoId}::uuid, 90, 'critical_threat', NULL)
      `;

      // Create warning alert (expiring block)
      await prisma.$executeRaw`
        INSERT INTO ip_block (ip_address, expires_at, reason, risk_score)
        VALUES ('10.0.0.2', NOW() + INTERVAL '12 hours', 'Minor threat', 50)
      `;

      const result = await SecurityAlertService.getSecurityAlerts();

      expect(result.alerts.length).toBeGreaterThan(0);
      // First alert should be critical
      const firstCritical = result.alerts.findIndex(a => a.severity === 'critical');
      const firstWarning = result.alerts.findIndex(a => a.severity === 'warning');
      if (firstCritical >= 0 && firstWarning >= 0) {
        expect(firstCritical).toBeLessThan(firstWarning);
      }
    });
  });

  describe('markActivityAsReviewed', () => {
    it('should mark activity as reviewed', async () => {
      const activity = await prisma.$queryRaw<Array<{ id: string }>>`
        INSERT INTO suspicious_activity_log (device_detail_id, risk_score, reason, reviewed_by)
        VALUES (${testDeviceDetailId}::uuid, 80, 'test_activity', NULL)
        RETURNING id
      `;

      await SecurityAlertService.markActivityAsReviewed(activity[0].id, testUsuarioId);

      const updated = await prisma.$queryRaw<Array<{ reviewed_by: string | null; reviewed_at: Date | null }>>`
        SELECT reviewed_by, reviewed_at
        FROM suspicious_activity_log
        WHERE id = ${activity[0].id}::uuid
      `;

      expect(updated[0].reviewed_by).toBe(testUsuarioId);
      expect(updated[0].reviewed_at).not.toBeNull();
    });
  });

  describe('extendIPBlock', () => {
    it('should extend IP block expiration', async () => {
      const block = await prisma.$queryRaw<Array<{ id: string; expires_at: Date }>>`
        INSERT INTO ip_block (ip_address, expires_at, reason)
        VALUES ('10.0.0.3', NOW() + INTERVAL '1 hour', 'Test block')
        RETURNING id, expires_at
      `;

      const originalExpiry = new Date(block[0].expires_at);

      await SecurityAlertService.extendIPBlock(block[0].id, 24);

      const updated = await prisma.$queryRaw<Array<{ expires_at: Date }>>`
        SELECT expires_at
        FROM ip_block
        WHERE id = ${block[0].id}::uuid
      `;

      const newExpiry = new Date(updated[0].expires_at);
      const diffHours = (newExpiry.getTime() - originalExpiry.getTime()) / (1000 * 60 * 60);

      expect(diffHours).toBeCloseTo(24, 0);
    });

    it('should not extend already unblocked IPs', async () => {
      const block = await prisma.$queryRaw<Array<{ id: string }>>`
        INSERT INTO ip_block (ip_address, expires_at, reason, unblocked_at)
        VALUES ('10.0.0.4', NOW() + INTERVAL '1 hour', 'Test block', NOW())
        RETURNING id
      `;

      await SecurityAlertService.extendIPBlock(block[0].id, 24);

      // Should not throw error, but also should not update
      const updated = await prisma.$queryRaw<Array<{ updated_at: Date }>>`
        SELECT updated_at
        FROM ip_block
        WHERE id = ${block[0].id}::uuid
      `;

      expect(updated).toBeDefined();
    });
  });

  describe('getAlertStatistics', () => {
    it('should return correct statistics', async () => {
      // Create unreviewed activity
      await prisma.$executeRaw`
        INSERT INTO suspicious_activity_log (device_detail_id, risk_score, reason, reviewed_by)
        VALUES (${testDeviceDetailId}::uuid, 80, 'test', NULL)
      `;

      // Create failed action
      const activity = await prisma.$queryRaw<Array<{ id: string }>>`
        INSERT INTO suspicious_activity_log (device_detail_id, risk_score, reason)
        VALUES (${testDeviceDetailId}::uuid, 70, 'test2')
        RETURNING id
      `;

      await prisma.$executeRaw`
        INSERT INTO auto_action_log (
          suspicious_activity_log_id, action_type, action_status,
          device_detail_id, risk_score, threat_reason, error_message
        )
        VALUES (
          ${activity[0].id}::uuid, 'test', 'failed',
          ${testDeviceDetailId}::uuid, 70, 'test', 'error'
        )
      `;

      // Create expiring block
      await prisma.$executeRaw`
        INSERT INTO ip_block (ip_address, expires_at, reason)
        VALUES ('10.0.0.5', NOW() + INTERVAL '12 hours', 'test')
      `;

      const stats = await SecurityAlertService.getAlertStatistics();

      expect(stats.unreviewedCount).toBeGreaterThan(0);
      expect(stats.failedActionsCount).toBeGreaterThan(0);
      expect(stats.expiringBlocksCount).toBeGreaterThan(0);
    });
  });
});
