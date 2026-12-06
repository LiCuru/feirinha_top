// Periodic retention/pruning for security log tables (BE-07).
//
// Without this, user_activity_log (one row PER touched table PER request),
// suspicious_activity_log, auto_action_log, login_attempt, two_factor_attempt,
// password_reset_attempt and expired ip_block rows grow forever. This service
// prunes them on a daily interval (sessao_detail too, since 2026-12-05). Retention windows are env-configurable so
// they can be tuned alongside the LGPD data-mapping work.
import { prisma } from '../../prismaClient';
import { ActivityLogService } from '../security/activityLogService';
import { DeviceSecurityService } from '../security/deviceSecurityService';
import { SuspiciousActivityAutoActionService } from '../security/suspiciousActivityAutoActionService';

function envDays(name: string, def: number): number {
  const raw = parseInt(process.env[name] ?? '', 10);
  return Number.isFinite(raw) && raw > 0 ? raw : def;
}

export class SecurityLogCleanupService {
  private intervalId: NodeJS.Timeout | null = null;
  private readonly intervalMs: number;

  // Logs de acesso e segurança: 2 anos (730 dias), por decisão da operadora
  // (D57) — cobre os 6 meses do Marco Civil (art. 15) com folga. A auditoria
  // das ações de administração segue o mesmo prazo. A Política de
  // Privacidade (item 5.2) declara exatamente estes números.
  static readonly LOG_RETENTION_DAYS_DEFAULT = 730;
  readonly logRetentionDays   = envDays('SECURITY_LOG_RETENTION_DAYS', SecurityLogCleanupService.LOG_RETENTION_DAYS_DEFAULT);
  readonly auditRetentionDays = envDays('ADMIN_AUDIT_RETENTION_DAYS', SecurityLogCleanupService.LOG_RETENTION_DAYS_DEFAULT);

  constructor(intervalMs = 24 * 60 * 60 * 1000) { // Default: daily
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

  async cleanup(): Promise<void> {
    const days = this.logRetentionDays;
    const cutoff = new Date(Date.now() - days * 24 * 60 * 60 * 1000);
    const auditCutoff = new Date(Date.now() - this.auditRetentionDays * 24 * 60 * 60 * 1000);

    // Each prune is independent — one failing must not skip the others.
    const results = await Promise.allSettled([
      ActivityLogService.cleanupOldLogs(days),
      DeviceSecurityService.cleanupOldSuspiciousActivity(days),
      SuspiciousActivityAutoActionService.cleanupExpiredIPBlocks(),
      prisma.autoActionLog.deleteMany({ where: { executed_at: { lt: cutoff } } }).then(r => r.count),
      prisma.passwordResetAttempt.deleteMany({ where: { attempted_at: { lt: cutoff } } }).then(r => r.count),
      prisma.adminActionLog.deleteMany({ where: { created_at: { lt: auditCutoff } } }).then(r => r.count),
    ]);

    // Segunda fase, EM ORDEM e depois da primeira (2026-12-05). O histórico
    // de sessão (sessao_detail) anota a tentativa de login e o código de 2FA
    // que deram início a ela, e o banco proíbe apagar uma tentativa ainda
    // citada (RESTRICT). Antes, as tentativas eram apagadas num comando só,
    // junto com o resto: bastava UMA citada para o banco recusar o comando
    // inteiro, e nenhuma tentativa antiga saía. Agora:
    //   1. sai o histórico de sessão vencido — sessão já encerrada (a linha
    //      de `sessao` não existe mais) e sem registro de atividade dentro do
    //      prazo (apagar o histórico apagaria esses registros em cascata);
    //   2. saem as tentativas vencidas que ninguém mais cita. As citadas por
    //      um histórico que ficou saem numa limpeza seguinte, junto com ele.
    const semCitacao = { sessao_details: { none: {} }, suspicious_activity_logs: { none: {} }, auto_action_logs: { none: {} } };
    const fases: Array<[string, () => Promise<number>]> = [
      ['sessao_detail', () => prisma.sessaoDetail.deleteMany({
        where: { created_at: { lt: cutoff }, sessao_id: null, user_activity_logs: { none: {} } },
      }).then(r => r.count)],
      ['login_attempt', () => prisma.loginAttempt.deleteMany({ where: { attempt_time: { lt: cutoff }, ...semCitacao } }).then(r => r.count)],
      ['two_factor_attempt', () => prisma.twoFactorAttempt.deleteMany({ where: { created_at: { lt: cutoff }, ...semCitacao } }).then(r => r.count)],
    ];
    for (const [nome, apagar] of fases) {
      try {
        results.push({ status: 'fulfilled', value: await apagar() });
      } catch (e) {
        results.push({ status: 'rejected', reason: new Error(`${nome}: ${(e as Error)?.message}`) });
      }
    }

    const failed = results.filter(r => r.status === 'rejected');
    if (failed.length) {
      for (const f of failed as PromiseRejectedResult[]) {
        console.error('[SecurityLogCleanup] prune failed:', f.reason?.message);
      }
    }
    const pruned = results
      .filter((r): r is PromiseFulfilledResult<number> => r.status === 'fulfilled')
      .reduce((sum, r) => sum + (r.value ?? 0), 0);
    console.log(`🧹 Security log cleanup pruned ${pruned} row(s) older than ${days}d`);
  }
}

export const securityLogCleanupService = new SecurityLogCleanupService();
