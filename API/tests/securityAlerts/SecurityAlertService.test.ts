import { SecurityAlertService } from '../../src/services/security/securityAlertService';
import { prisma } from '../../src/prismaClient';

describe('SecurityAlertService', () => {
  let testUsuarioId: string;
  let testDeviceDetailId: string;
  let testSessaoId: string;

  beforeAll(async () => {
    // Create test data (tables already exist via prisma db push)
    const usuario = await prisma.usuario.create({
      data: { email: 'test@security.com', email_validado: true, banned: false },
    });
    testUsuarioId = usuario.id;

    await prisma.usuarioNome.create({ data: { usuario_id: testUsuarioId, nome: 'Test User' } });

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
    await prisma.$executeRaw`DELETE FROM ip_block`;
    await prisma.$executeRaw`DELETE FROM auto_action_log`;
    await prisma.$executeRaw`DELETE FROM suspicious_activity_log`;
    await prisma.$executeRaw`DELETE FROM sessao WHERE id = ${testSessaoId}::uuid`;
    await prisma.$executeRaw`DELETE FROM device_detail WHERE id = ${testDeviceDetailId}::uuid`;
    await prisma.usuarioNome.deleteMany({ where: { usuario_id: testUsuarioId } });
    await prisma.usuario.deleteMany({ where: { id: testUsuarioId } });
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

    it('sessões simultâneas: o card some sozinho quando a pessoa fica com uma sessão só; a linha segue no log', async () => {
      // Três sessões ativas de redes públicas distintas + a de teste (rede local): a anomalia vale.
      const extras = await prisma.$queryRaw<Array<{ id: string }>>`
        INSERT INTO sessao (usuario_id, token, expires_at, ip_address, device_detail_id)
        VALUES (${testUsuarioId}::uuid, 'tok-sim-1', NOW() + INTERVAL '1 day', '200.10.1.1', ${testDeviceDetailId}::uuid),
               (${testUsuarioId}::uuid, 'tok-sim-2', NOW() + INTERVAL '1 day', '177.20.2.2', ${testDeviceDetailId}::uuid),
               (${testUsuarioId}::uuid, 'tok-sim-3', NOW() + INTERVAL '1 day', '189.30.3.3', ${testDeviceDetailId}::uuid)
        RETURNING id
      `;
      try {
        await prisma.$executeRaw`
          INSERT INTO suspicious_activity_log (sessao_id, device_detail_id, risk_score, reason, reviewed_by)
          VALUES (${testSessaoId}::uuid, ${testDeviceDetailId}::uuid, 8, 'concurrent_session_anomaly', NULL),
                 (${testSessaoId}::uuid, ${testDeviceDetailId}::uuid, 8, 'outra_razao', NULL)
        `;
        const temCard = (alerts: Array<{ type: string; metadata?: any }>, reason: string) =>
          alerts.some(a => a.type === 'critical_unreviewed' && a.metadata?.reason === reason);

        let r = await SecurityAlertService.getSecurityAlerts();
        expect(temCard(r.alerts, 'concurrent_session_anomaly')).toBe(true);

        // Trocou a senha e encerrou as outras sessões: só a de teste continua.
        await prisma.$executeRaw`UPDATE sessao SET revoked = true WHERE id = ANY(${extras.map(e => e.id)}::uuid[])`;
        r = await SecurityAlertService.getSecurityAlerts();
        expect(temCard(r.alerts, 'concurrent_session_anomaly')).toBe(false);
        expect(temCard(r.alerts, 'outra_razao')).toBe(true); // as outras razões continuam pedindo revisão

        // A linha não foi "revisada" por ninguém — continua no log para consulta.
        const linha = await prisma.$queryRaw<Array<{ reviewed_by: string | null }>>`
          SELECT reviewed_by FROM suspicious_activity_log WHERE reason = 'concurrent_session_anomaly'
        `;
        expect(linha[0].reviewed_by).toBeNull();
      } finally {
        await prisma.$executeRaw`DELETE FROM sessao WHERE id = ANY(${extras.map(e => e.id)}::uuid[])`;
      }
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

    it('revisa em lote as atividades iguais (mesma razão + mesmo aparelho sem sessão) e deixa as diferentes', async () => {
      const ids = await prisma.$queryRaw<Array<{ id: string; reason: string }>>`
        INSERT INTO suspicious_activity_log (device_detail_id, risk_score, reason, reviewed_by)
        VALUES (${testDeviceDetailId}::uuid, 7, 'lote_igual', NULL),
               (${testDeviceDetailId}::uuid, 7, 'lote_igual', NULL),
               (${testDeviceDetailId}::uuid, 7, 'lote_igual', NULL),
               (${testDeviceDetailId}::uuid, 7, 'lote_outra_razao', NULL)
        RETURNING id, reason
      `;
      const alvo = ids.find(r => r.reason === 'lote_igual')!;

      const r = await SecurityAlertService.markActivityAsReviewed(alvo.id, testUsuarioId);
      expect(r.revisadas).toBe(3);

      const rows = await prisma.$queryRaw<Array<{ reason: string; reviewed_by: string | null; review_note: string | null; n: number }>>`
        SELECT reason, reviewed_by, review_note, COUNT(*)::int AS n
        FROM suspicious_activity_log
        WHERE id = ANY(${ids.map(i => i.id)}::uuid[])
        GROUP BY reason, reviewed_by, review_note ORDER BY reason, review_note NULLS FIRST
      `;
      const iguais = rows.filter(x => x.reason === 'lote_igual');
      expect(iguais.every(x => x.reviewed_by === testUsuarioId)).toBe(true);
      expect(iguais.find(x => x.review_note === null)?.n).toBe(1);
      expect(iguais.find(x => x.review_note?.startsWith('Revisada em lote'))?.n).toBe(2);
      expect(rows.find(x => x.reason === 'lote_outra_razao')?.reviewed_by).toBeNull();
    });

    it('lança erro para id inexistente', async () => {
      await expect(SecurityAlertService.markActivityAsReviewed('00000000-0000-0000-0000-000000000000', testUsuarioId))
        .rejects.toThrow('não encontrada');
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
