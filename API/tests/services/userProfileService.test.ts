import { describe, it, expect, beforeEach, afterEach } from '@jest/globals';
import { prisma } from '../../src/prismaClient';
import { UserProfileService } from '../../src/services/user/userProfileService';

describe('UserProfileService', () => {
  let testUserId: string;

  beforeEach(async () => {
    const user = await prisma.usuario.create({
      data: {
        email: `test-profile-${Date.now()}@example.com`,
        email_validado: true,
      },
    });
    testUserId = user.id;
  });

  afterEach(async () => {
    await prisma.usuarioImagem.deleteMany({ where: { usuario_id: testUserId } });
    await prisma.imagem.deleteMany({ where: { uploaded_by: testUserId } });
    await prisma.usuarioNome.deleteMany({ where: { usuario_id: testUserId } });
    await prisma.usuarioUsernameSlug.deleteMany({ where: { usuario_id: testUserId } });
    await prisma.usuario.delete({ where: { id: testUserId } }).catch(() => {});
  });

  describe('updateNome', () => {
    it('appends a new usuario_nome row and returns the trimmed name', async () => {
      const result = await UserProfileService.updateNome(testUserId, '  Maria  ');
      expect(result).toEqual({ nome: 'Maria' });

      const rows = await prisma.usuarioNome.findMany({ where: { usuario_id: testUserId } });
      expect(rows).toHaveLength(1);
      expect(rows[0].nome).toBe('Maria');
    });

    it('appends a second row for history (does not overwrite)', async () => {
      await UserProfileService.updateNome(testUserId, 'First');
      await UserProfileService.updateNome(testUserId, 'Second');

      const rows = await prisma.usuarioNome.findMany({
        where: { usuario_id: testUserId },
        orderBy: { timestamp: 'asc' },
      });
      expect(rows).toHaveLength(2);
      expect(rows.map((r) => r.nome)).toEqual(['First', 'Second']);
    });

    it('rejects names shorter than 2 characters', async () => {
      await expect(UserProfileService.updateNome(testUserId, 'a')).rejects.toThrow('ao menos 2 caracteres');
      await expect(UserProfileService.updateNome(testUserId, '   ')).rejects.toThrow('ao menos 2 caracteres');
    });

    it('rejects names longer than 255 characters', async () => {
      const long = 'a'.repeat(256);
      await expect(UserProfileService.updateNome(testUserId, long)).rejects.toThrow('muito longo');
    });
  });

  describe('updateSlug', () => {
    it('persists a normalized slug', async () => {
      const result = await UserProfileService.updateSlug(testUserId, '  Feirinha-Da-Casa  ');
      expect(result).toEqual({ username_slug: 'feirinha-da-casa' });

      const u = await prisma.usuario.findUnique({ where: { id: testUserId } });
      expect(u?.username_slug).toBe('feirinha-da-casa');
    });

    it('grava o histórico do @ para auditoria: uma linha por valor, re-salvar não duplica, backfill do @ anterior', async () => {
      await prisma.usuarioUsernameSlug.deleteMany({ where: { usuario_id: testUserId } });
      // Conta com @ definido ANTES da tabela existir (sem histórico) troca de @:
      // o antigo entra como 'backfill' e o novo como 'alteracao'.
      await prisma.usuario.update({ where: { id: testUserId }, data: { username_slug: 'slug-antigo' } });
      await UserProfileService.updateSlug(testUserId, 'slug-novo');
      let hist = await UserProfileService.slugHistorico(testUserId);
      expect(hist.map((h) => [h.username_slug, h.origem])).toEqual([['slug-novo', 'alteracao'], ['slug-antigo', 'backfill']]);
      expect(hist[0]!.registrado_por).toBe(testUserId);
      // Re-salvar o mesmo @ não gera linha.
      await UserProfileService.updateSlug(testUserId, 'slug-novo');
      expect((await UserProfileService.slugHistorico(testUserId)).length).toBe(2);
      // Outra troca: mais uma linha, mais recente primeiro.
      await UserProfileService.updateSlug(testUserId, 'slug-terceiro');
      hist = await UserProfileService.slugHistorico(testUserId);
      expect(hist.map((h) => h.username_slug)).toEqual(['slug-terceiro', 'slug-novo', 'slug-antigo']);
      expect(hist[0]!.timestamp.getTime()).toBeGreaterThanOrEqual(hist[1]!.timestamp.getTime());
    });

    it('allows the same user to re-set their own slug', async () => {
      await UserProfileService.updateSlug(testUserId, 'meu-slug');
      await expect(UserProfileService.updateSlug(testUserId, 'meu-slug')).resolves.toEqual({ username_slug: 'meu-slug' });
    });

    it('rejects a slug already taken by another user', async () => {
      const other = await prisma.usuario.create({
        data: { email: `test-profile-other-${Date.now()}@example.com`, username_slug: 'taken-slug' },
      });
      try {
        await expect(UserProfileService.updateSlug(testUserId, 'taken-slug')).rejects.toThrow('já está em uso');
      } finally {
        await prisma.usuario.delete({ where: { id: other.id } }).catch(() => {});
      }
    });

    it('rejects slugs with invalid characters', async () => {
      await expect(UserProfileService.updateSlug(testUserId, 'has spaces')).rejects.toThrow('letras minúsculas');
      await expect(UserProfileService.updateSlug(testUserId, 'underscore_no')).rejects.toThrow('letras minúsculas');
      await expect(UserProfileService.updateSlug(testUserId, 'dot.notation')).rejects.toThrow('letras minúsculas');
    });

    it('normalizes uppercase slugs to lowercase', async () => {
      const result = await UserProfileService.updateSlug(testUserId, 'UPPER');
      expect(result.username_slug).toBe('upper');
    });

    it('rejects slugs shorter than 2 chars or longer than 100', async () => {
      await expect(UserProfileService.updateSlug(testUserId, 'a')).rejects.toThrow('ao menos 2 caracteres');
      await expect(UserProfileService.updateSlug(testUserId, 'a'.repeat(101))).rejects.toThrow('muito longo');
    });
  });

  describe('setAvatar / getCurrentAvatarUrl', () => {
    async function createImagem(userId: string, url: string, deleted = false) {
      return prisma.imagem.create({
        data: {
          imagem_url: url,
          uploaded_by: userId,
          deleted,
        },
      });
    }

    it('marks an uploaded image as the user avatar and returns its URL', async () => {
      const img = await createImagem(testUserId, 'https://example.com/me.jpg');

      await UserProfileService.setAvatar(testUserId, img.id);

      const url = await UserProfileService.getCurrentAvatarUrl(testUserId);
      expect(url).toBe('https://example.com/me.jpg');
    });

    it('returns null when no avatar has been set', async () => {
      expect(await UserProfileService.getCurrentAvatarUrl(testUserId)).toBeNull();
    });

    it('returns the most recent avatar when multiple are set', async () => {
      const img1 = await createImagem(testUserId, 'https://example.com/old.jpg');
      const img2 = await createImagem(testUserId, 'https://example.com/new.jpg');

      await UserProfileService.setAvatar(testUserId, img1.id);
      await new Promise((r) => setTimeout(r, 5));
      await UserProfileService.setAvatar(testUserId, img2.id);

      expect(await UserProfileService.getCurrentAvatarUrl(testUserId)).toBe('https://example.com/new.jpg');
    });

    it('returns null when the linked avatar image is later marked deleted', async () => {
      const img = await createImagem(testUserId, 'https://example.com/me.jpg');
      await UserProfileService.setAvatar(testUserId, img.id);
      await prisma.imagem.update({ where: { id: img.id }, data: { deleted: true } });
      expect(await UserProfileService.getCurrentAvatarUrl(testUserId)).toBeNull();
    });

    it('rejects setting an avatar that is already marked deleted', async () => {
      const img = await createImagem(testUserId, 'https://example.com/gone.jpg', true);
      await expect(UserProfileService.setAvatar(testUserId, img.id)).rejects.toThrow();
    });

    it('rejects setting an avatar that is not owned by the user', async () => {
      const other = await prisma.usuario.create({
        data: { email: `test-profile-imgowner-${Date.now()}@example.com` },
      });
      const img = await createImagem(other.id, 'https://example.com/other.jpg');
      try {
        await expect(UserProfileService.setAvatar(testUserId, img.id)).rejects.toThrow('imagens que você mesmo enviou');
      } finally {
        await prisma.imagem.delete({ where: { id: img.id } }).catch(() => {});
        await prisma.usuario.delete({ where: { id: other.id } }).catch(() => {});
      }
    });

    it('rejects when the image does not exist', async () => {
      await expect(
        UserProfileService.setAvatar(testUserId, '00000000-0000-0000-0000-000000000000'),
      ).rejects.toThrow();
    });

    it('rejects when imagem_id is empty', async () => {
      await expect(UserProfileService.setAvatar(testUserId, '')).rejects.toThrow('imagem_id é obrigatório');
    });
  });

  describe('getFullProfile', () => {
    it('returns id, email, username_slug, latest nome, and avatar_url', async () => {
      await prisma.usuario.update({ where: { id: testUserId }, data: { username_slug: 'meu-perfil', website: 'https://x.com' } });
      await UserProfileService.updateNome(testUserId, 'First');
      await new Promise((r) => setTimeout(r, 5));
      await UserProfileService.updateNome(testUserId, 'Latest');

      const img = await prisma.imagem.create({
        data: { imagem_url: 'https://example.com/avatar.jpg', uploaded_by: testUserId },
      });
      await UserProfileService.setAvatar(testUserId, img.id);

      const profile = await UserProfileService.getFullProfile(testUserId);
      expect(profile.id).toBe(testUserId);
      expect(profile.username_slug).toBe('meu-perfil');
      expect(profile.website).toBe('https://x.com');
      expect(profile.nome).toBe('Latest');
      expect(profile.avatar_url).toBe('https://example.com/avatar.jpg');
    });

    it('returns null nome and avatar_url when none are set', async () => {
      const profile = await UserProfileService.getFullProfile(testUserId);
      expect(profile.nome).toBeNull();
      expect(profile.avatar_url).toBeNull();
    });

    it('throws NotFoundError when the user does not exist', async () => {
      await expect(
        UserProfileService.getFullProfile('00000000-0000-0000-0000-000000000000'),
      ).rejects.toThrow();
    });
  });
});
