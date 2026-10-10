"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.securityLogCleanupService = exports.SecurityLogCleanupService = void 0;
// Periodic retention/pruning for security log tables (BE-07).
//
// Without this, user_activity_log (one row PER touched table PER request),
// suspicious_activity_log, auto_action_log, login_attempt, two_factor_attempt,
// password_reset_attempt and expired ip_block rows grow forever. This service
// prunes them on a daily interval. Retention windows are env-configurable so
// they can be tuned alongside the LGPD data-mapping work.
const prismaClient_1 = require("../../prismaClient");
const activityLogService_1 = require("../security/activityLogService");
const deviceSecurityService_1 = require("../security/deviceSecurityService");
const suspiciousActivityAutoActionService_1 = require("../security/suspiciousActivityAutoActionService");
function envDays(name, def) {
    const raw = parseInt(process.env[name] ?? '', 10);
    return Number.isFinite(raw) && raw > 0 ? raw : def;
}
class SecurityLogCleanupService {
    constructor(intervalMs = 24 * 60 * 60 * 1000) {
        this.intervalId = null;
        this.logRetentionDays = envDays('SECURITY_LOG_RETENTION_DAYS', SecurityLogCleanupService.LOG_RETENTION_DAYS_DEFAULT);
        this.auditRetentionDays = envDays('ADMIN_AUDIT_RETENTION_DAYS', SecurityLogCleanupService.LOG_RETENTION_DAYS_DEFAULT);
        this.intervalMs = intervalMs;
    }
    start() {
        if (this.intervalId) {
            console.warn('[SecurityLogCleanup] Service already running');
            return;
        }
        console.log('🧹 Starting security log cleanup service...');
        this.cleanup().catch(err => console.error('[SecurityLogCleanup] Initial cleanup failed:', err?.message));
        this.intervalId = setInterval(() => {
            this.cleanup().catch(err => console.error('[SecurityLogCleanup] Periodic cleanup failed:', err?.message));
        }, this.intervalMs);
        console.log(`✅ Security log cleanup running (every ${this.intervalMs / 3600000}h, retention ${this.logRetentionDays}d)`);
    }
    stop() {
        if (this.intervalId) {
            clearInterval(this.intervalId);
            this.intervalId = null;
            console.log('🛑 Security log cleanup service stopped');
        }
    }
    async cleanup() {
        const days = this.logRetentionDays;
        const cutoff = new Date(Date.now() - days * 24 * 60 * 60 * 1000);
        const auditCutoff = new Date(Date.now() - this.auditRetentionDays * 24 * 60 * 60 * 1000);
        // Each prune is independent — one failing must not skip the others.
        const results = await Promise.allSettled([
            activityLogService_1.ActivityLogService.cleanupOldLogs(days),
            deviceSecurityService_1.DeviceSecurityService.cleanupOldSuspiciousActivity(days),
            suspiciousActivityAutoActionService_1.SuspiciousActivityAutoActionService.cleanupExpiredIPBlocks(),
            prismaClient_1.prisma.autoActionLog.deleteMany({ where: { executed_at: { lt: cutoff } } }).then(r => r.count),
            prismaClient_1.prisma.loginAttempt.deleteMany({ where: { attempt_time: { lt: cutoff } } }).then(r => r.count),
            prismaClient_1.prisma.twoFactorAttempt.deleteMany({ where: { created_at: { lt: cutoff } } }).then(r => r.count),
            prismaClient_1.prisma.passwordResetAttempt.deleteMany({ where: { attempted_at: { lt: cutoff } } }).then(r => r.count),
            prismaClient_1.prisma.adminActionLog.deleteMany({ where: { created_at: { lt: auditCutoff } } }).then(r => r.count),
        ]);
        const failed = results.filter(r => r.status === 'rejected');
        if (failed.length) {
            for (const f of failed) {
                console.error('[SecurityLogCleanup] prune failed:', f.reason?.message);
            }
        }
        const pruned = results
            .filter((r) => r.status === 'fulfilled')
            .reduce((sum, r) => sum + (r.value ?? 0), 0);
        console.log(`🧹 Security log cleanup pruned ${pruned} row(s) older than ${days}d`);
    }
}
exports.SecurityLogCleanupService = SecurityLogCleanupService;
// Logs de acesso e segurança: 2 anos (730 dias), por decisão da operadora
// (D57) — cobre os 6 meses do Marco Civil (art. 15) com folga. A auditoria
// das ações de administração segue o mesmo prazo. A Política de
// Privacidade (item 5.2) declara exatamente estes números.
SecurityLogCleanupService.LOG_RETENTION_DAYS_DEFAULT = 730;
exports.securityLogCleanupService = new SecurityLogCleanupService();
//# sourceMappingURL=securityLogCleanupService.js.map