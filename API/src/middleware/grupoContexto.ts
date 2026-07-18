import { Request } from 'express';
import { ForbiddenError, NotFoundError } from './errorHandler';
import { prisma } from '../prismaClient';
import { GrupoAuthService } from '../services/grupo/grupoAuthService';

/**
 * The "lens" model: a user never stops being themselves — the client only
 * declares an active grupo context via the `x-grupo-contexto` header, and each
 * request is authorized against the grupo-level grant system. Rows written in
 * context stay attributed `created_by = human, grupo_id = grupo`, so the audit
 * trail always has a human answer.
 *
 * Surfaces map to funcionalidades: /plantas → 'plantas', Minhas finanças →
 * 'financeiro', Mercado seller side → 'produtos'. Reads require `visualizar`
 * (gerenciar satisfies it), writes require `gerenciar`.
 */
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function resolveGrupoContexto(
    req: Request,
    usuarioId: string,
    funcionalidade: 'plantas' | 'produtos' | 'financeiro',
    acesso: 'visualizar' | 'gerenciar' | 'aprovar',
): Promise<string | null> {
    const raw = req.headers['x-grupo-contexto'];
    const grupoId = typeof raw === 'string' ? raw.trim() : '';
    if (!grupoId) return null;
    if (!UUID_RE.test(grupoId)) throw new ForbiddenError('Contexto de grupo inválido');

    const grupo = await prisma.grupo.findUnique({ where: { id: grupoId }, select: { id: true } });
    if (!grupo) throw new NotFoundError('Grupo');
    if (!(await GrupoAuthService.hasGrupoGrant(usuarioId, grupoId, funcionalidade, acesso))) {
        throw new ForbiddenError(
            acesso === 'gerenciar'
                ? 'Você não tem permissão para gerenciar isso em nome do grupo'
                : acesso === 'aprovar'
                    ? 'Você não tem permissão para aprovar anúncios deste grupo'
                    : 'Você não tem acesso a esses dados do grupo',
        );
    }
    return grupoId;
}
