import { Request, Response } from 'express';
import { FiscalService } from '../services/fiscal/fiscalService';
import { GrupoAuthService } from '../services/grupo/grupoAuthService';
import { handleServiceError } from '../middleware/errorHandler';
import { getClientIP } from '../utils/getClientIP';
import '../middleware/sessionAuth';

// Cadastro fiscal ("qual destes você tem?") — do próprio usuário e do grupo.
// O PUT grava + registra no histórico append-only; o GET devolve os
// documentos crus para o dono/gestor e mascarados para os demais.

const requireAuth = (req: Request, res: Response): string | null => {
    if (!req.user) { res.status(401).json({ error: 'Usuário não autenticado' }); return null; }
    return String(req.user.id);
};

function docsDoBody(b: any) {
    return {
        cnpj: typeof b.cnpj === 'string' ? b.cnpj : null,
        razaoSocial: typeof b.razao_social === 'string' ? b.razao_social : null,
        mei: typeof b.mei === 'boolean' ? b.mei : null,
        inscricaoEstadual: typeof b.inscricao_estadual === 'string' ? b.inscricao_estadual : null,
        inscricaoEstadualUf: typeof b.inscricao_estadual_uf === 'string' ? b.inscricao_estadual_uf : null,
    };
}

export const getMeuCadastroFiscal = async (req: Request, res: Response): Promise<void> => {
    try {
        const userId = requireAuth(req, res); if (!userId) return;
        res.json(await FiscalService.getCadastro({ usuarioId: userId }, { cru: true }));
    } catch (e) { handleServiceError(e, res); }
};

export const putMeuCadastroFiscal = async (req: Request, res: Response): Promise<void> => {
    try {
        const userId = requireAuth(req, res); if (!userId) return;
        const out = await FiscalService.atualizarCadastro({ usuarioId: userId }, docsDoBody(req.body ?? {}), userId, getClientIP(req) ?? null);
        res.json({ message: 'Cadastro fiscal atualizado', ...out });
    } catch (e) { handleServiceError(e, res); }
};

export const getCadastroFiscalGrupo = async (req: Request, res: Response): Promise<void> => {
    try {
        const userId = requireAuth(req, res); if (!userId) return;
        const grupoId = req.params.grupoId;
        await GrupoAuthService.assertCanView(userId, grupoId);
        const cru = await GrupoAuthService.hasGrupoGrant(userId, grupoId, 'perfil', 'gerenciar');
        res.json(await FiscalService.getCadastro({ grupoId }, { cru }));
    } catch (e) { handleServiceError(e, res); }
};

export const putCadastroFiscalGrupo = async (req: Request, res: Response): Promise<void> => {
    try {
        const userId = requireAuth(req, res); if (!userId) return;
        const grupoId = req.params.grupoId;
        // perfil/gerenciar (o super-grant) — quem cuida do grupo em si.
        await GrupoAuthService.assertCanManage(userId, grupoId);
        const out = await FiscalService.atualizarCadastro({ grupoId }, docsDoBody(req.body ?? {}), userId, getClientIP(req) ?? null);
        res.json({ message: 'Cadastro fiscal do grupo atualizado', ...out });
    } catch (e) { handleServiceError(e, res); }
};
