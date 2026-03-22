import { prisma } from '../prismaClient';

// ─── Types ────────────────────────────────────────────────────────────────────

export interface GrantUserAccessInput {
  granterId: string;
  targetUserId: string;
  funcionalidadeId: string;
  acessoId: string;
}

export interface RevokeUserAccessInput {
  revokerId: string;
  targetUserId: string;
  funcionalidadeId: string;
  acessoId: string;
}

export interface GrantGrupoAccessInput {
  granterId: string;
  grupoId: string;
  targetUserId: string;
  funcionalidadeId: string;
  acessoId: string;
}

export interface RevokeGrupoAccessInput {
  revokerId: string;
  grupoId: string;
  targetUserId: string;
  funcionalidadeId: string;
  acessoId: string;
}

// ─── Errors ───────────────────────────────────────────────────────────────────

export class AccessDeniedError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'AccessDeniedError';
  }
}

export class AlreadyGrantedError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'AlreadyGrantedError';
  }
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

/**
 * Returns the active (non-deleted) grant for a user on a specific
 * funcionalidade+acesso pair, or null when none exists.
 */
async function findActiveUserGrant(
  usuarioId: string,
  funcionalidadeId: string,
  acessoId: string
) {
  return prisma.usuarioFuncionalidadeAcesso.findFirst({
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
async function findActiveGrupoGrant(
  grupoId: string,
  usuarioId: string,
  funcionalidadeId: string,
  acessoId: string
) {
  return prisma.grupoUsuarioFuncionalidadeAcesso.findFirst({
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

export class AccessGrantService {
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
  static async grantUserAccess(input: GrantUserAccessInput) {
    const { granterId, targetUserId, funcionalidadeId, acessoId } = input;

    const [granterGrant, existingGrant] = await Promise.all([
      findActiveUserGrant(granterId, funcionalidadeId, acessoId),
      findActiveUserGrant(targetUserId, funcionalidadeId, acessoId),
    ]);

    if (!granterGrant) {
      throw new AccessDeniedError(
        `Granter ${granterId} does not hold an active grant for ` +
        `funcionalidade=${funcionalidadeId} / acesso=${acessoId} and cannot delegate it.`
      );
    }

    if (existingGrant) {
      throw new AlreadyGrantedError(
        `User ${targetUserId} already has an active grant for ` +
        `funcionalidade=${funcionalidadeId} / acesso=${acessoId}.`
      );
    }

    return prisma.usuarioFuncionalidadeAcesso.create({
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
  static async revokeUserAccess(input: RevokeUserAccessInput): Promise<boolean> {
    const { revokerId, targetUserId, funcionalidadeId, acessoId } = input;

    const [activeGrant, revokerGrant] = await Promise.all([
      findActiveUserGrant(targetUserId, funcionalidadeId, acessoId),
      findActiveUserGrant(revokerId, funcionalidadeId, acessoId),
    ]);

    if (!activeGrant) return false;

    const isOriginalGranter = activeGrant.granted_by === revokerId;
    const revokerHoldsPermission = revokerGrant !== null;

    if (!isOriginalGranter && !revokerHoldsPermission) {
      throw new AccessDeniedError(
        `Revoker ${revokerId} is neither the original granter nor holds ` +
        `funcionalidade=${funcionalidadeId} / acesso=${acessoId} and cannot revoke it.`
      );
    }

    await prisma.usuarioFuncionalidadeAcesso.update({
      where: { id: activeGrant.id },
      data: { deleted_at: new Date(), deleted_by: revokerId },
    });

    return true;
  }

  /**
   * Check whether a user has an active grant for a funcionalidade+acesso pair.
   */
  static async userHasAccess(
    usuarioId: string,
    funcionalidadeId: string,
    acessoId: string
  ): Promise<boolean> {
    return (await findActiveUserGrant(usuarioId, funcionalidadeId, acessoId)) !== null;
  }

  /**
   * Return all active grants for a user, including funcionalidade and acesso names.
   */
  static async getUserGrants(usuarioId: string) {
    return prisma.usuarioFuncionalidadeAcesso.findMany({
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
  static async getUserGrantHistory(usuarioId: string) {
    return prisma.usuarioFuncionalidadeAcesso.findMany({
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
  static async grantGrupoAccess(input: GrantGrupoAccessInput) {
    const { granterId, grupoId, targetUserId, funcionalidadeId, acessoId } = input;

    const [granterGrant, existingGrant] = await Promise.all([
      findActiveUserGrant(granterId, funcionalidadeId, acessoId),
      findActiveGrupoGrant(grupoId, targetUserId, funcionalidadeId, acessoId),
    ]);

    if (!granterGrant) {
      throw new AccessDeniedError(
        `Granter ${granterId} does not hold an active user-level grant for ` +
        `funcionalidade=${funcionalidadeId} / acesso=${acessoId} and cannot delegate it.`
      );
    }

    if (existingGrant) {
      throw new AlreadyGrantedError(
        `User ${targetUserId} already has an active grant in grupo=${grupoId} for ` +
        `funcionalidade=${funcionalidadeId} / acesso=${acessoId}.`
      );
    }

    return prisma.grupoUsuarioFuncionalidadeAcesso.create({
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
  static async revokeGrupoAccess(input: RevokeGrupoAccessInput): Promise<boolean> {
    const { revokerId, grupoId, targetUserId, funcionalidadeId, acessoId } = input;

    const [activeGrant, revokerGrant] = await Promise.all([
      findActiveGrupoGrant(grupoId, targetUserId, funcionalidadeId, acessoId),
      findActiveUserGrant(revokerId, funcionalidadeId, acessoId),
    ]);

    if (!activeGrant) return false;

    const isOriginalGranter = activeGrant.granted_by === revokerId;
    const revokerHoldsPermission = revokerGrant !== null;

    if (!isOriginalGranter && !revokerHoldsPermission) {
      throw new AccessDeniedError(
        `Revoker ${revokerId} is neither the original granter nor holds ` +
        `funcionalidade=${funcionalidadeId} / acesso=${acessoId} and cannot revoke this group grant.`
      );
    }

    await prisma.grupoUsuarioFuncionalidadeAcesso.update({
      where: { id: activeGrant.id },
      data: { deleted_at: new Date(), deleted_by: revokerId },
    });

    return true;
  }

  /**
   * Check whether a user has an active grant inside a grupo for a funcionalidade+acesso pair.
   */
  static async userHasGrupoAccess(
    grupoId: string,
    usuarioId: string,
    funcionalidadeId: string,
    acessoId: string
  ): Promise<boolean> {
    return (
      (await findActiveGrupoGrant(grupoId, usuarioId, funcionalidadeId, acessoId)) !== null
    );
  }

  /**
   * Return all active grants for a user inside a grupo.
   */
  static async getGrupoUserGrants(grupoId: string, usuarioId: string) {
    return prisma.grupoUsuarioFuncionalidadeAcesso.findMany({
      where: { grupo_id: grupoId, usuario_id: usuarioId, deleted_at: null },
      include: { funcionalidade: true, acesso: true },
      orderBy: { granted_at: 'desc' },
    });
  }

  /**
   * Return all active grants for every user in a grupo.
   */
  static async getGrupoGrants(grupoId: string) {
    return prisma.grupoUsuarioFuncionalidadeAcesso.findMany({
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
  static async cascadeRevokeUserGrants(
    revokedUserId: string,
    funcionalidadeId: string,
    acessoId: string
  ): Promise<number> {
    const now = new Date();

    const result = await prisma.usuarioFuncionalidadeAcesso.updateMany({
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
  static async cascadeRevokeGrupoGrants(
    revokedUserId: string,
    funcionalidadeId: string,
    acessoId: string
  ): Promise<number> {
    const now = new Date();

    const result = await prisma.grupoUsuarioFuncionalidadeAcesso.updateMany({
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

export default AccessGrantService;
