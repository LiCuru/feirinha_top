import { describe, it, expect, beforeEach, afterEach, jest } from '@jest/globals';
import { prisma } from '../../src/prismaClient';
import { UserEnderecoService } from '../../src/services/user/userEnderecoService';
import axios from 'axios';

jest.mock('axios');
const mockedAxios = axios as jest.Mocked<typeof axios>;

const mockViaCepResponse = {
  cep: '01310-100',
  logradouro: 'Avenida Paulista',
  complemento: '',
  bairro: 'Bela Vista',
  localidade: 'São Paulo',
  uf: 'SP',
  ibge: '3550308',
};

const mockBrasilApiResponse = {
  cep: '01310100',
  state: 'SP',
  city: 'São Paulo',
  neighborhood: 'Bela Vista',
  street: 'Avenida Paulista',
  service: 'brasilapi',
  location: { type: 'Point', coordinates: { longitude: '-46.6395571', latitude: '-23.5613991' } },
};

const mockIBGEResponse = [
  { id: 35, sigla: 'SP', nome: 'São Paulo', regiao: { id: 3, sigla: 'SE', nome: 'Sudeste' } },
];

function mockHappyPath() {
  mockedAxios.get.mockImplementation((url: string) => {
    if (url.includes('viacep.com.br'))    return Promise.resolve({ data: mockViaCepResponse } as any);
    if (url.includes('brasilapi.com.br')) return Promise.resolve({ data: mockBrasilApiResponse } as any);
    if (url.includes('ibge.gov.br'))      return Promise.resolve({ data: mockIBGEResponse } as any);
    return Promise.reject(new Error('Unknown URL'));
  });
}

describe('UserEnderecoService', () => {
  let testUserId: string;

  beforeEach(async () => {
    const user = await prisma.usuario.create({
      data: { email: `test-userend-${Date.now()}-${Math.random().toString(36).slice(2)}@example.com`, email_validado: true },
    });
    testUserId = user.id;
    jest.clearAllMocks();
  });

  afterEach(async () => {
    await prisma.usuarioEndereco.deleteMany({ where: { usuario_id: testUserId } });
    await prisma.endereco.deleteMany({ where: { created_by: testUserId } });
    await prisma.usuario.delete({ where: { id: testUserId } }).catch(() => {});
  });

  describe('previewCep', () => {
    it('returns enriched CEP info without persisting anything', async () => {
      mockHappyPath();

      const preview = await UserEnderecoService.previewCep('01310-100');
      expect(preview.cep).toBe('01310100');
      expect(preview.logradouro).toBe('Avenida Paulista');
      expect(preview.localidade).toBe('São Paulo');
      expect(preview.uf).toBe('SP');
      expect(preview.estado).toBe('São Paulo');

      const enderecos = await prisma.endereco.findMany({ where: { created_by: testUserId } });
      expect(enderecos).toHaveLength(0);
    });

    it('rejects an invalid CEP', async () => {
      await expect(UserEnderecoService.previewCep('123')).rejects.toThrow('CEP inválido');
    });
  });

  describe('addEndereco / listEnderecos', () => {
    it('creates an endereco and a CREATE event linking it to the user', async () => {
      mockHappyPath();
      const created = await UserEnderecoService.addEndereco(testUserId, '01310100', 'Apt 42', 'Casa');

      expect(created.cep).toBe('01310100');
      expect(created.complemento).toBe('Apt 42');
      expect(created.nome).toBe('Casa');

      const events = await prisma.usuarioEndereco.findMany({ where: { usuario_id: testUserId } });
      expect(events).toHaveLength(1);
      expect(events[0].modification_type).toBe('CREATE');
      expect(events[0].endereco_id).toBe(created.id);
    });

    it('lists active addresses (most recent first), excludes deleted ones', async () => {
      mockHappyPath();
      const e1 = await UserEnderecoService.addEndereco(testUserId, '01310100', undefined, 'A');
      await new Promise((r) => setTimeout(r, 5));
      const e2 = await UserEnderecoService.addEndereco(testUserId, '01310100', undefined, 'B');
      await new Promise((r) => setTimeout(r, 5));
      await UserEnderecoService.removeEndereco(testUserId, e1.id);

      const list = await UserEnderecoService.listEnderecos(testUserId);
      expect(list.map((e) => e.id)).toEqual([e2.id]);
    });

    it('always creates a fresh endereco row even for the same CEP (per-user complemento)', async () => {
      mockHappyPath();
      const a = await UserEnderecoService.addEndereco(testUserId, '01310100', 'Apt 1');
      const b = await UserEnderecoService.addEndereco(testUserId, '01310100', 'Apt 2');
      expect(a.id).not.toBe(b.id);

      const list = await UserEnderecoService.listEnderecos(testUserId);
      expect(list).toHaveLength(2);
      expect(list.map((e) => e.complemento).sort()).toEqual(['Apt 1', 'Apt 2']);
    });
  });

  describe('removeEndereco', () => {
    it('appends a DELETE event without erasing the endereco row', async () => {
      mockHappyPath();
      const e = await UserEnderecoService.addEndereco(testUserId, '01310100');

      await UserEnderecoService.removeEndereco(testUserId, e.id);

      const events = await prisma.usuarioEndereco.findMany({
        where: { usuario_id: testUserId, endereco_id: e.id },
        orderBy: { timestamp: 'asc' },
      });
      expect(events.map((ev) => ev.modification_type)).toEqual(['CREATE', 'DELETE']);

      const stillExists = await prisma.endereco.findUnique({ where: { id: e.id } });
      expect(stillExists).not.toBeNull();
    });

    it('throws NotFoundError when the address is not currently linked', async () => {
      mockHappyPath();
      const e = await UserEnderecoService.addEndereco(testUserId, '01310100');
      await UserEnderecoService.removeEndereco(testUserId, e.id);

      await expect(UserEnderecoService.removeEndereco(testUserId, e.id)).rejects.toThrow();
    });

    it('throws NotFoundError when removing an unknown endereco', async () => {
      await expect(
        UserEnderecoService.removeEndereco(testUserId, '00000000-0000-0000-0000-000000000000'),
      ).rejects.toThrow();
    });

    it('throws ValidationError when enderecoId is empty', async () => {
      await expect(UserEnderecoService.removeEndereco(testUserId, '')).rejects.toThrow('obrigatório');
    });
  });
});
