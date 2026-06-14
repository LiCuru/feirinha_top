import { describe, it, expect, beforeEach, afterEach } from '@jest/globals';
import bcrypt from 'bcrypt';
import { prisma } from '../../src/prismaClient';
import { UserService } from '../../src/services/user/userService';

// Test users use @example.com so the global clearDatabase scope reaps any
// leftovers; this suite also cleans its own rows explicitly per test.

let userIds: string[] = [];

function uniqueEmail(label: string): string {
  return `test-usersvc-${label}-${Date.now()}-${Math.random().toString(36).slice(2)}@example.com`;
}

async function track<T extends { id: string }>(promise: Promise<T>): Promise<T> {
  const created = await promise;
  userIds.push(created.id);
  return created;
}

describe('UserService.createUser', () => {
  beforeEach(() => {
    userIds = [];
  });

  afterEach(async () => {
    await prisma.usuarioPassword.deleteMany({ where: { usuario_id: { in: userIds } } }).catch(() => {});
    await prisma.usuarioNome.deleteMany({ where: { usuario_id: { in: userIds } } }).catch(() => {});
    await prisma.usuario.deleteMany({ where: { id: { in: userIds } } }).catch(() => {});
  });

  it('creates a user and returns id, email, slug and email_validado', async () => {
    const email = uniqueEmail('basic');
    const result = await track(UserService.createUser({ email, senha: 'TestPass123@' }));

    expect(result.id).toBeTruthy();
    expect(result.email).toBe(email);
    expect(result.email_validado).toBe(false);
  });

  it('persists the usuario row in the database', async () => {
    const email = uniqueEmail('persist');
    const result = await track(UserService.createUser({ email, senha: 'TestPass123@' }));

    const row = await prisma.usuario.findUnique({ where: { id: result.id } });
    expect(row).not.toBeNull();
    expect(row!.email).toBe(email);
    expect(row!.email_validado).toBe(false);
    expect(row!.banned).toBe(false);
  });

  it('creates exactly one usuario_password row with a hashed password', async () => {
    const senha = 'TestPass123@';
    const result = await track(UserService.createUser({ email: uniqueEmail('pw'), senha }));

    const passwords = await prisma.usuarioPassword.findMany({ where: { usuario_id: result.id } });
    expect(passwords).toHaveLength(1);

    // The raw password must never be stored.
    expect(passwords[0].senha_hash).not.toBe(senha);
    // The stored hash must verify against the original password.
    expect(await bcrypt.compare(senha, passwords[0].senha_hash)).toBe(true);
    expect(passwords[0].created_by).toBe(result.id);
  });

  it('stores the optional username_slug when provided', async () => {
    const slug = `user-slug-${Date.now()}`;
    const result = await track(
      UserService.createUser({ email: uniqueEmail('slug'), senha: 'TestPass123@', username_slug: slug }),
    );

    expect(result.username_slug).toBe(slug);
    const row = await prisma.usuario.findUnique({ where: { id: result.id } });
    expect(row!.username_slug).toBe(slug);
  });

  it('stores optional cpf and website fields', async () => {
    const result = await track(
      UserService.createUser({
        email: uniqueEmail('extra'),
        senha: 'TestPass123@',
        cpf: '123.456.789-00',
        website: 'https://horta.example.com',
      }),
    );

    const row = await prisma.usuario.findUnique({ where: { id: result.id } });
    expect(row!.cpf).toBe('123.456.789-00');
    expect(row!.website).toBe('https://horta.example.com');
  });

  it('leaves username_slug null when none is provided', async () => {
    const result = await track(UserService.createUser({ email: uniqueEmail('noslug'), senha: 'TestPass123@' }));
    const row = await prisma.usuario.findUnique({ where: { id: result.id } });
    expect(row!.username_slug).toBeNull();
  });

  it('rejects a duplicate email', async () => {
    const email = uniqueEmail('dup');
    await track(UserService.createUser({ email, senha: 'TestPass123@' }));

    await expect(
      UserService.createUser({ email, senha: 'OtherPass456@' }),
    ).rejects.toThrow('Email já está em uso');
  });

  it('does not create a second usuario row when the email is duplicated', async () => {
    const email = uniqueEmail('dup-count');
    await track(UserService.createUser({ email, senha: 'TestPass123@' }));

    await expect(UserService.createUser({ email, senha: 'OtherPass456@' })).rejects.toThrow();

    const rows = await prisma.usuario.findMany({ where: { email } });
    expect(rows).toHaveLength(1);
  });

  it('creates the user as not banned and not email-verified by default', async () => {
    const result = await track(UserService.createUser({ email: uniqueEmail('defaults'), senha: 'TestPass123@' }));
    const row = await prisma.usuario.findUnique({ where: { id: result.id } });
    expect(row!.email_validado).toBe(false);
    expect(row!.banned).toBe(false);
    expect(row!.deleted).toBe(false);
  });
});

describe('UserService — read / update / delete', () => {
  beforeEach(() => {
    userIds = [];
  });

  afterEach(async () => {
    await prisma.usuarioPassword.deleteMany({ where: { usuario_id: { in: userIds } } }).catch(() => {});
    await prisma.usuarioNome.deleteMany({ where: { usuario_id: { in: userIds } } }).catch(() => {});
    await prisma.usuario.deleteMany({ where: { id: { in: userIds } } }).catch(() => {});
  });

  // ── READ ────────────────────────────────────────────────────────────────────
  describe('getUsuarioById', () => {
    it('returns the user with its latest name', async () => {
      const user = await track(UserService.createUser({ email: uniqueEmail('byid'), senha: 'TestPass123@' }));
      await prisma.usuarioNome.create({ data: { usuario_id: user.id, nome: 'Primeiro' } });
      await new Promise((r) => setTimeout(r, 5));
      await prisma.usuarioNome.create({ data: { usuario_id: user.id, nome: 'Atual' } });

      const fetched = await UserService.getUsuarioById(user.id);
      expect(fetched.id).toBe(user.id);
      expect(fetched.email).toBe(user.email);
      expect(fetched.nome).toBe('Atual');
    });

    it('returns a null name when the user has no name row', async () => {
      const user = await track(UserService.createUser({ email: uniqueEmail('noname'), senha: 'TestPass123@' }));
      const fetched = await UserService.getUsuarioById(user.id);
      expect(fetched.nome).toBeNull();
    });

    it('throws NotFoundError for an unknown id', async () => {
      await expect(
        UserService.getUsuarioById('00000000-0000-0000-0000-000000000000'),
      ).rejects.toThrow('não encontrado');
    });
  });

  describe('getUserByUsernameSlug', () => {
    it('returns the user matching the slug', async () => {
      const slug = `read-slug-${Date.now()}`;
      const user = await track(
        UserService.createUser({ email: uniqueEmail('byslug'), senha: 'TestPass123@', username_slug: slug }),
      );
      const fetched = await UserService.getUserByUsernameSlug(slug);
      expect(fetched.id).toBe(user.id);
      expect(fetched.username_slug).toBe(slug);
      // The public by-slug lookup exposes the opt-in storefront flag; default off.
      expect(fetched.perfil_publico).toBe(false);
    });

    it('throws NotFoundError for an unknown slug', async () => {
      await expect(
        UserService.getUserByUsernameSlug(`missing-slug-${Date.now()}`),
      ).rejects.toThrow('não encontrado');
    });
  });

  describe('setPerfilPublico', () => {
    it('toggles the public-profile flag on and off, persisting each change', async () => {
      const user = await track(UserService.createUser({
        email: uniqueEmail('publico'), senha: 'TestPass123@', username_slug: `publico-slug-${Date.now()}`,
      }));

      // New users start private.
      const fresh = await prisma.usuario.findUnique({ where: { id: user.id }, select: { perfil_publico: true } });
      expect(fresh!.perfil_publico).toBe(false);

      const on = await UserService.setPerfilPublico(user.id, true);
      expect(on.perfil_publico).toBe(true);
      expect((await prisma.usuario.findUnique({ where: { id: user.id }, select: { perfil_publico: true } }))!.perfil_publico).toBe(true);
      // The public by-slug lookup now reports it as public.
      expect((await UserService.getUserByUsernameSlug(on.username_slug!)).perfil_publico).toBe(true);

      const off = await UserService.setPerfilPublico(user.id, false);
      expect(off.perfil_publico).toBe(false);
      expect((await prisma.usuario.findUnique({ where: { id: user.id }, select: { perfil_publico: true } }))!.perfil_publico).toBe(false);
    });
  });

  // ── UPDATE ──────────────────────────────────────────────────────────────────
  describe('updateUsuario', () => {
    it('updates the website field', async () => {
      const user = await track(UserService.createUser({ email: uniqueEmail('upd-web'), senha: 'TestPass123@' }));
      const updated = await UserService.updateUsuario(user.id, { website: 'https://nova.example.com' });
      expect(updated.website).toBe('https://nova.example.com');

      const row = await prisma.usuario.findUnique({ where: { id: user.id } });
      expect(row!.website).toBe('https://nova.example.com');
    });

    it('updates the username_slug', async () => {
      const user = await track(UserService.createUser({ email: uniqueEmail('upd-slug'), senha: 'TestPass123@' }));
      const slug = `updated-slug-${Date.now()}`;
      const updated = await UserService.updateUsuario(user.id, { username_slug: slug });
      expect(updated.username_slug).toBe(slug);
    });
  });

  describe('verifyEmail', () => {
    it('flips email_validado to true', async () => {
      const user = await track(UserService.createUser({ email: uniqueEmail('verify'), senha: 'TestPass123@' }));
      expect(user.email_validado).toBe(false);

      const verified = await UserService.verifyEmail(user.id);
      expect(verified.email_validado).toBe(true);

      const row = await prisma.usuario.findUnique({ where: { id: user.id } });
      expect(row!.email_validado).toBe(true);
    });
  });

  // ── DELETE ──────────────────────────────────────────────────────────────────
  describe('deleteUser', () => {
    it('soft-deletes the user by setting deleted_at', async () => {
      const user = await track(UserService.createUser({ email: uniqueEmail('del'), senha: 'TestPass123@' }));
      const deleted = await UserService.deleteUser(user.id);
      expect(deleted.deleted_at).not.toBeNull();

      // Soft delete: the row still exists, just flagged.
      const row = await prisma.usuario.findUnique({ where: { id: user.id } });
      expect(row).not.toBeNull();
      expect(row!.deleted_at).not.toBeNull();
    });
  });
});
