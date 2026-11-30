import { Request, Response } from 'express';
import { UberDirectService } from '../services/marketplace/uberDirectService';
import type { DonoConta } from '../services/marketplace/melhorEnvioService';
import { CompraService } from '../services/marketplace/compraService';
import { GrupoAuthService } from '../services/grupo/grupoAuthService';
import { handleServiceError } from '../middleware/errorHandler';
import '../middleware/sessionAuth';

/**
 * Uber Direct (2026-11-29): a conta de quem vende (pessoa ou grupo) e o
 * entregador pedido pelo pedido de Entrega na cidade. A conta de um GRUPO é
 * cadastrada por quem gerencia o grupo; o entregador é pedido por quem pode
 * dar a baixa da entrega. As credenciais entram e nunca mais saem: nenhuma
 * rota as devolve.
 */

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const requireAuth = (req: Request, res: Response): string | null => {
  if (!req.user) { res.status(401).json({ error: 'Usuário não autenticado' }); return null; }
  return String(req.user.id);
};

async function donoDaConta(userId: string, grupoId: unknown): Promise<DonoConta> {
  if (typeof grupoId === 'string' && UUID.test(grupoId)) {
    await GrupoAuthService.assertCanManage(userId, grupoId);
    return { grupoId };
  }
  return { usuarioId: userId };
}

export const uberDirectStatus = async (req: Request, res: Response): Promise<void> => {
  try {
    const userId = requireAuth(req, res); if (!userId) return;
    if (!UberDirectService.isConfigured()) { res.json({ disponivel: false, conectada: false, desde: null }); return; }
    const c = await UberDirectService.conectada(await donoDaConta(userId, req.query.grupo_id));
    res.json({ disponivel: true, conectada: !!c, desde: c?.desde ?? null, robo: process.env.UBER_DIRECT_ROBO === 'true' });
  } catch (e) { handleServiceError(e, res); }
};

export const uberDirectConectar = async (req: Request, res: Response): Promise<void> => {
  try {
    const userId = requireAuth(req, res); if (!userId) return;
    if (!UberDirectService.isConfigured()) { res.status(404).json({ error: 'Integração com o Uber Direct indisponível neste servidor' }); return; }
    const dono = await donoDaConta(userId, req.body?.grupo_id);
    await UberDirectService.conectar(dono, {
      customer_id: req.body?.customer_id, client_id: req.body?.client_id, client_secret: req.body?.client_secret,
    }, userId);
    res.json({ conectada: true });
  } catch (e) { handleServiceError(e, res); }
};

export const uberDirectDesconectar = async (req: Request, res: Response): Promise<void> => {
  try {
    const userId = requireAuth(req, res); if (!userId) return;
    await UberDirectService.desconectar(await donoDaConta(userId, req.query.grupo_id));
    res.json({ conectada: false });
  } catch (e) { handleServiceError(e, res); }
};

export const cotarEntregaUber = async (req: Request, res: Response): Promise<void> => {
  try {
    const userId = requireAuth(req, res); if (!userId) return;
    res.json(await CompraService.cotarUber(req.params.compraId, userId));
  } catch (e) { handleServiceError(e, res); }
};

export const pedirEntregaUber = async (req: Request, res: Response): Promise<void> => {
  try {
    const userId = requireAuth(req, res); if (!userId) return;
    res.json(await CompraService.pedirUber(req.params.compraId, userId, req.body?.quote_id ?? null));
  } catch (e) { handleServiceError(e, res); }
};

export const statusEntregaUber = async (req: Request, res: Response): Promise<void> => {
  try {
    const userId = requireAuth(req, res); if (!userId) return;
    res.json(await CompraService.statusUber(req.params.compraId, userId));
  } catch (e) { handleServiceError(e, res); }
};

export const cancelarEntregaUber = async (req: Request, res: Response): Promise<void> => {
  try {
    const userId = requireAuth(req, res); if (!userId) return;
    res.json(await CompraService.cancelarUber(req.params.compraId, userId));
  } catch (e) { handleServiceError(e, res); }
};
