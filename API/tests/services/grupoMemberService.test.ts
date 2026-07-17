import { describe, it, expect, beforeEach, afterEach } from '@jest/globals';
import { prisma } from '../../src/prismaClient';
import { GrupoService } from '../../src/services/grupo/grupoService';
import { GrupoMemberService } from '../../src/services/grupo/grupoMemberService';

async function makeUser(label: string, nome?: string): Promise<string> {
  const u = await prisma.usuario.create({
    data: { email: `test-${label}-${Date.now()}-${Math.random().toString(36).slice(2)}@example.com`, email_validado: true },
  });
  if (nome) {
    await prisma.usuarioNome.create({ data: { usuario_id: u.id, nome } });
  }
  return u.id;
}

async function cleanupUser(userId: string) {
  await prisma.grupoUsuarioFuncionalidadeAcesso.deleteMany({ where: { OR: [{ usuario_id: userId }, { granted_by: userId }, { deleted_by: userId }] } });
  await prisma.usuarioFuncionalidadeAcesso.deleteMany({ where: { OR: [{ usuario_id: userId }, { granted_by: userId }] } });
  await prisma.usuarioNome.deleteMany({ where: { usuario_id: userId } });
  const myGrupos = await prisma.grupo.findMany({ where: { created_by: userId }, select: { id: true } });
  for (const g of myGrupos) await prisma.grupoNome.deleteMany({ where: { grupo_id: g.id } });
  await prisma.grupo.deleteMany({ where: { created_by: userId } });
  await prisma.usuario.delete({ where: { id: userId } }).catch(() => {});
}

describe('GrupoMemberService', () => {
  let creatorId: string;
  let grupoId: string;
  let funcPlantasId: string;
  let acessoVisualizarId: string;
  let acessoGerenciarId: string;

  beforeEach(async () => {
    creatorId = await makeUser('member-creator');
    const g = await GrupoService.create(creatorId, { nome: 'Test Grupo' });
    grupoId = g.id;

    const [func, aRead, aManage] = await Promise.all([
      prisma.funcionalidade.findFirst({ where: { funcionalidade: 'plantas' } }),
      prisma.acesso.findFirst({ where: { acesso: 'visualizar' } }),
      prisma.acesso.findFirst({ where: { acesso: 'gerenciar' } }),
    ]);
    funcPlantasId = func!.id;
    acessoVisualizarId = aRead!.id;
    acessoGerenciarId = aManage!.id;
  });

  afterEach(async () => {
    await cleanupUser(creatorId);
  });

  describe('listMembers', () => {
    it('always shows the creator and lists their grants alongside other members', async () => {
      const member = await makeUser('member-1', 'Bob');
      try {
        await GrupoMemberService.grantAccess({
          granterId: creatorId, grupoId,
          targetUserId: member, funcionalidadeId: funcPlantasId, acessoId: acessoVisualizarId,
        });
        // A first grant to a non-member is a pending INVITATION — the invitee
        // only becomes a member (and shows in listMembers) after accepting.
        await GrupoMemberService.acceptInvite(member, grupoId);

        const list = await GrupoMemberService.listMembers(creatorId, grupoId);
        expect(list.length).toBe(2);

        const creator = list.find((m) => m.id === creatorId);
        expect(creator?.is_creator).toBe(true);
        expect(creator?.grants.length).toBe(0);

        const m = list.find((m) => m.id === member);
        expect(m?.is_creator).toBe(false);
        expect(m?.nome).toBe('Bob');
        expect(m?.grants).toHaveLength(1);
        expect(m?.grants[0].funcionalidade.funcionalidade).toBe('plantas');
        expect(m?.grants[0].acesso.acesso).toBe('visualizar');
      } finally {
        await cleanupUser(member);
      }
    });

    it('refuses listMembers for a stranger (no view access)', async () => {
      const stranger = await makeUser('stranger');
      try {
        await expect(GrupoMemberService.listMembers(stranger, grupoId)).rejects.toThrow();
      } finally {
        await cleanupUser(stranger);
      }
    });
  });

  describe('searchUsers', () => {
    it('returns matches for query >= 2 chars (matches by email or nome)', async () => {
      const u1 = await makeUser('search-1', 'Alice Vendedora');
      const u2 = await makeUser('search-2', 'Bob');
      try {
        const byNome = await GrupoMemberService.searchUsers(creatorId, grupoId, 'Alice');
        expect(byNome.map((u) => u.id)).toContain(u1);
        expect(byNome.map((u) => u.id)).not.toContain(u2);

        const byEmail = await GrupoMemberService.searchUsers(creatorId, grupoId, 'search-2');
        expect(byEmail.map((u) => u.id)).toContain(u2);
      } finally {
        await cleanupUser(u1);
        await cleanupUser(u2);
      }
    });

    it('returns [] for queries shorter than 2 chars', async () => {
      const result = await GrupoMemberService.searchUsers(creatorId, grupoId, 'a');
      expect(result).toEqual([]);
    });

    it('excludes the creator and existing-grant holders', async () => {
      const member = await makeUser('search-member', 'Carlos');
      try {
        await GrupoMemberService.grantAccess({
          granterId: creatorId, grupoId,
          targetUserId: member, funcionalidadeId: funcPlantasId, acessoId: acessoVisualizarId,
        });
        // Member's email contains 'search-member', so search for it
        const result = await GrupoMemberService.searchUsers(creatorId, grupoId, 'search-member');
        expect(result.map((u) => u.id)).not.toContain(member);
        expect(result.map((u) => u.id)).not.toContain(creatorId);
      } finally {
        await cleanupUser(member);
      }
    });

    it('refuses searchUsers from a non-manager', async () => {
      const stranger = await makeUser('search-stranger');
      try {
        await expect(GrupoMemberService.searchUsers(stranger, grupoId, 'anything')).rejects.toThrow();
      } finally {
        await cleanupUser(stranger);
      }
    });
  });

  describe('grantAccess', () => {
    it('creates an active grupo grant record', async () => {
      const target = await makeUser('grant-target');
      try {
        const grant = await GrupoMemberService.grantAccess({
          granterId: creatorId, grupoId,
          targetUserId: target, funcionalidadeId: funcPlantasId, acessoId: acessoVisualizarId,
        });
        expect(grant.id).toBeDefined();
        expect(grant.usuario.id).toBe(target);
        expect(grant.funcionalidade.funcionalidade).toBe('plantas');
      } finally {
        await cleanupUser(target);
      }
    });

    it('refuses when granter cannot manage the grupo', async () => {
      const stranger = await makeUser('grant-stranger');
      const target = await makeUser('grant-target2');
      try {
        await expect(
          GrupoMemberService.grantAccess({
            granterId: stranger, grupoId,
            targetUserId: target, funcionalidadeId: funcPlantasId, acessoId: acessoVisualizarId,
          }),
        ).rejects.toThrow();
      } finally {
        await cleanupUser(stranger);
        await cleanupUser(target);
      }
    });

    it('refuses granting the platform-scoped "seguranca" funcionalidade at group level', async () => {
      const target = await makeUser('grant-target3');
      const rootFunc = await prisma.funcionalidade.findFirst({ where: { funcionalidade: 'seguranca' } });
      try {
        await expect(
          GrupoMemberService.grantAccess({
            granterId: creatorId, grupoId,
            targetUserId: target, funcionalidadeId: rootFunc!.id, acessoId: acessoGerenciarId,
          }),
        ).rejects.toThrow('não pode ser concedida');
      } finally {
        await cleanupUser(target);
      }
    });

    it('refuses granting the platform-scoped "compliance" funcionalidade at group level', async () => {
      const target = await makeUser('grant-target-compliance');
      const complianceFunc = await prisma.funcionalidade.findFirst({ where: { funcionalidade: 'compliance' } });
      try {
        await expect(
          GrupoMemberService.grantAccess({
            granterId: creatorId, grupoId,
            targetUserId: target, funcionalidadeId: complianceFunc!.id, acessoId: acessoGerenciarId,
          }),
        ).rejects.toThrow('não pode ser concedida');
      } finally {
        await cleanupUser(target);
      }
    });

    it('allows granting the group-scoped "perfil" funcionalidade', async () => {
      const target = await makeUser('grant-target-perfil');
      const perfilFunc = await prisma.funcionalidade.findFirst({ where: { funcionalidade: 'perfil' } });
      try {
        const grant = await GrupoMemberService.grantAccess({
          granterId: creatorId, grupoId,
          targetUserId: target, funcionalidadeId: perfilFunc!.id, acessoId: acessoGerenciarId,
        });
        expect(grant.funcionalidade.funcionalidade).toBe('perfil');
        expect(grant.acesso.acesso).toBe('gerenciar');
      } finally {
        await cleanupUser(target);
      }
    });

    it('throws ConflictError on duplicate active grant', async () => {
      const target = await makeUser('grant-dupe');
      try {
        await GrupoMemberService.grantAccess({
          granterId: creatorId, grupoId,
          targetUserId: target, funcionalidadeId: funcPlantasId, acessoId: acessoVisualizarId,
        });
        await expect(
          GrupoMemberService.grantAccess({
            granterId: creatorId, grupoId,
            targetUserId: target, funcionalidadeId: funcPlantasId, acessoId: acessoVisualizarId,
          }),
        ).rejects.toThrow();
      } finally {
        await cleanupUser(target);
      }
    });

    it('throws NotFoundError for an unknown target user', async () => {
      await expect(
        GrupoMemberService.grantAccess({
          granterId: creatorId, grupoId,
          targetUserId: '00000000-0000-0000-0000-000000000000',
          funcionalidadeId: funcPlantasId, acessoId: acessoVisualizarId,
        }),
      ).rejects.toThrow();
    });
  });

  describe('revokeAccess', () => {
    it('soft-revokes a grant by id', async () => {
      const target = await makeUser('revoke-target');
      try {
        const grant = await GrupoMemberService.grantAccess({
          granterId: creatorId, grupoId,
          targetUserId: target, funcionalidadeId: funcPlantasId, acessoId: acessoVisualizarId,
        });
        await GrupoMemberService.revokeAccess(creatorId, grupoId, grant.id);

        const row = await prisma.grupoUsuarioFuncionalidadeAcesso.findUnique({ where: { id: grant.id } });
        expect(row?.deleted_at).not.toBeNull();
        expect(row?.deleted_by).toBe(creatorId);
      } finally {
        await cleanupUser(target);
      }
    });

    it('refuses revoking a grant that belongs to another grupo', async () => {
      const otherCreator = await makeUser('revoke-other');
      const target = await makeUser('revoke-target2');
      try {
        const otherGrupo = await GrupoService.create(otherCreator, { nome: 'Other' });
        const grant = await GrupoMemberService.grantAccess({
          granterId: otherCreator, grupoId: otherGrupo.id,
          targetUserId: target, funcionalidadeId: funcPlantasId, acessoId: acessoVisualizarId,
        });
        // creatorId can manage `grupoId` but not `otherGrupo.id`, so revoking via `grupoId` must fail
        await expect(
          GrupoMemberService.revokeAccess(creatorId, grupoId, grant.id),
        ).rejects.toThrow();
      } finally {
        await cleanupUser(target);
        await cleanupUser(otherCreator);
      }
    });

    it('refuses double-revoke', async () => {
      const target = await makeUser('revoke-dupe');
      try {
        const grant = await GrupoMemberService.grantAccess({
          granterId: creatorId, grupoId,
          targetUserId: target, funcionalidadeId: funcPlantasId, acessoId: acessoVisualizarId,
        });
        await GrupoMemberService.revokeAccess(creatorId, grupoId, grant.id);
        await expect(GrupoMemberService.revokeAccess(creatorId, grupoId, grant.id)).rejects.toThrow();
      } finally {
        await cleanupUser(target);
      }
    });

    it('refuses revokeAccess from a non-manager', async () => {
      const stranger = await makeUser('revoke-stranger');
      const target = await makeUser('revoke-target3');
      try {
        const grant = await GrupoMemberService.grantAccess({
          granterId: creatorId, grupoId,
          targetUserId: target, funcionalidadeId: funcPlantasId, acessoId: acessoVisualizarId,
        });
        await expect(GrupoMemberService.revokeAccess(stranger, grupoId, grant.id)).rejects.toThrow();
      } finally {
        await cleanupUser(stranger);
        await cleanupUser(target);
      }
    });
  });
});
