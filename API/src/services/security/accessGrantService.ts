import { prisma } from '../../prismaClient';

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

/**
 * Matriz de concessão da PLATAFORMA — o espelho da GRUPO_GRANT_MATRIX
 * (grupoMemberService). As tabelas `funcionalidade` e `acesso` são catálogos
 * únicos, compartilhados pelos dois escopos; quem decide o que pode ser
 * concedido ONDE é a matriz de cada lado. Aqui só administração do site, e
 * só os níveis que alguma rota realmente checa (`requireGrant`,
 * requireSecurityRead/requireAdmin): `aprovar` e `entregar` são de grupo.
 */
export const PLATAFORMA_GRANT_MATRIX: Readonly<Record<string, readonly string[]>> = {
  seguranca:        ['visualizar', 'gerenciar'],
  moderacao:        ['gerenciar'],
  compliance:       ['gerenciar'],
  // 2026-11-23: conferir os comprovantes das mensalidades, preços e cortesias.
  mensalidades:     ['gerenciar'],
};
export const PLATAFORMA_FUNCIONALIDADES = Object.keys(PLATAFORMA_GRANT_MATRIX) as readonly string[];

/** Funcionalidades de GRUPO — nunca como grant de plataforma (lista espelho da GRUPO_GRANT_MATRIX). */
const FUNCIONALIDADES_DE_GRUPO: ReadonlySet<string> = new Set([
  'producao', 'pessoas', 'produtos', 'financeiro', 'perfil',
  'entrega_local', 'entrega_correios', 'entrega_retirada', 'compras',
]);

export class ForaDoEscopoError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ForaDoEscopoError';
  }
}

/**
 * Recusa o que não é permissão de plataforma. Funcionalidade desconhecida do
 * catálogo (ex.: as `test-func-*` das suítes) passa — a régua vale para o
 * que o site conhece, não para o que ainda não existe.
 */
export function assertGrantableNaPlataforma(funcionalidadeNome: string, acessoNome: string): void {
  if (FUNCIONALIDADES_DE_GRUPO.has(funcionalidadeNome)) {
    throw new ForaDoEscopoError(
      `"${funcionalidadeNome}" é uma permissão de GRUPO — concede-se pelo quadro de membros do grupo, não aqui. `
      + `Permissões de plataforma: ${PLATAFORMA_FUNCIONALIDADES.join(', ')}.`,
    );
  }
  const niveis = PLATAFORMA_GRANT_MATRIX[funcionalidadeNome];
  if (niveis && !niveis.includes(acessoNome)) {
    throw new ForaDoEscopoError(
      `"${funcionalidadeNome} / ${acessoNome}" não existe na plataforma. Para "${funcionalidadeNome}" os níveis possíveis são: ${niveis.join(', ')}.`,
    );
  }
}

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

export class ProtectedPermissionError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ProtectedPermissionError';
  }
}

// ─── Root permission ──────────────────────────────────────────────────────────
// The "seguranca / gerenciar" permission is the bootstrap root. It can only be
// assigned out-of-band (seed / create-admin script). Holders bypass the
// ceiling check so they can delegate any other permission freely, but
// "seguranca / gerenciar" itself is never grantable or revokable through this service.

async function getRootPermission(): Promise<{ funcionalidadeId: string; acessoId: string } | null> {
  const [f, a] = await Promise.all([
    prisma.funcionalidade.findFirst({ where: { funcionalidade: 'seguranca' }, select: { id: true } }),
    prisma.acesso.findFirst({ where: { acesso: 'gerenciar' }, select: { id: true } }),
  ]);
  if (!f || !a) return null;
  return { funcionalidadeId: f.id, acessoId: a.id };
}

/** Returns true when the user holds an active seguranca/gerenciar grant. */
async function isRootAdmin(userId: string): Promise<boolean> {
  const root = await getRootPermission();
  if (!root) return false;
  return (await findActiveUserGrant(userId, root.funcionalidadeId, root.acessoId)) !== null;
}

/** Throws ProtectedPermissionError when the requested pair is seguranca/gerenciar. */
async function assertNotRootPermission(funcionalidadeId: string, acessoId: string): Promise<void> {
  const root = await getRootPermission();
  if (root && root.funcionalidadeId === funcionalidadeId && root.acessoId === acessoId) {
    throw new ProtectedPermissionError(
      'A permissão "seguranca / gerenciar" é reservada e não pode ser concedida ou revogada por este meio.'
    );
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

    // Protect the root permission from being granted through this endpoint.
    await assertNotRootPermission(funcionalidadeId, acessoId);

    const [granterIsRoot, existingGrant, funcionalidade, acesso, targetUser] = await Promise.all([
      isRootAdmin(granterId),
      findActiveUserGrant(targetUserId, funcionalidadeId, acessoId),
      prisma.funcionalidade.findUnique({ where: { id: funcionalidadeId }, select: { funcionalidade: true } }),
      prisma.acesso.findUnique({ where: { id: acessoId }, select: { acesso: true } }),
      prisma.usuario.findUnique({ where: { id: targetUserId }, select: { email: true, usuario_nomes: { orderBy: { timestamp: 'desc' }, take: 1, select: { nome: true } } } }),
    ]);

    const funcNome   = funcionalidade?.funcionalidade ?? funcionalidadeId;
    const acessoNome = acesso?.acesso ?? acessoId;
    const targetNome = targetUser?.usuario_nomes[0]?.nome ?? targetUser?.email ?? targetUserId;

    // Escopo: só permissão de plataforma sai daqui (grupo tem o quadro de membros).
    assertGrantableNaPlataforma(funcNome, acessoNome);

    // Root admins bypass the ceiling check; everyone else must hold the permission.
    if (!granterIsRoot) {
      const granterGrant = await findActiveUserGrant(granterId, funcionalidadeId, acessoId);
      if (!granterGrant) {
        throw new AccessDeniedError(
          `Você não possui a permissão "${funcNome} / ${acessoNome}" e não pode concedê-la.`
        );
      }
    }

    if (existingGrant) {
      throw new AlreadyGrantedError(
        `${targetNome} já possui a permissão "${funcNome} / ${acessoNome}" ativa.`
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

    // Protect the root permission from being revoked through this endpoint.
    await assertNotRootPermission(funcionalidadeId, acessoId);

    const [activeGrant, revokerIsRoot, funcionalidade, acesso] = await Promise.all([
      findActiveUserGrant(targetUserId, funcionalidadeId, acessoId),
      isRootAdmin(revokerId),
      prisma.funcionalidade.findUnique({ where: { id: funcionalidadeId }, select: { funcionalidade: true } }),
      prisma.acesso.findUnique({ where: { id: acessoId }, select: { acesso: true } }),
    ]);

    if (!activeGrant) return false;

    const isOriginalGranter      = activeGrant.granted_by === revokerId;
    const revokerHoldsPermission = revokerIsRoot || (await findActiveUserGrant(revokerId, funcionalidadeId, acessoId)) !== null;

    if (!isOriginalGranter && !revokerHoldsPermission) {
      const funcNome   = funcionalidade?.funcionalidade ?? funcionalidadeId;
      const acessoNome = acesso?.acesso ?? acessoId;
      throw new AccessDeniedError(
        `Você não é o concedente original nem possui a permissão "${funcNome} / ${acessoNome}" e não pode revogá-la.`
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
   * True when the user holds the reserved seguranca/gerenciar (root) grant.
   * Used to refuse destructive operator actions that target another operator.
   */
  static async userHasRootPermission(usuarioId: string): Promise<boolean> {
    return isRootAdmin(usuarioId);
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

    await assertNotRootPermission(funcionalidadeId, acessoId);

    const [granterIsRoot, existingGrant, funcionalidade, acesso, targetUser] = await Promise.all([
      isRootAdmin(granterId),
      findActiveGrupoGrant(grupoId, targetUserId, funcionalidadeId, acessoId),
      prisma.funcionalidade.findUnique({ where: { id: funcionalidadeId }, select: { funcionalidade: true } }),
      prisma.acesso.findUnique({ where: { id: acessoId }, select: { acesso: true } }),
      prisma.usuario.findUnique({ where: { id: targetUserId }, select: { email: true, usuario_nomes: { orderBy: { timestamp: 'desc' }, take: 1, select: { nome: true } } } }),
    ]);

    const funcNome   = funcionalidade?.funcionalidade ?? funcionalidadeId;
    const acessoNome = acesso?.acesso ?? acessoId;
    const targetNome = targetUser?.usuario_nomes[0]?.nome ?? targetUser?.email ?? targetUserId;

    if (!granterIsRoot) {
      const granterGrant = await findActiveUserGrant(granterId, funcionalidadeId, acessoId);
      if (!granterGrant) {
        throw new AccessDeniedError(
          `Você não possui a permissão "${funcNome} / ${acessoNome}" e não pode concedê-la ao grupo.`
        );
      }
    }

    if (existingGrant) {
      throw new AlreadyGrantedError(
        `${targetNome} já possui a permissão "${funcNome} / ${acessoNome}" ativa neste grupo.`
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

    await assertNotRootPermission(funcionalidadeId, acessoId);

    const [activeGrant, revokerIsRoot] = await Promise.all([
      findActiveGrupoGrant(grupoId, targetUserId, funcionalidadeId, acessoId),
      isRootAdmin(revokerId),
    ]);

    if (!activeGrant) return false;

    const isOriginalGranter      = activeGrant.granted_by === revokerId;
    const revokerHoldsPermission = revokerIsRoot || (await findActiveUserGrant(revokerId, funcionalidadeId, acessoId)) !== null;

    if (!isOriginalGranter && !revokerHoldsPermission) {
      const [funcionalidade, acesso] = await Promise.all([
        prisma.funcionalidade.findUnique({ where: { id: funcionalidadeId }, select: { funcionalidade: true } }),
        prisma.acesso.findUnique({ where: { id: acessoId }, select: { acesso: true } }),
      ]);
      const funcNome   = funcionalidade?.funcionalidade ?? funcionalidadeId;
      const acessoNome = acesso?.acesso ?? acessoId;
      throw new AccessDeniedError(
        `Você não é o concedente original nem possui a permissão "${funcNome} / ${acessoNome}" e não pode revogá-la do grupo.`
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
