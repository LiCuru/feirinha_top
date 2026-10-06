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
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.getAllActiveGrants = exports.getTwoFactorHistory = exports.adminSetEmailTwoFactorEnabled = exports.adminDisable2FA = exports.setTwoFactorRequired = exports.listUsuariosTwoFactorStatus = exports.listRevokedGrants = exports.listGloballyBlacklistedDevices = exports.listForbiddenDeviceHistory = exports.listBlacklistedDevicesHistory = exports.listRevokedSessions = exports.listLockoutHistory = exports.unlockUser = exports.lockUser = exports.listActiveLockoutsAdmin = exports.globalUnblacklistDevice = exports.globalBlacklistDevice = exports.listAllDevices = exports.unblacklistDevice = exports.blacklistDevice = exports.listDevicesForBlacklist = exports.adminRevokeSession = exports.listActiveSessions = exports.setOneTimePassword = exports.revokeUserAccess = exports.grantUserAccess = exports.listUsuarios = exports.listAcessos = exports.listFuncionalidades = void 0;
const prismaClient_1 = require("../prismaClient");
const requestContext_1 = require("../requestContext");
const accessGrantService_1 = __importStar(require("../services/security/accessGrantService"));
const passwordService_1 = require("../services/auth/passwordService");
const sessionServiceSecure_1 = __importDefault(require("../services/auth/sessionServiceSecure"));
const adminActionLogService_1 = require("../services/security/adminActionLogService");
const emailService_1 = require("../services/infra/emailService");
const getClientIP_1 = require("../utils/getClientIP");
const twoFactorHistoryService_1 = require("../services/auth/twoFactorHistoryService");
// ─── Lookup helpers ───────────────────────────────────────────────────────────
/**
 * Funcionalidades concedíveis NA PLATAFORMA (administração do site), cada uma
 * com os níveis válidos — o painel monta o seletor de nível a partir disso.
 * As de grupo ficam de fora: concedem-se pelo quadro de membros do grupo.
 */
const listFuncionalidades = async (_req, res) => {
    try {
        const rows = await prismaClient_1.prisma.funcionalidade.findMany({
            where: { funcionalidade: { in: [...accessGrantService_1.PLATAFORMA_FUNCIONALIDADES] } },
            orderBy: { funcionalidade: 'asc' },
        });
        res.json(rows.map((r) => ({ ...r, acessos: accessGrantService_1.PLATAFORMA_GRANT_MATRIX[r.funcionalidade] ?? [] })));
    }
    catch (e) {
        res.status(500).json({ error: 'Erro interno do servidor' });
    }
};
exports.listFuncionalidades = listFuncionalidades;
/** List all acessos */
const listAcessos = async (_req, res) => {
    try {
        const rows = await prismaClient_1.prisma.acesso.findMany({ orderBy: { acesso: 'asc' } });
        res.json(rows);
    }
    catch (e) {
        res.status(500).json({ error: 'Erro interno do servidor' });
    }
};
exports.listAcessos = listAcessos;
/** List all users (id + email + latest name) for the grant picker */
const listUsuarios = async (_req, res) => {
    try {
        const rows = await prismaClient_1.prisma.usuario.findMany({
            where: { banned: false, deleted_at: null },
            select: {
                id: true,
                email: true,
                usuario_nomes: {
                    orderBy: { timestamp: 'desc' },
                    take: 1,
                    select: { nome: true },
                },
            },
            orderBy: { email: 'asc' },
        });
        res.json(rows.map(u => ({
            id: u.id,
            email: u.email,
            nome: u.usuario_nomes[0]?.nome ?? null,
        })));
    }
    catch (e) {
        res.status(500).json({ error: 'Erro interno do servidor' });
    }
};
exports.listUsuarios = listUsuarios;
// ─── Grant / revoke user-level access ────────────────────────────────────────
const grantUserAccess = async (req, res) => {
    try {
        const { targetUserId, funcionalidadeId, acessoId } = req.body;
        if (!targetUserId || !funcionalidadeId || !acessoId) {
            res.status(400).json({ error: 'targetUserId, funcionalidadeId e acessoId são obrigatórios' });
            return;
        }
        const grant = await accessGrantService_1.default.grantUserAccess({
            granterId: req.user.id,
            targetUserId,
            funcionalidadeId,
            acessoId,
        });
        res.status(201).json(grant);
    }
    catch (e) {
        if (e instanceof accessGrantService_1.ForaDoEscopoError) {
            res.status(400).json({ error: e.message });
            return;
        }
        if (e instanceof accessGrantService_1.ProtectedPermissionError) {
            res.status(403).json({ error: e.message });
            return;
        }
        if (e instanceof accessGrantService_1.AccessDeniedError) {
            res.status(403).json({ error: e.message });
            return;
        }
        if (e instanceof accessGrantService_1.AlreadyGrantedError) {
            res.status(409).json({ error: e.message });
            return;
        }
        console.error('[accessGrant] grantUserAccess:', e);
        res.status(500).json({ error: 'Erro interno do servidor' });
    }
};
exports.grantUserAccess = grantUserAccess;
const revokeUserAccess = async (req, res) => {
    try {
        const { targetUserId, funcionalidadeId, acessoId } = req.body;
        if (!targetUserId || !funcionalidadeId || !acessoId) {
            res.status(400).json({ error: 'targetUserId, funcionalidadeId e acessoId são obrigatórios' });
            return;
        }
        const revoked = await accessGrantService_1.default.revokeUserAccess({
            revokerId: req.user.id,
            targetUserId,
            funcionalidadeId,
            acessoId,
        });
        if (!revoked) {
            res.status(404).json({ error: 'Permissão ativa não encontrada' });
            return;
        }
        res.json({ message: 'Permissão revogada com sucesso' });
    }
    catch (e) {
        if (e instanceof accessGrantService_1.ProtectedPermissionError) {
            res.status(403).json({ error: e.message });
            return;
        }
        if (e instanceof accessGrantService_1.AccessDeniedError) {
            res.status(403).json({ error: e.message });
            return;
        }
        console.error('[accessGrant] revokeUserAccess:', e);
        res.status(500).json({ error: 'Erro interno do servidor' });
    }
};
exports.revokeUserAccess = revokeUserAccess;
/** Set a one-time (temporary) password for a user */
const setOneTimePassword = async (req, res) => {
    try {
        const { targetUserId, reason } = req.body;
        if (!targetUserId) {
            res.status(400).json({ error: 'targetUserId é obrigatório' });
            return;
        }
        // BE-04: a mandatory justification is required for this takeover-capable action.
        if (!reason || typeof reason !== 'string' || reason.trim().length < 3) {
            res.status(400).json({ error: 'Um motivo (reason) é obrigatório para redefinir a senha.' });
            return;
        }
        const adminId = req.user.id;
        // Nunca sobre a própria conta: esta ação troca a senha E apaga o 2FA sem
        // pedir a senha atual — numa sessão de operador sequestrada, seria o
        // atalho para tomar a conta de vez. A própria senha se troca em Segurança.
        if (targetUserId === adminId) {
            res.status(403).json({ error: 'Use "Alterar senha" para a sua própria conta.' });
            return;
        }
        // BE-04: never let one operator reset another operator's credentials.
        if (await accessGrantService_1.default.userHasRootPermission(targetUserId)) {
            res.status(403).json({
                error: 'Não é permitido redefinir a senha de outro operador de segurança.',
            });
            return;
        }
        const result = await passwordService_1.PasswordService.setOneTimePassword(targetUserId, adminId);
        // A credencial mudou: nenhuma sessão antiga da conta continua valendo.
        await sessionServiceSecure_1.default.revokeAllUserSessions(targetUserId, adminId);
        // Audit the action with the actor, target and reason.
        await adminActionLogService_1.AdminActionLogService.record({
            adminId,
            action: 'set_one_time_password',
            targetType: 'usuario',
            targetId: targetUserId,
            reason: reason.trim(),
            ipAddress: (0, getClientIP_1.getClientIP)(req) ?? null,
        });
        // Never let an admin-initiated credential reset be silent.
        const target = await prismaClient_1.prisma.usuario.findUnique({
            where: { id: targetUserId }, select: { email: true },
        });
        if (target?.email) {
            (0, emailService_1.sendAdminPasswordResetAlertEmail)(target.email).catch(() => { });
        }
        res.status(200).json({ temporaryPassword: result.temporaryPassword });
    }
    catch (e) {
        if (e?.name === 'NotFoundError' || e?.message?.includes('não encontrado')) {
            res.status(404).json({ error: e.message });
            return;
        }
        console.error('[accessGrant] setOneTimePassword failed');
        res.status(500).json({ error: 'Erro ao gerar senha temporária' });
    }
};
exports.setOneTimePassword = setOneTimePassword;
// ─── Session management ───────────────────────────────────────────────────────
/** List all active (non-revoked) sessions for the admin panel */
const listActiveSessions = async (_req, res) => {
    try {
        const rows = await prismaClient_1.prisma.sessao.findMany({
            where: { revoked: false },
            include: {
                usuario: { select: { id: true, email: true, usuario_nomes: { orderBy: { timestamp: 'desc' }, take: 1, select: { nome: true } } } },
                device_detail: { select: { user_agent: true } },
            },
            orderBy: { created_at: 'desc' },
        });
        res.json(rows.map(s => ({
            id: s.id,
            usuario_id: s.usuario_id,
            email: s.usuario.email,
            nome: s.usuario.usuario_nomes[0]?.nome ?? null,
            device_detail_id: s.device_detail_id,
            user_agent: s.device_detail?.user_agent ?? null,
            ip_address: s.ip_address,
            created_at: s.created_at,
            last_used_at: s.last_used_at,
            expires_at: s.expires_at,
            trusted_device: s.trusted_device,
        })));
    }
    catch (e) {
        res.status(500).json({ error: 'Erro interno do servidor' });
    }
};
exports.listActiveSessions = listActiveSessions;
/** Admin-force-revoke any active session */
const adminRevokeSession = async (req, res) => {
    try {
        const { sessionId } = req.params;
        if (!sessionId) {
            res.status(400).json({ error: 'sessionId é obrigatório' });
            return;
        }
        const ok = await sessionServiceSecure_1.default.adminRevokeSession(sessionId, req.user.id);
        if (!ok) {
            res.status(404).json({ error: 'Sessão não encontrada ou já revogada' });
            return;
        }
        await adminActionLogService_1.AdminActionLogService.record({
            adminId: req.user.id,
            action: 'revoke_session',
            targetType: 'sessao',
            targetId: sessionId,
            reason: typeof req.body?.reason === 'string' ? req.body.reason : null,
            ipAddress: (0, getClientIP_1.getClientIP)(req) ?? null,
        });
        res.json({ message: 'Sessão revogada com sucesso', sessionId });
    }
    catch (e) {
        console.error('[admin] adminRevokeSession:', e);
        res.status(500).json({ error: 'Erro interno do servidor' });
    }
};
exports.adminRevokeSession = adminRevokeSession;
// ─── Per-user forbidden device management ─────────────────────────────────────
/** List all devices that can be forbidden (active sessions with a device_detail_id) */
const listDevicesForBlacklist = async (_req, res) => {
    try {
        const rows = await prismaClient_1.prisma.sessao.findMany({
            where: { revoked: false, device_detail_id: { not: null } },
            include: {
                usuario: { select: { id: true, email: true, usuario_nomes: { orderBy: { timestamp: 'desc' }, take: 1, select: { nome: true } } } },
                device_detail: { select: { id: true, user_agent: true, fingerprint_hash: true, device_type: true } },
            },
            orderBy: { created_at: 'desc' },
        });
        // Deduplicate by device_detail_id — keep most recent session per device.
        const seen = new Set();
        const deduped = rows.filter(s => {
            if (!s.device_detail_id || seen.has(s.device_detail_id))
                return false;
            seen.add(s.device_detail_id);
            return true;
        });
        // BE-12: resolve forbidden/trusted state for ALL devices in two set-based
        // queries instead of two queries per device inside the loop.
        const deviceIds = [...seen];
        const [forbidden, trusted] = await Promise.all([
            prismaClient_1.prisma.usuarioForbiddenDevice.findMany({
                where: { device_detail_id: { in: deviceIds }, unforbidden: false },
                select: { id: true, device_detail_id: true },
            }),
            prismaClient_1.prisma.usuarioTrustedDevice.findMany({
                where: { device_detail_id: { in: deviceIds }, trusted: true },
                select: { usuario_id: true, device_detail_id: true },
            }),
        ]);
        const forbiddenByDevice = new Map(forbidden.map(f => [f.device_detail_id, f.id]));
        const trustedKeys = new Set(trusted.map(t => `${t.usuario_id}:${t.device_detail_id}`));
        const result = deduped.map(s => {
            const entryId = forbiddenByDevice.get(s.device_detail_id);
            return {
                device_detail_id: s.device_detail_id,
                usuario_id: s.usuario_id,
                email: s.usuario.email,
                nome: s.usuario.usuario_nomes[0]?.nome ?? null,
                user_agent: s.device_detail?.user_agent ?? null,
                fingerprint_hash: s.device_detail?.fingerprint_hash ?? null,
                device_type: s.device_detail?.device_type ?? null,
                session_created_at: s.created_at,
                blacklisted: entryId != null,
                blacklist_entry_id: entryId ?? null,
                is_trusted: trustedKeys.has(`${s.usuario_id}:${s.device_detail_id}`),
            };
        });
        res.json(result);
    }
    catch (e) {
        console.error('[admin] listDevicesForBlacklist:', e);
        res.status(500).json({ error: 'Erro interno do servidor' });
    }
};
exports.listDevicesForBlacklist = listDevicesForBlacklist;
/** Forbid a device for a given user */
const blacklistDevice = async (req, res) => {
    try {
        const { usuarioId, deviceDetailId } = req.body;
        if (!usuarioId || !deviceDetailId) {
            res.status(400).json({ error: 'usuarioId e deviceDetailId são obrigatórios' });
            return;
        }
        // Idempotent — only create if not already forbidden
        const existing = await prismaClient_1.prisma.usuarioForbiddenDevice.findFirst({
            where: { usuario_id: usuarioId, device_detail_id: deviceDetailId, unforbidden: false },
        });
        if (existing) {
            res.status(409).json({ error: 'Dispositivo já está na lista de proibidos' });
            return;
        }
        const now = new Date();
        // If device is trusted by this user, revoke the trust record
        const trustedEntry = await prismaClient_1.prisma.usuarioTrustedDevice.findFirst({
            where: { usuario_id: usuarioId, device_detail_id: deviceDetailId, trusted: true },
        });
        if (trustedEntry) {
            await prismaClient_1.prisma.usuarioTrustedDevice.update({
                where: { id: trustedEntry.id },
                data: { trusted: false, untrusted_at: now, untrusted_by: req.user.id },
            });
            // Also flip trusted_device flag on any active session for this user+device
            await prismaClient_1.prisma.sessao.updateMany({
                where: { usuario_id: usuarioId, device_detail_id: deviceDetailId, revoked: false },
                data: { trusted_device: false },
            });
        }
        const entry = await prismaClient_1.prisma.usuarioForbiddenDevice.create({
            data: {
                usuario_id: usuarioId,
                device_detail_id: deviceDetailId,
                forbidden_by: req.user.id,
                unforbidden: false,
            },
        });
        res.status(201).json({ ...entry, wasTrusted: !!trustedEntry });
    }
    catch (e) {
        console.error('[admin] blacklistDevice:', e);
        res.status(500).json({ error: 'Erro interno do servidor' });
    }
};
exports.blacklistDevice = blacklistDevice;
/** Remove a device from the forbidden list */
const unblacklistDevice = async (req, res) => {
    try {
        const { entryId } = req.params;
        const updated = await prismaClient_1.prisma.usuarioForbiddenDevice.updateMany({
            where: { id: entryId, unforbidden: false },
            data: { unforbidden: true, unforbidden_at: new Date(), unforbidden_by: req.user.id },
        });
        if (updated.count === 0) {
            res.status(404).json({ error: 'Entrada não encontrada ou já removida da lista de proibidos' });
            return;
        }
        res.json({ message: 'Dispositivo removido da lista de proibidos', entryId });
    }
    catch (e) {
        console.error('[admin] unblacklistDevice:', e);
        res.status(500).json({ error: 'Erro interno do servidor' });
    }
};
exports.unblacklistDevice = unblacklistDevice;
// ─── Global device forbidden list (forbidden_device table) ────────────────────
/** List every known device with its global forbidden status and linked users */
const listAllDevices = async (_req, res) => {
    try {
        const rows = await prismaClient_1.prisma.deviceDetail.findMany({
            orderBy: { created_at: 'desc' },
            include: {
                forbidden_devices: {
                    where: { unforbidden: false },
                    select: { id: true, forbidden_by: true, timestamp: true,
                        forbidden_por: { select: { id: true, email: true } } },
                    orderBy: { timestamp: 'desc' },
                    take: 1,
                },
                usuario_trusted: { where: { trusted: true }, select: { id: true }, take: 1 },
                sessoes: {
                    where: { revoked: false },
                    select: { usuario_id: true, usuario: { select: { id: true, email: true, usuario_nomes: { orderBy: { timestamp: 'desc' }, take: 1, select: { nome: true } } } } },
                    distinct: ['usuario_id'],
                },
                usuario_forbidden: {
                    where: { unforbidden: false },
                    select: { usuario_id: true, usuario: { select: { id: true, email: true, usuario_nomes: { orderBy: { timestamp: 'desc' }, take: 1, select: { nome: true } } } } },
                    distinct: ['usuario_id'],
                },
            },
        });
        res.json(rows.map(d => {
            const active = d.forbidden_devices[0] ?? null;
            // Merge users from active sessions + per-user forbidden entries, deduplicate
            const userMap = new Map();
            for (const s of d.sessoes) {
                if (!userMap.has(s.usuario_id)) {
                    userMap.set(s.usuario_id, {
                        id: s.usuario.id,
                        email: s.usuario.email,
                        nome: s.usuario.usuario_nomes[0]?.nome ?? null,
                    });
                }
            }
            for (const f of d.usuario_forbidden) {
                if (!userMap.has(f.usuario_id)) {
                    userMap.set(f.usuario_id, {
                        id: f.usuario.id,
                        email: f.usuario.email,
                        nome: f.usuario.usuario_nomes[0]?.nome ?? null,
                    });
                }
            }
            return {
                id: d.id,
                fingerprint_hash: d.fingerprint_hash,
                user_agent: d.user_agent,
                device_type: d.device_type,
                mac_address: d.mac_address,
                created_at: d.created_at,
                blacklisted: !!active,
                blacklisted_by: active?.forbidden_by ?? null,
                blacklisted_by_email: active?.forbidden_por?.email ?? null,
                is_trusted: d.usuario_trusted.length > 0,
                linked_users: Array.from(userMap.values()),
            };
        }));
    }
    catch (e) {
        console.error('[admin] listAllDevices:', e);
        res.status(500).json({ error: 'Erro interno do servidor' });
    }
};
exports.listAllDevices = listAllDevices;
/** Globally forbid a device_detail (affects ALL users on that device) */
const globalBlacklistDevice = async (req, res) => {
    try {
        const { deviceDetailId } = req.body;
        if (!deviceDetailId) {
            res.status(400).json({ error: 'deviceDetailId é obrigatório' });
            return;
        }
        const device = await prismaClient_1.prisma.deviceDetail.findUnique({ where: { id: deviceDetailId } });
        if (!device) {
            res.status(404).json({ error: 'Dispositivo não encontrado' });
            return;
        }
        const alreadyForbidden = await prismaClient_1.prisma.forbiddenDevice.findFirst({
            where: { device_detail_id: deviceDetailId, unforbidden: false },
        });
        if (alreadyForbidden) {
            res.status(409).json({ error: 'Dispositivo já está na lista de proibidos global' });
            return;
        }
        const now = new Date();
        // Revoke all active trust records for every user who trusted this device
        const trustedEntries = await prismaClient_1.prisma.usuarioTrustedDevice.findMany({
            where: { device_detail_id: deviceDetailId, trusted: true },
            select: { id: true },
        });
        if (trustedEntries.length > 0) {
            await prismaClient_1.prisma.usuarioTrustedDevice.updateMany({
                where: { device_detail_id: deviceDetailId, trusted: true },
                data: { trusted: false, untrusted_at: now, untrusted_by: req.user.id },
            });
            await prismaClient_1.prisma.sessao.updateMany({
                where: { device_detail_id: deviceDetailId, revoked: false },
                data: { trusted_device: false },
            });
        }
        // Create the historical forbidden_device record
        await prismaClient_1.prisma.forbiddenDevice.create({
            data: { device_detail_id: deviceDetailId, forbidden_by: req.user.id },
        });
        // Revoke every active session on this device
        const sessions = await prismaClient_1.prisma.sessao.findMany({
            where: { device_detail_id: deviceDetailId, revoked: false },
            select: { id: true },
        });
        for (const s of sessions) {
            await prismaClient_1.prisma.sessaoDetail.updateMany({
                where: { sessao_id: s.id, logout_time: null },
                data: { logout_time: now, revoked: true, revoked_at: now, revoked_reason: 'global_device_forbidden' },
            });
            await prismaClient_1.prisma.sessao.update({
                where: { id: s.id },
                data: { revoked: true, revoked_by: req.user.id, revoked_at: now, revoked_reason: 'global_device_forbidden' },
            });
        }
        await adminActionLogService_1.AdminActionLogService.record({
            adminId: req.user.id,
            action: 'global_blacklist_device',
            targetType: 'device_detail',
            targetId: deviceDetailId,
            reason: typeof req.body?.reason === 'string' ? req.body.reason : null,
            metadata: { sessionsRevoked: sessions.length, trustsRevoked: trustedEntries.length },
            ipAddress: (0, getClientIP_1.getClientIP)(req) ?? null,
        });
        res.status(200).json({
            id: deviceDetailId,
            blacklisted: true,
            sessionsRevoked: sessions.length,
            trustsRevoked: trustedEntries.length,
        });
    }
    catch (e) {
        console.error('[admin] globalBlacklistDevice:', e);
        res.status(500).json({ error: 'Erro interno do servidor' });
    }
};
exports.globalBlacklistDevice = globalBlacklistDevice;
/** Remove a device from the global forbidden list (soft-unforbid) */
const globalUnblacklistDevice = async (req, res) => {
    try {
        const { deviceDetailId } = req.params;
        const device = await prismaClient_1.prisma.deviceDetail.findUnique({ where: { id: deviceDetailId } });
        if (!device) {
            res.status(404).json({ error: 'Dispositivo não encontrado' });
            return;
        }
        const activeForbidden = await prismaClient_1.prisma.forbiddenDevice.findFirst({
            where: { device_detail_id: deviceDetailId, unforbidden: false },
        });
        if (!activeForbidden) {
            res.status(409).json({ error: 'Dispositivo não está na lista de proibidos global' });
            return;
        }
        const now = new Date();
        await prismaClient_1.prisma.forbiddenDevice.updateMany({
            where: { device_detail_id: deviceDetailId, unforbidden: false },
            data: { unforbidden: true, unforbidden_at: now, unforbidden_by: req.user.id },
        });
        await adminActionLogService_1.AdminActionLogService.record({
            adminId: req.user.id,
            action: 'global_unblacklist_device',
            targetType: 'device_detail',
            targetId: deviceDetailId,
            reason: typeof req.body?.reason === 'string' ? req.body.reason : null,
            ipAddress: (0, getClientIP_1.getClientIP)(req) ?? null,
        });
        res.json({ id: deviceDetailId, blacklisted: false });
    }
    catch (e) {
        console.error('[admin] globalUnblacklistDevice:', e);
        res.status(500).json({ error: 'Erro interno do servidor' });
    }
};
exports.globalUnblacklistDevice = globalUnblacklistDevice;
// ─── Lockout management ───────────────────────────────────────────────────────
/** List all currently-active lockouts with user + device info */
const listActiveLockoutsAdmin = async (_req, res) => {
    try {
        const rows = await prismaClient_1.prisma.usuarioLockout.findMany({
            where: { locked_until: { gt: new Date() } },
            include: {
                usuario: { select: { id: true, email: true, usuario_nomes: { orderBy: { timestamp: 'desc' }, take: 1, select: { nome: true } } } },
                device_detail: { select: { id: true, user_agent: true, device_type: true } },
                locker: { select: { id: true, email: true, usuario_nomes: { orderBy: { timestamp: 'desc' }, take: 1, select: { nome: true } } } },
            },
            orderBy: { locked_at: 'desc' },
        });
        res.json(rows.map(r => ({
            id: r.id,
            usuario_id: r.usuario_id,
            email: r.usuario.email,
            nome: r.usuario.usuario_nomes[0]?.nome ?? null,
            locked_at: r.locked_at,
            locked_until: r.locked_until,
            device_detail_id: r.device_detail_id,
            user_agent: r.device_detail?.user_agent ?? null,
            device_type: r.device_detail?.device_type ?? null,
            locked_by: r.locked_by ?? null,
            locked_by_email: r.locker?.email ?? null,
            locked_by_nome: r.locker?.usuario_nomes[0]?.nome ?? null,
        })));
    }
    catch (e) {
        console.error('[admin] listActiveLockoutsAdmin:', e);
        res.status(500).json({ error: 'Erro interno do servidor' });
    }
};
exports.listActiveLockoutsAdmin = listActiveLockoutsAdmin;
/** Manually lock a user account for a given number of minutes (default 60) */
const lockUser = async (req, res) => {
    try {
        const { usuarioId, durationMinutes = 60, reason } = req.body;
        if (!usuarioId) {
            res.status(400).json({ error: 'usuarioId é obrigatório' });
            return;
        }
        const user = await prismaClient_1.prisma.usuario.findUnique({ where: { id: usuarioId } });
        if (!user) {
            res.status(404).json({ error: 'Usuário não encontrado' });
            return;
        }
        // Check if already locked
        const existing = await prismaClient_1.prisma.usuarioLockout.findFirst({
            where: { usuario_id: usuarioId, locked_until: { gt: new Date() } },
        });
        if (existing) {
            res.status(409).json({ error: 'Usuário já está bloqueado' });
            return;
        }
        // Support indefinite lockout: durationMinutes = -1 or null means 100 years (effectively permanent)
        let lockedUntil;
        let isIndefinite = false;
        if (durationMinutes === -1 || durationMinutes === null) {
            // Indefinite lockout: set to 100 years from now
            lockedUntil = new Date();
            lockedUntil.setFullYear(lockedUntil.getFullYear() + 100);
            isIndefinite = true;
        }
        else {
            lockedUntil = new Date(Date.now() + durationMinutes * 60 * 1000);
        }
        const adminId = req.user?.id;
        const lockout = await prismaClient_1.prisma.usuarioLockout.create({
            data: {
                usuario_id: usuarioId,
                locked_until: lockedUntil,
                locked_by: adminId ?? null,
                reason: typeof reason === 'string' ? reason.slice(0, 255) : null,
            },
        });
        // Ensure the lockout is tracked in the request context for activity logging
        const ctx = requestContext_1.requestContext.getStore();
        if (ctx) {
            ctx.touchedTables.push({
                tableName: 'usuario_lockout',
                rowId: lockout.id,
                operation: 'create',
            });
        }
        await adminActionLogService_1.AdminActionLogService.record({
            adminId: adminId ?? 'unknown',
            action: 'lock_account',
            targetType: 'usuario',
            targetId: usuarioId,
            reason: typeof reason === 'string' ? reason : null,
            metadata: { durationMinutes, indefinite: isIndefinite },
            ipAddress: (0, getClientIP_1.getClientIP)(req) ?? null,
        });
        res.status(201).json({
            id: lockout.id,
            usuario_id: usuarioId,
            locked_until: lockedUntil,
            indefinite: isIndefinite,
        });
    }
    catch (e) {
        console.error('[admin] lockUser:', e);
        res.status(500).json({ error: 'Erro interno do servidor' });
    }
};
exports.lockUser = lockUser;
/** Unlock a user by expiring all active lockout entries immediately */
const unlockUser = async (req, res) => {
    try {
        const { usuarioId } = req.params;
        const now = new Date();
        // First, find all active lockouts to get their IDs for activity logging
        const activeLockouts = await prismaClient_1.prisma.usuarioLockout.findMany({
            where: { usuario_id: usuarioId, locked_until: { gt: now } },
            select: { id: true },
        });
        if (activeLockouts.length === 0) {
            res.status(404).json({ error: 'Nenhum bloqueio ativo encontrado para este usuário' });
            return;
        }
        // Update all active lockouts
        const result = await prismaClient_1.prisma.usuarioLockout.updateMany({
            where: { usuario_id: usuarioId, locked_until: { gt: now } },
            data: { locked_until: now, unlocked_at: now, unlocked_by: req.user.id },
        });
        // Log activity for each unlocked entry
        const ctx = requestContext_1.requestContext.getStore();
        if (ctx) {
            for (const lockout of activeLockouts) {
                ctx.touchedTables.push({
                    tableName: 'usuario_lockout',
                    rowId: lockout.id,
                    operation: 'update',
                });
            }
        }
        res.json({ message: 'Usuário desbloqueado com sucesso', usuarioId, entriesExpired: result.count });
    }
    catch (e) {
        console.error('[admin] unlockUser:', e);
        res.status(500).json({ error: 'Erro interno do servidor' });
    }
};
exports.unlockUser = unlockUser;
/** Full lockout history (including expired) */
const listLockoutHistory = async (_req, res) => {
    try {
        const rows = await prismaClient_1.prisma.usuarioLockout.findMany({
            include: {
                usuario: { select: { id: true, email: true, usuario_nomes: { orderBy: { timestamp: 'desc' }, take: 1, select: { nome: true } } } },
                device_detail: { select: { id: true, user_agent: true, device_type: true } },
                locker: { select: { id: true, email: true, usuario_nomes: { orderBy: { timestamp: 'desc' }, take: 1, select: { nome: true } } } },
                unlocker: { select: { id: true, email: true, usuario_nomes: { orderBy: { timestamp: 'desc' }, take: 1, select: { nome: true } } } },
            },
            orderBy: { locked_at: 'desc' },
            take: 500,
        });
        const now = new Date();
        res.json(rows.map(r => ({
            id: r.id,
            usuario_id: r.usuario_id,
            email: r.usuario.email,
            nome: r.usuario.usuario_nomes[0]?.nome ?? null,
            locked_at: r.locked_at,
            locked_until: r.locked_until,
            device_detail_id: r.device_detail_id,
            user_agent: r.device_detail?.user_agent ?? null,
            device_type: r.device_detail?.device_type ?? null,
            expired: r.locked_until <= now,
            locked_by: r.locked_by ?? null,
            locked_by_email: r.locker?.email ?? null,
            locked_by_nome: r.locker?.usuario_nomes[0]?.nome ?? null,
            unlocked_at: r.unlocked_at ?? null,
            unlocked_by: r.unlocked_by ?? null,
            unlocked_by_email: r.unlocker?.email ?? null,
            unlocked_by_nome: r.unlocker?.usuario_nomes[0]?.nome ?? null,
        })));
    }
    catch (e) {
        console.error('[admin] listLockoutHistory:', e);
        res.status(500).json({ error: 'Erro interno do servidor' });
    }
};
exports.listLockoutHistory = listLockoutHistory;
// ─── Historical / revoked views ───────────────────────────────────────────────
/** All revoked sessions with full user + device info */
const listRevokedSessions = async (_req, res) => {
    try {
        const rows = await prismaClient_1.prisma.sessao.findMany({
            where: { revoked: true },
            include: {
                usuario: { select: { id: true, email: true, usuario_nomes: { orderBy: { timestamp: 'desc' }, take: 1, select: { nome: true } } } },
                device_detail: { select: { id: true, user_agent: true, device_type: true } },
                revoker: { select: { id: true, email: true, usuario_nomes: { orderBy: { timestamp: 'desc' }, take: 1, select: { nome: true } } } },
            },
            orderBy: { revoked_at: 'desc' },
            take: 500,
        });
        res.json(rows.map(s => ({
            id: s.id,
            usuario_id: s.usuario_id,
            email: s.usuario.email,
            nome: s.usuario.usuario_nomes[0]?.nome ?? null,
            device_detail_id: s.device_detail_id,
            user_agent: s.device_detail?.user_agent ?? null,
            device_type: s.device_detail?.device_type ?? null,
            ip_address: s.ip_address,
            created_at: s.created_at,
            revoked_at: s.revoked_at,
            revoked_reason: s.revoked_reason,
            revoked_by: s.revoked_by,
            revoked_by_email: s.revoker?.email ?? null,
            revoked_by_nome: s.revoker?.usuario_nomes[0]?.nome ?? null,
        })));
    }
    catch (e) {
        console.error('[admin] listRevokedSessions:', e);
        res.status(500).json({ error: 'Erro interno do servidor' });
    }
};
exports.listRevokedSessions = listRevokedSessions;
/** Full history of usuario_forbidden_device — including already-unforbidden entries */
const listBlacklistedDevicesHistory = async (_req, res) => {
    try {
        const rows = await prismaClient_1.prisma.usuarioForbiddenDevice.findMany({
            include: {
                usuario: { select: { id: true, email: true, usuario_nomes: { orderBy: { timestamp: 'desc' }, take: 1, select: { nome: true } } } },
                device_detail: { select: { id: true, user_agent: true, device_type: true, fingerprint_hash: true } },
                forbidden_por: { select: { id: true, email: true, usuario_nomes: { orderBy: { timestamp: 'desc' }, take: 1, select: { nome: true } } } },
                unforbidden_por: { select: { id: true, email: true, usuario_nomes: { orderBy: { timestamp: 'desc' }, take: 1, select: { nome: true } } } },
            },
            orderBy: { timestamp: 'desc' },
            take: 500,
        });
        res.json(rows.map(r => ({
            id: r.id,
            usuario_id: r.usuario_id,
            email: r.usuario.email,
            nome: r.usuario.usuario_nomes[0]?.nome ?? null,
            device_detail_id: r.device_detail_id,
            user_agent: r.device_detail.user_agent ?? null,
            device_type: r.device_detail.device_type ?? null,
            fingerprint_hash: r.device_detail.fingerprint_hash ?? null,
            blacklisted_at: r.timestamp,
            blacklisted_by: r.forbidden_by ?? null,
            blacklisted_by_email: r.forbidden_por?.email ?? null,
            blacklisted_by_nome: r.forbidden_por?.usuario_nomes[0]?.nome ?? null,
            unblacklisted: r.unforbidden,
            unblacklisted_at: r.unforbidden_at ?? null,
            unblacklisted_by: r.unforbidden_by ?? null,
            unblacklisted_by_email: r.unforbidden_por?.email ?? null,
            unblacklisted_by_nome: r.unforbidden_por?.usuario_nomes[0]?.nome ?? null,
        })));
    }
    catch (e) {
        console.error('[admin] listBlacklistedDevicesHistory:', e);
        res.status(500).json({ error: 'Erro interno do servidor' });
    }
};
exports.listBlacklistedDevicesHistory = listBlacklistedDevicesHistory;
/**
 * Paginated full history of the forbidden_device table.
 * GET /admin/access/forbidden-device-history?page=1&pageSize=25&deviceDetailId=&forbiddenBy=&unforbidden=
 */
const listForbiddenDeviceHistory = async (req, res) => {
    try {
        const page = Math.max(1, parseInt(String(req.query.page ?? 1)));
        const pageSize = Math.min(100, Math.max(1, parseInt(String(req.query.pageSize ?? 25))));
        const skip = (page - 1) * pageSize;
        const { deviceDetailId, forbiddenBy, unforbidden, startDate, endDate } = req.query;
        const where = {};
        if (deviceDetailId)
            where.device_detail_id = deviceDetailId;
        if (forbiddenBy)
            where.forbidden_by = forbiddenBy;
        if (unforbidden === 'true')
            where.unforbidden = true;
        if (unforbidden === 'false')
            where.unforbidden = false;
        if (startDate || endDate) {
            where.timestamp = {};
            if (startDate)
                where.timestamp.gte = new Date(startDate);
            if (endDate)
                where.timestamp.lte = new Date(endDate);
        }
        const userIncludeLocal = {
            select: {
                id: true, email: true,
                usuario_nomes: { orderBy: { timestamp: 'desc' }, take: 1, select: { nome: true } },
            },
        };
        const [total, rows] = await Promise.all([
            prismaClient_1.prisma.forbiddenDevice.count({ where }),
            prismaClient_1.prisma.forbiddenDevice.findMany({
                where,
                orderBy: { timestamp: 'desc' },
                skip,
                take: pageSize,
                include: {
                    device_detail: {
                        select: {
                            id: true, user_agent: true, device_type: true, fingerprint_hash: true,
                            sessoes: {
                                where: { revoked: false },
                                select: { usuario_id: true, usuario: userIncludeLocal },
                                distinct: ['usuario_id'],
                            },
                            usuario_forbidden: {
                                where: { unforbidden: false },
                                select: { usuario_id: true, usuario: userIncludeLocal },
                                distinct: ['usuario_id'],
                            },
                        },
                    },
                    forbidden_por: userIncludeLocal,
                    unforbidden_por: userIncludeLocal,
                },
            }),
        ]);
        const data = rows.map(r => {
            const userMap = new Map();
            for (const s of r.device_detail.sessoes) {
                if (!userMap.has(s.usuario_id))
                    userMap.set(s.usuario_id, { id: s.usuario.id, email: s.usuario.email, nome: s.usuario.usuario_nomes[0]?.nome ?? null });
            }
            for (const f of r.device_detail.usuario_forbidden) {
                if (!userMap.has(f.usuario_id))
                    userMap.set(f.usuario_id, { id: f.usuario.id, email: f.usuario.email, nome: f.usuario.usuario_nomes[0]?.nome ?? null });
            }
            return {
                id: r.id,
                device_detail_id: r.device_detail_id,
                user_agent: r.device_detail.user_agent ?? null,
                device_type: r.device_detail.device_type ?? null,
                fingerprint_hash: r.device_detail.fingerprint_hash ?? null,
                timestamp: r.timestamp,
                forbidden_by: r.forbidden_by ?? null,
                forbidden_by_email: r.forbidden_por?.email ?? null,
                forbidden_by_nome: r.forbidden_por?.usuario_nomes[0]?.nome ?? null,
                unforbidden: r.unforbidden,
                unforbidden_at: r.unforbidden_at ?? null,
                unforbidden_by: r.unforbidden_by ?? null,
                unforbidden_by_email: r.unforbidden_por?.email ?? null,
                unforbidden_by_nome: r.unforbidden_por?.usuario_nomes[0]?.nome ?? null,
                linked_users: Array.from(userMap.values()),
            };
        });
        res.json({ total, page, pageSize, totalPages: Math.ceil(total / pageSize), data });
    }
    catch (e) {
        console.error('[admin] listForbiddenDeviceHistory:', e);
        res.status(500).json({ error: 'Erro interno do servidor' });
    }
};
exports.listForbiddenDeviceHistory = listForbiddenDeviceHistory;
/** All globally forbidden devices (device_detail.globally_forbidden = true) */
const listGloballyBlacklistedDevices = async (_req, res) => {
    try {
        const records = await prismaClient_1.prisma.forbiddenDevice.findMany({
            where: { unforbidden: false },
            orderBy: { timestamp: 'desc' },
            include: {
                device_detail: true,
                forbidden_por: { select: { id: true, email: true, usuario_nomes: { orderBy: { timestamp: 'desc' }, take: 1, select: { nome: true } } } },
            },
        });
        res.json(records.map(r => ({
            id: r.device_detail.id,
            fingerprint_hash: r.device_detail.fingerprint_hash,
            user_agent: r.device_detail.user_agent,
            device_type: r.device_detail.device_type,
            mac_address: r.device_detail.mac_address,
            created_at: r.device_detail.created_at,
            forbidden_record_id: r.id,
            blacklisted_at: r.timestamp,
            blacklisted_by: r.forbidden_by ?? null,
            blacklisted_by_email: r.forbidden_por?.email ?? null,
            blacklisted_by_nome: r.forbidden_por?.usuario_nomes[0]?.nome ?? null,
        })));
    }
    catch (e) {
        console.error('[admin] listGloballyBlacklistedDevices:', e);
        res.status(500).json({ error: 'Erro interno do servidor' });
    }
};
exports.listGloballyBlacklistedDevices = listGloballyBlacklistedDevices;
/** All revoked (soft-deleted) grants */
const listRevokedGrants = async (_req, res) => {
    try {
        const rows = await prismaClient_1.prisma.usuarioFuncionalidadeAcesso.findMany({
            where: { deleted_at: { not: null } },
            include: {
                usuario: { select: { id: true, email: true, usuario_nomes: { orderBy: { timestamp: 'desc' }, take: 1, select: { nome: true } } } },
                funcionalidade: true,
                acesso: true,
                granter: { select: { id: true, email: true, usuario_nomes: { orderBy: { timestamp: 'desc' }, take: 1, select: { nome: true } } } },
                deleter: { select: { id: true, email: true, usuario_nomes: { orderBy: { timestamp: 'desc' }, take: 1, select: { nome: true } } } },
            },
            orderBy: { deleted_at: 'desc' },
            take: 500,
        });
        res.json(rows.map(r => ({
            id: r.id,
            usuario_id: r.usuario_id,
            email: r.usuario.email,
            nome: r.usuario.usuario_nomes[0]?.nome ?? null,
            funcionalidade_id: r.funcionalidade_id,
            funcionalidade: r.funcionalidade.funcionalidade,
            acesso_id: r.acesso_id,
            acesso: r.acesso.acesso,
            granted_by: r.granted_by,
            granter_email: r.granter.email,
            granter_nome: r.granter.usuario_nomes[0]?.nome ?? null,
            granted_at: r.granted_at,
            deleted_at: r.deleted_at,
            deleted_by: r.deleted_by ?? null,
            deleted_by_email: r.deleter?.email ?? null,
            deleted_by_nome: r.deleter?.usuario_nomes[0]?.nome ?? null,
        })));
    }
    catch (e) {
        console.error('[admin] listRevokedGrants:', e);
        res.status(500).json({ error: 'Erro interno do servidor' });
    }
};
exports.listRevokedGrants = listRevokedGrants;
// ─── 2FA policy & enrollment management ──────────────────────────────────────
/** List all non-deleted users with their current 2FA state */
const listUsuariosTwoFactorStatus = async (_req, res) => {
    try {
        const rows = await prismaClient_1.prisma.usuario.findMany({
            where: { deleted_at: null, banned: false },
            select: {
                id: true,
                email: true,
                usuario_nomes: { orderBy: { timestamp: 'desc' }, take: 1, select: { nome: true } },
            },
            orderBy: { email: 'asc' },
        });
        const result = await Promise.all(rows.map(async (u) => {
            const status = await (0, twoFactorHistoryService_1.getTwoFactorStatus)(u.id);
            return {
                id: u.id,
                email: u.email,
                nome: u.usuario_nomes[0]?.nome ?? null,
                two_factor_enabled: status.enabled,
                two_factor_required: status.required,
                mobile_2fa_enabled: status.mobile_enabled,
                mobile_2fa_required: status.mobile_required,
                email_2fa_enabled: status.email_enabled,
            };
        }));
        res.json(result);
    }
    catch (e) {
        console.error('[admin] listUsuariosTwoFactorStatus:', e);
        res.status(500).json({ error: 'Erro interno do servidor' });
    }
};
exports.listUsuariosTwoFactorStatus = listUsuariosTwoFactorStatus;
/**
 * Set (or unset) the two_factor_required flag for a user.
 * Body: { usuarioId, required, method?: 'mobile' | 'email' }
 * Defaults to mobile when method is omitted.
 */
const setTwoFactorRequired = async (req, res) => {
    try {
        const { usuarioId, required, method } = req.body;
        if (!usuarioId || typeof required !== 'boolean') {
            res.status(400).json({ error: 'usuarioId e required (boolean) são obrigatórios' });
            return;
        }
        const user = await prismaClient_1.prisma.usuario.findUnique({ where: { id: usuarioId } });
        if (!user) {
            res.status(404).json({ error: 'Usuário não encontrado' });
            return;
        }
        const adminId = req.user.id;
        await (0, twoFactorHistoryService_1.setMobileRequired)(usuarioId, required, adminId);
        res.json({ message: required ? '2FA marcado como obrigatório' : 'Obrigatoriedade de 2FA removida', usuarioId, required, method: 'mobile' });
    }
    catch (e) {
        console.error('[admin] setTwoFactorRequired:', e);
        res.status(500).json({ error: 'Erro interno do servidor' });
    }
};
exports.setTwoFactorRequired = setTwoFactorRequired;
/** Admin-force disable 2FA for a user (clears secret, backup codes, enrollment flag).
 *  Does NOT clear two_factor_required — policy stays, user must re-enroll. */
const adminDisable2FA = async (req, res) => {
    try {
        const { usuarioId } = req.params;
        const user = await prismaClient_1.prisma.usuario.findUnique({
            where: { id: usuarioId },
            select: { id: true },
        });
        if (!user) {
            res.status(404).json({ error: 'Usuário não encontrado' });
            return;
        }
        const twoFactorEnabled = await (0, twoFactorHistoryService_1.getTwoFactorEnabled)(usuarioId);
        if (!twoFactorEnabled) {
            res.status(409).json({ error: 'Este usuário não tem 2FA ativo' });
            return;
        }
        const adminId = req.user.id;
        await prismaClient_1.prisma.$transaction(async (tx) => {
            await tx.usuario.update({
                where: { id: usuarioId },
                data: {
                    two_factor_secret: null,
                    two_factor_backup_codes: null,
                    two_factor_used_backup_codes: null,
                },
            });
            const nowAdmin = new Date();
            await tx.usuarioTwoFactorMobileEnabled.create({
                data: { usuario_id: usuarioId, enabled: false, cancelled_by: adminId, cancelled_at: nowAdmin },
            });
            await tx.usuarioTwoFactorEmailEnabled.create({
                data: { usuario_id: usuarioId, enabled: false, cancelled_by: adminId, cancelled_at: nowAdmin },
            });
            // Revoke all active sessions so the user must re-authenticate and re-enroll
            await tx.sessao.updateMany({
                where: { usuario_id: usuarioId, revoked: false },
                data: { revoked: true, revoked_at: new Date(), revoked_reason: 'admin_2fa_reset' },
            });
            await tx.twoFactorAttempt.create({
                data: {
                    usuario_id: usuarioId,
                    device_detail_id: null,
                    attempt_type: 'admin_disable',
                    success: true,
                },
            });
        });
        await adminActionLogService_1.AdminActionLogService.record({
            adminId,
            action: 'disable_2fa',
            targetType: 'usuario',
            targetId: usuarioId,
            reason: typeof req.body?.reason === 'string' ? req.body.reason : null,
            ipAddress: (0, getClientIP_1.getClientIP)(req) ?? null,
        });
        res.json({ message: '2FA desativado pelo administrador. Todas as sessões foram revogadas.', usuarioId });
    }
    catch (e) {
        console.error('[admin] adminDisable2FA:', e);
        res.status(500).json({ error: 'Erro interno do servidor' });
    }
};
exports.adminDisable2FA = adminDisable2FA;
/**
 * Admin toggle email 2FA for any user (enable or disable).
 * Body: { enabled: boolean }
 * PATCH /admin/access/two-factor/email/:usuarioId
 */
const adminSetEmailTwoFactorEnabled = async (req, res) => {
    try {
        const { usuarioId } = req.params;
        const { enabled } = req.body;
        if (typeof enabled !== 'boolean') {
            res.status(400).json({ error: 'enabled (boolean) é obrigatório' });
            return;
        }
        const user = await prismaClient_1.prisma.usuario.findUnique({ where: { id: usuarioId }, select: { id: true } });
        if (!user) {
            res.status(404).json({ error: 'Usuário não encontrado' });
            return;
        }
        const adminId = req.user.id;
        await (0, twoFactorHistoryService_1.setEmailTwoFactorEnabled)(usuarioId, enabled, adminId);
        res.json({
            message: enabled ? '2FA por email ativado pelo administrador' : '2FA por email desativado pelo administrador',
            usuarioId,
            enabled,
        });
    }
    catch (e) {
        console.error('[admin] adminSetEmailTwoFactorEnabled:', e);
        res.status(500).json({ error: 'Erro interno do servidor' });
    }
};
exports.adminSetEmailTwoFactorEnabled = adminSetEmailTwoFactorEnabled;
const userInclude = { select: { id: true, email: true, usuario_nomes: { orderBy: { timestamp: 'desc' }, take: 1, select: { nome: true } } } };
function mapHistoryRows(rows, kind, valueKey, method) {
    return rows.map((r) => ({
        id: r.id,
        kind,
        method,
        usuario_id: r.usuario_id,
        usuario_email: r.usuario.email,
        usuario_nome: r.usuario.usuario_nomes[0]?.nome ?? null,
        value: r[valueKey],
        activated_by: r.activated_by,
        activated_at: r.activated_at,
        activated_by_email: r.activator?.email ?? null,
        activated_by_nome: r.activator?.usuario_nomes[0]?.nome ?? null,
        cancelled_by: r.cancelled_by,
        cancelled_at: r.cancelled_at,
        cancelled_by_email: r.canceller?.email ?? null,
        cancelled_by_nome: r.canceller?.usuario_nomes[0]?.nome ?? null,
        changed_at: r.activated_at ?? r.cancelled_at,
    }));
}
/** Full chronological history of all 2FA enabled/required changes */
const getTwoFactorHistory = async (_req, res) => {
    try {
        const inc = { usuario: userInclude, activator: userInclude, canceller: userInclude };
        const orderBy = { activated_at: 'desc' };
        const [mobileEnabled, mobileRequired, emailEnabled] = await Promise.all([
            prismaClient_1.prisma.usuarioTwoFactorMobileEnabled.findMany({ orderBy, include: inc }),
            prismaClient_1.prisma.usuarioTwoFactorMobileRequired.findMany({ orderBy, include: inc }),
            prismaClient_1.prisma.usuarioTwoFactorEmailEnabled.findMany({ orderBy, include: inc }),
        ]);
        const combined = [
            ...mapHistoryRows(mobileEnabled, 'enabled', 'enabled', 'mobile'),
            ...mapHistoryRows(mobileRequired, 'required', 'required', 'mobile'),
            ...mapHistoryRows(emailEnabled, 'enabled', 'enabled', 'email'),
        ].sort((a, b) => new Date(b.changed_at ?? 0).getTime() - new Date(a.changed_at ?? 0).getTime());
        res.json(combined);
    }
    catch (e) {
        console.error('[admin] getTwoFactorHistory:', e);
        res.status(500).json({ error: 'Erro interno do servidor' });
    }
};
exports.getTwoFactorHistory = getTwoFactorHistory;
/** All active grants for every user — for the management overview table */
const getAllActiveGrants = async (_req, res) => {
    try {
        const rows = await prismaClient_1.prisma.usuarioFuncionalidadeAcesso.findMany({
            where: { deleted_at: null },
            include: {
                usuario: { select: { id: true, email: true, usuario_nomes: { orderBy: { timestamp: 'desc' }, take: 1, select: { nome: true } } } },
                funcionalidade: true,
                acesso: true,
                granter: { select: { id: true, email: true, usuario_nomes: { orderBy: { timestamp: 'desc' }, take: 1, select: { nome: true } } } },
            },
            orderBy: { granted_at: 'desc' },
        });
        res.json(rows);
    }
    catch (e) {
        res.status(500).json({ error: 'Erro interno do servidor' });
    }
};
exports.getAllActiveGrants = getAllActiveGrants;
//# sourceMappingURL=accessGrant.controllers.js.map