"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
Object.defineProperty(exports, "__esModule", { value: true });
exports.SecurityDashboardService = void 0;
const prismaClient_1 = require("../../prismaClient");
const client_1 = require("@prisma/client");
const twoFactorHistoryService_1 = require("../auth/twoFactorHistoryService");
function resolveRange(range = {}) {
    const end = range.endDate ?? new Date();
    const start = range.startDate ??
        new Date(end.getTime() - (range.days ?? 30) * 24 * 60 * 60 * 1000);
    return { start, end };
}
// ─── Service ──────────────────────────────────────────────────────────────────
class SecurityDashboardService {
    /**
     * System-wide security overview for the given time range.
     * Intended for admin dashboards — all users aggregated.
     */
    static async getSystemOverview(range = {}) {
        const { start, end } = resolveRange(range);
        const [totalAccounts, newAccounts, bannedAccounts, deletedAccounts, twoFactorEnabledCount, activeSessions, revokedSessions, trustedDeviceSessions, loginAttempts, twoFactorAttempts, passwordResets, lockoutsInPeriod, activeLockouts, uniqueLockedUsers, suspiciousEvents, activeForbidden, forbiddenInPeriod, unforbiddenInPeriod,] = await Promise.all([
            prismaClient_1.prisma.usuario.count(),
            prismaClient_1.prisma.usuario.count({ where: { created_at: { gte: start, lte: end } } }),
            prismaClient_1.prisma.usuario.count({ where: { banned: true } }),
            prismaClient_1.prisma.usuario.count({ where: { deleted_at: { not: null } } }),
            prismaClient_1.prisma.$queryRaw `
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
            prismaClient_1.prisma.sessao.count({ where: { expires_at: { gt: new Date() }, revoked: false } }),
            prismaClient_1.prisma.sessao.findMany({
                where: { revoked: true, revoked_at: { gte: start, lte: end } },
                select: { revoked_reason: true },
            }),
            prismaClient_1.prisma.sessao.count({
                where: { trusted_device: true, expires_at: { gt: new Date() }, revoked: false },
            }),
            prismaClient_1.prisma.loginAttempt.findMany({
                where: { attempt_time: { gte: start, lte: end } },
                select: { success: true, failure_reason: true },
            }),
            prismaClient_1.prisma.twoFactorAttempt.findMany({
                where: { created_at: { gte: start, lte: end } },
                select: { success: true, failure_reason: true },
            }),
            prismaClient_1.prisma.passwordResetAttempt.findMany({
                where: { attempted_at: { gte: start, lte: end } },
                select: { success: true },
            }),
            prismaClient_1.prisma.usuarioLockout.count({ where: { locked_at: { gte: start, lte: end } } }),
            prismaClient_1.prisma.usuarioLockout.count({ where: { locked_until: { gt: new Date() } } }),
            prismaClient_1.prisma.usuarioLockout.findMany({
                where: { locked_at: { gte: start, lte: end } },
                select: { usuario_id: true },
                distinct: ['usuario_id'],
            }),
            prismaClient_1.prisma.suspiciousActivityLog.findMany({
                where: { created_at: { gte: start, lte: end } },
                select: { device_detail_id: true, sessao_id: true },
            }),
            prismaClient_1.prisma.usuarioForbiddenDevice.count({ where: { unforbidden: false } }),
            prismaClient_1.prisma.usuarioForbiddenDevice.count({
                where: { timestamp: { gte: start, lte: end } },
            }),
            prismaClient_1.prisma.usuarioForbiddenDevice.count({
                where: { unforbidden: true, timestamp: { gte: start, lte: end } },
            }),
        ]);
        const revocationBreakdown = {};
        for (const s of revokedSessions) {
            const key = s.revoked_reason ?? 'unknown';
            revocationBreakdown[key] = (revocationBreakdown[key] ?? 0) + 1;
        }
        const loginFailureBreakdown = {};
        let loginSuccessful = 0;
        for (const a of loginAttempts) {
            if (a.success) {
                loginSuccessful++;
            }
            else {
                const key = a.failure_reason ?? 'unknown';
                loginFailureBreakdown[key] = (loginFailureBreakdown[key] ?? 0) + 1;
            }
        }
        const tfaFailureBreakdown = {};
        let tfaSuccessful = 0;
        for (const a of twoFactorAttempts) {
            if (a.success) {
                tfaSuccessful++;
            }
            else {
                const key = a.failure_reason ?? 'unknown';
                tfaFailureBreakdown[key] = (tfaFailureBreakdown[key] ?? 0) + 1;
            }
        }
        const prSuccessful = passwordResets.filter(p => p.success).length;
        const uniqueSuspiciousDevices = new Set(suspiciousEvents.map(e => e.device_detail_id)).size;
        const uniqueSuspiciousSessions = new Set(suspiciousEvents.filter(e => e.sessao_id != null).map(e => e.sessao_id)).size;
        return {
            range: { start, end },
            accounts: {
                total: totalAccounts,
                newInPeriod: newAccounts,
                banned: bannedAccounts,
                deleted: deletedAccounts,
                twoFactorEnabled: twoFactorEnabledCount,
                twoFactorEnabledPct: totalAccounts > 0
                    ? Math.round((twoFactorEnabledCount / totalAccounts) * 100 * 10) / 10
                    : 0,
            },
            sessions: {
                activeSessions,
                revokedInPeriod: revokedSessions.length,
                revocationBreakdown,
                trustedDeviceSessions,
            },
            loginAttempts: {
                total: loginAttempts.length,
                successful: loginSuccessful,
                failed: loginAttempts.length - loginSuccessful,
                failureRate: loginAttempts.length > 0
                    ? Math.round(((loginAttempts.length - loginSuccessful) / loginAttempts.length) * 100 * 10) / 10
                    : 0,
                failureBreakdown: loginFailureBreakdown,
            },
            twoFactorAttempts: {
                total: twoFactorAttempts.length,
                successful: tfaSuccessful,
                failed: twoFactorAttempts.length - tfaSuccessful,
                failureRate: twoFactorAttempts.length > 0
                    ? Math.round(((twoFactorAttempts.length - tfaSuccessful) / twoFactorAttempts.length) * 100 * 10) / 10
                    : 0,
                failureBreakdown: tfaFailureBreakdown,
            },
            passwordResets: {
                total: passwordResets.length,
                successful: prSuccessful,
                failed: passwordResets.length - prSuccessful,
                failureRate: passwordResets.length > 0
                    ? Math.round(((passwordResets.length - prSuccessful) / passwordResets.length) * 100 * 10) / 10
                    : 0,
            },
            lockouts: {
                total: lockoutsInPeriod,
                activeRightNow: activeLockouts,
                uniqueUsers: uniqueLockedUsers.length,
            },
            suspiciousActivity: {
                total: suspiciousEvents.length,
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
    static async getTopRiskUsers(range = {}, limit = 20) {
        const { start, end } = resolveRange(range);
        const [users, loginFails, lockouts, revokedSessions, tfaFails] = await Promise.all([
            prismaClient_1.prisma.usuario.findMany({ select: { id: true, email: true } }),
            prismaClient_1.prisma.loginAttempt.groupBy({
                by: ['usuario_id'],
                where: { success: false, attempt_time: { gte: start, lte: end }, usuario_id: { not: null } },
                _count: { _all: true },
            }),
            prismaClient_1.prisma.usuarioLockout.groupBy({
                by: ['usuario_id'],
                where: { locked_at: { gte: start, lte: end } },
                _count: { _all: true },
            }),
            prismaClient_1.prisma.sessao.groupBy({
                by: ['usuario_id'],
                where: { revoked: true, revoked_at: { gte: start, lte: end } },
                _count: { _all: true },
            }),
            prismaClient_1.prisma.twoFactorAttempt.groupBy({
                by: ['usuario_id'],
                where: { success: false, created_at: { gte: start, lte: end } },
                _count: { _all: true },
            }),
        ]);
        // suspicious_activity_log links to device_detail, not directly to usuario —
        // resolve via linked session or login attempt
        const suspiciousRaw = await prismaClient_1.prisma.suspiciousActivityLog.findMany({
            where: { created_at: { gte: start, lte: end } },
            select: {
                sessao: { select: { usuario_id: true } },
                login_attempt: { select: { usuario_id: true } },
            },
        });
        const suspiciousCountByUser = {};
        for (const e of suspiciousRaw) {
            const uid = e.sessao?.usuario_id ?? e.login_attempt?.usuario_id;
            if (uid)
                suspiciousCountByUser[uid] = (suspiciousCountByUser[uid] ?? 0) + 1;
        }
        const loginFailMap = {};
        for (const r of loginFails)
            if (r.usuario_id)
                loginFailMap[r.usuario_id] = r._count._all;
        const lockoutMap = {};
        for (const r of lockouts)
            lockoutMap[r.usuario_id] = r._count._all;
        const revokedMap = {};
        for (const r of revokedSessions)
            revokedMap[r.usuario_id] = r._count._all;
        const tfaFailMap = {};
        for (const r of tfaFails)
            tfaFailMap[r.usuario_id] = r._count._all;
        const scored = users.map(u => {
            const failedLogins = loginFailMap[u.id] ?? 0;
            const userLockouts = lockoutMap[u.id] ?? 0;
            const suspiciousDeviceEvents = suspiciousCountByUser[u.id] ?? 0;
            const userRevokedSessions = revokedMap[u.id] ?? 0;
            const failedTwoFactor = tfaFailMap[u.id] ?? 0;
            const riskScore = failedLogins * 2 +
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
    static async getLoginTimeline(range = {}) {
        const { start, end } = resolveRange(range);
        const attempts = await prismaClient_1.prisma.loginAttempt.findMany({
            where: { attempt_time: { gte: start, lte: end } },
            select: { success: true, attempt_time: true },
            orderBy: { attempt_time: 'asc' },
        });
        const map = {};
        for (const a of attempts) {
            const day = a.attempt_time.toISOString().split('T')[0];
            if (!map[day])
                map[day] = { date: day, successful: 0, failed: 0, total: 0 };
            map[day].total++;
            if (a.success)
                map[day].successful++;
            else
                map[day].failed++;
        }
        return Object.values(map);
    }
    /**
     * Daily suspicious device activity counts for the period.
     */
    static async getSuspiciousActivityTimeline(range = {}) {
        const { start, end } = resolveRange(range);
        const events = await prismaClient_1.prisma.suspiciousActivityLog.findMany({
            where: { created_at: { gte: start, lte: end } },
            select: { created_at: true, device_detail_id: true },
            orderBy: { created_at: 'asc' },
        });
        const map = {};
        for (const e of events) {
            const day = e.created_at.toISOString().split('T')[0];
            if (!map[day])
                map[day] = { count: 0, devices: new Set() };
            map[day].count++;
            if (e.device_detail_id) {
                map[day].devices.add(e.device_detail_id);
            }
        }
        return Object.entries(map).map(([date, v]) => ({
            date,
            count: v.count,
            uniqueDevices: v.devices.size,
        }));
    }
    /**
     * The most recently revoked sessions across all users, ordered newest first.
     */
    static async getRecentlyRevokedSessions(range = {}, limit = 50) {
        const { start, end } = resolveRange(range);
        const rows = await prismaClient_1.prisma.sessao.findMany({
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
            revokedAt: r.revoked_at,
            revokedReason: r.revoked_reason,
            ipAddress: r.ip_address,
            deviceType: r.device_type,
        }));
    }
    /**
     * Users whose accounts are locked right now (locked_until > now).
     */
    static async getActiveLockouts() {
        const rows = await prismaClient_1.prisma.usuarioLockout.findMany({
            where: { locked_until: { gt: new Date() } },
            orderBy: { locked_at: 'desc' },
            include: { usuario: { select: { email: true } } },
        });
        return rows.map(r => ({
            lockoutId: r.id,
            usuarioId: r.usuario_id,
            email: r.usuario.email,
            lockedAt: r.locked_at,
            lockedUntil: r.locked_until,
        }));
    }
    /**
     * All actively forbidden devices across all users, newest first.
     */
    static async getActiveBlacklistedDevices(limit = 100) {
        const rows = await prismaClient_1.prisma.usuarioForbiddenDevice.findMany({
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
    static async getDeviceDetail(deviceDetailId) {
        const row = await prismaClient_1.prisma.deviceDetail.findUnique({ where: { id: deviceDetailId } });
        if (!row)
            return null;
        return {
            id: row.id,
            fingerprintHash: row.fingerprint_hash ?? null,
            macAddress: row.mac_address ?? null,
            userAgent: row.user_agent ?? null,
            deviceType: row.device_type ?? null,
            screenResolution: row.screen_resolution ?? null,
            screenColorDepth: row.screen_color_depth ?? null,
            pixelRatio: row.pixel_ratio != null ? String(row.pixel_ratio) : null,
            createdAt: row.created_at,
        };
    }
    static async getTwoFactorAttempts(range = {}, limit = 200) {
        const { start, end } = resolveRange(range);
        const rows = await prismaClient_1.prisma.twoFactorAttempt.findMany({
            where: { created_at: { gte: start, lte: end } },
            orderBy: { created_at: 'desc' },
            take: limit,
            include: {
                usuario: { select: { email: true } },
            },
        });
        return rows.map(r => ({
            id: r.id,
            email: r.usuario?.email ?? '—',
            attemptType: r.attempt_type,
            success: r.success,
            failureReason: r.failure_reason ?? null,
            createdAt: r.created_at,
        }));
    }
    static async getSuspiciousActivities(range = {}, limit = 200) {
        const { start, end } = resolveRange(range);
        const rows = await prismaClient_1.prisma.suspiciousActivityLog.findMany({
            where: { created_at: { gte: start, lte: end } },
            orderBy: { created_at: 'desc' },
            take: limit,
            include: {
                device_detail: { select: { device_type: true, user_agent: true } },
                sessao: { select: { ip_address: true, device_type: true } },
                login_attempt: { select: { email: true, failure_reason: true } },
                two_factor_attempt: { select: { attempt_type: true, failure_reason: true } },
                password_reset_attempt: { select: { email: true, failure_reason: true } },
                forbidden_activity_log: { select: { http_method: true, endpoint: true } },
            },
        });
        return rows.map(r => {
            // Derive activity type and description from whichever relation is populated
            let activityType = 'unknown';
            let description = null;
            let email = null;
            if (r.login_attempt) {
                activityType = 'login_attempt';
                email = r.login_attempt.email ?? null;
                description = r.login_attempt.failure_reason ?? null;
            }
            else if (r.two_factor_attempt) {
                activityType = `2fa_${r.two_factor_attempt.attempt_type ?? 'attempt'}`;
                description = r.two_factor_attempt.failure_reason ?? null;
            }
            else if (r.password_reset_attempt) {
                activityType = 'password_reset';
                email = r.password_reset_attempt.email ?? null;
                description = r.password_reset_attempt.failure_reason ?? null;
            }
            else if (r.forbidden_activity_log) {
                activityType = 'forbidden_access';
                description = `${r.forbidden_activity_log.http_method ?? ''} ${r.forbidden_activity_log.endpoint ?? ''}`.trim() || null;
            }
            else if (r.sessao_id) {
                activityType = 'session_anomaly';
            }
            return {
                id: r.id,
                email,
                activityType,
                description,
                ipAddress: r.sessao?.ip_address ?? null,
                deviceType: r.device_detail?.device_type ?? r.sessao?.device_type ?? null,
                userAgent: r.device_detail?.user_agent ?? null,
                createdAt: r.created_at,
            };
        });
    }
    static async getUserDetail(usuarioId) {
        const row = await prismaClient_1.prisma.usuario.findUnique({
            where: { id: usuarioId },
            select: {
                id: true, email: true, username_slug: true,
                banned: true, email_validado: true,
                created_at: true, deleted_at: true,
                usuario_nomes: { orderBy: { timestamp: 'desc' }, take: 1, select: { nome: true } },
            },
        });
        if (!row)
            return null;
        const two_factor_enabled = await (0, twoFactorHistoryService_1.getTwoFactorEnabled)(usuarioId);
        return {
            id: row.id,
            email: row.email,
            username_slug: row.username_slug,
            banned: row.banned,
            email_validado: row.email_validado,
            two_factor_enabled,
            created_at: row.created_at,
            deleted_at: row.deleted_at,
            nome: row.usuario_nomes[0]?.nome ?? null,
        };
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
    static async getTableRecord(tableName, tableId) {
        // Validate against the tabela catalogue — this is the security whitelist.
        const allowed = await prismaClient_1.prisma.$queryRaw `
      SELECT nome FROM tabela WHERE nome = ${tableName} LIMIT 1
    `;
        if (!allowed.length)
            return null;
        // Detect the primary key column (usually 'id') via information_schema.
        const pkCols = await prismaClient_1.prisma.$queryRaw `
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
        const pkCol = pkCols[0]?.column_name ?? 'id';
        // Columns that must never be sent to the client, keyed by table name.
        const HIDDEN_COLUMNS = {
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
            usuario_password: ['hash'],
            password_reset_token: ['token_hash'],
        };
        // Ordered list of all columns for this table.
        const colRows = await prismaClient_1.prisma.$queryRaw `
      SELECT column_name
      FROM information_schema.columns
      WHERE table_schema = 'public'
        AND table_name   = ${tableName}
      ORDER BY ordinal_position
    `;
        const hidden = new Set(HIDDEN_COLUMNS[tableName] ?? []);
        const columns = colRows.map(c => c.column_name).filter(c => !hidden.has(c));
        if (!columns.length)
            return null;
        // Determine whether the PK is a UUID type so we can cast safely.
        const pkTypeRows = await prismaClient_1.prisma.$queryRaw `
      SELECT data_type
      FROM information_schema.columns
      WHERE table_schema = 'public'
        AND table_name   = ${tableName}
        AND column_name  = ${pkCol}
      LIMIT 1
    `;
        const pkIsUuid = (pkTypeRows[0]?.data_type ?? '').toLowerCase().includes('uuid');
        // Fetch the row. Use a safe identifier-quoting approach via format().
        const rows = pkIsUuid
            ? await prismaClient_1.prisma.$queryRaw `
          SELECT * FROM public.${client_1.Prisma.raw(`"${tableName}"`)}
          WHERE ${client_1.Prisma.raw(`"${pkCol}"`)} = ${tableId}::uuid
          LIMIT 1
        `
            : await prismaClient_1.prisma.$queryRaw `
          SELECT * FROM public.${client_1.Prisma.raw(`"${tableName}"`)}
          WHERE ${client_1.Prisma.raw(`"${pkCol}"`)} = ${tableId}
          LIMIT 1
        `;
        if (!rows.length)
            return null;
        const row = rows[0];
        // ── Virtual FK columns for the usuario table ──────────────────────────────
        // The history tables (usuario_nomes, usuario_two_factor_enabled,
        // usuario_two_factor_required) don't have back-pointer FKs on the usuario
        // row itself, so we synthesise virtual columns pointing to the latest record
        // in each history table so the frontend can drill down into them.
        if (tableName === 'usuario') {
            const userId = String(row['id']);
            const [latestNome, latestMobileEnabled, latestMobileRequired, latestEmailEnabled, latestSocialProfile, latestWhatsapp] = await Promise.all([
                prismaClient_1.prisma.$queryRaw `
          SELECT id FROM usuario_nome
          WHERE usuario_id = ${userId}::uuid
          ORDER BY timestamp DESC LIMIT 1
        `,
                prismaClient_1.prisma.$queryRaw `
          SELECT id FROM usuario_two_factor_mobile_enabled
          WHERE usuario_id = ${userId}::uuid
          ORDER BY activated_at DESC NULLS LAST LIMIT 1
        `,
                prismaClient_1.prisma.$queryRaw `
          SELECT id FROM usuario_two_factor_mobile_required
          WHERE usuario_id = ${userId}::uuid
          ORDER BY activated_at DESC NULLS LAST LIMIT 1
        `,
                prismaClient_1.prisma.$queryRaw `
          SELECT id FROM usuario_two_factor_email_enabled
          WHERE usuario_id = ${userId}::uuid
          ORDER BY activated_at DESC NULLS LAST LIMIT 1
        `,
                prismaClient_1.prisma.$queryRaw `
          SELECT id FROM usuario_social_profile
          WHERE usuario_id = ${userId}::uuid AND deleted_at IS NULL
          ORDER BY added_at DESC LIMIT 1
        `,
                prismaClient_1.prisma.$queryRaw `
          SELECT id FROM usuario_whatsapp
          WHERE usuario_id = ${userId}::uuid AND deleted_at IS NULL
          ORDER BY added_at DESC LIMIT 1
        `,
            ]);
            row['nome_id'] = latestNome[0]?.id ?? null;
            row['mobile_2fa_enabled_id'] = latestMobileEnabled[0]?.id ?? null;
            row['mobile_2fa_required_id'] = latestMobileRequired[0]?.id ?? null;
            row['email_2fa_enabled_id'] = latestEmailEnabled[0]?.id ?? null;
            row['social_profile_id'] = latestSocialProfile[0]?.id ?? null;
            row['whatsapp_id'] = latestWhatsapp[0]?.id ?? null;
            columns.push('nome_id', 'mobile_2fa_enabled_id', 'mobile_2fa_required_id', 'email_2fa_enabled_id', 'social_profile_id', 'whatsapp_id');
        }
        // ── FK label resolution ───────────────────────────────────────────────────
        // For each FK column in this table, try to fetch a human-readable label
        // from the referenced table using a priority-ordered list of label columns.
        const LABEL_COLUMNS = {
            usuario: ['email', 'username_slug'],
            grupo: ['username_slug'],
            funcionalidade: ['funcionalidade'],
            acesso: ['acesso'],
            produto: ['id'],
            post: ['id'],
            imagem: ['id'],
            endereco: ['nome'],
            tag: ['nome'],
            tabela: ['nome'],
            sessao: ['id'],
            sessao_detail: ['id'],
            device_detail: ['user_agent'],
            login_attempt: ['email'],
            two_factor_attempt: ['id'],
            password_reset_attempt: ['email'],
            password_reset_token: ['id'],
            usuario_lockout: ['id'],
            compra: ['id'],
            especie: ['id'],
            produto_tipo: ['id'],
            post_unidade: ['id'],
            flag_reason: ['id'],
            usuario_nome: ['nome'],
            usuario_social_profile: ['social_profile'],
            usuario_whatsapp: ['whatsapp_number'],
            usuario_two_factor_mobile_enabled: ['id'],
            usuario_two_factor_mobile_required: ['id'],
            usuario_two_factor_email_enabled: ['id'],
            usuario_trusted_device: ['id'],
            usuario_forbidden_device: ['id'],
            usuario_password: ['id'],
        };
        // Query all FK constraints for this table at once.
        const fkRows = await prismaClient_1.prisma.$queryRaw `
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
        const fkLabels = {};
        const fkMap = {};
        await Promise.all(fkRows.map(async (fk) => {
            const rawVal = row[fk.column_name];
            if (rawVal === null || rawVal === undefined)
                return;
            // Always record the FK mapping regardless of whether a label is found.
            fkMap[fk.column_name] = { foreignTable: fk.foreign_table, foreignColumn: fk.foreign_column };
            const labelCols = LABEL_COLUMNS[fk.foreign_table];
            if (!labelCols)
                return;
            // Try each candidate label column in priority order.
            for (const labelCol of labelCols) {
                try {
                    const labelRows = await prismaClient_1.prisma.$queryRaw `
              SELECT ${client_1.Prisma.raw(`"${labelCol}"`)}
              FROM public.${client_1.Prisma.raw(`"${fk.foreign_table}"`)}
              WHERE ${client_1.Prisma.raw(`"${fk.foreign_column}"`)} = ${String(rawVal)}::uuid
              LIMIT 1
            `;
                    const label = labelRows[0]?.[labelCol];
                    if (label !== null && label !== undefined && String(label) !== String(rawVal)) {
                        fkLabels[fk.column_name] = String(label);
                        break;
                    }
                }
                catch {
                    // Non-UUID FK or missing column — skip silently.
                }
            }
        }));
        // Register the virtual FK columns so the frontend renders them as links.
        if (tableName === 'usuario') {
            if (row['nome_id'] != null) {
                fkMap['nome_id'] = { foreignTable: 'usuario_nome', foreignColumn: 'id' };
                const nomeRow = await prismaClient_1.prisma.$queryRaw `
          SELECT nome FROM usuario_nome WHERE id = ${String(row['nome_id'])}::uuid LIMIT 1
        `.catch(() => []);
                if (nomeRow[0])
                    fkLabels['nome_id'] = nomeRow[0].nome;
            }
            if (row['mobile_2fa_enabled_id'] != null) {
                fkMap['mobile_2fa_enabled_id'] = { foreignTable: 'usuario_two_factor_mobile_enabled', foreignColumn: 'id' };
                const r = await prismaClient_1.prisma.$queryRaw `
          SELECT enabled FROM usuario_two_factor_mobile_enabled WHERE id = ${String(row['mobile_2fa_enabled_id'])}::uuid LIMIT 1
        `.catch(() => []);
                if (r[0])
                    fkLabels['mobile_2fa_enabled_id'] = r[0].enabled ? 'App: Ativo' : 'App: Inativo';
            }
            if (row['mobile_2fa_required_id'] != null) {
                fkMap['mobile_2fa_required_id'] = { foreignTable: 'usuario_two_factor_mobile_required', foreignColumn: 'id' };
                const r = await prismaClient_1.prisma.$queryRaw `
          SELECT required FROM usuario_two_factor_mobile_required WHERE id = ${String(row['mobile_2fa_required_id'])}::uuid LIMIT 1
        `.catch(() => []);
                if (r[0])
                    fkLabels['mobile_2fa_required_id'] = r[0].required ? 'App: Obrigatório' : 'App: Opcional';
            }
            if (row['email_2fa_enabled_id'] != null) {
                fkMap['email_2fa_enabled_id'] = { foreignTable: 'usuario_two_factor_email_enabled', foreignColumn: 'id' };
                const r = await prismaClient_1.prisma.$queryRaw `
          SELECT enabled FROM usuario_two_factor_email_enabled WHERE id = ${String(row['email_2fa_enabled_id'])}::uuid LIMIT 1
        `.catch(() => []);
                if (r[0])
                    fkLabels['email_2fa_enabled_id'] = r[0].enabled ? 'Email: Ativo' : 'Email: Inativo';
            }
            if (row['social_profile_id'] != null) {
                fkMap['social_profile_id'] = { foreignTable: 'usuario_social_profile', foreignColumn: 'id' };
                const spRow = await prismaClient_1.prisma.$queryRaw `
          SELECT social_profile FROM usuario_social_profile WHERE id = ${String(row['social_profile_id'])}::uuid LIMIT 1
        `.catch(() => []);
                if (spRow[0])
                    fkLabels['social_profile_id'] = spRow[0].social_profile;
            }
            if (row['whatsapp_id'] != null) {
                fkMap['whatsapp_id'] = { foreignTable: 'usuario_whatsapp', foreignColumn: 'id' };
                const waRow = await prismaClient_1.prisma.$queryRaw `
          SELECT whatsapp_number FROM usuario_whatsapp WHERE id = ${String(row['whatsapp_id'])}::uuid LIMIT 1
        `.catch(() => []);
                if (waRow[0])
                    fkLabels['whatsapp_id'] = waRow[0].whatsapp_number;
            }
        }
        return { tableName, tableId, columns, row, fkLabels, fkMap };
    }
    static async getActivityLogs(range = {}, limit = 500, filters = {}) {
        const { start, end } = resolveRange(range);
        const where = { timestamp: { gte: start, lte: end } };
        if (filters.usuarioId)
            where.usuario_id = filters.usuarioId;
        if (filters.deviceDetailId)
            where.device_detail_id = filters.deviceDetailId;
        if (filters.ipAddress)
            where.ip_address = filters.ipAddress;
        if (filters.httpMethod)
            where.http_method = filters.httpMethod;
        if (filters.statusCode != null)
            where.status_code = filters.statusCode;
        if (filters.endpoint)
            where.endpoint = { contains: filters.endpoint, mode: 'insensitive' };
        let rows = await prismaClient_1.prisma.userActivityLog.findMany({
            where,
            orderBy: { timestamp: 'desc' },
            take: limit,
            include: {
                usuario: { select: { email: true } },
                tabela_modificada: { include: { tabela: true } },
            },
        });
        // Filter by tableName after fetching (since it's a nested field)
        if (filters.tableName) {
            rows = rows.filter(r => r.tabela_modificada?.tabela?.nome === filters.tableName);
        }
        return rows.map(r => {
            const tableId = r.tabela_modificada?.id_na_tabela_modificada ?? null;
            const tableName = r.tabela_modificada?.tabela?.nome ?? null;
            // Debug logging for specific table
            if (tableName === 'usuario_lockout' && !tableId) {
                console.warn('[getActivityLogs] Missing tableId for usuario_lockout:', {
                    activityLogId: r.id,
                    tabelaModificada: r.tabela_modificada ? {
                        id: r.tabela_modificada.id,
                        id_na_tabela_modificada: r.tabela_modificada.id_na_tabela_modificada,
                        tabela_id: r.tabela_modificada.tabela_id,
                    } : null,
                });
            }
            return {
                id: r.id,
                timestamp: r.timestamp,
                usuarioId: r.usuario_id,
                email: r.usuario.email,
                deviceDetailId: r.device_detail_id,
                ipAddress: r.ip_address,
                httpMethod: r.http_method,
                endpoint: r.endpoint,
                statusCode: r.status_code,
                tableName,
                tableId,
            };
        });
    }
    static async getActivityLogUserSuggestions(query, limit = 10) {
        // Get unique users from recent activity logs matching the query
        const users = await prismaClient_1.prisma.$queryRaw `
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
    static async getActivityLogTableSuggestions(query) {
        // Get unique table names from activity logs matching the query
        const tables = await prismaClient_1.prisma.$queryRaw `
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
    static async getUserSecurityProfile(usuarioId, days = 30) {
        const { ActivityLogService } = await Promise.resolve().then(() => __importStar(require('./activityLogService')));
        const [user, activeSessions, revokedSessions, forbiddenDevices, stats] = await Promise.all([
            prismaClient_1.prisma.usuario.findUniqueOrThrow({
                where: { id: usuarioId },
                select: {
                    id: true,
                    email: true,
                    banned: true,
                    deleted_at: true,
                },
            }),
            prismaClient_1.prisma.sessao.count({
                where: { usuario_id: usuarioId, expires_at: { gt: new Date() }, revoked: false },
            }),
            prismaClient_1.prisma.sessao.count({
                where: { usuario_id: usuarioId, revoked: true },
            }),
            prismaClient_1.prisma.usuarioForbiddenDevice.count({
                where: { usuario_id: usuarioId, unforbidden: false },
            }),
            ActivityLogService.getUserActivityStats(usuarioId, days),
        ]);
        const twoFactorEnabled = await (0, twoFactorHistoryService_1.getTwoFactorEnabled)(usuarioId);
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
    static async getSuspiciousActivityLogs(range = {}, limit = 500, filters = {}) {
        const { start, end } = resolveRange(range);
        const where = { created_at: { gte: start, lte: end } };
        if (filters.deviceDetailId)
            where.device_detail_id = filters.deviceDetailId;
        if (filters.reason)
            where.reason = { contains: filters.reason, mode: 'insensitive' };
        if (filters.autoAction)
            where.auto_action_taken = { contains: filters.autoAction, mode: 'insensitive' };
        if (filters.riskScore != null)
            where.risk_score = { gte: filters.riskScore };
        if (filters.reviewed === 'true')
            where.reviewed_by = { not: null };
        if (filters.reviewed === 'false')
            where.reviewed_by = null;
        const rows = await prismaClient_1.prisma.suspiciousActivityLog.findMany({
            where,
            orderBy: { created_at: 'desc' },
            take: limit,
            include: {
                reviewer: { select: { email: true } },
            },
        });
        // Filter by ipAddress if needed (it's in related tables, so we need a different approach)
        let filteredRows = rows;
        if (filters.ipAddress) {
            const sessionsWithIp = await prismaClient_1.prisma.sessao.findMany({
                where: { ip_address: filters.ipAddress },
                select: { id: true },
            });
            const sessionIds = new Set(sessionsWithIp.map(s => s.id));
            filteredRows = rows.filter(r => r.sessao_id && sessionIds.has(r.sessao_id));
        }
        return filteredRows.map(r => ({
            id: r.id,
            createdAt: r.created_at,
            deviceDetailId: r.device_detail_id,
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
        }));
    }
    static async getAutoActionLogs(range = {}, limit = 500, filters = {}) {
        const { start, end } = resolveRange(range);
        const where = { executed_at: { gte: start, lte: end } };
        if (filters.actionType)
            where.action_type = { contains: filters.actionType, mode: 'insensitive' };
        if (filters.actionStatus)
            where.action_status = filters.actionStatus;
        if (filters.deviceDetailId)
            where.device_detail_id = filters.deviceDetailId;
        if (filters.usuarioId)
            where.usuario_id = filters.usuarioId;
        if (filters.riskScore != null)
            where.risk_score = { gte: filters.riskScore };
        if (filters.threatReason)
            where.threat_reason = { contains: filters.threatReason, mode: 'insensitive' };
        if (filters.reviewed === 'true')
            where.reviewed_by = { not: null };
        if (filters.reviewed === 'false')
            where.reviewed_by = null;
        const rows = await prismaClient_1.prisma.autoActionLog.findMany({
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
    static async getSuspiciousActivityReasonSuggestions(query) {
        if (!query || query.length < 1)
            return [];
        const reasons = await prismaClient_1.prisma.$queryRaw `
      SELECT DISTINCT reason
      FROM suspicious_activity_log
      WHERE reason ILIKE ${'%' + query + '%'}
        AND created_at >= NOW() - INTERVAL '90 days'
      ORDER BY reason
      LIMIT 10
    `;
        return reasons.map(r => r.reason);
    }
    static async getAutoActionTypeSuggestions(query) {
        if (!query || query.length < 1)
            return [];
        const types = await prismaClient_1.prisma.$queryRaw `
      SELECT DISTINCT action_type
      FROM auto_action_log
      WHERE action_type ILIKE ${'%' + query + '%'}
        AND executed_at >= NOW() - INTERVAL '90 days'
      ORDER BY action_type
      LIMIT 10
    `;
        return types.map(t => t.action_type);
    }
    static async reviewSuspiciousActivity(id, reviewedBy, reviewNote) {
        await prismaClient_1.prisma.suspiciousActivityLog.update({
            where: { id },
            data: {
                reviewed_by: reviewedBy,
                reviewed_at: new Date(),
                review_note: reviewNote || null,
            },
        });
    }
    static async reviewAutoAction(id, reviewedBy, reviewNote) {
        await prismaClient_1.prisma.autoActionLog.update({
            where: { id },
            data: {
                reviewed_by: reviewedBy,
                reviewed_at: new Date(),
                review_note: reviewNote || null,
            },
        });
    }
}
exports.SecurityDashboardService = SecurityDashboardService;
exports.default = SecurityDashboardService;
//# sourceMappingURL=securityDashboardService.js.map