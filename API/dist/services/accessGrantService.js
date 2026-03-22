"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.AccessGrantService = exports.AlreadyGrantedError = exports.AccessDeniedError = void 0;
const prismaClient_1 = require("../prismaClient");
// ─── Errors ───────────────────────────────────────────────────────────────────
class AccessDeniedError extends Error {
    constructor(message) {
        super(message);
        this.name = 'AccessDeniedError';
    }
}
exports.AccessDeniedError = AccessDeniedError;
class AlreadyGrantedError extends Error {
    constructor(message) {
        super(message);
        this.name = 'AlreadyGrantedError';
    }
}
exports.AlreadyGrantedError = AlreadyGrantedError;
// ─── Helpers ──────────────────────────────────────────────────────────────────
/**
 * Returns the active (non-deleted) grant for a user on a specific
 * funcionalidade+acesso pair, or null when none exists.
 */
async function findActiveUserGrant(usuarioId, funcionalidadeId, acessoId) {
    return prismaClient_1.prisma.usuarioFuncionalidadeAcesso.findFirst({
        where: {
            usuario_id: usuarioId,
            funcionalidade_id: funcionalidadeId,
            acesso_id: acessoId,
            deleted_at: null,
        },
    });
}
/**
 * Returns the active (non-deleted) grant for a user inside a grupo on a
 * specific funcionalidade+acesso pair, or null when none exists.
 */
async function findActiveGrupoGrant(grupoId, usuarioId, funcionalidadeId, acessoId) {
    return prismaClient_1.prisma.grupoUsuarioFuncionalidadeAcesso.findFirst({
        where: {
            grupo_id: grupoId,
            usuario_id: usuarioId,
            funcionalidade_id: funcionalidadeId,
            acesso_id: acessoId,
            deleted_at: null,
        },
    });
}
// ─── Service ──────────────────────────────────────────────────────────────────
class AccessGrantService {
    // ─── User-level grants ────────────────────────────────────────────────────
    /**
     * Grant a funcionalidade+acesso pair to a user.
     *
     * Ceiling rule: the granter must hold an active grant for the exact same
     * funcionalidade+acesso pair themselves before they can delegate it.
     *
     * @throws AccessDeniedError   if the granter does not hold the permission.
     * @throws AlreadyGrantedError if the target already has an active grant.
     */
    static async grantUserAccess(input) {
        const { granterId, targetUserId, funcionalidadeId, acessoId } = input;
        const [granterGrant, existingGrant] = await Promise.all([
            findActiveUserGrant(granterId, funcionalidadeId, acessoId),
            findActiveUserGrant(targetUserId, funcionalidadeId, acessoId),
        ]);
        if (!granterGrant) {
            throw new AccessDeniedError(`Granter ${granterId} does not hold an active grant for ` +
                `funcionalidade=${funcionalidadeId} / acesso=${acessoId} and cannot delegate it.`);
        }
        if (existingGrant) {
            throw new AlreadyGrantedError(`User ${targetUserId} already has an active grant for ` +
                `funcionalidade=${funcionalidadeId} / acesso=${acessoId}.`);
        }
        return prismaClient_1.prisma.usuarioFuncionalidadeAcesso.create({
            data: {
                usuario_id: targetUserId,
                funcionalidade_id: funcionalidadeId,
                acesso_id: acessoId,
                granted_by: granterId,
            },
        });
    }
    /**
     * Soft-delete a funcionalidade+acesso grant for a user.
     *
     * The revoker must either be the original granter or hold the same
     * permission themselves (so they remain at or above the target's level).
     *
     * @returns true if a grant was revoked, false if no active grant existed.
     */
    static async revokeUserAccess(input) {
        const { revokerId, targetUserId, funcionalidadeId, acessoId } = input;
        const [activeGrant, revokerGrant] = await Promise.all([
            findActiveUserGrant(targetUserId, funcionalidadeId, acessoId),
            findActiveUserGrant(revokerId, funcionalidadeId, acessoId),
        ]);
        if (!activeGrant)
            return false;
        const isOriginalGranter = activeGrant.granted_by === revokerId;
        const revokerHoldsPermission = revokerGrant !== null;
        if (!isOriginalGranter && !revokerHoldsPermission) {
            throw new AccessDeniedError(`Revoker ${revokerId} is neither the original granter nor holds ` +
                `funcionalidade=${funcionalidadeId} / acesso=${acessoId} and cannot revoke it.`);
        }
        await prismaClient_1.prisma.usuarioFuncionalidadeAcesso.update({
            where: { id: activeGrant.id },
            data: { deleted_at: new Date(), deleted_by: revokerId },
        });
        return true;
    }
    /**
     * Check whether a user has an active grant for a funcionalidade+acesso pair.
     */
    static async userHasAccess(usuarioId, funcionalidadeId, acessoId) {
        return (await findActiveUserGrant(usuarioId, funcionalidadeId, acessoId)) !== null;
    }
    /**
     * Return all active grants for a user, including funcionalidade and acesso names.
     */
    static async getUserGrants(usuarioId) {
        return prismaClient_1.prisma.usuarioFuncionalidadeAcesso.findMany({
            where: { usuario_id: usuarioId, deleted_at: null },
            include: {
                funcionalidade: true,
                acesso: true,
            },
            orderBy: { granted_at: 'desc' },
        });
    }
    /**
     * Return the full grant history for a user (including soft-deleted entries).
     */
    static async getUserGrantHistory(usuarioId) {
        return prismaClient_1.prisma.usuarioFuncionalidadeAcesso.findMany({
            where: { usuario_id: usuarioId },
            include: { funcionalidade: true, acesso: true },
            orderBy: { granted_at: 'desc' },
        });
    }
    // ─── Grupo-level grants ───────────────────────────────────────────────────
    /**
     * Grant a funcionalidade+acesso pair to a user inside a grupo.
     *
     * Ceiling rule: the granter must hold an active grant for the same
     * funcionalidade+acesso pair at the user level (global grants gate
     * group-scoped grants — a user cannot hand out group permissions they
     * don't hold at the user level).
     *
     * @throws AccessDeniedError   if the granter does not hold the permission.
     * @throws AlreadyGrantedError if the target already has an active grant in this group.
     */
    static async grantGrupoAccess(input) {
        const { granterId, grupoId, targetUserId, funcionalidadeId, acessoId } = input;
        const [granterGrant, existingGrant] = await Promise.all([
            findActiveUserGrant(granterId, funcionalidadeId, acessoId),
            findActiveGrupoGrant(grupoId, targetUserId, funcionalidadeId, acessoId),
        ]);
        if (!granterGrant) {
            throw new AccessDeniedError(`Granter ${granterId} does not hold an active user-level grant for ` +
                `funcionalidade=${funcionalidadeId} / acesso=${acessoId} and cannot delegate it.`);
        }
        if (existingGrant) {
            throw new AlreadyGrantedError(`User ${targetUserId} already has an active grant in grupo=${grupoId} for ` +
                `funcionalidade=${funcionalidadeId} / acesso=${acessoId}.`);
        }
        return prismaClient_1.prisma.grupoUsuarioFuncionalidadeAcesso.create({
            data: {
                grupo_id: grupoId,
                usuario_id: targetUserId,
                funcionalidade_id: funcionalidadeId,
                acesso_id: acessoId,
                granted_by: granterId,
            },
        });
    }
    /**
     * Soft-delete a funcionalidade+acesso grant for a user inside a grupo.
     *
     * @returns true if a grant was revoked, false if no active grant existed.
     */
    static async revokeGrupoAccess(input) {
        const { revokerId, grupoId, targetUserId, funcionalidadeId, acessoId } = input;
        const [activeGrant, revokerGrant] = await Promise.all([
            findActiveGrupoGrant(grupoId, targetUserId, funcionalidadeId, acessoId),
            findActiveUserGrant(revokerId, funcionalidadeId, acessoId),
        ]);
        if (!activeGrant)
            return false;
        const isOriginalGranter = activeGrant.granted_by === revokerId;
        const revokerHoldsPermission = revokerGrant !== null;
        if (!isOriginalGranter && !revokerHoldsPermission) {
            throw new AccessDeniedError(`Revoker ${revokerId} is neither the original granter nor holds ` +
                `funcionalidade=${funcionalidadeId} / acesso=${acessoId} and cannot revoke this group grant.`);
        }
        await prismaClient_1.prisma.grupoUsuarioFuncionalidadeAcesso.update({
            where: { id: activeGrant.id },
            data: { deleted_at: new Date(), deleted_by: revokerId },
        });
        return true;
    }
    /**
     * Check whether a user has an active grant inside a grupo for a funcionalidade+acesso pair.
     */
    static async userHasGrupoAccess(grupoId, usuarioId, funcionalidadeId, acessoId) {
        return ((await findActiveGrupoGrant(grupoId, usuarioId, funcionalidadeId, acessoId)) !== null);
    }
    /**
     * Return all active grants for a user inside a grupo.
     */
    static async getGrupoUserGrants(grupoId, usuarioId) {
        return prismaClient_1.prisma.grupoUsuarioFuncionalidadeAcesso.findMany({
            where: { grupo_id: grupoId, usuario_id: usuarioId, deleted_at: null },
            include: { funcionalidade: true, acesso: true },
            orderBy: { granted_at: 'desc' },
        });
    }
    /**
     * Return all active grants for every user in a grupo.
     */
    static async getGrupoGrants(grupoId) {
        return prismaClient_1.prisma.grupoUsuarioFuncionalidadeAcesso.findMany({
            where: { grupo_id: grupoId, deleted_at: null },
            include: {
                funcionalidade: true,
                acesso: true,
                usuario: {
                    select: { id: true, email: true },
                },
            },
            orderBy: { granted_at: 'desc' },
        });
    }
    // ─── Cascade revocation ───────────────────────────────────────────────────
    /**
     * When a user loses a permission at the user level, revoke all downstream
     * grants that were delegated by that user for the same funcionalidade+acesso.
     *
     * This prevents the chain A→B→C from keeping B and C's grants alive after
     * A's grant is revoked.
     *
     * Returns the count of grants cascade-revoked.
     */
    static async cascadeRevokeUserGrants(revokedUserId, funcionalidadeId, acessoId) {
        const now = new Date();
        const result = await prismaClient_1.prisma.usuarioFuncionalidadeAcesso.updateMany({
            where: {
                granted_by: revokedUserId,
                funcionalidade_id: funcionalidadeId,
                acesso_id: acessoId,
                deleted_at: null,
            },
            data: { deleted_at: now, deleted_by: revokedUserId },
        });
        return result.count;
    }
    /**
     * Same cascade, but for grupo grants delegated by the user.
     */
    static async cascadeRevokeGrupoGrants(revokedUserId, funcionalidadeId, acessoId) {
        const now = new Date();
        const result = await prismaClient_1.prisma.grupoUsuarioFuncionalidadeAcesso.updateMany({
            where: {
                granted_by: revokedUserId,
                funcionalidade_id: funcionalidadeId,
                acesso_id: acessoId,
                deleted_at: null,
            },
            data: { deleted_at: now, deleted_by: revokedUserId },
        });
        return result.count;
    }
}
exports.AccessGrantService = AccessGrantService;
exports.default = AccessGrantService;
//# sourceMappingURL=accessGrantService.js.map