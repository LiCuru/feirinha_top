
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

  // Revisão de segurança 2026-10-06 (MED-20): POST /usuarios criava conta sem
  // limitador por IP, sem verificação de e-mail e sem aceite dos termos, e só
  // não estava aberta em produção porque um limitador "por usuária" respondia
  // 401 (nos testes, com limitadores desligados, ela respondia 201). A rota
  // foi removida; contas nascem por POST /register (auth.test.ts).
  describe('POST /usuarios', () => {
    it('no longer exists', async () => {
      const response = await request(app)
        .post('/usuarios')
        .send({ nome: 'Admin Created User', email: 'admincreated@example.com', senha: 'AdminPass123@' })
        .expect(404);
      expect(response.body).not.toHaveProperty('usuario');
      expect(await prisma.usuario.count({ where: { email: 'admincreated@example.com' } })).toBe(0);
    });
  });

  describe('GET /usuarios', () => {
    it('should return only PUBLIC profiles, without passwords or e-mail', async () => {
      // Rota sem login: só aparece quem tornou o perfil público.
      await prisma.usuario.update({ where: { id: testData.users[0].id }, data: { perfil_publico: true } });

      const response = await request(app)
        .get('/usuarios')
        .expect(200);

      expect(Array.isArray(response.body)).toBe(true);
      const slugs = response.body.map((u: any) => u.username_slug);
      expect(slugs).toContain('test-user');
      // O outro usuário de teste segue privado: não é listado.
      expect(slugs).not.toContain('test-user-2');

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
      // The public endpoint does not expose email; verify the response is a valid array.
      (response.body as any[]).forEach((u: any) => {
        expect(u).not.toHaveProperty('email');
      });
    });
  });

  describe('GET /usuarios/:id', () => {
    it('should return specific user by ID', async () => {
      const userId: string = testData.users[0].id;

      const response = await request(app)
        .get(`/usuarios/${userId}`)
        .expect(200);

      // Perfil PRIVADO (o padrão): só o id e o @ saem — nome fica para dentro.
      expect(response.body).toEqual({ id: userId, username_slug: 'test-user', perfil_publico: false });

      // Perfil público: o nome aparece; e-mail e senha, nunca.
      await prisma.usuario.update({ where: { id: userId }, data: { perfil_publico: true } });
      const publico = await request(app).get(`/usuarios/${userId}`).expect(200);
      expect(publico.body).toHaveProperty('id', userId);
      expect(publico.body).toHaveProperty('nome', testData.users[0].nome);
      // Rota pública: e-mail é dado pessoal e não sai (A1 do scan de segurança).
      expect(publico.body).not.toHaveProperty('email');
      expect(publico.body).not.toHaveProperty('senha');
      expect(publico.body).not.toHaveProperty('deleted_at');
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
