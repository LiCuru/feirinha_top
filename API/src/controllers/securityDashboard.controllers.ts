import { Response } from 'express';
import { ConsultaDadosService } from '../services/security/consultaDadosService';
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

export const getDeviceSwaps = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const dias = parseDays(req.query.days, 90);
    const limit = parseLimit(req.query.limit, 100);
    res.json(await SecurityDashboardService.getDeviceSwaps(dias, limit));
  } catch (e) {
    console.error('[securityDashboard] getDeviceSwaps:', e);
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

/** Auditoria: quem já usou um @ (histórico do username_slug + dono atual). */
export const findUsersBySlug = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const slug = typeof req.query.slug === 'string' ? req.query.slug.slice(0, 100) : '';
    res.json(await SecurityDashboardService.findBySlug(slug));
  } catch (e) {
    console.error('[securityDashboard] findUsersBySlug:', e);
    res.status(500).json({ error: 'Erro interno do servidor' });
  }
};

/** Auditoria: histórico do @ de um grupo. */
export const getGrupoSlugHistorico = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const data = await SecurityDashboardService.getGrupoSlugHistorico(req.params.grupoId);
    if (!data) { res.status(404).json({ error: 'Grupo não encontrado' }); return; }
    res.json(data);
  } catch (e) {
    console.error('[securityDashboard] getGrupoSlugHistorico:', e);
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
    const sessaoId       = req.query.sessaoId       as string | undefined;
    const ipAddress      = req.query.ipAddress      as string | undefined;
    const httpMethod     = req.query.httpMethod     as string | undefined;
    const statusCode     = optionalInt(req.query.statusCode);
    const endpoint       = req.query.endpoint       as string | undefined;
    const tableName      = req.query.tableName      as string | undefined;

    const data = await SecurityDashboardService.getActivityLogs(
      { days }, 
      limit, 
      { usuarioId, deviceDetailId, sessaoId, ipAddress, httpMethod, statusCode, endpoint, tableName }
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
    const usuarioId      = req.query.usuarioId      as string | undefined;
    const data = await SecurityDashboardService.getSuspiciousActivityLogs(
      { days }, 
      limit, 
      { deviceDetailId, ipAddress, reason, autoAction, riskScore, reviewed, usuarioId }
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

/** GET /admin/security/consultas-de-dados — quem consultou dados pessoais e documentos (D139). */
export const getConsultasDeDados = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const por = typeof req.query.por === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(req.query.por) ? req.query.por : null;
    res.json(await ConsultaDadosService.listar({ por, dias: parseDays(req.query.days, 30), limite: parseLimit(req.query.limit, 200) }));
  } catch (e) {
    console.error('[securityDashboard] getConsultasDeDados:', e);
    res.status(500).json({ error: 'Erro interno do servidor' });
  }
};

/** GET /admin/security/consultas-de-dados/pessoa/:id — dados de uma conta do registro; a leitura também é registrada (D141). */
export const getPessoaDasConsultas = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const leitorId = (req as any).user?.id as string | undefined;
    if (!leitorId) { res.status(401).json({ error: 'Não autenticado' }); return; }
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(req.params.id ?? '')) { res.status(404).json({ error: 'Conta não encontrada' }); return; }
    res.json(await ConsultaDadosService.pessoa(leitorId, req.params.id));
  } catch (e: any) {
    if (e?.statusCode === 404) { res.status(404).json({ error: 'Conta não encontrada' }); return; }
    console.error('[securityDashboard] getPessoaDasConsultas:', e);
    res.status(500).json({ error: 'Erro interno do servidor' });
  }
};
