"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.fetchUserProfiles = fetchUserProfiles;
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