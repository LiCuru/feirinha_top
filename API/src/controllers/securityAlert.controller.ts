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
