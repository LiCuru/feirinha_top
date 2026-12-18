import { Request, Response } from 'express';
import { VendasSemNotaService } from '../services/fiscal/vendasSemNotaService';
import { UsuarioSuspensaoService } from '../services/user/usuarioSuspensaoService';
import { GrupoSuspensaoService } from '../services/grupo/grupoSuspensaoService';
import { CompraQuarentenaService } from '../services/marketplace/compraQuarentenaService';
import { CompraService } from '../services/marketplace/compraService';
import { handleServiceError } from '../middleware/errorHandler';
import { getClientIP } from '../utils/getClientIP';
import '../middleware/sessionAuth';

function requireAuth(req: Request, res: Response): string | null {
    const id = (req as any).user?.id as string | undefined;
    if (!id) { res.status(401).json({ error: 'Não autenticado' }); return null; }
    return id;
}

/** Moderação suspende um usuário (grant moderacao/gerenciar), com motivo. */
export const suspenderUsuario = async (req: Request, res: Response): Promise<void> => {
    try {
        const userId = requireAuth(req, res); if (!userId) return;
        res.json(await UsuarioSuspensaoService.suspender(req.params.usuarioId, userId, req.body?.motivo ?? '', getClientIP(req)));
    } catch (e) { handleServiceError(e, res); }
};

/** F9: a moderação acha uma conta pelo endereço do perfil, para suspender direto. */
export const buscarUsuarioModeracao = async (req: Request, res: Response): Promise<void> => {
    try {
        const userId = requireAuth(req, res); if (!userId) return;
        res.json(await UsuarioSuspensaoService.buscar(String(req.query.ref ?? '')));
    } catch (e) { handleServiceError(e, res); }
};

export const reativarUsuario = async (req: Request, res: Response): Promise<void> => {
    try {
        const userId = requireAuth(req, res); if (!userId) return;
        res.json(await UsuarioSuspensaoService.reativar(req.params.usuarioId, userId, req.body?.motivo ?? '', getClientIP(req)));
    } catch (e) { handleServiceError(e, res); }
};

export const getSuspensaoUsuario = async (req: Request, res: Response): Promise<void> => {
    try {
        const userId = requireAuth(req, res); if (!userId) return;
        res.json(await UsuarioSuspensaoService.status(req.params.usuarioId));
    } catch (e) { handleServiceError(e, res); }
};

export const listUsuariosSuspensos = async (req: Request, res: Response): Promise<void> => {
    try {
        const userId = requireAuth(req, res); if (!userId) return;
        res.json(await UsuarioSuspensaoService.listSuspensos());
    } catch (e) { handleServiceError(e, res); }
};

// ── D56: quarentena de COMPRA (reversível; a conta segue entrando e vendendo) ──

/** Moderação coloca a conta em quarentena e cancela os pedidos presos (com recusa). */
export const quarentenarUsuario = async (req: Request, res: Response): Promise<void> => {
    try {
        const userId = requireAuth(req, res); if (!userId) return;
        res.json(await CompraService.colocarEmQuarentena(req.params.usuarioId, req.body?.motivo ?? '', userId, getClientIP(req)));
    } catch (e) { handleServiceError(e, res); }
};

export const liberarQuarentenaUsuario = async (req: Request, res: Response): Promise<void> => {
    try {
        const userId = requireAuth(req, res); if (!userId) return;
        res.json(await CompraQuarentenaService.liberar(req.params.usuarioId, userId, req.body?.motivo ?? '', getClientIP(req)));
    } catch (e) { handleServiceError(e, res); }
};

export const listUsuariosQuarentena = async (req: Request, res: Response): Promise<void> => {
    try {
        const userId = requireAuth(req, res); if (!userId) return;
        res.json(await CompraQuarentenaService.listar());
    } catch (e) { handleServiceError(e, res); }
};

// D103 (2026-11-26): suspensão de GRUPO pela moderação (grant moderacao/gerenciar).
export const suspenderGrupo = async (req: Request, res: Response): Promise<void> => {
    try {
        const userId = requireAuth(req, res); if (!userId) return;
        res.json(await GrupoSuspensaoService.suspender(req.params.grupoId, userId, req.body?.motivo ?? '', getClientIP(req)));
    } catch (e) { handleServiceError(e, res); }
};

export const reativarGrupo = async (req: Request, res: Response): Promise<void> => {
    try {
        const userId = requireAuth(req, res); if (!userId) return;
        res.json(await GrupoSuspensaoService.reativar(req.params.grupoId, userId, req.body?.motivo ?? '', getClientIP(req)));
    } catch (e) { handleServiceError(e, res); }
};

/** GET /auth/moderacao/vendas-sem-nota — por vendedor, quantas vendas entregues sem a nota exigida (D142). */
export const listVendasSemNota = async (req: Request, res: Response): Promise<void> => {
    try {
        const userId = (req as any).user?.id as string | undefined;
        if (!userId) { res.status(401).json({ error: 'Não autenticado' }); return; }
        res.json(await VendasSemNotaService.porVendedor());
    } catch (e) { handleServiceError(e, res); }
};
