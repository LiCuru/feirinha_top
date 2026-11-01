/**
 * Shared Prisma select + mapper for embedding a minimal public user profile
 * (id + slug + current display name + on-display avatar) wherever a record
 * links to a Usuario.
 *
 * The display name lives in `usuario_nome` as an audit-history table; the
 * "current" name is the most recent row.
 *
 * The avatar lives in `usuario_imagem` (also history-style) joined to `imagem`
 * — "current" avatar = most recent row with `on_display: true` whose linked
 * `imagem` row isn't deleted. Same selection rule UserProfileService.getCurrentAvatarUrl
 * applies for the perfil page; lifting it into this shared select means every
 * marketplace card / chat header / produto list automatically renders the
 * seller's photo with no extra round-trip per row.
 */
export const userProfileSelect = {
    id: true,
    username_slug: true,
    usuario_nomes: {
        orderBy: { timestamp: 'desc' as const },
        take: 1,
        select: { nome: true },
    },
    usuario_imagens: {
        where: { on_display: true, imagem: { deleted: false } },
        orderBy: { timestamp: 'desc' as const },
        take: 1,
        select: { imagem: { select: { imagem_url: true } } },
    },
};

export interface PublicUserProfile {
    id: string;
    username_slug: string | null;
    nome: string | null;
    avatar_url: string | null;
}

/** Flatten the joined Usuario row into a {id, username_slug, nome, avatar_url} shape. */
export function toUserProfile(u: any): PublicUserProfile | null {
    if (!u) return null;
    return {
        id: u.id,
        username_slug: u.username_slug ?? null,
        nome: u.usuario_nomes?.[0]?.nome ?? null,
        avatar_url: u.usuario_imagens?.[0]?.imagem?.imagem_url ?? null,
    };
}

/**
 * Chip de GRUPO no lugar da pessoa (2026-10-31): mesma forma do perfil
 * público (id, slug, nome, avatar) mais `grupo: true`, para o front linkar
 * à vitrine /g/:slug em vez de /u/:slug. É o que quem é de fora recebe como
 * autor de cada foto/anotação de uma produção de grupo — o `@` do membro
 * fica para quem é de dentro (ResourceAuthService.isInsider).
 */
export const grupoChipSelect = {
    id: true,
    username_slug: true,
    grupo_nomes: { orderBy: { created_at: 'desc' as const }, take: 1, select: { nome: true } },
    grupo_imagens: {
        where: { deleted: false, imagem: { deleted: false } },
        orderBy: { created_at: 'desc' as const },
        take: 1,
        select: { imagem: { select: { imagem_url: true } } },
    },
};

export interface GrupoChip extends PublicUserProfile {
    grupo: true;
}

export function toGrupoChip(g: any): GrupoChip | null {
    if (!g) return null;
    return {
        id: g.id,
        username_slug: g.username_slug ?? null,
        nome: g.grupo_nomes?.[0]?.nome ?? null,
        avatar_url: g.grupo_imagens?.[0]?.imagem?.imagem_url ?? null,
        grupo: true,
    };
}
