import { Request, Response } from 'express';
import { CompraService } from '../services/marketplace/compraService';
import { handleServiceError } from '../middleware/errorHandler';
import '../middleware/sessionAuth';

/**
 * Motoboy chamado pelo WhatsApp (2026-11-30, D114).
 *
 * Duas portas: a de quem entrega (logada: chamar e cancelar a chamada) e a
 * do motoboy (PÚBLICA: ver a corrida pelo link e aceitar). A porta pública
 * só abre com o link assinado do pedido; ver motoboyService.ts.
 */

const requireAuth = (req: Request, res: Response): string | null => {
  if (!req.user) { res.status(401).json({ error: 'Usuário não autenticado' }); return null; }
  return String(req.user.id);
};

export const chamarMotoboy = async (req: Request, res: Response): Promise<void> => {
  try {
    const userId = requireAuth(req, res); if (!userId) return;
    const v = req.body?.valor;
    res.json(await CompraService.chamarMotoboy(req.params.compraId, userId, v === undefined || v === null ? null : Number(v)));
  } catch (e) { handleServiceError(e, res); }
};

export const cancelarMotoboy = async (req: Request, res: Response): Promise<void> => {
  try {
    const userId = requireAuth(req, res); if (!userId) return;
    res.json(await CompraService.cancelarMotoboy(req.params.compraId, userId));
  } catch (e) { handleServiceError(e, res); }
};

// Público. A página mostra dados de um pedido: nunca em cache de navegador ou proxy.
export const verCorrida = async (req: Request, res: Response): Promise<void> => {
  try {
    res.set('Cache-Control', 'no-store');
    res.json(await CompraService.verCorrida(req.params.ref, req.body?.chave ?? null));
  } catch (e) { handleServiceError(e, res); }
};

export const aceitarCorrida = async (req: Request, res: Response): Promise<void> => {
  try {
    res.set('Cache-Control', 'no-store');
    res.json(await CompraService.aceitarCorrida(req.params.ref, { nome: req.body?.nome, whatsapp: req.body?.whatsapp }));
  } catch (e) { handleServiceError(e, res); }
};
