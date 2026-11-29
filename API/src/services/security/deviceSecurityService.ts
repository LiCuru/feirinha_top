import { prisma } from '../../prismaClient';
import { motivoBloqueio, motivoManual, resumoDoMotivo, REGRAS, type MotivoBloqueio } from './motivoBloqueio';

// ─── Forbidden devices ────────────────────────────────────────────────────────

export interface ForbidDeviceInput {
  usuarioId: string;
  deviceDetailId: string;
  forbiddenBy?: string | null;
  /** D110: por que o aparelho foi proibido — o motivo pronto, ou o texto de quem proibiu. */
  motivo?: MotivoBloqueio | string | null;
}

export interface GlobalForbidDeviceInput {
  deviceDetailId: string;
  forbiddenBy?: string | null;
  /** D110: por que o aparelho foi proibido — o motivo pronto, ou o texto de quem proibiu. */
  motivo?: MotivoBloqueio | string | null;
}

export interface GlobalUnforbidDeviceInput {
  deviceDetailId: string;
  unforbiddenBy: string;
}

export interface UnforbidDeviceInput {
  usuarioId: string;
  deviceDetailId: string;
  unforbiddenBy: string;
}

// ─── Suspicious Activity ──────────────────────────────────────────────────────

/**
 * At least one of the optional FK fields must be provided so the record is
 * meaningful for auditing (it must be linked to a concrete security event).
 */
export interface SuspiciousActivityInput {
  deviceDetailId: string;
  sessaoId?: string | null;
  loginAttemptId?: string | null;
  twoFactorAttemptId?: string | null;
  passwordResetAttemptId?: string | null;
  forbiddenUserActivityLogId?: string | null;
  riskScore?: number | null;
  reason?: string | null;
  autoActionTaken?: string | null;
  /** Snapshot do detector (ex.: sessões simultâneas) — vai para o modal do alerta. */
  details?: unknown;
  reviewedBy?: string | null;
  reviewedAt?: Date | null;
}

/**
 * D110: toda proibição grava o porquê. Quem chama passa o motivo pronto
 * (MotivoBloqueio) ou um texto; sem nada, fica registrado que foi uma decisão
 * manual sem motivo escrito — nunca em branco.
 */
function motivoParaGravar(motivo: MotivoBloqueio | string | null | undefined, por: string | null | undefined, oQue: string) {
  const m = motivo && typeof motivo === 'object'
    ? motivo
    : por
      ? motivoManual(motivo, oQue)
      : motivoBloqueio({ regra: REGRAS.deteccao_de_ameaca, descricao: `${oQue} pelo sistema${typeof motivo === 'string' && motivo ? `: ${motivo}` : ', sem detalhe registrado por quem chamou'}`, decididoPor: 'sistema' });
  return { reason: resumoDoMotivo(m), detalhes: m as any };
}

export class DeviceSecurityService {
  // ─── Forbidden devices ──────────────────────────────────────────────────────

  /**
   * Forbid a device for a specific user.
   * Always creates a new record — duplicates are allowed to preserve the full
   * history alongside soft-deleted entries.
   */
  static async forbidDevice(input: ForbidDeviceInput) {
    return await prisma.usuarioForbiddenDevice.create({
      data: {
        usuario_id:       input.usuarioId,
        device_detail_id: input.deviceDetailId,
        forbidden_by:     input.forbiddenBy ?? null,
        ...motivoParaGravar(input.motivo, input.forbiddenBy, 'Aparelho proibido nesta conta'),
      },
    });
  }

  /**
   * Globally forbid a device (affects ALL users).
   * Creates a new history record in forbidden_device.
   */
  static async globalForbidDevice(input: GlobalForbidDeviceInput) {
    return await prisma.forbiddenDevice.create({
      data: {
        device_detail_id: input.deviceDetailId,
        forbidden_by:     input.forbiddenBy ?? null,
        ...motivoParaGravar(input.motivo, input.forbiddenBy, 'Aparelho proibido para todas as contas'),
      },
    });
  }

  /**
   * Soft-unforbid a globally forbidden device.
   * Marks all active global forbidden records as unforbidden.
   */
  static async globalUnforbidDevice(input: GlobalUnforbidDeviceInput): Promise<number> {
    const result = await prisma.forbiddenDevice.updateMany({
      where: { device_detail_id: input.deviceDetailId, unforbidden: false },
      data: {
        unforbidden:    true,
        unforbidden_at: new Date(),
        unforbidden_by: input.unforbiddenBy,
      },
    });
    return result.count;
  }

  /**
   * Quantas CONTAS usaram este identificador de aparelho (sessões dos últimos
   * 90 dias), sem contar `excetoUsuarioId`.
   *
   * O identificador descreve o tipo de aparelho (navegador, sistema, tela),
   * não o exemplar: duas pessoas com o mesmo modelo de celular e o mesmo
   * navegador caem no mesmo. Proibir o identificador para todo mundo barra
   * todas elas — quem proíbe precisa saber quantas são antes.
   */
  static async contasQueUsam(deviceDetailId: string, excetoUsuarioId?: string | null): Promise<number> {
    const desde = new Date(Date.now() - 90 * 24 * 3600_000);
    const contas = await prisma.sessao.findMany({
      where: {
        device_detail_id: deviceDetailId,
        created_at: { gte: desde },
        ...(excetoUsuarioId ? { usuario_id: { not: excetoUsuarioId } } : {}),
      },
      select: { usuario_id: true },
      distinct: ['usuario_id'],
    });
    return contas.length;
  }

  /**
   * O identificador é usado por MAIS de uma conta? Então ele não aponta para
   * um aparelho, e sim para um tipo de aparelho que várias pessoas têm: o que
   * for contado ou punido "por aparelho" cairia sobre todas elas. As regras
   * por aparelho (limite de tentativas, detecção de ataque por aparelho)
   * perguntam isto antes de agir. Guardado por um minuto, porque é
   * perguntado a cada requisição; nos testes, sem memória.
   */
  private static compartilhadoMemoria = new Map<string, { em: number; valor: boolean }>();
  static async identificadorCompartilhado(deviceDetailId: string | null | undefined): Promise<boolean> {
    if (!deviceDetailId) return false;
    const ttl = process.env.NODE_ENV === 'test' ? 0 : 60_000;
    const m = this.compartilhadoMemoria.get(deviceDetailId);
    if (m && Date.now() - m.em < ttl) return m.valor;
    const valor = (await this.contasQueUsam(deviceDetailId)) > 1;
    if (ttl > 0) {
      if (this.compartilhadoMemoria.size > 5000) this.compartilhadoMemoria.clear();
      this.compartilhadoMemoria.set(deviceDetailId, { em: Date.now(), valor });
    }
    return valor;
  }

  /**
   * Check whether a device is globally forbidden (has any active forbidden_device record).
   */
  static async isDeviceGloballyForbidden(deviceDetailId: string): Promise<boolean> {
    const record = await prisma.forbiddenDevice.findFirst({
      where: { device_detail_id: deviceDetailId, unforbidden: false },
    });
    return record !== null;
  }

  /**
   * Soft-delete a forbidden-device entry: marks it as unforbidden and records who did it.
   * No-op if the device is not actively forbidden for this user.
   */
  static async unforbidDevice(input: UnforbidDeviceInput): Promise<void> {
    await prisma.usuarioForbiddenDevice.updateMany({
      where: {
        usuario_id: input.usuarioId,
        device_detail_id: input.deviceDetailId,
        unforbidden: false,
      },
      data: {
        unforbidden: true,
        unforbidden_by: input.unforbiddenBy,
      },
    });
  }

  /**
   * Check whether a device is actively forbidden for a specific user
   * (ignores soft-deleted entries).
   */
  static async isDeviceForbidden(
    usuarioId: string,
    deviceDetailId: string
  ): Promise<boolean> {
    const record = await prisma.usuarioForbiddenDevice.findFirst({
      where: {
        usuario_id: usuarioId,
        device_detail_id: deviceDetailId,
        unforbidden: false,
      },
    });

    return record !== null;
  }

  /**
   * Get all actively forbidden devices for a user, including device details.
   */
  static async getForbiddenDevicesByUser(usuarioId: string) {
    return await prisma.usuarioForbiddenDevice.findMany({
      where: { usuario_id: usuarioId, unforbidden: false },
      include: { device_detail: true },
      orderBy: { timestamp: 'desc' },
    });
  }

  /**
   * Get all users who have actively forbidden a given device.
   */
  static async getUsersWhoForbiddenDevice(deviceDetailId: string) {
    return await prisma.usuarioForbiddenDevice.findMany({
      where: { device_detail_id: deviceDetailId, unforbidden: false },
      include: {
        usuario: {
          select: {
            id: true,
            email: true,
            usuario_nomes: {
              orderBy: { timestamp: 'desc' },
              take: 1,
              select: { nome: true },
            },
          },
        },
      },
      orderBy: { timestamp: 'desc' },
    });
  }

  /**
   * Soft-delete all active forbidden-device entries for a device across all users.
   * Returns the number of updated records.
   */
  static async unforbidDeviceForAllUsers(
    deviceDetailId: string,
    unforbiddenBy: string
  ): Promise<number> {
    const result = await prisma.usuarioForbiddenDevice.updateMany({
      where: { device_detail_id: deviceDetailId, unforbidden: false },
      data: { unforbidden: true, unforbidden_by: unforbiddenBy },
    });

    return result.count;
  }

  // ─── Suspicious Device Activity ─────────────────────────────────────────────

  /**
   * Record a suspicious device activity event linked to one or more security
   * event FKs (session, login attempt, 2FA attempt, password reset attempt,
   * or a forbidden activity log entry).
   * 
   * If autoActionTaken is specified and executeAction is true, the action will
   * be executed immediately and logged to user_activity_log.
   */
  static async recordSuspiciousActivity(
    input: SuspiciousActivityInput,
    options: { executeAction?: boolean; ipAddress?: string; usuarioId?: string } = {}
  ) {
    const hasAtLeastOneLink =
      input.sessaoId ||
      input.loginAttemptId ||
      input.twoFactorAttemptId ||
      input.passwordResetAttemptId ||
      input.forbiddenUserActivityLogId;

    if (!hasAtLeastOneLink) {
      throw new Error(
        'At least one of sessaoId, loginAttemptId, twoFactorAttemptId, ' +
        'passwordResetAttemptId, or forbiddenUserActivityLogId must be provided'
      );
    }

    const activity = await prisma.suspiciousActivityLog.create({
      data: {
        device_detail_id:               input.deviceDetailId,
        sessao_id:                       input.sessaoId ?? null,
        login_attempt_id:                input.loginAttemptId ?? null,
        two_factor_attempt_id:           input.twoFactorAttemptId ?? null,
        password_reset_attempt_id:       input.passwordResetAttemptId ?? null,
        forbidden_user_activity_log_id:  input.forbiddenUserActivityLogId ?? null,
        risk_score:                      input.riskScore ?? null,
        reason:                          input.reason ?? null,
        auto_action_taken:               input.autoActionTaken ?? null,
        details:                         (input.details ?? undefined) as any,
        reviewed_by:                     input.reviewedBy ?? null,
        reviewed_at:                     input.reviewedAt ?? null,
      },
    });

    // Execute auto-action if requested and action is specified
    if (options.executeAction && input.autoActionTaken && input.autoActionTaken !== 'none') {
      try {
        const { SuspiciousActivityAutoActionService } = await import('./suspiciousActivityAutoActionService');
        
        await SuspiciousActivityAutoActionService.executeAutoAction({
          suspiciousActivityId: activity.id,
          deviceDetailId: input.deviceDetailId,
          usuarioId: options.usuarioId || null,
          ipAddress: options.ipAddress || null,
          riskScore: input.riskScore || 0,
          reason: input.reason || 'unknown',
          action: input.autoActionTaken as any,
          sessaoId: input.sessaoId,
          loginAttemptId: input.loginAttemptId,
          twoFactorAttemptId: input.twoFactorAttemptId,
          passwordResetAttemptId: input.passwordResetAttemptId,
        });
      } catch (error: any) {
        console.error('[DeviceSecurityService] Failed to execute auto-action:', error.message);
        // Don't throw - recording the activity is more important than executing the action
      }
    }

    return activity;
  }

  /**
   * Get all suspicious activity records for a device, newest first.
   * Includes the linked security event rows (session, login attempt, 2FA attempt,
   * password reset attempt, and forbidden activity log) so callers get full context
   * without extra queries.
   */
  static async getSuspiciousActivitiesByDevice(
    deviceDetailId: string,
    limit: number = 50,
    offset: number = 0
  ) {
    return await prisma.suspiciousActivityLog.findMany({
      where: { device_detail_id: deviceDetailId },
      orderBy: { created_at: 'desc' },
      take: limit,
      skip: offset,
      include: {
        device_detail: true,
        sessao: {
          select: {
            id: true,
            usuario_id: true,
            ip_address: true,
            device_type: true,
            revoked: true,
            revoked_reason: true,
            revoked_at: true,
            created_at: true,
          },
        },
        login_attempt: {
          select: {
            id: true,
            usuario_id: true,
            email: true,
            success: true,
            failure_reason: true,
            attempt_time: true,
          },
        },
        two_factor_attempt: {
          select: {
            id: true,
            usuario_id: true,
            attempt_type: true,
            success: true,
            failure_reason: true,
            created_at: true,
          },
        },
        password_reset_attempt: {
          select: {
            id: true,
            usuario_id: true,
            email: true,
            success: true,
            failure_reason: true,
            attempted_at: true,
          },
        },
        forbidden_activity_log: {
          select: {
            id: true,
            usuario_id: true,
            http_method: true,
            endpoint: true,
            status_code: true,
            ip_address: true,
            timestamp: true,
          },
        },
      },
    });
  }

  /**
   * Get suspicious activity records linked to a specific session.
   */
  static async getSuspiciousActivitiesBySessao(sessaoId: string) {
    return await prisma.suspiciousActivityLog.findMany({
      where: { sessao_id: sessaoId },
      orderBy: { created_at: 'desc' },
      include: { device_detail: true },
    });
  }

  /**
   * Get suspicious activity records linked to a specific login attempt.
   */
  static async getSuspiciousActivitiesByLoginAttempt(loginAttemptId: string) {
    return await prisma.suspiciousActivityLog.findMany({
      where: { login_attempt_id: loginAttemptId },
      orderBy: { created_at: 'desc' },
      include: { device_detail: true },
    });
  }

  /**
   * Get the total count of suspicious events flagged for a device.
   */
  static async getDeviceSuspiciousEventCount(deviceDetailId: string): Promise<number> {
    return await prisma.suspiciousActivityLog.count({
      where: { device_detail_id: deviceDetailId },
    });
  }

  /**
   * Delete suspicious activity records older than a given number of days.
   * Returns the count of deleted records.
   */
  static async cleanupOldSuspiciousActivity(daysToKeep: number = 90): Promise<number> {
    const cutoff = new Date(Date.now() - daysToKeep * 24 * 60 * 60 * 1000);

    const result = await prisma.suspiciousActivityLog.deleteMany({
      where: { created_at: { lt: cutoff } },
    });

    return result.count;
  }
}

export default DeviceSecurityService;
