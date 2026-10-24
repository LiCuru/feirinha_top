import { Request, Response } from 'express';
import { handleServiceError, ForbiddenError, NotFoundError } from '../middleware/errorHandler';
import { GrupoAuthService } from '../services/grupo/grupoAuthService';
import { CardHistoricoService } from '../services/historico/cardHistoricoService';
import { prisma } from '../prismaClient';
import '../middleware/sessionAuth';

/**
 * GET /auth/cards/:tipo/:id/historico (2026-10-23) — o "i" do card.
 * Lente pessoal: o histórico do ledger pessoal de quem pede. Lente do grupo:
 * qualquer membro; o serviço esconde os eventos com valores de quem não vê o
 * financeiro do grupo.
 */
export const getCardHistorico = async (req: Request, res: Response): Promise<void> => {
    try {
        if (!req.user) { res.status(401).json({ error: 'Usuário não autenticado' }); return; }
        const userId = req.user.id;
        const raw = req.headers['x-grupo-contexto'];
        const grupoId = typeof raw === 'string' ? raw.trim() : '';
        if (grupoId) {
            if (!/^[0-9a-f-]{36}$/i.test(grupoId)) throw new ForbiddenError('Contexto de grupo inválido');
            const grupo = await prisma.grupo.findUnique({ where: { id: grupoId }, select: { id: true } });
            if (!grupo) throw new NotFoundError('Grupo');
            if (!(await GrupoAuthService.isMembro(userId, grupoId))) throw new ForbiddenError('Você não faz parte deste grupo');
        }
        res.json(await CardHistoricoService.listar(userId, req.params.tipo, req.params.id, grupoId || null));
    } catch (e) { handleServiceError(e, res); }
};
