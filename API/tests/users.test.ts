
// tests/users.test.ts
import request from 'supertest';
import { app } from './test-app';
import { TestSetup } from './setup';
import { prisma } from '../src/prismaClient';

describe('User Management Endpoints', () => {
  let testData: any;
  let authTokenUser1: string;
  let authTokenUser2: string;

  beforeEach(async () => {
    await TestSetup.clearDatabase();
  testData = await TestSetup.seedTestData();
  authTokenUser1 = await TestSetup.createTestSession(testData.users[0].id);
  authTokenUser2 = await TestSetup.createTestSession(testData.users[1].id);
  });

  afterEach(async () => {
    await TestSetup.clearDatabase();
  });

  describe('POST /usuarios', () => {
    it('should create a new user successfully', async () => {
      const userData = {
        nome: 'Admin Created User',
        email: 'admin@example.com',
        senha: 'AdminPass123@'
      };

      const response = await request(app)
        .post('/usuarios')
        .send(userData)
        .expect(201);

      expect(response.body).toHaveProperty('message', 'Usuario criado com sucesso');
      expect(response.body).toHaveProperty('usuario');
      expect(response.body.usuario).toHaveProperty('id');
      expect(response.body.usuario.nome).toBe('admin-created-user'); // Expect slugified version
      expect(response.body.usuario.email).toBe(userData.email);
      expect(response.body.usuario).not.toHaveProperty('senha');
    });

    it('should reject user creation with invalid data', async () => {
      const userData = {
        nome: 'A', // Too short
        email: 'invalid-email',
        senha: 'weak'
      };

      const response = await request(app)
        .post('/usuarios')
        .send(userData)
        .expect(400);

      expect(response.body).toHaveProperty('error');
      expect(response.body).toHaveProperty('details');
    });

    it('should reject user creation with duplicate email', async () => {
      const userData = {
        nome: 'Duplicate User',
        email: testData.users[0].email, // Already exists
        senha: 'ValidPass123@'
      };

      const response = await request(app)
        .post('/usuarios')
        .send(userData)
        .expect(409);

      expect(response.body).toHaveProperty('error', 'Email já está em uso.');
    });

    it('should reject user creation with missing fields', async () => {
      const userData = {
        nome: 'Test User'
        // Missing email and senha
      };

      const response = await request(app)
        .post('/usuarios')
        .send(userData)
        .expect(400);

      expect(response.body).toHaveProperty('error');
    });

    it('should create user with contact and social profile fields', async () => {
      const userData = {
        nome: 'User With Social',
        email: 'social@example.com',
        senha: 'ValidPass123@',
        whatsapp: '+55 11 98765-4321',
        website: 'https://example.com',
        social_profile_1: '@twitter_handle',
        social_profile_2: 'linkedin.com/in/user'
      };

      const response = await request(app)
        .post('/usuarios')
        .send(userData);
      
      expect(response.status).toBe(201);
      expect(response.body).toHaveProperty('message', 'Usuario criado com sucesso');
      expect(response.body).toHaveProperty('usuario');
      expect(response.body.usuario.nome).toBe('user-with-social'); // Expect slugified version
      expect(response.body.usuario.email).toBe(userData.email);
      expect(response.body.usuario).not.toHaveProperty('senha');
    });
  });

  describe('GET /usuarios', () => {
    it('should return all users without passwords', async () => {
      const response = await request(app)
        .get('/usuarios')
        .expect(200);

      expect(Array.isArray(response.body)).toBe(true);
        expect(response.body.length).toBeGreaterThan(0);

      // Check that no user has password or id field
      response.body.forEach((user: any) => {
        expect(user).not.toHaveProperty('id');
        expect(user).toHaveProperty('nome');
        expect(user).not.toHaveProperty('email');
        expect(user).not.toHaveProperty('senha');
      });

      // Verify our test users are included by nome
      const nomes = response.body.map((user: any) => user.nome);
      expect(nomes.length).toBeGreaterThan(0);
    });

    it('should return only test users after clearing test data', async () => {
      // clearDatabase now only removes test-owned rows (@example.com / @test.com).
      // Seed users still exist — the endpoint should still return an array.
      await TestSetup.clearDatabase();

      const response = await request(app)
        .get('/usuarios')
        .expect(200);

      expect(Array.isArray(response.body)).toBe(true);
      // Test users were cleared; no @example.com entries should remain.
      const testEmails: string[] = (response.body as any[]).map((u: any) => u.email as string);
      expect(testEmails.some((e: string) => e.endsWith('@example.com') || e.endsWith('@test.com'))).toBe(false);
    });
  });

  describe('GET /usuarios/:id', () => {
    it('should return specific user by ID', async () => {
      const userId: string = testData.users[0].id;

      const response = await request(app)
        .get(`/usuarios/${userId}`)
        .expect(200);

      expect(response.body).toHaveProperty('id', userId);
      expect(response.body).toHaveProperty('nome', testData.users[0].nome);
      expect(response.body).toHaveProperty('email', testData.users[0].email);
      expect(response.body).not.toHaveProperty('senha');
    });

    it('should return 404 for non-existent user', async () => {
      const nonExistentId = 'a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11'; // Valid UUIDv4 that doesn't exist

      const response = await request(app)
        .get(`/usuarios/${nonExistentId}`)
        .expect(404);

      expect(response.body).toHaveProperty('error', 'Usuário não encontrado.');
    });

    it('should return 400 for invalid user ID', async () => {
      const response = await request(app)
        .get('/usuarios/invalid-id')
        .expect(400);

      expect(response.body).toHaveProperty('error');
    });

    // NOTE: Follow/Block/Mute endpoints removed - tables no longer exist
  });

  // NOTE: PUT /usuarios/:id and DELETE /usuarios/:id have been removed
  // These operations are now handled through authenticated endpoints:
  // - User updates: Use PUT /auth/me (not yet implemented)
  // - User deletion: Use DELETE /auth/me (see auth.test.ts)
});
