import { describe, it, expect, beforeEach, afterEach } from '@jest/globals';
import { prisma } from '../../src/prismaClient';
import { GrupoService } from '../../src/services/grupo/grupoService';
import { GrupoImagemService } from '../../src/services/grupo/grupoImagemService';

async function makeUser(label: string): Promise<string> {
  const u = await prisma.usuario.create({
    data: { email: `test-${label}-${Date.now()}-${Math.random().toString(36).slice(2)}@example.com`, email_validado: true },
  });
  return u.id;
}

async function cleanupUser(userId: string) {
  const myGrupos = await prisma.grupo.findMany({ where: { created_by: userId }, select: { id: true } });
  for (const g of myGrupos) {
    await prisma.grupoImagem.deleteMany({ where: { grupo_id: g.id } });
    await prisma.grupoNome.deleteMany({ where: { grupo_id: g.id } });
  }
  await prisma.grupoImagem.deleteMany({ where: { created_by: userId } });
  await prisma.imagem.deleteMany({ where: { uploaded_by: userId } });
  await prisma.grupoUsuarioFuncionalidadeAcesso.deleteMany({ where: { OR: [{ usuario_id: userId }, { granted_by: userId }] } });
  await prisma.grupo.deleteMany({ where: { created_by: userId } });
  await prisma.usuario.delete({ where: { id: userId } }).catch(() => {});
}

async function createImagem(userId: string, url: string, deleted = false) {
  return prisma.imagem.create({
    data: { imagem_url: url, uploaded_by: userId, deleted },
  });
}

describe('GrupoImagemService', () => {
  let creatorId: string;
  let grupoId: string;

  beforeEach(async () => {
    creatorId = await makeUser('grupo-img');
    const g = await GrupoService.create(creatorId, { nome: 'Test Grupo' });
    grupoId = g.id;
  });
  afterEach(async () => { await cleanupUser(creatorId); });

  it('marks an uploaded image as the grupo logo and returns its URL', async () => {
    const img = await createImagem(creatorId, 'https://example.com/logo.jpg');
    await GrupoImagemService.setLogo(creatorId, grupoId, img.id);

    const url = await GrupoImagemService.getLogoUrl(creatorId, grupoId);
    expect(url).toBe('https://example.com/logo.jpg');
  });

  it('returns null when no logo has been set', async () => {
    expect(await GrupoImagemService.getLogoUrl(creatorId, grupoId)).toBeNull();
  });

  it('returns the most recent logo when multiple are set', async () => {
    const img1 = await createImagem(creatorId, 'https://example.com/old.jpg');
    const img2 = await createImagem(creatorId, 'https://example.com/new.jpg');
    await GrupoImagemService.setLogo(creatorId, grupoId, img1.id);
    await new Promise((r) => setTimeout(r, 5));
    await GrupoImagemService.setLogo(creatorId, grupoId, img2.id);

    expect(await GrupoImagemService.getLogoUrl(creatorId, grupoId)).toBe('https://example.com/new.jpg');
  });

  it('clearLogo appends a DELETE event so the URL resolves to null', async () => {
    const img = await createImagem(creatorId, 'https://example.com/logo.jpg');
    await GrupoImagemService.setLogo(creatorId, grupoId, img.id);
    await new Promise((r) => setTimeout(r, 5));
    await GrupoImagemService.clearLogo(creatorId, grupoId);

    expect(await GrupoImagemService.getLogoUrl(creatorId, grupoId)).toBeNull();

    // clearLogo soft-deletes the existing grupo_imagem row in place (sets
    // deleted=true), so there is still one row but its deleted flag is now true
    // and deleted_at / deleted_by are populated.
    const events = await prisma.grupoImagem.findMany({ where: { grupo_id: grupoId }, orderBy: { created_at: 'asc' } });
    expect(events).toHaveLength(1);
    expect(events[0].deleted).toBe(true);
    expect(events[0].deleted_by).toBe(creatorId);
    expect(events[0].deleted_at).not.toBeNull();
  });

  it('returns null when the latest linked image was later marked deleted', async () => {
    const img = await createImagem(creatorId, 'https://example.com/logo.jpg');
    await GrupoImagemService.setLogo(creatorId, grupoId, img.id);
    await prisma.imagem.update({ where: { id: img.id }, data: { deleted: true } });
    expect(await GrupoImagemService.getLogoUrl(creatorId, grupoId)).toBeNull();
  });

  it('refuses setting an image that is not owned by the user', async () => {
    const other = await makeUser('img-other');
    try {
      const img = await createImagem(other, 'https://example.com/x.jpg');
      await expect(GrupoImagemService.setLogo(creatorId, grupoId, img.id)).rejects.toThrow('imagens que você mesmo enviou');
    } finally {
      await cleanupUser(other);
    }
  });

  it('refuses non-managers', async () => {
    const stranger = await makeUser('img-stranger');
    try {
      const img = await createImagem(stranger, 'https://example.com/x.jpg');
      await expect(GrupoImagemService.setLogo(stranger, grupoId, img.id)).rejects.toThrow();
    } finally {
      await cleanupUser(stranger);
    }
  });

  it('clearLogo throws NotFoundError when no logo is currently set', async () => {
    await expect(GrupoImagemService.clearLogo(creatorId, grupoId)).rejects.toThrow();
  });
});
