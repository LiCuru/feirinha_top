import { describe, it, expect, beforeEach, afterEach } from '@jest/globals';
import { prisma } from '../../src/prismaClient';
import { UserSocialProfileService } from '../../src/services/user/userSocialProfileService';

describe('UserSocialProfileService', () => {
  let testUserId: string;

  beforeEach(async () => {
    const user = await prisma.usuario.create({
      data: { email: `test-social-${Date.now()}-${Math.random().toString(36).slice(2)}@example.com`, email_validado: true },
    });
    testUserId = user.id;
  });

  afterEach(async () => {
    await prisma.usuarioSocialProfile.deleteMany({ where: { usuario_id: testUserId } });
    await prisma.usuario.delete({ where: { id: testUserId } }).catch(() => {});
  });

  describe('add', () => {
    it('creates an active row with trimmed value', async () => {
      const result = await UserSocialProfileService.add(testUserId, '  https://instagram.com/x  ');
      expect(result.social_profile).toBe('https://instagram.com/x');

      const row = await prisma.usuarioSocialProfile.findUnique({ where: { id: result.id } });
      expect(row?.deleted_at).toBeNull();
      expect(row?.added_by).toBe(testUserId);
    });

    it('rejects an empty value', async () => {
      await expect(UserSocialProfileService.add(testUserId, '')).rejects.toThrow('vazio');
      await expect(UserSocialProfileService.add(testUserId, '   ')).rejects.toThrow('vazio');
    });

    it('accepts only URLs: adds https:// when missing, rejects handles and unsafe schemes', async () => {
      const semEsquema = await UserSocialProfileService.add(testUserId, 'instagram.com/maria');
      expect(semEsquema.social_profile).toBe('https://instagram.com/maria');

      for (const ruim of ['@maria', 'maria', 'javascript:alert(1)', 'https://banco.com@golpe.com/x', 'ftp://site.com/a', 'meu perfil.com']) {
        await expect(UserSocialProfileService.add(testUserId, ruim)).rejects.toThrow('endereço (URL)');
      }
    });

    it('rejects a value longer than 255 characters', async () => {
      await expect(UserSocialProfileService.add(testUserId, 'a'.repeat(256))).rejects.toThrow('muito longo');
    });
  });

  describe('list', () => {
    it('returns active profiles ordered by added_at desc', async () => {
      await UserSocialProfileService.add(testUserId, 'https://exemplo.com/first');
      await new Promise((r) => setTimeout(r, 5));
      await UserSocialProfileService.add(testUserId, 'https://exemplo.com/second');

      const list = await UserSocialProfileService.list(testUserId);
      expect(list.map((s) => s.social_profile)).toEqual(['https://exemplo.com/second', 'https://exemplo.com/first']);
    });

    it('excludes soft-deleted rows', async () => {
      const a = await UserSocialProfileService.add(testUserId, 'https://exemplo.com/kept');
      const b = await UserSocialProfileService.add(testUserId, 'https://exemplo.com/removed');
      await UserSocialProfileService.remove(testUserId, b.id);

      const list = await UserSocialProfileService.list(testUserId);
      expect(list.map((s) => s.id)).toEqual([a.id]);
    });

    it('does not leak other users\' rows', async () => {
      const other = await prisma.usuario.create({
        data: { email: `test-social-other-${Date.now()}@example.com` },
      });
      try {
        await UserSocialProfileService.add(other.id, 'https://exemplo.com/other-user');
        await UserSocialProfileService.add(testUserId, 'https://exemplo.com/mine');

        const list = await UserSocialProfileService.list(testUserId);
        expect(list.map((s) => s.social_profile)).toEqual(['https://exemplo.com/mine']);
      } finally {
        await prisma.usuarioSocialProfile.deleteMany({ where: { usuario_id: other.id } });
        await prisma.usuario.delete({ where: { id: other.id } }).catch(() => {});
      }
    });
  });

  describe('remove', () => {
    it('soft-deletes by setting deleted_at and deleted_by', async () => {
      const created = await UserSocialProfileService.add(testUserId, 'https://exemplo.com/gone');
      await UserSocialProfileService.remove(testUserId, created.id);

      const row = await prisma.usuarioSocialProfile.findUnique({ where: { id: created.id } });
      expect(row).not.toBeNull();
      expect(row?.deleted_at).not.toBeNull();
      expect(row?.deleted_by).toBe(testUserId);
    });

    it('refuses to remove a row that belongs to another user', async () => {
      const other = await prisma.usuario.create({
        data: { email: `test-social-other-${Date.now()}@example.com` },
      });
      const otherSocial = await UserSocialProfileService.add(other.id, 'https://exemplo.com/theirs');
      try {
        await expect(UserSocialProfileService.remove(testUserId, otherSocial.id)).rejects.toThrow();

        const row = await prisma.usuarioSocialProfile.findUnique({ where: { id: otherSocial.id } });
        expect(row?.deleted_at).toBeNull();
      } finally {
        await prisma.usuarioSocialProfile.deleteMany({ where: { usuario_id: other.id } });
        await prisma.usuario.delete({ where: { id: other.id } }).catch(() => {});
      }
    });

    it('refuses a double-delete', async () => {
      const s = await UserSocialProfileService.add(testUserId, 'https://exemplo.com/x');
      await UserSocialProfileService.remove(testUserId, s.id);
      await expect(UserSocialProfileService.remove(testUserId, s.id)).rejects.toThrow();
    });

    it('throws ValidationError on empty id', async () => {
      await expect(UserSocialProfileService.remove(testUserId, '')).rejects.toThrow('obrigatório');
    });
  });
});
