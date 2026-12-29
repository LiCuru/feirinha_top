import { esquecerExigenciaDe2FA } from '../middleware/sessionAuth';
import { Response } from 'express';
import { AuthenticatedRequest } from '../middleware/sessionAuth';
import { prisma } from '../prismaClient';
import { requestContext } from '../requestContext';
import AccessGrantService, { AccessDeniedError, AlreadyGrantedError, ProtectedPermissionError, ForaDoEscopoError, PLATAFORMA_FUNCIONALIDADES, PLATAFORMA_GRANT_MATRIX,
} from '../services/security/accessGrantService';
import { PasswordService } from '../services/auth/passwordService';
import SecureSessionService from '../services/auth/sessionServiceSecure';
import { whereSessaoAtiva } from '../services/auth/sessaoAtiva';
import { AdminActionLogService } from '../services/security/adminActionLogService';
import { VendedorAutorizacaoService } from '../services/marketplace/vendedorAutorizacaoService';
import { motivoDaRecusaSeOperador } from '../services/security/protecaoDeOperador';
import { sendAdminPasswordResetAlertEmail } from '../services/infra/emailService';
import { getClientIP } from '../utils/getClientIP';
import { DeviceSecurityService } from '../services/security/deviceSecurityService';
import { motivoManual, resumoDoMotivo, motivoParaTela } from '../services/security/motivoBloqueio';

/**
 * Bloqueio feito à mão exige o motivo escrito (D110, 2026-11-28): sem ele a
 * decisão não pode ser conferida nem contestada depois. Devolve o texto
 * aparado, ou responde 400 e devolve null.
 */
const MOTIVO_MINIMO = 3;
function exigirMotivo(req: AuthenticatedRequest, res: Response, oQue: string): string | null {
  const texto = typeof req.body?.reason === 'string' ? req.body.reason.trim() : '';
  if (texto.length < MOTIVO_MINIMO) {
    res.status(400).json({ code: 'MOTIVO_OBRIGATORIO', error: `Escreva o motivo para ${oQue}. Ele fica gravado junto do bloqueio.` });
    return null;
  }
  return texto.slice(0, 255);
}
import {
    getTwoFactorEnabled,
    getTwoFactorStatus as get2FAHistoryStatus,
    setMobileEnabled,
    setMobileRequired,
    setEmailTwoFactorEnabled,
} from '../services/auth/twoFactorHistoryService';

// ─── Lookup helpers ───────────────────────────────────────────────────────────

/**
 * Funcionalidades concedíveis NA PLATAFORMA (administração do site), cada uma
 * com os níveis válidos — o painel monta o seletor de nível a partir disso.
 * As de grupo ficam de fora: concedem-se pelo quadro de membros do grupo.
 */
export const listFuncionalidades = async (_req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const rows = await prisma.funcionalidade.findMany({
      where: { funcionalidade: { in: [...PLATAFORMA_FUNCIONALIDADES] } },
      orderBy: { funcionalidade: 'asc' },
    });
    res.json(rows.map((r) => ({ ...r, acessos: PLATAFORMA_GRANT_MATRIX[r.funcionalidade] ?? [] })));
  } catch (e) {
    res.status(500).json({ error: 'Erro interno do servidor' });
  }
};

/** List all acessos */
export const listAcessos = async (_req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const rows = await prisma.acesso.findMany({ orderBy: { acesso: 'asc' } });
    res.json(rows);
  } catch (e) {
    res.status(500).json({ error: 'Erro interno do servidor' });
  }
};

/** List all users (id + email + latest name) for the grant picker */
export const listUsuarios = async (_req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const rows = await prisma.usuario.findMany({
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
  } catch (e) {
    res.status(500).json({ error: 'Erro interno do servidor' });
  }
};

// ─── Grant / revoke user-level access ────────────────────────────────────────

export const grantUserAccess = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const { targetUserId, funcionalidadeId, acessoId } = req.body;
    if (!targetUserId || !funcionalidadeId || !acessoId) {
      res.status(400).json({ error: 'targetUserId, funcionalidadeId e acessoId são obrigatórios' });
      return;
    }
    const grant = await AccessGrantService.grantUserAccess({
      granterId: req.user!.id,
      targetUserId,
      funcionalidadeId,
      acessoId,
    });
    res.status(201).json(grant);
  } catch (e) {
    if (e instanceof ForaDoEscopoError)        { res.status(400).json({ error: e.message }); return; }
    if (e instanceof ProtectedPermissionError) { res.status(403).json({ error: e.message }); return; }
    if (e instanceof AccessDeniedError)        { res.status(403).json({ error: e.message }); return; }
    if (e instanceof AlreadyGrantedError)      { res.status(409).json({ error: e.message }); return; }
    console.error('[accessGrant] grantUserAccess:', e);
    res.status(500).json({ error: 'Erro interno do servidor' });
  }
};

export const revokeUserAccess = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const { targetUserId, funcionalidadeId, acessoId } = req.body;
    if (!targetUserId || !funcionalidadeId || !acessoId) {
      res.status(400).json({ error: 'targetUserId, funcionalidadeId e acessoId são obrigatórios' });
      return;
    }
    const revoked = await AccessGrantService.revokeUserAccess({
      revokerId: req.user!.id,
      targetUserId,
      funcionalidadeId,
      acessoId,
    });
    if (!revoked) { res.status(404).json({ error: 'Permissão ativa não encontrada' }); return; }
    res.json({ message: 'Permissão revogada com sucesso' });
  } catch (e) {
    if (e instanceof ProtectedPermissionError) { res.status(403).json({ error: e.message }); return; }
    if (e instanceof AccessDeniedError)        { res.status(403).json({ error: e.message }); return; }
    console.error('[accessGrant] revokeUserAccess:', e);
    res.status(500).json({ error: 'Erro interno do servidor' });
  }
};

/** Set a one-time (temporary) password for a user */
export const setOneTimePassword = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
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
    const adminId = req.user!.id;

    // Nunca sobre a própria conta: esta ação troca a senha E apaga o 2FA sem
    // pedir a senha atual — numa sessão de operador sequestrada, seria o
    // atalho para tomar a conta de vez. A própria senha se troca em Segurança.
    if (targetUserId === adminId) {
      res.status(403).json({ error: 'Use "Alterar senha" para a sua própria conta.' });
      return;
    }

    // BE-04: never let one operator reset another operator's credentials.
    if (await AccessGrantService.userHasRootPermission(targetUserId)) {
      res.status(403).json({
        error: 'Não é permitido redefinir a senha de outro operador de segurança.',
      });
      return;
    }

    const result = await PasswordService.setOneTimePassword(targetUserId, adminId);
    // A credencial mudou: nenhuma sessão antiga da conta continua valendo.
    await SecureSessionService.revokeAllUserSessions(targetUserId, adminId);

    // Audit the action with the actor, target and reason.
    await AdminActionLogService.record({
      adminId,
      action:     'set_one_time_password',
      targetType: 'usuario',
      targetId:   targetUserId,
      reason:     reason.trim(),
      ipAddress:  getClientIP(req) ?? null,
    });

    // Never let an admin-initiated credential reset be silent.
    const target = await prisma.usuario.findUnique({
      where: { id: targetUserId }, select: { email: true },
    });
    if (target?.email) {
      sendAdminPasswordResetAlertEmail(target.email).catch(() => { /* non-fatal */ });
    }

    res.status(200).json({ temporaryPassword: result.temporaryPassword });
  } catch (e: any) {
    if (e?.name === 'NotFoundError' || e?.message?.includes('não encontrado')) {
      res.status(404).json({ error: e.message });
      return;
    }
    console.error('[accessGrant] setOneTimePassword failed');
    res.status(500).json({ error: 'Erro ao gerar senha temporária' });
  }
};

// ─── Session management ───────────────────────────────────────────────────────

/** List all active sessions for the admin panel (não revogadas, não expiradas, em uso) */
export const listActiveSessions = async (_req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const rows = await prisma.sessao.findMany({
      where: whereSessaoAtiva(),
      include: {
        usuario:       { select: { id: true, email: true, usuario_nomes: { orderBy: { timestamp: 'desc' }, take: 1, select: { nome: true } } } },
        device_detail: { select: { user_agent: true } },
      },
      orderBy: { created_at: 'desc' },
    });
    res.json(rows.map(s => ({
      id:               s.id,
      usuario_id:       s.usuario_id,
      email:            s.usuario.email,
      nome:             s.usuario.usuario_nomes[0]?.nome ?? null,
      device_detail_id: s.device_detail_id,
      user_agent:       s.device_detail?.user_agent ?? null,
      ip_address:       s.ip_address,
      created_at:       s.created_at,
      last_used_at:     s.last_used_at,
      expires_at:       s.expires_at,
      trusted_device:   s.trusted_device,
    })));
  } catch (e) {
    res.status(500).json({ error: 'Erro interno do servidor' });
  }
};

/** Admin-force-revoke any active session */
export const adminRevokeSession = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const { sessionId } = req.params;
    if (!sessionId) { res.status(400).json({ error: 'sessionId é obrigatório' }); return; }

    const ok = await SecureSessionService.adminRevokeSession(sessionId, req.user!.id);
    if (!ok) { res.status(404).json({ error: 'Sessão não encontrada ou já revogada' }); return; }
    await AdminActionLogService.record({
      adminId:    req.user!.id,
      action:     'revoke_session',
      targetType: 'sessao',
      targetId:   sessionId,
      reason:     typeof req.body?.reason === 'string' ? req.body.reason : null,
      ipAddress:  getClientIP(req) ?? null,
    });
    res.json({ message: 'Sessão revogada com sucesso', sessionId });
  } catch (e) {
    console.error('[admin] adminRevokeSession:', e);
    res.status(500).json({ error: 'Erro interno do servidor' });
  }
};

// ─── Per-user forbidden device management ─────────────────────────────────────

/** List all devices that can be forbidden (active sessions with a device_detail_id) */
export const listDevicesForBlacklist = async (_req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const rows = await prisma.sessao.findMany({
      where: whereSessaoAtiva({ device_detail_id: { not: null } }),
      include: {
        usuario:       { select: { id: true, email: true, usuario_nomes: { orderBy: { timestamp: 'desc' }, take: 1, select: { nome: true } } } },
        device_detail: { select: { id: true, user_agent: true, fingerprint_hash: true, device_type: true } },
      },
      orderBy: { created_at: 'desc' },
    });

    // Deduplicate by device_detail_id — keep most recent session per device.
    const seen = new Set<string>();
    const deduped = rows.filter(s => {
      if (!s.device_detail_id || seen.has(s.device_detail_id)) return false;
      seen.add(s.device_detail_id);
      return true;
    });

    // BE-12: resolve forbidden/trusted state for ALL devices in two set-based
    // queries instead of two queries per device inside the loop.
    const deviceIds = [...seen];
    const [forbidden, trusted] = await Promise.all([
      prisma.usuarioForbiddenDevice.findMany({
        where: { device_detail_id: { in: deviceIds }, unforbidden: false },
        select: { id: true, device_detail_id: true },
      }),
      prisma.usuarioTrustedDevice.findMany({
        where: { device_detail_id: { in: deviceIds }, trusted: true },
        select: { usuario_id: true, device_detail_id: true },
      }),
    ]);
    const forbiddenByDevice = new Map(forbidden.map(f => [f.device_detail_id, f.id]));
    const trustedKeys = new Set(trusted.map(t => `${t.usuario_id}:${t.device_detail_id}`));

    const result = deduped.map(s => {
      const entryId = forbiddenByDevice.get(s.device_detail_id!);
      return {
        device_detail_id:  s.device_detail_id,
        usuario_id:        s.usuario_id,
        email:             s.usuario.email,
        nome:              s.usuario.usuario_nomes[0]?.nome ?? null,
        user_agent:        s.device_detail?.user_agent ?? null,
        fingerprint_hash:  s.device_detail?.fingerprint_hash ?? null,
        device_type:       s.device_detail?.device_type ?? null,
        session_created_at: s.created_at,
        blacklisted:       entryId != null,
        blacklist_entry_id: entryId ?? null,
        is_trusted:        trustedKeys.has(`${s.usuario_id}:${s.device_detail_id}`),
      };
    });
    res.json(result);
  } catch (e) {
    console.error('[admin] listDevicesForBlacklist:', e);
    res.status(500).json({ error: 'Erro interno do servidor' });
  }
};

/** Forbid a device for a given user */
export const blacklistDevice = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const { usuarioId, deviceDetailId } = req.body;
    if (!usuarioId || !deviceDetailId) {
      res.status(400).json({ error: 'usuarioId e deviceDetailId são obrigatórios' });
      return;
    }
    const textoDoMotivo = exigirMotivo(req, res, 'proibir o aparelho nesta conta');
    if (!textoDoMotivo) return;

    // Idempotent — only create if not already forbidden
    const existing = await prisma.usuarioForbiddenDevice.findFirst({
      where: { usuario_id: usuarioId, device_detail_id: deviceDetailId, unforbidden: false },
    });
    if (existing) {
      res.status(409).json({ error: 'Dispositivo já está na lista de proibidos' });
      return;
    }

    const now = new Date();

    // If device is trusted by this user, revoke the trust record
    const trustedEntry = await prisma.usuarioTrustedDevice.findFirst({
      where: { usuario_id: usuarioId, device_detail_id: deviceDetailId, trusted: true },
    });
    if (trustedEntry) {
      await prisma.usuarioTrustedDevice.update({
        where: { id: trustedEntry.id },
        data:  { trusted: false, untrusted_at: now, untrusted_by: req.user!.id },
      });
      // Also flip trusted_device flag on any active session for this user+device
      await prisma.sessao.updateMany({
        where: { usuario_id: usuarioId, device_detail_id: deviceDetailId, revoked: false },
        data:  { trusted_device: false },
      });
    }

    // D110: o porquê fica gravado na própria linha (o texto de quem proibiu, se houver).
    const motivoProibir = motivoManual(textoDoMotivo, 'Aparelho proibido nesta conta por uma pessoa da administração', {
      confianca_revogada: !!trustedEntry,
    });
    const entry = await prisma.usuarioForbiddenDevice.create({
      data: {
        usuario_id:       usuarioId,
        device_detail_id: deviceDetailId,
        forbidden_by:     req.user!.id,
        unforbidden:      false,
        reason:           resumoDoMotivo(motivoProibir),
        detalhes:         motivoProibir as any,
      },
    });
    res.status(201).json({ ...entry, wasTrusted: !!trustedEntry });
  } catch (e) {
    console.error('[admin] blacklistDevice:', e);
    res.status(500).json({ error: 'Erro interno do servidor' });
  }
};

/** Remove a device from the forbidden list */
export const unblacklistDevice = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const { entryId } = req.params;
    const updated = await prisma.usuarioForbiddenDevice.updateMany({
      where: { id: entryId, unforbidden: false },
      data:  { unforbidden: true, unforbidden_at: new Date(), unforbidden_by: req.user!.id },
    });
    if (updated.count === 0) {
      res.status(404).json({ error: 'Entrada não encontrada ou já removida da lista de proibidos' });
      return;
    }
    res.json({ message: 'Dispositivo removido da lista de proibidos', entryId });
  } catch (e) {
    console.error('[admin] unblacklistDevice:', e);
    res.status(500).json({ error: 'Erro interno do servidor' });
  }
};

// ─── Global device forbidden list (forbidden_device table) ────────────────────

/** List every known device with its global forbidden status and linked users */
export const listAllDevices = async (_req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const rows = await prisma.deviceDetail.findMany({
      orderBy: { created_at: 'desc' },
      include: {
        forbidden_devices: {
          where:   { unforbidden: false },
          select:  { id: true, forbidden_by: true, timestamp: true,
                     forbidden_por: { select: { id: true, email: true } } },
          orderBy: { timestamp: 'desc' },
          take:    1,
        },
        usuario_trusted: { where: { trusted: true }, select: { id: true }, take: 1 },
        sessoes: {
          where:   { revoked: false },
          select:  { usuario_id: true, usuario: { select: { id: true, email: true, usuario_nomes: { orderBy: { timestamp: 'desc' }, take: 1, select: { nome: true } } } } },
          distinct: ['usuario_id'],
        },
        usuario_forbidden: {
          where:  { unforbidden: false },
          select: { usuario_id: true, usuario: { select: { id: true, email: true, usuario_nomes: { orderBy: { timestamp: 'desc' }, take: 1, select: { nome: true } } } } },
          distinct: ['usuario_id'],
        },
      },
    });
    res.json(rows.map(d => {
      const active = d.forbidden_devices[0] ?? null;

      // Merge users from active sessions + per-user forbidden entries, deduplicate
      const userMap = new Map<string, { id: string; email: string; nome: string | null }>();
      for (const s of d.sessoes) {
        if (!userMap.has(s.usuario_id)) {
          userMap.set(s.usuario_id, {
            id:    s.usuario.id,
            email: s.usuario.email,
            nome:  s.usuario.usuario_nomes[0]?.nome ?? null,
          });
        }
      }
      for (const f of d.usuario_forbidden) {
        if (!userMap.has(f.usuario_id)) {
          userMap.set(f.usuario_id, {
            id:    f.usuario.id,
            email: f.usuario.email,
            nome:  f.usuario.usuario_nomes[0]?.nome ?? null,
          });
        }
      }

      return {
        id:               d.id,
        fingerprint_hash: d.fingerprint_hash,
        user_agent:       d.user_agent,
        device_type:      d.device_type,
        mac_address:      d.mac_address,
        created_at:       d.created_at,
        blacklisted:      !!active,
        blacklisted_by:       active?.forbidden_by ?? null,
        blacklisted_by_email: active?.forbidden_por?.email ?? null,
        is_trusted:       d.usuario_trusted.length > 0,
        linked_users:     Array.from(userMap.values()),
      };
    }));
  } catch (e) {
    console.error('[admin] listAllDevices:', e);
    res.status(500).json({ error: 'Erro interno do servidor' });
  }
};

/** Globally forbid a device_detail (affects ALL users on that device) */
export const globalBlacklistDevice = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const { deviceDetailId } = req.body;
    if (!deviceDetailId) {
      res.status(400).json({ error: 'deviceDetailId é obrigatório' });
      return;
    }
    const textoDoMotivoGlobal = exigirMotivo(req, res, 'proibir o aparelho para todas as contas');
    if (!textoDoMotivoGlobal) return;

    const device = await prisma.deviceDetail.findUnique({ where: { id: deviceDetailId } });
    if (!device) { res.status(404).json({ error: 'Dispositivo não encontrado' }); return; }

    const alreadyForbidden = await prisma.forbiddenDevice.findFirst({
      where: { device_detail_id: deviceDetailId, unforbidden: false },
    });
    if (alreadyForbidden) { res.status(409).json({ error: 'Dispositivo já está na lista de proibidos global' }); return; }

    // O identificador descreve o tipo de aparelho, não o exemplar (2026-11-28):
    // quem proíbe precisa ver quantas contas usam o mesmo antes de barrar todas.
    const contas = await DeviceSecurityService.contasQueUsam(deviceDetailId);
    if (contas > 1 && req.body?.confirmarCompartilhado !== true) {
      res.status(409).json({
        code: 'IDENTIFICADOR_COMPARTILHADO',
        contas,
        error: `Este identificador de aparelho foi usado por ${contas} contas nos últimos 90 dias. Proibi-lo para todo mundo barra todas elas.`,
      });
      return;
    }

    const now = new Date();

    // Revoke all active trust records for every user who trusted this device
    const trustedEntries = await prisma.usuarioTrustedDevice.findMany({
      where: { device_detail_id: deviceDetailId, trusted: true },
      select: { id: true },
    });
    if (trustedEntries.length > 0) {
      await prisma.usuarioTrustedDevice.updateMany({
        where: { device_detail_id: deviceDetailId, trusted: true },
        data:  { trusted: false, untrusted_at: now, untrusted_by: req.user!.id },
      });
      await prisma.sessao.updateMany({
        where: { device_detail_id: deviceDetailId, revoked: false },
        data:  { trusted_device: false },
      });
    }

    // Create the historical forbidden_device record
    // D110: o porquê fica gravado na própria linha, com quantas contas foram alcançadas.
    const motivoGlobal = motivoManual(textoDoMotivoGlobal, 'Aparelho proibido para todas as contas por uma pessoa da administração', {
      contas_no_identificador_90_dias: contas, confirmou_identificador_compartilhado: req.body?.confirmarCompartilhado === true,
      confiancas_revogadas: trustedEntries.length,
    });
    await prisma.forbiddenDevice.create({
      data: { device_detail_id: deviceDetailId, forbidden_by: req.user!.id, reason: resumoDoMotivo(motivoGlobal), detalhes: motivoGlobal as any },
    });

    // Revoke every active session on this device
    const sessions = await prisma.sessao.findMany({
      where: { device_detail_id: deviceDetailId, revoked: false },
      select: { id: true },
    });
    for (const s of sessions) {
      await prisma.sessaoDetail.updateMany({
        where: { sessao_id: s.id, logout_time: null },
        data:  { logout_time: now, revoked: true, revoked_at: now, revoked_reason: 'global_device_forbidden' },
      });
      await prisma.sessao.update({
        where: { id: s.id },
        data:  { revoked: true, revoked_by: req.user!.id, revoked_at: now, revoked_reason: 'global_device_forbidden' },
      });
    }

    await AdminActionLogService.record({
      adminId:    req.user!.id,
      action:     'global_blacklist_device',
      targetType: 'device_detail',
      targetId:   deviceDetailId,
      reason:     typeof req.body?.reason === 'string' ? req.body.reason : null,
      metadata:   { sessionsRevoked: sessions.length, trustsRevoked: trustedEntries.length },
      ipAddress:  getClientIP(req) ?? null,
    });

    res.status(200).json({
      id: deviceDetailId,
      blacklisted: true,
      sessionsRevoked: sessions.length,
      trustsRevoked: trustedEntries.length,
    });
  } catch (e) {
    console.error('[admin] globalBlacklistDevice:', e);
    res.status(500).json({ error: 'Erro interno do servidor' });
  }
};

/** Remove a device from the global forbidden list (soft-unforbid) */
export const globalUnblacklistDevice = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const { deviceDetailId } = req.params;
    const device = await prisma.deviceDetail.findUnique({ where: { id: deviceDetailId } });
    if (!device) { res.status(404).json({ error: 'Dispositivo não encontrado' }); return; }

    const activeForbidden = await prisma.forbiddenDevice.findFirst({
      where: { device_detail_id: deviceDetailId, unforbidden: false },
    });
    if (!activeForbidden) { res.status(409).json({ error: 'Dispositivo não está na lista de proibidos global' }); return; }

    const now = new Date();
    await prisma.forbiddenDevice.updateMany({
      where: { device_detail_id: deviceDetailId, unforbidden: false },
      data:  { unforbidden: true, unforbidden_at: now, unforbidden_by: req.user!.id },
    });
    await AdminActionLogService.record({
      adminId:    req.user!.id,
      action:     'global_unblacklist_device',
      targetType: 'device_detail',
      targetId:   deviceDetailId,
      reason:     typeof req.body?.reason === 'string' ? req.body.reason : null,
      ipAddress:  getClientIP(req) ?? null,
    });
    res.json({ id: deviceDetailId, blacklisted: false });
  } catch (e) {
    console.error('[admin] globalUnblacklistDevice:', e);
    res.status(500).json({ error: 'Erro interno do servidor' });
  }
};

// ─── Lockout management ───────────────────────────────────────────────────────

/** List all currently-active lockouts with user + device info */
export const listActiveLockoutsAdmin = async (_req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const rows = await prisma.usuarioLockout.findMany({
      where: { locked_until: { gt: new Date() } },
      include: {
        usuario:       { select: { id: true, email: true, usuario_nomes: { orderBy: { timestamp: 'desc' }, take: 1, select: { nome: true } } } },
        device_detail: { select: { id: true, user_agent: true, device_type: true } },
        locker:        { select: { id: true, email: true, usuario_nomes: { orderBy: { timestamp: 'desc' }, take: 1, select: { nome: true } } } },
      },
      orderBy: { locked_at: 'desc' },
    });
    res.json(rows.map(r => ({
      id:                   r.id,
      usuario_id:           r.usuario_id,
      email:                r.usuario.email,
      nome:                 r.usuario.usuario_nomes[0]?.nome ?? null,
      locked_at:            r.locked_at,
      locked_until:         r.locked_until,
      device_detail_id:     r.device_detail_id,
      user_agent:           r.device_detail?.user_agent ?? null,
      device_type:          r.device_detail?.device_type ?? null,
      ...motivoParaTela(r as any),
      locked_by:            r.locked_by ?? null,
      locked_by_email:      r.locker?.email ?? null,
      locked_by_nome:       r.locker?.usuario_nomes[0]?.nome ?? null,
    })));
  } catch (e) {
    console.error('[admin] listActiveLockoutsAdmin:', e);
    res.status(500).json({ error: 'Erro interno do servidor' });
  }
};

/** Manually lock a user account for a given number of minutes (default 60) */
export const lockUser = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const { usuarioId, durationMinutes = 60 } = req.body;
    if (!usuarioId) { res.status(400).json({ error: 'usuarioId é obrigatório' }); return; }
    const reason = exigirMotivo(req, res, 'bloquear a conta');
    if (!reason) return;

    const user = await prisma.usuario.findUnique({ where: { id: usuarioId } });
    if (!user) { res.status(404).json({ error: 'Usuário não encontrado' }); return; }
    { const recusa = await motivoDaRecusaSeOperador(usuarioId, req.user!.id, 'bloquear'); if (recusa) { res.status(403).json({ error: recusa }); return; } }

    // Check if already locked
    const existing = await prisma.usuarioLockout.findFirst({
      where: { usuario_id: usuarioId, locked_until: { gt: new Date() } },
    });
    if (existing) { res.status(409).json({ error: 'Usuário já está bloqueado' }); return; }

    // Support indefinite lockout: durationMinutes = -1 or null means 100 years (effectively permanent)
    let lockedUntil: Date;
    let isIndefinite = false;
    
    if (durationMinutes === -1 || durationMinutes === null) {
      // Indefinite lockout: set to 100 years from now
      lockedUntil = new Date();
      lockedUntil.setFullYear(lockedUntil.getFullYear() + 100);
      isIndefinite = true;
    } else {
      lockedUntil = new Date(Date.now() + durationMinutes * 60 * 1000);
    }
    
    const adminId: string | undefined = req.user?.id;
    const lockout = await prisma.usuarioLockout.create({
      data: {
        usuario_id: usuarioId,
        locked_until: lockedUntil,
        locked_by: adminId ?? null,
        reason: typeof reason === 'string' ? reason.slice(0, 255) : null,
        // D110: o porquê completo, mesmo quando ninguém escreveu um motivo.
        detalhes: motivoManual(reason, isIndefinite ? 'Conta bloqueada por tempo indeterminado por uma pessoa da administração' : `Conta bloqueada por ${durationMinutes} minutos por uma pessoa da administração`, {
          duracao_minutos: isIndefinite ? null : durationMinutes, indeterminado: isIndefinite,
        }) as any,
      },
    });

    // Ensure the lockout is tracked in the request context for activity logging
    const ctx = requestContext.getStore();
    if (ctx) {
      ctx.touchedTables.push({
        tableName: 'usuario_lockout',
        rowId: lockout.id,
        operation: 'create',
      });
    }

    await AdminActionLogService.record({
      adminId:    adminId ?? 'unknown',
      action:     'lock_account',
      targetType: 'usuario',
      targetId:   usuarioId,
      reason:     typeof reason === 'string' ? reason : null,
      metadata:   { durationMinutes, indefinite: isIndefinite },
      ipAddress:  getClientIP(req) ?? null,
    });

    // D178: o bloqueio permanente é o banimento — a venda da pessoa cai junto.
    // O bloqueio já está gravado: uma falha aqui não o desfaz, mas é dita.
    let venda: Awaited<ReturnType<typeof VendedorAutorizacaoService.encerrarContaBloqueada>> | null = null;
    let vendaFalhou = false;
    if (isIndefinite) {
      try {
        venda = await VendedorAutorizacaoService.encerrarContaBloqueada(usuarioId, req.user!.id, reason);
      } catch (e) {
        vendaFalhou = true;
        console.error('[admin] lockUser: falha ao encerrar a venda da conta bloqueada:', e);
      }
    }

    res.status(201).json({
      id: lockout.id, 
      usuario_id: usuarioId, 
      locked_until: lockedUntil,
      indefinite: isIndefinite,
      venda,
      venda_falhou: vendaFalhou,
    });
  } catch (e) {
    console.error('[admin] lockUser:', e);
    res.status(500).json({ error: 'Erro interno do servidor' });
  }
};

/** Unlock a user by expiring all active lockout entries immediately */
export const unlockUser = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const { usuarioId } = req.params;
    const now = new Date();
    
    // First, find all active lockouts to get their IDs for activity logging
    const activeLockouts = await prisma.usuarioLockout.findMany({
      where: { usuario_id: usuarioId, locked_until: { gt: now } },
      select: { id: true },
    });
    
    if (activeLockouts.length === 0) { 
      res.status(404).json({ error: 'Nenhum bloqueio ativo encontrado para este usuário' }); 
      return; 
    }
    
    // Update all active lockouts
    const result = await prisma.usuarioLockout.updateMany({
      where: { usuario_id: usuarioId, locked_until: { gt: now } },
      data:  { locked_until: now, unlocked_at: now, unlocked_by: req.user!.id },
    });
    
    // Log activity for each unlocked entry
    const ctx = requestContext.getStore();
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
  } catch (e) {
    console.error('[admin] unlockUser:', e);
    res.status(500).json({ error: 'Erro interno do servidor' });
  }
};

/** Full lockout history (including expired) */
export const listLockoutHistory = async (_req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const rows = await prisma.usuarioLockout.findMany({
      include: {
        usuario:       { select: { id: true, email: true, usuario_nomes: { orderBy: { timestamp: 'desc' }, take: 1, select: { nome: true } } } },
        device_detail: { select: { id: true, user_agent: true, device_type: true } },
        locker:        { select: { id: true, email: true, usuario_nomes: { orderBy: { timestamp: 'desc' }, take: 1, select: { nome: true } } } },
        unlocker:      { select: { id: true, email: true, usuario_nomes: { orderBy: { timestamp: 'desc' }, take: 1, select: { nome: true } } } },
      },
      orderBy: { locked_at: 'desc' },
      take: 500,
    });
    const now = new Date();
    res.json(rows.map(r => ({
      id:                   r.id,
      usuario_id:           r.usuario_id,
      email:                r.usuario.email,
      nome:                 r.usuario.usuario_nomes[0]?.nome ?? null,
      locked_at:            r.locked_at,
      locked_until:         r.locked_until,
      device_detail_id:     r.device_detail_id,
      user_agent:           r.device_detail?.user_agent ?? null,
      device_type:          r.device_detail?.device_type ?? null,
      expired:              r.locked_until <= now,
      ...motivoParaTela(r as any),
      locked_by:            r.locked_by ?? null,
      locked_by_email:      r.locker?.email ?? null,
      locked_by_nome:       r.locker?.usuario_nomes[0]?.nome ?? null,
      unlocked_at:          r.unlocked_at ?? null,
      unlocked_by:          r.unlocked_by ?? null,
      unlocked_by_email:    r.unlocker?.email ?? null,
      unlocked_by_nome:     r.unlocker?.usuario_nomes[0]?.nome ?? null,
    })));
  } catch (e) {
    console.error('[admin] listLockoutHistory:', e);
    res.status(500).json({ error: 'Erro interno do servidor' });
  }
};

// ─── Historical / revoked views ───────────────────────────────────────────────

/** All revoked sessions with full user + device info */
export const listRevokedSessions = async (_req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const rows = await prisma.sessao.findMany({
      where: { revoked: true },
      include: {
        usuario:       { select: { id: true, email: true, usuario_nomes: { orderBy: { timestamp: 'desc' }, take: 1, select: { nome: true } } } },
        device_detail: { select: { id: true, user_agent: true, device_type: true } },
        revoker: { select: { id: true, email: true, usuario_nomes: { orderBy: { timestamp: 'desc' }, take: 1, select: { nome: true } } } },
      },
      orderBy: { revoked_at: 'desc' },
      take: 500,
    });
    res.json(rows.map(s => ({
      id:               s.id,
      usuario_id:       s.usuario_id,
      email:            s.usuario.email,
      nome:             s.usuario.usuario_nomes[0]?.nome ?? null,
      device_detail_id: s.device_detail_id,
      user_agent:       s.device_detail?.user_agent ?? null,
      device_type:      s.device_detail?.device_type ?? null,
      ip_address:       s.ip_address,
      created_at:       s.created_at,
      revoked_at:       s.revoked_at,
      revoked_reason:   s.revoked_reason,
      revoked_by:       s.revoked_by,
      revoked_by_email: s.revoker?.email ?? null,
      revoked_by_nome:  s.revoker?.usuario_nomes[0]?.nome ?? null,
    })));
  } catch (e) {
    console.error('[admin] listRevokedSessions:', e);
    res.status(500).json({ error: 'Erro interno do servidor' });
  }
};

/** Full history of usuario_forbidden_device — including already-unforbidden entries */
export const listBlacklistedDevicesHistory = async (_req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const rows = await prisma.usuarioForbiddenDevice.findMany({
      include: {
        usuario:         { select: { id: true, email: true, usuario_nomes: { orderBy: { timestamp: 'desc' }, take: 1, select: { nome: true } } } },
        device_detail:   { select: { id: true, user_agent: true, device_type: true, fingerprint_hash: true } },
        forbidden_por:   { select: { id: true, email: true, usuario_nomes: { orderBy: { timestamp: 'desc' }, take: 1, select: { nome: true } } } },
        unforbidden_por: { select: { id: true, email: true, usuario_nomes: { orderBy: { timestamp: 'desc' }, take: 1, select: { nome: true } } } },
      },
      orderBy: { timestamp: 'desc' },
      take: 500,
    });
    res.json(rows.map(r => ({
      id:                   r.id,
      usuario_id:           r.usuario_id,
      email:                r.usuario.email,
      nome:                 r.usuario.usuario_nomes[0]?.nome ?? null,
      device_detail_id:     r.device_detail_id,
      user_agent:           r.device_detail.user_agent ?? null,
      device_type:          r.device_detail.device_type ?? null,
      fingerprint_hash:     r.device_detail.fingerprint_hash ?? null,
      blacklisted_at:       r.timestamp,
      ...motivoParaTela(r as any),
      blacklisted_by:       r.forbidden_by ?? null,
      blacklisted_by_email: r.forbidden_por?.email ?? null,
      blacklisted_by_nome:  r.forbidden_por?.usuario_nomes[0]?.nome ?? null,
      unblacklisted:        r.unforbidden,
      unblacklisted_at:     r.unforbidden_at ?? null,
      unblacklisted_by:     r.unforbidden_by ?? null,
      unblacklisted_by_email: r.unforbidden_por?.email ?? null,
      unblacklisted_by_nome:  r.unforbidden_por?.usuario_nomes[0]?.nome ?? null,
    })));
  } catch (e) {
    console.error('[admin] listBlacklistedDevicesHistory:', e);
    res.status(500).json({ error: 'Erro interno do servidor' });
  }
};

/**
 * Paginated full history of the forbidden_device table.
 * GET /admin/access/forbidden-device-history?page=1&pageSize=25&deviceDetailId=&forbiddenBy=&unforbidden=
 */
export const listForbiddenDeviceHistory = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const page       = Math.max(1, parseInt(String(req.query.page     ?? 1)));
    const pageSize   = Math.min(100, Math.max(1, parseInt(String(req.query.pageSize ?? 25))));
    const skip       = (page - 1) * pageSize;

    const { deviceDetailId, forbiddenBy, unforbidden, startDate, endDate } = req.query as Record<string, string | undefined>;

    const where: any = {};
    if (deviceDetailId) where.device_detail_id = deviceDetailId;
    if (forbiddenBy)    where.forbidden_by      = forbiddenBy;
    if (unforbidden === 'true')  where.unforbidden = true;
    if (unforbidden === 'false') where.unforbidden = false;
    
    if (startDate || endDate) {
      where.timestamp = {};
      if (startDate) where.timestamp.gte = new Date(startDate);
      if (endDate)   where.timestamp.lte = new Date(endDate);
    }

    const userIncludeLocal = {
      select: {
        id: true, email: true,
        usuario_nomes: { orderBy: { timestamp: 'desc' as const }, take: 1, select: { nome: true } },
      },
    };

    const [total, rows] = await Promise.all([
      prisma.forbiddenDevice.count({ where }),
      prisma.forbiddenDevice.findMany({
        where,
        orderBy: { timestamp: 'desc' },
        skip,
        take: pageSize,
        include: {
          device_detail: {
            select: {
              id: true, user_agent: true, device_type: true, fingerprint_hash: true,
              sessoes: {
                where:    { revoked: false },
                select:   { usuario_id: true, usuario: userIncludeLocal },
                distinct: ['usuario_id'],
              },
              usuario_forbidden: {
                where:    { unforbidden: false },
                select:   { usuario_id: true, usuario: userIncludeLocal },
                distinct: ['usuario_id'],
              },
            },
          },
          forbidden_por:  userIncludeLocal,
          unforbidden_por: userIncludeLocal,
        },
      }),
    ]);

    const data = rows.map(r => {
      const userMap = new Map<string, { id: string; email: string; nome: string | null }>();
      for (const s of r.device_detail.sessoes) {
        if (!userMap.has(s.usuario_id))
          userMap.set(s.usuario_id, { id: s.usuario.id, email: s.usuario.email, nome: s.usuario.usuario_nomes[0]?.nome ?? null });
      }
      for (const f of r.device_detail.usuario_forbidden) {
        if (!userMap.has(f.usuario_id))
          userMap.set(f.usuario_id, { id: f.usuario.id, email: f.usuario.email, nome: f.usuario.usuario_nomes[0]?.nome ?? null });
      }

      return {
        ...motivoParaTela(r as any),
        id:                   r.id,
        device_detail_id:     r.device_detail_id,
        user_agent:           r.device_detail.user_agent ?? null,
        device_type:          r.device_detail.device_type ?? null,
        fingerprint_hash:     r.device_detail.fingerprint_hash ?? null,
        timestamp:            r.timestamp,
        forbidden_by:         r.forbidden_by ?? null,
        forbidden_by_email:   r.forbidden_por?.email ?? null,
        forbidden_by_nome:    r.forbidden_por?.usuario_nomes[0]?.nome ?? null,
        unforbidden:          r.unforbidden,
        unforbidden_at:       r.unforbidden_at ?? null,
        unforbidden_by:       r.unforbidden_by ?? null,
        unforbidden_by_email: r.unforbidden_por?.email ?? null,
        unforbidden_by_nome:  r.unforbidden_por?.usuario_nomes[0]?.nome ?? null,
        linked_users:         Array.from(userMap.values()),
      };
    });

    res.json({ total, page, pageSize, totalPages: Math.ceil(total / pageSize), data });
  } catch (e) {
    console.error('[admin] listForbiddenDeviceHistory:', e);
    res.status(500).json({ error: 'Erro interno do servidor' });
  }
};

/** All globally forbidden devices (device_detail.globally_forbidden = true) */
export const listGloballyBlacklistedDevices = async (_req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const records = await prisma.forbiddenDevice.findMany({
      where:   { unforbidden: false },
      orderBy: { timestamp: 'desc' },
      include: {
        device_detail: true,
        forbidden_por: { select: { id: true, email: true, usuario_nomes: { orderBy: { timestamp: 'desc' }, take: 1, select: { nome: true } } } },
      },
    });
    res.json(records.map(r => ({
      id:                   r.device_detail.id,
      fingerprint_hash:     r.device_detail.fingerprint_hash,
      user_agent:           r.device_detail.user_agent,
      device_type:          r.device_detail.device_type,
      mac_address:          r.device_detail.mac_address,
      created_at:           r.device_detail.created_at,
      forbidden_record_id:  r.id,
      blacklisted_at:       r.timestamp,
      ...motivoParaTela(r as any),
      blacklisted_by:       r.forbidden_by ?? null,
      blacklisted_by_email: r.forbidden_por?.email ?? null,
      blacklisted_by_nome:  r.forbidden_por?.usuario_nomes[0]?.nome ?? null,
    })));
  } catch (e) {
    console.error('[admin] listGloballyBlacklistedDevices:', e);
    res.status(500).json({ error: 'Erro interno do servidor' });
  }
};

/** All revoked (soft-deleted) grants */
export const listRevokedGrants = async (_req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const rows = await prisma.usuarioFuncionalidadeAcesso.findMany({
      where: { deleted_at: { not: null } },
      include: {
        usuario:        { select: { id: true, email: true, usuario_nomes: { orderBy: { timestamp: 'desc' }, take: 1, select: { nome: true } } } },
        funcionalidade: true,
        acesso:         true,
        granter:        { select: { id: true, email: true, usuario_nomes: { orderBy: { timestamp: 'desc' }, take: 1, select: { nome: true } } } },
        deleter: { select: { id: true, email: true, usuario_nomes: { orderBy: { timestamp: 'desc' }, take: 1, select: { nome: true } } } },
      },
      orderBy: { deleted_at: 'desc' },
      take: 500,
    });
    res.json(rows.map(r => ({
      id:                r.id,
      usuario_id:        r.usuario_id,
      email:             r.usuario.email,
      nome:              r.usuario.usuario_nomes[0]?.nome ?? null,
      funcionalidade_id: r.funcionalidade_id,
      funcionalidade:    r.funcionalidade.funcionalidade,
      acesso_id:         r.acesso_id,
      acesso:            r.acesso.acesso,
      granted_by:        r.granted_by,
      granter_email:     r.granter.email,
      granter_nome:      r.granter.usuario_nomes[0]?.nome ?? null,
      granted_at:        r.granted_at,
      deleted_at:        r.deleted_at,
      deleted_by:        r.deleted_by ?? null,
      deleted_by_email:  r.deleter?.email ?? null,
      deleted_by_nome:   r.deleter?.usuario_nomes[0]?.nome ?? null,
    })));
  } catch (e) {
    console.error('[admin] listRevokedGrants:', e);
    res.status(500).json({ error: 'Erro interno do servidor' });
  }
};

// ─── 2FA policy & enrollment management ──────────────────────────────────────

/** List all non-deleted users with their current 2FA state */
export const listUsuariosTwoFactorStatus = async (_req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const rows = await prisma.usuario.findMany({
      where: { deleted_at: null, banned: false },
      select: {
        id: true,
        email: true,
        usuario_nomes: { orderBy: { timestamp: 'desc' }, take: 1, select: { nome: true } },
      },
      orderBy: { email: 'asc' },
    });

    const result = await Promise.all(rows.map(async u => {
      const status = await get2FAHistoryStatus(u.id);
      return {
        id:                        u.id,
        email:                     u.email,
        nome:                      u.usuario_nomes[0]?.nome ?? null,
        two_factor_enabled:        status.enabled,
        two_factor_required:       status.required,
        mobile_2fa_enabled:        status.mobile_enabled,
        mobile_2fa_required:       status.mobile_required,
        email_2fa_enabled:         status.email_enabled,
      };
    }));

    res.json(result);
  } catch (e) {
    console.error('[admin] listUsuariosTwoFactorStatus:', e);
    res.status(500).json({ error: 'Erro interno do servidor' });
  }
};

/**
 * Set (or unset) the two_factor_required flag for a user.
 * Body: { usuarioId, required, method?: 'mobile' | 'email' }
 * Defaults to mobile when method is omitted.
 */
export const setTwoFactorRequired = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const { usuarioId, required, method } = req.body;
    if (!usuarioId || typeof required !== 'boolean') {
      res.status(400).json({ error: 'usuarioId e required (boolean) são obrigatórios' });
      return;
    }
    const user = await prisma.usuario.findUnique({ where: { id: usuarioId } });
    if (!user) { res.status(404).json({ error: 'Usuário não encontrado' }); return; }

    const adminId = (req as AuthenticatedRequest).user!.id;
    await setMobileRequired(usuarioId, required, adminId);
    esquecerExigenciaDe2FA(usuarioId); // A07-5: a exigência vale já na próxima requisição da conta

    res.json({ message: required ? '2FA marcado como obrigatório' : 'Obrigatoriedade de 2FA removida', usuarioId, required, method: 'mobile' });
  } catch (e) {
    console.error('[admin] setTwoFactorRequired:', e);
    res.status(500).json({ error: 'Erro interno do servidor' });
  }
};

/** Admin-force disable 2FA for a user (clears secret, backup codes, enrollment flag).
 *  Does NOT clear two_factor_required — policy stays, user must re-enroll. */
export const adminDisable2FA = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const { usuarioId } = req.params;
    const user = await prisma.usuario.findUnique({
      where: { id: usuarioId },
      select: { id: true },
    });
    if (!user) { res.status(404).json({ error: 'Usuário não encontrado' }); return; }
    { const recusa = await motivoDaRecusaSeOperador(usuarioId, req.user!.id, 'desligar o 2FA de'); if (recusa) { res.status(403).json({ error: recusa }); return; } }

    const twoFactorEnabled = await getTwoFactorEnabled(usuarioId);
    if (!twoFactorEnabled) {
      res.status(409).json({ error: 'Este usuário não tem 2FA ativo' });
      return;
    }

    const adminId = (req as AuthenticatedRequest).user!.id;

    await prisma.$transaction(async (tx) => {
      await tx.usuario.update({
        where: { id: usuarioId },
        data: {
          two_factor_secret:            null,
          two_factor_backup_codes:      null,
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
        data:  { revoked: true, revoked_at: new Date(), revoked_reason: 'admin_2fa_reset' },
      });
      await tx.twoFactorAttempt.create({
        data: {
          usuario_id:      usuarioId,
          device_detail_id: null,
          attempt_type:    'admin_disable',
          success:         true,
        },
      });
    });

    await AdminActionLogService.record({
      adminId,
      action:     'disable_2fa',
      targetType: 'usuario',
      targetId:   usuarioId,
      reason:     typeof req.body?.reason === 'string' ? req.body.reason : null,
      ipAddress:  getClientIP(req) ?? null,
    });

    res.json({ message: '2FA desativado pelo administrador. Todas as sessões foram revogadas.', usuarioId });
  } catch (e) {
    console.error('[admin] adminDisable2FA:', e);
    res.status(500).json({ error: 'Erro interno do servidor' });
  }
};

/**
 * Admin toggle email 2FA for any user (enable or disable).
 * Body: { enabled: boolean }
 * PATCH /admin/access/two-factor/email/:usuarioId
 */
export const adminSetEmailTwoFactorEnabled = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const { usuarioId } = req.params;
    const { enabled } = req.body;
    if (typeof enabled !== 'boolean') {
      res.status(400).json({ error: 'enabled (boolean) é obrigatório' });
      return;
    }
    const user = await prisma.usuario.findUnique({ where: { id: usuarioId }, select: { id: true } });
    if (!user) { res.status(404).json({ error: 'Usuário não encontrado' }); return; }
    { const recusa = await motivoDaRecusaSeOperador(usuarioId, (req as AuthenticatedRequest).user!.id, 'mudar o 2FA de'); if (recusa) { res.status(403).json({ error: recusa }); return; } }

    const adminId = (req as AuthenticatedRequest).user!.id;
    await setEmailTwoFactorEnabled(usuarioId, enabled, adminId);
    // Fica no registro de ações de administração (A09-2): mexer no segundo
    // fator de outra conta não pode aparecer só no registro genérico.
    await AdminActionLogService.record({
      adminId,
      action:     enabled ? 'ligar_2fa_email' : 'desligar_2fa_email',
      targetType: 'usuario',
      targetId:   usuarioId,
      ipAddress:  getClientIP(req) ?? null,
    });

    res.json({
      message: enabled ? '2FA por email ativado pelo administrador' : '2FA por email desativado pelo administrador',
      usuarioId,
      enabled,
    });
  } catch (e) {
    console.error('[admin] adminSetEmailTwoFactorEnabled:', e);
    res.status(500).json({ error: 'Erro interno do servidor' });
  }
};

const userInclude = { select: { id: true, email: true, usuario_nomes: { orderBy: { timestamp: 'desc' as const }, take: 1, select: { nome: true } } } };

function mapHistoryRows(
  rows: Array<{
    id: string; usuario_id: string; activated_by: string | null; activated_at: Date | null;
    cancelled_by: string | null; cancelled_at: Date | null;
    usuario: { id: string; email: string; usuario_nomes: Array<{ nome: string }> };
    activator:  { id: string; email: string; usuario_nomes: Array<{ nome: string }> } | null;
    canceller:  { id: string; email: string; usuario_nomes: Array<{ nome: string }> } | null;
  }>,
  kind: string,
  valueKey: 'enabled' | 'required',
  method: 'mobile' | 'email',
) {
  return rows.map((r: any) => ({
    id:              r.id,
    kind,
    method,
    usuario_id:      r.usuario_id,
    usuario_email:   r.usuario.email,
    usuario_nome:    r.usuario.usuario_nomes[0]?.nome ?? null,
    value:           r[valueKey],
    activated_by:    r.activated_by,
    activated_at:    r.activated_at,
    activated_by_email: r.activator?.email ?? null,
    activated_by_nome:  r.activator?.usuario_nomes[0]?.nome ?? null,
    cancelled_by:    r.cancelled_by,
    cancelled_at:    r.cancelled_at,
    cancelled_by_email: r.canceller?.email ?? null,
    cancelled_by_nome:  r.canceller?.usuario_nomes[0]?.nome ?? null,
    changed_at:      r.activated_at ?? r.cancelled_at,
  }));
}

/** Full chronological history of all 2FA enabled/required changes */
export const getTwoFactorHistory = async (_req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const inc = { usuario: userInclude, activator: userInclude, canceller: userInclude };
    const orderBy = { activated_at: 'desc' as const };
    const [mobileEnabled, mobileRequired, emailEnabled] = await Promise.all([
      prisma.usuarioTwoFactorMobileEnabled.findMany({ orderBy, include: inc }),
      prisma.usuarioTwoFactorMobileRequired.findMany({ orderBy, include: inc }),
      prisma.usuarioTwoFactorEmailEnabled.findMany({ orderBy, include: inc }),
    ]);

    const combined = [
      ...mapHistoryRows(mobileEnabled  as any, 'enabled',  'enabled',  'mobile'),
      ...mapHistoryRows(mobileRequired as any, 'required', 'required', 'mobile'),
      ...mapHistoryRows(emailEnabled   as any, 'enabled',  'enabled',  'email'),
    ].sort((a, b) => new Date(b.changed_at ?? 0).getTime() - new Date(a.changed_at ?? 0).getTime());

    res.json(combined);
  } catch (e) {
    console.error('[admin] getTwoFactorHistory:', e);
    res.status(500).json({ error: 'Erro interno do servidor' });
  }
};

/** All active grants for every user — for the management overview table */
export const getAllActiveGrants = async (_req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const rows = await prisma.usuarioFuncionalidadeAcesso.findMany({
      where: { deleted_at: null },
      include: {
        usuario:        { select: { id: true, email: true, usuario_nomes: { orderBy: { timestamp: 'desc' }, take: 1, select: { nome: true } } } },
        funcionalidade: true,
        acesso:         true,
        granter:        { select: { id: true, email: true, usuario_nomes: { orderBy: { timestamp: 'desc' }, take: 1, select: { nome: true } } } },
      },
      orderBy: { granted_at: 'desc' },
    });
    res.json(rows);
  } catch (e) {
    res.status(500).json({ error: 'Erro interno do servidor' });
  }
};
