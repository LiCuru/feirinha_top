// tests/postApproval.test.ts
import request from 'supertest';
import { app } from './test-app';
import { TestSetup } from './setup';
import { prisma } from '../src/prismaClient';

describe('Post Approval Status Tests', () => {
  let authTokenUser1: string;
  let testPostId: number;
  let testData: any;

  beforeEach(async () => {
    await TestSetup.clearDatabase();
    testData = await TestSetup.seedTestData();
    authTokenUser1 = await TestSetup.createTestSession(testData.users[0].id);
    // Create a test post
    const postResponse = await request(app)
      .post('/posts')
      .set('Authorization', `Bearer ${authTokenUser1}`)
      .send({
        nome: 'Test Product',
        descricao: 'Test description',
        preco: 100,
        tipo: 'venda'
      });
    
    testPostId = postResponse.body.post.id;
  });

  describe('GET /posts/:postId/approval-status', () => {
    it('should return approval status for a complete approved post', async () => {
      // Add an approved image
      const image = await prisma.imagem.create({
        data: {
          imagem_url: 'https://example.com/test.jpg',
          uploaded_by: testData.users[0].id,
          approved: true
        }
      });

      // Link image to post
      await request(app)
        .post(`/posts/${testPostId}/imagem`)
        .set('Authorization', `Bearer ${authTokenUser1}`)
        .send({ imagem_id: image.id });

      const response = await request(app)
        .get(`/posts/${testPostId}/approval-status`)
        .set('Authorization', `Bearer ${authTokenUser1}`)
        .set('Authorization', `Bearer ${authTokenUser1}`)
        .expect(200);

      expect(response.body).toHaveProperty('post_id', testPostId);
      expect(response.body).toHaveProperty('isApproved', true);
      expect(response.body).toHaveProperty('hasAllAttributes', true);
      expect(response.body).toHaveProperty('allAttributesApproved', true);
      expect(response.body).toHaveProperty('details');
      expect(response.body.details).toEqual({
        hasNome: true,
        nomeAprovado: true,
        hasDescricao: true,
        descricaoAprovado: true,
        hasPreco: true,
        hasImagem: true,
        imagemAprovada: true
      });
      expect(response.body.missing).toEqual([]);
      expect(response.body.rejected).toEqual([]);
    });

    it('should return not approved when missing image', async () => {
      const response = await request(app)
        .get(`/posts/${testPostId}/approval-status`)
        .set('Authorization', `Bearer ${authTokenUser1}`)
        .set('Authorization', `Bearer ${authTokenUser1}`)
        .expect(200);

      expect(response.body.isApproved).toBe(false);
      expect(response.body.hasAllAttributes).toBe(false);
      expect(response.body.details.hasImagem).toBe(false);
      expect(response.body.missing).toContain('imagem');
    });

    it('should return not approved when nome has forbidden content', async () => {
      // Update name with forbidden content
      await request(app)
        .post(`/posts/${testPostId}/nome`)
        .set('Authorization', `Bearer ${authTokenUser1}`)
        .send({ nome: 'R1f4 de iPhone' });

      // Add approved image
      const image = await prisma.imagem.create({
        data: {
          imagem_url: 'https://example.com/test.jpg',
          uploaded_by: testData.users[0].id,
          approved: true
        }
      });

      await request(app)
        .post(`/posts/${testPostId}/imagem`)
        .set('Authorization', `Bearer ${authTokenUser1}`)
        .send({ imagem_id: image.id });

      const response = await request(app)
        .get(`/posts/${testPostId}/approval-status`)
        .set('Authorization', `Bearer ${authTokenUser1}`)
        .expect(200);

      expect(response.body.isApproved).toBe(false);
      expect(response.body.hasAllAttributes).toBe(true);
      expect(response.body.allAttributesApproved).toBe(false);
      expect(response.body.details.nomeAprovado).toBe(false);
      expect(response.body.rejected).toContain('nome');
    });

    it('should return not approved when descricao has forbidden content', async () => {
      // Update description with forbidden content
      await request(app)
        .post(`/posts/${testPostId}/descricao`)
        .set('Authorization', `Bearer ${authTokenUser1}`)
        .send({ descricao: 'V4quinha para ajudar' });

      // Add approved image
      const image = await prisma.imagem.create({
        data: {
          imagem_url: 'https://example.com/test.jpg',
          uploaded_by: testData.users[0].id,
          approved: true
        }
      });

      await request(app)
        .post(`/posts/${testPostId}/imagem`)
        .set('Authorization', `Bearer ${authTokenUser1}`)
        .send({ imagem_id: image.id });

      const response = await request(app)
        .get(`/posts/${testPostId}/approval-status`)
        .set('Authorization', `Bearer ${authTokenUser1}`)
        .expect(200);

      expect(response.body.isApproved).toBe(false);
      expect(response.body.hasAllAttributes).toBe(true);
      expect(response.body.allAttributesApproved).toBe(false);
      expect(response.body.details.descricaoAprovado).toBe(false);
      expect(response.body.rejected).toContain('descricao');
    });

    it('should return not approved when image is not approved', async () => {
      // Add unapproved image
      const image = await prisma.imagem.create({
        data: {
          imagem_url: 'https://example.com/test.jpg',
          uploaded_by: testData.users[0].id,
          approved: false
        }
      });

      await request(app)
        .post(`/posts/${testPostId}/imagem`)
        .set('Authorization', `Bearer ${authTokenUser1}`)
        .send({ imagem_id: image.id });

      const response = await request(app)
        .get(`/posts/${testPostId}/approval-status`)
        .set('Authorization', `Bearer ${authTokenUser1}`)
        .expect(200);

      expect(response.body.isApproved).toBe(false);
      expect(response.body.hasAllAttributes).toBe(true);
      expect(response.body.allAttributesApproved).toBe(false);
      expect(response.body.details.imagemAprovada).toBe(false);
      expect(response.body.rejected).toContain('imagem');
    });

    it('should return 404 for non-existent post', async () => {
      await request(app)
        .get('/posts/99999/approval-status')
        .set('Authorization', `Bearer ${authTokenUser1}`)
        .expect(404);
    });

    it('should work with authentication', async () => {
      const response = await request(app)
        .get(`/posts/${testPostId}/approval-status`)
        .set('Authorization', `Bearer ${authTokenUser1}`)
        .expect(200);

      expect(response.body).toHaveProperty('post_id', testPostId);
      expect(response.body).toHaveProperty('isApproved');
    });

    it('should reject without authentication', async () => {
      await request(app)
        .get(`/posts/${testPostId}/approval-status`)
        .expect(401);
    });

    it('should handle post with missing multiple attributes', async () => {
      // Create a minimal post with only nome
      const minimalPost = await prisma.post.create({
        data: {
          usuario_id: testData.users[0].id,
          created_by: testData.users[0].id,
          tipo: 'venda'
        }
      });

      await prisma.postNome.create({
        data: {
          post_id: minimalPost.id,
          nome: 'Minimal Product',
          modified_by: testData.users[0].id,
          aprovado: true
        }
      });

      const response = await request(app)
        .get(`/posts/${minimalPost.id}/approval-status`)
        .set('Authorization', `Bearer ${authTokenUser1}`)
        .expect(200);

      expect(response.body.isApproved).toBe(false);
      expect(response.body.hasAllAttributes).toBe(false);
      expect(response.body.missing).toContain('descricao');
      expect(response.body.missing).toContain('imagem');
      // preco should NOT be in missing (it's optional)
      expect(response.body.missing).not.toContain('preco');
    });

    it('should use latest temporal values', async () => {
      // Add approved image
      const image = await prisma.imagem.create({
        data: {
          imagem_url: 'https://example.com/test.jpg',
          uploaded_by: testData.users[0].id,
          approved: true
        }
      });

      await request(app)
        .post(`/posts/${testPostId}/imagem`)
        .set('Authorization', `Bearer ${authTokenUser1}`)
        .send({ imagem_id: image.id });

      // First check - should be approved
      let response = await request(app)
        .get(`/posts/${testPostId}/approval-status`)
        .set('Authorization', `Bearer ${authTokenUser1}`)
        .expect(200);

      expect(response.body.isApproved).toBe(true);

      // Update nome with forbidden content (creates new temporal record)
      await request(app)
        .post(`/posts/${testPostId}/nome`)
        .set('Authorization', `Bearer ${authTokenUser1}`)
        .send({ nome: 'R1f4 de produto' });

      // Second check - should now be rejected
      response = await request(app)
        .get(`/posts/${testPostId}/approval-status`)
        .set('Authorization', `Bearer ${authTokenUser1}`)
        .expect(200);

      expect(response.body.isApproved).toBe(false);
      expect(response.body.details.nomeAprovado).toBe(false);
      expect(response.body.rejected).toContain('nome');
    });

    it('should approve post without preco (preco is optional)', async () => {
      // Create post without price
      const postWithoutPrice = await prisma.post.create({
        data: {
          usuario_id: testData.users[0].id,
          created_by: testData.users[0].id,
          tipo: 'venda'
        }
      });

      // Add nome
      await prisma.postNome.create({
        data: {
          post_id: postWithoutPrice.id,
          nome: 'Free Item',
          modified_by: testData.users[0].id,
          aprovado: true
        }
      });

      // Add descricao
      await prisma.postDescricao.create({
        data: {
          post_id: postWithoutPrice.id,
          descricao: 'This item is free',
          modified_by: testData.users[0].id,
          aprovado: true
        }
      });

      // Add approved image
      const image = await prisma.imagem.create({
        data: {
          imagem_url: 'https://example.com/free-item.jpg',
          uploaded_by: testData.users[0].id,
          approved: true
        }
      });

      await prisma.postImagem.create({
        data: {
          post_id: postWithoutPrice.id,
          imagem_id: image.id,
          modified_by: testData.users[0].id
        }
      });

      const response = await request(app)
        .get(`/posts/${postWithoutPrice.id}/approval-status`)
        .set('Authorization', `Bearer ${authTokenUser1}`)
        .expect(200);

      expect(response.body.isApproved).toBe(true);
      expect(response.body.hasAllAttributes).toBe(true);
      expect(response.body.allAttributesApproved).toBe(true);
      expect(response.body.details.hasPreco).toBe(false); // no price
      expect(response.body.details.hasNome).toBe(true);
      expect(response.body.details.hasDescricao).toBe(true);
      expect(response.body.details.hasImagem).toBe(true);
      expect(response.body.missing).toEqual([]);
      expect(response.body.rejected).toEqual([]);
    });

    it.skip('should allow cooperativa member to check post approval status (DISABLED - table removed)', async () => {
      // Create a cooperativa
      const cooperativa = await prisma.cooperativa.create({
        data: {
          username_slug: 'test-coop'
        }
      });

      // Add BOTH users as cooperativa members
      await prisma.cooperativaUsuario.create({
        data: {
          cooperativa_id: cooperativa.id,
          usuario_id: testData.users[0].id,
          modified_by: testData.users[0].id,
          modification_type: 'add'
        }
      });

      await prisma.cooperativaUsuario.create({
        data: {
          cooperativa_id: cooperativa.id,
          usuario_id: testData.users[1].id,
          modified_by: testData.users[0].id,
          modification_type: 'add'
        }
      });

      // Create a post owned by the cooperativa (created by user1)
      const postResponse = await request(app)
        .post('/posts')
        .set('Authorization', `Bearer ${authTokenUser1}`)
        .send({
          nome: 'Cooperativa Product',
          descricao: 'Test description',
          preco: 100,
          tipo: 'venda',
          cooperativa_id: cooperativa.id
        });

      const cooperativaPostId = postResponse.body.post.id;

      // User2 (cooperativa member) should be able to check approval status
      const authTokenUser2 = await TestSetup.createTestSession(testData.users[1].id);
      const response = await request(app)
        .get(`/posts/${cooperativaPostId}/approval-status`)
        .set('Authorization', `Bearer ${authTokenUser2}`)
        .expect(200);

      expect(response.body).toHaveProperty('post_id', cooperativaPostId);
      expect(response.body).toHaveProperty('isApproved');
    });

    it('should allow grupo member to check post approval status', async () => {
      // Create a grupo
      const grupo = await prisma.grupo.create({
        data: {
          username_slug: 'test-grupo'
        }
      });

      // Add BOTH users as grupo members
      await prisma.grupoUsuario.create({
        data: {
          grupo_id: grupo.id,
          usuario_id: testData.users[0].id,
          modified_by: testData.users[0].id,
          modification_type: 'add'
        }
      });

      await prisma.grupoUsuario.create({
        data: {
          grupo_id: grupo.id,
          usuario_id: testData.users[1].id,
          modified_by: testData.users[0].id,
          modification_type: 'add'
        }
      });

      // Create a post owned by the grupo (created by user1)
      const postResponse = await request(app)
        .post('/posts')
        .set('Authorization', `Bearer ${authTokenUser1}`)
        .send({
          nome: 'Grupo Product',
          descricao: 'Test description',
          preco: 100,
          tipo: 'venda',
          grupo_id: grupo.id
        });

      const grupoPostId = postResponse.body.post.id;

      // User2 (grupo member) should be able to check approval status
      const authTokenUser2 = await TestSetup.createTestSession(testData.users[1].id);
      const response = await request(app)
        .get(`/posts/${grupoPostId}/approval-status`)
        .set('Authorization', `Bearer ${authTokenUser2}`)
        .expect(200);

      expect(response.body).toHaveProperty('post_id', grupoPostId);
      expect(response.body).toHaveProperty('isApproved');
    });

    it('should deny access to non-member for cooperativa post', async () => {
      // Create a cooperativa
      const cooperativa = await prisma.cooperativa.create({
        data: {
          username_slug: 'test-coop-restricted'
        }
      });

      // Create a post owned by the cooperativa (only user1 is implicitly associated)
      const postResponse = await request(app)
        .post('/posts')
        .set('Authorization', `Bearer ${authTokenUser1}`)
        .send({
          nome: 'Restricted Cooperativa Product',
          descricao: 'Test description',
          preco: 100,
          tipo: 'venda',
          cooperativa_id: cooperativa.id
        });

      const cooperativaPostId = postResponse.body.post.id;

      // User2 (not a cooperativa member) should NOT be able to check approval status
      const authTokenUser2 = await TestSetup.createTestSession(testData.users[1].id);
      const response = await request(app)
        .get(`/posts/${cooperativaPostId}/approval-status`)
        .set('Authorization', `Bearer ${authTokenUser2}`)
        .expect(403);

      expect(response.body).toHaveProperty('error');
    });

    it('should deny access to removed cooperativa member', async () => {
      // Create a cooperativa
      const cooperativa = await prisma.cooperativa.create({
        data: {
          username_slug: 'test-coop-removed'
        }
      });

      // Add user2 as a cooperativa member
      await prisma.cooperativaUsuario.create({
        data: {
          cooperativa_id: cooperativa.id,
          usuario_id: testData.users[1].id,
          modified_by: testData.users[0].id,
          modification_type: 'add'
        }
      });

      // Remove user2 from cooperativa
      await prisma.cooperativaUsuario.create({
        data: {
          cooperativa_id: cooperativa.id,
          usuario_id: testData.users[1].id,
          modified_by: testData.users[0].id,
          modification_type: 'remove'
        }
      });

      // Create a post owned by the cooperativa
      const postResponse = await request(app)
        .post('/posts')
        .set('Authorization', `Bearer ${authTokenUser1}`)
        .send({
          nome: 'Cooperativa Product After Removal',
          descricao: 'Test description',
          preco: 100,
          tipo: 'venda',
          cooperativa_id: cooperativa.id
        });

      const cooperativaPostId = postResponse.body.post.id;

      // User2 (removed member) should NOT be able to check approval status
      const authTokenUser2 = await TestSetup.createTestSession(testData.users[1].id);
      const response = await request(app)
        .get(`/posts/${cooperativaPostId}/approval-status`)
        .set('Authorization', `Bearer ${authTokenUser2}`)
        .expect(403);

      expect(response.body).toHaveProperty('error');
    });
  });
});