import { describe, it, expect, beforeEach, afterEach } from '@jest/globals';
import { prisma } from '../../src/prismaClient';
import { GrupoService } from '../../src/services/grupo/grupoService';
import { GrupoNomeService } from '../../src/services/grupo/grupoNomeService';
import { GrupoAuthService } from '../../src/services/grupo/grupoAuthService';

async function makeUser(label: string): Promise<string> {
  const u = await prisma.usuario.create({
    data: { email: `test-${label}-${Date.now()}-${Math.random().toString(36).slice(2)}@example.com`, email_validado: true },
  });
  return u.id;
}

async function cleanupUser(userId: string) {
  await prisma.grupoUsuarioFuncionalidadeAcesso.deleteMany({ where: { OR: [{ usuario_id: userId }, { granted_by: userId }] } });
  await prisma.usuarioFuncionalidadeAcesso.deleteMany({ where: { OR: [{ usuario_id: userId }, { granted_by: userId }] } });
  // grupo_nome is append-only history keyed by created_by; clean via grupo cascade
  const myGrupos = await prisma.grupo.findMany({ where: { created_by: userId }, select: { id: true } });
  for (const g of myGrupos) {
    await prisma.grupoNome.deleteMany({ where: { grupo_id: g.id } });
    await prisma.grupoUsernameSlug.deleteMany({ where: { grupo_id: g.id } });
  }
  await prisma.grupo.deleteMany({ where: { created_by: userId } });
  await prisma.usuario.delete({ where: { id: userId } }).catch(() => {});
}

describe('GrupoService', () => {
  let creatorId: string;

  beforeEach(async () => {
    creatorId = await makeUser('grupo');
  });

  afterEach(async () => {
    await cleanupUser(creatorId);
  });

  describe('create', () => {
    it('creates a grupo with name + slug + cnpj + pix + is_vendedor and an initial nome row', async () => {
      const grupo = await GrupoService.create(creatorId, {
        nome: 'Feirinha da Vila',
        slug: 'feirinha-vila',
        cnpj: '12.345.678/0001-99',
        pix_key: 'feirinha@example.com',
        pix_key_type: 'email',
        is_vendedor: true,
      });

      expect(grupo.nome).toBe('Feirinha da Vila');
      expect(grupo.username_slug).toBe('feirinha-vila');
      expect(grupo.cnpj).toBe('12.345.678/0001-99');
      expect(grupo.pix_key).toBe('feirinha@example.com');
      expect(grupo.pix_key_type).toBe('email');
      expect(grupo.is_vendedor).toBe(true);
      expect(grupo.can_manage).toBe(true);
      expect(grupo.created_by).toBe(creatorId);

      const nomeRows = await prisma.grupoNome.findMany({ where: { grupo_id: grupo.id } });
      expect(nomeRows).toHaveLength(1);
      expect(nomeRows[0].nome).toBe('Feirinha da Vila');
      expect(nomeRows[0].created_by).toBe(creatorId);
    });

    it('rejects names shorter than 2 characters', async () => {
      await expect(GrupoService.create(creatorId, { nome: 'a' })).rejects.toThrow('ao menos 2 caracteres');
    });

    it('rejects an invalid slug pattern', async () => {
      await expect(GrupoService.create(creatorId, { nome: 'TestG', slug: 'has spaces' })).rejects.toThrow();
    });

    it('histórico do @ para auditoria: criação, troca, re-salvar não duplica, backfill do @ anterior', async () => {
      const g = await GrupoService.create(creatorId, { nome: 'Slug Hist', slug: 'grupo-hist-a' });
      let hist = await GrupoService.slugHistorico(g.id);
      expect(hist.map((h) => [h.username_slug, h.origem])).toEqual([['grupo-hist-a', 'criacao']]);
      await GrupoService.update(g.id, creatorId, { slug: 'grupo-hist-b' });
      await GrupoService.update(g.id, creatorId, { slug: 'grupo-hist-b' });
      hist = await GrupoService.slugHistorico(g.id);
      expect(hist.map((h) => h.username_slug)).toEqual(['grupo-hist-b', 'grupo-hist-a']);
      expect(hist[0]!.origem).toBe('alteracao');
      expect(hist[0]!.registrado_por).toBe(creatorId);
      // Grupo anterior à tabela (sem histórico) troca de @: o antigo entra como backfill.
      await prisma.grupoUsernameSlug.deleteMany({ where: { grupo_id: g.id } });
      await GrupoService.update(g.id, creatorId, { slug: 'grupo-hist-c' });
      hist = await GrupoService.slugHistorico(g.id);
      expect(hist.map((h) => [h.username_slug, h.origem])).toEqual([['grupo-hist-c', 'alteracao'], ['grupo-hist-b', 'backfill']]);
    });

    it('rejects a slug already in use by another grupo', async () => {
      await GrupoService.create(creatorId, { nome: 'First', slug: 'taken-slug' });
      await expect(GrupoService.create(creatorId, { nome: 'Second', slug: 'taken-slug' })).rejects.toThrow('em uso');
    });

    it('rejects a slug reserved by the system (collides with a route)', async () => {
      await expect(GrupoService.create(creatorId, { nome: 'TestG', slug: 'admin' })).rejects.toThrow('reservado');
      await expect(GrupoService.create(creatorId, { nome: 'TestG', slug: 'login' })).rejects.toThrow('reservado');
    });

    it('rejects a slug already in use by a user (cross-namespace uniqueness)', async () => {
      const slug = `shared-create-${Date.now()}`;
      const user = await prisma.usuario.create({
        data: { email: `slug-owner-${Date.now()}@example.com`, username_slug: slug },
      });
      try {
        await expect(GrupoService.create(creatorId, { nome: 'TestG', slug })).rejects.toThrow('em uso');
      } finally {
        await prisma.usuario.delete({ where: { id: user.id } }).catch(() => {});
      }
    });

    it('rejects an unknown pix_key_type', async () => {
      await expect(
        GrupoService.create(creatorId, { nome: 'TestG', pix_key: 'a', pix_key_type: 'cartao' }),
      ).rejects.toThrow('inválido');
    });
  });

  describe('listMine', () => {
    it('returns only grupos the user is creator of or has a grant on', async () => {
      const otherCreator = await makeUser('listmine-other');
      try {
        const mine = await GrupoService.create(creatorId, { nome: 'Mine' });
        await GrupoService.create(otherCreator, { nome: 'Theirs' });

        const list = await GrupoService.listMine(creatorId);
        expect(list.map((g) => g.id)).toEqual([mine.id]);
        expect(list[0].is_creator).toBe(true);
      } finally {
        await cleanupUser(otherCreator);
      }
    });

    it('includes grupos where the user has an active grupo grant', async () => {
      const otherCreator = await makeUser('listmine-other2');
      const otherGrupo = await GrupoService.create(otherCreator, { nome: 'Their Grupo' });

      // Use any funcionalidade/acesso pair (we just need a row)
      const [func, acesso] = await Promise.all([
        prisma.funcionalidade.findFirst({ where: { funcionalidade: 'producao' } }),
        prisma.acesso.findFirst({ where: { acesso: 'visualizar' } }),
      ]);
      try {
        await prisma.grupoUsuarioFuncionalidadeAcesso.create({
          data: {
            grupo_id: otherGrupo.id,
            usuario_id: creatorId,
            funcionalidade_id: func!.id,
            acesso_id: acesso!.id,
            granted_by: otherCreator,
          },
        });

        const list = await GrupoService.listMine(creatorId);
        expect(list.map((g) => g.id).sort()).toEqual([otherGrupo.id].sort());
        expect(list[0].is_creator).toBe(false);
      } finally {
        await prisma.grupoUsuarioFuncionalidadeAcesso.deleteMany({ where: { grupo_id: otherGrupo.id } });
        await cleanupUser(otherCreator);
      }
    });
  });

  describe('getById', () => {
    it('returns grupo data with current nome and can_manage=true for creator', async () => {
      const created = await GrupoService.create(creatorId, { nome: 'TestG' });
      const fetched = await GrupoService.getById(created.id, creatorId);
      expect(fetched.id).toBe(created.id);
      expect(fetched.can_manage).toBe(true);
    });

    it('throws ForbiddenError when viewer is neither creator nor has any grant', async () => {
      const stranger = await makeUser('stranger');
      try {
        const created = await GrupoService.create(creatorId, { nome: 'TestG' });
        await expect(GrupoService.getById(created.id, stranger)).rejects.toThrow();
      } finally {
        await cleanupUser(stranger);
      }
    });
  });

  // Vitrine pública do grupo — espelha o usuario.perfil_publico, mas nasce
  // TRUE: a página do grupo sempre foi aberta e um default FALSE tiraria do ar
  // todo grupo já existente.
  describe('perfil_publico', () => {
    it('nasce público e alterna pela edição', async () => {
      const created = await GrupoService.create(creatorId, { nome: 'TestG' });
      expect(created.perfil_publico).toBe(true);

      const fechado = await GrupoService.update(created.id, creatorId, { perfil_publico: false });
      expect(fechado.perfil_publico).toBe(false);

      const reaberto = await GrupoService.update(created.id, creatorId, { perfil_publico: true });
      expect(reaberto.perfil_publico).toBe(true);
    });

    it('grupo privado recolhe os contatos públicos da vitrine', async () => {
      const created = await GrupoService.create(creatorId, { nome: 'TestG', slug: `priv-${Date.now()}` });
      await prisma.grupoWhatsapp.create({
        data: { grupo_id: created.id, whatsapp_number: '11999999999', publico: true, added_by: creatorId },
      });

      const aberto = await GrupoService.getPublicBySlug(created.username_slug!);
      expect(aberto.perfil_publico).toBe(true);
      expect(aberto.whatsapps).toHaveLength(1);

      await GrupoService.update(created.id, creatorId, { perfil_publico: false });
      const fechado = await GrupoService.getPublicBySlug(created.username_slug!);
      expect(fechado.perfil_publico).toBe(false);
      // O contato segue marcado `publico`, mas o portão do grupo está fechado.
      expect(fechado.whatsapps).toHaveLength(0);
    });
  });

  describe('getPublicBySlug com @ antigo', () => {
    it('resolve um @ antigo pelo histórico e devolve o @ atual', async () => {
      const created = await GrupoService.create(creatorId, { nome: 'Assoc', slug: 'assoc-antiga' });
      await GrupoService.update(created.id, creatorId, { slug: 'assoc-nova' });

      // Link espalhado antes da troca (bio do Instagram) continua chegando.
      const porAntigo = await GrupoService.getPublicBySlug('assoc-antiga');
      expect(porAntigo.id).toBe(created.id);
      expect(porAntigo.username_slug).toBe('assoc-nova');
    });

    it('o dono atual de um @ ganha de quem já o teve', async () => {
      const a = await GrupoService.create(creatorId, { nome: 'Grupo A', slug: 'slug-disputado' });
      await GrupoService.update(a.id, creatorId, { slug: 'slug-liberado' });
      const b = await GrupoService.create(creatorId, { nome: 'Grupo B', slug: 'slug-disputado' });

      expect((await GrupoService.getPublicBySlug('slug-disputado')).id).toBe(b.id);
      expect((await GrupoService.getPublicBySlug('slug-liberado')).id).toBe(a.id);
    });

    it('@ que nunca existiu continua 404', async () => {
      await expect(GrupoService.getPublicBySlug('nunca-existiu-xyz')).rejects.toThrow('Grupo');
    });
  });

  describe('update', () => {
    it('updates editable fields and returns refreshed data', async () => {
      const created = await GrupoService.create(creatorId, { nome: 'TestG' });
      const updated = await GrupoService.update(created.id, creatorId, {
        slug: 'new-slug',
        cnpj: '99.999.999/0001-99',
        pix_key: '11999999999',
        pix_key_type: 'telefone',
        is_vendedor: true,
      });
      expect(updated.username_slug).toBe('new-slug');
      expect(updated.cnpj).toBe('99.999.999/0001-99');
      expect(updated.pix_key_type).toBe('telefone');
      expect(updated.is_vendedor).toBe(true);
    });

    it('clears fields when null is passed', async () => {
      const created = await GrupoService.create(creatorId, { nome: 'TestG', cnpj: '123' });
      const updated = await GrupoService.update(created.id, creatorId, { cnpj: null });
      expect(updated.cnpj).toBeNull();
    });

    it('refuses update from a non-manager', async () => {
      const stranger = await makeUser('stranger-update');
      try {
        const created = await GrupoService.create(creatorId, { nome: 'TestG' });
        await expect(GrupoService.update(created.id, stranger, { cnpj: '123' })).rejects.toThrow();
      } finally {
        await cleanupUser(stranger);
      }
    });

    it('allows update from a member holding a perfil/gerenciar grant', async () => {
      const member = await makeUser('perfil-editor');
      try {
        const created = await GrupoService.create(creatorId, { nome: 'TestG' });
        const [func, acesso] = await Promise.all([
          prisma.funcionalidade.findFirst({ where: { funcionalidade: 'perfil' } }),
          prisma.acesso.findFirst({ where: { acesso: 'gerenciar' } }),
        ]);
        await prisma.grupoUsuarioFuncionalidadeAcesso.create({
          data: {
            grupo_id: created.id,
            usuario_id: member,
            funcionalidade_id: func!.id,
            acesso_id: acesso!.id,
            granted_by: creatorId,
          },
        });
        const updated = await GrupoService.update(created.id, member, { cnpj: '11.222.333/0001-44' });
        expect(updated.cnpj).toBe('11.222.333/0001-44');
      } finally {
        await cleanupUser(member);
      }
    });

    it('refuses update from a member holding only a plantas grant', async () => {
      const member = await makeUser('plantas-only');
      try {
        const created = await GrupoService.create(creatorId, { nome: 'TestG' });
        const [func, acesso] = await Promise.all([
          prisma.funcionalidade.findFirst({ where: { funcionalidade: 'producao' } }),
          prisma.acesso.findFirst({ where: { acesso: 'gerenciar' } }),
        ]);
        await prisma.grupoUsuarioFuncionalidadeAcesso.create({
          data: {
            grupo_id: created.id,
            usuario_id: member,
            funcionalidade_id: func!.id,
            acesso_id: acesso!.id,
            granted_by: creatorId,
          },
        });
        await expect(GrupoService.update(created.id, member, { cnpj: '123' })).rejects.toThrow();
      } finally {
        await cleanupUser(member);
      }
    });

    it('rejects a slug already in use by another grupo', async () => {
      const otherCreator = await makeUser('slug-conflict');
      try {
        await GrupoService.create(otherCreator, { nome: 'AAA', slug: 'taken' });
        const mine = await GrupoService.create(creatorId, { nome: 'BBB' });
        await expect(GrupoService.update(mine.id, creatorId, { slug: 'taken' })).rejects.toThrow('em uso');
      } finally {
        await cleanupUser(otherCreator);
      }
    });

    it('rejects updating to a reserved slug', async () => {
      const mine = await GrupoService.create(creatorId, { nome: 'TestG' });
      await expect(GrupoService.update(mine.id, creatorId, { slug: 'admin' })).rejects.toThrow('reservado');
    });

    it('rejects updating to a slug already in use by a user', async () => {
      const slug = `shared-update-${Date.now()}`;
      const user = await prisma.usuario.create({
        data: { email: `slug-owner-upd-${Date.now()}@example.com`, username_slug: slug },
      });
      try {
        const mine = await GrupoService.create(creatorId, { nome: 'BBB' });
        await expect(GrupoService.update(mine.id, creatorId, { slug })).rejects.toThrow('em uso');
      } finally {
        await prisma.usuario.delete({ where: { id: user.id } }).catch(() => {});
      }
    });

    it('clears the slug when null is passed', async () => {
      const created = await GrupoService.create(creatorId, { nome: 'TestG', slug: 'with-slug' });
      const updated = await GrupoService.update(created.id, creatorId, { slug: null });
      expect(updated.username_slug).toBeNull();
    });
  });
});

describe('GrupoNomeService', () => {
  let creatorId: string;

  beforeEach(async () => {
    creatorId = await makeUser('nome-svc');
  });
  afterEach(async () => {
    await cleanupUser(creatorId);
  });

  it('appends a new grupo_nome row and returns the trimmed name', async () => {
    const grupo = await GrupoService.create(creatorId, { nome: 'Inicial' });
    await new Promise((r) => setTimeout(r, 5));
    const result = await GrupoNomeService.update(grupo.id, creatorId, '  Renomeado  ');
    expect(result).toEqual({ nome: 'Renomeado' });

    const rows = await prisma.grupoNome.findMany({ where: { grupo_id: grupo.id }, orderBy: { created_at: 'asc' } });
    expect(rows).toHaveLength(2);
    expect(rows[1].nome).toBe('Renomeado');
    // grupo_nome is append-only history; the latest row IS the current name.
    expect(rows[1].created_by).toBe(creatorId);
  });

  it('refuses update from non-manager', async () => {
    const stranger = await makeUser('nome-stranger');
    try {
      const grupo = await GrupoService.create(creatorId, { nome: 'TestG' });
      await expect(GrupoNomeService.update(grupo.id, stranger, 'Try')).rejects.toThrow();
    } finally {
      await cleanupUser(stranger);
    }
  });

  it('rejects names shorter than 2 chars', async () => {
    const grupo = await GrupoService.create(creatorId, { nome: 'TestG' });
    await expect(GrupoNomeService.update(grupo.id, creatorId, 'a')).rejects.toThrow('ao menos 2');
  });
});

describe('GrupoAuthService', () => {
  let creatorId: string;

  beforeEach(async () => {
    creatorId = await makeUser('auth-svc');
  });
  afterEach(async () => {
    await cleanupUser(creatorId);
  });

  it('canManage returns true for the creator', async () => {
    const grupo = await GrupoService.create(creatorId, { nome: 'TestG' });
    expect(await GrupoAuthService.canManage(creatorId, grupo.id)).toBe(true);
  });

  it('canManage returns false for an unrelated user', async () => {
    const stranger = await makeUser('auth-stranger');
    try {
      const grupo = await GrupoService.create(creatorId, { nome: 'TestG' });
      expect(await GrupoAuthService.canManage(stranger, grupo.id)).toBe(false);
    } finally {
      await cleanupUser(stranger);
    }
  });

  it('canManage returns true for a root admin (seguranca/gerenciar grant)', async () => {
    const admin = await makeUser('auth-rootadmin');
    try {
      const grupo = await GrupoService.create(creatorId, { nome: 'TestG' });
      const [func, acesso] = await Promise.all([
        prisma.funcionalidade.findFirst({ where: { funcionalidade: 'seguranca' } }),
        prisma.acesso.findFirst({ where: { acesso: 'gerenciar' } }),
      ]);
      // Root admin is a user-level grant, not a grupo-level grant.
      await prisma.usuarioFuncionalidadeAcesso.create({
        data: {
          usuario_id: admin,
          funcionalidade_id: func!.id,
          acesso_id: acesso!.id,
          granted_by: creatorId,
        },
      });

      expect(await GrupoAuthService.canManage(admin, grupo.id)).toBe(true);
    } finally {
      await cleanupUser(admin);
    }
  });

  it('canManage returns false for a member with only a grupo-level grant', async () => {
    const member = await makeUser('auth-member');
    try {
      const grupo = await GrupoService.create(creatorId, { nome: 'TestG' });
      const [func, acesso] = await Promise.all([
        prisma.funcionalidade.findFirst({ where: { funcionalidade: 'producao' } }),
        prisma.acesso.findFirst({ where: { acesso: 'gerenciar' } }),
      ]);
      await prisma.grupoUsuarioFuncionalidadeAcesso.create({
        data: {
          grupo_id: grupo.id,
          usuario_id: member,
          funcionalidade_id: func!.id,
          acesso_id: acesso!.id,
          granted_by: creatorId,
        },
      });

      // A plantas grant makes the user a member (canView), but managing the
      // grupo profile needs perfil/gerenciar (or being creator / root admin).
      expect(await GrupoAuthService.canManage(member, grupo.id)).toBe(false);
      expect(await GrupoAuthService.canView(member, grupo.id)).toBe(true);
    } finally {
      await cleanupUser(member);
    }
  });

  it('canManage returns true for a member with a perfil/gerenciar grupo grant', async () => {
    const member = await makeUser('auth-perfil-manager');
    try {
      const grupo = await GrupoService.create(creatorId, { nome: 'TestG' });
      const [func, acesso] = await Promise.all([
        prisma.funcionalidade.findFirst({ where: { funcionalidade: 'perfil' } }),
        prisma.acesso.findFirst({ where: { acesso: 'gerenciar' } }),
      ]);
      await prisma.grupoUsuarioFuncionalidadeAcesso.create({
        data: {
          grupo_id: grupo.id,
          usuario_id: member,
          funcionalidade_id: func!.id,
          acesso_id: acesso!.id,
          granted_by: creatorId,
        },
      });
      expect(await GrupoAuthService.canManage(member, grupo.id)).toBe(true);
    } finally {
      await cleanupUser(member);
    }
  });

  it('canManage returns false for a member with only perfil/visualizar', async () => {
    const member = await makeUser('auth-perfil-viewer');
    try {
      const grupo = await GrupoService.create(creatorId, { nome: 'TestG' });
      const [func, acesso] = await Promise.all([
        prisma.funcionalidade.findFirst({ where: { funcionalidade: 'perfil' } }),
        prisma.acesso.findFirst({ where: { acesso: 'visualizar' } }),
      ]);
      await prisma.grupoUsuarioFuncionalidadeAcesso.create({
        data: {
          grupo_id: grupo.id,
          usuario_id: member,
          funcionalidade_id: func!.id,
          acesso_id: acesso!.id,
          granted_by: creatorId,
        },
      });
      // perfil/visualizar is read-only — managing the profile needs gerenciar.
      expect(await GrupoAuthService.canManage(member, grupo.id)).toBe(false);
    } finally {
      await cleanupUser(member);
    }
  });

  it('canView returns true for any user with at least one active grant', async () => {
    const viewer = await makeUser('auth-viewer');
    try {
      const grupo = await GrupoService.create(creatorId, { nome: 'TestG' });
      const [func, acesso] = await Promise.all([
        prisma.funcionalidade.findFirst({ where: { funcionalidade: 'producao' } }),
        prisma.acesso.findFirst({ where: { acesso: 'visualizar' } }),
      ]);
      await prisma.grupoUsuarioFuncionalidadeAcesso.create({
        data: {
          grupo_id: grupo.id,
          usuario_id: viewer,
          funcionalidade_id: func!.id,
          acesso_id: acesso!.id,
          granted_by: creatorId,
        },
      });

      expect(await GrupoAuthService.canView(viewer, grupo.id)).toBe(true);
      expect(await GrupoAuthService.canManage(viewer, grupo.id)).toBe(false);
    } finally {
      await cleanupUser(viewer);
    }
  });
});
