import { describe, it, expect, beforeAll, afterAll, jest } from '@jest/globals';
import { prisma } from '../../src/prismaClient';
import { SecurityLogCleanupService } from '../../src/services/infra/securityLogCleanupService';

const DAY = 24 * 60 * 60 * 1000;
// Defaults do service (sem env): logs 90d, auditoria admin 365d.
// Retenção de 2 anos para os dois (decisão da operadora; ver
// SecurityLogCleanupService.LOG_RETENTION_DAYS_DEFAULT). Estes testes ainda
// diziam 90 e 365 dias, da regra anterior.
const LOG_DAYS = 730;
const AUDIT_DAYS = 730;

const old = (days: number) => new Date(Date.now() - days * DAY);

let userId: string;
let deviceId: string;
let tag: string;

// ids criados
const ids = {
  activity: { old: '', recent: '' },
  suspicious: { old: '', recent: '' },
  autoAction: { old: '', recent: '' },
  login: { old: '', recent: '' },
  tfa: { old: '', recent: '' },
  reset: { old: '', recent: '' },
  admin: { old: '', mid: '', recent: '' },
  ipBlock: { expired: '', expiredUnblocked: '', active: '' },
};

const citadas = {
  encerrada: { login: '', tfa: '', sessao: '' },
  comAtividade: { login: '', sessao: '', atividade: '' },
  recente: { login: '', sessao: '' },
  suspeita: { login: '', alerta: '' },
};

beforeAll(async () => {
  tag = `slc-${Date.now()}`;
  const u = await prisma.usuario.create({ data: { email: `${tag}@test.com` } });
  userId = u.id;
  const d = await prisma.deviceDetail.create({ data: { fingerprint_hash: `fp-${tag}`, device_type: 'desktop' } });
  deviceId = d.id;

  // user_activity_log
  ids.activity.old = (await prisma.userActivityLog.create({
    data: { usuario_id: userId, endpoint: `/${tag}`, timestamp: old(LOG_DAYS + 5) },
  })).id;
  ids.activity.recent = (await prisma.userActivityLog.create({
    data: { usuario_id: userId, endpoint: `/${tag}`, timestamp: old(LOG_DAYS - 5) },
  })).id;

  // suspicious_activity_log + auto_action_log (filho; o auto_action cascata com o pai,
  // então o "old" do auto_action pendura num suspicious recente para testar o próprio prune)
  ids.suspicious.old = (await prisma.suspiciousActivityLog.create({
    data: { device_detail_id: deviceId, reason: tag, risk_score: 10, created_at: old(LOG_DAYS + 5) },
  })).id;
  ids.suspicious.recent = (await prisma.suspiciousActivityLog.create({
    data: { device_detail_id: deviceId, reason: tag, risk_score: 10, created_at: old(LOG_DAYS - 5) },
  })).id;
  ids.autoAction.old = (await prisma.autoActionLog.create({
    data: {
      suspicious_activity_log_id: ids.suspicious.recent, action_type: 'ip_block', risk_score: 10,
      threat_reason: tag, executed_at: old(LOG_DAYS + 5),
    },
  })).id;
  ids.autoAction.recent = (await prisma.autoActionLog.create({
    data: {
      suspicious_activity_log_id: ids.suspicious.recent, action_type: 'ip_block', risk_score: 10,
      threat_reason: tag, executed_at: old(LOG_DAYS - 5),
    },
  })).id;

  // login_attempt
  ids.login.old = (await prisma.loginAttempt.create({
    data: { usuario_id: userId, email: u.email, success: false, failure_reason: tag, attempt_time: old(LOG_DAYS + 5) },
  })).id;
  ids.login.recent = (await prisma.loginAttempt.create({
    data: { usuario_id: userId, email: u.email, success: false, failure_reason: tag, attempt_time: old(LOG_DAYS - 5) },
  })).id;

  // two_factor_attempt
  ids.tfa.old = (await prisma.twoFactorAttempt.create({
    data: { usuario_id: userId, attempt_type: 'totp', success: false, failure_reason: tag, created_at: old(LOG_DAYS + 5) },
  })).id;
  ids.tfa.recent = (await prisma.twoFactorAttempt.create({
    data: { usuario_id: userId, attempt_type: 'totp', success: false, failure_reason: tag, created_at: old(LOG_DAYS - 5) },
  })).id;

  // password_reset_attempt
  ids.reset.old = (await prisma.passwordResetAttempt.create({
    data: { usuario_id: userId, email: u.email, success: false, failure_reason: tag, attempted_at: old(LOG_DAYS + 5) },
  })).id;
  ids.reset.recent = (await prisma.passwordResetAttempt.create({
    data: { usuario_id: userId, email: u.email, success: false, failure_reason: tag, attempted_at: old(LOG_DAYS - 5) },
  })).id;

  // admin_action_log — mesma retenção (730d): "mid" tem 100d e DEVE sobreviver
  ids.admin.old = (await prisma.adminActionLog.create({
    data: { admin_id: userId, action: tag, created_at: old(AUDIT_DAYS + 5) },
  })).id;
  ids.admin.mid = (await prisma.adminActionLog.create({
    data: { admin_id: userId, action: tag, created_at: old(100) },
  })).id;
  ids.admin.recent = (await prisma.adminActionLog.create({
    data: { admin_id: userId, action: tag, created_at: old(1) },
  })).id;

  // Histórico de sessão que cita a tentativa de login e o código de 2FA
  // (2026-12-05). O banco proíbe apagar a tentativa enquanto for citada.
  //   · encerrada  — sessão antiga, já encerrada, sem atividade: sai, e as tentativas dela saem depois;
  //   · comAtividade — sessão antiga com um registro de atividade ainda no prazo: fica tudo;
  //   · recente — sessão recente citando tentativa antiga: fica tudo;
  //   · suspeita — tentativa antiga citada por um alerta ainda no prazo: fica.
  const tentativa = async (dias: number) => (await prisma.loginAttempt.create({
    data: { usuario_id: userId, email: u.email, success: true, failure_reason: tag, attempt_time: old(dias) },
  })).id;
  const codigo = async (dias: number) => (await prisma.twoFactorAttempt.create({
    data: { usuario_id: userId, attempt_type: 'totp', success: true, failure_reason: tag, created_at: old(dias) },
  })).id;
  citadas.encerrada.login = await tentativa(LOG_DAYS + 9);
  citadas.encerrada.tfa = await codigo(LOG_DAYS + 9);
  citadas.encerrada.sessao = (await prisma.sessaoDetail.create({
    data: { usuario_id: userId, login_attempt_id: citadas.encerrada.login, two_factor_attempt_id: citadas.encerrada.tfa, created_at: old(LOG_DAYS + 9) },
  })).id;
  citadas.comAtividade.login = await tentativa(LOG_DAYS + 9);
  citadas.comAtividade.sessao = (await prisma.sessaoDetail.create({
    data: { usuario_id: userId, login_attempt_id: citadas.comAtividade.login, created_at: old(LOG_DAYS + 9) },
  })).id;
  citadas.comAtividade.atividade = (await prisma.userActivityLog.create({
    data: { usuario_id: userId, endpoint: `/${tag}`, timestamp: old(3), sessao_detail_id: citadas.comAtividade.sessao },
  })).id;
  citadas.recente.login = await tentativa(LOG_DAYS + 9);
  citadas.recente.sessao = (await prisma.sessaoDetail.create({
    data: { usuario_id: userId, login_attempt_id: citadas.recente.login, created_at: old(10) },
  })).id;
  citadas.suspeita.login = await tentativa(LOG_DAYS + 9);
  citadas.suspeita.alerta = (await prisma.suspiciousActivityLog.create({
    data: { device_detail_id: deviceId, reason: tag, risk_score: 10, created_at: old(5), login_attempt_id: citadas.suspeita.login },
  })).id;

  // ip_block — expirado some, expirado-mas-desbloqueado-manualmente fica, ativo fica
  ids.ipBlock.expired = (await prisma.ipBlock.create({
    data: { ip_address: '203.0.113.1', reason: tag, expires_at: old(1) },
  })).id;
  ids.ipBlock.expiredUnblocked = (await prisma.ipBlock.create({
    data: { ip_address: '203.0.113.2', reason: tag, expires_at: old(1), unblocked_at: old(2), unblock_reason: tag },
  })).id;
  ids.ipBlock.active = (await prisma.ipBlock.create({
    data: { ip_address: '203.0.113.3', reason: tag, expires_at: new Date(Date.now() + DAY) },
  })).id;
});

afterAll(async () => {
  await prisma.ipBlock.deleteMany({ where: { reason: tag } });
  await prisma.autoActionLog.deleteMany({ where: { threat_reason: tag } });
  await prisma.suspiciousActivityLog.deleteMany({ where: { reason: tag } });
  await prisma.adminActionLog.deleteMany({ where: { admin_id: userId } });
  await prisma.userActivityLog.deleteMany({ where: { usuario_id: userId } });
  await prisma.sessaoDetail.deleteMany({ where: { usuario_id: userId } });
  await prisma.passwordResetAttempt.deleteMany({ where: { usuario_id: userId } });
  await prisma.twoFactorAttempt.deleteMany({ where: { usuario_id: userId } });
  await prisma.loginAttempt.deleteMany({ where: { usuario_id: userId } });
  await prisma.userActivityLog.deleteMany({ where: { usuario_id: userId } });
  await prisma.deviceDetail.deleteMany({ where: { id: deviceId } });
  await prisma.usuario.deleteMany({ where: { id: userId } });
});

async function exists(model: any, id: string): Promise<boolean> {
  return (await model.findUnique({ where: { id } })) !== null;
}

describe('SecurityLogCleanupService.cleanup', () => {
  // jest.config tem restoreMocks: true — spies de beforeAll somem antes dos its,
  // então capturamos as linhas de log aqui mesmo.
  const logLines: string[] = [];

  beforeAll(async () => {
    const logSpy = jest.spyOn(console, 'log').mockImplementation((...a: any[]) => { logLines.push(String(a[0])); });
    const errSpy = jest.spyOn(console, 'error').mockImplementation(() => {});
    await new SecurityLogCleanupService().cleanup();
    logSpy.mockRestore(); errSpy.mockRestore();
  });

  it('user_activity_log: remove > 730d, mantém recente', async () => {
    expect(await exists(prisma.userActivityLog, ids.activity.old)).toBe(false);
    expect(await exists(prisma.userActivityLog, ids.activity.recent)).toBe(true);
  });

  it('suspicious_activity_log: remove > 730d, mantém recente', async () => {
    expect(await exists(prisma.suspiciousActivityLog, ids.suspicious.old)).toBe(false);
    expect(await exists(prisma.suspiciousActivityLog, ids.suspicious.recent)).toBe(true);
  });

  it('auto_action_log: remove executed_at > 730d, mantém recente', async () => {
    expect(await exists(prisma.autoActionLog, ids.autoAction.old)).toBe(false);
    expect(await exists(prisma.autoActionLog, ids.autoAction.recent)).toBe(true);
  });

  it('login_attempt: remove > 730d, mantém recente', async () => {
    expect(await exists(prisma.loginAttempt, ids.login.old)).toBe(false);
    expect(await exists(prisma.loginAttempt, ids.login.recent)).toBe(true);
  });

  it('two_factor_attempt: remove > 730d, mantém recente', async () => {
    expect(await exists(prisma.twoFactorAttempt, ids.tfa.old)).toBe(false);
    expect(await exists(prisma.twoFactorAttempt, ids.tfa.recent)).toBe(true);
  });

  it('histórico de sessão vencido e encerrado sai, e leva junto a tentativa e o código que ele citava', async () => {
    expect(await exists(prisma.sessaoDetail, citadas.encerrada.sessao)).toBe(false);
    expect(await exists(prisma.loginAttempt, citadas.encerrada.login)).toBe(false);
    expect(await exists(prisma.twoFactorAttempt, citadas.encerrada.tfa)).toBe(false);
  });

  it('histórico antigo com atividade ainda no prazo fica inteiro (apagar levaria a atividade em cascata)', async () => {
    expect(await exists(prisma.sessaoDetail, citadas.comAtividade.sessao)).toBe(true);
    expect(await exists(prisma.userActivityLog, citadas.comAtividade.atividade)).toBe(true);
    expect(await exists(prisma.loginAttempt, citadas.comAtividade.login)).toBe(true);
  });

  it('tentativa antiga ainda citada (sessão recente ou alerta no prazo) fica, sem travar a limpeza das outras', async () => {
    expect(await exists(prisma.sessaoDetail, citadas.recente.sessao)).toBe(true);
    expect(await exists(prisma.loginAttempt, citadas.recente.login)).toBe(true);
    expect(await exists(prisma.suspiciousActivityLog, citadas.suspeita.alerta)).toBe(true);
    expect(await exists(prisma.loginAttempt, citadas.suspeita.login)).toBe(true);
    // As não citadas saíram mesmo assim (era isto que falhava antes).
    expect(await exists(prisma.loginAttempt, ids.login.old)).toBe(false);
  });

  it('password_reset_attempt: remove > 730d, mantém recente', async () => {
    expect(await exists(prisma.passwordResetAttempt, ids.reset.old)).toBe(false);
    expect(await exists(prisma.passwordResetAttempt, ids.reset.recent)).toBe(true);
  });

  it('admin_action_log: retenção de 730d — remove > 730d, mantém 100d e recente', async () => {
    expect(await exists(prisma.adminActionLog, ids.admin.old)).toBe(false);
    expect(await exists(prisma.adminActionLog, ids.admin.mid)).toBe(true);
    expect(await exists(prisma.adminActionLog, ids.admin.recent)).toBe(true);
  });

  it('ip_block: remove expirado, mantém ativo e o desbloqueado manualmente', async () => {
    expect(await exists(prisma.ipBlock, ids.ipBlock.expired)).toBe(false);
    expect(await exists(prisma.ipBlock, ids.ipBlock.expiredUnblocked)).toBe(true);
    expect(await exists(prisma.ipBlock, ids.ipBlock.active)).toBe(true);
  });

  it('loga o total de linhas podadas', () => {
    const line = logLines.find((s) => s.includes('pruned'));
    expect(line).toBeDefined();
    expect(line).toContain(`older than ${LOG_DAYS}d`);
  });
});

describe('SecurityLogCleanupService — resiliência e ciclo de vida', () => {
  it('uma poda que falha não impede as outras (Promise.allSettled)', async () => {
    jest.spyOn(console, 'log').mockImplementation(() => {});
    const errSpy = jest.spyOn(console, 'error').mockImplementation(() => {});
    const boom = jest.spyOn(prisma.loginAttempt, 'deleteMany').mockRejectedValueOnce(new Error('boom') as never);
    const others = jest.spyOn(prisma.twoFactorAttempt, 'deleteMany');

    await expect(new SecurityLogCleanupService().cleanup()).resolves.toBeUndefined();
    expect(others).toHaveBeenCalled();
    expect(errSpy.mock.calls.some(c => String(c[0]).includes('prune failed'))).toBe(true);

    boom.mockRestore(); others.mockRestore(); jest.restoreAllMocks();
  });

  it('start() roda cleanup imediatamente e agenda; stop() limpa o intervalo; start duplo avisa', async () => {
    jest.useFakeTimers();
    jest.spyOn(console, 'log').mockImplementation(() => {});
    const warnSpy = jest.spyOn(console, 'warn').mockImplementation(() => {});
    const svc = new SecurityLogCleanupService(1000);
    const cleanupSpy = jest.spyOn(svc, 'cleanup').mockResolvedValue(undefined as never);

    svc.start();
    expect(cleanupSpy).toHaveBeenCalledTimes(1);
    svc.start();
    expect(warnSpy).toHaveBeenCalledWith(expect.stringContaining('already running'));

    jest.advanceTimersByTime(2500);
    expect(cleanupSpy).toHaveBeenCalledTimes(3);

    svc.stop();
    jest.advanceTimersByTime(5000);
    expect(cleanupSpy).toHaveBeenCalledTimes(3);

    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  it('retenção configurável via env (SECURITY_LOG_RETENTION_DAYS)', () => {
    const prev = process.env.SECURITY_LOG_RETENTION_DAYS;
    process.env.SECURITY_LOG_RETENTION_DAYS = '30';
    expect((new SecurityLogCleanupService() as any).logRetentionDays).toBe(30);
    process.env.SECURITY_LOG_RETENTION_DAYS = 'abc';
    expect((new SecurityLogCleanupService() as any).logRetentionDays).toBe(730);
    if (prev === undefined) delete process.env.SECURITY_LOG_RETENTION_DAYS; else process.env.SECURITY_LOG_RETENTION_DAYS = prev;
  });
});
