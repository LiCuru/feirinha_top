"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.VALID_VISIBILITIES = exports.SocialGraphService = void 0;
exports.isValidVisibility = isValidVisibility;
exports.normalizeVisibility = normalizeVisibility;
exports.visibilityFromBoolean = visibilityFromBoolean;
const prismaClient_1 = require("../../prismaClient");
/**
 * Shared social-graph helpers used by visibility checks.
 *
 * - "Friend" = mutual follow (A → B AND B → A in usuario_follow).
 * - "Blocked" = either side has an active block of the other (symmetric in
 *   effect: a one-sided block hides content in both directions).
 */
class SocialGraphService {
    /**
     * True iff A and B follow each other (mutual). Self-checks return true
     * (a user is "their own friend" — simplifies caller code that already
     * passes the owner through canView).
     */
    static async isFriend(userA, userB) {
        if (userA === userB)
            return true;
        const count = await prismaClient_1.prisma.usuarioFollow.count({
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
    static async isBlocked(viewerId, ownerId) {
        if (viewerId === ownerId)
            return false;
        const block = await prismaClient_1.prisma.usuarioBlock.findFirst({
            where: {
                OR: [
                    { blocker_id: ownerId, blocked_id: viewerId },
                    { blocker_id: viewerId, blocked_id: ownerId },
                ],
            },
            select: { id: true },
        });
        return block !== null;
    }
}
exports.SocialGraphService = SocialGraphService;
exports.VALID_VISIBILITIES = ['private', 'public'];
function isValidVisibility(v) {
    return typeof v === 'string' && exports.VALID_VISIBILITIES.includes(v);
}
/** Clientes antigos ainda mandam 'super_public' — hoje é sinônimo de 'public'. */
function normalizeVisibility(v) {
    return v === 'super_public' ? 'public' : v;
}
/** Boolean → visibility translation for the legacy setPublic API path. */
function visibilityFromBoolean(isPublic) {
    return isPublic ? 'public' : 'private';
}
//# sourceMappingURL=socialGraphService.js.map