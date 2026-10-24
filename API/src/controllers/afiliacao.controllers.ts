import { Request, Response } from 'express';
import { handleServiceError } from '../middleware/errorHandler';
import { AfiliacaoService } from '../services/marketplace/afiliacaoService';
import { PLANOS } from '../services/marketplace/assinaturaService';
import '../middleware/sessionAuth';

const requireAuth = (req: Request, res: Response): string | null => {
    if (!req.user) {
        res.status(401).json({ error: 'Usuário não autenticado' });
        return null;
    }
    return String(req.user.id);
};

/** "Vender a Feirinha" (2026-10-23): contrato, aceite e o link de quem vende, no grupo da plataforma. */
export const getAfiliacao = async (req: Request, res: Response): Promise<void> => {
    try {
        const userId = requireAuth(req, res); if (!userId) return;
        res.json(await AfiliacaoService.status(userId, req.params.grupoId));
    } catch (e) { handleServiceError(e, res); }
};

export const aceitarAfiliacao = async (req: Request, res: Response): Promise<void> => {
    try {
        const userId = requireAuth(req, res); if (!userId) return;
        const ua = req.headers['user-agent'];
        res.json(await AfiliacaoService.aceitar(userId, req.params.grupoId, { ip: req.ip ?? null, userAgent: typeof ua === 'string' ? ua : null }));
    } catch (e) { handleServiceError(e, res); }
};

/** GET /auth/afiliacao/painel (D71) — a aba "Indicações": contrato, cupom, preços, clientes e vendas. */
export const getPainelAfiliacao = async (req: Request, res: Response): Promise<void> => {
    try {
        const userId = requireAuth(req, res); if (!userId) return;
        const painel = await AfiliacaoService.painel(userId);
        const precos = Object.entries(PLANOS).map(([plano, p]) => ({ plano, rotulo: p.rotulo, tabela_centavos: p.valor_centavos, cupom_centavos: p.valor_cupom_centavos }));
        res.json({ ...painel, precos });
    } catch (e) { handleServiceError(e, res); }
};

/** POST /auth/assinatura/cupom { codigo, grupo_id? } (D71) — "tenho um cupom". */
export const aplicarCupomAssinatura = async (req: Request, res: Response): Promise<void> => {
    try {
        const userId = requireAuth(req, res); if (!userId) return;
        const b = req.body ?? {};
        const grupoId = typeof b.grupo_id === 'string' && b.grupo_id.trim() ? b.grupo_id.trim() : null;
        res.json(await AfiliacaoService.aplicarCupom({ usuarioId: grupoId ? null : userId, grupoId, codigo: b.codigo, atorId: userId }));
    } catch (e) { handleServiceError(e, res); }
};

/** GET /auth/afiliacao/cupons (D71) — operação: os cupons das vendedoras. */
export const listCuponsAfiliacao = async (req: Request, res: Response): Promise<void> => {
    try {
        const userId = requireAuth(req, res); if (!userId) return;
        res.json(await AfiliacaoService.listarCupons(userId));
    } catch (e) { handleServiceError(e, res); }
};

/** PUT /auth/afiliacao/cupons/:cupomId/ativo { ativo } (D71) — liga/desliga; quem já usou mantém o desconto. */
export const setCupomAtivo = async (req: Request, res: Response): Promise<void> => {
    try {
        const userId = requireAuth(req, res); if (!userId) return;
        res.json(await AfiliacaoService.definirCupomAtivo(userId, req.params.cupomId, req.body?.ativo === true));
    } catch (e) { handleServiceError(e, res); }
};

/** GET /auth/afiliacao/vendedora (D71) — barato: mostra ou não a aba "Indicações". */
export const getSouVendedora = async (req: Request, res: Response): Promise<void> => {
    try {
        const userId = requireAuth(req, res); if (!userId) return;
        res.json({ vendedora: await AfiliacaoService.ehVendedora(userId) });
    } catch (e) { handleServiceError(e, res); }
};
