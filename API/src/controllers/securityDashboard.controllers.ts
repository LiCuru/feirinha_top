import { Response } from 'express';
import { AuthenticatedRequest } from '../middleware/sessionAuth';
import { SecurityDashboardService } from '../services/security/securityDashboardService';

// ─── Query-param sanitisers (BE-10) ───────────────────────────────────────────
// Cap and validate numeric query params so `?limit=1000000` can't exhaust memory
// and `?days=abc` can't produce an Invalid Date that 500s downstream.
const MAX_LIMIT = 500;
const MAX_DAYS  = 366;

/** Positive integer within [1, max], falling back to `def` on missing/invalid input. */
function clampInt(raw: unknown, def: number, max: number, min = 1): number {
  if (raw === undefined || raw === null || raw === '') return def;
  const n = parseInt(String(raw), 10);
  if (!Number.isFinite(n)) return def;
  return Math.min(Math.max(n, min), max);
}
const parseDays  = (raw: unknown, def: number) => clampInt(raw, def, MAX_DAYS);
const parseLimit = (raw: unknown, def: number) => clampInt(raw, def, MAX_LIMIT);

/** Optional integer query param → number or undefined (never NaN). */
function optionalInt(raw: unknown): number | undefined {
  if (raw === undefined || raw === null || raw === '') return undefined;
  const n = parseInt(String(raw), 10);
  return Number.isFinite(n) ? n : undefined;
}

export const getSystemOverview = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const days = parseDays(req.query.days, 30);
    const data = await SecurityDashboardService.getSystemOverview({ days });
    res.json(data);
  } catch (e) {
    console.error('[securityDashboard] getSystemOverview:', e);
    res.status(500).json({ error: 'Erro interno do servidor' });
  }
};

export const getTopRiskUsers = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const days  = parseDays(req.query.days, 30);
    const limit = parseLimit(req.query.limit, 20);
    const data = await SecurityDashboardService.getTopRiskUsers({ days }, limit);
    res.json(data);
  } catch (e) {
    console.error('[securityDashboard] getTopRiskUsers:', e);
    res.status(500).json({ error: 'Erro interno do servidor' });
  }
};

export const getLoginTimeline = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const days = parseDays(req.query.days, 30);
    const data = await SecurityDashboardService.getLoginTimeline({ days });
    res.json(data);
  } catch (e) {
    console.error('[securityDashboard] getLoginTimeline:', e);
    res.status(500).json({ error: 'Erro interno do servidor' });
  }
};

export const getSuspiciousTimeline = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const days = parseDays(req.query.days, 30);
    const data = await SecurityDashboardService.getSuspiciousActivityTimeline({ days });
    res.json(data);
  } catch (e) {
    console.error('[securityDashboard] getSuspiciousTimeline:', e);
    res.status(500).json({ error: 'Erro interno do servidor' });
  }
};

export const getRecentlyRevokedSessions = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const days  = parseDays(req.query.days, 30);
    const limit = parseLimit(req.query.limit, 50);
    const data = await SecurityDashboardService.getRecentlyRevokedSessions({ days }, limit);
    res.json(data);
  } catch (e) {
    console.error('[securityDashboard] getRecentlyRevokedSessions:', e);
    res.status(500).json({ error: 'Erro interno do servidor' });
  }
};

export const getActiveLockouts = async (_req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const data = await SecurityDashboardService.getActiveLockouts();
    res.json(data);
  } catch (e) {
    console.error('[securityDashboard] getActiveLockouts:', e);
    res.status(500).json({ error: 'Erro interno do servidor' });
  }
};

// Reembolsos por fora contestados pelo comprador — só listagem (operador
// olha padrões; nenhuma ação automática). Ver docs/REEMBOLSO_CONTESTACAO.md.
export const getReembolsosContestados = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const dias = Math.min(365, Math.max(1, Number(req.query.days) || 90));
    const limit = Math.min(500, Math.max(1, Number(req.query.limit) || 200));
    res.json(await SecurityDashboardService.getReembolsosContestados(dias, limit));
  } catch (e) {
    console.error('[securityDashboard] getReembolsosContestados:', e);
    res.status(500).json({ error: 'Erro interno do servidor' });
  }
};

// Comprovantes de Pix recusados pelo vendedor ("não confere", D37) — só
// listagem; o padrão é o sinal. Ver docs/COMPROVANTE_PIX_RECUSA.md.
export const getComprovantesRecusados = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const dias = Math.min(365, Math.max(1, Number(req.query.days) || 90));
    const limit = Math.min(500, Math.max(1, Number(req.query.limit) || 200));
    res.json(await SecurityDashboardService.getComprovantesRecusados(dias, limit));
  } catch (e) {
    console.error('[securityDashboard] getComprovantesRecusados:', e);
    res.status(500).json({ error: 'Erro interno do servidor' });
  }
};

export const getActiveBlacklistedDevices = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const limit = parseLimit(req.query.limit, 100);
    const data = await SecurityDashboardService.getActiveBlacklistedDevices(limit);
    res.json(data);
  } catch (e) {
    console.error('[securityDashboard] getActiveForbiddenDevices:', e);
    res.status(500).json({ error: 'Erro interno do servidor' });
  }
};

export const getDeviceDetail = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const { deviceId } = req.params;
    const data = await SecurityDashboardService.getDeviceDetail(deviceId);
    if (!data) { res.status(404).json({ error: 'Dispositivo não encontrado' }); return; }
    res.json(data);
  } catch (e) {
    console.error('[securityDashboard] getDeviceDetail:', e);
    res.status(500).json({ error: 'Erro interno do servidor' });
  }
};

export const getTwoFactorAttempts = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const days  = parseDays(req.query.days, 30);
    const limit = parseLimit(req.query.limit, 200);
    const data = await SecurityDashboardService.getTwoFactorAttempts({ days }, limit);
    res.json(data);
  } catch (e) {
    console.error('[securityDashboard] getTwoFactorAttempts:', e);
    res.status(500).json({ error: 'Erro interno do servidor' });
  }
};

export const getSuspiciousActivities = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const days  = parseDays(req.query.days, 30);
    const limit = parseLimit(req.query.limit, 200);
    const data = await SecurityDashboardService.getSuspiciousActivities({ days }, limit);
    res.json(data);
  } catch (e) {
    console.error('[securityDashboard] getSuspiciousActivities:', e);
    res.status(500).json({ error: 'Erro interno do servidor' });
  }
};

export const getUserDetail = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const { usuarioId } = req.params;
    const data = await SecurityDashboardService.getUserDetail(usuarioId);
    if (!data) { res.status(404).json({ error: 'Usuário não encontrado' }); return; }
    res.json(data);
  } catch (e) {
    console.error('[securityDashboard] getUserDetail:', e);
    res.status(500).json({ error: 'Erro interno do servidor' });
  }
};

export const getTableRecord = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const { tableName, tableId } = req.params;
    const data = await SecurityDashboardService.getTableRecord(tableName, tableId);
    if (!data) { res.status(404).json({ error: 'Registro não encontrado' }); return; }
    res.json(data);
  } catch (e) {
    console.error('[securityDashboard] getTableRecord:', e);
    res.status(500).json({ error: 'Erro interno do servidor' });
  }
};

export const getActivityLogs = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const days           = parseDays(req.query.days, 1);
    const limit          = parseLimit(req.query.limit, 500);
    const usuarioId      = req.query.usuarioId      as string | undefined;
    const deviceDetailId = req.query.deviceDetailId as string | undefined;
    const ipAddress      = req.query.ipAddress      as string | undefined;
    const httpMethod     = req.query.httpMethod     as string | undefined;
    const statusCode     = optionalInt(req.query.statusCode);
    const endpoint       = req.query.endpoint       as string | undefined;
    const tableName      = req.query.tableName      as string | undefined;

    const data = await SecurityDashboardService.getActivityLogs(
      { days }, 
      limit, 
      { usuarioId, deviceDetailId, ipAddress, httpMethod, statusCode, endpoint, tableName }
    );
    res.json(data);
  } catch (e) {
    console.error('[securityDashboard] getActivityLogs:', e);
    res.status(500).json({ error: 'Erro interno do servidor' });
  }
};

export const getActivityLogUserSuggestions = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const query = (req.query.q as string) || '';
    const limit = parseLimit(req.query.limit, 10);
    const data = await SecurityDashboardService.getActivityLogUserSuggestions(query, limit);
    res.json(data);
  } catch (e) {
    console.error('[securityDashboard] getActivityLogUserSuggestions:', e);
    res.status(500).json({ error: 'Erro interno do servidor' });
  }
};

export const getActivityLogTableSuggestions = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const query = (req.query.q as string) || '';
    const data = await SecurityDashboardService.getActivityLogTableSuggestions(query);
    res.json(data);
  } catch (e) {
    console.error('[securityDashboard] getActivityLogTableSuggestions:', e);
    res.status(500).json({ error: 'Erro interno do servidor' });
  }
};

export const getSuspiciousActivityLogs = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const days           = parseDays(req.query.days, 7);
    const limit          = parseLimit(req.query.limit, 500);
    const deviceDetailId = req.query.deviceDetailId as string | undefined;
    const ipAddress      = req.query.ipAddress      as string | undefined;
    const reason         = req.query.reason         as string | undefined;
    const autoAction     = req.query.autoAction     as string | undefined;
    const riskScore      = optionalInt(req.query.riskScore);
    const reviewed       = req.query.reviewed       as 'true' | 'false' | undefined;    
    const data = await SecurityDashboardService.getSuspiciousActivityLogs(
      { days }, 
      limit, 
      { deviceDetailId, ipAddress, reason, autoAction, riskScore, reviewed }
    );
    res.json(data);
  } catch (e) {
    console.error('[securityDashboard] getSuspiciousActivityLogs:', e);
    res.status(500).json({ error: 'Erro interno do servidor' });
  }
};

export const getAutoActionLogs = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const days           = parseDays(req.query.days, 7);
    const limit          = parseLimit(req.query.limit, 500);
    const actionType     = req.query.actionType     as string | undefined;
    const actionStatus   = req.query.actionStatus   as string | undefined;
    const deviceDetailId = req.query.deviceDetailId as string | undefined;
    const usuarioId      = req.query.usuarioId      as string | undefined;
    const riskScore      = optionalInt(req.query.riskScore);
    const threatReason   = req.query.threatReason   as string | undefined;
    const reviewed       = req.query.reviewed       as 'true' | 'false' | undefined;    
    const data = await SecurityDashboardService.getAutoActionLogs(
      { days }, 
      limit, 
      { actionType, actionStatus, deviceDetailId, usuarioId, riskScore, threatReason, reviewed }
    );
    res.json(data);
  } catch (e: any) {
    console.error('[securityDashboard] getAutoActionLogs:', e?.message);
    res.status(500).json({ error: 'Erro interno do servidor' });
  }
};

export const getSuspiciousActivityReasonSuggestions = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const query = (req.query.q as string) || '';
    const data = await SecurityDashboardService.getSuspiciousActivityReasonSuggestions(query);
    res.json(data);
  } catch (e) {
    console.error('[securityDashboard] getSuspiciousActivityReasonSuggestions:', e);
    res.status(500).json({ error: 'Erro interno do servidor' });
  }
};

export const getAutoActionTypeSuggestions = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const query = (req.query.q as string) || '';
    const data = await SecurityDashboardService.getAutoActionTypeSuggestions(query);
    res.json(data);
  } catch (e) {
    console.error('[securityDashboard] getAutoActionTypeSuggestions:', e);
    res.status(500).json({ error: 'Erro interno do servidor' });
  }
};

export const getUserSecurityProfile = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const { usuarioId } = req.params;
    const days = parseDays(req.query.days, 30);
    const data = await SecurityDashboardService.getUserSecurityProfile(usuarioId, days);
    res.json(data);
  } catch (e: any) {
    if (e?.name === 'NotFoundError' || e?.code === 'P2025') {
      res.status(404).json({ error: 'Usuário não encontrado' });
      return;
    }
    console.error('[securityDashboard] getUserSecurityProfile:', e);
    res.status(500).json({ error: 'Erro interno do servidor' });
  }
};

export const reviewSuspiciousActivity = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const { id } = req.params;
    const { reviewNote } = req.body;
    const reviewedBy = req.user!.id;

    if (!id) {
      res.status(400).json({ error: 'ID da atividade suspeita é obrigatório' });
      return;
    }

    await SecurityDashboardService.reviewSuspiciousActivity(id, reviewedBy, reviewNote);
    res.json({ success: true, message: 'Revisão salva com sucesso' });
  } catch (e: any) {
    if (e?.code === 'P2025') {
      res.status(404).json({ error: 'Atividade suspeita não encontrada' });
      return;
    }
    console.error('[securityDashboard] reviewSuspiciousActivity:', e);
    res.status(500).json({ error: 'Erro ao salvar revisão' });
  }
};

export const reviewAutoAction = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const { id } = req.params;
    const { reviewNote } = req.body;
    const reviewedBy = req.user!.id;

    if (!id) {
      res.status(400).json({ error: 'ID da ação automática é obrigatório' });
      return;
    }

    await SecurityDashboardService.reviewAutoAction(id, reviewedBy, reviewNote);
    res.json({ success: true, message: 'Revisão salva com sucesso' });
  } catch (e: any) {
    if (e?.code === 'P2025') {
      res.status(404).json({ error: 'Ação automática não encontrada' });
      return;
    }
    console.error('[securityDashboard] reviewAutoAction:', e);
    res.status(500).json({ error: 'Erro ao salvar revisão' });
  }
};
