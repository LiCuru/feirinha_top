import { Response } from 'express';
import { AuthenticatedRequest } from '../middleware/sessionAuth';
import { prisma } from '../prismaClient';
import AccessGrantService, { AccessDeniedError, AlreadyGrantedError, ProtectedPermissionError } from '../services/accessGrantService';
import { PasswordService } from '../services/passwordService';

// ─── Lookup helpers ───────────────────────────────────────────────────────────

/** List all funcionalidades */
export const listFuncionalidades = async (_req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const rows = await prisma.funcionalidade.findMany({ orderBy: { funcionalidade: 'asc' } });
    res.json(rows);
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

export const getUserGrants = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const { usuarioId } = req.params;
    const grants = await AccessGrantService.getUserGrants(usuarioId);
    res.json(grants);
  } catch (e) {
    res.status(500).json({ error: 'Erro interno do servidor' });
  }
};

export const getUserGrantHistory = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const { usuarioId } = req.params;
    const history = await AccessGrantService.getUserGrantHistory(usuarioId);
    res.json(history);
  } catch (e) {
    res.status(500).json({ error: 'Erro interno do servidor' });
  }
};

/** Set a one-time (temporary) password for a user */
export const setOneTimePassword = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const { targetUserId } = req.body;
    if (!targetUserId) {
      res.status(400).json({ error: 'targetUserId é obrigatório' });
      return;
    }
    const adminId = req.user!.id;
    const result = await PasswordService.setOneTimePassword(targetUserId, adminId);
    res.status(200).json({ temporaryPassword: result.temporaryPassword });
  } catch (e: any) {
    if (e?.name === 'NotFoundError' || e?.message?.includes('não encontrado')) {
      res.status(404).json({ error: e.message });
      return;
    }
    console.error('[accessGrant] setOneTimePassword:', e);
    res.status(500).json({ error: 'Erro ao gerar senha temporária', details: e?.message });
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
