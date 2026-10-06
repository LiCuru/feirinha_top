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
      prisma.funcionalidade.findFirst({ where: { funcionalidade: 'producao' } }),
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
        expect(m?.grants[0].funcionalidade.funcionalidade).toBe('producao');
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
    // Revisão de segurança 2026-10-06 (ALT-3): a busca casava PEDAÇO de e-mail
    // e devolvia o e-mail inteiro — qualquer conta criava um grupo e baixava
    // os e-mails da base. Agora: nome só de perfil público, e-mail só completo.
    it('matches a public profile by nome; an e-mail only when typed in full', async () => {
      const u1 = await makeUser('search-1', 'Alice Vendedora');
      const u2 = await makeUser('search-2', 'Bob');
      await prisma.usuario.update({ where: { id: u1 }, data: { perfil_publico: true } });
      try {
        const byNome = await GrupoMemberService.searchUsers(creatorId, grupoId, 'Alice');
        expect(byNome.map((u) => u.id)).toContain(u1);
        expect(byNome.map((u) => u.id)).not.toContain(u2);
        // E-mail mascarado quando não foi o e-mail que a pessoa digitou.
        expect(byNome.find((u) => u.id === u1)?.email).toMatch(/^.•••@example\.com$/);

        // Pedaço de e-mail não encontra ninguém…
        expect(await GrupoMemberService.searchUsers(creatorId, grupoId, 'search-2')).toEqual([]);
        // …o e-mail completo encontra exatamente a conta (mesmo com perfil privado).
        const email2 = (await prisma.usuario.findUnique({ where: { id: u2 }, select: { email: true } }))!.email;
        const byEmail = await GrupoMemberService.searchUsers(creatorId, grupoId, email2);
        expect(byEmail).toEqual([{ id: u2, email: email2, nome: 'Bob' }]);
      } finally {
        await cleanupUser(u1);
        await cleanupUser(u2);
      }
    });

    it('does not find a private profile by nome', async () => {
      const u = await makeUser('search-priv', 'Dulce Reservada');
      try {
        expect(await GrupoMemberService.searchUsers(creatorId, grupoId, 'Dulce')).toEqual([]);
      } finally {
        await cleanupUser(u);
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
        // Busca pelo e-mail completo de quem já tem acesso: não aparece.
        const emailMember = (await prisma.usuario.findUnique({ where: { id: member }, select: { email: true } }))!.email;
        const result = await GrupoMemberService.searchUsers(creatorId, grupoId, emailMember);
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
        expect(grant.funcionalidade.funcionalidade).toBe('producao');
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

  // ── Grant matrix — only meaningful pairs are storable ─────────────────────
  describe('grant matrix', () => {
    const acessoId = async (nome: string) => (await prisma.acesso.findFirst({ where: { acesso: nome } }))!.id;
    const funcId = async (nome: string) => (await prisma.funcionalidade.findFirst({ where: { funcionalidade: nome } }))!.id;

    it('rejects an acesso that means nothing on that funcionalidade (producao / aprovar)', async () => {
      const target = await makeUser('matrix-1');
      try {
        await expect(GrupoMemberService.grantAccess({
          granterId: creatorId, grupoId, targetUserId: target,
          funcionalidadeId: funcPlantasId, acessoId: await acessoId('aprovar'),
        })).rejects.toThrow(/não é uma permissão de grupo válida/);
      } finally { await cleanupUser(target); }
    });

    it('rejects perfil / visualizar and entrega_local / visualizar', async () => {
      const target = await makeUser('matrix-2');
      try {
        await expect(GrupoMemberService.grantAccess({
          granterId: creatorId, grupoId, targetUserId: target,
          funcionalidadeId: await funcId('perfil'), acessoId: acessoVisualizarId,
        })).rejects.toThrow(/não é uma permissão de grupo válida/);
        await expect(GrupoMemberService.grantAccess({
          granterId: creatorId, grupoId, targetUserId: target,
          funcionalidadeId: await funcId('entrega_local'), acessoId: acessoVisualizarId,
        })).rejects.toThrow(/não é uma permissão de grupo válida/);
      } finally { await cleanupUser(target); }
    });

    it('rejects "pessoas" — in the catalogue but not grupo-grantable (nothing reads it)', async () => {
      const target = await makeUser('matrix-3');
      try {
        await expect(GrupoMemberService.grantAccess({
          granterId: creatorId, grupoId, targetUserId: target,
          funcionalidadeId: await funcId('pessoas'), acessoId: acessoGerenciarId,
        })).rejects.toThrow(/não pode ser concedida em um grupo/);
      } finally { await cleanupUser(target); }
    });

    it('compras (sprint fiscal): visualizar e gerenciar são concedíveis; aprovar não', async () => {
      const target = await makeUser('matrix-compras');
      try {
        await expect(GrupoMemberService.grantAccess({
          granterId: creatorId, grupoId, targetUserId: target,
          funcionalidadeId: await funcId('compras'), acessoId: await acessoId('aprovar'),
        })).rejects.toThrow(/não é uma permissão de grupo válida/);
        const g = await GrupoMemberService.grantAccess({
          granterId: creatorId, grupoId, targetUserId: target,
          funcionalidadeId: await funcId('compras'), acessoId: acessoGerenciarId,
        });
        expect(g).toBeTruthy();
        const cat = await GrupoMemberService.catalogo();
        const compras = cat.find((c) => c.funcionalidade === 'compras')!;
        expect(compras.acessos.map((a) => a.acesso).sort()).toEqual(['gerenciar', 'visualizar']);
      } finally { await cleanupUser(target); }
    });

    it('refuses granting anything to the creator (they already hold everything)', async () => {
      await expect(GrupoMemberService.grantAccess({
        granterId: creatorId, grupoId, targetUserId: creatorId,
        funcionalidadeId: funcPlantasId, acessoId: acessoVisualizarId,
      })).rejects.toThrow(/acesso total/);
    });

    it('catalogo() lists each grantable funcionalidade with only its valid acessos', async () => {
      const cat = await GrupoMemberService.catalogo();
      const nomes = cat.map((c) => c.funcionalidade);
      expect(nomes).toEqual(expect.arrayContaining(['producao', 'produtos', 'financeiro', 'perfil', 'entrega_local']));
      expect(nomes).not.toContain('pessoas');
      expect(nomes).not.toContain('seguranca');
      const produtos = cat.find((c) => c.funcionalidade === 'produtos')!;
      expect(produtos.acessos.map((a) => a.acesso).sort()).toEqual(['aprovar', 'gerenciar', 'visualizar']);
      const perfil = cat.find((c) => c.funcionalidade === 'perfil')!;
      expect(perfil.acessos.map((a) => a.acesso)).toEqual(['gerenciar']);
      const entrega = cat.find((c) => c.funcionalidade === 'entrega_local')!;
      expect(entrega.acessos.map((a) => a.acesso).sort()).toEqual(['entregar', 'gerenciar']);
      // Every acesso row carries an id (grants are issued by id).
      for (const c of cat) for (const a of c.acessos) expect(a.id).toBeTruthy();
    });
  });

  // ── perfil / gerenciar — the super-grant is creator-controlled ────────────
  describe('perfil / gerenciar protections', () => {
    let funcPerfilId: string;
    beforeEach(async () => {
      funcPerfilId = (await prisma.funcionalidade.findFirst({ where: { funcionalidade: 'perfil' } }))!.id;
    });

    async function makeManager(label: string) {
      const id = await makeUser(label);
      await GrupoMemberService.grantAccess({
        granterId: creatorId, grupoId, targetUserId: id,
        funcionalidadeId: funcPerfilId, acessoId: acessoGerenciarId,
      });
      await GrupoMemberService.acceptInvite(id, grupoId);
      return id;
    }

    it('a perfil/gerenciar holder can grant ordinary permissions but cannot mint another manager', async () => {
      const manager = await makeManager('pg-manager');
      const target = await makeUser('pg-target');
      try {
        // ordinary grant: fine
        const g = await GrupoMemberService.grantAccess({
          granterId: manager, grupoId, targetUserId: target,
          funcionalidadeId: funcPlantasId, acessoId: acessoVisualizarId,
        });
        expect(g.id).toBeTruthy();
        // super-grant: creator only
        await expect(GrupoMemberService.grantAccess({
          granterId: manager, grupoId, targetUserId: target,
          funcionalidadeId: funcPerfilId, acessoId: acessoGerenciarId,
        })).rejects.toThrow(/Só quem criou o grupo/);
      } finally {
        await cleanupUser(target);
        await cleanupUser(manager);
      }
    });

    it('a manager cannot revoke a peer manager, nor their own perfil/gerenciar; the creator can', async () => {
      const m1 = await makeManager('pg-m1');
      const m2 = await makeManager('pg-m2');
      try {
        const grantOf = async (uid: string) => (await prisma.grupoUsuarioFuncionalidadeAcesso.findFirst({
          where: { grupo_id: grupoId, usuario_id: uid, deleted_at: null, funcionalidade_id: funcPerfilId },
        }))!.id;
        await expect(GrupoMemberService.revokeAccess(m1, grupoId, await grantOf(m2))).rejects.toThrow(/Só quem criou o grupo/);
        await expect(GrupoMemberService.revokeAccess(m1, grupoId, await grantOf(m1))).rejects.toThrow(/própria permissão/);
        // creator: allowed
        await GrupoMemberService.revokeAccess(creatorId, grupoId, await grantOf(m2));
        const list = await GrupoMemberService.listMembers(creatorId, grupoId);
        expect(list.find((m) => m.id === m2)).toBeUndefined();
      } finally {
        await cleanupUser(m1);
        await cleanupUser(m2);
      }
    });
  });

  // ── Invitations visible to the admin; leave group ─────────────────────────
  describe('pending invites and leaving', () => {
    it('listMembers shows a pending invitee flagged pending, and revoke cancels the invite', async () => {
      const invitee = await makeUser('inv-1', 'Carla');
      try {
        const g = await GrupoMemberService.grantAccess({
          granterId: creatorId, grupoId, targetUserId: invitee,
          funcionalidadeId: funcPlantasId, acessoId: acessoVisualizarId,
        });
        expect(g.pending).toBe(true);
        let list = await GrupoMemberService.listMembers(creatorId, grupoId);
        const row = list.find((m) => m.id === invitee)!;
        expect(row.pending).toBe(true);
        expect(row.grants[0].pending).toBe(true);
        // Not offered again in the picker while the invite is open.
        const found = await GrupoMemberService.searchUsers(creatorId, grupoId, 'Carla');
        expect(found.find((u) => u.id === invitee)).toBeUndefined();
        // Admin cancels the invite.
        await GrupoMemberService.revokeAccess(creatorId, grupoId, g.id);
        list = await GrupoMemberService.listMembers(creatorId, grupoId);
        expect(list.find((m) => m.id === invitee)).toBeUndefined();
        await expect(GrupoMemberService.listMyInvites(invitee)).resolves.toEqual([]);
      } finally { await cleanupUser(invitee); }
    });

    it('plain members see roles but no e-mails and no pending invitees; managers see all', async () => {
      const membro = await makeUser('roster-membro', 'Zé Membro');
      const invitee = await makeUser('roster-invitee', 'Convidada');
      try {
        await GrupoMemberService.grantAccess({ granterId: creatorId, grupoId, targetUserId: membro, funcionalidadeId: funcPlantasId, acessoId: acessoVisualizarId });
        await GrupoMemberService.acceptInvite(membro, grupoId);
        await GrupoMemberService.grantAccess({ granterId: creatorId, grupoId, targetUserId: invitee, funcionalidadeId: funcPlantasId, acessoId: acessoVisualizarId });
        const comoGestor = await GrupoMemberService.listMembers(creatorId, grupoId);
        expect(comoGestor.find((m) => m.id === invitee)?.pending).toBe(true);
        expect(comoGestor.find((m) => m.id === membro)?.email).toContain('@');
        const comoMembro = await GrupoMemberService.listMembers(membro, grupoId);
        expect(comoMembro.find((m) => m.id === invitee)).toBeUndefined();
        expect(comoMembro.find((m) => m.id === creatorId)?.email).toBe('');
        expect(comoMembro.find((m) => m.id === membro)?.grants[0].funcionalidade.funcionalidade).toBe('producao');
      } finally {
        await prisma.notificacao.deleteMany({ where: { usuario_id: { in: [membro, invitee, creatorId] } } });
        await cleanupUser(membro); await cleanupUser(invitee);
      }
    });

    it('a second grant to an unanswered invitee stays pending and is accepted together', async () => {
      const invitee = await makeUser('inv-2');
      const funcProdutosId = (await prisma.funcionalidade.findFirst({ where: { funcionalidade: 'produtos' } }))!.id;
      try {
        await GrupoMemberService.grantAccess({
          granterId: creatorId, grupoId, targetUserId: invitee,
          funcionalidadeId: funcPlantasId, acessoId: acessoVisualizarId,
        });
        const second = await GrupoMemberService.grantAccess({
          granterId: creatorId, grupoId, targetUserId: invitee,
          funcionalidadeId: funcProdutosId, acessoId: acessoVisualizarId,
        });
        expect(second.pending).toBe(true);
        const invites = await GrupoMemberService.listMyInvites(invitee);
        expect(invites[0].permissoes).toHaveLength(2);
        const r = await GrupoMemberService.acceptInvite(invitee, grupoId);
        expect(r.accepted).toBe(2);
        const list = await GrupoMemberService.listMembers(creatorId, grupoId);
        expect(list.find((m) => m.id === invitee)!.pending).toBe(false);
      } finally { await cleanupUser(invitee); }
    });

    it('invite creates a notification for the invitee; grant to a member names the permission', async () => {
      const invitee = await makeUser('inv-3');
      const funcProdutosId = (await prisma.funcionalidade.findFirst({ where: { funcionalidade: 'produtos' } }))!.id;
      try {
        await GrupoMemberService.grantAccess({
          granterId: creatorId, grupoId, targetUserId: invitee,
          funcionalidadeId: funcPlantasId, acessoId: acessoVisualizarId,
        });
        let notifs = await prisma.notificacao.findMany({ where: { usuario_id: invitee }, orderBy: { created_at: 'asc' } });
        expect(notifs.map((n) => n.tipo)).toEqual(['grupo_convite']);
        expect(notifs[0].ref_tipo).toBe('grupo_convite');
        expect(notifs[0].ref_id).toBe(grupoId);
        await GrupoMemberService.acceptInvite(invitee, grupoId);
        // creator (the inviter) hears about the acceptance
        const creatorNotifs = await prisma.notificacao.findMany({ where: { usuario_id: creatorId, tipo: 'grupo_convite_aceito' } });
        expect(creatorNotifs.length).toBe(1);
        await GrupoMemberService.grantAccess({
          granterId: creatorId, grupoId, targetUserId: invitee,
          funcionalidadeId: funcProdutosId, acessoId: acessoGerenciarId,
        });
        notifs = await prisma.notificacao.findMany({ where: { usuario_id: invitee }, orderBy: { created_at: 'asc' } });
        expect(notifs.map((n) => n.tipo)).toEqual(['grupo_convite', 'grupo_permissao_concedida']);
        expect(notifs[1].corpo).toMatch(/produtos \/ gerenciar/);
      } finally {
        await prisma.notificacao.deleteMany({ where: { usuario_id: { in: [invitee, creatorId] } } });
        await cleanupUser(invitee);
      }
    });

    it('a member can knock: managers are notified once per window, repeats are ja_pedido', async () => {
      const membro = await makeUser('knock-membro', 'Zeca');
      const funcProdutosId = (await prisma.funcionalidade.findFirst({ where: { funcionalidade: 'produtos' } }))!.id;
      try {
        await GrupoMemberService.grantAccess({ granterId: creatorId, grupoId, targetUserId: membro, funcionalidadeId: funcPlantasId, acessoId: acessoVisualizarId });
        await GrupoMemberService.acceptInvite(membro, grupoId);
        const r1 = await GrupoMemberService.pedirAcesso(membro, grupoId, 'produtos');
        expect(r1.enviado).toBe(true);
        expect(r1.gestores).toBe(1); // creator only
        const n = await prisma.notificacao.findMany({ where: { usuario_id: creatorId, tipo: 'grupo_pedido_acesso' } });
        expect(n).toHaveLength(1);
        expect((n[0].dados as any).funcionalidade).toBe('produtos');
        expect(await GrupoMemberService.pedidosRecentes(membro, grupoId)).toEqual(['produtos']);
        const r2 = await GrupoMemberService.pedirAcesso(membro, grupoId, 'produtos');
        expect(r2.ja_pedido).toBe(true);
        expect(await prisma.notificacao.count({ where: { usuario_id: creatorId, tipo: 'grupo_pedido_acesso' } })).toBe(1);
        // "entregas" is a knockable surface (one knock over the three entrega_* funcionalidades)
        const r3 = await GrupoMemberService.pedirAcesso(membro, grupoId, 'entregas');
        expect(r3.enviado).toBe(true);
        expect(await prisma.notificacao.count({ where: { usuario_id: creatorId, tipo: 'grupo_pedido_acesso' } })).toBe(2);
        expect((await GrupoMemberService.pedidosRecentes(membro, grupoId)).sort()).toEqual(['entregas', 'produtos']);
        // invalid funcionalidade / stranger
        await expect(GrupoMemberService.pedirAcesso(membro, grupoId, 'seguranca')).rejects.toThrow();
        const stranger = await makeUser('knock-stranger');
        await expect(GrupoMemberService.pedirAcesso(stranger, grupoId, 'produtos')).rejects.toThrow();
        await cleanupUser(stranger);
        void funcProdutosId;
      } finally {
        await prisma.notificacao.deleteMany({ where: { usuario_id: { in: [membro, creatorId] } } });
        await cleanupUser(membro);
      }
    });

    it('a member can leave (all grants revoked, creator notified); the creator cannot', async () => {
      const member = await makeUser('leave-1');
      const funcProdutosId = (await prisma.funcionalidade.findFirst({ where: { funcionalidade: 'produtos' } }))!.id;
      try {
        await GrupoMemberService.grantAccess({
          granterId: creatorId, grupoId, targetUserId: member,
          funcionalidadeId: funcPlantasId, acessoId: acessoVisualizarId,
        });
        await GrupoMemberService.acceptInvite(member, grupoId);
        await GrupoMemberService.grantAccess({
          granterId: creatorId, grupoId, targetUserId: member,
          funcionalidadeId: funcProdutosId, acessoId: acessoGerenciarId,
        });
        const r = await GrupoMemberService.leave(member, grupoId);
        expect(r.revoked).toBe(2);
        const list = await GrupoMemberService.listMembers(creatorId, grupoId);
        expect(list.find((m) => m.id === member)).toBeUndefined();
        await expect(GrupoMemberService.listMembers(member, grupoId)).rejects.toThrow();
        const n = await prisma.notificacao.findMany({ where: { usuario_id: creatorId, tipo: 'grupo_membro_saiu' } });
        expect(n.length).toBe(1);
        await expect(GrupoMemberService.leave(creatorId, grupoId)).rejects.toThrow(/não pode sair/);
      } finally {
        await prisma.notificacao.deleteMany({ where: { usuario_id: { in: [member, creatorId] } } });
        await cleanupUser(member);
      }
    });
  });
});
