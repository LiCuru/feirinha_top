import { Request, Response } from 'express';
import { MelhorEnvioService, DonoConta } from '../services/marketplace/melhorEnvioService';
import { CompraService } from '../services/marketplace/compraService';
import { GrupoAuthService } from '../services/grupo/grupoAuthService';
import { handleServiceError } from '../middleware/errorHandler';
import '../middleware/sessionAuth';

/**
 * Melhor Envio (2026-11-29): conexão da conta de quem vende (pessoa ou grupo)
 * e a etiqueta do pedido. A conta de um GRUPO é conectada por quem gerencia o
 * grupo (o mesmo gate de editar a entrega do grupo); a etiqueta é de quem
 * pode dar a baixa da entrega.
 */

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const requireAuth = (req: Request, res: Response): string | null => {
  if (!req.user) { res.status(401).json({ error: 'Usuário não autenticado' }); return null; }
  return String(req.user.id);
};

/** A conta em jogo: a do grupo (com `grupo_id`, só para quem o gerencia) ou a da própria pessoa. */
async function donoDoPedido(userId: string, grupoId: unknown): Promise<DonoConta> {
  if (typeof grupoId === 'string' && UUID.test(grupoId)) {
    await GrupoAuthService.assertCanManage(userId, grupoId);
    return { grupoId };
  }
  return { usuarioId: userId };
}

/** Estado para a tela de Configurações: a integração existe neste servidor? a conta está conectada? */
export const melhorEnvioStatus = async (req: Request, res: Response): Promise<void> => {
  try {
    const userId = requireAuth(req, res); if (!userId) return;
    if (!MelhorEnvioService.isConfigured()) { res.json({ disponivel: false, conectada: false, desde: null }); return; }
    const c = await MelhorEnvioService.conectadaComIdentidade(await donoDoPedido(userId, req.query.grupo_id));
    res.json({
      disponivel: true, conectada: !!c, desde: c?.desde ?? null, sandbox: process.env.MELHOR_ENVIO_SANDBOX === 'true',
      // 2026-12-13: de quem é a conta do Melhor Envio e onde mais ela está conectada.
      conta: c?.conta ?? null, tambem_em: c?.tambem_em ?? [],
    });
  } catch (e) { handleServiceError(e, res); }
};

/** Devolve a URL do Melhor Envio onde a pessoa autoriza o site a usar a conta dela. */
export const melhorEnvioConectar = async (req: Request, res: Response): Promise<void> => {
  try {
    const userId = requireAuth(req, res); if (!userId) return;
    if (!MelhorEnvioService.isConfigured()) { res.status(404).json({ error: 'Integração com o Melhor Envio indisponível neste servidor' }); return; }
    const dono = await donoDoPedido(userId, req.body?.grupo_id);
    res.json({ url: MelhorEnvioService.urlDeAutorizacao(dono, userId) });
  } catch (e) { handleServiceError(e, res); }
};

/** Volta do Melhor Envio: o front entrega o `code` e o `state` que recebeu na URL de retorno. */
export const melhorEnvioRetorno = async (req: Request, res: Response): Promise<void> => {
  try {
    const userId = requireAuth(req, res); if (!userId) return;
    if (!MelhorEnvioService.isConfigured()) { res.status(404).json({ error: 'Integração com o Melhor Envio indisponível neste servidor' }); return; }
    const dono = MelhorEnvioService.lerState(req.body?.state, userId);
    // O `state` foi emitido para quem gerenciava o grupo; confere de novo na volta.
    if ('grupoId' in dono) await GrupoAuthService.assertCanManage(userId, dono.grupoId);
    else if (dono.usuarioId !== userId) { res.status(403).json({ error: 'Esta conexão não é sua' }); return; }
    await MelhorEnvioService.concluirConexao(dono, String(req.body?.code ?? ''), userId);
    res.json({ conectada: true, grupo_id: 'grupoId' in dono ? dono.grupoId : null });
  } catch (e) { handleServiceError(e, res); }
};

export const melhorEnvioDesconectar = async (req: Request, res: Response): Promise<void> => {
  try {
    const userId = requireAuth(req, res); if (!userId) return;
    await MelhorEnvioService.desconectar(await donoDoPedido(userId, req.query.grupo_id));
    res.json({ conectada: false });
  } catch (e) { handleServiceError(e, res); }
};

export const gerarEtiquetaFrete = async (req: Request, res: Response): Promise<void> => {
  try {
    const userId = requireAuth(req, res); if (!userId) return;
    res.json(await CompraService.gerarEtiqueta(req.params.compraId, userId));
  } catch (e) { handleServiceError(e, res); }
};

export const imprimirEtiquetaFrete = async (req: Request, res: Response): Promise<void> => {
  try {
    const userId = requireAuth(req, res); if (!userId) return;
    res.json(await CompraService.imprimirEtiqueta(req.params.compraId, userId));
  } catch (e) { handleServiceError(e, res); }
};

export const cancelarEtiquetaFrete = async (req: Request, res: Response): Promise<void> => {
  try {
    const userId = requireAuth(req, res); if (!userId) return;
    res.json(await CompraService.cancelarEtiqueta(req.params.compraId, userId));
  } catch (e) { handleServiceError(e, res); }
};
