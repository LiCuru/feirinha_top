import { describe, it, expect, beforeEach, afterEach } from '@jest/globals';
import { prisma } from '../../src/prismaClient';
import { UserWhatsappService } from '../../src/services/user/userWhatsappService';

describe('UserWhatsappService', () => {
  let testUserId: string;

  beforeEach(async () => {
    const user = await prisma.usuario.create({
      data: { email: `test-wa-${Date.now()}-${Math.random().toString(36).slice(2)}@example.com`, email_validado: true },
    });
    testUserId = user.id;
  });

  afterEach(async () => {
    await prisma.usuarioWhatsapp.deleteMany({ where: { usuario_id: testUserId } });
    await prisma.usuario.delete({ where: { id: testUserId } }).catch(() => {});
  });

  describe('add', () => {
    it('stores phone numbers as digits-only (strips formatting)', async () => {
      const result = await UserWhatsappService.add(testUserId, '(11) 91234-5678');
      expect(result.whatsapp_number).toBe('11912345678');
    });

    it('accepts a number with country code', async () => {
      const result = await UserWhatsappService.add(testUserId, '+55 (11) 91234-5678');
      expect(result.whatsapp_number).toBe('5511912345678');
    });

    it('rejects fewer than 10 digits', async () => {
      await expect(UserWhatsappService.add(testUserId, '123456789')).rejects.toThrow('ao menos 10');
    });

    it('rejects more than 13 digits', async () => {
      await expect(UserWhatsappService.add(testUserId, '12345678901234')).rejects.toThrow('muito longo');
    });

    it('rejects when normalized to empty', async () => {
      await expect(UserWhatsappService.add(testUserId, '---')).rejects.toThrow('ao menos 10');
    });
  });

  describe('list', () => {
    it('returns active numbers ordered by added_at desc', async () => {
      await UserWhatsappService.add(testUserId, '11912345678');
      await new Promise((r) => setTimeout(r, 5));
      await UserWhatsappService.add(testUserId, '21987654321');

      const list = await UserWhatsappService.list(testUserId);
      expect(list.map((w) => w.whatsapp_number)).toEqual(['21987654321', '11912345678']);
    });

    it('excludes soft-deleted rows', async () => {
      const a = await UserWhatsappService.add(testUserId, '11912345678');
      const b = await UserWhatsappService.add(testUserId, '21987654321');
      await UserWhatsappService.remove(testUserId, a.id);

      const list = await UserWhatsappService.list(testUserId);
      expect(list.map((w) => w.id)).toEqual([b.id]);
    });

    it('does not leak other users\' numbers', async () => {
      const other = await prisma.usuario.create({
        data: { email: `test-wa-other-${Date.now()}@example.com` },
      });
      try {
        await UserWhatsappService.add(other.id, '11999999999');
        await UserWhatsappService.add(testUserId, '21988888888');

        const list = await UserWhatsappService.list(testUserId);
        expect(list.map((w) => w.whatsapp_number)).toEqual(['21988888888']);
      } finally {
        await prisma.usuarioWhatsapp.deleteMany({ where: { usuario_id: other.id } });
        await prisma.usuario.delete({ where: { id: other.id } }).catch(() => {});
      }
    });
  });

  describe('remove', () => {
    it('soft-deletes via deleted_at / deleted_by', async () => {
      const w = await UserWhatsappService.add(testUserId, '11912345678');
      await UserWhatsappService.remove(testUserId, w.id);

      const row = await prisma.usuarioWhatsapp.findUnique({ where: { id: w.id } });
      expect(row?.deleted_at).not.toBeNull();
      expect(row?.deleted_by).toBe(testUserId);
    });

    it('refuses to remove a row owned by another user', async () => {
      const other = await prisma.usuario.create({
        data: { email: `test-wa-other-${Date.now()}@example.com` },
      });
      const otherWa = await UserWhatsappService.add(other.id, '11999999999');
      try {
        await expect(UserWhatsappService.remove(testUserId, otherWa.id)).rejects.toThrow();

        const row = await prisma.usuarioWhatsapp.findUnique({ where: { id: otherWa.id } });
        expect(row?.deleted_at).toBeNull();
      } finally {
        await prisma.usuarioWhatsapp.deleteMany({ where: { usuario_id: other.id } });
        await prisma.usuario.delete({ where: { id: other.id } }).catch(() => {});
      }
    });

    it('refuses a double-delete', async () => {
      const w = await UserWhatsappService.add(testUserId, '11912345678');
      await UserWhatsappService.remove(testUserId, w.id);
      await expect(UserWhatsappService.remove(testUserId, w.id)).rejects.toThrow();
    });

    it('throws ValidationError on empty id', async () => {
      await expect(UserWhatsappService.remove(testUserId, '')).rejects.toThrow('obrigatório');
    });
  });
});
