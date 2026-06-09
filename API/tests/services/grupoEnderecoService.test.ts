import { describe, it, expect, beforeEach, afterEach, jest } from '@jest/globals';
import { prisma } from '../../src/prismaClient';
import { GrupoService } from '../../src/services/grupo/grupoService';
import { GrupoEnderecoService } from '../../src/services/grupo/grupoEnderecoService';
import axios from 'axios';

jest.mock('axios');
const mockedAxios = axios as jest.Mocked<typeof axios>;

const mockViaCep = { cep: '01310-100', logradouro: 'Av. Paulista', complemento: '', bairro: 'Bela Vista', localidade: 'São Paulo', uf: 'SP', ibge: '3550308' };
const mockBrasil = { cep: '01310100', state: 'SP', city: 'São Paulo', neighborhood: 'Bela Vista', street: 'Av. Paulista', service: 'brasilapi', location: { type: 'Point', coordinates: { longitude: '-46.6395571', latitude: '-23.5613991' } } };
const mockIbge = [{ id: 35, sigla: 'SP', nome: 'São Paulo', regiao: { id: 3, sigla: 'SE', nome: 'Sudeste' } }];

function mockHappy() {
  mockedAxios.get.mockImplementation((url: string) => {
    if (url.includes('viacep.com.br'))    return Promise.resolve({ data: mockViaCep } as any);
    if (url.includes('brasilapi.com.br')) return Promise.resolve({ data: mockBrasil } as any);
    if (url.includes('ibge.gov.br'))      return Promise.resolve({ data: mockIbge } as any);
    return Promise.reject(new Error('Unknown URL'));
  });
}

async function makeUser(label: string): Promise<string> {
  const u = await prisma.usuario.create({
    data: { email: `test-${label}-${Date.now()}-${Math.random().toString(36).slice(2)}@example.com`, email_validado: true },
  });
  return u.id;
}

async function cleanupUser(userId: string) {
  await prisma.grupoEndereco.deleteMany({ where: { OR: [{ created_by: userId }, { grupo: { created_by: userId } }] } });
  await prisma.endereco.deleteMany({ where: { created_by: userId } });
  await prisma.grupoUsuarioFuncionalidadeAcesso.deleteMany({ where: { OR: [{ usuario_id: userId }, { granted_by: userId }] } });
  const myGrupos = await prisma.grupo.findMany({ where: { created_by: userId }, select: { id: true } });
  for (const g of myGrupos) await prisma.grupoNome.deleteMany({ where: { grupo_id: g.id } });
  await prisma.grupo.deleteMany({ where: { created_by: userId } });
  await prisma.usuario.delete({ where: { id: userId } }).catch(() => {});
}

describe('GrupoEnderecoService', () => {
  let creatorId: string;
  let grupoId: string;

  beforeEach(async () => {
    creatorId = await makeUser('grupo-end');
    const g = await GrupoService.create(creatorId, { nome: 'Test Grupo' });
    grupoId = g.id;
    jest.clearAllMocks();
  });

  afterEach(async () => {
    await cleanupUser(creatorId);
  });

  describe('previewCep', () => {
    it('returns enriched CEP info without persisting anything', async () => {
      mockHappy();
      const preview = await GrupoEnderecoService.previewCep(creatorId, grupoId, '01310100');
      expect(preview.cep).toBe('01310100');
      expect(preview.logradouro).toBe('Av. Paulista');
      const stored = await prisma.endereco.findMany({ where: { created_by: creatorId } });
      expect(stored).toHaveLength(0);
    });

    it('refuses preview from a non-viewer', async () => {
      const stranger = await makeUser('preview-stranger');
      try {
        await expect(
          GrupoEnderecoService.previewCep(stranger, grupoId, '01310100'),
        ).rejects.toThrow();
      } finally {
        await cleanupUser(stranger);
      }
    });
  });

  describe('add / list / remove', () => {
    it('creates an endereco and a CREATE event linking it to the grupo', async () => {
      mockHappy();
      const created = await GrupoEnderecoService.add(creatorId, grupoId, '01310100', 'Sala 5', 'Sede');
      expect(created.cep).toBe('01310100');
      expect(created.complemento).toBe('Sala 5');
      expect(created.nome).toBe('Sede');

      const events = await prisma.grupoEndereco.findMany({ where: { grupo_id: grupoId } });
      expect(events).toHaveLength(1);
      expect(events[0].deleted).toBe(false);
      expect(events[0].created_by).toBe(creatorId);
    });

    it('lists active addresses (most recent first), excludes deleted ones', async () => {
      mockHappy();
      const e1 = await GrupoEnderecoService.add(creatorId, grupoId, '01310100', undefined, 'A');
      await new Promise((r) => setTimeout(r, 5));
      const e2 = await GrupoEnderecoService.add(creatorId, grupoId, '01310100', undefined, 'B');
      await new Promise((r) => setTimeout(r, 5));
      await GrupoEnderecoService.remove(creatorId, grupoId, e1.id);

      const list = await GrupoEnderecoService.list(creatorId, grupoId);
      expect(list.map((e) => e.id)).toEqual([e2.id]);
    });

    it('soft-delete: remove flags the link row deleted without erasing the endereco', async () => {
      mockHappy();
      const e = await GrupoEnderecoService.add(creatorId, grupoId, '01310100');
      await GrupoEnderecoService.remove(creatorId, grupoId, e.id);

      // grupo_endereco's remove() soft-deletes the existing link row in place
      // (sets deleted=true + deleted_at + deleted_by). The underlying endereco
      // row is never touched and stays addressable for historical reads.
      const events = await prisma.grupoEndereco.findMany({
        where: { grupo_id: grupoId, endereco_id: e.id },
        orderBy: { created_at: 'asc' },
      });
      expect(events).toHaveLength(1);
      expect(events[0].deleted).toBe(true);
      expect(events[0].deleted_by).toBe(creatorId);
      expect(events[0].deleted_at).not.toBeNull();

      const stillExists = await prisma.endereco.findUnique({ where: { id: e.id } });
      expect(stillExists).not.toBeNull();
    });

    it('refuses add/remove from a non-manager', async () => {
      const stranger = await makeUser('end-stranger');
      try {
        mockHappy();
        await expect(GrupoEnderecoService.add(stranger, grupoId, '01310100')).rejects.toThrow();
        const e = await GrupoEnderecoService.add(creatorId, grupoId, '01310100');
        await expect(GrupoEnderecoService.remove(stranger, grupoId, e.id)).rejects.toThrow();
      } finally {
        await cleanupUser(stranger);
      }
    });

    it('throws NotFoundError when removing an unknown endereco', async () => {
      await expect(
        GrupoEnderecoService.remove(creatorId, grupoId, '00000000-0000-0000-0000-000000000000'),
      ).rejects.toThrow();
    });
  });
});
