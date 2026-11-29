import { describe, it, expect, beforeAll, afterAll } from '@jest/globals';
import request from 'supertest';
import { app } from '../test-app';
import { prisma } from '../../src/prismaClient';
import { TestSetup } from '../setup';
import AccessGrantService, {
  AccessDeniedError,
  AlreadyGrantedError,
  ProtectedPermissionError,
} from '../../src/services/security/accessGrantService';
import { SecureSessionService } from '../../src/services/auth/sessionServiceSecure';

// x-device-info header that matches TestSetup.TEST_DEVICE so fingerprint validation passes.
const TEST_DEVICE_INFO = JSON.stringify({
  user_agent:          TestSetup.TEST_DEVICE.userAgent,
  device_type:         TestSetup.TEST_DEVICE.deviceType,
  screen_resolution:   TestSetup.TEST_DEVICE.screenResolution,
  screen_color_depth:  TestSetup.TEST_DEVICE.screenColorDepth,
  pixel_ratio:         TestSetup.TEST_DEVICE.pixelRatio,
});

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
  await prisma.adminActionLog.deleteMany({ where: { admin_id: { in: [adminId, userId, targetId] } } });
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

// ─── Protected permission (seguranca / gerenciar) ────────────────────────────────────

describe('AccessGrantService — protected permission', () => {
  let rootFuncId: string;
  let rootAcessoId: string;
  let rootUserId: string;
  let plainUserId: string;

  beforeAll(async () => {
    const ts = Date.now();

    // Resolve the real 'seguranca' funcionalidade and 'gerenciar' acesso from the seed.
    // These must exist in the DB — the seed script sets them up.
    const [funcRow, acessoRow] = await Promise.all([
      prisma.funcionalidade.findUnique({ where: { funcionalidade: 'seguranca' } }),
      prisma.acesso.findUnique({ where: { acesso: 'gerenciar' } }),
    ]);
    expect(funcRow).not.toBeNull();
    expect(acessoRow).not.toBeNull();
    rootFuncId   = funcRow!.id;
    rootAcessoId = acessoRow!.id;

    const [root, plain] = await Promise.all([
      prisma.usuario.create({ data: { email: `ag-root-${ts}@test.com` } }),
      prisma.usuario.create({ data: { email: `ag-plain-${ts}@test.com` } }),
    ]);
    rootUserId  = root.id;
    plainUserId = plain.id;

    // Seed root user with seguranca/gerenciar directly (simulating the bootstrap script).
    await prisma.usuarioFuncionalidadeAcesso.create({
      data: {
        usuario_id:        rootUserId,
        funcionalidade_id: rootFuncId,
        acesso_id:         rootAcessoId,
        granted_by:        rootUserId,
      },
    });
  });

  afterAll(async () => {
    await prisma.usuarioFuncionalidadeAcesso.deleteMany({
      where: { usuario_id: { in: [rootUserId, plainUserId] } },
    });
    await prisma.adminActionLog.deleteMany({ where: { admin_id: { in: [rootUserId, plainUserId] } } });
    await prisma.usuario.deleteMany({ where: { id: { in: [rootUserId, plainUserId] } } });
  });

  it('throws ProtectedPermissionError when trying to grant seguranca/gerenciar', async () => {
    await expect(
      AccessGrantService.grantUserAccess({
        granterId:        rootUserId,
        targetUserId:     plainUserId,
        funcionalidadeId: rootFuncId,
        acessoId:         rootAcessoId,
      })
    ).rejects.toThrow(ProtectedPermissionError);
  });

  it('throws ProtectedPermissionError when trying to revoke seguranca/gerenciar', async () => {
    await expect(
      AccessGrantService.revokeUserAccess({
        revokerId:        rootUserId,
        targetUserId:     rootUserId,
        funcionalidadeId: rootFuncId,
        acessoId:         rootAcessoId,
      })
    ).rejects.toThrow(ProtectedPermissionError);
  });

  it('root admin can grant a non-protected permission without holding it', async () => {
    const ts = Date.now();
    const [func, acesso] = await Promise.all([
      prisma.funcionalidade.create({ data: { funcionalidade: `prot-func-${ts}` } }),
      prisma.acesso.create({ data: { acesso: `prot-acesso-${ts}` } }),
    ]);

    try {
      // rootUserId does NOT hold prot-func / prot-acesso — but is root admin.
      const grant = await AccessGrantService.grantUserAccess({
        granterId:        rootUserId,
        targetUserId:     plainUserId,
        funcionalidadeId: func.id,
        acessoId:         acesso.id,
      });
      expect(grant.usuario_id).toBe(plainUserId);
      expect(grant.deleted_at).toBeNull();
    } finally {
      await prisma.usuarioFuncionalidadeAcesso.deleteMany({
        where: { usuario_id: plainUserId, funcionalidade_id: func.id, acesso_id: acesso.id },
      });
      await prisma.funcionalidade.delete({ where: { id: func.id } });
      await prisma.acesso.delete({ where: { id: acesso.id } });
    }
  });

  it('non-root user cannot grant a permission they do not hold', async () => {
    const ts = Date.now();
    const [func, acesso] = await Promise.all([
      prisma.funcionalidade.create({ data: { funcionalidade: `noroot-func-${ts}` } }),
      prisma.acesso.create({ data: { acesso: `noroot-acesso-${ts}` } }),
    ]);

    try {
      await expect(
        AccessGrantService.grantUserAccess({
          granterId:        plainUserId,   // no grants at all
          targetUserId:     rootUserId,
          funcionalidadeId: func.id,
          acessoId:         acesso.id,
        })
      ).rejects.toThrow(AccessDeniedError);
    } finally {
      await prisma.funcionalidade.delete({ where: { id: func.id } });
      await prisma.acesso.delete({ where: { id: acesso.id } });
    }
  });
});

// ─── Admin session endpoints ──────────────────────────────────────────────────

describe('Admin session management endpoints', () => {
  let adminUserId:    string;
  let targetUserId:   string;
  let adminToken:     string;
  let targetSessionId: string;

  beforeAll(async () => {
    const ts = Date.now();

    // Resolve 'seguranca' funcionalidade + 'gerenciar' acesso from seed.
    const [funcRow, acessoRow] = await Promise.all([
      prisma.funcionalidade.findUnique({ where: { funcionalidade: 'seguranca' } }),
      prisma.acesso.findUnique({ where: { acesso: 'gerenciar' } }),
    ]);
    expect(funcRow).not.toBeNull();
    expect(acessoRow).not.toBeNull();

    const [admin, target] = await Promise.all([
      prisma.usuario.create({ data: { email: `sess-admin-${ts}@test.com`, email_validado: true } }),
      prisma.usuario.create({ data: { email: `sess-target-${ts}@test.com`, email_validado: true } }),
    ]);
    adminUserId  = admin.id;
    targetUserId = target.id;

    // Grant seguranca/gerenciar to adminUserId directly (bootstrap pattern).
    await prisma.usuarioFuncionalidadeAcesso.create({
      data: {
        usuario_id:        adminUserId,
        funcionalidade_id: funcRow!.id,
        acesso_id:         acessoRow!.id,
        granted_by:        adminUserId,
      },
    });

    // Create sessions using the test device so fingerprint validation passes.
    adminToken      = await TestSetup.createTestSession(adminUserId);
    const { sessionId } = await SecureSessionService.createSession(targetUserId, TestSetup.TEST_DEVICE as any);
    targetSessionId = sessionId;
  });

  afterAll(async () => {
    await prisma.sessaoDetail.deleteMany({ where: { usuario_id: { in: [adminUserId, targetUserId] } } });
    await prisma.sessao.deleteMany({ where: { usuario_id: { in: [adminUserId, targetUserId] } } });
    await prisma.usuarioFuncionalidadeAcesso.deleteMany({
      where: { usuario_id: adminUserId },
    });
    await prisma.adminActionLog.deleteMany({ where: { admin_id: { in: [adminUserId, targetUserId] } } });
    await prisma.usuario.deleteMany({ where: { id: { in: [adminUserId, targetUserId] } } });
  });

  // ── GET /admin/access/sessions ───────────────────────────────────────────

  describe('GET /admin/access/sessions', () => {
    it('returns 401 without a token', async () => {
      await request(app).get('/admin/access/sessions').expect(401);
    });

    it('returns the list of active sessions for an admin', async () => {
      const res = await request(app)
        .get('/admin/access/sessions')
        .set('Authorization', `Bearer ${adminToken}`)
        .set('x-device-info', TEST_DEVICE_INFO)
        .expect(200);

      expect(Array.isArray(res.body)).toBe(true);
      const found = (res.body as any[]).find((s: any) => s.id === targetSessionId);
      expect(found).toBeDefined();
      expect(found.email).toBeDefined();
      expect(found).toHaveProperty('device_detail_id');
      expect(found).toHaveProperty('ip_address');
      expect(found).toHaveProperty('created_at');
      expect(found).toHaveProperty('expires_at');
      expect(found).toHaveProperty('trusted_device');
    });

    it('does not include already-revoked sessions', async () => {
      const { sessionId: throwawayId } = await SecureSessionService.createSession(targetUserId, TestSetup.TEST_DEVICE as any);
      await SecureSessionService.adminRevokeSession(throwawayId, adminUserId);

      const res = await request(app)
        .get('/admin/access/sessions')
        .set('Authorization', `Bearer ${adminToken}`)
        .set('x-device-info', TEST_DEVICE_INFO)
        .expect(200);

      const found = (res.body as any[]).find((s: any) => s.id === throwawayId);
      expect(found).toBeUndefined();
    });
  });

  // ── DELETE /admin/access/sessions/:sessionId ─────────────────────────────

  describe('DELETE /admin/access/sessions/:sessionId', () => {
    it('returns 401 without a token', async () => {
      await request(app)
        .delete(`/admin/access/sessions/${targetSessionId}`)
        .expect(401);
    });

    it('returns 404 for a non-existent session id', async () => {
      const fakeId = '00000000-0000-0000-0000-000000000000';
      await request(app)
        .delete(`/admin/access/sessions/${fakeId}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .set('x-device-info', TEST_DEVICE_INFO)
        .expect(404);
    });

    it('revokes the target session and removes it from the active list', async () => {
      const res = await request(app)
        .delete(`/admin/access/sessions/${targetSessionId}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .set('x-device-info', TEST_DEVICE_INFO)
        .expect(200);

      expect(res.body.sessionId).toBe(targetSessionId);

      const sessao = await prisma.sessao.findUnique({ where: { id: targetSessionId } });
      expect(sessao!.revoked).toBe(true);
      expect(sessao!.revoked_by).toBe(adminUserId);
      expect(sessao!.revoked_at).not.toBeNull();

      const listRes = await request(app)
        .get('/admin/access/sessions')
        .set('Authorization', `Bearer ${adminToken}`)
        .set('x-device-info', TEST_DEVICE_INFO)
        .expect(200);
      const found = (listRes.body as any[]).find((s: any) => s.id === targetSessionId);
      expect(found).toBeUndefined();
    });

    it('returns 404 when trying to revoke an already-revoked session', async () => {
      await request(app)
        .delete(`/admin/access/sessions/${targetSessionId}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .set('x-device-info', TEST_DEVICE_INFO)
        .expect(404);
    });
  });
});

// ─── Admin device blacklist endpoints ────────────────────────────────────────

describe('Admin device blacklist endpoints', () => {
  let adminUserId:      string;
  let targetUserId:     string;
  let adminToken:       string;
  let deviceDetailId:   string;

  beforeAll(async () => {
    const ts = Date.now();

    const [funcRow, acessoRow] = await Promise.all([
      prisma.funcionalidade.findUnique({ where: { funcionalidade: 'seguranca' } }),
      prisma.acesso.findUnique({ where: { acesso: 'gerenciar' } }),
    ]);
    expect(funcRow).not.toBeNull();
    expect(acessoRow).not.toBeNull();

    const [admin, target] = await Promise.all([
      prisma.usuario.create({ data: { email: `bl-admin-${ts}@test.com`, email_validado: true } }),
      prisma.usuario.create({ data: { email: `bl-target-${ts}@test.com`, email_validado: true } }),
    ]);
    adminUserId  = admin.id;
    targetUserId = target.id;

    await prisma.usuarioFuncionalidadeAcesso.create({
      data: {
        usuario_id:        adminUserId,
        funcionalidade_id: funcRow!.id,
        acesso_id:         acessoRow!.id,
        granted_by:        adminUserId,
      },
    });

    adminToken = await TestSetup.createTestSession(adminUserId);

    // Create a session for the target so a device is attached — the blacklist
    // endpoints list devices that appear in active sessions.
    const { deviceDetailId: ddId } = await SecureSessionService.createSession(
      targetUserId,
      TestSetup.TEST_DEVICE as any,
    );
    deviceDetailId = ddId;
  });

  afterAll(async () => {
    await prisma.usuarioForbiddenDevice.deleteMany({ where: { usuario_id: targetUserId } });
    await prisma.sessaoDetail.deleteMany({ where: { usuario_id: { in: [adminUserId, targetUserId] } } });
    await prisma.sessao.deleteMany({ where: { usuario_id: { in: [adminUserId, targetUserId] } } });
    await prisma.usuarioFuncionalidadeAcesso.deleteMany({ where: { usuario_id: adminUserId } });
    await prisma.adminActionLog.deleteMany({ where: { admin_id: { in: [adminUserId, targetUserId] } } });
    await prisma.usuario.deleteMany({ where: { id: { in: [adminUserId, targetUserId] } } });
  });

  // ── GET /admin/access/devices ─────────────────────────────────────────────

  describe('GET /admin/access/devices', () => {
    it('returns 401 without a token', async () => {
      await request(app).get('/admin/access/devices').expect(401);
    });

    it('returns the device list with blacklisted=false initially', async () => {
      const res = await request(app)
        .get('/admin/access/devices')
        .set('Authorization', `Bearer ${adminToken}`)
        .set('x-device-info', TEST_DEVICE_INFO)
        .expect(200);

      expect(Array.isArray(res.body)).toBe(true);
      const device = (res.body as any[]).find(d => d.device_detail_id === deviceDetailId);
      expect(device).toBeDefined();
      expect(device.blacklisted).toBe(false);
      expect(device.blacklist_entry_id).toBeNull();
      expect(device).toHaveProperty('email');
      expect(device).toHaveProperty('user_agent');
    });
  });

  // ── POST /admin/access/blacklist-device ───────────────────────────────────

  describe('POST /admin/access/blacklist-device', () => {
    // D110 (2026-11-28): bloqueio feito à mão exige o motivo escrito.
    it('recusa sem motivo (ou com motivo curto demais) e não grava nada', async () => {
      const antes = await prisma.usuarioForbiddenDevice.count({ where: { usuario_id: targetUserId } });
      for (const reason of [undefined, '', '   ', 'ab']) {
        const res = await request(app)
          .post('/admin/access/blacklist-device')
          .set('Authorization', `Bearer ${adminToken}`)
          .set('x-device-info', TEST_DEVICE_INFO)
          .send({ usuarioId: targetUserId, deviceDetailId, reason })
          .expect(400);
        expect(res.body.code).toBe('MOTIVO_OBRIGATORIO');
      }
      expect(await prisma.usuarioForbiddenDevice.count({ where: { usuario_id: targetUserId } })).toBe(antes);
    });
    it('returns 401 without a token', async () => {
      await request(app)
        .post('/admin/access/blacklist-device')
        .send({ reason: 'motivo de teste', usuarioId: targetUserId, deviceDetailId })
        .expect(401);
    });

    it('returns 400 when required fields are missing', async () => {
      await request(app)
        .post('/admin/access/blacklist-device')
        .set('Authorization', `Bearer ${adminToken}`)
        .set('x-device-info', TEST_DEVICE_INFO)
        .send({ reason: 'motivo de teste', usuarioId: targetUserId }) // missing deviceDetailId
        .expect(400);
    });

    it('blacklists the device and returns 201', async () => {
      const res = await request(app)
        .post('/admin/access/blacklist-device')
        .set('Authorization', `Bearer ${adminToken}`)
        .set('x-device-info', TEST_DEVICE_INFO)
        .send({ reason: '  a dona avisou que perdeu o celular  ', usuarioId: targetUserId, deviceDetailId })
        .expect(201);

      expect(res.body.id).toBeDefined();
      expect(res.body.unforbidden).toBe(false);

      // Verify it's persisted
      const entry = await prisma.usuarioForbiddenDevice.findFirst({
        where: { usuario_id: targetUserId, device_detail_id: deviceDetailId, unforbidden: false },
      });
      expect(entry).not.toBeNull();
      // D110: o motivo escrito fica gravado na própria linha, com quem decidiu.
      expect(entry!.reason).toBe('Aparelho proibido nesta conta por uma pessoa da administração: a dona avisou que perdeu o celular');
      expect(entry!.detalhes).toMatchObject({ regra: 'decisao_manual', decidido_por: 'pessoa' });
      expect(entry!.forbidden_by).toBeTruthy();
    });

    it('returns 409 when the device is already blacklisted', async () => {
      await request(app)
        .post('/admin/access/blacklist-device')
        .set('Authorization', `Bearer ${adminToken}`)
        .set('x-device-info', TEST_DEVICE_INFO)
        .send({ reason: 'motivo de teste', usuarioId: targetUserId, deviceDetailId })
        .expect(409);
    });

    it('device list shows blacklisted=true after blacklisting', async () => {
      const res = await request(app)
        .get('/admin/access/devices')
        .set('Authorization', `Bearer ${adminToken}`)
        .set('x-device-info', TEST_DEVICE_INFO)
        .expect(200);

      const device = (res.body as any[]).find(d => d.device_detail_id === deviceDetailId);
      expect(device).toBeDefined();
      expect(device.blacklisted).toBe(true);
      expect(device.blacklist_entry_id).not.toBeNull();
    });

    it('a blacklisted device causes validateSession to reject and revoke', async () => {
      // The existing session for targetUserId (created in beforeAll) should now be
      // rejected because its device is blacklisted.
      const sessions = await prisma.sessao.findMany({
        where: { usuario_id: targetUserId, revoked: false, device_detail_id: deviceDetailId },
      });
      // There may be zero left if previous revocations already cleaned them up — that's fine.
      // Create a fresh one to assert the runtime rejection.
      const { sessionToken } = await SecureSessionService.createSession(
        targetUserId,
        TestSetup.TEST_DEVICE as any,
      );
      const result = await SecureSessionService.validateSession(
        sessionToken,
        TestSetup.TEST_DEVICE as any,
      );
      expect(result.valid).toBe(false);
      expect(result.requiresReauth).toBe(true);
    });

    it('blacklisting a trusted device revokes the trust record and sets untrusted_by/untrusted_at', async () => {
      // Clean up any existing blacklist entries first
      await prisma.usuarioForbiddenDevice.deleteMany({
        where: { usuario_id: targetUserId, device_detail_id: deviceDetailId },
      });

      // Create a trust record for this device
      const trustEntry = await prisma.usuarioTrustedDevice.create({
        data: { usuario_id: targetUserId, device_detail_id: deviceDetailId, trusted: true, trusted_by: adminUserId },
      });

      const res = await request(app)
        .post('/admin/access/blacklist-device')
        .set('Authorization', `Bearer ${adminToken}`)
        .set('x-device-info', TEST_DEVICE_INFO)
        .send({ reason: 'motivo de teste', usuarioId: targetUserId, deviceDetailId })
        .expect(201);

      expect(res.body.wasTrusted).toBe(true);

      // Trust record must now be revoked
      const updated = await prisma.usuarioTrustedDevice.findUnique({ where: { id: trustEntry.id } });
      expect(updated!.trusted).toBe(false);
      expect(updated!.untrusted_at).not.toBeNull();
      expect(updated!.untrusted_by).toBe(adminUserId);

      // Cleanup
      await prisma.usuarioTrustedDevice.deleteMany({ where: { id: trustEntry.id } });
      await prisma.usuarioForbiddenDevice.deleteMany({
        where: { usuario_id: targetUserId, device_detail_id: deviceDetailId },
      });
    });

    it('devices list includes is_trusted flag', async () => {
      // Ensure a blacklist entry exists so device shows up
      await prisma.usuarioForbiddenDevice.deleteMany({
        where: { usuario_id: targetUserId, device_detail_id: deviceDetailId },
      });
      await prisma.usuarioForbiddenDevice.create({
        data: { usuario_id: targetUserId, device_detail_id: deviceDetailId, forbidden_by: adminUserId, unforbidden: false },
      });
      await SecureSessionService.createSession(targetUserId, TestSetup.TEST_DEVICE as any);

      const res = await request(app)
        .get('/admin/access/devices')
        .set('Authorization', `Bearer ${adminToken}`)
        .set('x-device-info', TEST_DEVICE_INFO)
        .expect(200);

      const device = (res.body as any[]).find(d => d.device_detail_id === deviceDetailId);
      expect(device).toBeDefined();
      expect(device).toHaveProperty('is_trusted');
      expect(typeof device.is_trusted).toBe('boolean');
    });
  });

  // ── DELETE /admin/access/blacklist-device/:entryId ────────────────────────

  describe('DELETE /admin/access/blacklist-device/:entryId', () => {
    let entryId: string;

    beforeAll(async () => {
      const entry = await prisma.usuarioForbiddenDevice.findFirst({
        where: { usuario_id: targetUserId, device_detail_id: deviceDetailId, unforbidden: false },
      });
      expect(entry).not.toBeNull();
      entryId = entry!.id;
    });

    it('returns 401 without a token', async () => {
      await request(app)
        .delete(`/admin/access/blacklist-device/${entryId}`)
        .expect(401);
    });

    it('removes the device from the blacklist and returns 200', async () => {
      const res = await request(app)
        .delete(`/admin/access/blacklist-device/${entryId}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .set('x-device-info', TEST_DEVICE_INFO)
        .expect(200);

      expect(res.body.entryId).toBe(entryId);

      const entry = await prisma.usuarioForbiddenDevice.findUnique({ where: { id: entryId } });
      expect(entry!.unforbidden).toBe(true);
      expect(entry!.unforbidden_by).toBe(adminUserId);
    });

    it('returns 404 when trying to un-blacklist an already-removed entry', async () => {
      await request(app)
        .delete(`/admin/access/blacklist-device/${entryId}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .set('x-device-info', TEST_DEVICE_INFO)
        .expect(404);
    });

    it('device list shows blacklisted=false after removal', async () => {
      // Re-create a fresh session so the device still shows in the list
      await SecureSessionService.createSession(targetUserId, TestSetup.TEST_DEVICE as any);

      const res = await request(app)
        .get('/admin/access/devices')
        .set('Authorization', `Bearer ${adminToken}`)
        .set('x-device-info', TEST_DEVICE_INFO)
        .expect(200);

      const device = (res.body as any[]).find(d => d.device_detail_id === deviceDetailId);
      expect(device).toBeDefined();
      expect(device.blacklisted).toBe(false);
    });

    it('a session validates successfully after device is un-blacklisted', async () => {
      const { sessionToken } = await SecureSessionService.createSession(
        targetUserId,
        TestSetup.TEST_DEVICE as any,
      );
      const result = await SecureSessionService.validateSession(
        sessionToken,
        TestSetup.TEST_DEVICE as any,
      );
      expect(result.valid).toBe(true);
    });
  });
});

// ─── Global device blacklist endpoints ───────────────────────────────────────

// A distinct device used only for the target in global-blacklist tests so that
// the admin's TEST_DEVICE session is never caught by the global blacklist action.
const GBL_TARGET_DEVICE = {
  ip:                '10.99.0.1',
  userAgent:         'GlobalBlacklistTestAgent/1.0',
  deviceType:        'desktop' as const,
  screenResolution:  '800x600',
  screenColorDepth:  16,
  pixelRatio:        1,
};
const GBL_TARGET_DEVICE_INFO = JSON.stringify({
  user_agent:         GBL_TARGET_DEVICE.userAgent,
  device_type:        GBL_TARGET_DEVICE.deviceType,
  screen_resolution:  GBL_TARGET_DEVICE.screenResolution,
  screen_color_depth: GBL_TARGET_DEVICE.screenColorDepth,
  pixel_ratio:        GBL_TARGET_DEVICE.pixelRatio,
});

describe('Global device blacklist endpoints', () => {
  let adminUserId:    string;
  let targetUserId:   string;
  let adminToken:     string;
  let deviceDetailId: string;

  beforeAll(async () => {
    const ts = Date.now();

    const [funcRow, acessoRow] = await Promise.all([
      prisma.funcionalidade.findUnique({ where: { funcionalidade: 'seguranca' } }),
      prisma.acesso.findUnique({ where: { acesso: 'gerenciar' } }),
    ]);
    expect(funcRow).not.toBeNull();
    expect(acessoRow).not.toBeNull();

    const [admin, target] = await Promise.all([
      prisma.usuario.create({ data: { email: `gbl-admin-${ts}@test.com`, email_validado: true } }),
      prisma.usuario.create({ data: { email: `gbl-target-${ts}@test.com`, email_validado: true } }),
    ]);
    adminUserId  = admin.id;
    targetUserId = target.id;

    await prisma.usuarioFuncionalidadeAcesso.create({
      data: {
        usuario_id:        adminUserId,
        funcionalidade_id: funcRow!.id,
        acesso_id:         acessoRow!.id,
        granted_by:        adminUserId,
      },
    });

    // Admin uses TEST_DEVICE — target uses a distinct device so the global
    // blacklist action never touches the admin's session.
    adminToken = await TestSetup.createTestSession(adminUserId);

    const { deviceDetailId: ddId } = await SecureSessionService.createSession(
      targetUserId,
      GBL_TARGET_DEVICE,
    );
    deviceDetailId = ddId;
  });

  afterAll(async () => {
    // Ensure the device is no longer globally blacklisted so it doesn't leak into other suites
    await prisma.forbiddenDevice.updateMany({
      where: { device_detail_id: deviceDetailId, unforbidden: false },
      data:  { unforbidden: true, unforbidden_at: new Date(), unforbidden_by: adminUserId },
    });
    await prisma.sessaoDetail.deleteMany({ where: { usuario_id: { in: [adminUserId, targetUserId] } } });
    await prisma.sessao.deleteMany({ where: { usuario_id: { in: [adminUserId, targetUserId] } } });
    await prisma.usuarioFuncionalidadeAcesso.deleteMany({ where: { usuario_id: adminUserId } });
    await prisma.adminActionLog.deleteMany({ where: { admin_id: { in: [adminUserId, targetUserId] } } });
    await prisma.usuario.deleteMany({ where: { id: { in: [adminUserId, targetUserId] } } });
  });

  // ── GET /admin/access/all-devices ─────────────────────────────────────────

  describe('GET /admin/access/all-devices', () => {
    it('returns 401 without a token', async () => {
      await request(app).get('/admin/access/all-devices').expect(401);
    });

    it('lists all known device_detail rows with blacklisted=false initially', async () => {
      const res = await request(app)
        .get('/admin/access/all-devices')
        .set('Authorization', `Bearer ${adminToken}`)
        .set('x-device-info', TEST_DEVICE_INFO)
        .expect(200);

      expect(Array.isArray(res.body)).toBe(true);
      const device = (res.body as any[]).find(d => d.id === deviceDetailId);
      expect(device).toBeDefined();
      expect(device.blacklisted).toBe(false);
      expect(device.blacklisted_by).toBeNull();
      expect(device).toHaveProperty('fingerprint_hash');
      expect(device).toHaveProperty('user_agent');
      expect(device).toHaveProperty('created_at');
    });
  });

  // ── POST /admin/access/global-blacklist-device ────────────────────────────

  describe('POST /admin/access/global-blacklist-device', () => {
    // D110 (2026-11-28): bloqueio feito à mão exige o motivo escrito.
    it('recusa sem motivo (ou com motivo curto demais) e não grava nada', async () => {
      const antes = await prisma.forbiddenDevice.count({ where: { device_detail_id: deviceDetailId } });
      for (const reason of [undefined, '', '   ', 'ab']) {
        const res = await request(app)
          .post('/admin/access/global-blacklist-device')
          .set('Authorization', `Bearer ${adminToken}`)
          .set('x-device-info', TEST_DEVICE_INFO)
          .send({ deviceDetailId, reason })
          .expect(400);
        expect(res.body.code).toBe('MOTIVO_OBRIGATORIO');
      }
      expect(await prisma.forbiddenDevice.count({ where: { device_detail_id: deviceDetailId } })).toBe(antes);
    });
    it('returns 401 without a token', async () => {
      await request(app)
        .post('/admin/access/global-blacklist-device')
        .send({ reason: 'motivo de teste', deviceDetailId })
        .expect(401);
    });

    it('returns 400 when deviceDetailId is missing', async () => {
      await request(app)
        .post('/admin/access/global-blacklist-device')
        .set('Authorization', `Bearer ${adminToken}`)
        .set('x-device-info', TEST_DEVICE_INFO)
        .send({reason: 'motivo de teste', })
        .expect(400);
    });

    it('returns 404 for a non-existent deviceDetailId', async () => {
      await request(app)
        .post('/admin/access/global-blacklist-device')
        .set('Authorization', `Bearer ${adminToken}`)
        .set('x-device-info', TEST_DEVICE_INFO)
        .send({ reason: 'motivo de teste', deviceDetailId: '00000000-0000-0000-0000-000000000000' })
        .expect(404);
    });

    it('globally blacklists the device, revokes active sessions, and returns 200', async () => {
      // Ensure a fresh active session on the target device exists before blacklisting
      const { sessionId: freshSessionId } = await SecureSessionService.createSession(
        targetUserId,
        GBL_TARGET_DEVICE,
      );

      const res = await request(app)
        .post('/admin/access/global-blacklist-device')
        .set('Authorization', `Bearer ${adminToken}`)
        .set('x-device-info', TEST_DEVICE_INFO)
        .send({ reason: 'motivo de teste', deviceDetailId })
        .expect(200);

      expect(res.body.blacklisted).toBe(true);
      expect(typeof res.body.sessionsRevoked).toBe('number');
      expect(res.body.sessionsRevoked).toBeGreaterThanOrEqual(1);

      // a forbidden_device record exists for this device
      const fd = await prisma.forbiddenDevice.findFirst({
        where: { device_detail_id: deviceDetailId, unforbidden: false },
      });
      expect(fd).not.toBeNull();
      expect(fd!.forbidden_by).toBe(adminUserId);

      // The fresh session was revoked
      const sess = await prisma.sessao.findUnique({ where: { id: freshSessionId } });
      expect(sess!.revoked).toBe(true);
      expect(sess!.revoked_reason).toBe('global_device_forbidden');
    });

    it('returns 409 when the device is already globally blacklisted', async () => {
      await request(app)
        .post('/admin/access/global-blacklist-device')
        .set('Authorization', `Bearer ${adminToken}`)
        .set('x-device-info', TEST_DEVICE_INFO)
        .send({ reason: 'motivo de teste', deviceDetailId })
        .expect(409);
    });

    it('all-devices list reflects blacklisted=true after blacklisting', async () => {
      const res = await request(app)
        .get('/admin/access/all-devices')
        .set('Authorization', `Bearer ${adminToken}`)
        .set('x-device-info', TEST_DEVICE_INFO)
        .expect(200);

      const device = (res.body as any[]).find(d => d.id === deviceDetailId);
      expect(device).toBeDefined();
      expect(device.blacklisted).toBe(true);
      expect(device.blacklisted_by).toBe(adminUserId);
    });

    it('validateSession rejects a new session on the globally blacklisted device', async () => {
      const { sessionToken } = await SecureSessionService.createSession(
        targetUserId,
        GBL_TARGET_DEVICE,
      );
      const result = await SecureSessionService.validateSession(
        sessionToken,
        GBL_TARGET_DEVICE,
      );
      expect(result.valid).toBe(false);
      expect(result.requiresReauth).toBe(true);
      expect(result.reason).toMatch(/globalmente/i);
    });

    it('globally blacklisting a trusted device revokes all trust records with untrusted_by/untrusted_at', async () => {
      // First lift the global blacklist so we can re-apply it
      await prisma.forbiddenDevice.updateMany({
        where: { device_detail_id: deviceDetailId, unforbidden: false },
        data:  { unforbidden: true, unforbidden_at: new Date(), unforbidden_by: adminUserId },
      });

      // Create a trust record for targetUserId on this device
      const trustEntry = await prisma.usuarioTrustedDevice.create({
        data: { usuario_id: targetUserId, device_detail_id: deviceDetailId, trusted: true, trusted_by: adminUserId },
      });

      await SecureSessionService.createSession(targetUserId, GBL_TARGET_DEVICE);

      const res = await request(app)
        .post('/admin/access/global-blacklist-device')
        .set('Authorization', `Bearer ${adminToken}`)
        .set('x-device-info', TEST_DEVICE_INFO)
        .send({ reason: 'motivo de teste', deviceDetailId })
        .expect(200);

      expect(res.body.trustsRevoked).toBeGreaterThanOrEqual(1);

      const updated = await prisma.usuarioTrustedDevice.findUnique({ where: { id: trustEntry.id } });
      expect(updated!.trusted).toBe(false);
      expect(updated!.untrusted_at).not.toBeNull();
      expect(updated!.untrusted_by).toBe(adminUserId);

      // Cleanup trust record
      await prisma.usuarioTrustedDevice.deleteMany({ where: { id: trustEntry.id } });
    });

    it('all-devices list includes is_trusted flag', async () => {
      const res = await request(app)
        .get('/admin/access/all-devices')
        .set('Authorization', `Bearer ${adminToken}`)
        .set('x-device-info', TEST_DEVICE_INFO)
        .expect(200);

      const device = (res.body as any[]).find(d => d.id === deviceDetailId);
      expect(device).toBeDefined();
      expect(device).toHaveProperty('is_trusted');
      expect(typeof device.is_trusted).toBe('boolean');
    });
  });

  // ── DELETE /admin/access/global-blacklist-device/:deviceDetailId ──────────

  describe('DELETE /admin/access/global-blacklist-device/:deviceDetailId', () => {
    it('returns 401 without a token', async () => {
      await request(app)
        .delete(`/admin/access/global-blacklist-device/${deviceDetailId}`)
        .expect(401);
    });

    it('returns 404 for a non-existent deviceDetailId', async () => {
      await request(app)
        .delete('/admin/access/global-blacklist-device/00000000-0000-0000-0000-000000000000')
        .set('Authorization', `Bearer ${adminToken}`)
        .set('x-device-info', TEST_DEVICE_INFO)
        .expect(404);
    });

    it('removes the device from the global blacklist and returns 200', async () => {
      const res = await request(app)
        .delete(`/admin/access/global-blacklist-device/${deviceDetailId}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .set('x-device-info', TEST_DEVICE_INFO)
        .expect(200);

      expect(res.body.id).toBe(deviceDetailId);
      expect(res.body.blacklisted).toBe(false);

      const fd = await prisma.forbiddenDevice.findFirst({
        where: { device_detail_id: deviceDetailId, unforbidden: false },
      });
      expect(fd).toBeNull();
    });

    it('returns 409 when the device is already off the global blacklist', async () => {
      await request(app)
        .delete(`/admin/access/global-blacklist-device/${deviceDetailId}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .set('x-device-info', TEST_DEVICE_INFO)
        .expect(409);
    });

    it('all-devices list shows blacklisted=false after removal', async () => {
      const res = await request(app)
        .get('/admin/access/all-devices')
        .set('Authorization', `Bearer ${adminToken}`)
        .set('x-device-info', TEST_DEVICE_INFO)
        .expect(200);

      const device = (res.body as any[]).find(d => d.id === deviceDetailId);
      expect(device).toBeDefined();
      expect(device.blacklisted).toBe(false);
    });

    it('a new session validates successfully after the global blacklist is lifted', async () => {
      const { sessionToken } = await SecureSessionService.createSession(
        targetUserId,
        GBL_TARGET_DEVICE,
      );
      const result = await SecureSessionService.validateSession(
        sessionToken,
        GBL_TARGET_DEVICE,
      );
      expect(result.valid).toBe(true);
    });
  });
});

// ─── Admin lockout endpoints ──────────────────────────────────────────────────

describe('Admin lockout endpoints', () => {
  let adminUserId:  string;
  let targetUserId: string;
  let adminToken:   string;

  beforeAll(async () => {
    const ts = Date.now();

    const [funcRow, acessoRow] = await Promise.all([
      prisma.funcionalidade.findUnique({ where: { funcionalidade: 'seguranca' } }),
      prisma.acesso.findUnique({ where: { acesso: 'gerenciar' } }),
    ]);
    expect(funcRow).not.toBeNull();
    expect(acessoRow).not.toBeNull();

    const [admin, target] = await Promise.all([
      prisma.usuario.create({ data: { email: `lo-admin-${ts}@test.com`, email_validado: true } }),
      prisma.usuario.create({ data: { email: `lo-target-${ts}@test.com`, email_validado: true } }),
    ]);
    adminUserId  = admin.id;
    targetUserId = target.id;

    await prisma.usuarioFuncionalidadeAcesso.create({
      data: {
        usuario_id:        adminUserId,
        funcionalidade_id: funcRow!.id,
        acesso_id:         acessoRow!.id,
        granted_by:        adminUserId,
      },
    });

    adminToken = await TestSetup.createTestSession(adminUserId);
  });

  afterAll(async () => {
    await prisma.usuarioLockout.deleteMany({ where: { usuario_id: targetUserId } });
    await prisma.sessaoDetail.deleteMany({ where: { usuario_id: { in: [adminUserId, targetUserId] } } });
    await prisma.sessao.deleteMany({ where: { usuario_id: { in: [adminUserId, targetUserId] } } });
    await prisma.usuarioFuncionalidadeAcesso.deleteMany({ where: { usuario_id: adminUserId } });
    await prisma.adminActionLog.deleteMany({ where: { admin_id: { in: [adminUserId, targetUserId] } } });
    await prisma.usuario.deleteMany({ where: { id: { in: [adminUserId, targetUserId] } } });
  });

  // ── GET /admin/access/lockouts ────────────────────────────────────────────

  describe('GET /admin/access/lockouts', () => {
    it('returns 401 without a token', async () => {
      await request(app).get('/admin/access/lockouts').expect(401);
    });

    it('returns empty list when no one is locked', async () => {
      const res = await request(app)
        .get('/admin/access/lockouts')
        .set('Authorization', `Bearer ${adminToken}`)
        .set('x-device-info', TEST_DEVICE_INFO)
        .expect(200);

      expect(Array.isArray(res.body)).toBe(true);
      const entry = (res.body as any[]).find(r => r.usuario_id === targetUserId);
      expect(entry).toBeUndefined();
    });
  });

  // ── POST /admin/access/lockouts ───────────────────────────────────────────

  describe('POST /admin/access/lockouts', () => {
    // D110 (2026-11-28): bloqueio feito à mão exige o motivo escrito.
    it('recusa sem motivo (ou com motivo curto demais) e não grava nada', async () => {
      const antes = await prisma.usuarioLockout.count({ where: { usuario_id: targetUserId } });
      for (const reason of [undefined, '', '   ', 'ab']) {
        const res = await request(app)
          .post('/admin/access/lockouts')
          .set('Authorization', `Bearer ${adminToken}`)
          .set('x-device-info', TEST_DEVICE_INFO)
          .send({ usuarioId: targetUserId, reason })
          .expect(400);
        expect(res.body.code).toBe('MOTIVO_OBRIGATORIO');
      }
      expect(await prisma.usuarioLockout.count({ where: { usuario_id: targetUserId } })).toBe(antes);
    });
    it('returns 401 without a token', async () => {
      await request(app)
        .post('/admin/access/lockouts')
        .send({ reason: 'motivo de teste', usuarioId: targetUserId })
        .expect(401);
    });

    it('returns 400 when usuarioId is missing', async () => {
      await request(app)
        .post('/admin/access/lockouts')
        .set('Authorization', `Bearer ${adminToken}`)
        .set('x-device-info', TEST_DEVICE_INFO)
        .send({reason: 'motivo de teste', })
        .expect(400);
    });

    it('returns 404 for a non-existent user', async () => {
      await request(app)
        .post('/admin/access/lockouts')
        .set('Authorization', `Bearer ${adminToken}`)
        .set('x-device-info', TEST_DEVICE_INFO)
        .send({ reason: 'motivo de teste', usuarioId: '00000000-0000-0000-0000-000000000000' })
        .expect(404);
    });

    it('locks the user and returns 201', async () => {
      const res = await request(app)
        .post('/admin/access/lockouts')
        .set('Authorization', `Bearer ${adminToken}`)
        .set('x-device-info', TEST_DEVICE_INFO)
        .send({ reason: 'motivo de teste', usuarioId: targetUserId, durationMinutes: 30 })
        .expect(201);

      expect(res.body.id).toBeDefined();
      expect(res.body.usuario_id).toBe(targetUserId);
      expect(new Date(res.body.locked_until).getTime()).toBeGreaterThan(Date.now());

      const lockout = await prisma.usuarioLockout.findFirst({
        where: { usuario_id: targetUserId, locked_until: { gt: new Date() } },
      });
      expect(lockout).not.toBeNull();
    });

    it('returns 409 when the user is already locked', async () => {
      await request(app)
        .post('/admin/access/lockouts')
        .set('Authorization', `Bearer ${adminToken}`)
        .set('x-device-info', TEST_DEVICE_INFO)
        .send({ reason: 'motivo de teste', usuarioId: targetUserId })
        .expect(409);
    });

    it('active lockout list shows the locked user', async () => {
      const res = await request(app)
        .get('/admin/access/lockouts')
        .set('Authorization', `Bearer ${adminToken}`)
        .set('x-device-info', TEST_DEVICE_INFO)
        .expect(200);

      const entry = (res.body as any[]).find(r => r.usuario_id === targetUserId);
      expect(entry).toBeDefined();
      expect(entry.email).toContain('lo-target-');
      expect(new Date(entry.locked_until).getTime()).toBeGreaterThan(Date.now());
    });

    it('lockout row exists in DB (login service would reject login)', async () => {
      const lockout = await prisma.usuarioLockout.findFirst({
        where: { usuario_id: targetUserId, locked_until: { gt: new Date() } },
      });
      expect(lockout).not.toBeNull();
    });
  });

  // ── GET /admin/access/lockout-history ─────────────────────────────────────

  describe('GET /admin/access/lockout-history', () => {
    it('returns 401 without a token', async () => {
      await request(app).get('/admin/access/lockout-history').expect(401);
    });

    it('includes the active lockout in history with expired=false', async () => {
      const res = await request(app)
        .get('/admin/access/lockout-history')
        .set('Authorization', `Bearer ${adminToken}`)
        .set('x-device-info', TEST_DEVICE_INFO)
        .expect(200);

      expect(Array.isArray(res.body)).toBe(true);
      const entry = (res.body as any[]).find(r => r.usuario_id === targetUserId);
      expect(entry).toBeDefined();
      expect(entry.expired).toBe(false);
      expect(entry).toHaveProperty('locked_at');
      expect(entry).toHaveProperty('locked_until');
      expect(entry).toHaveProperty('email');
      expect(entry).toHaveProperty('locked_by');
      expect(entry).toHaveProperty('unlocked_at');
      expect(entry).toHaveProperty('unlocked_by');
      expect(entry).toHaveProperty('unlocked_by_email');
      // Not yet unlocked — these should be null
      expect(entry.unlocked_at).toBeNull();
      expect(entry.unlocked_by).toBeNull();
    });
  });

  // ── DELETE /admin/access/lockouts/:usuarioId ──────────────────────────────

  describe('DELETE /admin/access/lockouts/:usuarioId', () => {
    it('returns 401 without a token', async () => {
      await request(app)
        .delete(`/admin/access/lockouts/${targetUserId}`)
        .expect(401);
    });

    it('unlocks the user and returns 200', async () => {
      const res = await request(app)
        .delete(`/admin/access/lockouts/${targetUserId}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .set('x-device-info', TEST_DEVICE_INFO)
        .expect(200);

      expect(res.body.usuarioId).toBe(targetUserId);
      expect(res.body.entriesExpired).toBeGreaterThanOrEqual(1);

      const lockout = await prisma.usuarioLockout.findFirst({
        where: { usuario_id: targetUserId, locked_until: { gt: new Date() } },
      });
      expect(lockout).toBeNull();
    });

    it('returns 404 when there is no active lockout', async () => {
      await request(app)
        .delete(`/admin/access/lockouts/${targetUserId}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .set('x-device-info', TEST_DEVICE_INFO)
        .expect(404);
    });

    it('active lockout list no longer shows the user after unlock', async () => {
      const res = await request(app)
        .get('/admin/access/lockouts')
        .set('Authorization', `Bearer ${adminToken}`)
        .set('x-device-info', TEST_DEVICE_INFO)
        .expect(200);

      const entry = (res.body as any[]).find(r => r.usuario_id === targetUserId);
      expect(entry).toBeUndefined();
    });

    it('history shows the entry as expired after unlock', async () => {
      const res = await request(app)
        .get('/admin/access/lockout-history')
        .set('Authorization', `Bearer ${adminToken}`)
        .set('x-device-info', TEST_DEVICE_INFO)
        .expect(200);

      const entry = (res.body as any[]).find(r => r.usuario_id === targetUserId);
      expect(entry).toBeDefined();
      expect(entry.expired).toBe(true);
    });

    it('history entry has unlocked_at and unlocked_by_email after unlock', async () => {
      const res = await request(app)
        .get('/admin/access/lockout-history')
        .set('Authorization', `Bearer ${adminToken}`)
        .set('x-device-info', TEST_DEVICE_INFO)
        .expect(200);

      const entry = (res.body as any[]).find(r => r.usuario_id === targetUserId && r.expired);
      expect(entry).toBeDefined();
      expect(entry.unlocked_at).not.toBeNull();
      expect(entry.unlocked_by).not.toBeNull();
      expect(entry.unlocked_by_email).toBeDefined();
    });

    it('returns 404 when trying to unlock an already-unlocked user', async () => {
      await request(app)
        .delete(`/admin/access/lockouts/${targetUserId}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .set('x-device-info', TEST_DEVICE_INFO)
        .expect(404);
    });
  });
});
