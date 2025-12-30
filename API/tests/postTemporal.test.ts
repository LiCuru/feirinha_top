// tests/postTemporal.test.ts
// Tests for post temporal attribute endpoints
/// <reference types="jest" />
import request from 'supertest';
import { app } from './test-app';
import { TestSetup } from './setup';
import { prisma } from '../src/prismaClient';

describe('Post Temporal Attributes Endpoints', () => {
  let testData: any;
  let authTokenUser1: string;
  let authTokenUser2: string;
  let testPostId: number;

  beforeEach(async () => {
    await TestSetup.clearDatabase();
    testData = await TestSetup.seedTestData();
    authTokenUser1 = await TestSetup.createTestSession(testData.users[0].id);
    authTokenUser2 = await TestSetup.createTestSession(testData.users[1].id);
    
    // Create a test post for temporal operations
    const postResponse = await request(app)
      .post('/posts')
      .set('Authorization', `Bearer ${authTokenUser1}`)
      .send({
        nome: 'Initial Post Name',
        preco: 100,
        descricao: 'Initial description',
        tipo: 'venda'
      });
    
    if (postResponse.status !== 201) {
      throw new Error(`Failed to create test post: ${postResponse.status} ${JSON.stringify(postResponse.body)}`);
    }
    
    testPostId = postResponse.body.post.id;
    
    if (!testPostId) {
      throw new Error('Test post ID is undefined');
    }
  });

  afterEach(async () => {
    await TestSetup.clearDatabase();
  });

  // ============================================================================
  // POST /posts/:id/nome - Add Post Name (Temporal)
  // ============================================================================
  describe('POST /posts/:id/nome', () => {
    it('should add a new name to a post successfully', async () => {
      // Add logging to debug
      console.log('Test Post ID:', testPostId);
      console.log('Auth Token:', authTokenUser1 ? 'exists' : 'missing');
      
      // First verify post exists
      const checkPost = await request(app)
        .get(`/posts/${testPostId}`)
        .expect(200);
      
      console.log('Post exists:', checkPost.body);
      
      const response = await request(app)
        .post(`/posts/${testPostId}/nome`)
        .set('Authorization', `Bearer ${authTokenUser1}`)
        .send({ nome: 'Updated Post Name' });
      
      console.log('Response status:', response.status);
      console.log('Response body:', response.body);
      
      expect(response.status).toBe(201);
      expect(response.body).toHaveProperty('message', 'Nome do post atualizado com sucesso');
      expect(response.body.postNome).toHaveProperty('post_id', testPostId);
      expect(response.body.postNome).toHaveProperty('nome', 'Updated Post Name');
      expect(response.body.postNome).toHaveProperty('modified_by', testData.users[0].id);
      expect(response.body.postNome).toHaveProperty('aprovado', true);
      expect(response.body).toHaveProperty('aprovado', true);
    });

    it('should reject name with forbidden content', async () => {
      const response = await request(app)
        .post(`/posts/${testPostId}/nome`)
        .set('Authorization', `Bearer ${authTokenUser1}`)
        .send({ nome: 'R1f4 de iPhone' })
        .expect(201);

      expect(response.body.postNome).toHaveProperty('aprovado', false);
      expect(response.body).toHaveProperty('aprovado', false);
    });

    it('should reject when not authenticated', async () => {
      await request(app)
        .post(`/posts/${testPostId}/nome`)
        .send({ nome: 'New Name' })
        .expect(401);
    });

    it('should reject when user is not the post owner', async () => {
      const response = await request(app)
        .post(`/posts/${testPostId}/nome`)
        .set('Authorization', `Bearer ${authTokenUser2}`)
        .send({ nome: 'Unauthorized Name' })
        .expect(403);

      expect(response.body).toHaveProperty('error', 'Sem permissão');
    });

    it('should reject when post does not exist', async () => {
      await request(app)
        .post('/posts/99999/nome')
        .set('Authorization', `Bearer ${authTokenUser1}`)
        .send({ nome: 'Name for nonexistent post' })
        .expect(404);
    });

    it('should reject when nome is empty', async () => {
      await request(app)
        .post(`/posts/${testPostId}/nome`)
        .set('Authorization', `Bearer ${authTokenUser1}`)
        .send({ nome: '' })
        .expect(400);
    });

    it('should reject when nome is missing', async () => {
      await request(app)
        .post(`/posts/${testPostId}/nome`)
        .set('Authorization', `Bearer ${authTokenUser1}`)
        .send({})
        .expect(400);
    });

    it('should create multiple temporal records for the same post', async () => {
      // Add first name
      await request(app)
        .post(`/posts/${testPostId}/nome`)
        .set('Authorization', `Bearer ${authTokenUser1}`)
        .send({ nome: 'First Update' })
        .expect(201);

      // Add second name
      await request(app)
        .post(`/posts/${testPostId}/nome`)
        .set('Authorization', `Bearer ${authTokenUser1}`)
        .send({ nome: 'Second Update' })
        .expect(201);

      // Verify both records exist in database
      const records = await prisma.postNome.findMany({
        where: { post_id: testPostId },
        orderBy: { timestamp: 'desc' }
      });

      expect(records).toHaveLength(3); // Initial + 2 updates
      expect(records[0].nome).toBe('Second Update');
      expect(records[1].nome).toBe('First Update');
    });
  });

  // ============================================================================
  // POST /posts/:id/descricao - Add Post Description (Temporal)
  // ============================================================================
  describe('POST /posts/:id/descricao', () => {
    it('should add a new description to a post successfully', async () => {
      const response = await request(app)
        .post(`/posts/${testPostId}/descricao`)
        .set('Authorization', `Bearer ${authTokenUser1}`)
        .send({ descricao: 'Updated detailed description' })
        .expect(201);

      expect(response.body).toHaveProperty('message', 'Descrição do post atualizada com sucesso');
      expect(response.body.postDescricao).toHaveProperty('post_id', testPostId);
      expect(response.body.postDescricao).toHaveProperty('descricao', 'Updated detailed description');
      expect(response.body.postDescricao).toHaveProperty('aprovado', true);
      expect(response.body).toHaveProperty('aprovado', true);
    });

    it('should reject description with forbidden content', async () => {
      const response = await request(app)
        .post(`/posts/${testPostId}/descricao`)
        .set('Authorization', `Bearer ${authTokenUser1}`)
        .send({ descricao: 'This is a v4qu1nh4 for money' })
        .expect(201);

      expect(response.body.postDescricao).toHaveProperty('aprovado', false);
      expect(response.body).toHaveProperty('aprovado', false);
    });

    it('should reject when not authenticated', async () => {
      await request(app)
        .post(`/posts/${testPostId}/descricao`)
        .send({ descricao: 'New Description' })
        .expect(401);
    });

    it('should reject when user is not the post owner', async () => {
      await request(app)
        .post(`/posts/${testPostId}/descricao`)
        .set('Authorization', `Bearer ${authTokenUser2}`)
        .send({ descricao: 'Unauthorized description' })
        .expect(403);
    });

    it('should reject when descricao is empty', async () => {
      await request(app)
        .post(`/posts/${testPostId}/descricao`)
        .set('Authorization', `Bearer ${authTokenUser1}`)
        .send({ descricao: '' })
        .expect(400);
    });
  });

  // ============================================================================
  // POST /posts/:id/preco - Add Post Price (Temporal)
  // ============================================================================
  describe('POST /posts/:id/preco', () => {
    it('should add a new price to a post successfully', async () => {
      const response = await request(app)
        .post(`/posts/${testPostId}/preco`)
        .set('Authorization', `Bearer ${authTokenUser1}`)
        .send({ preco: 250.50 })
        .expect(201);

      expect(response.body).toHaveProperty('message', 'Preço do post atualizado com sucesso');
      expect(response.body.postPreco).toHaveProperty('post_id', testPostId);
      expect(response.body.postPreco).toHaveProperty('preco');
      expect(parseFloat(response.body.postPreco.preco)).toBeCloseTo(250.50, 2);
      expect(response.body.postPreco).toHaveProperty('modified_by', testData.users[0].id);
    });

    it('should accept zero price', async () => {
      const response = await request(app)
        .post(`/posts/${testPostId}/preco`)
        .set('Authorization', `Bearer ${authTokenUser1}`)
        .send({ preco: 0 })
        .expect(201);

      expect(parseFloat(response.body.postPreco.preco)).toBe(0);
    });

    it('should reject when not authenticated', async () => {
      await request(app)
        .post(`/posts/${testPostId}/preco`)
        .send({ preco: 100 })
        .expect(401);
    });

    it('should reject when user is not the post owner', async () => {
      await request(app)
        .post(`/posts/${testPostId}/preco`)
        .set('Authorization', `Bearer ${authTokenUser2}`)
        .send({ preco: 200 })
        .expect(403);
    });

    it('should reject when preco is missing', async () => {
      await request(app)
        .post(`/posts/${testPostId}/preco`)
        .set('Authorization', `Bearer ${authTokenUser1}`)
        .send({})
        .expect(400);
    });

    it('should reject when preco is not a number', async () => {
      await request(app)
        .post(`/posts/${testPostId}/preco`)
        .set('Authorization', `Bearer ${authTokenUser1}`)
        .send({ preco: 'not a number' })
        .expect(400);
    });

    it('should track price changes over time', async () => {
      // Add multiple price updates
      await request(app)
        .post(`/posts/${testPostId}/preco`)
        .set('Authorization', `Bearer ${authTokenUser1}`)
        .send({ preco: 150 })
        .expect(201);

      await request(app)
        .post(`/posts/${testPostId}/preco`)
        .set('Authorization', `Bearer ${authTokenUser1}`)
        .send({ preco: 175 })
        .expect(201);

      await request(app)
        .post(`/posts/${testPostId}/preco`)
        .set('Authorization', `Bearer ${authTokenUser1}`)
        .send({ preco: 200 })
        .expect(201);

      // Verify all price records exist
      const priceHistory = await prisma.postPreco.findMany({
        where: { post_id: testPostId },
        orderBy: { timestamp: 'desc' }
      });

      expect(priceHistory).toHaveLength(4); // Initial + 3 updates
      expect(parseFloat(priceHistory[0].preco.toString())).toBe(200);
      expect(parseFloat(priceHistory[1].preco.toString())).toBe(175);
      expect(parseFloat(priceHistory[2].preco.toString())).toBe(150);
    });
  });

  // ============================================================================
  // POST /posts/:id/imagem - Link Image to Post (Temporal)
  // ============================================================================
  describe('POST /posts/:id/imagem', () => {
    let testImageId: number;

    beforeEach(async () => {
      // Create a test image
      const image = await prisma.imagem.create({
        data: {
          imagem_url: 'https://example.com/test-image.jpg',
          uploaded_by: testData.users[0].id,
          approved: true
        }
      });
      testImageId = image.id;
    });

    it('should link an image to a post successfully', async () => {
      const response = await request(app)
        .post(`/posts/${testPostId}/imagem`)
        .set('Authorization', `Bearer ${authTokenUser1}`)
        .send({ imagem_id: testImageId })
        .expect(201);

      expect(response.body).toHaveProperty('message', 'Imagem vinculada ao post com sucesso');
      expect(response.body.postImagem).toHaveProperty('post_id', testPostId);
      expect(response.body.postImagem).toHaveProperty('imagem_id', testImageId);
      expect(response.body.postImagem).toHaveProperty('modified_by', testData.users[0].id);
      expect(response.body.postImagem.imagem).toHaveProperty('id', testImageId);
      expect(response.body.postImagem.imagem).toHaveProperty('imagem_url');
    });

    it('should reject when not authenticated', async () => {
      await request(app)
        .post(`/posts/${testPostId}/imagem`)
        .send({ imagem_id: testImageId })
        .expect(401);
    });

    it('should reject when user is not the post owner', async () => {
      await request(app)
        .post(`/posts/${testPostId}/imagem`)
        .set('Authorization', `Bearer ${authTokenUser2}`)
        .send({ imagem_id: testImageId })
        .expect(403);
    });

    it('should reject when image does not exist', async () => {
      await request(app)
        .post(`/posts/${testPostId}/imagem`)
        .set('Authorization', `Bearer ${authTokenUser1}`)
        .send({ imagem_id: 99999 })
        .expect(404);
    });

    it('should reject when user does not own the image', async () => {
      // Create image owned by user2
      const otherUserImage = await prisma.imagem.create({
        data: {
          imagem_url: 'https://example.com/other-user-image.jpg',
          uploaded_by: testData.users[1].id,
          approved: true
        }
      });

      const response = await request(app)
        .post(`/posts/${testPostId}/imagem`)
        .set('Authorization', `Bearer ${authTokenUser1}`)
        .send({ imagem_id: otherUserImage.id })
        .expect(403);

      expect(response.body).toHaveProperty('error', 'Sem permissão');
    });

    it('should reject when imagem_id is missing', async () => {
      await request(app)
        .post(`/posts/${testPostId}/imagem`)
        .set('Authorization', `Bearer ${authTokenUser1}`)
        .send({})
        .expect(400);
    });

    it('should allow linking the same image multiple times', async () => {
      // Link first time
      await request(app)
        .post(`/posts/${testPostId}/imagem`)
        .set('Authorization', `Bearer ${authTokenUser1}`)
        .send({ imagem_id: testImageId })
        .expect(201);

      // Link second time (creates new temporal record)
      await request(app)
        .post(`/posts/${testPostId}/imagem`)
        .set('Authorization', `Bearer ${authTokenUser1}`)
        .send({ imagem_id: testImageId })
        .expect(201);

      // Verify both records exist
      const imageLinks = await prisma.postImagem.findMany({
        where: { 
          post_id: testPostId,
          imagem_id: testImageId
        },
        orderBy: { timestamp: 'desc' }
      });

      expect(imageLinks.length).toBeGreaterThanOrEqual(2);
    });

    it('should link multiple different images to one post', async () => {
      // Create second image
      const image2 = await prisma.imagem.create({
        data: {
          imagem_url: 'https://example.com/test-image-2.jpg',
          uploaded_by: testData.users[0].id,
          approved: true
        }
      });

      // Link first image
      await request(app)
        .post(`/posts/${testPostId}/imagem`)
        .set('Authorization', `Bearer ${authTokenUser1}`)
        .send({ imagem_id: testImageId })
        .expect(201);

      // Link second image
      await request(app)
        .post(`/posts/${testPostId}/imagem`)
        .set('Authorization', `Bearer ${authTokenUser1}`)
        .send({ imagem_id: image2.id })
        .expect(201);

      // Verify both images are linked
      const imageLinks = await prisma.postImagem.findMany({
        where: { post_id: testPostId },
        orderBy: { timestamp: 'desc' }
      });

      expect(imageLinks).toHaveLength(2);
      expect(imageLinks[0].imagem_id).toBe(image2.id);
      expect(imageLinks[1].imagem_id).toBe(testImageId);
    });
  });

  // ============================================================================
  // GET /posts/:id/imagens - Get Post Images (Temporal History)
  // ============================================================================
  describe('GET /posts/:id/imagens', () => {
    let testImageId1: number;
    let testImageId2: number;

    beforeEach(async () => {
      // Create test images
      const image1 = await prisma.imagem.create({
        data: {
          imagem_url: 'https://example.com/image-1.jpg',
          uploaded_by: testData.users[0].id,
          approved: true,
          mime_type: 'image/jpeg',
          file_size: 1024000
        }
      });
      testImageId1 = image1.id;

      const image2 = await prisma.imagem.create({
        data: {
          imagem_url: 'https://example.com/image-2.jpg',
          uploaded_by: testData.users[0].id,
          approved: true,
          mime_type: 'image/png',
          file_size: 2048000
        }
      });
      testImageId2 = image2.id;

      // Link images to post
      await request(app)
        .post(`/posts/${testPostId}/imagem`)
        .set('Authorization', `Bearer ${authTokenUser1}`)
        .send({ imagem_id: testImageId1 });

      await request(app)
        .post(`/posts/${testPostId}/imagem`)
        .set('Authorization', `Bearer ${authTokenUser1}`)
        .send({ imagem_id: testImageId2 });
    });

    it('should get all images for a post', async () => {
      const response = await request(app)
        .get(`/posts/${testPostId}/imagens`)
        .expect(200);

      expect(response.body).toHaveProperty('post_id', testPostId);
      expect(response.body).toHaveProperty('imagens');
      expect(Array.isArray(response.body.imagens)).toBe(true);
      expect(response.body.imagens).toHaveLength(2);
    });

    it('should return images with complete information', async () => {
      const response = await request(app)
        .get(`/posts/${testPostId}/imagens`)
        .expect(200);

      const firstImage = response.body.imagens[0];
      expect(firstImage).toHaveProperty('imagem_id');
      expect(firstImage).toHaveProperty('imagem_url');
      expect(firstImage).toHaveProperty('approved');
      expect(firstImage).toHaveProperty('mime_type');
      expect(firstImage).toHaveProperty('file_size');
      expect(firstImage).toHaveProperty('linked_at');
      expect(firstImage).toHaveProperty('linked_by');
      expect(firstImage.linked_by).toHaveProperty('id');
      expect(firstImage.linked_by).toHaveProperty('nome');
      expect(firstImage.linked_by).toHaveProperty('email');
    });

    it('should return images in descending order by timestamp', async () => {
      const response = await request(app)
        .get(`/posts/${testPostId}/imagens`)
        .expect(200);

      expect(response.body.imagens[0].imagem_id).toBe(testImageId2);
      expect(response.body.imagens[1].imagem_id).toBe(testImageId1);
    });

    it('should work without authentication (public endpoint)', async () => {
      await request(app)
        .get(`/posts/${testPostId}/imagens`)
        .expect(200);
    });

    it('should return 404 when post does not exist', async () => {
      await request(app)
        .get('/posts/99999/imagens')
        .expect(404);
    });

    it('should return empty array when post has no images', async () => {
      // Create new post without images
      const newPostResponse = await request(app)
        .post('/posts')
        .set('Authorization', `Bearer ${authTokenUser1}`)
        .send({
          nome: 'Post without images',
          preco: 100,
          tipo: 'venda'
        });

      const newPostId = newPostResponse.body.post.id;

      const response = await request(app)
        .get(`/posts/${newPostId}/imagens`)
        .expect(200);

      expect(response.body.imagens).toHaveLength(0);
    });
  });

  // ============================================================================
  // DELETE /posts/:postId/imagem/:imagemId - Remove Image from Post
  // ============================================================================
  describe('DELETE /posts/:postId/imagem/:imagemId', () => {
    let testImageId: number;

    beforeEach(async () => {
      // Create and link an image
      const image = await prisma.imagem.create({
        data: {
          imagem_url: 'https://example.com/test-image.jpg',
          uploaded_by: testData.users[0].id,
          approved: true
        }
      });
      testImageId = image.id;

      await request(app)
        .post(`/posts/${testPostId}/imagem`)
        .set('Authorization', `Bearer ${authTokenUser1}`)
        .send({ imagem_id: testImageId });
    });

    it('should remove an image link successfully', async () => {
      const response = await request(app)
        .delete(`/posts/${testPostId}/imagem/${testImageId}`)
        .set('Authorization', `Bearer ${authTokenUser1}`)
        .expect(200);

      expect(response.body).toHaveProperty('message', 'Imagem removida com sucesso (soft delete)');
      expect(response.body).toHaveProperty('imagem');
      expect(response.body.imagem).toHaveProperty('deleted', true);
      expect(response.body).toHaveProperty('note');
      
      // Verify the image was soft deleted
      const deletedImage = await prisma.imagem.findUnique({
        where: { id: testImageId }
      });
      expect(deletedImage).not.toBeNull();
      expect(deletedImage?.deleted).toBe(true);
    });

    it('should reject when not authenticated', async () => {
      await request(app)
        .delete(`/posts/${testPostId}/imagem/${testImageId}`)
        .expect(401);
    });

    it('should reject when user is not the post owner', async () => {
      await request(app)
        .delete(`/posts/${testPostId}/imagem/${testImageId}`)
        .set('Authorization', `Bearer ${authTokenUser2}`)
        .expect(403);
    });

    it('should return 404 when post does not exist', async () => {
      await request(app)
        .delete(`/posts/99999/imagem/${testImageId}`)
        .set('Authorization', `Bearer ${authTokenUser1}`)
        .expect(404);
    });

    it('should return 404 when image is not linked to post', async () => {
      // Create another image that is not linked
      const unlinkedImage = await prisma.imagem.create({
        data: {
          imagem_url: 'https://example.com/unlinked-image.jpg',
          uploaded_by: testData.users[0].id,
          approved: true
        }
      });

      await request(app)
        .delete(`/posts/${testPostId}/imagem/${unlinkedImage.id}`)
        .set('Authorization', `Bearer ${authTokenUser1}`)
        .expect(404);
    });

    it('should preserve history after removal (temporal system)', async () => {
      // Remove the link (which soft deletes the image)
      await request(app)
        .delete(`/posts/${testPostId}/imagem/${testImageId}`)
        .set('Authorization', `Bearer ${authTokenUser1}`)
        .expect(200);

      // Verify the link still exists in history
      const historyRecords = await prisma.postImagem.findMany({
        where: {
          post_id: testPostId,
          imagem_id: testImageId
        }
      });

      expect(historyRecords.length).toBeGreaterThan(0);
      
      // Verify the image still exists but is marked as deleted
      const deletedImage = await prisma.imagem.findUnique({
        where: { id: testImageId }
      });
      expect(deletedImage).not.toBeNull();
      expect(deletedImage?.deleted).toBe(true);
    });
  });

  // ============================================================================
  // Integration Tests - Multiple Temporal Operations
  // ============================================================================
  describe('Integration: Multiple temporal operations', () => {
    it('should handle complete post update workflow', async () => {
      let imageId: number;

      // 1. Create image
      const imageResponse = await prisma.imagem.create({
        data: {
          imagem_url: 'https://example.com/product.jpg',
          uploaded_by: testData.users[0].id,
          approved: true
        }
      });
      imageId = imageResponse.id;

      // 2. Update name
      const nameResponse = await request(app)
        .post(`/posts/${testPostId}/nome`)
        .set('Authorization', `Bearer ${authTokenUser1}`)
        .send({ nome: 'iPhone 13 Pro Max 256GB' })
        .expect(201);
      expect(nameResponse.body.aprovado).toBe(true);

      // 3. Update description
      const descResponse = await request(app)
        .post(`/posts/${testPostId}/descricao`)
        .set('Authorization', `Bearer ${authTokenUser1}`)
        .send({ descricao: 'Excellent condition, includes charger and box' })
        .expect(201);
      expect(descResponse.body.aprovado).toBe(true);

      // 4. Update price
      const priceResponse = await request(app)
        .post(`/posts/${testPostId}/preco`)
        .set('Authorization', `Bearer ${authTokenUser1}`)
        .send({ preco: 4500 })
        .expect(201);
      expect(priceResponse.body.postPreco).toBeDefined();

      // 5. Link image
      const imageResponse2 = await request(app)
        .post(`/posts/${testPostId}/imagem`)
        .set('Authorization', `Bearer ${authTokenUser1}`)
        .send({ imagem_id: imageId })
        .expect(201);
      expect(imageResponse2.body.postImagem).toBeDefined();

      // 6. Verify all temporal records exist
      const [names, descriptions, prices, images] = await Promise.all([
        prisma.postNome.count({ where: { post_id: testPostId } }),
        prisma.postDescricao.count({ where: { post_id: testPostId } }),
        prisma.postPreco.count({ where: { post_id: testPostId } }),
        prisma.postImagem.count({ where: { post_id: testPostId } })
      ]);

      expect(names).toBeGreaterThanOrEqual(2); // Initial + update
      expect(descriptions).toBeGreaterThanOrEqual(2);
      expect(prices).toBeGreaterThanOrEqual(2);
      expect(images).toBe(1);
    });

    it('should maintain history across multiple users modifying same post', async () => {
      // Make user2 a co-owner by setting usuario_id
      await prisma.post.update({
        where: { id: testPostId },
        data: { usuario_id: testData.users[1].id }
      });

      // User 1 updates name
      await request(app)
        .post(`/posts/${testPostId}/nome`)
        .set('Authorization', `Bearer ${authTokenUser1}`)
        .send({ nome: 'User 1 Update' })
        .expect(201);

      // User 2 updates name
      await request(app)
        .post(`/posts/${testPostId}/nome`)
        .set('Authorization', `Bearer ${authTokenUser2}`)
        .send({ nome: 'User 2 Update' })
        .expect(201);

      // Verify both updates are tracked
      const names = await prisma.postNome.findMany({
        where: { post_id: testPostId },
        orderBy: { timestamp: 'desc' }
      });

      expect(names.length).toBeGreaterThanOrEqual(3);
      expect(names[0].nome).toBe('User 2 Update');
      expect(names[0].modified_by).toBe(testData.users[1].id);
      expect(names[1].nome).toBe('User 1 Update');
      expect(names[1].modified_by).toBe(testData.users[0].id);
    });
  });
});
