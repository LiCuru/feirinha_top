import { describe, it, expect, beforeEach, afterEach } from '@jest/globals';
import { prisma } from '../../src/prismaClient';
import { GrupoService } from '../../src/services/grupo/grupoService';
import { GrupoSocialProfileService } from '../../src/services/grupo/grupoSocialProfileService';

async function makeUser(label: string): Promise<string> {
  const u = await prisma.usuario.create({
    data: { email: `test-${label}-${Date.now()}-${Math.random().toString(36).slice(2)}@example.com`, email_validado: true },
  });
  return u.id;
}

async function cleanupUser(userId: string) {
  const myGrupos = await prisma.grupo.findMany({ where: { created_by: userId }, select: { id: true } });
  for (const g of myGrupos) {
    await prisma.grupoSocialProfile.deleteMany({ where: { grupo_id: g.id } });
    await prisma.grupoNome.deleteMany({ where: { grupo_id: g.id } });
  }
  await prisma.grupoSocialProfile.deleteMany({ where: { OR: [{ added_by: userId }, { deleted_by: userId }] } });
  await prisma.grupoUsuarioFuncionalidadeAcesso.deleteMany({ where: { OR: [{ usuario_id: userId }, { granted_by: userId }] } });
  await prisma.grupo.deleteMany({ where: { created_by: userId } });
  await prisma.usuario.delete({ where: { id: userId } }).catch(() => {});
}

describe('GrupoSocialProfileService', () => {
  let creatorId: string;
  let grupoId: string;

  beforeEach(async () => {
    creatorId = await makeUser('grupo-social');
    const g = await GrupoService.create(creatorId, { nome: 'Test Grupo' });
    grupoId = g.id;
  });
  afterEach(async () => { await cleanupUser(creatorId); });

  describe('add', () => {
    it('creates an active row with trimmed value', async () => {
      const result = await GrupoSocialProfileService.add(creatorId, grupoId, '  https://instagram.com/x  ');
      expect(result.social_profile).toBe('https://instagram.com/x');

      const row = await prisma.grupoSocialProfile.findUnique({ where: { id: result.id } });
      expect(row?.deleted_at).toBeNull();
      expect(row?.added_by).toBe(creatorId);
    });

    it('rejects empty value', async () => {
      await expect(GrupoSocialProfileService.add(creatorId, grupoId, '   ')).rejects.toThrow('vazio');
    });

    it('refuses non-managers', async () => {
      const stranger = await makeUser('soc-stranger');
      try {
        await expect(GrupoSocialProfileService.add(stranger, grupoId, 'x')).rejects.toThrow();
      } finally {
        await cleanupUser(stranger);
      }
    });
  });

  describe('list', () => {
    it('returns active profiles ordered by added_at desc', async () => {
      await GrupoSocialProfileService.add(creatorId, grupoId, 'https://instagram.com/first');
      await new Promise((r) => setTimeout(r, 5));
      await GrupoSocialProfileService.add(creatorId, grupoId, 'https://instagram.com/second');

      const list = await GrupoSocialProfileService.list(creatorId, grupoId);
      expect(list.map((s) => s.social_profile)).toEqual(['https://instagram.com/second', 'https://instagram.com/first']);
    });

    it('excludes soft-deleted rows and rows from other grupos', async () => {
      const otherCreator = await makeUser('soc-other');
      try {
        const otherGrupo = await GrupoService.create(otherCreator, { nome: 'Other' });
        await GrupoSocialProfileService.add(otherCreator, otherGrupo.id, 'https://instagram.com/other-grupo');
        const a = await GrupoSocialProfileService.add(creatorId, grupoId, 'https://instagram.com/kept');
        const b = await GrupoSocialProfileService.add(creatorId, grupoId, 'https://instagram.com/gone');
        await GrupoSocialProfileService.remove(creatorId, grupoId, b.id);

        const list = await GrupoSocialProfileService.list(creatorId, grupoId);
        expect(list.map((s) => s.id)).toEqual([a.id]);
      } finally {
        await cleanupUser(otherCreator);
      }
    });
  });

  describe('remove', () => {
    it('soft-deletes via deleted_at/deleted_by', async () => {
      const created = await GrupoSocialProfileService.add(creatorId, grupoId, 'https://instagram.com/gone');
      await GrupoSocialProfileService.remove(creatorId, grupoId, created.id);

      const row = await prisma.grupoSocialProfile.findUnique({ where: { id: created.id } });
      expect(row?.deleted_at).not.toBeNull();
      expect(row?.deleted_by).toBe(creatorId);
    });

    it('refuses double-delete', async () => {
      const s = await GrupoSocialProfileService.add(creatorId, grupoId, 'https://instagram.com/x');
      await GrupoSocialProfileService.remove(creatorId, grupoId, s.id);
      await expect(GrupoSocialProfileService.remove(creatorId, grupoId, s.id)).rejects.toThrow();
    });

    it('refuses removing a row that belongs to another grupo', async () => {
      const otherCreator = await makeUser('soc-other2');
      try {
        const otherGrupo = await GrupoService.create(otherCreator, { nome: 'Other' });
        const otherSocial = await GrupoSocialProfileService.add(otherCreator, otherGrupo.id, 'https://instagram.com/theirs');
        await expect(
          GrupoSocialProfileService.remove(creatorId, grupoId, otherSocial.id),
        ).rejects.toThrow();
      } finally {
        await cleanupUser(otherCreator);
      }
    });
  });
});
