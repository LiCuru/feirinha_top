import { Request, Response } from 'express';
import { handleServiceError } from '../middleware/errorHandler';
import '../middleware/sessionAuth';
import { MigracaoGrupoService, AlvoMigracao } from '../services/producao/migracaoGrupoService';

/**
 * Migrar produção e anúncios pessoais para o grupo (2026-10-23). O grupo alvo
 * vem no header da lente (`x-grupo-contexto`), como no compartilhar; as
 * permissões dependem do que vai no conjunto (producao/gerenciar para
 * produção, produtos/gerenciar para anúncios) e são conferidas no serviço —
 * por isso o header é lido aqui sem o `resolveGrupoContexto` de uma só
 * funcionalidade. `plano` mostra o conjunto; `migrar` executa.
 */
const requireAuth = (req: Request, res: Response): string | null => {
    if (!req.user) {
        res.status(401).json({ error: 'Usuário não autenticado' });
        return null;
    }
    return String(req.user.id);
};

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function grupoAlvo(req: Request, res: Response): string | null {
    const raw = req.headers['x-grupo-contexto'];
    const grupoId = typeof raw === 'string' ? raw.trim() : '';
    if (!grupoId || !UUID_RE.test(grupoId)) {
        res.status(400).json({ error: 'Escolha o grupo para onde migrar' });
        return null;
    }
    return grupoId;
}

export const planejarMigracaoGrupo = async (req: Request, res: Response): Promise<void> => {
    try {
        const userId = requireAuth(req, res); if (!userId) return;
        const grupoId = grupoAlvo(req, res); if (!grupoId) return;
        res.json(await MigracaoGrupoService.planejar(userId, grupoId, req.body as AlvoMigracao));
    } catch (e) { handleServiceError(e, res); }
};

export const migrarParaGrupo = async (req: Request, res: Response): Promise<void> => {
    try {
        const userId = requireAuth(req, res); if (!userId) return;
        const grupoId = grupoAlvo(req, res); if (!grupoId) return;
        res.json(await MigracaoGrupoService.migrar(userId, grupoId, req.body as AlvoMigracao));
    } catch (e) { handleServiceError(e, res); }
};
