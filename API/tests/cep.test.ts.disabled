// tests/cep.test.ts
// eslint-disable-next-line @typescript-eslint/triple-slash-reference
/// <reference types="jest" />
import request from 'supertest';
import { app } from './test-app';
import { TestSetup } from './setup';
import { addCepIfNotExists, getCepByCep, getCepsByUsuario } from '../src/services/cepService';
import { prisma } from '../src/prismaClient';
import nock from 'nock';

// Mock the ViaCEP API
const mockViaCepSuccess = (cep: string, data: any) => {
  return nock('https://viacep.com.br')
    .get(`/ws/${cep}/json/`)
    .reply(200, data);
};

const mockViaCepError = (cep: string) => {
  return nock('https://viacep.com.br')
    .get(`/ws/${cep}/json/`)
    .reply(200, { erro: true });
};

const mockViaCepTimeout = (cep: string) => {
  return nock('https://viacep.com.br')
    .get(`/ws/${cep}/json/`)
    .delayConnection(11000) // More than 10s timeout
    .reply(200, {});
};

describe('CEP Management Endpoints', () => {
  let testData: any;
  let authToken: string;
  let userId: string;

  beforeEach(async () => {
    // Clear any existing nock intercepts
    nock.cleanAll();
    
    await TestSetup.clearDatabase();
    testData = await TestSetup.seedTestData();
    
    // Create session using TestSetup (uses SecureSessionService)
    userId = testData.users[0].id;
    authToken = await TestSetup.createTestSession(userId);
  });

  afterEach(async () => {
    nock.cleanAll();
    await TestSetup.clearDatabase();
  });

  describe('CEP Service Functions', () => {
    describe('addCepIfNotExists', () => {
      it('should add a new CEP with ViaCEP data successfully', async () => {
        const cepData = {
          cep: '01310-100',
          logradouro: 'Avenida Paulista',
          complemento: '',
          bairro: 'Bela Vista',
          localidade: 'São Paulo',
          uf: 'SP',
          estado: 'São Paulo',
          regiao: 'Sudeste',
          ibge: '3550308',
          gia: '1004',
          ddd: '11',
          siafi: '7107'
        };

        mockViaCepSuccess('01310100', cepData);

        const result = await addCepIfNotExists({
          cep: '01310-100',
          created_by: userId,
        });

        expect(result.success).toBe(true);
        expect(result.alreadyExists).toBe(false);
        expect(result.data).toHaveProperty('id');
        expect(result.data.cep).toBe('01310100');
        expect(result.data.logradouro).toBe('Avenida Paulista');
        expect(result.data.localidade).toBe('São Paulo');
        expect(result.data.uf).toBe('SP');
        expect(result.data.created_by).toBe(userId);
      });

      it('should return existing CEP if already in database', async () => {
        const cepData = {
          cep: '01310-100',
          logradouro: 'Avenida Paulista',
          bairro: 'Bela Vista',
          localidade: 'São Paulo',
          uf: 'SP',
          estado: 'São Paulo',
          regiao: 'Sudeste',
          ibge: '3550308'
        };

        // First call - should create
        mockViaCepSuccess('01310100', cepData);
        await addCepIfNotExists({
          cep: '01310100',
          created_by: userId,
        });

        // Second call - should return existing
        const result = await addCepIfNotExists({
          cep: '01310100',
          created_by: userId + 1, // Different user
        });

        expect(result.success).toBe(true);
        expect(result.alreadyExists).toBe(true);
        expect(result.data.cep).toBe('01310100');
        expect(result.data.created_by).toBe(userId); // Should be original creator
      });

      it('should handle invalid CEP format', async () => {
        const result = await addCepIfNotExists({
          cep: '123', // Invalid format
          created_by: userId,
        });

        expect(result.success).toBe(false);
        expect(result.error).toBe('CEP deve conter exatamente 8 dígitos');
      });

      it('should handle CEP not found on ViaCEP', async () => {
        mockViaCepError('99999999');

        const result = await addCepIfNotExists({
          cep: '99999999',
          created_by: userId,
        });

        expect(result.success).toBe(false);
        expect(result.error).toBe('CEP não encontrado');
      });

      it('should handle ViaCEP API timeout', async () => {
        mockViaCepTimeout('01310100');

        const result = await addCepIfNotExists({
          cep: '01310100',
          created_by: userId,
        });

        expect(result.success).toBe(false);
        expect(result.error).toBe('Erro ao consultar CEP na API ViaCEP');
      }, 15000); // Increase timeout for this test

      it('should map estado and regiao from UF when not provided by ViaCEP', async () => {
        const cepDataWithoutEstadoRegiao = {
          cep: '01310-100',
          logradouro: 'Avenida Paulista',
          bairro: 'Bela Vista',
          localidade: 'São Paulo',
          uf: 'SP',
          ibge: '3550308'
          // estado and regiao not provided
        };

        mockViaCepSuccess('01310100', cepDataWithoutEstadoRegiao);

        const result = await addCepIfNotExists({
          cep: '01310100',
          created_by: userId,
        });

        expect(result.success).toBe(true);
        expect(result.data.uf).toBe('SP');
        expect(result.data.estado).toBe('São Paulo'); // Mapped from UF
        expect(result.data.regiao).toBe('Sudeste'); // Mapped from UF
      });
    });

    describe('getCepByCep', () => {
      it('should return CEP data when found', async () => {
        // First create a CEP
        const cepData = {
          cep: '01310100',
          logradouro: 'Avenida Paulista',
          bairro: 'Bela Vista',
          localidade: 'São Paulo',
          uf: 'SP'
        };
        
        mockViaCepSuccess('01310100', cepData);
        await addCepIfNotExists({
          cep: '01310100',
          created_by: userId,
        });

        // Now get it
        const result = await getCepByCep('01310100');
        
        expect(result).toBeTruthy();
        expect(result?.cep).toBe('01310100');
        expect(result?.logradouro).toBe('Avenida Paulista');
      });

      it('should return null when CEP not found', async () => {
        const result = await getCepByCep('99999999');
        expect(result).toBeNull();
      });
    });

    describe('getCepsByUsuario', () => {
      it('should return all CEPs for a user', async () => {
        // Create multiple CEPs for the user
        const ceps = ['01310100', '04567890'];
        
        for (const cep of ceps) {
          mockViaCepSuccess(cep, {
            cep,
            logradouro: `Rua ${cep}`,
            localidade: 'São Paulo',
            uf: 'SP'
          });
          
          await addCepIfNotExists({
            cep,
            created_by: userId,
          });
        }

        const result = await getCepsByUsuario(userId);
        
        expect(result).toHaveLength(2);
        expect(result[0].created_by).toBe(userId);
        expect(result[1].created_by).toBe(userId);
      });

      it('should return empty array when user has no CEPs', async () => {
        const result = await getCepsByUsuario(userId);
        expect(result).toHaveLength(0);
      });
    });
  });

  describe('CEP API Endpoints', () => {
    describe('POST /cep', () => {
      it('should add a new CEP successfully', async () => {
        const cepData = {
          cep: '01310-100',
          logradouro: 'Avenida Paulista',
          bairro: 'Bela Vista',
          localidade: 'São Paulo',
          uf: 'SP',
          estado: 'São Paulo',
          regiao: 'Sudeste',
          ibge: '3550308'
        };

        mockViaCepSuccess('01310100', cepData);

        const response = await request(app)
          .post('/cep')
          .set('Authorization', `Bearer ${authToken}`)
          .send({ cep: '01310100' })
          .expect(201);

        expect(response.body.message).toBe('CEP adicionado com sucesso');
        expect(response.body.alreadyExists).toBe(false);
        expect(response.body.data).toHaveProperty('id');
        expect(response.body.data.cep).toBe('01310100');
      });

      it('should return existing CEP if already exists', async () => {
        const cepData = {
          cep: '01310100',
          logradouro: 'Avenida Paulista',
          localidade: 'São Paulo',
          uf: 'SP'
        };

        // Create CEP first
        mockViaCepSuccess('01310100', cepData);
        await addCepIfNotExists({
          cep: '01310100',
          created_by: userId,
        });

        // Try to add again
        const response = await request(app)
          .post('/cep')
          .set('Authorization', `Bearer ${authToken}`)
          .send({ cep: '01310100' })
          .expect(200);

        expect(response.body.message).toBe('CEP já existe na base de dados');
        expect(response.body.alreadyExists).toBe(true);
      });

      it('should require authentication', async () => {
        await request(app)
          .post('/cep')
          .send({ cep: '01310100' })
          .expect(401);
      });

      it('should validate CEP format', async () => {
        const response = await request(app)
          .post('/cep')
          .set('Authorization', `Bearer ${authToken}`)
          .send({ cep: '123' }) // Invalid format
          .expect(400);

        expect(response.body).toHaveProperty('error');
      });

      it('should handle missing CEP', async () => {
        const response = await request(app)
          .post('/cep')
          .set('Authorization', `Bearer ${authToken}`)
          .send({}) // Missing CEP
          .expect(400);

        expect(response.body.error).toBe('Dados de entrada inválidos');
        expect(response.body.details).toContain('CEP é obrigatório');
      });

      it('should handle ViaCEP API errors', async () => {
        mockViaCepError('99999999');

        const response = await request(app)
          .post('/cep')
          .set('Authorization', `Bearer ${authToken}`)
          .send({ cep: '99999999' })
          .expect(400);

        expect(response.body.error).toBe('CEP não encontrado');
      });
    });

    describe('GET /cep/:cep', () => {
      it('should return CEP data when found', async () => {
        // First create a CEP
        const cepData = {
          cep: '01310100',
          logradouro: 'Avenida Paulista',
          localidade: 'São Paulo',
          uf: 'SP'
        };
        
        mockViaCepSuccess('01310100', cepData);
        await addCepIfNotExists({
          cep: '01310100',
          created_by: userId,
        });

        const response = await request(app)
          .get('/cep/01310100')
          .expect(200);

        expect(response.body.message).toBe('CEP encontrado');
        expect(response.body.data.cep).toBe('01310100');
        expect(response.body.data.logradouro).toBe('Avenida Paulista');
      });

      it('should return 404 when CEP not found', async () => {
        const response = await request(app)
          .get('/cep/99999999')
          .expect(404);

        expect(response.body.error).toBe('CEP não encontrado na base de dados');
      });

      it('should validate CEP format in params', async () => {
        await request(app)
          .get('/cep/123') // Invalid format
          .expect(400);
      });
    });

    describe('GET /me/ceps', () => {
      it('should return all CEPs for authenticated user', async () => {
        // Create multiple CEPs for the user
        const ceps = ['01310100', '04567890'];
        
        for (const cep of ceps) {
          mockViaCepSuccess(cep, {
            cep,
            logradouro: `Rua ${cep}`,
            localidade: 'São Paulo',
            uf: 'SP'
          });
          
          await addCepIfNotExists({
            cep,
            created_by: userId,
          });
        }

        const response = await request(app)
          .get('/me/ceps')
          .set('Authorization', `Bearer ${authToken}`)
          .expect(200);

        expect(response.body.message).toBe('CEPs do usuário recuperados com sucesso');
        expect(response.body.data).toHaveLength(2);
        expect(response.body.count).toBe(2);
        expect(response.body.data[0].created_by).toBe(userId);
      });

      it('should return empty array when user has no CEPs', async () => {
        const response = await request(app)
          .get('/me/ceps')
          .set('Authorization', `Bearer ${authToken}`)
          .expect(200);

        expect(response.body.data).toHaveLength(0);
        expect(response.body.count).toBe(0);
      });

      it('should require authentication', async () => {
        await request(app)
          .get('/me/ceps')
          .expect(401);
      });
    });
  });

  describe('CEP Rate Limiting', () => {
    // Rate limiting is intentionally disabled in test environment to avoid flakiness
    // Rate limiting is tested manually or in integration tests
    // To enable: Set ENABLE_RATE_LIMIT=true before importing test-app
    it.skip('should enforce rate limiting on CEP endpoints', async () => {
        const cepData = {
          cep: '01310100',
          logradouro: 'Avenida Paulista',
          localidade: 'São Paulo',
          uf: 'SP'
        };

        // Make multiple requests to trigger rate limiting
        // The rate limit is 20 requests per minute
        const responses = [];
        
        for (let i = 0; i < 25; i++) {
          mockViaCepSuccess('01310100', cepData);
          const response = await request(app)
            .post('/cep')
            .set('Authorization', `Bearer ${authToken}`)
            .send({ cep: '01310100' });
          responses.push(response);
        }
        
        // Some requests should be successful (200/201) and some should be rate limited (429)
        const successful = responses.filter(r => r.status === 200 || r.status === 201);
        const rateLimited = responses.filter(r => r.status === 429);

        // Should have some successful requests (the first 20)
        expect(successful.length).toBeGreaterThanOrEqual(20);
        // Should have some rate limited requests (after the first 20)
        expect(rateLimited.length).toBeGreaterThan(0);
        // Total should be 25
        expect(successful.length + rateLimited.length).toBe(25);
    });
  });
});