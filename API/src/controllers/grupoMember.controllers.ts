import { Request, Response } from 'express';
import { prisma } from '../prismaClient';
import { handleServiceError } from '../middleware/errorHandler';
import { GrupoMemberService } from '../services/grupo/grupoMemberService';
import { compraPorGrupoAtiva } from '../services/marketplace/recursos';
import '../middleware/sessionAuth';

function authed(req: Request, res: Response): boolean {
    if (!req.user) {
        res.status(401).json({ error: 'Usuário não autenticado' });
        return false;
    }
    return true;
}

// ── Catalog endpoints (any authenticated user can read these) ─────────────
export const listFuncionalidadesAuth = async (req: Request, res: Response): Promise<void> => {
    try {
        if (!authed(req, res)) return;
        const rows = await prisma.funcionalidade.findMany({ orderBy: { funcionalidade: 'asc' } });
        // Compra em nome do grupo desligada (2026-11-28): o grant `compras`
        // não é oferecido no seletor de permissões do grupo.
        res.json(compraPorGrupoAtiva() ? rows : rows.filter((f) => f.funcionalidade !== 'compras'));
    } catch (error) {
        handleServiceError(error, res);
    }
};

export const listAcessosAuth = async (req: Request, res: Response): Promise<void> => {
    try {
        if (!authed(req, res)) return;
        const rows = await prisma.acesso.findMany({ orderBy: { acesso: 'asc' } });
        res.json(rows);
    } catch (error) {
        handleServiceError(error, res);
    }
};

/**
 * Grupo-grantable funcionalidades × the acessos valid for each — what the
 * "conceder permissão" form offers. Replaces pairing the two flat lists above
 * (which offered meaningless combos like plantas / aprovar).
 */
export const getGrupoPermissoesCatalogo = async (req: Request, res: Response): Promise<void> => {
    try {
        if (!authed(req, res)) return;
        res.json(await GrupoMemberService.catalogo());
    } catch (error) {
        handleServiceError(error, res);
    }
};

// ── Member management ─────────────────────────────────────────────────────
export const listGrupoMembers = async (req: Request, res: Response): Promise<void> => {
    try {
        if (!authed(req, res)) return;
        const data = await GrupoMemberService.listMembers(String(req.user!.id), req.params.grupoId);
        res.json(data);
    } catch (error) {
        handleServiceError(error, res);
    }
};

/**
 * D53: histórico de quem teve (e tem) uma funcionalidade no grupo, com quem
 * concedeu e quem revogou — o "log de gestoras" do "i" de Repasses.
 * `?funcionalidade=financeiro` (default).
 */
/** GET /auth/grupos/:grupoId/members/:usuarioId/historico — o "i" do membro (2026-10-22). */
export const getGrupoMembroHistorico = async (req: Request, res: Response): Promise<void> => {
    try {
        if (!authed(req, res)) return;
        res.json(await GrupoMemberService.historicoAcessosMembro(String(req.user!.id), req.params.grupoId, req.params.usuarioId));
    } catch (error) { handleServiceError(error, res); }
};

/** GET /auth/grupos/:grupoId/members/antigos — quem já saiu (2026-10-22). */
export const listGrupoExMembros = async (req: Request, res: Response): Promise<void> => {
    try {
        if (!authed(req, res)) return;
        res.json(await GrupoMemberService.exMembros(String(req.user!.id), req.params.grupoId));
    } catch (error) { handleServiceError(error, res); }
};

export const listGrupoGrantsHistorico = async (req: Request, res: Response): Promise<void> => {
    try {
        if (!authed(req, res)) return;
        const funcionalidade = typeof req.query.funcionalidade === 'string' ? req.query.funcionalidade : 'financeiro';
        res.json(await GrupoMemberService.historicoGrants(String(req.user!.id), req.params.grupoId, funcionalidade));
    } catch (error) {
        handleServiceError(error, res);
    }
};

// ── Invitations (pending first-time grants) ────────────────────────────────
export const listMyGrupoConvites = async (req: Request, res: Response): Promise<void> => {
    try {
        if (!authed(req, res)) return;
        res.json(await GrupoMemberService.listMyInvites(String(req.user!.id)));
    } catch (error) {
        handleServiceError(error, res);
    }
};

export const acceptGrupoConvite = async (req: Request, res: Response): Promise<void> => {
    try {
        if (!authed(req, res)) return;
        res.json(await GrupoMemberService.acceptInvite(String(req.user!.id), req.params.grupoId));
    } catch (error) {
        handleServiceError(error, res);
    }
};

export const declineGrupoConvite = async (req: Request, res: Response): Promise<void> => {
    try {
        if (!authed(req, res)) return;
        res.json(await GrupoMemberService.declineInvite(String(req.user!.id), req.params.grupoId));
    } catch (error) {
        handleServiceError(error, res);
    }
};

/** A member knocks: asks the managers for a funcionalidade. */
export const pedirAcessoGrupo = async (req: Request, res: Response): Promise<void> => {
    try {
        if (!authed(req, res)) return;
        const funcionalidade = typeof req.body?.funcionalidade === 'string' ? req.body.funcionalidade.trim() : '';
        res.json(await GrupoMemberService.pedirAcesso(String(req.user!.id), req.params.grupoId, funcionalidade));
    } catch (error) {
        handleServiceError(error, res);
    }
};

/** Which funcionalidades the caller already asked for recently (for the modal). */
export const listPedidosAcessoGrupo = async (req: Request, res: Response): Promise<void> => {
    try {
        if (!authed(req, res)) return;
        res.json({ funcionalidades: await GrupoMemberService.pedidosRecentes(String(req.user!.id), req.params.grupoId) });
    } catch (error) {
        handleServiceError(error, res);
    }
};

/** Leave the grupo — revokes every grant the caller holds on it. */
export const leaveGrupo = async (req: Request, res: Response): Promise<void> => {
    try {
        if (!authed(req, res)) return;
        res.json(await GrupoMemberService.leave(String(req.user!.id), req.params.grupoId));
    } catch (error) {
        handleServiceError(error, res);
    }
};

export const searchGrupoUserCandidates = async (req: Request, res: Response): Promise<void> => {
    try {
        if (!authed(req, res)) return;
        const q = typeof req.query.q === 'string' ? req.query.q : '';
        const data = await GrupoMemberService.searchUsers(String(req.user!.id), req.params.grupoId, q);
        res.json(data);
    } catch (error) {
        handleServiceError(error, res);
    }
};

export const grantGrupoMemberAccess = async (req: Request, res: Response): Promise<void> => {
    try {
        if (!authed(req, res)) return;
        const { targetUserId, funcionalidadeId, acessoId } = req.body ?? {};
        const grant = await GrupoMemberService.grantAccess({
            granterId: String(req.user!.id),
            grupoId: req.params.grupoId,
            targetUserId,
            funcionalidadeId,
            acessoId,
        });
        res.status(201).json({ message: 'Permissão concedida', grant });
    } catch (error) {
        handleServiceError(error, res);
    }
};

export const revokeGrupoMemberAccess = async (req: Request, res: Response): Promise<void> => {
    try {
        if (!authed(req, res)) return;
        await GrupoMemberService.revokeAccess(
            String(req.user!.id),
            req.params.grupoId,
            req.params.grantId,
        );
        res.json({ message: 'Permissão revogada' });
    } catch (error) {
        handleServiceError(error, res);
    }
};
