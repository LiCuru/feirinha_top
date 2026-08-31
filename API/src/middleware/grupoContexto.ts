import { Request } from 'express';
import { ForbiddenError, NotFoundError } from './errorHandler';
import { prisma } from '../prismaClient';
import { GrupoAuthService } from '../services/grupo/grupoAuthService';
import { IdentidadeService } from '../services/user/identidadeService';

/**
 * The "lens" model: a user never stops being themselves — the client only
 * declares an active grupo context via the `x-grupo-contexto` header, and each
 * request is authorized against the grupo-level grant system. Rows written in
 * context stay attributed `created_by = human, grupo_id = grupo`, so the audit
 * trail always has a human answer.
 *
 * Surfaces map to funcionalidades: /plantas (Nossa produção) → 'producao', Minhas finanças →
 * 'financeiro', Mercado seller side → 'produtos'. Reads require `visualizar`
 * (gerenciar satisfies it), writes require `gerenciar`.
 */
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function resolveGrupoContexto(
    req: Request,
    usuarioId: string,
    funcionalidade: 'producao' | 'produtos' | 'financeiro' | 'compras',
    acesso: 'visualizar' | 'gerenciar' | 'aprovar',
): Promise<string | null> {
    const raw = req.headers['x-grupo-contexto'];
    const grupoId = typeof raw === 'string' ? raw.trim() : '';
    if (!grupoId) return null;
    if (!UUID_RE.test(grupoId)) throw new ForbiddenError('Contexto de grupo inválido');

    const grupo = await prisma.grupo.findUnique({ where: { id: grupoId }, select: { id: true } });
    if (!grupo) throw new NotFoundError('Grupo');
    // Identidade primeiro: agir em nome do grupo exige documento aprovado
    // (moderação) — o modal da lente no frontend explica e coleta; aqui é a
    // trava de verdade. Vale para QUALQUER grant, criador incluso.
    await IdentidadeService.exigirAprovada(usuarioId);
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

/** One funcionalidade per delivery method of a compra (frete_metodo). */
export const ENTREGA_FUNCIONALIDADES = ['entrega_local', 'entrega_correios', 'entrega_retirada'] as const;

/**
 * Lens resolver for the Entregas surface. Unlike the single-funcionalidade
 * resolver above, access here is ANY-of: a member may hold `entregar` on just
 * one delivery method (say retirada) and still open the hand-off queue — the
 * per-compra check (`assertPodeEntregar`) then gates which orders they can
 * actually check out. `produtos / gerenciar` also passes, mirroring
 * `isSellerParty` (those members can already mark orders delivered today).
 *
 * `acesso: 'gerenciar'` is the history variant — "gerenciar in any of the
 * delivery methods" unlocks who-delivered-what + payout totals.
 */
export async function resolveGrupoContextoEntregas(
    req: Request,
    usuarioId: string,
    acesso: 'entregar' | 'gerenciar',
): Promise<string | null> {
    const raw = req.headers['x-grupo-contexto'];
    const grupoId = typeof raw === 'string' ? raw.trim() : '';
    if (!grupoId) return null;
    if (!UUID_RE.test(grupoId)) throw new ForbiddenError('Contexto de grupo inválido');

    const grupo = await prisma.grupo.findUnique({ where: { id: grupoId }, select: { id: true } });
    if (!grupo) throw new NotFoundError('Grupo');
    // Mesmo gate de identidade da variante principal — a lente é uma só.
    await IdentidadeService.exigirAprovada(usuarioId);
    if (await GrupoAuthService.hasGrupoGrant(usuarioId, grupoId, 'produtos', 'gerenciar')) return grupoId;
    for (const f of ENTREGA_FUNCIONALIDADES) {
        if (await GrupoAuthService.hasGrupoGrant(usuarioId, grupoId, f, acesso)) return grupoId;
    }
    throw new ForbiddenError(
        acesso === 'gerenciar'
            ? 'Você não tem permissão para gerenciar as entregas deste grupo'
            : 'Você não tem permissão para as entregas deste grupo',
    );
}
