import { describe, it, expect, beforeEach, afterEach, jest } from '@jest/globals';
import { prisma } from '../../src/prismaClient';
import { EnderecoService } from '../../src/services/user/enderecoService';
import axios from 'axios';

jest.mock('axios');
const mockedAxios = axios as jest.Mocked<typeof axios>;

describe('EnderecoService', () => {
  let enderecoService: EnderecoService;
  let testUserId: string;
  let testEnderecoId: string;

  const mockViaCepResponse = {
    cep: '01310-100',
    logradouro: 'Avenida Paulista',
    complemento: '',
    bairro: 'Bela Vista',
    localidade: 'São Paulo',
    uf: 'SP',
    ibge: '3550308',
    gia: '1004',
    ddd: '11',
    siafi: '7107'
  };

  const mockBrasilApiResponse = {
    cep: '01310100',
    state: 'SP',
    city: 'São Paulo',
    neighborhood: 'Bela Vista',
    street: 'Avenida Paulista',
    service: 'brasilapi',
    location: {
      type: 'Point',
      coordinates: {
        longitude: '-46.6395571',
        latitude: '-23.5613991'
      }
    }
  };

  const mockIBGEResponse = [
    {
      id: 35,
      sigla: 'SP',
      nome: 'São Paulo',
      regiao: {
        id: 3,
        sigla: 'SE',
        nome: 'Sudeste'
      }
    }
  ];

  const mockNominatimResponse = [
    {
      lat: '-23.5613991',
      lon: '-46.6395571',
      display_name: 'Avenida Paulista, São Paulo, SP, Brasil'
    }
  ];

  beforeEach(async () => {
    enderecoService = new EnderecoService();
    
    // Create test user
    const user = await prisma.usuario.create({
      data: {
        email: `test-endereco-${Date.now()}@example.com`,
        email_validado: true
      }
    });
    testUserId = user.id;

    // Reset mocks
    jest.clearAllMocks();
  });

  afterEach(async () => {
    // Clean up test data
    if (testEnderecoId) {
      await prisma.usuarioEndereco.deleteMany({
        where: { endereco_id: testEnderecoId }
      });
      await prisma.grupoEndereco.deleteMany({
        where: { endereco_id: testEnderecoId }
      });
      await prisma.endereco.delete({
        where: { id: testEnderecoId }
      }).catch(() => {});
    }

    await prisma.usuarioEndereco.deleteMany({
      where: { usuario_id: testUserId }
    });
    await prisma.endereco.deleteMany({
      where: { created_by: testUserId }
    });
    await prisma.usuario.delete({
      where: { id: testUserId }
    }).catch(() => {});
  });

  describe('createEndereco', () => {
    it('should create endereco with all fields filled', async () => {
      // Mock API responses
      mockedAxios.get.mockImplementation((url: string) => {
        if (url.includes('viacep.com.br')) {
          return Promise.resolve({ data: mockViaCepResponse } as any);
        }
        if (url.includes('brasilapi.com.br')) {
          return Promise.resolve({ data: mockBrasilApiResponse } as any);
        }
        if (url.includes('ibge.gov.br')) {
          return Promise.resolve({ data: mockIBGEResponse } as any);
        }
        return Promise.reject(new Error('Unknown URL'));
      });

      const result = await enderecoService.createEndereco({
        cep: '01310-100',
        complemento: 'Apto 101',
        nome: 'Casa Principal',
        created_by: testUserId
      });

      testEnderecoId = result.id;

      expect(result).toBeDefined();
      expect(result.cep).toBe('01310100');
      expect(result.logradouro).toBe('Avenida Paulista');
      expect(result.bairro).toBe('Bela Vista');
      expect(result.localidade).toBe('São Paulo');
      expect(result.uf).toBe('SP');
      expect(result.estado).toBe('São Paulo');
      expect(result.regiao).toBe('Sudeste');
      expect(result.ibge_code).toBe('3550308');
      expect(result.complemento).toBe('Apto 101');
      expect(result.nome).toBe('Casa Principal');
      expect(Number(result.latitude)).toBe(-23.5613991);
      expect(Number(result.longitude)).toBe(-46.6395571);
      expect(result.created_by).toBe(testUserId);
      expect(result.timestamp).toBeDefined();
    });

    it('should create endereco with fallback geocoding if BrasilAPI fails', async () => {
      mockedAxios.get.mockImplementation((url: string) => {
        if (url.includes('viacep.com.br')) {
          return Promise.resolve({ data: mockViaCepResponse } as any);
        }
        if (url.includes('brasilapi.com.br')) {
          return Promise.reject(new Error('BrasilAPI error'));
        }
        if (url.includes('nominatim.openstreetmap.org')) {
          return Promise.resolve({ data: mockNominatimResponse } as any);
        }
        if (url.includes('ibge.gov.br')) {
          return Promise.resolve({ data: mockIBGEResponse } as any);
        }
        return Promise.reject(new Error('Unknown URL'));
      });

      const result = await enderecoService.createEndereco({
        cep: '01310100',
        created_by: testUserId
      });

      testEnderecoId = result.id;

      expect(result).toBeDefined();
      expect(Number(result.latitude)).toBe(-23.5613991);
      expect(Number(result.longitude)).toBe(-46.6395571);
    });

    it('should throw error for invalid CEP format', async () => {
      await expect(
        enderecoService.createEndereco({
          cep: '123',
          created_by: testUserId
        })
      ).rejects.toThrow('CEP inválido');
    });

    it('should throw error for non-existent CEP', async () => {
      mockedAxios.get.mockImplementation((url: string) => {
        if (url.includes('viacep.com.br')) {
          return Promise.resolve({ data: { erro: true } } as any);
        }
        return Promise.reject(new Error('Unknown URL'));
      });

      await expect(
        enderecoService.createEndereco({
          cep: '99999999',
          created_by: testUserId
        })
      ).rejects.toThrow('CEP não encontrado');
    });

    it('should handle missing coordinates gracefully', async () => {
      mockedAxios.get.mockImplementation((url: string) => {
        if (url.includes('viacep.com.br')) {
          return Promise.resolve({ data: mockViaCepResponse } as any);
        }
        if (url.includes('brasilapi.com.br')) {
          return Promise.reject(new Error('BrasilAPI error'));
        }
        if (url.includes('nominatim.openstreetmap.org')) {
          return Promise.resolve({ data: [] } as any);
        }
        if (url.includes('ibge.gov.br')) {
          return Promise.resolve({ data: mockIBGEResponse } as any);
        }
        return Promise.reject(new Error('Unknown URL'));
      });

      const result = await enderecoService.createEndereco({
        cep: '01310100',
        created_by: testUserId
      });

      testEnderecoId = result.id;

      expect(result).toBeDefined();
      expect(result.latitude).toBeNull();
      expect(result.longitude).toBeNull();
    });
  });

  describe('getEnderecoById', () => {
    it('should retrieve endereco by id', async () => {
      mockedAxios.get.mockImplementation((url: string) => {
        if (url.includes('viacep.com.br')) {
          return Promise.resolve({ data: mockViaCepResponse } as any);
        }
        if (url.includes('brasilapi.com.br')) {
          return Promise.resolve({ data: mockBrasilApiResponse } as any);
        }
        if (url.includes('ibge.gov.br')) {
          return Promise.resolve({ data: mockIBGEResponse } as any);
        }
        return Promise.reject(new Error('Unknown URL'));
      });

      const created = await enderecoService.createEndereco({
        cep: '01310100',
        created_by: testUserId
      });
      testEnderecoId = created.id;

      const result = await enderecoService.getEnderecoById(testEnderecoId);

      expect(result).toBeDefined();
      expect(result.id).toBe(testEnderecoId);
      expect(result.cep).toBe('01310100');
    });

    it('should throw error for non-existent id', async () => {
      await expect(
        enderecoService.getEnderecoById('00000000-0000-0000-0000-000000000000')
      ).rejects.toThrow('Endereço não encontrado');
    });
  });

  describe('findByCep', () => {
    it('should find existing endereco by CEP', async () => {
      mockedAxios.get.mockImplementation((url: string) => {
        if (url.includes('viacep.com.br')) {
          return Promise.resolve({ data: mockViaCepResponse } as any);
        }
        if (url.includes('brasilapi.com.br')) {
          return Promise.resolve({ data: mockBrasilApiResponse } as any);
        }
        if (url.includes('ibge.gov.br')) {
          return Promise.resolve({ data: mockIBGEResponse } as any);
        }
        return Promise.reject(new Error('Unknown URL'));
      });

      const created = await enderecoService.createEndereco({
        cep: '01310-100',
        created_by: testUserId
      });
      testEnderecoId = created.id;

      const result = await enderecoService.findByCep('01310100');

      expect(result).toBeDefined();
      expect(result?.cep).toBe('01310100');
    });

    it('should return null for non-existent CEP', async () => {
      const result = await enderecoService.findByCep('88888888');
      expect(result).toBeNull();
    });

    it('should throw error for invalid CEP format', async () => {
      await expect(
        enderecoService.findByCep('invalid')
      ).rejects.toThrow('CEP inválido');
    });
  });

  describe('findOrCreateEndereco', () => {
    it('should return existing endereco if found', async () => {
      mockedAxios.get.mockImplementation((url: string) => {
        if (url.includes('viacep.com.br')) {
          return Promise.resolve({ data: mockViaCepResponse } as any);
        }
        if (url.includes('brasilapi.com.br')) {
          return Promise.resolve({ data: mockBrasilApiResponse } as any);
        }
        if (url.includes('ibge.gov.br')) {
          return Promise.resolve({ data: mockIBGEResponse } as any);
        }
        return Promise.reject(new Error('Unknown URL'));
      });

      const created = await enderecoService.createEndereco({
        cep: '01310100',
        created_by: testUserId
      });
      testEnderecoId = created.id;

      const result = await enderecoService.findOrCreateEndereco({
        cep: '01310100',
        created_by: testUserId
      });

      expect(result.id).toBe(created.id);
      expect(mockedAxios.get).toHaveBeenCalledTimes(3); // Only from first create
    });

    it('should create new endereco if not found', async () => {
      mockedAxios.get.mockImplementation((url: string) => {
        if (url.includes('viacep.com.br')) {
          return Promise.resolve({ data: mockViaCepResponse } as any);
        }
        if (url.includes('brasilapi.com.br')) {
          return Promise.resolve({ data: mockBrasilApiResponse } as any);
        }
        if (url.includes('ibge.gov.br')) {
          return Promise.resolve({ data: mockIBGEResponse } as any);
        }
        return Promise.reject(new Error('Unknown URL'));
      });

      const result = await enderecoService.findOrCreateEndereco({
        cep: '01310100',
        created_by: testUserId
      });

      testEnderecoId = result.id;

      expect(result).toBeDefined();
      expect(result.cep).toBe('01310100');
    });
  });

  describe('updateCoordinates', () => {
    it('should update coordinates for existing endereco', async () => {
      mockedAxios.get.mockImplementation((url: string) => {
        if (url.includes('viacep.com.br')) {
          return Promise.resolve({ data: mockViaCepResponse } as any);
        }
        if (url.includes('brasilapi.com.br')) {
          return Promise.resolve({ data: mockBrasilApiResponse } as any);
        }
        if (url.includes('ibge.gov.br')) {
          return Promise.resolve({ data: mockIBGEResponse } as any);
        }
        return Promise.reject(new Error('Unknown URL'));
      });

      const created = await enderecoService.createEndereco({
        cep: '01310100',
        created_by: testUserId
      });
      testEnderecoId = created.id;

      // Clear mock to track new calls
      jest.clearAllMocks();

      mockedAxios.get.mockImplementation((url: string) => {
        if (url.includes('brasilapi.com.br')) {
          return Promise.resolve({
            data: {
              ...mockBrasilApiResponse,
              location: {
                type: 'Point',
                coordinates: {
                  longitude: '-46.6400000',
                  latitude: '-23.5600000'
                }
              }
            }
          } as any);
        }
        return Promise.reject(new Error('Unknown URL'));
      });

      const result = await enderecoService.updateCoordinates(testEnderecoId);

      expect(Number(result.latitude)).toBe(-23.56);
      expect(Number(result.longitude)).toBe(-46.64);
    });

    it('should throw error if coordinates cannot be obtained', async () => {
      mockedAxios.get.mockImplementation((url: string) => {
        if (url.includes('viacep.com.br')) {
          return Promise.resolve({ data: mockViaCepResponse } as any);
        }
        if (url.includes('brasilapi.com.br')) {
          return Promise.resolve({ data: mockBrasilApiResponse } as any);
        }
        if (url.includes('ibge.gov.br')) {
          return Promise.resolve({ data: mockIBGEResponse } as any);
        }
        return Promise.reject(new Error('Unknown URL'));
      });

      const created = await enderecoService.createEndereco({
        cep: '01310100',
        created_by: testUserId
      });
      testEnderecoId = created.id;

      // Mock all geocoding services to fail
      mockedAxios.get.mockRejectedValue(new Error('All services failed'));

      await expect(
        enderecoService.updateCoordinates(testEnderecoId)
      ).rejects.toThrow('Não foi possível obter coordenadas');
    });
  });

  describe('linkToUsuario', () => {
    it('should link endereco to usuario', async () => {
      mockedAxios.get.mockImplementation((url: string) => {
        if (url.includes('viacep.com.br')) {
          return Promise.resolve({ data: mockViaCepResponse } as any);
        }
        if (url.includes('brasilapi.com.br')) {
          return Promise.resolve({ data: mockBrasilApiResponse } as any);
        }
        if (url.includes('ibge.gov.br')) {
          return Promise.resolve({ data: mockIBGEResponse } as any);
        }
        return Promise.reject(new Error('Unknown URL'));
      });

      const created = await enderecoService.createEndereco({
        cep: '01310100',
        created_by: testUserId
      });
      testEnderecoId = created.id;

      await enderecoService.linkToUsuario(testEnderecoId, testUserId, testUserId);

      const link = await prisma.usuarioEndereco.findFirst({
        where: {
          endereco_id: testEnderecoId,
          usuario_id: testUserId
        }
      });

      expect(link).toBeDefined();
      expect(link?.modification_type).toBe('CREATE');
    });
  });

  describe('listUsuarioEnderecos', () => {
    it('should list all enderecos for a usuario', async () => {
      mockedAxios.get.mockImplementation((url: string) => {
        if (url.includes('viacep.com.br')) {
          return Promise.resolve({ data: mockViaCepResponse } as any);
        }
        if (url.includes('brasilapi.com.br')) {
          return Promise.resolve({ data: mockBrasilApiResponse } as any);
        }
        if (url.includes('ibge.gov.br')) {
          return Promise.resolve({ data: mockIBGEResponse } as any);
        }
        return Promise.reject(new Error('Unknown URL'));
      });

      const created = await enderecoService.createEndereco({
        cep: '01310100',
        created_by: testUserId
      });
      testEnderecoId = created.id;

      await enderecoService.linkToUsuario(testEnderecoId, testUserId, testUserId);

      const result = await enderecoService.listUsuarioEnderecos(testUserId);

      expect(result).toBeDefined();
      expect(result.length).toBeGreaterThan(0);
      expect(result[0].id).toBe(testEnderecoId);
    });
  });

  describe('previewCep', () => {
    it('should preview CEP data without saving', async () => {
      mockedAxios.get.mockImplementation((url: string) => {
        if (url.includes('viacep.com.br')) {
          return Promise.resolve({ data: mockViaCepResponse } as any);
        }
        if (url.includes('brasilapi.com.br')) {
          return Promise.resolve({ data: mockBrasilApiResponse } as any);
        }
        if (url.includes('ibge.gov.br')) {
          return Promise.resolve({ data: mockIBGEResponse } as any);
        }
        return Promise.reject(new Error('Unknown URL'));
      });

      const result = await enderecoService.previewCep('01310-100');

      expect(result).toBeDefined();
      expect(result.cep).toBe('01310100');
      expect(result.logradouro).toBe('Avenida Paulista');
      expect(result.latitude).toBe(-23.5613991);
      expect(result.longitude).toBe(-46.6395571);

      // Verify nothing was saved
      const saved = await prisma.endereco.findFirst({
        where: { cep: '01310100' }
      });
      expect(saved).toBeNull();
    });

    it('should throw error for invalid CEP', async () => {
      await expect(
        enderecoService.previewCep('invalid')
      ).rejects.toThrow('CEP inválido');
    });
  });
});
