import { describe, it, expect, beforeAll, afterAll } from '@jest/globals';
import { prisma } from '../../src/prismaClient';
import AccessGrantService, {
  AccessDeniedError,
  AlreadyGrantedError,
} from '../../src/services/accessGrantService';

// ─── Fixtures ─────────────────────────────────────────────────────────────────

let adminId: string;
let userId: string;
let targetId: string;
let grupoId: string;
let funcId: string;
let acessoId: string;

beforeAll(async () => {
  const ts = Date.now();

  const [admin, user, target] = await Promise.all([
    prisma.usuario.create({ data: { email: `ag-admin-${ts}@test.com` } }),
    prisma.usuario.create({ data: { email: `ag-user-${ts}@test.com` } }),
    prisma.usuario.create({ data: { email: `ag-target-${ts}@test.com` } }),
  ]);
  adminId = admin.id;
  userId  = user.id;
  targetId = target.id;

  const grupo = await prisma.grupo.create({
    data: { created_by: adminId },
  });
  grupoId = grupo.id;

  const [func, acesso] = await Promise.all([
    prisma.funcionalidade.create({ data: { funcionalidade: `test-func-${ts}` } }),
    prisma.acesso.create({ data: { acesso: `test-acesso-${ts}` } }),
  ]);
  funcId   = func.id;
  acessoId = acesso.id;

  // Give admin the permission so it can act as a granter in all tests
  await prisma.usuarioFuncionalidadeAcesso.create({
    data: {
      usuario_id: adminId,
      funcionalidade_id: funcId,
      acesso_id: acessoId,
      granted_by: adminId,
    },
  });
});

afterAll(async () => {
  await prisma.grupoUsuarioFuncionalidadeAcesso.deleteMany({
    where: { grupo_id: grupoId },
  });
  await prisma.usuarioFuncionalidadeAcesso.deleteMany({
    where: { usuario_id: { in: [adminId, userId, targetId] } },
  });
  await prisma.grupo.deleteMany({ where: { id: grupoId } });
  await prisma.funcionalidade.deleteMany({ where: { id: funcId } });
  await prisma.acesso.deleteMany({ where: { id: acessoId } });
  await prisma.usuario.deleteMany({ where: { id: { in: [adminId, userId, targetId] } } });
});

// ─── User-level grants ────────────────────────────────────────────────────────

describe('AccessGrantService — user grants', () => {
  describe('grantUserAccess', () => {
    it('grants successfully when granter holds the permission', async () => {
      const grant = await AccessGrantService.grantUserAccess({
        granterId: adminId,
        targetUserId: userId,
        funcionalidadeId: funcId,
        acessoId,
      });

      expect(grant.usuario_id).toBe(userId);
      expect(grant.granted_by).toBe(adminId);
      expect(grant.deleted_at).toBeNull();
    });

    it('throws AlreadyGrantedError when target already has an active grant', async () => {
      await expect(
        AccessGrantService.grantUserAccess({
          granterId: adminId,
          targetUserId: userId,
          funcionalidadeId: funcId,
          acessoId,
        })
      ).rejects.toThrow(AlreadyGrantedError);
    });

    it('throws AccessDeniedError when granter does not hold the permission', async () => {
      await expect(
        AccessGrantService.grantUserAccess({
          granterId: targetId,   // targetId has no grant
          targetUserId: userId,
          funcionalidadeId: funcId,
          acessoId,
        })
      ).rejects.toThrow(AccessDeniedError);
    });
  });

  describe('userHasAccess', () => {
    it('returns true for a user with an active grant', async () => {
      expect(
        await AccessGrantService.userHasAccess(userId, funcId, acessoId)
      ).toBe(true);
    });

    it('returns false for a user with no grant', async () => {
      expect(
        await AccessGrantService.userHasAccess(targetId, funcId, acessoId)
      ).toBe(false);
    });
  });

  describe('getUserGrants', () => {
    it('returns active grants with funcionalidade and acesso details', async () => {
      const grants = await AccessGrantService.getUserGrants(userId);
      expect(grants.length).toBeGreaterThanOrEqual(1);
      expect(grants[0]).toHaveProperty('funcionalidade');
      expect(grants[0]).toHaveProperty('acesso');
      expect(grants[0].deleted_at).toBeNull();
    });
  });

  describe('revokeUserAccess', () => {
    it('throws AccessDeniedError when revoker holds neither the original grant nor the permission', async () => {
      await expect(
        AccessGrantService.revokeUserAccess({
          revokerId: targetId,   // holds nothing
          targetUserId: userId,
          funcionalidadeId: funcId,
          acessoId,
        })
      ).rejects.toThrow(AccessDeniedError);
    });

    it('revokes successfully when revoker is the original granter', async () => {
      const result = await AccessGrantService.revokeUserAccess({
        revokerId: adminId,
        targetUserId: userId,
        funcionalidadeId: funcId,
        acessoId,
      });

      expect(result).toBe(true);
      expect(
        await AccessGrantService.userHasAccess(userId, funcId, acessoId)
      ).toBe(false);
    });

    it('returns false when no active grant exists', async () => {
      const result = await AccessGrantService.revokeUserAccess({
        revokerId: adminId,
        targetUserId: userId,
        funcionalidadeId: funcId,
        acessoId,
      });
      expect(result).toBe(false);
    });
  });

  describe('getUserGrantHistory', () => {
    it('returns revoked grants too', async () => {
      const history = await AccessGrantService.getUserGrantHistory(userId);
      const revoked = history.filter(g => g.deleted_at !== null);
      expect(revoked.length).toBeGreaterThanOrEqual(1);
    });
  });
});

// ─── Cascade revocation ───────────────────────────────────────────────────────

describe('AccessGrantService — cascade revocation', () => {
  it('revokes all downstream user grants delegated by a user', async () => {
    // admin → userId → targetId chain
    await AccessGrantService.grantUserAccess({
      granterId: adminId,
      targetUserId: userId,
      funcionalidadeId: funcId,
      acessoId,
    });
    await AccessGrantService.grantUserAccess({
      granterId: userId,
      targetUserId: targetId,
      funcionalidadeId: funcId,
      acessoId,
    });

    // Now revoke userId's grants cascading (simulate userId losing the permission)
    const count = await AccessGrantService.cascadeRevokeUserGrants(userId, funcId, acessoId);
    expect(count).toBeGreaterThanOrEqual(1);

    // targetId should have lost their grant
    expect(
      await AccessGrantService.userHasAccess(targetId, funcId, acessoId)
    ).toBe(false);

    // Clean up userId's own grant too
    await AccessGrantService.revokeUserAccess({
      revokerId: adminId,
      targetUserId: userId,
      funcionalidadeId: funcId,
      acessoId,
    });
  });
});

// ─── Grupo-level grants ───────────────────────────────────────────────────────

describe('AccessGrantService — grupo grants', () => {
  beforeAll(async () => {
    // Re-grant userId at user level so it can act as a granter in grupo tests
    await AccessGrantService.grantUserAccess({
      granterId: adminId,
      targetUserId: userId,
      funcionalidadeId: funcId,
      acessoId,
    });
  });

  afterAll(async () => {
    await AccessGrantService.revokeUserAccess({
      revokerId: adminId,
      targetUserId: userId,
      funcionalidadeId: funcId,
      acessoId,
    });
  });

  describe('grantGrupoAccess', () => {
    it('grants successfully when granter holds user-level permission', async () => {
      const grant = await AccessGrantService.grantGrupoAccess({
        granterId: userId,
        grupoId,
        targetUserId: targetId,
        funcionalidadeId: funcId,
        acessoId,
      });

      expect(grant.grupo_id).toBe(grupoId);
      expect(grant.usuario_id).toBe(targetId);
      expect(grant.granted_by).toBe(userId);
      expect(grant.deleted_at).toBeNull();
    });

    it('throws AlreadyGrantedError for a duplicate active grupo grant', async () => {
      await expect(
        AccessGrantService.grantGrupoAccess({
          granterId: userId,
          grupoId,
          targetUserId: targetId,
          funcionalidadeId: funcId,
          acessoId,
        })
      ).rejects.toThrow(AlreadyGrantedError);
    });

    it('throws AccessDeniedError when granter has no user-level permission', async () => {
      await expect(
        AccessGrantService.grantGrupoAccess({
          granterId: targetId,   // targetId has no user-level grant
          grupoId,
          targetUserId: adminId,
          funcionalidadeId: funcId,
          acessoId,
        })
      ).rejects.toThrow(AccessDeniedError);
    });
  });

  describe('userHasGrupoAccess', () => {
    it('returns true for an active grupo grant', async () => {
      expect(
        await AccessGrantService.userHasGrupoAccess(grupoId, targetId, funcId, acessoId)
      ).toBe(true);
    });

    it('returns false for a user with no grupo grant', async () => {
      expect(
        await AccessGrantService.userHasGrupoAccess(grupoId, adminId, funcId, acessoId)
      ).toBe(false);
    });
  });

  describe('getGrupoUserGrants and getGrupoGrants', () => {
    it('getGrupoUserGrants returns active grants for a user in a grupo', async () => {
      const grants = await AccessGrantService.getGrupoUserGrants(grupoId, targetId);
      expect(grants.length).toBeGreaterThanOrEqual(1);
      expect(grants[0].deleted_at).toBeNull();
    });

    it('getGrupoGrants returns all active grants in a grupo with user info', async () => {
      const grants = await AccessGrantService.getGrupoGrants(grupoId);
      expect(grants.length).toBeGreaterThanOrEqual(1);
      expect(grants[0]).toHaveProperty('usuario');
    });
  });

  describe('revokeGrupoAccess', () => {
    it('throws AccessDeniedError when revoker has no authority', async () => {
      await expect(
        AccessGrantService.revokeGrupoAccess({
          revokerId: targetId,   // holds no user-level grant and is not original granter
          grupoId,
          targetUserId: targetId,
          funcionalidadeId: funcId,
          acessoId,
        })
      ).rejects.toThrow(AccessDeniedError);
    });

    it('revokes successfully when revoker holds user-level permission', async () => {
      const result = await AccessGrantService.revokeGrupoAccess({
        revokerId: userId,
        grupoId,
        targetUserId: targetId,
        funcionalidadeId: funcId,
        acessoId,
      });

      expect(result).toBe(true);
      expect(
        await AccessGrantService.userHasGrupoAccess(grupoId, targetId, funcId, acessoId)
      ).toBe(false);
    });

    it('returns false when no active grupo grant exists', async () => {
      const result = await AccessGrantService.revokeGrupoAccess({
        revokerId: userId,
        grupoId,
        targetUserId: targetId,
        funcionalidadeId: funcId,
        acessoId,
      });
      expect(result).toBe(false);
    });
  });

  describe('cascadeRevokeGrupoGrants', () => {
    it('revokes all grupo grants delegated by a user', async () => {
      await AccessGrantService.grantGrupoAccess({
        granterId: userId,
        grupoId,
        targetUserId: targetId,
        funcionalidadeId: funcId,
        acessoId,
      });

      const count = await AccessGrantService.cascadeRevokeGrupoGrants(userId, funcId, acessoId);
      expect(count).toBeGreaterThanOrEqual(1);

      expect(
        await AccessGrantService.userHasGrupoAccess(grupoId, targetId, funcId, acessoId)
      ).toBe(false);
    });
  });
});
