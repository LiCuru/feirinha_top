import { prisma } from '../../prismaClient';

/**
 * Shared social-graph helpers used by visibility checks.
 *
 * - "Friend" = mutual follow (A → B AND B → A in usuario_follow).
 * - "Blocked" = either side has an active block of the other (symmetric in
 *   effect: a one-sided block hides content in both directions).
 */
export class SocialGraphService {
    /**
     * True iff A and B follow each other (mutual). Self-checks return true
     * (a user is "their own friend" — simplifies caller code that already
     * passes the owner through canView).
     */
    static async isFriend(userA: string, userB: string): Promise<boolean> {
        if (userA === userB) return true;
        const count = await prisma.usuarioFollow.count({
            where: {
                OR: [
                    { follower_id: userA, followed_id: userB },
                    { follower_id: userB, followed_id: userA },
                ],
            },
        });
        return count === 2;
    }

    /**
     * True iff EITHER side has blocked the other. Use this for visibility
     * checks: if a viewer is hidden by the owner OR has chosen to hide the
     * owner from themselves, they shouldn't see the owner's content.
     */
    static async isBlocked(viewerId: string, ownerId: string): Promise<boolean> {
        if (viewerId === ownerId) return false;
        const block = await prisma.usuarioBlock.findFirst({
            where: {
                OR: [
                    { blocker_id: ownerId,  blocked_id: viewerId },
                    { blocker_id: viewerId, blocked_id: ownerId  },
                ],
            },
            select: { id: true },
        });
        return block !== null;
    }
}

/** Allowed visibility levels for plantas, plantios, and colheitas. */
export type Visibility = 'private' | 'public' | 'super_public';

export const VALID_VISIBILITIES: readonly Visibility[] = ['private', 'public', 'super_public'] as const;

export function isValidVisibility(v: unknown): v is Visibility {
    return typeof v === 'string' && (VALID_VISIBILITIES as readonly string[]).includes(v);
}

/** Boolean → visibility translation for the legacy setPublic API path. */
export function visibilityFromBoolean(isPublic: boolean): Visibility {
    return isPublic ? 'super_public' : 'private';
}
