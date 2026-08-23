import { Request, Response } from 'express';
import { AssinaturaService, Plano, TipoAssinatura, Situacao } from '../services/marketplace/assinaturaService';
import { GrupoService } from '../services/grupo/grupoService';
import { AdminActionLogService } from '../services/security/adminActionLogService';
import { handleServiceError } from '../middleware/errorHandler';
import { getClientIP } from '../utils/getClientIP';

function requireAuth(req: Request, res: Response): string | null {
    const id = req.user?.id;
    if (!id) { res.status(401).json({ error: 'Não autenticado' }); return null; }
    return id;
}

/** GET /auth/assinatura/minha — a pessoa + os grupos que ela gerencia. */
export const getMinhaAssinatura = async (req: Request, res: Response): Promise<void> => {
    try {
        const userId = requireAuth(req, res); if (!userId) return;
        const pessoa = await AssinaturaService.resumoPessoa(userId);
        const grupos = (await GrupoService.listMine(userId)).filter((g: any) => g.perfil_gerenciar);
        res.json({ pessoa, grupos: grupos.map((g: any) => ({ id: g.id, nome: g.nome, username_slug: g.username_slug, assinatura: g.assinatura })) });
    } catch (e) { handleServiceError(e, res); }
};

/** GET /auth/financeiro/assinaturas?situacao= — lista do operador. */
export const listAssinaturas = async (req: Request, res: Response): Promise<void> => {
    try {
        const userId = requireAuth(req, res); if (!userId) return;
        const s = typeof req.query.situacao === 'string' ? (req.query.situacao as Situacao) : null;
        res.json(await AssinaturaService.listar({ situacao: s }));
    } catch (e) { handleServiceError(e, res); }
};

/** GET /auth/financeiro/assinaturas/historico?usuario_id=|grupo_id= */
export const getAssinaturaHistorico = async (req: Request, res: Response): Promise<void> => {
    try {
        const userId = requireAuth(req, res); if (!userId) return;
        const usuarioId = typeof req.query.usuario_id === 'string' ? req.query.usuario_id : null;
        const grupoId = typeof req.query.grupo_id === 'string' ? req.query.grupo_id : null;
        res.json(await AssinaturaService.historico({ usuarioId, grupoId }));
    } catch (e) { handleServiceError(e, res); }
};

/** POST /auth/financeiro/assinaturas — registra pagamento ou cortesia. */
export const registrarAssinatura = async (req: Request, res: Response): Promise<void> => {
    try {
        const userId = requireAuth(req, res); if (!userId) return;
        const b = req.body ?? {};
        const row = await AssinaturaService.registrar({
            alvo: { usuarioId: b.usuario_id ?? null, grupoId: b.grupo_id ?? null },
            plano: b.plano as Plano, tipo: b.tipo as TipoAssinatura, meses: Number(b.meses),
            valorCentavos: b.valor_centavos ?? null, pixE2e: b.pix_e2e ?? null, motivo: b.motivo ?? null, atorId: userId,
        });
        await AdminActionLogService.record({
            adminId: userId, action: 'assinatura_registrar', targetType: b.grupo_id ? 'grupo' : 'usuario', targetId: b.grupo_id ?? b.usuario_id,
            reason: b.motivo ?? null, metadata: { plano: b.plano, tipo: b.tipo, meses: b.meses, valor_centavos: row.valor_centavos, valido_ate: row.valido_ate }, ipAddress: getClientIP(req) ?? null,
        });
        res.status(201).json(row);
    } catch (e) { handleServiceError(e, res); }
};
