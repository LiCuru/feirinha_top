import { BLOQUEIO_PERMANENTE } from '../auth/bloqueioPermanente';
import { prisma } from '../../prismaClient';
import { motivoParaTela } from './motivoBloqueio';
import { Prisma } from '@prisma/client';
import { getTwoFactorEnabled } from '../auth/twoFactorHistoryService';
import { SecurityAlertService } from './securityAlertService';
import { whereSessaoAtiva } from '../auth/sessaoAtiva';

// ─── Shared types ─────────────────────────────────────────────────────────────

export interface DashboardTimeRange {
  days?: number;
  startDate?: Date;
  endDate?: Date;
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * O filtro "usuário" dos painéis aceita o id ou o e-mail (as sugestões
 * devolvem e-mails, e a pessoa pode digitar só um pedaço). Sem isso o texto
 * ia direto numa coluna uuid e o Prisma estourava (P2023 → 500).
 */
async function usuarioIdsDoFiltro(valor: string): Promise<string[]> {
  const v = valor.trim();
  if (UUID_RE.test(v)) return [v];
  const rows = await prisma.usuario.findMany({
    where: { email: { contains: v, mode: 'insensitive' } },
    select: { id: true },
    take: 200,
  });
  return rows.map(r => r.id);
}

function resolveRange(range: DashboardTimeRange = {}): { start: Date; end: Date } {
  const end = range.endDate ?? new Date();
  const start =
    range.startDate ??
    new Date(end.getTime() - (range.days ?? 30) * 24 * 60 * 60 * 1000);
  return { start, end };
}

// ─── Sensitive-column redaction (BE-01/BE-02) ─────────────────────────────────
// Deny-by-default: any column whose name matches a sensitive pattern is hidden
// on EVERY table, so a newly added secret column is safe before anyone lists it.
// The per-table map below is an explicit belt-and-suspenders list for columns
// whose names don't obviously read as secret.
// 2026-10-06: entram também documento/CNPJ, telefone, chave e conta de
// recebimento, corpo de mensagem de chat e as chaves de push — o visualizador
// de registros serve para auditar O QUE foi tocado, não para ler o conteúdo
// pessoal de qualquer tabela catalogada com o grant de leitura.
const SENSITIVE_COLUMN_PATTERN =
  /(^|_)(senha|password|secret|token|hash|backup_?codes?|recovery|otp|cpf|cnpj|documento|pix|whatsapp|telefone|corpo|p256dh|auth)(_|$)/i;

const EXPLICIT_HIDDEN_COLUMNS: Record<string, string[]> = {
  usuario: [
    'two_factor_secret',
    'two_factor_backup_codes',
    'two_factor_used_backup_codes',
    'two_factor_recovery_token',
    'two_factor_recovery_expires',
    'cpf',
    'pix_key',
    'pix_key_type',
  ],
  // Column names corrected against prisma/schema.prisma.
  usuario_password:       ['senha_hash'],
  password_reset_token:   ['token'],
  sessao:                 ['token'],
  two_factor_email_otp:   ['code_hash'],
  two_factor_recovery:    ['token_hash'],
};

/** Columns of `tableName` that must never leave the server, given its real column set. */
function hiddenColumnsFor(tableName: string, allColumns: string[]): Set<string> {
  const hidden = new Set<string>(EXPLICIT_HIDDEN_COLUMNS[tableName] ?? []);
  for (const col of allColumns) {
    if (SENSITIVE_COLUMN_PATTERN.test(col)) hidden.add(col);
  }
  return hidden;
}

// Postgres identifiers we interpolate into raw SQL are validated against this
// before use. Names originate from information_schema / static maps, but this
// is cheap defence-in-depth against identifier injection (BE-14).
const SAFE_IDENTIFIER = /^[a-z_][a-z0-9_]*$/;
function assertSafeIdentifier(name: string): string {
  if (!SAFE_IDENTIFIER.test(name)) {
    throw new Error(`Unsafe SQL identifier rejected: ${name}`);
  }
  return name;
}

// ─── System-wide overview ─────────────────────────────────────────────────────

export interface SystemSecurityOverview {
  range: { start: Date; end: Date };

  accounts: {
    total: number;
    newInPeriod: number;
    banned: number;
    deleted: number;
    twoFactorEnabled: number;
    twoFactorEnabledPct: number;
  };

  sessions: {
    activeSessions: number;
    revokedInPeriod: number;
    revocationBreakdown: Record<string, number>;
    trustedDeviceSessions: number;
  };

  loginAttempts: {
    total: number;
    successful: number;
    failed: number;
    failureRate: number;
    failureBreakdown: Record<string, number>;
  };

  twoFactorAttempts: {
    total: number;
    successful: number;
    failed: number;
    failureRate: number;
    failureBreakdown: Record<string, number>;
  };

  passwordResets: {
    total: number;
    successful: number;
    failed: number;
    failureRate: number;
  };

  lockouts: {
    total: number;
    activeRightNow: number;
    uniqueUsers: number;
  };

  suspiciousActivity: {
    total: number;
    uniqueDevices: number;
    uniqueSessionsAffected: number;
  };

  forbiddenDevices: {
    totalActive: number;
    forbiddenInPeriod: number;
    unforbiddenInPeriod: number;
  };
}

// ─── Top-N risk users ─────────────────────────────────────────────────────────

export interface RiskUser {
  usuarioId: string;
  email: string;
  riskScore: number;
  failedLogins: number;
  lockouts: number;
  suspiciousDeviceEvents: number;
  revokedSessions: number;
  failedTwoFactor: number;
}

// ─── Login attempt timeline ───────────────────────────────────────────────────

export interface DailyLoginStats {
  date: string;
  successful: number;
  failed: number;
  total: number;
}

// ─── Suspicious activity timeline ────────────────────────────────────────────

export interface DailySuspiciousStats {
  date: string;
  count: number;
  uniqueDevices: number;
}

// ─── Recently revoked sessions ────────────────────────────────────────────────

export interface RevokedSessionEntry {
  sessionId: string;
  usuarioId: string;
  email: string;
  revokedAt: Date;
  revokedReason: string | null;
  ipAddress: string | null;
  deviceType: string | null;
}

// ─── Currently locked-out users ───────────────────────────────────────────────

export interface ActiveLockoutEntry {
  lockoutId: string;
  usuarioId: string;
  email: string;
  lockedAt: Date;
  lockedUntil: Date;
}

// ─── Forbidden device summary ─────────────────────────────────────────────────

/** Reembolso por fora contestado pelo comprador ("não recebi"). Só listagem
 *  — nenhuma ação automática; ver docs/REEMBOLSO_CONTESTACAO.md. */
/** Comprovante de Pix do comprador recusado pelo vendedor (D37). */
export interface ComprovanteRecusadoEntry {
  compraId: string;
  comprovanteId: string;
  recusadoEm: Date;
  motivo: string | null;
  nota: string | null;
  e2eId: string | null;
  /** Pedido ainda pendente sem comprovante novo depois da recusa. */
  aguardandoReenvio: boolean;
  statusPedido: string;
  comprador: { id: string; email: string };
  vendedor: { id: string; email: string } | null;
  grupoVendedorId: string | null;
  /** Recusas no período de cada lado — e de quantos VENDEDORES DISTINTOS o
   *  comprador já levou recusa (o sinal do comprovante reciclado). */
  recusasComprador: number;
  vendedoresDistintosComprador: number;
  recusasVendedor: number;
  /** D56: estado atual da conta do comprador — para a ação certa na linha. */
  /** Conta com bloqueio permanente (Segurança → Gerenciar Acessos). */
  compradorBloqueado: boolean;
}

export interface ReembolsoContestadoEntry {
  compraId: string;
  contestadoEm: Date;
  nota: string | null;
  comprovanteEm: Date | null;
  e2eId: string | null;
  /** A contestação ainda está aberta (não confirmada, comprovante não reenviado). */
  aberta: boolean;
  comprador: { id: string; email: string };
  vendedor: { id: string; email: string } | null;
  grupoVendedorId: string | null;
  /** Contestações nos últimos `dias` (todas as compras) de cada lado — o padrão
   *  é o sinal, não o caso isolado. */
  contestacoesComprador: number;
  contestacoesVendedor: number;
}

export interface ForbiddenDeviceEntry {
  entryId: string;
  usuarioId: string;
  email: string;
  deviceDetailId: string;
  fingerprintHash: string | null;
  userAgent: string | null;
  forbiddenAt: Date;
}

// ─── Per-user security profile ────────────────────────────────────────────────

export interface UserSecurityProfile {
  usuarioId: string;
  email: string;
  banned: boolean;
  deleted: boolean;
  twoFactorEnabled: boolean;
  activeSessions: number;
  revokedSessions: number;
  activeForbiddenDevices: number;
  stats: Awaited<ReturnType<typeof import('./activityLogService').ActivityLogService.getUserActivityStats>>;
}

// ─── Service ──────────────────────────────────────────────────────────────────

export class SecurityDashboardService {
  /**
   * System-wide security overview for the given time range.
   * Intended for admin dashboards — all users aggregated.
   */
  static async getSystemOverview(
    range: DashboardTimeRange = {}
  ): Promise<SystemSecurityOverview> {
    const { start, end } = resolveRange(range);

    const [
      totalAccounts,
      newAccounts,
      bannedAccounts,
      deletedAccounts,
      twoFactorEnabledCount,
      activeSessions,
      revokedSessions,
      trustedDeviceSessions,
      loginAttempts,
      twoFactorAttempts,
      passwordResets,
      lockoutsInPeriod,
      activeLockouts,
      uniqueLockedUsers,
      suspiciousEvents,
      activeForbidden,
      forbiddenInPeriod,
      unforbiddenInPeriod,
    ] = await Promise.all([
      prisma.usuario.count(),
      prisma.usuario.count({ where: { created_at: { gte: start, lte: end } } }),
      prisma.usuario.count({ where: { banned: true } }),
      prisma.usuario.count({ where: { deleted_at: { not: null } } }),
      prisma.$queryRaw<[{ count: bigint }]>`
        SELECT COUNT(DISTINCT u.id)::bigint AS count
        FROM usuario u
        WHERE EXISTS (
          SELECT 1 FROM usuario_two_factor_mobile_enabled
          WHERE usuario_id = u.id
          ORDER BY activated_at DESC NULLS LAST LIMIT 1
        ) OR EXISTS (
          SELECT 1 FROM usuario_two_factor_email_enabled
          WHERE usuario_id = u.id
          ORDER BY activated_at DESC NULLS LAST LIMIT 1
        )
      `.then(r => Number(r[0]?.count ?? 0)),

      prisma.sessao.count({ where: whereSessaoAtiva() }),
      // BE-11: aggregate in the DB instead of loading every row to count it.
      prisma.sessao.groupBy({
        by: ['revoked_reason'],
        where: { revoked: true, revoked_at: { gte: start, lte: end } },
        _count: { _all: true },
      }),
      prisma.sessao.count({
        where: whereSessaoAtiva({ trusted_device: true }),
      }),

      prisma.loginAttempt.groupBy({
        by: ['success', 'failure_reason'],
        where: { attempt_time: { gte: start, lte: end } },
        _count: { _all: true },
      }),
      prisma.twoFactorAttempt.groupBy({
        by: ['success', 'failure_reason'],
        where: { created_at: { gte: start, lte: end } },
        _count: { _all: true },
      }),
      prisma.passwordResetAttempt.groupBy({
        by: ['success'],
        where: { attempted_at: { gte: start, lte: end } },
        _count: { _all: true },
      }),

      prisma.usuarioLockout.count({ where: { locked_at: { gte: start, lte: end } } }),
      prisma.usuarioLockout.count({ where: { locked_until: { gt: new Date() } } }),
      prisma.usuarioLockout.findMany({
        where: { locked_at: { gte: start, lte: end } },
        select: { usuario_id: true },
        distinct: ['usuario_id'],
      }),

      prisma.$queryRaw<[{ total: bigint; devices: bigint; sessions: bigint }]>`
        SELECT COUNT(*)::bigint                          AS total,
               COUNT(DISTINCT device_detail_id)::bigint  AS devices,
               COUNT(DISTINCT sessao_id)::bigint         AS sessions
        FROM suspicious_activity_log
        WHERE created_at >= ${start} AND created_at <= ${end}
      `,

      prisma.usuarioForbiddenDevice.count({ where: { unforbidden: false } }),
      prisma.usuarioForbiddenDevice.count({
        where: { timestamp: { gte: start, lte: end } },
      }),
      prisma.usuarioForbiddenDevice.count({
        where: { unforbidden: true, timestamp: { gte: start, lte: end } },
      }),
    ]);

    const revocationBreakdown: Record<string, number> = {};
    for (const s of revokedSessions) {
      const key = s.revoked_reason ?? 'unknown';
      revocationBreakdown[key] = (revocationBreakdown[key] ?? 0) + s._count._all;
    }

    const loginFailureBreakdown: Record<string, number> = {};
    let loginSuccessful = 0;
    for (const g of loginAttempts) {
      if (g.success) {
        loginSuccessful += g._count._all;
      } else {
        const key = g.failure_reason ?? 'unknown';
        loginFailureBreakdown[key] = (loginFailureBreakdown[key] ?? 0) + g._count._all;
      }
    }

    const tfaFailureBreakdown: Record<string, number> = {};
    let tfaSuccessful = 0;
    for (const g of twoFactorAttempts) {
      if (g.success) {
        tfaSuccessful += g._count._all;
      } else {
        const key = g.failure_reason ?? 'unknown';
        tfaFailureBreakdown[key] = (tfaFailureBreakdown[key] ?? 0) + g._count._all;
      }
    }

    const prSuccessful = passwordResets
      .filter(g => g.success)
      .reduce((sum, g) => sum + g._count._all, 0);

    const uniqueSuspiciousDevices  = Number(suspiciousEvents[0]?.devices  ?? 0);
    const uniqueSuspiciousSessions = Number(suspiciousEvents[0]?.sessions ?? 0);

    // Totals derived from the grouped aggregates (BE-11).
    const sum = <T,>(arr: T[], f: (t: T) => number) => arr.reduce((s, x) => s + f(x), 0);
    const revokedTotal = sum(revokedSessions, s => s._count._all);
    const loginTotal   = sum(loginAttempts,   g => g._count._all);
    const tfaTotal     = sum(twoFactorAttempts, g => g._count._all);
    const prTotal      = sum(passwordResets,  g => g._count._all);
    const suspiciousTotal = Number(suspiciousEvents[0]?.total ?? 0);

    return {
      range: { start, end },

      accounts: {
        total: totalAccounts,
        newInPeriod: newAccounts,
        banned: bannedAccounts,
        deleted: deletedAccounts,
        twoFactorEnabled: twoFactorEnabledCount,
        twoFactorEnabledPct:
          totalAccounts > 0
            ? Math.round((twoFactorEnabledCount / totalAccounts) * 100 * 10) / 10
            : 0,
      },

      sessions: {
        activeSessions,
        revokedInPeriod: revokedTotal,
        revocationBreakdown,
        trustedDeviceSessions,
      },

      loginAttempts: {
        total: loginTotal,
        successful: loginSuccessful,
        failed: loginTotal - loginSuccessful,
        failureRate:
          loginTotal > 0
            ? Math.round(((loginTotal - loginSuccessful) / loginTotal) * 100 * 10) / 10
            : 0,
        failureBreakdown: loginFailureBreakdown,
      },

      twoFactorAttempts: {
        total: tfaTotal,
        successful: tfaSuccessful,
        failed: tfaTotal - tfaSuccessful,
        failureRate:
          tfaTotal > 0
            ? Math.round(((tfaTotal - tfaSuccessful) / tfaTotal) * 100 * 10) / 10
            : 0,
        failureBreakdown: tfaFailureBreakdown,
      },

      passwordResets: {
        total: prTotal,
        successful: prSuccessful,
        failed: prTotal - prSuccessful,
        failureRate:
          prTotal > 0
            ? Math.round(((prTotal - prSuccessful) / prTotal) * 100 * 10) / 10
            : 0,
      },

      lockouts: {
        total: lockoutsInPeriod,
        activeRightNow: activeLockouts,
        uniqueUsers: uniqueLockedUsers.length,
      },

      suspiciousActivity: {
        total: suspiciousTotal,
        uniqueDevices: uniqueSuspiciousDevices,
        uniqueSessionsAffected: uniqueSuspiciousSessions,
      },

      forbiddenDevices: {
        totalActive: activeForbidden,
        forbiddenInPeriod,
        unforbiddenInPeriod,
      },
    };
  }

  /**
   * Return the top `limit` users ordered by a composite risk score:
   *   failedLogins * 2  +  lockouts * 10  +  suspiciousDeviceEvents * 5
   *   + revokedSessions * 3  +  failedTwoFactor * 2
   */
  static async getTopRiskUsers(
    range: DashboardTimeRange = {},
    limit: number = 20
  ): Promise<RiskUser[]> {
    const { start, end } = resolveRange(range);

    const [users, loginFails, lockouts, revokedSessions, tfaFails] = await Promise.all([
      prisma.usuario.findMany({ select: { id: true, email: true } }),

      prisma.loginAttempt.groupBy({
        by: ['usuario_id'],
        where: { success: false, attempt_time: { gte: start, lte: end }, usuario_id: { not: null } },
        _count: { _all: true },
      }),

      prisma.usuarioLockout.groupBy({
        by: ['usuario_id'],
        where: { locked_at: { gte: start, lte: end } },
        _count: { _all: true },
      }),

      prisma.sessao.groupBy({
        by: ['usuario_id'],
        where: { revoked: true, revoked_at: { gte: start, lte: end } },
        _count: { _all: true },
      }),

      prisma.twoFactorAttempt.groupBy({
        by: ['usuario_id'],
        where: { success: false, created_at: { gte: start, lte: end } },
        _count: { _all: true },
      }),
    ]);

    // suspicious_activity_log links to device_detail, not directly to usuario —
    // resolve via linked session or login attempt
    const suspiciousRaw = await prisma.suspiciousActivityLog.findMany({
      where: { created_at: { gte: start, lte: end } },
      select: {
        sessao: { select: { usuario_id: true } },
        login_attempt: { select: { usuario_id: true } },
      },
    });

    const suspiciousCountByUser: Record<string, number> = {};
    for (const e of suspiciousRaw) {
      const uid = e.sessao?.usuario_id ?? e.login_attempt?.usuario_id;
      if (uid) suspiciousCountByUser[uid] = (suspiciousCountByUser[uid] ?? 0) + 1;
    }

    const loginFailMap: Record<string, number> = {};
    for (const r of loginFails) if (r.usuario_id) loginFailMap[r.usuario_id] = r._count._all;

    const lockoutMap: Record<string, number> = {};
    for (const r of lockouts) lockoutMap[r.usuario_id] = r._count._all;

    const revokedMap: Record<string, number> = {};
    for (const r of revokedSessions) revokedMap[r.usuario_id] = r._count._all;

    const tfaFailMap: Record<string, number> = {};
    for (const r of tfaFails) tfaFailMap[r.usuario_id] = r._count._all;

    const scored: RiskUser[] = users.map(u => {
      const failedLogins           = loginFailMap[u.id]            ?? 0;
      const userLockouts           = lockoutMap[u.id]              ?? 0;
      const suspiciousDeviceEvents = suspiciousCountByUser[u.id]   ?? 0;
      const userRevokedSessions    = revokedMap[u.id]              ?? 0;
      const failedTwoFactor        = tfaFailMap[u.id]              ?? 0;

      const riskScore =
        failedLogins * 2 +
        userLockouts * 10 +
        suspiciousDeviceEvents * 5 +
        userRevokedSessions * 3 +
        failedTwoFactor * 2;

      return {
        usuarioId: u.id,
        email: u.email,
        riskScore,
        failedLogins,
        lockouts: userLockouts,
        suspiciousDeviceEvents,
        revokedSessions: userRevokedSessions,
        failedTwoFactor,
      };
    });

    return scored
      .filter(u => u.riskScore > 0)
      .sort((a, b) => b.riskScore - a.riskScore)
      .slice(0, limit);
  }

  /**
   * Daily login attempt counts broken down by success/failure for the period.
   */
  static async getLoginTimeline(range: DashboardTimeRange = {}): Promise<DailyLoginStats[]> {
    const { start, end } = resolveRange(range);

    // BE-11: bucket in the DB rather than loading every attempt row into memory.
    const rows = await prisma.$queryRaw<
      { date: string; total: number; successful: number; failed: number }[]
    >`
      SELECT to_char(date_trunc('day', attempt_time), 'YYYY-MM-DD') AS date,
             COUNT(*)::int                          AS total,
             COUNT(*) FILTER (WHERE success)::int   AS successful,
             COUNT(*) FILTER (WHERE NOT success)::int AS failed
      FROM login_attempt
      WHERE attempt_time >= ${start} AND attempt_time <= ${end}
      GROUP BY 1
      ORDER BY 1 ASC
    `;
    return rows;
  }

  /**
   * Daily suspicious device activity counts for the period.
   */
  static async getSuspiciousActivityTimeline(
    range: DashboardTimeRange = {}
  ): Promise<DailySuspiciousStats[]> {
    const { start, end } = resolveRange(range);

    // BE-11: aggregate per-day in the DB (COUNT + COUNT DISTINCT) instead of
    // loading every event and de-duplicating device ids in JS.
    const rows = await prisma.$queryRaw<
      { date: string; count: number; uniqueDevices: number }[]
    >`
      SELECT to_char(date_trunc('day', created_at), 'YYYY-MM-DD') AS date,
             COUNT(*)::int                             AS count,
             COUNT(DISTINCT device_detail_id)::int     AS "uniqueDevices"
      FROM suspicious_activity_log
      WHERE created_at >= ${start} AND created_at <= ${end}
      GROUP BY 1
      ORDER BY 1 ASC
    `;
    return rows;
  }

  /**
   * The most recently revoked sessions across all users, ordered newest first.
   */
  static async getRecentlyRevokedSessions(
    range: DashboardTimeRange = {},
    limit: number = 50
  ): Promise<RevokedSessionEntry[]> {
    const { start, end } = resolveRange(range);

    const rows = await prisma.sessao.findMany({
      where: { revoked: true, revoked_at: { gte: start, lte: end } },
      orderBy: { revoked_at: 'desc' },
      take: limit,
      select: {
        id: true,
        usuario_id: true,
        revoked_at: true,
        revoked_reason: true,
        ip_address: true,
        device_type: true,
        usuario: { select: { email: true } },
      },
    });

    return rows.map(r => ({
      sessionId: r.id,
      usuarioId: r.usuario_id,
      email: r.usuario.email,
      revokedAt: r.revoked_at!,
      revokedReason: r.revoked_reason,
      ipAddress: r.ip_address,
      deviceType: r.device_type,
    }));
  }

  /**
   * Users whose accounts are locked right now (locked_until > now).
   */
  static async getActiveLockouts(): Promise<ActiveLockoutEntry[]> {
    const rows = await prisma.usuarioLockout.findMany({
      where: { locked_until: { gt: new Date() } },
      orderBy: { locked_at: 'desc' },
      take: 500, // BE-11: bound the result set
      include: { usuario: { select: { email: true } } },
    });

    return rows.map(r => ({
      lockoutId: r.id,
      usuarioId: r.usuario_id,
      email: r.usuario.email,
      lockedAt: r.locked_at,
      lockedUntil: r.locked_until,
      // D110: por que a conta foi bloqueada.
      ...motivoParaTela(r),
    }));
  }

  /**
   * Reembolsos contestados nos últimos `dias`: abertos (flag ainda na compra)
   * e já encerrados (evento no histórico). A contagem por comprador/vendedor
   * no período é o que separa o caso isolado do padrão. Somente leitura.
   */
  static async getReembolsosContestados(dias: number = 90, limit: number = 200): Promise<ReembolsoContestadoEntry[]> {
    const corte = new Date(Date.now() - dias * 24 * 60 * 60 * 1000);
    const eventos = await prisma.compraStatusEvento.findMany({
      where: { acao: 'contestar_reembolso', criado_em: { gte: corte } },
      orderBy: { criado_em: 'desc' },
      take: limit,
      select: {
        criado_em: true, nota: true,
        compra: {
          select: {
            id: true, usuario_comprador_id: true, usuario_vendedor_id: true, grupo_vendedor_id: true,
            reembolso_contestado_em: true, reembolso_comprovante_em: true, reembolso_e2e_id: true,
          },
        },
      },
    });
    if (!eventos.length) return [];
    const userIds = Array.from(new Set(eventos.flatMap(e => [e.compra.usuario_comprador_id, e.compra.usuario_vendedor_id]).filter((x): x is string => !!x)));
    const usuarios = await prisma.usuario.findMany({ where: { id: { in: userIds } }, select: { id: true, email: true } });
    const email = new Map(usuarios.map(u => [u.id, u.email]));
    const porComprador = new Map<string, number>();
    const porVendedor = new Map<string, number>();
    for (const e of eventos) {
      porComprador.set(e.compra.usuario_comprador_id, (porComprador.get(e.compra.usuario_comprador_id) ?? 0) + 1);
      if (e.compra.usuario_vendedor_id) porVendedor.set(e.compra.usuario_vendedor_id, (porVendedor.get(e.compra.usuario_vendedor_id) ?? 0) + 1);
    }
    return eventos.map(e => {
      const c = e.compra;
      const aberta = !!c.reembolso_contestado_em && Math.abs(c.reembolso_contestado_em.getTime() - e.criado_em.getTime()) < 5000;
      return {
        compraId: c.id,
        contestadoEm: e.criado_em,
        nota: e.nota,
        comprovanteEm: c.reembolso_comprovante_em,
        e2eId: c.reembolso_e2e_id,
        aberta,
        comprador: { id: c.usuario_comprador_id, email: email.get(c.usuario_comprador_id) ?? '—' },
        vendedor: c.usuario_vendedor_id ? { id: c.usuario_vendedor_id, email: email.get(c.usuario_vendedor_id) ?? '—' } : null,
        grupoVendedorId: c.grupo_vendedor_id,
        contestacoesComprador: porComprador.get(c.usuario_comprador_id) ?? 0,
        contestacoesVendedor: c.usuario_vendedor_id ? (porVendedor.get(c.usuario_vendedor_id) ?? 0) : 0,
      };
    });
  }

  /**
   * Comprovantes de Pix recusados pelo vendedor nos últimos `dias` (D37).
   * Um comprador recusado por vendedores DIFERENTES é o padrão clássico do
   * comprovante falso; um vendedor que recusa todo mundo também é sinal.
   * Somente leitura — nada automático deriva daqui.
   */
  static async getComprovantesRecusados(dias: number = 90, limit: number = 200): Promise<ComprovanteRecusadoEntry[]> {
    const corte = new Date(Date.now() - dias * 24 * 60 * 60 * 1000);
    const rows = await prisma.pagamentoPixComprovante.findMany({
      where: { rejeitado_em: { gte: corte } },
      orderBy: { rejeitado_em: 'desc' },
      take: limit,
      select: {
        id: true, rejeitado_em: true, rejeitado_por: true, motivo: true, nota: true, e2e_id: true, enviado_em: true,
        pagamento: {
          select: {
            comprovantes: { select: { enviado_em: true }, orderBy: { enviado_em: 'desc' }, take: 1 },
            compra: { select: { id: true, status: true, usuario_comprador_id: true, usuario_vendedor_id: true, grupo_vendedor_id: true } },
          },
        },
      },
    });
    if (!rows.length) return [];
    const userIds = Array.from(new Set(rows.flatMap(r => [r.pagamento.compra.usuario_comprador_id, r.pagamento.compra.usuario_vendedor_id, r.rejeitado_por]).filter((x): x is string => !!x)));
    const usuarios = await prisma.usuario.findMany({ where: { id: { in: userIds } }, select: { id: true, email: true, usuario_lockouts: { where: BLOQUEIO_PERMANENTE(), select: { id: true }, take: 1 } } });
    const email = new Map(usuarios.map(u => [u.id, u.email]));
    const bloqueados = new Set(usuarios.filter(u => u.usuario_lockouts.length > 0).map(u => u.id));
    const porComprador = new Map<string, number>();
    const vendedoresPorComprador = new Map<string, Set<string>>();
    const porVendedor = new Map<string, number>();
    for (const r of rows) {
      const c = r.pagamento.compra;
      porComprador.set(c.usuario_comprador_id, (porComprador.get(c.usuario_comprador_id) ?? 0) + 1);
      const ladoVendedor = r.rejeitado_por ?? c.usuario_vendedor_id ?? c.grupo_vendedor_id;
      if (ladoVendedor) {
        if (!vendedoresPorComprador.has(c.usuario_comprador_id)) vendedoresPorComprador.set(c.usuario_comprador_id, new Set());
        vendedoresPorComprador.get(c.usuario_comprador_id)!.add(ladoVendedor);
        porVendedor.set(ladoVendedor, (porVendedor.get(ladoVendedor) ?? 0) + 1);
      }
    }
    return rows.map(r => {
      const c = r.pagamento.compra;
      const ultimoEnvio = r.pagamento.comprovantes[0]?.enviado_em ?? r.enviado_em;
      const ladoVendedor = r.rejeitado_por ?? c.usuario_vendedor_id;
      return {
        compraId: c.id,
        comprovanteId: r.id,
        recusadoEm: r.rejeitado_em!,
        motivo: r.motivo,
        nota: r.nota,
        e2eId: r.e2e_id,
        aguardandoReenvio: c.status === 'pending' && ultimoEnvio <= r.enviado_em,
        statusPedido: c.status,
        comprador: { id: c.usuario_comprador_id, email: email.get(c.usuario_comprador_id) ?? '—' },
        vendedor: ladoVendedor ? { id: ladoVendedor, email: email.get(ladoVendedor) ?? '—' } : null,
        grupoVendedorId: c.grupo_vendedor_id,
        recusasComprador: porComprador.get(c.usuario_comprador_id) ?? 0,
        vendedoresDistintosComprador: vendedoresPorComprador.get(c.usuario_comprador_id)?.size ?? 0,
        recusasVendedor: ladoVendedor ? (porVendedor.get(ladoVendedor) ?? 0) : 0,
        compradorBloqueado: bloqueados.has(c.usuario_comprador_id),
      };
    });
  }

  /**
   * All actively forbidden devices across all users, newest first.
   */
  static async getActiveBlacklistedDevices(
    limit: number = 100
  ): Promise<ForbiddenDeviceEntry[]> {
    const rows = await prisma.usuarioForbiddenDevice.findMany({
      where: { unforbidden: false },
      orderBy: { timestamp: 'desc' },
      take: limit,
      include: {
        usuario: { select: { email: true } },
        device_detail: { select: { fingerprint_hash: true, user_agent: true } },
      },
    });

    return rows.map(r => ({
      entryId: r.id,
      usuarioId: r.usuario_id,
      email: r.usuario.email,
      deviceDetailId: r.device_detail_id,
      fingerprintHash: r.device_detail.fingerprint_hash,
      userAgent: r.device_detail.user_agent,
      forbiddenAt: r.timestamp,
    }));
  }

  /**
   * Full security profile for a single user.
   * Combines account status, session summary, blacklisted device count,
   * and the live activity stats from ActivityLogService.
   */
  static async getDeviceDetail(deviceDetailId: string): Promise<{
    id: string; fingerprintHash: string | null; macAddress: string | null;
    userAgent: string | null; deviceType: string | null;
    screenResolution: string | null; screenColorDepth: number | null;
    pixelRatio: string | null; createdAt: Date;
  } | null> {
    const row = await prisma.deviceDetail.findUnique({ where: { id: deviceDetailId } });
    if (!row) return null;
    return {
      id:               row.id,
      fingerprintHash:  row.fingerprint_hash ?? null,
      macAddress:       row.mac_address       ?? null,
      userAgent:        row.user_agent        ?? null,
      deviceType:       row.device_type       ?? null,
      screenResolution: row.screen_resolution ?? null,
      screenColorDepth: row.screen_color_depth ?? null,
      pixelRatio:       row.pixel_ratio != null ? String(row.pixel_ratio) : null,
      createdAt:        row.created_at,
    };
  }

  static async getTwoFactorAttempts(
    range: DashboardTimeRange = {},
    limit = 200
  ): Promise<{
    id: string; email: string; attemptType: string; success: boolean;
    failureReason: string | null; createdAt: Date;
  }[]> {
    const { start, end } = resolveRange(range);
    const rows = await prisma.twoFactorAttempt.findMany({
      where: { created_at: { gte: start, lte: end } },
      orderBy: { created_at: 'desc' },
      take: limit,
      include: {
        usuario: { select: { email: true } },
      },
    });
    return rows.map(r => ({
      id:            r.id,
      email:         r.usuario?.email ?? '—',
      attemptType:   r.attempt_type,
      success:       r.success,
      failureReason: r.failure_reason ?? null,
      createdAt:     r.created_at,
    }));
  }

  static async getSuspiciousActivities(
    range: DashboardTimeRange = {},
    limit = 200
  ): Promise<{
    id: string; email: string | null; activityType: string;
    description: string | null; ipAddress: string | null;
    deviceType: string | null; userAgent: string | null;
    createdAt: Date;
  }[]> {
    const { start, end } = resolveRange(range);
    const rows = await prisma.suspiciousActivityLog.findMany({
      where: { created_at: { gte: start, lte: end } },
      orderBy: { created_at: 'desc' },
      take: limit,
      include: {
        device_detail:         { select: { device_type: true, user_agent: true } },
        sessao:                { select: { ip_address: true, device_type: true } },
        login_attempt:         { select: { email: true, failure_reason: true } },
        two_factor_attempt:    { select: { attempt_type: true, failure_reason: true } },
        password_reset_attempt:{ select: { email: true, failure_reason: true } },
        forbidden_activity_log:{ select: { http_method: true, endpoint: true } },
      },
    });

    return rows.map(r => {
      // Derive activity type and description from whichever relation is populated
      let activityType = 'unknown';
      let description: string | null = null;
      let email: string | null = null;

      if (r.login_attempt) {
        activityType = 'login_attempt';
        email        = r.login_attempt.email ?? null;
        description  = r.login_attempt.failure_reason ?? null;
      } else if (r.two_factor_attempt) {
        activityType = `2fa_${r.two_factor_attempt.attempt_type ?? 'attempt'}`;
        description  = r.two_factor_attempt.failure_reason ?? null;
      } else if (r.password_reset_attempt) {
        activityType = 'password_reset';
        email        = r.password_reset_attempt.email ?? null;
        description  = r.password_reset_attempt.failure_reason ?? null;
      } else if (r.forbidden_activity_log) {
        activityType = 'forbidden_access';
        description  = `${r.forbidden_activity_log.http_method ?? ''} ${r.forbidden_activity_log.endpoint ?? ''}`.trim() || null;
      } else if (r.sessao_id) {
        activityType = 'session_anomaly';
      }

      return {
        id:           r.id,
        email,
        activityType,
        description,
        ipAddress:    r.sessao?.ip_address ?? null,
        deviceType:   r.device_detail?.device_type ?? r.sessao?.device_type ?? null,
        userAgent:    r.device_detail?.user_agent ?? null,
        createdAt:    r.created_at,
      };
    });
  }

  static async getUserDetail(usuarioId: string): Promise<{
    id: string; email: string; username_slug: string | null
    banned: boolean; email_validado: boolean; two_factor_enabled: boolean
    created_at: Date; deleted_at: Date | null
    nome: string | null
    /** Histórico do @ (auditoria), mais recente primeiro. */
    username_slugs: Array<{ username_slug: string; timestamp: Date; origem: string }>
  } | null> {
    const row = await prisma.usuario.findUnique({
      where: { id: usuarioId },
      select: {
        id: true, email: true, username_slug: true,
        banned: true, email_validado: true,
        created_at: true, deleted_at: true,
        usuario_nomes: { orderBy: { timestamp: 'desc' }, take: 1, select: { nome: true } },
        username_slugs: { orderBy: { timestamp: 'desc' }, select: { username_slug: true, timestamp: true, origem: true } },
      },
    });
    if (!row) return null;
    const two_factor_enabled = await getTwoFactorEnabled(usuarioId);
    return {
      id:                 row.id,
      email:              row.email,
      username_slug:      row.username_slug,
      banned:             row.banned,
      email_validado:     row.email_validado,
      two_factor_enabled,
      created_at:         row.created_at,
      deleted_at:         row.deleted_at,
      nome:               row.usuario_nomes[0]?.nome ?? null,
      username_slugs:     row.username_slugs,
    };
  }

  /**
   * Auditoria: quem já usou um @ (histórico + o dono atual). Responde "quem
   * era @fulano em tal data" — um @ liberado pode ser assumido por outra
   * conta, e o recibo/denúncia antigo aponta para o @, não para o id.
   */
  static async findUsersBySlug(slug: string): Promise<Array<{
    usuario_id: string; email: string; nome: string | null; atual: boolean
    username_slug: string; timestamp: Date | null; origem: string | null
  }>> {
    const q = slug.trim().toLowerCase().replace(/^@/, '');
    if (!q) return [];
    return this.usuariosPorSlug(q);
  }

  /** Auditoria: @ de usuário E de grupo numa consulta só. */
  static async findBySlug(slug: string) {
    const q = slug.trim().toLowerCase().replace(/^@/, '');
    if (!q) return { slug: q, usuarios: [], grupos: [] };
    const [usuarios, grupos] = await Promise.all([this.usuariosPorSlug(q), this.gruposPorSlug(q)]);
    return { slug: q, usuarios, grupos };
  }

  /** Histórico do @ de um grupo (auditoria), mais recente primeiro. */
  static async getGrupoSlugHistorico(grupoId: string) {
    const g = await prisma.grupo.findUnique({
      where: { id: grupoId },
      select: {
        id: true, username_slug: true,
        grupo_nomes: { orderBy: { created_at: 'desc' }, take: 1, select: { nome: true } },
        username_slugs: { orderBy: { timestamp: 'desc' }, select: { username_slug: true, timestamp: true, origem: true, registrado_por: true } },
      },
    });
    if (!g) return null;
    return { id: g.id, nome: g.grupo_nomes[0]?.nome ?? null, username_slug: g.username_slug, username_slugs: g.username_slugs };
  }

  private static async gruposPorSlug(q: string) {
    type Linha = { grupo_id: string; nome: string | null; atual: boolean; username_slug: string; timestamp: Date | null; origem: string | null };
    const [historico, atuais] = await Promise.all([
      prisma.grupoUsernameSlug.findMany({
        where: { username_slug: q },
        orderBy: { timestamp: 'desc' },
        select: {
          username_slug: true, timestamp: true, origem: true,
          grupo: { select: { id: true, username_slug: true, grupo_nomes: { orderBy: { created_at: 'desc' }, take: 1, select: { nome: true } } } },
        },
      }),
      prisma.grupo.findMany({
        where: { username_slug: q },
        select: { id: true, username_slug: true, grupo_nomes: { orderBy: { created_at: 'desc' }, take: 1, select: { nome: true } } },
      }),
    ]);
    const out: Linha[] = historico.map((h) => ({
      grupo_id: h.grupo.id, nome: h.grupo.grupo_nomes[0]?.nome ?? null,
      atual: h.grupo.username_slug === q, username_slug: h.username_slug, timestamp: h.timestamp, origem: h.origem,
    }));
    for (const g of atuais) {
      if (!out.some((o) => o.grupo_id === g.id)) {
        out.push({ grupo_id: g.id, nome: g.grupo_nomes[0]?.nome ?? null, atual: true, username_slug: q, timestamp: null, origem: null });
      }
    }
    return out;
  }

  private static async usuariosPorSlug(q: string) {
    const [historico, atuais] = await Promise.all([
      prisma.usuarioUsernameSlug.findMany({
        where: { username_slug: q },
        orderBy: { timestamp: 'desc' },
        select: {
          username_slug: true, timestamp: true, origem: true,
          usuario: { select: { id: true, email: true, username_slug: true, usuario_nomes: { orderBy: { timestamp: 'desc' }, take: 1, select: { nome: true } } } },
        },
      }),
      prisma.usuario.findMany({
        where: { username_slug: q },
        select: { id: true, email: true, username_slug: true, usuario_nomes: { orderBy: { timestamp: 'desc' }, take: 1, select: { nome: true } } },
      }),
    ]);
    type Linha = { usuario_id: string; email: string; nome: string | null; atual: boolean; username_slug: string; timestamp: Date | null; origem: string | null };
    const out: Linha[] = historico.map((h) => ({
      usuario_id: h.usuario.id, email: h.usuario.email, nome: h.usuario.usuario_nomes[0]?.nome ?? null,
      atual: h.usuario.username_slug === q, username_slug: h.username_slug, timestamp: h.timestamp, origem: h.origem,
    }));
    // Dono atual sem linha de histórico (conta anterior à tabela, sem troca desde então).
    for (const u of atuais) {
      if (!out.some((o) => o.usuario_id === u.id)) {
        out.push({ usuario_id: u.id, email: u.email, nome: u.usuario_nomes[0]?.nome ?? null, atual: true, username_slug: q, timestamp: null, origem: null });
      }
    }
    return out;
  }

  /**
   * Fetch a single row from any whitelisted table by its UUID primary key.
   *
   * Security: the table name is validated against the `tabela` catalogue
   * (populated from the known schema) before any SQL is executed.  The row ID
   * is passed as a parameterised UUID cast, so no injection is possible.
   *
   * Returns the ordered list of column names alongside the row values so the
   * frontend can render a proper table with auto-detected columns.
   */
  static async getTableRecord(
    tableName: string,
    tableId: string,
  ): Promise<{
    tableName: string;
    tableId: string;
    columns: string[];
    row: Record<string, unknown>;
    fkLabels: Record<string, string>;
    fkMap: Record<string, { foreignTable: string; foreignColumn: string }>;
  } | null> {
    // Validate against the tabela catalogue — this is the security whitelist.
    const allowed = await prisma.$queryRaw<{ nome: string }[]>`
      SELECT nome FROM tabela WHERE nome = ${tableName} LIMIT 1
    `;
    if (!allowed.length) return null;

    // Detect the primary key column (usually 'id') via information_schema.
    const pkCols = await prisma.$queryRaw<{ column_name: string }[]>`
      SELECT kcu.column_name
      FROM information_schema.table_constraints tc
      JOIN information_schema.key_column_usage kcu
        ON tc.constraint_name = kcu.constraint_name
       AND tc.table_schema     = kcu.table_schema
      WHERE tc.constraint_type = 'PRIMARY KEY'
        AND tc.table_schema     = 'public'
        AND tc.table_name       = ${tableName}
      ORDER BY kcu.ordinal_position
      LIMIT 1
    `;
    const pkCol = assertSafeIdentifier(pkCols[0]?.column_name ?? 'id');

    // Ordered list of all columns for this table.
    const colRows = await prisma.$queryRaw<{ column_name: string }[]>`
      SELECT column_name
      FROM information_schema.columns
      WHERE table_schema = 'public'
        AND table_name   = ${tableName}
      ORDER BY ordinal_position
    `;
    const allColumns = colRows.map(c => c.column_name);
    const hidden  = hiddenColumnsFor(tableName, allColumns);
    const columns = allColumns.filter(c => !hidden.has(c));
    if (!columns.length) return null;

    // Determine whether the PK is a UUID type so we can cast safely.
    const pkTypeRows = await prisma.$queryRaw<{ data_type: string }[]>`
      SELECT data_type
      FROM information_schema.columns
      WHERE table_schema = 'public'
        AND table_name   = ${tableName}
        AND column_name  = ${pkCol}
      LIMIT 1
    `;
    const pkIsUuid = (pkTypeRows[0]?.data_type ?? '').toLowerCase().includes('uuid');

    // tableName is already catalogue-validated; re-assert as a SQL identifier
    // before interpolation as defence-in-depth (BE-14).
    const safeTable = assertSafeIdentifier(tableName);

    // Fetch the row. Use a safe identifier-quoting approach via format().
    const rows = pkIsUuid
      ? await prisma.$queryRaw<Record<string, unknown>[]>`
          SELECT * FROM public.${Prisma.raw(`"${safeTable}"`)}
          WHERE ${Prisma.raw(`"${pkCol}"`)} = ${tableId}::uuid
          LIMIT 1
        `
      : await prisma.$queryRaw<Record<string, unknown>[]>`
          SELECT * FROM public.${Prisma.raw(`"${safeTable}"`)}
          WHERE ${Prisma.raw(`"${pkCol}"`)} = ${tableId}
          LIMIT 1
        `;

    if (!rows.length) return null;
    const row = rows[0];

    // BE-01: strip hidden keys from the row itself — the redaction above only
    // filtered the column *list*, so without this the values still leave the DB.
    for (const key of hidden) delete row[key];

    // ── Virtual FK columns for the usuario table ──────────────────────────────
    // The history tables (usuario_nomes, usuario_two_factor_enabled,
    // usuario_two_factor_required) don't have back-pointer FKs on the usuario
    // row itself, so we synthesise virtual columns pointing to the latest record
    // in each history table so the frontend can drill down into them.
    if (tableName === 'usuario') {
      const userId = String(row['id']);

      const [latestNome, latestMobileEnabled, latestMobileRequired, latestEmailEnabled, latestSocialProfile, latestWhatsapp] = await Promise.all([
        prisma.$queryRaw<{ id: string }[]>`
          SELECT id FROM usuario_nome
          WHERE usuario_id = ${userId}::uuid
          ORDER BY timestamp DESC LIMIT 1
        `,
        prisma.$queryRaw<{ id: string }[]>`
          SELECT id FROM usuario_two_factor_mobile_enabled
          WHERE usuario_id = ${userId}::uuid
          ORDER BY activated_at DESC NULLS LAST LIMIT 1
        `,
        prisma.$queryRaw<{ id: string }[]>`
          SELECT id FROM usuario_two_factor_mobile_required
          WHERE usuario_id = ${userId}::uuid
          ORDER BY activated_at DESC NULLS LAST LIMIT 1
        `,
        prisma.$queryRaw<{ id: string }[]>`
          SELECT id FROM usuario_two_factor_email_enabled
          WHERE usuario_id = ${userId}::uuid
          ORDER BY activated_at DESC NULLS LAST LIMIT 1
        `,
        prisma.$queryRaw<{ id: string }[]>`
          SELECT id FROM usuario_social_profile
          WHERE usuario_id = ${userId}::uuid AND deleted_at IS NULL
          ORDER BY added_at DESC LIMIT 1
        `,
        prisma.$queryRaw<{ id: string }[]>`
          SELECT id FROM usuario_whatsapp
          WHERE usuario_id = ${userId}::uuid AND deleted_at IS NULL
          ORDER BY added_at DESC LIMIT 1
        `,
      ]);

      row['nome_id']                        = latestNome[0]?.id                ?? null;
      row['mobile_2fa_enabled_id']          = latestMobileEnabled[0]?.id       ?? null;
      row['mobile_2fa_required_id']         = latestMobileRequired[0]?.id      ?? null;
      row['email_2fa_enabled_id']           = latestEmailEnabled[0]?.id        ?? null;
      row['social_profile_id']              = latestSocialProfile[0]?.id       ?? null;
      row['whatsapp_id']                    = latestWhatsapp[0]?.id            ?? null;
      columns.push('nome_id', 'mobile_2fa_enabled_id', 'mobile_2fa_required_id', 'email_2fa_enabled_id', 'social_profile_id', 'whatsapp_id');
    }

    // ── FK label resolution ───────────────────────────────────────────────────
    // For each FK column in this table, try to fetch a human-readable label
    // from the referenced table using a priority-ordered list of label columns.
    const LABEL_COLUMNS: Record<string, string[]> = {
      usuario:                        ['email', 'username_slug'],
      grupo:                          ['username_slug'],
      funcionalidade:                 ['funcionalidade'],
      acesso:                         ['acesso'],
      produto:                        ['id'],
      post:                           ['id'],
      imagem:                         ['id'],
      endereco:                       ['nome'],
      tag:                            ['nome'],
      tabela:                         ['nome'],
      sessao:                         ['id'],
      sessao_detail:                  ['id'],
      device_detail:                  ['user_agent'],
      login_attempt:                  ['email'],
      two_factor_attempt:             ['id'],
      password_reset_attempt:         ['email'],
      password_reset_token:           ['id'],
      usuario_lockout:                ['id'],
      compra:                         ['id'],
      produto_tipo:                   ['id'],
      unidade:                        ['id'],
      usuario_nome:                   ['nome'],
      usuario_social_profile:         ['social_profile'],
      usuario_whatsapp:               ['whatsapp_number'],
      usuario_two_factor_mobile_enabled:  ['id'],
      usuario_two_factor_mobile_required: ['id'],
      usuario_two_factor_email_enabled:   ['id'],
      usuario_trusted_device:         ['id'],
      usuario_forbidden_device:        ['id'],
      usuario_password:               ['id'],
    };

    // Query all FK constraints for this table at once.
    const fkRows = await prisma.$queryRaw<{
      column_name: string;
      foreign_table: string;
      foreign_column: string;
    }[]>`
      SELECT
        kcu.column_name,
        ccu.table_name  AS foreign_table,
        ccu.column_name AS foreign_column
      FROM information_schema.table_constraints tc
      JOIN information_schema.key_column_usage kcu
        ON tc.constraint_name = kcu.constraint_name
       AND tc.table_schema     = kcu.table_schema
      JOIN information_schema.constraint_column_usage ccu
        ON ccu.constraint_name = tc.constraint_name
       AND ccu.table_schema     = tc.table_schema
      WHERE tc.constraint_type = 'FOREIGN KEY'
        AND tc.table_schema     = 'public'
        AND tc.table_name       = ${tableName}
    `;

    const fkLabels: Record<string, string> = {};
    const fkMap: Record<string, { foreignTable: string; foreignColumn: string }> = {};

    await Promise.all(
      fkRows.map(async (fk) => {
        const rawVal = row[fk.column_name];
        if (rawVal === null || rawVal === undefined) return;

        // Always record the FK mapping regardless of whether a label is found.
        fkMap[fk.column_name] = { foreignTable: fk.foreign_table, foreignColumn: fk.foreign_column };

        const labelCols = LABEL_COLUMNS[fk.foreign_table];
        if (!labelCols) return;

        // Try each candidate label column in priority order.
        for (const labelCol of labelCols) {
          try {
            const safeLabelCol   = assertSafeIdentifier(labelCol);
            const safeForeignTbl  = assertSafeIdentifier(fk.foreign_table);
            const safeForeignCol  = assertSafeIdentifier(fk.foreign_column);
            const labelRows = await prisma.$queryRaw<Record<string, unknown>[]>`
              SELECT ${Prisma.raw(`"${safeLabelCol}"`)}
              FROM public.${Prisma.raw(`"${safeForeignTbl}"`)}
              WHERE ${Prisma.raw(`"${safeForeignCol}"`)} = ${String(rawVal)}::uuid
              LIMIT 1
            `;
            const label = labelRows[0]?.[labelCol];
            if (label !== null && label !== undefined && String(label) !== String(rawVal)) {
              fkLabels[fk.column_name] = String(label);
              break;
            }
          } catch {
            // Non-UUID FK or missing column — skip silently.
          }
        }
      }),
    );

    // Register the virtual FK columns so the frontend renders them as links.
    if (tableName === 'usuario') {
      if (row['nome_id'] != null) {
        fkMap['nome_id'] = { foreignTable: 'usuario_nome', foreignColumn: 'id' };
        const nomeRow = await prisma.$queryRaw<{ nome: string }[]>`
          SELECT nome FROM usuario_nome WHERE id = ${String(row['nome_id'])}::uuid LIMIT 1
        `.catch(() => [] as { nome: string }[]);
        if (nomeRow[0]) fkLabels['nome_id'] = nomeRow[0].nome;
      }
      if (row['mobile_2fa_enabled_id'] != null) {
        fkMap['mobile_2fa_enabled_id'] = { foreignTable: 'usuario_two_factor_mobile_enabled', foreignColumn: 'id' };
        const r = await prisma.$queryRaw<{ enabled: boolean }[]>`
          SELECT enabled FROM usuario_two_factor_mobile_enabled WHERE id = ${String(row['mobile_2fa_enabled_id'])}::uuid LIMIT 1
        `.catch(() => [] as { enabled: boolean }[]);
        if (r[0]) fkLabels['mobile_2fa_enabled_id'] = r[0].enabled ? 'App: Ativo' : 'App: Inativo';
      }
      if (row['mobile_2fa_required_id'] != null) {
        fkMap['mobile_2fa_required_id'] = { foreignTable: 'usuario_two_factor_mobile_required', foreignColumn: 'id' };
        const r = await prisma.$queryRaw<{ required: boolean }[]>`
          SELECT required FROM usuario_two_factor_mobile_required WHERE id = ${String(row['mobile_2fa_required_id'])}::uuid LIMIT 1
        `.catch(() => [] as { required: boolean }[]);
        if (r[0]) fkLabels['mobile_2fa_required_id'] = r[0].required ? 'App: Obrigatório' : 'App: Opcional';
      }
      if (row['email_2fa_enabled_id'] != null) {
        fkMap['email_2fa_enabled_id'] = { foreignTable: 'usuario_two_factor_email_enabled', foreignColumn: 'id' };
        const r = await prisma.$queryRaw<{ enabled: boolean }[]>`
          SELECT enabled FROM usuario_two_factor_email_enabled WHERE id = ${String(row['email_2fa_enabled_id'])}::uuid LIMIT 1
        `.catch(() => [] as { enabled: boolean }[]);
        if (r[0]) fkLabels['email_2fa_enabled_id'] = r[0].enabled ? 'Email: Ativo' : 'Email: Inativo';
      }
      if (row['social_profile_id'] != null) {
        fkMap['social_profile_id'] = { foreignTable: 'usuario_social_profile', foreignColumn: 'id' };
        const spRow = await prisma.$queryRaw<{ social_profile: string }[]>`
          SELECT social_profile FROM usuario_social_profile WHERE id = ${String(row['social_profile_id'])}::uuid LIMIT 1
        `.catch(() => [] as { social_profile: string }[]);
        if (spRow[0]) fkLabels['social_profile_id'] = spRow[0].social_profile;
      }
      if (row['whatsapp_id'] != null) {
        fkMap['whatsapp_id'] = { foreignTable: 'usuario_whatsapp', foreignColumn: 'id' };
        const waRow = await prisma.$queryRaw<{ whatsapp_number: string }[]>`
          SELECT whatsapp_number FROM usuario_whatsapp WHERE id = ${String(row['whatsapp_id'])}::uuid LIMIT 1
        `.catch(() => [] as { whatsapp_number: string }[]);
        if (waRow[0]) fkLabels['whatsapp_id'] = waRow[0].whatsapp_number;
      }
    }

    return { tableName, tableId, columns, row, fkLabels, fkMap };
  }

  static async getActivityLogs(
    range: DashboardTimeRange = {},
    limit = 500,
    filters: { 
      usuarioId?: string; 
      deviceDetailId?: string;
      /** Só o que uma sessão fez (user_activity_log.sessao_id, desde 2026-11-03). */
      sessaoId?: string;
      ipAddress?: string;
      httpMethod?: string;
      statusCode?: number;
      endpoint?: string;
      tableName?: string;
    } = {}
  ): Promise<{
    id: string;
    timestamp: Date;
    usuarioId: string;
    email: string | null;
    deviceDetailId: string | null;
    sessaoId: string | null;
    ipAddress: string | null;
    /** Porta de origem do IPv4; null em IPv6 ou quando o proxy não informa. */
    portaOrigem: number | null;
    httpMethod: string | null;
    endpoint: string | null;
    statusCode: number | null;
    tableName: string | null;
    tableId: string | null;
  }[]> {
    const { start, end } = resolveRange(range);

    const where: any = { timestamp: { gte: start, lte: end } };
    if (filters.usuarioId)      where.usuario_id       = { in: await usuarioIdsDoFiltro(filters.usuarioId) };
    if (filters.deviceDetailId) where.device_detail_id = filters.deviceDetailId;
    if (filters.sessaoId)       where.sessao_id        = filters.sessaoId;
    if (filters.ipAddress)      where.ip_address       = filters.ipAddress;
    if (filters.httpMethod)     where.http_method      = filters.httpMethod;
    if (filters.statusCode != null) where.status_code  = filters.statusCode;
    if (filters.endpoint)       where.endpoint         = { contains: filters.endpoint, mode: 'insensitive' };
    // BE-09: filter tableName in the query (via the nested relation) so `take`
    // applies to already-filtered rows, not to a page that's then trimmed.
    if (filters.tableName) {
      where.tabela_modificada = { is: { tabela: { is: { nome: filters.tableName } } } };
    }

    const rows = await prisma.userActivityLog.findMany({
      where,
      orderBy: { timestamp: 'desc' },
      take: limit,
      include: {
        usuario: { select: { email: true } },
        tabela_modificada: { include: { tabela: true } },
      },
    });

    return rows.map(r => {
      const tableId = r.tabela_modificada?.id_na_tabela_modificada ?? null;
      const tableName = r.tabela_modificada?.tabela?.nome ?? null;

      return {
        id:             r.id,
        timestamp:      r.timestamp,
        usuarioId:      r.usuario_id,
        email:          r.usuario.email,
        deviceDetailId: r.device_detail_id,
        sessaoId:       r.sessao_id,
        ipAddress:      r.ip_address,
        portaOrigem:    r.porta_origem,
        httpMethod:     r.http_method,
        endpoint:       r.endpoint,
        statusCode:     r.status_code,
        tableName,
        tableId,
      };
    });
  }

  static async getActivityLogUserSuggestions(
    query: string,
    limit: number = 10
  ): Promise<{ email: string; nome: string | null }[]> {
    // Get unique users from recent activity logs matching the query
    const users = await prisma.$queryRaw<{ email: string; nome: string | null }[]>`
      SELECT DISTINCT u.email, 
        (SELECT nome FROM usuario_nome WHERE usuario_id = u.id ORDER BY timestamp DESC LIMIT 1) as nome
      FROM usuario u
      INNER JOIN user_activity_log ual ON ual.usuario_id = u.id
      WHERE u.email ILIKE ${`%${query}%`}
      ORDER BY u.email
      LIMIT ${limit}
    `;
    return users;
  }

  static async getActivityLogTableSuggestions(
    query: string
  ): Promise<string[]> {
    // Get unique table names from activity logs matching the query
    const tables = await prisma.$queryRaw<{ nome: string }[]>`
      SELECT DISTINCT t.nome
      FROM tabela t
      INNER JOIN tabela_modificada tm ON tm.tabela_id = t.id
      INNER JOIN user_activity_log ual ON ual.tabela_modificada_id = tm.id
      WHERE t.nome ILIKE ${`%${query}%`}
      ORDER BY t.nome
      LIMIT 20
    `;
    return tables.map(t => t.nome);
  }

  static async getUserSecurityProfile(
    usuarioId: string,
    days: number = 30
  ): Promise<UserSecurityProfile> {
    const { ActivityLogService } = await import('./activityLogService');

    const [user, activeSessions, revokedSessions, forbiddenDevices, stats] =
      await Promise.all([
        prisma.usuario.findUniqueOrThrow({
          where: { id: usuarioId },
          select: {
            id: true,
            email: true,
            banned: true,
            deleted_at: true,
          },
        }),
        prisma.sessao.count({
          where: whereSessaoAtiva({ usuario_id: usuarioId }),
        }),
        prisma.sessao.count({
          where: { usuario_id: usuarioId, revoked: true },
        }),
        prisma.usuarioForbiddenDevice.count({
          where: { usuario_id: usuarioId, unforbidden: false },
        }),
        ActivityLogService.getUserActivityStats(usuarioId, days),
      ]);

    const twoFactorEnabled = await getTwoFactorEnabled(usuarioId);

    return {
      usuarioId: user.id,
      email: user.email,
      banned: user.banned,
      deleted: user.deleted_at !== null,
      twoFactorEnabled,
      activeSessions,
      revokedSessions,
      activeForbiddenDevices: forbiddenDevices,
      stats,
    };
  }

  static async getSuspiciousActivityLogs(
    range: DashboardTimeRange = {},
    limit = 500,
    filters: { 
      deviceDetailId?: string;
      ipAddress?: string;
      reason?: string;
      autoAction?: string;
      riskScore?: number;
      reviewed?: 'true' | 'false';
      usuarioId?: string;
    } = {}
  ): Promise<{
    id: string;
    createdAt: Date;
    deviceDetailId: string | null; // Made optional for IP spoofing from unknown devices
    /** Dono da atividade, resolvido por qualquer vínculo (sessão, login, 2FA, reset, acesso proibido). */
    usuarioId: string | null;
    usuarioEmail: string | null;
    sessionId: string | null;
    loginAttemptId: string | null;
    twoFactorAttemptId: string | null;
    passwordResetAttemptId: string | null;
    forbiddenActivityLogId: string | null;
    riskScore: number | null;
    reason: string | null;
    autoActionTaken: string | null;
    reviewedBy: string | null;
    reviewedByEmail: string | null;
    reviewedAt: Date | null;
    reviewNote: string | null;
    /** Retrato do detector na hora (ex.: sessões simultâneas), para rever a decisão com o contexto original. */
    details: any | null;
  }[]> {
    const { start, end } = resolveRange(range);

    const where: any = { created_at: { gte: start, lte: end } };
    if (filters.deviceDetailId) where.device_detail_id = filters.deviceDetailId;
    if (filters.reason) where.reason = { contains: filters.reason, mode: 'insensitive' };
    if (filters.autoAction) where.auto_action_taken = { contains: filters.autoAction, mode: 'insensitive' };
    if (filters.riskScore != null) where.risk_score = { gte: filters.riskScore };
    if (filters.reviewed === 'true') where.reviewed_by = { not: null };
    if (filters.reviewed === 'false') where.reviewed_by = null;
    // O usuário não está na linha: pode vir de qualquer um dos vínculos.
    if (filters.usuarioId) {
      const ids = { in: await usuarioIdsDoFiltro(filters.usuarioId) };
      where.OR = [
        { sessao:                 { usuario_id: ids } },
        { login_attempt:          { usuario_id: ids } },
        { two_factor_attempt:     { usuario_id: ids } },
        { password_reset_attempt: { usuario_id: ids } },
        { forbidden_activity_log: { usuario_id: ids } },
      ];
    }

    // BE-09: the IP lives on the related sessao, so resolve the matching session
    // ids up front and constrain the query — applying `take` AFTER the join,
    // not after slicing a page. An empty match correctly yields no rows.
    if (filters.ipAddress) {
      const sessionsWithIp = await prisma.sessao.findMany({
        where: { ip_address: filters.ipAddress },
        select: { id: true },
      });
      where.sessao_id = { in: sessionsWithIp.map(s => s.id) };
    }

    const rows = await prisma.suspiciousActivityLog.findMany({
      where,
      orderBy: { created_at: 'desc' },
      take: limit,
      include: {
        reviewer:               { select: { email: true } },
        sessao:                 { select: { usuario_id: true } },
        login_attempt:          { select: { usuario_id: true } },
        two_factor_attempt:     { select: { usuario_id: true } },
        password_reset_attempt: { select: { usuario_id: true } },
        forbidden_activity_log: { select: { usuario_id: true } },
      },
    });

    // Sessões simultâneas detectadas no login são gravadas com a tentativa de
    // login, não com a sessão (que ainda está nascendo) — por isso a resolução
    // percorre todos os vínculos, e não só a sessão.
    const donoDe = (r: typeof rows[number]): string | null =>
      r.sessao?.usuario_id
      ?? r.login_attempt?.usuario_id
      ?? r.two_factor_attempt?.usuario_id
      ?? r.password_reset_attempt?.usuario_id
      ?? r.forbidden_activity_log?.usuario_id
      ?? null;

    const ids = [...new Set(rows.map(donoDe).filter((x): x is string => !!x))];
    const emails = ids.length
      ? await prisma.usuario.findMany({ where: { id: { in: ids } }, select: { id: true, email: true } })
      : [];
    const emailDe = new Map(emails.map(u => [u.id, u.email]));

    return rows.map(r => ({
      id: r.id,
      createdAt: r.created_at,
      deviceDetailId: r.device_detail_id,
      usuarioId: donoDe(r),
      usuarioEmail: (() => { const u = donoDe(r); return u ? (emailDe.get(u) ?? null) : null; })(),
      sessionId: r.sessao_id,
      loginAttemptId: r.login_attempt_id,
      twoFactorAttemptId: r.two_factor_attempt_id,
      passwordResetAttemptId: r.password_reset_attempt_id,
      forbiddenActivityLogId: r.forbidden_user_activity_log_id,
      riskScore: r.risk_score,
      reason: r.reason,
      autoActionTaken: r.auto_action_taken,
      reviewedBy: r.reviewed_by,
      reviewedByEmail: r.reviewer?.email ?? null,
      reviewedAt: r.reviewed_at,
      reviewNote: r.review_note,
      details: SecurityAlertService.detalheGravado(r.details, r.reason),
    }));
  }

  static async getAutoActionLogs(
    range: DashboardTimeRange = {},
    limit = 500,
    filters: { 
      actionType?: string;
      actionStatus?: string;
      deviceDetailId?: string;
      usuarioId?: string;
      riskScore?: number;
      threatReason?: string;
      reviewed?: 'true' | 'false';
    } = {}
  ): Promise<{
    id: string;
    executedAt: Date;
    suspiciousActivityLogId: string;
    actionType: string;
    actionStatus: string;
    deviceDetailId: string | null; // Made optional for IP spoofing from unknown devices
    usuarioId: string | null;
    usuarioEmail: string | null;
    ipAddress: string | null;
    riskScore: number;
    threatReason: string;
    actionResult: any;
    sessionId: string | null;
    loginAttemptId: string | null;
    twoFactorAttemptId: string | null;
    passwordResetAttemptId: string | null;
    executionTimeMs: number | null;
    errorMessage: string | null;
    reviewedBy: string | null;
    reviewedByEmail: string | null;
    reviewedAt: Date | null;
    reviewNote: string | null;
  }[]> {
    const { start, end } = resolveRange(range);

    const where: any = { executed_at: { gte: start, lte: end } };
    if (filters.actionType) where.action_type = { contains: filters.actionType, mode: 'insensitive' };
    if (filters.actionStatus) where.action_status = filters.actionStatus;
    if (filters.deviceDetailId) where.device_detail_id = filters.deviceDetailId;
    if (filters.usuarioId) where.usuario_id = { in: await usuarioIdsDoFiltro(filters.usuarioId) };
    if (filters.riskScore != null) where.risk_score = { gte: filters.riskScore };
    if (filters.threatReason) where.threat_reason = { contains: filters.threatReason, mode: 'insensitive' };
    if (filters.reviewed === 'true') where.reviewed_by = { not: null };
    if (filters.reviewed === 'false') where.reviewed_by = null;

    const rows = await prisma.autoActionLog.findMany({
      where,
      orderBy: { executed_at: 'desc' },
      take: limit,
      include: {
        usuario: { select: { email: true } },
        reviewer: { select: { email: true } },
      },
    });

    return rows.map(r => ({
      id: r.id,
      executedAt: r.executed_at,
      suspiciousActivityLogId: r.suspicious_activity_log_id,
      actionType: r.action_type,
      actionStatus: r.action_status,
      deviceDetailId: r.device_detail_id,
      usuarioId: r.usuario_id,
      usuarioEmail: r.usuario?.email ?? null,
      ipAddress: r.ip_address,
      riskScore: r.risk_score,
      threatReason: r.threat_reason,
      actionResult: r.action_result,
      sessionId: r.sessao_id,
      loginAttemptId: r.login_attempt_id,
      twoFactorAttemptId: r.two_factor_attempt_id,
      passwordResetAttemptId: r.password_reset_attempt_id,
      executionTimeMs: r.execution_time_ms,
      errorMessage: r.error_message,
      reviewedBy: r.reviewed_by,
      reviewedByEmail: r.reviewer?.email ?? null,
      reviewedAt: r.reviewed_at,
      reviewNote: r.review_note,
    }));
  }

  static async getSuspiciousActivityReasonSuggestions(query: string): Promise<string[]> {
    if (!query || query.length < 1) return [];

    const reasons = await prisma.$queryRaw<Array<{ reason: string }>>`
      SELECT DISTINCT reason
      FROM suspicious_activity_log
      WHERE reason ILIKE ${'%' + query + '%'}
        AND created_at >= NOW() - INTERVAL '90 days'
      ORDER BY reason
      LIMIT 10
    `;

    return reasons.map(r => r.reason);
  }

  static async getAutoActionTypeSuggestions(query: string): Promise<string[]> {
    if (!query || query.length < 1) return [];

    const types = await prisma.$queryRaw<Array<{ action_type: string }>>`
      SELECT DISTINCT action_type
      FROM auto_action_log
      WHERE action_type ILIKE ${'%' + query + '%'}
        AND executed_at >= NOW() - INTERVAL '90 days'
      ORDER BY action_type
      LIMIT 10
    `;

    return types.map(t => t.action_type);
  }

  static async reviewSuspiciousActivity(
    id: string,
    reviewedBy: string,
    reviewNote?: string
  ): Promise<void> {
    await prisma.suspiciousActivityLog.update({
      where: { id },
      data: {
        reviewed_by: reviewedBy,
        reviewed_at: new Date(),
        review_note: reviewNote || null,
      },
    });
  }

  static async reviewAutoAction(
    id: string,
    reviewedBy: string,
    reviewNote?: string
  ): Promise<void> {
    await prisma.autoActionLog.update({
      where: { id },
      data: {
        reviewed_by: reviewedBy,
        reviewed_at: new Date(),
        review_note: reviewNote || null,
      },
    });
  }

  /**
   * Incidentes de TROCA DE DISPOSITIVO: sessões revogadas por
   * `fingerprint_mismatch`, com o dispositivo LEGÍTIMO (o que estava preso à
   * sessão) e o SUSPEITO (o que tentou usar o cookie) lado a lado, e as
   * diferenças campo a campo já calculadas. Os dois já existiam em
   * `sessao_detail` (device_detail_id e suspicious_device_id); aqui eles são
   * cruzados para o dashboard poder mostrar um ao lado do outro sem o operador
   * abrir dois device views na mão.
   */
  static async getDeviceSwaps(days = 90, limit = 100): Promise<DeviceSwapIncident[]> {
    const since = new Date(Date.now() - days * 24 * 60 * 60 * 1000);
    const DEVICE_SELECT = {
      id: true, fingerprint_hash: true, user_agent: true, device_type: true,
      screen_resolution: true, screen_color_depth: true, pixel_ratio: true,
      mac_address: true, created_at: true,
    } as const;

    const rows = await prisma.sessaoDetail.findMany({
      where: {
        revoked_reason: 'fingerprint_mismatch',
        suspicious_device_id: { not: null },
        revoked_at: { gte: since },
      },
      orderBy: { revoked_at: 'desc' },
      take: limit,
      include: {
        usuario: { select: { email: true, username_slug: true } },
        device_detail: { select: DEVICE_SELECT },
        suspicious_device: { select: DEVICE_SELECT },
      },
    });

    const CAMPOS: { campo: keyof DeviceSwapDevice; label: string }[] = [
      { campo: 'user_agent',         label: 'User-Agent' },
      { campo: 'device_type',        label: 'Tipo' },
      { campo: 'screen_resolution',  label: 'Resolução' },
      { campo: 'screen_color_depth', label: 'Profundidade de cor' },
      { campo: 'pixel_ratio',        label: 'Pixel ratio' },
      { campo: 'mac_address',        label: 'MAC' },
      { campo: 'fingerprint_hash',   label: 'Fingerprint' },
    ];
    const norm = (v: unknown): string | null =>
      v === null || v === undefined ? null : String(v);

    return rows.map((r) => {
      const legit = r.device_detail as DeviceSwapDevice | null;
      const susp = r.suspicious_device as DeviceSwapDevice | null;
      const diferencas = CAMPOS.flatMap(({ campo, label }) => {
        const a = norm(legit?.[campo]);
        const b = norm(susp?.[campo]);
        return a === b ? [] : [{ campo: String(campo), label, legitimo: a, suspeito: b }];
      });
      return {
        sessaoDetailId: r.id,
        sessaoId: r.sessao_id,
        usuarioId: r.usuario_id,
        email: r.usuario?.email ?? null,
        usernameSlug: r.usuario?.username_slug ?? null,
        revokedAt: r.revoked_at,
        legitimo: legit,
        suspeito: susp,
        diferencas,
      };
    });
  }
}

export interface DeviceSwapDevice {
  id: string;
  fingerprint_hash: string | null;
  user_agent: string | null;
  device_type: string | null;
  screen_resolution: string | null;
  screen_color_depth: number | null;
  pixel_ratio: unknown;
  mac_address: string | null;
  created_at: Date;
}

export interface DeviceSwapIncident {
  sessaoDetailId: string;
  sessaoId: string | null;
  usuarioId: string | null;
  email: string | null;
  usernameSlug: string | null;
  revokedAt: Date | null;
  legitimo: DeviceSwapDevice | null;
  suspeito: DeviceSwapDevice | null;
  diferencas: { campo: string; label: string; legitimo: string | null; suspeito: string | null }[];
}

export default SecurityDashboardService;
