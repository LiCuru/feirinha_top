import { Request } from 'express';
import { ForbiddenError, NotFoundError } from './errorHandler';
import { prisma } from '../prismaClient';
import { GrupoAuthService } from '../services/grupo/grupoAuthService';
import { IdentidadeService } from '../services/user/identidadeService';
import { GrupoPessoaService } from '../services/grupo/grupoPessoaService';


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
    await IdentidadeService.exigirAprovada(usuarioId, grupoId);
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

/**
 * Resultado do resolver do resumo de Finanças (D79, 2026-11-01; de volta em 2026-11-27, D107): o grupo da
 * lente e se a pessoa está em CONSULTA — sem grant, só porque o grupo é o da
 * plataforma e as contas dele são públicas para quem está logado.
 */
export interface ContextoConsulta {
    grupoId: string | null;
    consulta: boolean;
}

/**
 * Lens resolver do resumo de Finanças com a porta da prestação de contas
 * (D79). Regra:
 *
 *   - sem header → lente pessoal;
 *   - com o grant `financeiro / visualizar` → gestora, como
 *     resolveGrupoContexto (identidade aprovada exigida, como em toda lente);
 *   - sem o grant, no grupo da PLATAFORMA, sendo QUEM VENDE (D128) ou do
 *     próprio grupo → `consulta: true`: a pessoa só lê o resumo mascarado.
 *     Não exige identidade: consultar as contas não é agir em nome do grupo;
 *   - sem o grant, quem não vende, ou em qualquer outro grupo → Forbidden.
 *
 * Só o resumo passa por aqui. As demais rotas de `financeiro / visualizar`
 * (excluídos, alvos, comissão, horas, repasses, pessoas) seguem em
 * resolveGrupoContexto e continuam fechadas para quem consulta.
 */
export async function resolveGrupoContextoConsulta(req: Request, usuarioId: string): Promise<ContextoConsulta> {
    const raw = req.headers['x-grupo-contexto'];
    const grupoId = typeof raw === 'string' ? raw.trim() : '';
    if (!grupoId) return { grupoId: null, consulta: false };
    if (!UUID_RE.test(grupoId)) throw new ForbiddenError('Contexto de grupo inválido');

    const grupo = await prisma.grupo.findUnique({ where: { id: grupoId }, select: { id: true } });
    if (!grupo) throw new NotFoundError('Grupo');
    if (await GrupoAuthService.hasGrupoGrant(usuarioId, grupoId, 'financeiro', 'visualizar')) {
        await IdentidadeService.exigirAprovada(usuarioId, grupoId);
        return { grupoId, consulta: false };
    }
    if (await GrupoAuthService.podeConsultar(usuarioId, grupoId)) return { grupoId, consulta: true };
    throw new ForbiddenError('Você não tem acesso a esses dados do grupo');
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
    await IdentidadeService.exigirAprovada(usuarioId, grupoId);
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

/**
 * Resultado do resolver de finanças (2026-10-14): o grupo da lente e se a
 * pessoa opera como GESTORA (grant `financeiro`) ou só sobre o que é DELA
 * (`proprio`: membro sem o grant, na face "Minhas finanças" da lente).
 * `pessoaIds` são as pessoas do grupo vinculadas à conta — vazio quando a
 * conta ainda não tem pessoa no quadro (nada é "dela" ainda).
 */
export interface ContextoFinanceiro {
    grupoId: string | null;
    proprio: boolean;
    pessoaIds: string[];
}

/**
 * Lens resolver das finanças com a porta do próprio (2026-10-14). Regra:
 *
 *   - sem header → lente pessoal (`grupoId: null`, nunca `proprio`);
 *   - com o grant `financeiro / <acesso>` → gestora, como resolveGrupoContexto;
 *   - sem o grant mas MEMBRO do grupo (canView) → `proprio: true`: a pessoa
 *     só lê e escreve o que é dela (responsável = pessoa vinculada à conta).
 *     O serviço é quem aplica esse recorte; aqui só se decide a porta.
 *   - nem membro → Forbidden.
 *
 * Identidade aprovada é exigida para ESCREVER (`gerenciar`), inclusive no
 * próprio — agir no ledger do grupo é agir pelo grupo (mesma trava da lente).
 * Para LER o próprio não se exige (como resumo-minha-parte): ver a própria
 * fatia não é agir em nome de ninguém.
 */
export async function resolveGrupoContextoFinanceiro(
    req: Request,
    usuarioId: string,
    acesso: 'visualizar' | 'gerenciar',
): Promise<ContextoFinanceiro> {
    const raw = req.headers['x-grupo-contexto'];
    const grupoId = typeof raw === 'string' ? raw.trim() : '';
    if (!grupoId) return { grupoId: null, proprio: false, pessoaIds: [] };
    if (!UUID_RE.test(grupoId)) throw new ForbiddenError('Contexto de grupo inválido');

    const grupo = await prisma.grupo.findUnique({ where: { id: grupoId }, select: { id: true } });
    if (!grupo) throw new NotFoundError('Grupo');
    if (await GrupoAuthService.hasGrupoGrant(usuarioId, grupoId, 'financeiro', acesso)) {
        await IdentidadeService.exigirAprovada(usuarioId, grupoId);
        return { grupoId, proprio: false, pessoaIds: [] };
    }
    if (!(await GrupoAuthService.canView(usuarioId, grupoId))) {
        throw new ForbiddenError(
            acesso === 'gerenciar'
                ? 'Você não tem permissão para gerenciar isso em nome do grupo'
                : 'Você não tem acesso a esses dados do grupo',
        );
    }
    if (acesso === 'gerenciar') await IdentidadeService.exigirAprovada(usuarioId, grupoId);
    const pessoaIds = await GrupoPessoaService.pessoaIdsDoUsuario(grupoId, usuarioId);
    return { grupoId, proprio: true, pessoaIds };
}
