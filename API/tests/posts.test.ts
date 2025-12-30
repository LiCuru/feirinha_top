// tests/posts.test.ts
// eslint-disable-next-line @typescript-eslint/triple-slash-reference
/// <reference types="jest" />
import request from 'supertest';
import { app } from './test-app';
import { TestSetup } from './setup';
import { prisma } from '../src/prismaClient';

describe('Post Management Endpoints', () => {
  let testData: any;
  let authTokenUser1: string; // session token for first user (owner of first post)
  let authTokenUser2: string; // session token for second user (owner of second post)

  beforeEach(async () => {
    await TestSetup.clearDatabase();
    testData = await TestSetup.seedTestData();
    // Create sessions for both users for authenticated routes
    authTokenUser1 = await TestSetup.createTestSession(testData.users[0].id);
    authTokenUser2 = await TestSetup.createTestSession(testData.users[1].id);
  });

  afterEach(async () => {
    await TestSetup.clearDatabase();
  });

  describe('POST /posts', () => {
    it('should create a new post successfully', async () => {
      const postData = {
        nome: 'New Test Post',
        preco: 299.99,
        tipo: 'produto'
      };

      const response = await request(app)
        .post('/posts')
        .set('Authorization', `Bearer ${authTokenUser1}`)
        .send(postData)
        .expect(201);

      expect(response.body).toHaveProperty('message', 'Post criado com sucesso');
      expect(response.body).toHaveProperty('post');
      expect(response.body.post).toHaveProperty('id');
      expect(response.body.post.nome).toBe(postData.nome);
      expect(response.body.post.preco).toBe(postData.preco.toString());
      expect(response.body.post.usuario_id).toBe(testData.users[0].id);
    });

    it('should reject post creation when not authenticated', async () => {
      const postData = {
        nome: 'Unauth Post',
        preco: 49.99,
        tipo: 'produto'
      };

      const response = await request(app)
        .post('/posts')
        .send(postData)
        .expect(401);

      // Depending on middleware stage, message can vary; just ensure error key exists
      expect(response.body).toHaveProperty('error');
    });

    it('should reject post creation with invalid data', async () => {
      const postData = {
        nome: 'A', // Too short
        preco: -10 // Negative price
      };

      const response = await request(app)
        .post('/posts')
        .set('Authorization', `Bearer ${authTokenUser1}`)
        .send(postData)
        .expect(400);

      expect(response.body).toHaveProperty('error');
      expect(response.body).toHaveProperty('details');
    });

    it('should reject post creation with missing fields', async () => {
      const postData = {
        nome: 'Test Post'
        // Missing tipo (required field)
      };

      const response = await request(app)
        .post('/posts')
        .set('Authorization', `Bearer ${authTokenUser1}`)
        .send(postData)
        .expect(400);

      expect(response.body).toHaveProperty('error');
    });

    it('should handle decimal prices correctly', async () => {
      const postData = {
        nome: 'Decimal Price Post',
        preco: 123.45,
        tipo: 'produto'
      };

      const response = await request(app)
        .post('/posts')
        .set('Authorization', `Bearer ${authTokenUser1}`)
        .send(postData)
        .expect(201);

      expect(response.body.post.preco).toBe('123.45');
    });
  });

  describe('GET /posts', () => {
    it('should return all posts with user information', async () => {
      const response = await request(app)
        .get('/posts')
        .expect(200);

      expect(Array.isArray(response.body)).toBe(true);
      expect(response.body.length).toBeGreaterThan(0);

      // Check structure of returned posts
      response.body.forEach((post: any) => {
        expect(post).toHaveProperty('id');
        expect(post).toHaveProperty('nome');
        expect(post).toHaveProperty('preco');
        expect(post).toHaveProperty('usuario');
        expect(post.usuario).toHaveProperty('nome');
        expect(post.usuario).not.toHaveProperty('id');
        expect(post.usuario).not.toHaveProperty('email');
        expect(post.usuario).not.toHaveProperty('senha');
      });
    });

    it('should return empty array when no posts exist', async () => {
      await TestSetup.clearDatabase();

      const response = await request(app)
        .get('/posts')
        .expect(200);

      expect(Array.isArray(response.body)).toBe(true);
      expect(response.body.length).toBe(0);
    });
  });

  describe('GET /posts/:id', () => {
    it('should return specific post with user and images', async () => {
      const postId = testData.posts[0].id;

      const response = await request(app)
        .get(`/posts/${postId}`)
        .expect(200);

      expect(response.body).toHaveProperty('id', postId);
      expect(response.body).toHaveProperty('nome');
      expect(response.body.nome).toBeTruthy(); // Just check it exists
      expect(response.body).toHaveProperty('preco');
      expect(response.body).toHaveProperty('usuario');
      expect(response.body).toHaveProperty('imagens');
      expect(Array.isArray(response.body.imagens)).toBe(true);

      // Verify user data structure
      expect(response.body.usuario).toHaveProperty('nome');
      expect(response.body.usuario).not.toHaveProperty('id');
      expect(response.body.usuario).not.toHaveProperty('email');
      expect(response.body.usuario).not.toHaveProperty('senha');
    });

    it('should return 404 for non-existent post', async () => {
      const nonExistentId = 99999;

      const response = await request(app)
        .get(`/posts/${nonExistentId}`)
        .expect(404);

      expect(response.body).toHaveProperty('error', 'Post não encontrado.');
    });

    it('should return 400 for invalid post ID', async () => {
      const response = await request(app)
        .get('/posts/invalid-id')
        .expect(400);

      expect(response.body).toHaveProperty('error');
    });
  });

  describe('PUT /posts/:id', () => {
    it('should update post successfully', async () => {
      const postId = testData.posts[0].id;
      const updateData = {
        nome: 'Updated Post Name',
        preco: 399.99
      };

      const response = await request(app)
        .put(`/posts/${postId}`)
        .set('Authorization', `Bearer ${authTokenUser1}`)
        .send(updateData)
        .expect(200);

      expect(response.body).toHaveProperty('message', 'Post atualizado com sucesso');
      expect(response.body).toHaveProperty('post');
      expect(response.body.post.nome).toBe(updateData.nome);
      expect(response.body.post.preco).toBe(updateData.preco.toString());
    });

    it('should update post with partial data', async () => {
      const postId = testData.posts[0].id;
      const updateData = {
        nome: 'Only Name Updated'
        // Preco not provided
      };

      const response = await request(app)
        .put(`/posts/${postId}`)
        .set('Authorization', `Bearer ${authTokenUser1}`)
        .send(updateData)
        .expect(200);

      expect(response.body.post.nome).toBe(updateData.nome);
      // Preco should remain unchanged (previous value)
      expect(response.body.post).toHaveProperty('preco');
      expect(typeof response.body.post.preco).toBe('string');
    });

    it('should return 404 for non-existent post update', async () => {
      const nonExistentId = 99999;
      const updateData = {
        nome: 'Updated Name',
        preco: 299.99
      };

      const response = await request(app)
        .put(`/posts/${nonExistentId}`)
        .set('Authorization', `Bearer ${authTokenUser1}`)
        .send(updateData)
        .expect(404);

      expect(response.body).toHaveProperty('error', 'Post não encontrado.');
    });

    it('should reject update with invalid data', async () => {
      const postId = testData.posts[0].id;
      const updateData = {
        nome: 'A', // Too short
        preco: -10 // Negative price
      };

      const response = await request(app)
        .put(`/posts/${postId}`)
        .set('Authorization', `Bearer ${authTokenUser1}`)
        .send(updateData)
        .expect(400);

      expect(response.body).toHaveProperty('error');
    });

    it('should handle decimal price updates correctly', async () => {
      const postId = testData.posts[0].id;
      const updateData = {
        preco: 456.78
      };

      const response = await request(app)
        .put(`/posts/${postId}`)
        .set('Authorization', `Bearer ${authTokenUser1}`)
        .send(updateData)
        .expect(200);

      expect(response.body.post.preco).toBe('456.78');
    });

    it('should reject update when not authenticated', async () => {
      const postId = testData.posts[0].id;
      await request(app)
        .put(`/posts/${postId}`)
        .send({ nome: 'No Auth' })
        .expect(401);
    });
  });

  describe('DELETE /posts/:id', () => {
    it('should delete post successfully', async () => {
      const postId = testData.posts[0].id;

      const response = await request(app)
        .delete(`/posts/${postId}`)
        .set('Authorization', `Bearer ${authTokenUser1}`)
        .expect(200);

      expect(response.body).toHaveProperty('message', 'Post deletado com sucesso');

      // Verify post is actually deleted
      await request(app)
        .get(`/posts/${postId}`)
        .expect(404);
    });

    it('should delete post successfully (images remain as they belong to user)', async () => {
      const postId = testData.posts[0].id;

      // Create an image for the user (not linked to post in new architecture)
      const image = await prisma.imagem.create({
        data: {
          uploaded_by: testData.users[0].id,
          imagem_url: 'http://localhost:3000/uploads/test-image.jpg'
        }
      });

      // Delete the post
      await request(app)
        .delete(`/posts/${postId}`)
        .set('Authorization', `Bearer ${authTokenUser1}`)
        .expect(200);

      // Verify post is deleted
      const deletedPost = await prisma.post.findUnique({
        where: { id: postId }
      });
      expect(deletedPost).toBeNull();

      // Verify image still exists (images belong to users, not posts in new architecture)
      const stillExistingImage = await prisma.imagem.findUnique({
        where: { id: image.id }
      });
      expect(stillExistingImage).not.toBeNull();

      // Clean up the test image
      await prisma.imagem.delete({ where: { id: image.id } });
    });

    it('should return 404 for non-existent post deletion', async () => {
      const nonExistentId = 99999;

      const response = await request(app)
        .delete(`/posts/${nonExistentId}`)
        .set('Authorization', `Bearer ${authTokenUser1}`)
        .expect(404);

      expect(response.body).toHaveProperty('error', 'Post não encontrado.');
    });

    it('should return 400 for invalid post ID', async () => {
      const response = await request(app)
        .delete('/posts/invalid-id')
        .set('Authorization', `Bearer ${authTokenUser1}`)
        .expect(400);

      expect(response.body).toHaveProperty('error');
    });

    it('should reject deletion when not authenticated', async () => {
      const postId = testData.posts[0].id;
      await request(app)
        .delete(`/posts/${postId}`)
        .expect(401);
    });
  });


});
