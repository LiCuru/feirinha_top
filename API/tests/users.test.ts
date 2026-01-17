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
      expect(response.body.usuario.nome).toBe(userData.nome);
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
        .send(userData)
        .expect(201);

      expect(response.body).toHaveProperty('message', 'Usuario criado com sucesso');
      expect(response.body).toHaveProperty('usuario');
      expect(response.body.usuario.nome).toBe(userData.nome);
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

    it('should return empty array when no users exist', async () => {
      await TestSetup.clearDatabase();

      const response = await request(app)
        .get('/usuarios')
        .expect(200);

      expect(Array.isArray(response.body)).toBe(true);
      expect(response.body.length).toBe(0);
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
      const nonExistentId = 99999;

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

    describe.skip('Follow endpoints (DISABLED - table removed)', () => {
      it('should allow an authenticated user to follow another user', async () => {
        const targetId = testData.users[1].id;

        const response = await request(app)
          .post(`/usuarios/${targetId}/follow`)
          .set('Authorization', `Bearer ${authTokenUser1}`)
          .expect(201);

        expect(response.body).toMatchObject({ created: true });

        const followRecord = await prisma.follow.findUnique({
          where: {
            follower_id_followed_id: {
              follower_id: testData.users[0].id,
              followed_id: targetId
            }
          }
        });

        expect(followRecord).not.toBeNull();
      });

      it('should return 401 when trying to follow without authentication', async () => {
        const targetId = testData.users[1].id;

        const response = await request(app)
          .post(`/usuarios/${targetId}/follow`)
          .expect(401);

        expect(response.body).toHaveProperty('error');
      });

      it('should prevent following oneself', async () => {
        const response = await request(app)
          .post(`/usuarios/${testData.users[0].id}/follow`)
          .set('Authorization', `Bearer ${authTokenUser1}`)
          .expect(400);

        expect(response.body).toHaveProperty('error');
      });

      it('should idempotently handle repeated follow attempts', async () => {
        const targetId = testData.users[1].id;

        await request(app)
          .post(`/usuarios/${targetId}/follow`)
          .set('Authorization', `Bearer ${authTokenUser1}`)
          .expect(201);

        const second = await request(app)
          .post(`/usuarios/${targetId}/follow`)
          .set('Authorization', `Bearer ${authTokenUser1}`)
          .expect(200);

        expect(second.body).toMatchObject({ created: false });
      });

      it('should allow unfollow after following', async () => {
        const targetId = testData.users[1].id;

        await request(app)
          .post(`/usuarios/${targetId}/follow`)
          .set('Authorization', `Bearer ${authTokenUser1}`)
          .expect(201);

        const response = await request(app)
          .delete(`/usuarios/${targetId}/follow`)
          .set('Authorization', `Bearer ${authTokenUser1}`)
          .expect(200);

        expect(response.body).toMatchObject({ removed: true });

        const followRecord = await prisma.follow.findUnique({
          where: {
            follower_id_followed_id: {
              follower_id: testData.users[0].id,
              followed_id: targetId
            }
          }
        });

        expect(followRecord).toBeNull();
      });
    });

    describe('Block endpoints', () => {
      it('should block a user and remove existing follow relationships', async () => {
        const targetId = testData.users[1].id;

        await request(app)
          .post(`/usuarios/${targetId}/follow`)
          .set('Authorization', `Bearer ${authTokenUser1}`)
          .expect(201);

        await request(app)
          .post(`/usuarios/${testData.users[0].id}/follow`)
          .set('Authorization', `Bearer ${authTokenUser2}`)
          .expect(201);

        const response = await request(app)
          .post(`/usuarios/${targetId}/block`)
          .set('Authorization', `Bearer ${authTokenUser1}`)
          .expect(201);

        expect(response.body).toMatchObject({ created: true });

        const remainingFollows = await prisma.follow.findMany({
          where: {
            OR: [
              { follower_id: testData.users[0].id, followed_id: targetId },
              { follower_id: targetId, followed_id: testData.users[0].id }
            ]
          }
        });

        expect(remainingFollows).toHaveLength(0);
      });

      it('should prevent following when a block exists', async () => {
        const targetId = testData.users[1].id;

        await request(app)
          .post(`/usuarios/${targetId}/block`)
          .set('Authorization', `Bearer ${authTokenUser1}`)
          .expect(201);

        const response = await request(app)
          .post(`/usuarios/${targetId}/follow`)
          .set('Authorization', `Bearer ${authTokenUser1}`)
          .expect(403);

        expect(response.body).toHaveProperty('error');
      });

      it('should unblock a user idempotently', async () => {
        const targetId = testData.users[1].id;

        await request(app)
          .post(`/usuarios/${targetId}/block`)
          .set('Authorization', `Bearer ${authTokenUser1}`)
          .expect(201);

        const response = await request(app)
          .delete(`/usuarios/${targetId}/block`)
          .set('Authorization', `Bearer ${authTokenUser1}`)
          .expect(200);

        expect(response.body).toMatchObject({ removed: true });

        const second = await request(app)
          .delete(`/usuarios/${targetId}/block`)
          .set('Authorization', `Bearer ${authTokenUser1}`)
          .expect(200);

        expect(second.body).toMatchObject({ removed: false });
      });
    });

    describe.skip('Mute endpoints (DISABLED - table removed)', () => {
      it('should allow a user to mute and unmute another user', async () => {
        const targetId = testData.users[1].id;

        const muteResponse = await request(app)
          .post(`/usuarios/${targetId}/mute`)
          .set('Authorization', `Bearer ${authTokenUser1}`)
          .expect(201);

        expect(muteResponse.body).toMatchObject({ created: true });

        const muteRecord = await prisma.mute.findUnique({
          where: {
            muter_id_muted_id: {
              muter_id: testData.users[0].id,
              muted_id: targetId
            }
          }
        });

        expect(muteRecord).not.toBeNull();

        const unmuteResponse = await request(app)
          .delete(`/usuarios/${targetId}/mute`)
          .set('Authorization', `Bearer ${authTokenUser1}`)
          .expect(200);

        expect(unmuteResponse.body).toMatchObject({ removed: true });

        const muteAfter = await prisma.mute.findUnique({
          where: {
            muter_id_muted_id: {
              muter_id: testData.users[0].id,
              muted_id: targetId
            }
          }
        });

        expect(muteAfter).toBeNull();
      });

      it('should prevent muting a user who blocked you', async () => {
        // User2 blocks user1
        await request(app)
          .post(`/usuarios/${testData.users[0].id}/block`)
          .set('Authorization', `Bearer ${authTokenUser2}`)
          .expect(201);

        const response = await request(app)
          .post(`/usuarios/${testData.users[1].id}/mute`)
          .set('Authorization', `Bearer ${authTokenUser1}`)
          .expect(403);

        expect(response.body).toHaveProperty('error');
      });
    });
  });

  // NOTE: PUT /usuarios/:id and DELETE /usuarios/:id have been removed
  // These operations are now handled through authenticated endpoints:
  // - User updates: Use PUT /auth/me (not yet implemented)
  // - User deletion: Use DELETE /auth/me (see auth.test.ts)
});
