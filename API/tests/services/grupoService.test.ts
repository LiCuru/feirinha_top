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
  // grupo_nome rows reference modified_by; clean them via grupo cascade
  const myGrupos = await prisma.grupo.findMany({ where: { created_by: userId }, select: { id: true } });
  for (const g of myGrupos) {
    await prisma.grupoNome.deleteMany({ where: { grupo_id: g.id } });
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
      expect(nomeRows[0].modified_by).toBe(creatorId);
      expect(nomeRows[0].modification_type).toBe('CREATE');
    });

    it('rejects names shorter than 2 characters', async () => {
      await expect(GrupoService.create(creatorId, { nome: 'a' })).rejects.toThrow('ao menos 2 caracteres');
    });

    it('rejects an invalid slug pattern', async () => {
      await expect(GrupoService.create(creatorId, { nome: 'TestG', slug: 'has spaces' })).rejects.toThrow();
    });

    it('rejects a slug already in use by another grupo', async () => {
      await GrupoService.create(creatorId, { nome: 'First', slug: 'taken-slug' });
      await expect(GrupoService.create(creatorId, { nome: 'Second', slug: 'taken-slug' })).rejects.toThrow('em uso');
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
        prisma.funcionalidade.findFirst({ where: { funcionalidade: 'enderecos' } }),
        prisma.acesso.findFirst({ where: { acesso: 'read' } }),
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

    const rows = await prisma.grupoNome.findMany({ where: { grupo_id: grupo.id }, orderBy: { timestamp: 'asc' } });
    expect(rows).toHaveLength(2);
    expect(rows[1].nome).toBe('Renomeado');
    expect(rows[1].modification_type).toBe('UPDATE');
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

  it('canManage returns true for a user with grupos/manage grupo grant', async () => {
    const member = await makeUser('auth-member');
    try {
      const grupo = await GrupoService.create(creatorId, { nome: 'TestG' });
      const [func, acesso] = await Promise.all([
        prisma.funcionalidade.findFirst({ where: { funcionalidade: 'grupos' } }),
        prisma.acesso.findFirst({ where: { acesso: 'manage' } }),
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

  it('canView returns true for any user with at least one active grant', async () => {
    const viewer = await makeUser('auth-viewer');
    try {
      const grupo = await GrupoService.create(creatorId, { nome: 'TestG' });
      const [func, acesso] = await Promise.all([
        prisma.funcionalidade.findFirst({ where: { funcionalidade: 'enderecos' } }),
        prisma.acesso.findFirst({ where: { acesso: 'read' } }),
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
