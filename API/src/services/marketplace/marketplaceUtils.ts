import { prisma } from '../../prismaClient';
import { userProfileSelect, toUserProfile, PublicUserProfile } from '../user/userProfileSelect';

/**
 * Batch-hydrate {id -> public profile} for a set of user ids. Used to attach
 * vendedor/comprador profiles to marketplace rows without putting a Prisma
 * relation on every FK (the same approach as especieProfileService.attachCreators).
 */
export async function fetchUserProfiles(ids: (string | null | undefined)[]): Promise<Map<string, PublicUserProfile>> {
    const unique = [...new Set(ids.filter((x): x is string => !!x))];
    if (unique.length === 0) return new Map();
    const rows = await prisma.usuario.findMany({
        where: { id: { in: unique } },
        select: userProfileSelect,
    });
    const map = new Map<string, PublicUserProfile>();
    for (const r of rows) {
        const p = toUserProfile(r);
        if (p) map.set(p.id, p);
    }
    return map;
}

/** Public identity of a grupo as it appears credited on a listing. */
export interface PublicGrupoRef {
    id: string;
    nome: string | null;
    username_slug: string | null;
}

/**
 * Batch-resolve grupo ids to their public identity, mirroring
 * `fetchUserProfiles`. ProdutoVenda holds `grupo_vendedor_id` as a bare scalar
 * (no Prisma relation to Grupo), so the name has to come from a second query
 * rather than an `include` — same shape the seller lookup already uses.
 */
export async function fetchGrupoRefs(ids: (string | null | undefined)[]): Promise<Map<string, PublicGrupoRef>> {
    const unique = [...new Set(ids.filter((x): x is string => !!x))];
    if (unique.length === 0) return new Map();
    const rows = await prisma.grupo.findMany({
        where: { id: { in: unique } },
        select: {
            id: true,
            username_slug: true,
            grupo_nomes: { orderBy: { created_at: 'desc' as const }, take: 1, select: { nome: true } },
        },
    });
    const map = new Map<string, PublicGrupoRef>();
    for (const r of rows) {
        map.set(r.id, {
            id: r.id,
            nome: r.grupo_nomes[0]?.nome ?? null,
            username_slug: r.username_slug,
        });
    }
    return map;
}

/**
 * One seller's horário-dos-pedidos window: 'HH:MM' pair (null = whole day)
 * plus a weekday CSV '0-6' (null = every day).
 */
export interface JanelaPedidos {
    inicio: string | null;
    fim: string | null;
    dias: string | null;
}

/**
 * Batch-fetch the horário-dos-pedidos windows for a set of sellers (users and
 * grupos), mirroring fetchUserProfiles/fetchGrupoRefs. Used by the storefront
 * search to hide listings whose seller is outside their order window; sellers
 * absent from the maps (or with null ends) have no window and are always open.
 */
export async function fetchJanelasPedidos(
    userIds: (string | null | undefined)[],
    grupoIds: (string | null | undefined)[],
): Promise<{ usuarios: Map<string, JanelaPedidos>; grupos: Map<string, JanelaPedidos> }> {
    const uIds = [...new Set(userIds.filter((x): x is string => !!x))];
    const gIds = [...new Set(grupoIds.filter((x): x is string => !!x))];
    const [usuarios, grupos] = await Promise.all([
        uIds.length
            ? prisma.usuario.findMany({
                where: { id: { in: uIds } },
                select: { id: true, horario_pedidos_inicio: true, horario_pedidos_fim: true, horario_pedidos_dias: true },
            })
            : Promise.resolve([]),
        gIds.length
            ? prisma.grupo.findMany({
                where: { id: { in: gIds } },
                select: { id: true, horario_pedidos_inicio: true, horario_pedidos_fim: true, horario_pedidos_dias: true },
            })
            : Promise.resolve([]),
    ]);
    return {
        usuarios: new Map(usuarios.map((u) => [u.id, { inicio: u.horario_pedidos_inicio, fim: u.horario_pedidos_fim, dias: u.horario_pedidos_dias }])),
        grupos: new Map(grupos.map((g) => [g.id, { inicio: g.horario_pedidos_inicio, fim: g.horario_pedidos_fim, dias: g.horario_pedidos_dias }])),
    };
}

/** Resolve a unit name (e.g. "kg") to its `unidade` row id, defaulting to "unidade". */
export async function resolveUnidadeId(unidade?: string | null): Promise<string> {
    const nome = (unidade ?? '').trim() || 'unidade';
    const row =
        (await prisma.postUnidade.findUnique({ where: { unidade: nome } })) ??
        (await prisma.postUnidade.findUnique({ where: { unidade: 'unidade' } }));
    if (!row) throw new Error('Tabela `unidade` não semeada (rode criacao_das_tabelas.sql)');
    return row.id;
}

/** Prisma Decimal | null -> number | null. */
export function decToNum(v: unknown): number | null {
    if (v == null) return null;
    return Number(v as any);
}
