import { describe, it, expect, beforeEach, afterEach } from '@jest/globals';
import { prisma } from '../../src/prismaClient';
import { GrupoService } from '../../src/services/grupo/grupoService';
import { GrupoWhatsappService } from '../../src/services/grupo/grupoWhatsappService';

async function makeUser(label: string): Promise<string> {
  const u = await prisma.usuario.create({
    data: { email: `test-${label}-${Date.now()}-${Math.random().toString(36).slice(2)}@example.com`, email_validado: true },
  });
  return u.id;
}

async function cleanupUser(userId: string) {
  const myGrupos = await prisma.grupo.findMany({ where: { created_by: userId }, select: { id: true } });
  for (const g of myGrupos) {
    await prisma.grupoWhatsapp.deleteMany({ where: { grupo_id: g.id } });
    await prisma.grupoNome.deleteMany({ where: { grupo_id: g.id } });
  }
  await prisma.grupoWhatsapp.deleteMany({ where: { OR: [{ added_by: userId }, { deleted_by: userId }] } });
  await prisma.grupoUsuarioFuncionalidadeAcesso.deleteMany({ where: { OR: [{ usuario_id: userId }, { granted_by: userId }] } });
  await prisma.grupo.deleteMany({ where: { created_by: userId } });
  await prisma.usuario.delete({ where: { id: userId } }).catch(() => {});
}

describe('GrupoWhatsappService', () => {
  let creatorId: string;
  let grupoId: string;

  beforeEach(async () => {
    creatorId = await makeUser('grupo-wa');
    const g = await GrupoService.create(creatorId, { nome: 'Test Grupo' });
    grupoId = g.id;
  });
  afterEach(async () => { await cleanupUser(creatorId); });

  it('stores phone numbers as digits-only', async () => {
    const result = await GrupoWhatsappService.add(creatorId, grupoId, '(11) 91234-5678');
    expect(result.whatsapp_number).toBe('11912345678');
  });

  it('accepts numbers with country code', async () => {
    const result = await GrupoWhatsappService.add(creatorId, grupoId, '+55 11 91234-5678');
    expect(result.whatsapp_number).toBe('5511912345678');
  });

  it('rejects fewer than 10 digits or more than 13', async () => {
    await expect(GrupoWhatsappService.add(creatorId, grupoId, '123456789')).rejects.toThrow('ao menos 10');
    await expect(GrupoWhatsappService.add(creatorId, grupoId, '12345678901234')).rejects.toThrow('muito longo');
  });

  it('list returns active rows desc by added_at, scoped to this grupo', async () => {
    await GrupoWhatsappService.add(creatorId, grupoId, '11912345678');
    await new Promise((r) => setTimeout(r, 5));
    await GrupoWhatsappService.add(creatorId, grupoId, '21987654321');

    const list = await GrupoWhatsappService.list(creatorId, grupoId);
    expect(list.map((w) => w.whatsapp_number)).toEqual(['21987654321', '11912345678']);
  });

  it('soft-deletes via deleted_at/deleted_by', async () => {
    const w = await GrupoWhatsappService.add(creatorId, grupoId, '11912345678');
    await GrupoWhatsappService.remove(creatorId, grupoId, w.id);
    const row = await prisma.grupoWhatsapp.findUnique({ where: { id: w.id } });
    expect(row?.deleted_at).not.toBeNull();
    expect(row?.deleted_by).toBe(creatorId);
  });

  it('refuses to remove a row from another grupo', async () => {
    const otherCreator = await makeUser('wa-other');
    try {
      const otherGrupo = await GrupoService.create(otherCreator, { nome: 'Other' });
      const otherWa = await GrupoWhatsappService.add(otherCreator, otherGrupo.id, '11999999999');
      await expect(GrupoWhatsappService.remove(creatorId, grupoId, otherWa.id)).rejects.toThrow();
    } finally {
      await cleanupUser(otherCreator);
    }
  });

  it('refuses non-managers', async () => {
    const stranger = await makeUser('wa-stranger');
    try {
      await expect(GrupoWhatsappService.add(stranger, grupoId, '11912345678')).rejects.toThrow();
    } finally {
      await cleanupUser(stranger);
    }
  });
});
