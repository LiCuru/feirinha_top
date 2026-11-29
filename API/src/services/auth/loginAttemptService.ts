import { prisma } from '../../prismaClient';
import { ActivityLogService } from '../security/activityLogService';
import { faixaEstreita } from '../../utils/faixaDeRede';
import { AparelhoConhecidoService } from './aparelhoConhecidoService';
import { motivoBloqueio, resumoDoMotivo, REGRAS, type MotivoBloqueio } from '../security/motivoBloqueio';

export interface LoginAttemptData {
  usuario_id?: string | null;
  email: string;
  success: boolean;
  failure_reason?: string;
  device_detail_id?: string;
  /**
   * De que IP veio a tentativa (2026-11-28). Fica gravado com a faixa de rede:
   * as regras por aparelho contam por aparelho + faixa quando o identificador
   * é usado por várias contas. Sem ele, vale o de `logContext`.
   */
  ip_address?: string | null;
  /**
   * O código de aparelho conhecido que o navegador apresentou (D109), se
   * apresentou. Só vale se for conhecido DESTA conta; a tentativa fica
   * marcada com ele, e é isso que separa os dois contadores de erros.
   */
  aparelho_token?: string | null;
  /** Porta de origem do IPv4 (getClientPort). Só registro. */
  porta_origem?: number | null;
  /** When provided, a user_activity_log row is written for security audit. */
  logContext?: {
    ipAddress?: string | null;
    endpoint?: string;
    deviceDetailId?: string | null;
  };
}

export interface LoginAttemptResult {
  id: string;
  usuario_id: string | null;
  email: string | null;
  success: boolean;
  attempt_time: Date;
  failure_reason: string | null;
  device_detail_id: string | null;
}

export class LoginAttemptService {
  /**
   * Per-account throttling policy: LOCKOUT_THRESHOLD failed attempts within
   * LOCKOUT_WINDOW_MINUTES locks the account for LOCKOUT_DURATION_MINUTES.
   * Applied by UserService.login (password) and verifyLogin2FA (OTP/backup code).
   * Window == duration so a naturally expired lockout starts with a clean counter.
   */
  static readonly LOCKOUT_THRESHOLD = 5;
  static readonly LOCKOUT_WINDOW_MINUTES = 15;
  static readonly LOCKOUT_DURATION_MINUTES = 15;
  /** `usuario_lockout.reason` do bloqueio automático por senhas erradas. */
  static readonly MOTIVO_POR_TENTATIVAS = 'too_many_failed_attempts';

  /**
   * Record a login attempt and return the created record with ID
   * The ID can be used to link to sessao_detail for audit trail
   */
  static async recordLoginAttempt(data: LoginAttemptData): Promise<LoginAttemptResult> {
    const ip = (data.ip_address ?? data.logContext?.ipAddress ?? '').trim() || null;
    const conhecido = await AparelhoConhecidoService.validar(data.usuario_id, data.aparelho_token);
    const attempt = await prisma.loginAttempt.create({
      data: {
        aparelho_conhecido_id: conhecido?.id ?? null,
        porta_origem: data.porta_origem ?? null,
        ip_address: ip ? ip.slice(0, 45) : null,
        ip_faixa: ip ? faixaEstreita(ip).slice(0, 45) : null,
        usuario_id: data.usuario_id,
        email: data.email,
        success: data.success,
        failure_reason: data.failure_reason,
        device_detail_id: data.device_detail_id
      }
    });

    // Write to user_activity_log for failed attempts when we have a user id.
    // Successful logins are logged separately by the controller after the session is created.
    if (!data.success && data.usuario_id && data.logContext) {
      ActivityLogService.logActivity({
        usuarioId:      data.usuario_id,
        deviceDetailId: data.logContext.deviceDetailId ?? data.device_detail_id ?? null,
        ipAddress:      data.logContext.ipAddress ?? null,
        portaOrigem:    data.porta_origem ?? null,
        httpMethod:     'POST',
        endpoint:       data.logContext.endpoint ?? '/auth/login',
        statusCode:     401,
        touchedTables:  [{ tableName: 'login_attempt', rowId: attempt.id, operation: 'create' }],
      }).catch(() => { /* non-fatal */ });
    }

    return attempt;
  }

  /**
   * Erros recentes da conta. São DOIS contadores (D109): o dos navegadores
   * desconhecidos (`aparelhoConhecidoId` ausente — o padrão) e o de cada
   * aparelho conhecido. Os erros de um não enchem o outro: é o que impede
   * quem só sabe o e-mail de trancar a dona, e um código roubado de tentar
   * sem limite.
   */
  static async getFailedAttemptCount(
    userId: string,
    timeWindowMinutes: number = 15,
    aparelhoConhecidoId: string | null = null
  ): Promise<number> {
    const cutoffTime = new Date(Date.now() - timeWindowMinutes * 60 * 1000);

    const count = await prisma.loginAttempt.count({
      where: {
        usuario_id: userId,
        aparelho_conhecido_id: aparelhoConhecidoId,
        success: false,
        attempt_time: {
          gte: cutoffTime
        },
        // Attempts refused because the account was already locked must not
        // count toward re-locking it the moment the lockout expires.
        OR: [
          { failure_reason: null },
          { failure_reason: { not: 'account_locked' } }
        ]
      }
    });

    return count;
  }

  static async getRecentAttempts(userId: string, limit: number = 10) {
    return await prisma.loginAttempt.findMany({
      where: { usuario_id: userId },
      orderBy: { attempt_time: 'desc' },
      take: limit
    });
  }

  /**
   * A conta está bloqueada PARA QUEM ESTÁ PEDINDO? (D109)
   *
   * Sem código de aparelho conhecido: qualquer bloqueio ativo vale, como
   * sempre. Com um código conhecido desta conta: o bloqueio automático por
   * senhas erradas não vale para ele — vale o bloqueio do próprio código, se
   * houver, e os bloqueios de administradora ou da detecção de ameaças, que
   * são para todo mundo.
   */
  static async checkLockoutStatus(userId: string, aparelhoToken?: string | null) {
    const conhecido = await AparelhoConhecidoService.validar(userId, aparelhoToken);
    if (conhecido?.bloqueado_ate && conhecido.bloqueado_ate > new Date()) {
      return { isLocked: true, lockoutUntil: conhecido.bloqueado_ate };
    }
    const activeLockout = await prisma.usuarioLockout.findFirst({
      where: {
        usuario_id: userId,
        locked_until: {
          gt: new Date()
        },
        ...(conhecido
          ? { OR: [{ reason: null }, { reason: { not: LoginAttemptService.MOTIVO_POR_TENTATIVAS } }] }
          : {}),
      },
      orderBy: { locked_at: 'desc' }
    });

    if (activeLockout) {
      return {
        isLocked: true,
        lockoutUntil: activeLockout.locked_until
      };
    }

    return { isLocked: false };
  }

  /**
   * O que foi contado para um bloqueio por senhas erradas (D110): quantas
   * tentativas, em quanto tempo, de quantos endereços e aparelhos, e quais
   * foram — para quem for conferir depois. `aparelhoConhecidoId` escolhe o
   * contador (null = navegadores desconhecidos).
   */
  private static async motivoPorTentativas(
    userId: string,
    aparelhoConhecidoId: string | null,
    durationMinutes: number,
    ultimoIp?: string | null,
  ): Promise<MotivoBloqueio> {
    const desde = new Date(Date.now() - this.LOCKOUT_WINDOW_MINUTES * 60 * 1000);
    const tentativas = await prisma.loginAttempt.findMany({
      where: {
        usuario_id: userId, aparelho_conhecido_id: aparelhoConhecidoId, success: false, attempt_time: { gte: desde },
        OR: [{ failure_reason: null }, { failure_reason: { not: 'account_locked' } }],
      },
      orderBy: { attempt_time: 'desc' },
      take: 50,
      select: { id: true, ip_address: true, ip_faixa: true, device_detail_id: true, failure_reason: true, attempt_time: true },
    });
    const distintos = (v: (string | null)[]) => [...new Set(v.filter((x): x is string => !!x))];
    const ips = distintos(tentativas.map((t) => t.ip_address));
    const conhecido = aparelhoConhecidoId !== null;
    return motivoBloqueio({
      regra: conhecido ? REGRAS.senhas_erradas_no_aparelho_conhecido : REGRAS.senhas_erradas,
      descricao: conhecido
        ? `${tentativas.length} senhas ou códigos errados em ${this.LOCKOUT_WINDOW_MINUTES} minutos vindos de um navegador conhecido da conta (limite: ${this.LOCKOUT_THRESHOLD}). Só este navegador fica travado, por ${durationMinutes} minutos.`
        : `${tentativas.length} senhas ou códigos errados em ${this.LOCKOUT_WINDOW_MINUTES} minutos vindos de navegadores desconhecidos (limite: ${this.LOCKOUT_THRESHOLD}), de ${ips.length} endereço(s). A conta fica bloqueada para navegadores desconhecidos por ${durationMinutes} minutos; os conhecidos continuam entrando.`,
      decididoPor: 'sistema',
      numeros: {
        tentativas: tentativas.length, limite: this.LOCKOUT_THRESHOLD, janela_minutos: this.LOCKOUT_WINDOW_MINUTES,
        duracao_minutos: durationMinutes,
        ips_distintos: ips.length, ips: ips.slice(0, 10),
        faixas_de_rede: distintos(tentativas.map((t) => t.ip_faixa)).slice(0, 10),
        aparelhos_distintos: distintos(tentativas.map((t) => t.device_detail_id)).length,
        motivos_das_falhas: distintos(tentativas.map((t) => t.failure_reason)),
        primeira_tentativa: tentativas[tentativas.length - 1]?.attempt_time,
        ultima_tentativa: tentativas[0]?.attempt_time,
        ip_da_ultima: ultimoIp ?? tentativas[0]?.ip_address,
      },
      provas: {
        login_attempt_ids: tentativas.slice(0, 20).map((t) => t.id),
        aparelho_conhecido_id: aparelhoConhecidoId,
      },
    });
  }

  static async lockAccount(
    userId: string,
    durationMinutes: number,
    deviceDetailId?: string,
    logContext?: { ipAddress?: string | null; endpoint?: string },
    reason?: string,
    detalhes?: MotivoBloqueio
  ) {
    const lockoutUntil = new Date(Date.now() + durationMinutes * 60 * 1000);

    const lockout = await prisma.usuarioLockout.create({
      data: {
        usuario_id: userId,
        locked_until: lockoutUntil,
        device_detail_id: deviceDetailId,
        reason: reason ?? null,
        detalhes: (detalhes as any) ?? undefined,
      }
    });

    if (logContext) {
      ActivityLogService.logActivity({
        usuarioId:      userId,
        deviceDetailId: deviceDetailId ?? null,
        ipAddress:      logContext.ipAddress ?? null,
        httpMethod:     'POST',
        endpoint:       logContext.endpoint ?? '/auth/login',
        statusCode:     429,
        touchedTables:  [{ tableName: 'usuario_lockout', rowId: lockout.id, operation: 'create' }],
      }).catch(() => { /* non-fatal */ });
    }

    return lockout;
  }

  static async unlockAccount(userId: string, unlockedBy?: string) {
    const now = new Date();
    await prisma.usuarioLockout.updateMany({
      where: { usuario_id: userId, locked_until: { gt: now } },
      data: {
        locked_until: now,
        unlocked_at: now,
        ...(unlockedBy ? { unlocked_by: unlockedBy } : {}),
      },
    });
  }

  static async shouldLockAccount(
    userId: string,
    threshold: number = 5,
    timeWindowMinutes: number = 15
  ): Promise<{ shouldLock: boolean; failedAttempts: number }> {
    const lockoutStatus = await this.checkLockoutStatus(userId);
    
    if (lockoutStatus.isLocked) {
      return { shouldLock: false, failedAttempts: 0 };
    }

    const failedAttempts = await this.getFailedAttemptCount(userId, timeWindowMinutes);

    return {
      shouldLock: failedAttempts >= threshold,
      failedAttempts
    };
  }

  /**
   * After a failed attempt has been recorded, lock the account if the failure
   * count within the window reached the policy threshold.
   * Returns the lock state so callers can respond with 429.
   */
  static async lockIfThresholdReached(
    userId: string,
    deviceDetailId?: string | null,
    logContext?: { ipAddress?: string | null; endpoint?: string },
    aparelhoToken?: string | null
  ): Promise<{ locked: boolean; lockedUntil?: Date }> {
    // Erro vindo de um aparelho conhecido: conta no contador DELE, e ao
    // chegar ao limite trava só ele. A conta segue aberta para os outros
    // aparelhos conhecidos, e o contador dos desconhecidos não se mexe.
    const conhecido = await AparelhoConhecidoService.validar(userId, aparelhoToken);
    if (conhecido) {
      if (conhecido.bloqueado_ate && conhecido.bloqueado_ate > new Date()) {
        return { locked: true, lockedUntil: conhecido.bloqueado_ate };
      }
      const erros = await this.getFailedAttemptCount(userId, this.LOCKOUT_WINDOW_MINUTES, conhecido.id);
      if (erros < this.LOCKOUT_THRESHOLD) return { locked: false };
      const motivo = await this.motivoPorTentativas(userId, conhecido.id, this.LOCKOUT_DURATION_MINUTES, logContext?.ipAddress);
      const ate = await AparelhoConhecidoService.bloquear(conhecido.id, this.LOCKOUT_DURATION_MINUTES, resumoDoMotivo(motivo), motivo);
      return { locked: true, lockedUntil: ate };
    }

    const { shouldLock } = await this.shouldLockAccount(
      userId,
      this.LOCKOUT_THRESHOLD,
      this.LOCKOUT_WINDOW_MINUTES
    );

    if (!shouldLock) return { locked: false };

    const lockout = await this.lockAccount(
      userId,
      this.LOCKOUT_DURATION_MINUTES,
      deviceDetailId ?? undefined,
      logContext,
      // `reason` continua sendo o código fixo: é por ele que o resto do
      // sistema reconhece este tipo de bloqueio. O porquê completo vai em
      // `detalhes`.
      this.MOTIVO_POR_TENTATIVAS,
      await this.motivoPorTentativas(userId, null, this.LOCKOUT_DURATION_MINUTES, logContext?.ipAddress)
    );

    return { locked: true, lockedUntil: lockout.locked_until };
  }

  /** Seconds until a lockout expires — for Retry-After style responses. */
  static secondsUntil(date: Date): number {
    return Math.max(1, Math.ceil((date.getTime() - Date.now()) / 1000));
  }

}
