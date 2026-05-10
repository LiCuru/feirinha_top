"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.userProfileSelect = void 0;
exports.toUserProfile = toUserProfile;
/**
 * Shared Prisma select + mapper for embedding a minimal public user profile
 * (id + slug + current display name) wherever a record links to a Usuario.
 *
 * The display name lives in `usuario_nome` as an audit-history table; the
 * "current" name is the most recent row.
 */
exports.userProfileSelect = {
    id: true,
    username_slug: true,
    usuario_nomes: {
        orderBy: { timestamp: 'desc' },
        take: 1,
        select: { nome: true },
    },
};
/** Flatten the joined Usuario row into a {id, username_slug, nome} shape. */
function toUserProfile(u) {
    if (!u)
        return null;
    return {
        id: u.id,
        username_slug: u.username_slug ?? null,
        nome: u.usuario_nomes?.[0]?.nome ?? null,
    };
}
//# sourceMappingURL=userProfileSelect.js.map