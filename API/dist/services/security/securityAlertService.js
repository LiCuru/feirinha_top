"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.SecurityAlertService = void 0;
const ipLocalidadeService_1 = require("./ipLocalidadeService");
const prismaClient_1 = require("../../prismaClient");
class SecurityAlertService {
    /**
     * Get all security alerts
     */
    static async getSecurityAlerts() {
        const alerts = [];
        // 1. Critical Unreviewed Suspicious Activities
        const unreviewedActivities = await this.getCriticalUnreviewedActivities();
        alerts.push(...unreviewedActivities);
        // 2. Failed Auto-Actions
        const failedActions = await this.getFailedAutoActions();
        alerts.push(...failedActions);
        // 3. Expiring IP Blocks
        const expiringBlocks = await this.getExpiringIPBlocks();
        alerts.push(...expiringBlocks);
        // 4. Repeated Threats (same IP, multiple high-risk events in last 24h)
        const repeatedThreats = await this.getRepeatedThreats();
        alerts.push(...repeatedThreats);
        // 5. High-Risk Score Clustering (many high-risk events in last hour)
        const highRiskClusters = await this.getHighRiskClusters();
        alerts.push(...highRiskClusters);
        // Sort by severity and timestamp (most recent first)
        alerts.sort((a, b) => {
            const severityOrder = { critical: 0, warning: 1, info: 2 };
            const severityDiff = severityOrder[a.severity] - severityOrder[b.severity];
            if (severityDiff !== 0)
                return severityDiff;
            return b.timestamp.getTime() - a.timestamp.getTime();
        });
        const summary = this.calculateSummary(alerts);
        return { alerts, summary };
    }
    /** O detalhe da ameaça `reason` dentro do JSON gravado (ou o próprio JSON, no formato antigo). */
    static async detalheDaAmeaca(details, reason) {
        const d = details;
        if (!d || typeof d !== 'object')
            return null;
        let det = null;
        if (Array.isArray(d.threats)) {
            const t = d.threats.find((x) => x?.reason === reason || x?.type === reason) ?? d.threats[0];
            det = t?.details ?? null;
        }
        else if (d.sessoes || d.detected !== undefined) {
            det = d;
        }
        if (!det)
            return null;
        if (Array.isArray(det.sessoes)) {
            const sessoes = await Promise.all(det.sessoes.map(async (sx) => ({
                ...sx,
                localidade: sx.localidade ?? await ipLocalidadeService_1.IpLocalidadeService.localidadeDoIP(sx.ip),
            })));
            det = { ...det, sessoes };
        }
        return det;
    }
    /**
     * Descrição legível. Para sessões simultâneas, o IP e a localidade de CADA
     * sessão aberta vão no texto — é o que o operador precisa para julgar sem
     * abrir mais nada.
     */
    static descreverAtividade(reason, usuarioNome, ip, detalhe) {
        const quem = usuarioNome || 'Usuário desconhecido';
        if (reason === 'concurrent_session_anomaly' && Array.isArray(detalhe?.sessoes) && detalhe.sessoes.length) {
            const partes = detalhe.sessoes.map((sx) => `${sx.ip ?? 'IP desconhecido'} (${sx.localidade ?? 'localidade desconhecida'}${sx.dispositivo ? ` · ${sx.dispositivo}` : ''}${sx.atual ? ' · atual' : ''})`);
            return `Sessões simultâneas de ${quem} — ${detalhe.sessoes.length} abertas: ${partes.join('; ')}`;
        }
        return `${reason || 'Atividade suspeita'} de ${quem} (IP: ${ip || 'N/A'})`;
    }
    /**
     * Get critical unreviewed suspicious activities
     */
    static async getCriticalUnreviewedActivities() {
        const rows = await prismaClient_1.prisma.suspiciousActivityLog.findMany({
            where: { reviewed_by: null, risk_score: { gte: 7 } },
            orderBy: [{ risk_score: 'desc' }, { created_at: 'desc' }],
            take: 50,
            select: {
                id: true,
                risk_score: true,
                reason: true,
                details: true,
                created_at: true,
                device_detail_id: true,
                sessao: {
                    select: {
                        ip_address: true,
                        usuario: {
                            select: {
                                id: true,
                                usuario_nomes: { orderBy: { timestamp: 'desc' }, take: 1, select: { nome: true } },
                            },
                        },
                    },
                },
            },
        });
        // Alertas IGUAIS (mesma razão + mesmo usuário; sem sessão, mesmo aparelho)
        // viram UM card com a contagem: revisar um revisa o grupo inteiro. Sem isso,
        // revisar um só trazia o próximo idêntico e parecia que nada acontecia.
        const grupos = await this.contarIguaisNaoRevisados();
        const vistos = new Set();
        const unicos = rows.filter(a => {
            const k = this.chaveDeIgualdade(a.reason, a.sessao?.usuario?.id ?? null, a.device_detail_id);
            if (vistos.has(k))
                return false;
            vistos.add(k);
            return true;
        });
        return Promise.all(unicos.map(async (activity) => {
            const iguais = grupos.get(this.chaveDeIgualdade(activity.reason, activity.sessao?.usuario?.id ?? null, activity.device_detail_id)) ?? 1;
            const ip_address = activity.sessao?.ip_address ?? null;
            const usuario_id = activity.sessao?.usuario?.id ?? null;
            const usuario_nome = activity.sessao?.usuario?.usuario_nomes[0]?.nome ?? null;
            const riskScore = activity.risk_score ?? 0;
            // `details` no banco é { count, threats: [{ reason, details }] }; o
            // modal lê o detalhe da AMEAÇA (sessoes, locations). Localidade que o
            // detector não resolveu na hora é completada agora (cache/privado).
            const detalhe = await this.detalheDaAmeaca(activity.details, activity.reason);
            const descricao = this.descreverAtividade(activity.reason, usuario_nome, ip_address, detalhe);
            return {
                id: activity.id,
                type: 'critical_unreviewed',
                severity: riskScore >= 9 ? 'critical' : 'warning',
                title: iguais > 1
                    ? `Atividade suspeita não revisada ×${iguais} (Risco: ${riskScore})`
                    : `Atividade suspeita não revisada (Risco: ${riskScore})`,
                description: descricao,
                timestamp: new Date(activity.created_at),
                relatedId: activity.id,
                relatedTable: 'suspicious_activity_log',
                metadata: {
                    riskScore,
                    reason: activity.reason,
                    ipAddress: ip_address,
                    usuarioId: usuario_id,
                    usuarioNome: usuario_nome,
                    /** Quantas atividades iguais (mesma razão + usuário/aparelho) este card representa. */
                    iguais,
                    // Snapshot do detector (sessões simultâneas etc.) — o modal desenha.
                    details: detalhe ?? activity.details ?? null,
                },
            };
        }));
    }
    /** Chave de "atividade igual": razão + usuário da sessão; sem sessão, o aparelho. */
    static chaveDeIgualdade(reason, usuarioId, deviceDetailId) {
        return `${reason ?? ''}|${usuarioId ?? ''}|${usuarioId ? '' : (deviceDetailId ?? '')}`;
    }
    /** Contagem de atividades não revisadas (risco ≥ 7) por chave de igualdade. */
    static async contarIguaisNaoRevisados() {
        const rows = await prismaClient_1.prisma.$queryRaw `
      SELECT l.reason, s.usuario_id, l.device_detail_id, COUNT(*)::int AS n
      FROM suspicious_activity_log l
      LEFT JOIN sessao s ON s.id = l.sessao_id
      WHERE l.reviewed_by IS NULL AND l.risk_score >= 7
      GROUP BY l.reason, s.usuario_id, l.device_detail_id
    `;
        const m = new Map();
        for (const r of rows) {
            const k = this.chaveDeIgualdade(r.reason, r.usuario_id, r.device_detail_id);
            m.set(k, (m.get(k) ?? 0) + Number(r.n));
        }
        return m;
    }
    /**
     * Get failed auto-actions
     */
    static async getFailedAutoActions() {
        const cutoff = new Date(Date.now() - 7 * 24 * 3600000);
        const rows = await prismaClient_1.prisma.autoActionLog.findMany({
            where: {
                AND: [
                    { OR: [{ action_status: { not: 'executed' } }, { error_message: { not: null } }] },
                    { executed_at: { gt: cutoff } },
                ],
            },
            orderBy: { executed_at: 'desc' },
            take: 30,
            select: {
                id: true,
                action_type: true,
                action_status: true,
                error_message: true,
                risk_score: true,
                threat_reason: true,
                ip_address: true,
                executed_at: true,
                usuario: {
                    select: {
                        id: true,
                        usuario_nomes: { orderBy: { timestamp: 'desc' }, take: 1, select: { nome: true } },
                    },
                },
            },
        });
        return rows.map(action => {
            const usuario_id = action.usuario?.id ?? null;
            const usuario_nome = action.usuario?.usuario_nomes[0]?.nome ?? null;
            return {
                id: action.id,
                type: 'failed_action',
                severity: 'warning',
                title: `Ação automática falhou: ${action.action_type}`,
                description: `${action.error_message || 'Erro na execução'} - ${action.threat_reason} (IP: ${action.ip_address || 'N/A'})`,
                timestamp: new Date(action.executed_at),
                relatedId: action.id,
                relatedTable: 'auto_action_log',
                metadata: {
                    actionType: action.action_type,
                    actionStatus: action.action_status,
                    errorMessage: action.error_message,
                    riskScore: action.risk_score,
                    threatReason: action.threat_reason,
                    ipAddress: action.ip_address,
                    usuarioId: usuario_id,
                    usuarioNome: usuario_nome,
                },
            };
        });
    }
    /**
     * Get expiring IP blocks (within next 48 hours)
     */
    static async getExpiringIPBlocks() {
        const now = new Date();
        const in48h = new Date(now.getTime() + 48 * 3600000);
        const expiringBlocks = await prismaClient_1.prisma.ipBlock.findMany({
            where: { unblocked_at: null, expires_at: { gt: now, lte: in48h } },
            orderBy: { expires_at: 'asc' },
            take: 30,
            select: {
                id: true,
                ip_address: true,
                reason: true,
                risk_score: true,
                blocked_at: true,
                expires_at: true,
                blocked_by_user: {
                    select: {
                        id: true,
                        usuario_nomes: { orderBy: { timestamp: 'desc' }, take: 1, select: { nome: true } },
                    },
                },
            },
        });
        return expiringBlocks.map(block => {
            const blocked_by_id = block.blocked_by_user?.id ?? null;
            const blocked_by_nome = block.blocked_by_user?.usuario_nomes[0]?.nome ?? null;
            const hoursUntilExpiry = Math.round((new Date(block.expires_at).getTime() - Date.now()) / (1000 * 60 * 60));
            return {
                id: block.id,
                type: 'expiring_block',
                severity: hoursUntilExpiry <= 6 ? 'warning' : 'info',
                title: `Bloqueio de IP expirando em ${hoursUntilExpiry}h`,
                description: `IP ${block.ip_address} será desbloqueado em ${hoursUntilExpiry} horas - Razão: ${block.reason}`,
                timestamp: new Date(block.expires_at),
                relatedId: block.id,
                relatedTable: 'ip_block',
                metadata: {
                    ipAddress: block.ip_address,
                    reason: block.reason,
                    riskScore: block.risk_score,
                    blockedAt: block.blocked_at,
                    expiresAt: block.expires_at,
                    hoursUntilExpiry,
                    blockedById: blocked_by_id,
                    blockedByNome: blocked_by_nome,
                },
            };
        });
    }
    /**
     * Get repeated threats from same IP/device (multiple high-risk events in 24h)
     */
    static async getRepeatedThreats() {
        // Kept as raw SQL: groups by columns from JOINed tables and uses
        // STRING_AGG(DISTINCT ...) / AVG / HAVING — none expressible via
        // prisma.groupBy (which only groups by the queried model's own columns
        // and has no string-aggregation).
        const repeatedThreats = await prismaClient_1.prisma.$queryRaw `
      SELECT 
        COALESCE(s.ip_address, 'unknown') as ip_address,
        dd.fingerprint_hash as fingerprint,
        COUNT(*) as threat_count,
        AVG(sal.risk_score)::INTEGER as avg_risk_score,
        MAX(sal.risk_score) as max_risk_score,
        MAX(sal.created_at) as latest_threat,
        STRING_AGG(DISTINCT sal.reason, ', ') as reasons
      FROM suspicious_activity_log sal
      JOIN device_detail dd ON sal.device_detail_id = dd.id
      LEFT JOIN sessao s ON sal.sessao_id = s.id
      WHERE sal.created_at > NOW() - INTERVAL '24 hours'
        AND sal.risk_score >= 6
      GROUP BY s.ip_address, dd.fingerprint_hash
      HAVING COUNT(*) >= 3
      ORDER BY COUNT(*) DESC, MAX(sal.risk_score) DESC
      LIMIT 20
    `;
        return repeatedThreats.map(threat => {
            const threatCount = Number(threat.threat_count);
            return {
                id: `repeated_${threat.ip_address}_${threat.fingerprint}`,
                type: 'repeated_threat',
                severity: threatCount >= 5 || threat.max_risk_score >= 9 ? 'critical' : 'warning',
                title: `${threatCount} ameaças repetidas detectadas`,
                description: `IP ${threat.ip_address} gerou ${threatCount} eventos suspeitos nas últimas 24h - Razões: ${threat.reasons}`,
                timestamp: new Date(threat.latest_threat),
                relatedId: threat.ip_address,
                relatedTable: 'device_detail',
                metadata: {
                    ipAddress: threat.ip_address,
                    fingerprint: threat.fingerprint,
                    threatCount: threatCount,
                    avgRiskScore: threat.avg_risk_score,
                    maxRiskScore: threat.max_risk_score,
                    reasons: threat.reasons,
                },
            };
        });
    }
    /**
     * Get high-risk score clustering (many high-risk events in last hour)
     */
    static async getHighRiskClusters() {
        // Kept as raw SQL: STRING_AGG(DISTINCT ...) + AVG + HAVING aggregate have
        // no prisma.groupBy equivalent.
        const clusters = await prismaClient_1.prisma.$queryRaw `
      SELECT 
        COUNT(*) as event_count,
        AVG(risk_score)::INTEGER as avg_risk_score,
        MAX(risk_score) as max_risk_score,
        STRING_AGG(DISTINCT reason, ', ') as reasons,
        MAX(created_at) as latest_event
      FROM suspicious_activity_log
      WHERE created_at > NOW() - INTERVAL '1 hour'
        AND risk_score >= 8
      HAVING COUNT(*) >= 5
    `;
        return clusters.map(cluster => {
            const eventCount = Number(cluster.event_count);
            return {
                id: `cluster_${Date.now()}`,
                type: 'high_risk_cluster',
                severity: eventCount >= 10 ? 'critical' : 'warning',
                title: `Cluster de alto risco: ${eventCount} eventos na última hora`,
                description: `${eventCount} eventos de alto risco detectados (Risco médio: ${cluster.avg_risk_score}) - Razões: ${cluster.reasons}`,
                timestamp: new Date(cluster.latest_event),
                relatedId: undefined,
                relatedTable: 'suspicious_activity_log',
                metadata: {
                    eventCount: eventCount,
                    avgRiskScore: cluster.avg_risk_score,
                    maxRiskScore: cluster.max_risk_score,
                    reasons: cluster.reasons,
                },
            };
        });
    }
    /**
     * Calculate alert summary
     */
    static calculateSummary(alerts) {
        return {
            critical: alerts.filter(a => a.severity === 'critical').length,
            warning: alerts.filter(a => a.severity === 'warning').length,
            info: alerts.filter(a => a.severity === 'info').length,
            total: alerts.length,
        };
    }
    /**
     * Mark suspicious activity as reviewed
     */
    static async markActivityAsReviewed(activityId, reviewedBy) {
        const alvo = await prismaClient_1.prisma.suspiciousActivityLog.findUnique({
            where: { id: activityId },
            select: { id: true, reason: true, device_detail_id: true, sessao: { select: { usuario_id: true } } },
        });
        if (!alvo)
            throw new Error('Atividade suspeita não encontrada');
        const agora = new Date();
        await prismaClient_1.prisma.suspiciousActivityLog.update({
            where: { id: alvo.id },
            data: { reviewed_by: reviewedBy, reviewed_at: agora },
        });
        // As IGUAIS ainda não revisadas (mesma razão + mesmo usuário; sem sessão,
        // mesmo aparelho) recebem a mesma revisão, com nota apontando a origem.
        if (!alvo.reason)
            return { revisadas: 1 };
        const usuarioId = alvo.sessao?.usuario_id ?? null;
        const irmas = await prismaClient_1.prisma.suspiciousActivityLog.updateMany({
            where: {
                id: { not: alvo.id },
                reviewed_by: null,
                reason: alvo.reason,
                ...(usuarioId
                    ? { sessao: { usuario_id: usuarioId } }
                    : { sessao_id: null, device_detail_id: alvo.device_detail_id }),
            },
            data: { reviewed_by: reviewedBy, reviewed_at: agora, review_note: `Revisada em lote junto com ${alvo.id}` },
        });
        return { revisadas: 1 + irmas.count };
    }
    /**
     * Extend IP block expiration
     */
    static async extendIPBlock(blockId, hoursToAdd) {
        // `expires_at = expires_at + interval` is column arithmetic Prisma can't
        // express, so read the current value then write the shifted one. This is a
        // rare admin action, so the read-modify-write window is not a concern.
        const block = await prismaClient_1.prisma.ipBlock.findFirst({
            where: { id: blockId, unblocked_at: null },
            select: { expires_at: true },
        });
        if (!block?.expires_at)
            return;
        await prismaClient_1.prisma.ipBlock.update({
            where: { id: blockId },
            data: {
                expires_at: new Date(block.expires_at.getTime() + hoursToAdd * 3600000),
                updated_at: new Date(),
            },
        });
    }
    /**
     * Get alert statistics for the dashboard
     */
    static async getAlertStatistics() {
        const now = new Date();
        const sevenDaysAgo = new Date(now.getTime() - 7 * 24 * 3600000);
        const in48h = new Date(now.getTime() + 48 * 3600000);
        const [unreviewed, failedActions, expiringBlocks, repeatedThreats] = await Promise.all([
            prismaClient_1.prisma.suspiciousActivityLog.count({
                where: { reviewed_by: null, risk_score: { gte: 7 } },
            }),
            prismaClient_1.prisma.autoActionLog.count({
                where: {
                    AND: [
                        { OR: [{ action_status: { not: 'executed' } }, { error_message: { not: null } }] },
                        { executed_at: { gt: sevenDaysAgo } },
                    ],
                },
            }),
            prismaClient_1.prisma.ipBlock.count({
                where: { unblocked_at: null, expires_at: { gt: now, lte: in48h } },
            }),
            // Grouping by columns from JOINed tables (sessao.ip_address +
            // device_detail.fingerprint_hash) isn't expressible via prisma.groupBy,
            // so this count of distinct repeat-offender pairs stays raw SQL.
            prismaClient_1.prisma.$queryRaw `
        SELECT COUNT(*) as count
        FROM (
          SELECT s.ip_address, dd.fingerprint_hash
          FROM suspicious_activity_log sal
          JOIN device_detail dd ON sal.device_detail_id = dd.id
          LEFT JOIN sessao s ON sal.sessao_id = s.id
          WHERE sal.created_at > NOW() - INTERVAL '24 hours'
            AND sal.risk_score >= 6
          GROUP BY s.ip_address, dd.fingerprint_hash
          HAVING COUNT(*) >= 3
        ) subq
      `,
        ]);
        return {
            unreviewedCount: unreviewed,
            failedActionsCount: failedActions,
            expiringBlocksCount: expiringBlocks,
            repeatedThreatsCount: Number(repeatedThreats[0]?.count || 0),
        };
    }
}
exports.SecurityAlertService = SecurityAlertService;
//# sourceMappingURL=securityAlertService.js.map