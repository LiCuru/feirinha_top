import { Request, Response } from 'express';
import { VendasSemNotaService } from '../services/fiscal/vendasSemNotaService';
import { TetoVendasService } from '../services/marketplace/tetoVendasService';
import { handleServiceError } from '../middleware/errorHandler';
import '../middleware/sessionAuth';

/** GET /auth/moderacao/vendas-sem-nota — quem tem entrega há 7 dias ou mais sem a nota exigida (D142, D178). */
export const listVendasSemNota = async (req: Request, res: Response): Promise<void> => {
    try {
        const userId = (req as any).user?.id as string | undefined;
        if (!userId) { res.status(401).json({ error: 'Não autenticado' }); return; }
        res.json(await VendasSemNotaService.porVendedor());
    } catch (e) { handleServiceError(e, res); }
};

// ── D179: aba "Vendas em aberto" (teto, pedidos grandes e "não recebi") ──────
const daModeracao = (fn: (req: Request, moderadorId: string) => Promise<unknown>) => async (req: Request, res: Response): Promise<void> => {
    try {
        const userId = (req as any).user?.id as string | undefined;
        if (!userId) { res.status(401).json({ error: 'Não autenticado' }); return; }
        res.json(await fn(req, userId));
    } catch (e) { handleServiceError(e, res); }
};
export const getVendasEmAberto = daModeracao(() => TetoVendasService.painel());
export const liberarPedidoGrande = daModeracao((req, m) => TetoVendasService.liberarPedido(req.params.liberacaoId!, m));
export const definirTetoVendas = daModeracao((req, m) => TetoVendasService.definirSemTeto(req.body.tipo, req.body.id, req.body.sem_teto, m));
export const resolverNaoRecebi = daModeracao((req, m) => TetoVendasService.resolverQueixa(req.params.compraId!, m));
export const verCompraDaModeracao = daModeracao((req, m) => TetoVendasService.verCompra(req.params.compraId!, m));
