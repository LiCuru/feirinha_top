import { Request, Response } from 'express';
import { SecurityAlertService } from '../services/security/securityAlertService';

/**
 * Get all security alerts
 */
export async function getSecurityAlerts(req: Request, res: Response) {
  try {
    const { alerts, summary } = await SecurityAlertService.getSecurityAlerts();

    res.json({
      success: true,
      data: {
        alerts,
        summary,
      },
    });
  } catch (error: any) {
    console.error('[SecurityAlerts] Error fetching alerts:', error);
    res.status(500).json({
      success: false,
      message: 'Erro ao buscar alertas de segurança',
    });
  }
}

/**
 * Histórico dos alertas (auditoria). Período em ms (desde/ate), como o filtro
 * de Minhas finanças manda; sem período, tudo.
 */
export async function getSecurityAlertHistorico(req: Request, res: Response) {
  try {
    const ms = (v: unknown): Date | null => {
      const n = Number(v);
      return Number.isFinite(n) && n > 0 ? new Date(n) : null;
    };
    const limitRaw = Number(req.query.limit);
    const itens = await SecurityAlertService.listarHistorico({
      desde: ms(req.query.desde),
      ate: ms(req.query.ate),
      tipo: typeof req.query.tipo === 'string' && req.query.tipo ? req.query.tipo : null,
      severidade: typeof req.query.severidade === 'string' && req.query.severidade ? req.query.severidade : null,
      limit: Number.isFinite(limitRaw) ? limitRaw : 500,
    });
    res.json({ success: true, data: { itens } });
  } catch (error: any) {
    console.error('[SecurityAlerts] Error fetching history:', error);
    res.status(500).json({ success: false, message: 'Erro ao buscar histórico de alertas' });
  }
}

/** Linhas da tabela de origem ligadas a um episódio do histórico. */
export async function getSecurityAlertOcorrencias(req: Request, res: Response) {
  try {
    const data = await SecurityAlertService.ocorrenciasDoEpisodio(req.params.id);
    if (!data) { res.status(404).json({ success: false, message: 'Episódio não encontrado' }); return; }
    res.json({ success: true, data });
  } catch (error: any) {
    console.error('[SecurityAlerts] Error fetching occurrences:', error);
    res.status(500).json({ success: false, message: 'Erro ao buscar ocorrências do alerta' });
  }
}

/**
 * Get alert statistics
 */
export async function getAlertStatistics(req: Request, res: Response) {
  try {
    const statistics = await SecurityAlertService.getAlertStatistics();

    res.json({
      success: true,
      data: statistics,
    });
  } catch (error: any) {
    console.error('[SecurityAlerts] Error fetching statistics:', error);
    res.status(500).json({
      success: false,
      message: 'Erro ao buscar estatísticas de alertas',
    });
  }
}

/**
 * Mark suspicious activity as reviewed
 */
export async function markAsReviewed(req: Request, res: Response) {
  try {
    const { activityId } = req.params;
    const reviewedBy = req.user?.id;

    if (!reviewedBy) {
      return res.status(401).json({
        success: false,
        message: 'Usuário não autenticado',
      });
    }

    const { revisadas } = (await SecurityAlertService.markActivityAsReviewed(activityId, reviewedBy)) ?? { revisadas: 1 };

    res.json({
      success: true,
      message: revisadas > 1
        ? `${revisadas} atividades iguais marcadas como revisadas`
        : 'Atividade marcada como revisada',
      data: { revisadas },
    });
  } catch (error: any) {
    console.error('[SecurityAlerts] Error marking as reviewed:', error);
    res.status(500).json({
      success: false,
      message: 'Erro ao marcar atividade como revisada',
    });
  }
}

/**
 * Extend IP block expiration
 */
export async function extendIPBlock(req: Request, res: Response) {
  try {
    const { blockId } = req.params;
    const { hours } = req.body;

    if (!hours || hours < 1 || hours > 168) {
      return res.status(400).json({
        success: false,
        message: 'Horas inválidas. Deve ser entre 1 e 168 (7 dias)',
      });
    }

    await SecurityAlertService.extendIPBlock(blockId, hours);

    res.json({
      success: true,
      message: `Bloqueio estendido por ${hours} horas`,
    });
  } catch (error: any) {
    console.error('[SecurityAlerts] Error extending IP block:', error);
    res.status(500).json({
      success: false,
      message: 'Erro ao estender bloqueio de IP',
    });
  }
}
