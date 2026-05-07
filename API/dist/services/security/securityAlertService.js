"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.SecurityAlertService = void 0;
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
    /**
     * Get critical unreviewed suspicious activities
     */
    static async getCriticalUnreviewedActivities() {
        const activities = await prismaClient_1.prisma.$queryRaw `
      SELECT 
        sal.id,
        sal.risk_score,
        sal.reason,
        sal.created_at,
        sal.device_detail_id,
        s.ip_address,
        u.id as usuario_id,
        un.nome as usuario_nome
      FROM suspicious_activity_log sal
      LEFT JOIN sessao s ON sal.sessao_id = s.id
      LEFT JOIN usuario u ON s.usuario_id = u.id
      LEFT JOIN LATERAL (
        SELECT nome 
        FROM usuario_nome 
        WHERE usuario_id = u.id 
        ORDER BY timestamp DESC 
        LIMIT 1
      ) un ON true
      WHERE sal.reviewed_by IS NULL
        AND sal.risk_score >= 70
      ORDER BY sal.risk_score DESC, sal.created_at DESC
      LIMIT 50
    `;
        return activities.map(activity => ({
            id: activity.id,
            type: 'critical_unreviewed',
            severity: activity.risk_score >= 85 ? 'critical' : 'warning',
            title: `Atividade suspeita não revisada (Risco: ${activity.risk_score})`,
            description: `${activity.reason || 'Atividade suspeita'} de ${activity.usuario_nome || 'Usuário desconhecido'} (IP: ${activity.ip_address || 'N/A'})`,
            timestamp: new Date(activity.created_at),
            relatedId: activity.id,
            relatedTable: 'suspicious_activity_log',
            metadata: {
                riskScore: activity.risk_score,
                reason: activity.reason,
                ipAddress: activity.ip_address,
                usuarioId: activity.usuario_id,
                usuarioNome: activity.usuario_nome,
            },
        }));
    }
    /**
     * Get failed auto-actions
     */
    static async getFailedAutoActions() {
        const failedActions = await prismaClient_1.prisma.$queryRaw `
      SELECT 
        aal.id,
        aal.action_type,
        aal.action_status,
        aal.error_message,
        aal.risk_score,
        aal.threat_reason,
        aal.ip_address,
        aal.executed_at,
        u.id as usuario_id,
        un.nome as usuario_nome
      FROM auto_action_log aal
      LEFT JOIN usuario u ON aal.usuario_id = u.id
      LEFT JOIN LATERAL (
        SELECT nome 
        FROM usuario_nome 
        WHERE usuario_id = u.id 
        ORDER BY timestamp DESC 
        LIMIT 1
      ) un ON true
      WHERE (aal.action_status != 'executed' OR aal.error_message IS NOT NULL)
        AND aal.executed_at > NOW() - INTERVAL '7 days'
      ORDER BY aal.executed_at DESC
      LIMIT 30
    `;
        return failedActions.map(action => ({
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
                usuarioId: action.usuario_id,
                usuarioNome: action.usuario_nome,
            },
        }));
    }
    /**
     * Get expiring IP blocks (within next 48 hours)
     */
    static async getExpiringIPBlocks() {
        const expiringBlocks = await prismaClient_1.prisma.$queryRaw `
      SELECT 
        ib.id,
        ib.ip_address,
        ib.reason,
        ib.risk_score,
        ib.blocked_at,
        ib.expires_at,
        u.id as blocked_by_id,
        un.nome as blocked_by_nome
      FROM ip_block ib
      LEFT JOIN usuario u ON ib.blocked_by = u.id
      LEFT JOIN LATERAL (
        SELECT nome 
        FROM usuario_nome 
        WHERE usuario_id = u.id 
        ORDER BY timestamp DESC 
        LIMIT 1
      ) un ON true
      WHERE ib.unblocked_at IS NULL
        AND ib.expires_at > NOW()
        AND ib.expires_at <= NOW() + INTERVAL '48 hours'
      ORDER BY ib.expires_at ASC
      LIMIT 30
    `;
        return expiringBlocks.map(block => {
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
                    blockedById: block.blocked_by_id,
                    blockedByNome: block.blocked_by_nome,
                },
            };
        });
    }
    /**
     * Get repeated threats from same IP/device (multiple high-risk events in 24h)
     */
    static async getRepeatedThreats() {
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
        AND sal.risk_score >= 60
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
                severity: threatCount >= 5 || threat.max_risk_score >= 85 ? 'critical' : 'warning',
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
        const clusters = await prismaClient_1.prisma.$queryRaw `
      SELECT 
        COUNT(*) as event_count,
        AVG(risk_score)::INTEGER as avg_risk_score,
        MAX(risk_score) as max_risk_score,
        STRING_AGG(DISTINCT reason, ', ') as reasons,
        MAX(created_at) as latest_event
      FROM suspicious_activity_log
      WHERE created_at > NOW() - INTERVAL '1 hour'
        AND risk_score >= 80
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
        await prismaClient_1.prisma.$executeRaw `
      UPDATE suspicious_activity_log
      SET reviewed_by = ${reviewedBy}::uuid,
          reviewed_at = NOW()
      WHERE id = ${activityId}::uuid
    `;
    }
    /**
     * Extend IP block expiration
     */
    static async extendIPBlock(blockId, hoursToAdd) {
        await prismaClient_1.prisma.$executeRaw `
      UPDATE ip_block
      SET expires_at = expires_at + (${hoursToAdd} || ' hours')::INTERVAL,
          updated_at = NOW()
      WHERE id = ${blockId}::uuid
        AND unblocked_at IS NULL
    `;
    }
    /**
     * Get alert statistics for the dashboard
     */
    static async getAlertStatistics() {
        const [unreviewed, failedActions, expiringBlocks, repeatedThreats] = await Promise.all([
            prismaClient_1.prisma.$queryRaw `
        SELECT COUNT(*) as count
        FROM suspicious_activity_log
        WHERE reviewed_by IS NULL
          AND risk_score >= 70
      `,
            prismaClient_1.prisma.$queryRaw `
        SELECT COUNT(*) as count
        FROM auto_action_log
        WHERE (action_status != 'executed' OR error_message IS NOT NULL)
          AND executed_at > NOW() - INTERVAL '7 days'
      `,
            prismaClient_1.prisma.$queryRaw `
        SELECT COUNT(*) as count
        FROM ip_block
        WHERE unblocked_at IS NULL
          AND expires_at > NOW()
          AND expires_at <= NOW() + INTERVAL '48 hours'
      `,
            prismaClient_1.prisma.$queryRaw `
        SELECT COUNT(*) as count
        FROM (
          SELECT s.ip_address, dd.fingerprint_hash
          FROM suspicious_activity_log sal
          JOIN device_detail dd ON sal.device_detail_id = dd.id
          LEFT JOIN sessao s ON sal.sessao_id = s.id
          WHERE sal.created_at > NOW() - INTERVAL '24 hours'
            AND sal.risk_score >= 60
          GROUP BY s.ip_address, dd.fingerprint_hash
          HAVING COUNT(*) >= 3
        ) subq
      `,
        ]);
        return {
            unreviewedCount: Number(unreviewed[0]?.count || 0),
            failedActionsCount: Number(failedActions[0]?.count || 0),
            expiringBlocksCount: Number(expiringBlocks[0]?.count || 0),
            repeatedThreatsCount: Number(repeatedThreats[0]?.count || 0),
        };
    }
}
exports.SecurityAlertService = SecurityAlertService;
//# sourceMappingURL=securityAlertService.js.map