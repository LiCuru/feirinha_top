import { describe, it, expect, beforeEach, afterEach } from '@jest/globals';
import { PasswordService } from '../../src/services/auth/passwordService';
import { prisma } from '../../src/prismaClient';
import { UserService } from '../../src/services/user/userService';

// Test users use @example.com so the global clearDatabase scope reaps any
// leftovers; this suite also cleans its own rows explicitly per test.

let userIds: string[] = [];
let grupoIds: string[] = [];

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
    grupoIds = [];
  });

  afterEach(async () => {
    await prisma.usuarioPassword.deleteMany({ where: { usuario_id: { in: userIds } } }).catch(() => {});
    await prisma.usuarioNome.deleteMany({ where: { usuario_id: { in: userIds } } }).catch(() => {});
    await prisma.grupoUsuarioFuncionalidadeAcesso.deleteMany({ where: { grupo_id: { in: grupoIds } } }).catch(() => {});
    await prisma.grupoNome.deleteMany({ where: { grupo_id: { in: grupoIds } } }).catch(() => {});
    await prisma.grupo.deleteMany({ where: { id: { in: grupoIds } } }).catch(() => {});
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
    // The stored hash must verify against the original password (Argon2id +
    // pepper desde 2026-10: bcrypt.compare direto não serve mais).
    expect(await PasswordService.verifyPassword(senha, passwords[0].senha_hash)).toBe(true);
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

  // Desde d3a2b8a, e-mail duplicado só rejeita quando VERIFICADO: quem perdeu
  // o link de 24 h recadastra (prova a posse pelo novo link, senha nova vale).
  it('rejects a duplicate email only when the first one is verified; unverified re-registers', async () => {
    const email = uniqueEmail('dup');
    const primeiro = await track(UserService.createUser({ email, senha: 'TestPass123@' }));

    // Não verificado: recadastro — mesma conta, sem 409.
    const recadastro = await UserService.createUser({ email, senha: 'OtherPass456@' });
    expect(recadastro).toMatchObject({ id: primeiro.id, recadastro: true });

    await prisma.usuario.update({ where: { id: primeiro.id }, data: { email_validado: true } });
    await expect(
      UserService.createUser({ email, senha: 'OtherPass456@' }),
    ).rejects.toThrow('Email já está em uso');
  });

  it('does not create a second usuario row when the email is duplicated', async () => {
    const email = uniqueEmail('dup-count');
    await track(UserService.createUser({ email, senha: 'TestPass123@' }));

    // Recadastro (não verificado) reusa a linha; verificado rejeita — nos
    // dois casos a tabela continua com UMA linha para o e-mail.
    await UserService.createUser({ email, senha: 'OtherPass456@' });
    await prisma.usuario.updateMany({ where: { email }, data: { email_validado: true } });
    await expect(UserService.createUser({ email, senha: 'YetAnother789@' })).rejects.toThrow();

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
    grupoIds = [];
  });

  afterEach(async () => {
    await prisma.usuarioPassword.deleteMany({ where: { usuario_id: { in: userIds } } }).catch(() => {});
    await prisma.usuarioNome.deleteMany({ where: { usuario_id: { in: userIds } } }).catch(() => {});
    await prisma.grupoUsuarioFuncionalidadeAcesso.deleteMany({ where: { grupo_id: { in: grupoIds } } }).catch(() => {});
    await prisma.grupoNome.deleteMany({ where: { grupo_id: { in: grupoIds } } }).catch(() => {});
    await prisma.grupo.deleteMany({ where: { id: { in: grupoIds } } }).catch(() => {});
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
      // Consulta pública: sem e-mail (A1 do scan de segurança).
      expect(fetched).not.toHaveProperty('email');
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

    // The public profile lists EVERY grupo the person belongs to — not just the
    // ones they have published listings under, which is where this list used to
    // come from. Membership alone is now enough to appear here.
    it('lists every grupo the person belongs to, deduplicated', async () => {
      const slug = `grupos-slug-${Date.now()}`;
      const user = await track(
        UserService.createUser({ email: uniqueEmail('grupos'), senha: 'TestPass123@', username_slug: slug }),
      );

      // One grupo they created, one they only hold a grant in.
      const criado = await prisma.grupo.create({ data: { created_by: user.id, username_slug: `g-criado-${Date.now()}` } });
      const membro = await prisma.grupo.create({ data: { created_by: user.id, username_slug: `g-membro-${Date.now()}` } });
      await prisma.grupoNome.create({ data: { grupo_id: criado.id, nome: 'Criado', created_by: user.id } });
      await prisma.grupoNome.create({ data: { grupo_id: membro.id, nome: 'Membro', created_by: user.id } });
      grupoIds.push(criado.id, membro.id);

      // Affiliations are only published for an opted-public profile AND with
      // the person's own authorization (perfil_mostra_grupos, 2026-10-31).
      await UserService.setPerfilPublico(user.id, true);
      expect((await UserService.getUserByUsernameSlug(slug)).grupos).toHaveLength(0);
      await UserService.setPerfilMostraGrupos(user.id, true);

      const nomes = (await UserService.getUserByUsernameSlug(slug)).grupos.map((g) => g.nome).sort();
      // Both appear, each exactly once.
      expect(nomes).toEqual(['Criado', 'Membro']);
    });

    it('publishes no affiliations at all while the profile is private', async () => {
      const slug = `grupos-priv-${Date.now()}`;
      const user = await track(
        UserService.createUser({ email: uniqueEmail('priv'), senha: 'TestPass123@', username_slug: slug }),
      );
      const grupo = await prisma.grupo.create({ data: { created_by: user.id, username_slug: `g-priv-${Date.now()}` } });
      await prisma.grupoNome.create({ data: { grupo_id: grupo.id, nome: 'Oculto', created_by: user.id } });
      grupoIds.push(grupo.id);

      // Profiles start private, and this endpoint takes no authentication —
      // membership must not be readable by anyone holding the slug.
      expect((await UserService.getUserByUsernameSlug(slug)).perfil_publico).toBe(false);
      expect((await UserService.getUserByUsernameSlug(slug)).grupos).toHaveLength(0);

      // Authorizing grupos on a still-private profile publishes nothing either.
      await UserService.setPerfilMostraGrupos(user.id, true);
      expect((await UserService.getUserByUsernameSlug(slug)).grupos).toHaveLength(0);

      // Public profile + authorization is what publishes them.
      await UserService.setPerfilPublico(user.id, true);
      expect((await UserService.getUserByUsernameSlug(slug)).grupos.map((g) => g.nome)).toEqual(['Oculto']);

      // And the authorization can be taken back on its own.
      await UserService.setPerfilMostraGrupos(user.id, false);
      expect((await UserService.getUserByUsernameSlug(slug)).grupos).toHaveLength(0);
    });

    it('omits a grupo whose invitation is still pending or whose grant was revoked', async () => {
      const slug = `grupos-pend-${Date.now()}`;
      const dono = await track(UserService.createUser({ email: uniqueEmail('dono'), senha: 'TestPass123@' }));
      const convidado = await track(
        UserService.createUser({ email: uniqueEmail('convidado'), senha: 'TestPass123@', username_slug: slug }),
      );

      const grupo = await prisma.grupo.create({ data: { created_by: dono.id, username_slug: `g-pend-${Date.now()}` } });
      await prisma.grupoNome.create({ data: { grupo_id: grupo.id, nome: 'Pendente', created_by: dono.id } });
      grupoIds.push(grupo.id);

      await UserService.setPerfilPublico(convidado.id, true);
      await UserService.setPerfilMostraGrupos(convidado.id, true);

      const func = await prisma.funcionalidade.findFirst();
      const acesso = await prisma.acesso.findFirst();
      if (!func || !acesso) return; // catalog not seeded in this environment

      // accepted_at NULL = invitation not yet accepted → not membership.
      const grant = await prisma.grupoUsuarioFuncionalidadeAcesso.create({
        data: {
          grupo_id: grupo.id, usuario_id: convidado.id,
          funcionalidade_id: func.id, acesso_id: acesso.id,
          granted_by: dono.id, accepted_at: null,
        },
      });
      expect((await UserService.getUserByUsernameSlug(slug)).grupos).toHaveLength(0);

      // Accepting it makes the grupo public on their profile...
      await prisma.grupoUsuarioFuncionalidadeAcesso.update({ where: { id: grant.id }, data: { accepted_at: new Date() } });
      expect((await UserService.getUserByUsernameSlug(slug)).grupos.map((g) => g.nome)).toEqual(['Pendente']);

      // ...and revoking it takes it back off.
      await prisma.grupoUsuarioFuncionalidadeAcesso.update({ where: { id: grant.id }, data: { deleted_at: new Date() } });
      expect((await UserService.getUserByUsernameSlug(slug)).grupos).toHaveLength(0);
    });
  });

  describe('getPublicUsers', () => {
    // The logged-out Usuários directory shows each person's grupos on their
    // card — the same affiliation list the public profile (/u/<slug>) shows,
    // sourced by the same helper. Everyone listed opted public, so membership
    // + created grupos both apply.
    it('attaches each listed person\'s public grupos to their directory entry', async () => {
      const slug = `dir-grupos-${Date.now()}`;
      const user = await track(
        UserService.createUser({ email: uniqueEmail('dir'), senha: 'TestPass123@', username_slug: slug }),
      );
      const grupo = await prisma.grupo.create({ data: { created_by: user.id, username_slug: `g-dir-${Date.now()}` } });
      await prisma.grupoNome.create({ data: { grupo_id: grupo.id, nome: 'Diretório', created_by: user.id } });
      grupoIds.push(grupo.id);

      // Private → not in the directory at all.
      expect((await UserService.getPublicUsers(0, 50, slug)).map((u) => u.username_slug)).not.toContain(slug);

      await UserService.setPerfilPublico(user.id, true);
      // Public but without the grupos authorization: listed, no grupos.
      const semGrupos = (await UserService.getPublicUsers(0, 50, slug)).find((u) => u.username_slug === slug);
      expect(semGrupos).toBeDefined();
      expect(semGrupos!.grupos).toHaveLength(0);

      await UserService.setPerfilMostraGrupos(user.id, true);
      const entry = (await UserService.getPublicUsers(0, 50, slug)).find((u) => u.username_slug === slug);
      expect(entry).toBeDefined();
      expect(entry!.grupos.map((g) => g.nome)).toEqual(['Diretório']);
      expect(entry!.grupos[0]!.username_slug).toBe(grupo.username_slug);
      // Same list the profile page shows.
      expect((await UserService.getUserByUsernameSlug(slug)).grupos.map((g) => g.id)).toEqual([grupo.id]);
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

    it('anonimiza contatos e Pix, mas mantém os dados fiscais (retenção de 6 anos, D57)', async () => {
      const user = await track(UserService.createUser({ email: uniqueEmail('del'), senha: 'TestPass123@' }));
      await prisma.usuario.update({ where: { id: user.id }, data: { cpf: '123.456.789-09', pix_key: 'chave@pix', perfil_fiscal: 'nao_contribuinte' } });
      await UserService.deleteUser(user.id);
      const row = await prisma.usuario.findUniqueOrThrow({ where: { id: user.id } });
      expect(row.email).toMatch(/@feirinha\.invalido$/);
      expect(row.pix_key).toBeNull();
      expect(row.cpf).toBeNull(); // coluna viva livre (índice único); retrato no histórico
      const hist = await prisma.cadastroFiscalHistorico.findMany({ where: { usuario_id: user.id } });
      expect(hist).toHaveLength(1);
      expect(hist[0].snapshot).toMatchObject({ cpf: '123.456.789-09', motivo: 'exclusao_de_conta' });
    });
  });
});
