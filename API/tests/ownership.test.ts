// tests/ownership.test.ts
// eslint-disable-next-line @typescript-eslint/triple-slash-reference
/// <reference types="jest" />
// Focus: Authorization & ownership enforcement for posts and images

import request from 'supertest';
import { app } from './test-app';
import { prisma } from '../src/prismaClient';
import { TestSetup } from './setup';
import path from 'path';

// Helper to create a session token using TestSetup
async function loginAs(userIndex: number, seed: any) {
  const user = seed.users[userIndex];
  const sessionToken = await TestSetup.createTestSession(user.id);
  return { user, token: sessionToken };
}

describe('Ownership & Authorization', () => {
  let seed: any;

  beforeEach(async () => {
    await TestSetup.clearDatabase();
    seed = await TestSetup.seedTestData();
  });

  afterEach(async () => {
    await TestSetup.clearDatabase();
  });

  describe('GET /me/posts (filtered by user)', () => {
    it('returns only authenticated user posts', async () => {
      const { token: tokenUser1 } = await loginAs(0, seed);
      const { token: tokenUser2 } = await loginAs(1, seed);

      const res1 = await request(app)
        .get('/me/posts')
        .set('Authorization', `Bearer ${tokenUser1}`)
        .expect(200);

      const res2 = await request(app)
        .get('/me/posts')
        .set('Authorization', `Bearer ${tokenUser2}`)
        .expect(200);

      // Verify posts belong to the correct users
      expect(res1.body.every((p: any) => p.usuario_id === seed.users[0].id)).toBe(true);
      expect(res2.body.every((p: any) => p.usuario_id === seed.users[1].id)).toBe(true);
    });

    it('returns 401 when no auth token provided', async () => {
      await request(app)
        .get('/me/posts')
        .expect(401);
    });
  });

  describe('PUT /posts/:id ownership enforcement', () => {
    it('allows owner to update post', async () => {
      const { token } = await loginAs(0, seed);
      const postId = seed.posts[0].id; // owned by user 0

      await request(app)
        .put(`/posts/${postId}`)
        .set('Authorization', `Bearer ${token}`)
        .send({ nome: 'Owner Updated', preco: 555.55 })
        .expect(200);
    });

    it('denies non-owner update', async () => {
      const { token } = await loginAs(1, seed); // user 1
      const postId = seed.posts[0].id; // owned by user 0

      const res = await request(app)
        .put(`/posts/${postId}`)
        .set('Authorization', `Bearer ${token}`)
        .send({ nome: 'Hacker Update' })
        .expect(403);

      expect(res.body).toHaveProperty('error');
    });

    it('returns 401 when unauthenticated', async () => {
      const postId = seed.posts[0].id;
      await request(app)
        .put(`/posts/${postId}`)
        .send({ nome: 'No Auth' })
        .expect(401);
    });
  });

  describe('DELETE /posts/:id ownership enforcement', () => {
    it('allows owner to delete post', async () => {
      const { token } = await loginAs(0, seed);
      const postId = seed.posts[0].id; // owned by user 0

      await request(app)
        .delete(`/posts/${postId}`)
        .set('Authorization', `Bearer ${token}`)
        .expect(200);
    });

    it('denies non-owner deletion', async () => {
      const { token } = await loginAs(1, seed); // user 1
      const postId = seed.posts[0].id; // owned by user 0

      await request(app)
        .delete(`/posts/${postId}`)
        .set('Authorization', `Bearer ${token}`)
        .expect(403);
    });

    it('returns 401 when unauthenticated', async () => {
      const postId = seed.posts[0].id;
      await request(app)
        .delete(`/posts/${postId}`)
        .expect(401);
    });
  });

  describe('POST /imagens ownership enforcement', () => {
    it('allows authenticated user to upload image', async () => {
      const { token } = await loginAs(0, seed);
      const filePath = path.join(__dirname, 'fixtures', 'dummy.jpg');
      const res = await request(app)
        .post('/imagens')
        .set('Authorization', `Bearer ${token}`)
        .attach('imagem', filePath)
        .expect(201);

      expect(res.body).toHaveProperty('message', 'Imagem criada com sucesso');
      expect(res.body).toHaveProperty('imagem');
      expect(res.body.imagem).toHaveProperty('uploaded_by', seed.users[0].id);
      expect(res.body.imagem).toHaveProperty('imagem_url');
      const dbImage = await prisma.imagem.findUnique({ where: { id: res.body.imagem.id } });
      expect(dbImage).not.toBeNull();
      expect(dbImage?.uploaded_by).toBe(seed.users[0].id);
    });

    it('allows different user to upload their own image', async () => {
      const { token } = await loginAs(1, seed);

      const res = await request(app)
        .post('/imagens')
        .set('Authorization', `Bearer ${token}`)
        .attach('imagem', path.join(__dirname, 'fixtures', 'dummy.jpg'))
        .expect(201);

      expect(res.body).toHaveProperty('message', 'Imagem criada com sucesso');
      expect(res.body.imagem).toHaveProperty('uploaded_by', seed.users[1].id);
    });

    it('returns 401 when unauthenticated upload attempted', async () => {
      await request(app)
        .post('/imagens')
        .attach('imagem', path.join(__dirname, 'fixtures', 'dummy.jpg'))
        .expect(401);
    });
  });
});
