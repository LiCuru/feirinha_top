"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.fetchUserProfiles = fetchUserProfiles;
exports.fetchGrupoRefs = fetchGrupoRefs;
exports.fetchJanelasPedidos = fetchJanelasPedidos;
exports.resolveUnidadeId = resolveUnidadeId;
exports.decToNum = decToNum;
const prismaClient_1 = require("../../prismaClient");
const userProfileSelect_1 = require("../user/userProfileSelect");
/**
 * Batch-hydrate {id -> public profile} for a set of user ids. Used to attach
 * vendedor/comprador profiles to marketplace rows without putting a Prisma
 * relation on every FK (the same approach as especieProfileService.attachCreators).
 */
async function fetchUserProfiles(ids) {
    const unique = [...new Set(ids.filter((x) => !!x))];
    if (unique.length === 0)
        return new Map();
    const rows = await prismaClient_1.prisma.usuario.findMany({
        where: { id: { in: unique } },
        select: userProfileSelect_1.userProfileSelect,
    });
    const map = new Map();
    for (const r of rows) {
        const p = (0, userProfileSelect_1.toUserProfile)(r);
        if (p)
            map.set(p.id, p);
    }
    return map;
}
/**
 * Batch-resolve grupo ids to their public identity, mirroring
 * `fetchUserProfiles`. ProdutoVenda holds `grupo_vendedor_id` as a bare scalar
 * (no Prisma relation to Grupo), so the name has to come from a second query
 * rather than an `include` — same shape the seller lookup already uses.
 */
async function fetchGrupoRefs(ids) {
    const unique = [...new Set(ids.filter((x) => !!x))];
    if (unique.length === 0)
        return new Map();
    const rows = await prismaClient_1.prisma.grupo.findMany({
        where: { id: { in: unique } },
        select: {
            id: true,
            username_slug: true,
            grupo_nomes: { orderBy: { created_at: 'desc' }, take: 1, select: { nome: true } },
        },
    });
    const map = new Map();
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
 * Batch-fetch the horário-dos-pedidos windows for a set of sellers (users and
 * grupos), mirroring fetchUserProfiles/fetchGrupoRefs. Used by the storefront
 * search to hide listings whose seller is outside their order window; sellers
 * absent from the maps (or with null ends) have no window and are always open.
 */
async function fetchJanelasPedidos(userIds, grupoIds) {
    const uIds = [...new Set(userIds.filter((x) => !!x))];
    const gIds = [...new Set(grupoIds.filter((x) => !!x))];
    const [usuarios, grupos] = await Promise.all([
        uIds.length
            ? prismaClient_1.prisma.usuario.findMany({
                where: { id: { in: uIds } },
                select: { id: true, horario_pedidos_inicio: true, horario_pedidos_fim: true, horario_pedidos_dias: true },
            })
            : Promise.resolve([]),
        gIds.length
            ? prismaClient_1.prisma.grupo.findMany({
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
async function resolveUnidadeId(unidade) {
    const nome = (unidade ?? '').trim() || 'unidade';
    const row = (await prismaClient_1.prisma.postUnidade.findUnique({ where: { unidade: nome } })) ??
        (await prismaClient_1.prisma.postUnidade.findUnique({ where: { unidade: 'unidade' } }));
    if (!row)
        throw new Error('Tabela `unidade` não semeada (rode criacao_das_tabelas.sql)');
    return row.id;
}
/** Prisma Decimal | null -> number | null. */
function decToNum(v) {
    if (v == null)
        return null;
    return Number(v);
}
//# sourceMappingURL=marketplaceUtils.js.map