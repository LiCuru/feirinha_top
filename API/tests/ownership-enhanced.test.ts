// tests/ownership-enhanced.test.ts
// eslint-disable-next-line @typescript-eslint/triple-slash-reference
/// <reference types="jest" />
// Focus: Enhanced ownership verification with cooperativa and grupo support

import request from 'supertest';
import { app } from './test-app';
import { prisma } from '../src/prismaClient';
import { TestSetup } from './setup';

// Helper to create a session token using TestSetup
async function loginAs(userId: string) {
  return await TestSetup.createTestSession(userId);
}

describe('Enhanced Ownership & Authorization (Cooperativa/Grupo)', () => {
  let testData: {
    users: any[];
    cooperativa: any;
    grupo: any;
    posts: {
      directOwnership: any;
      cooperativaPost: any;
      grupoPost: any;
      unrelatedPost: any;
    };
  };

  beforeEach(async () => {
    await TestSetup.clearDatabase();
    
    // Create test users
    const password = 'TestPass123@';
    const bcrypt = require('bcrypt');
    const hashedPassword = await bcrypt.hash(password, 12);

    const user1 = await prisma.usuario.create({
      data: { email: 'user1@test.com', senha: hashedPassword }
    });
    await prisma.usuarioNome.create({
      data: { usuario_id: user1.id, nome: 'User 1' }
    });

    const user2 = await prisma.usuario.create({
      data: { email: 'user2@test.com', senha: hashedPassword }
    });
    await prisma.usuarioNome.create({
      data: { usuario_id: user2.id, nome: 'User 2' }
    });

    const user3 = await prisma.usuario.create({
      data: { email: 'user3@test.com', senha: hashedPassword }
    });
    await prisma.usuarioNome.create({
      data: { usuario_id: user3.id, nome: 'User 3' }
    });

    const user4 = await prisma.usuario.create({
      data: { email: 'user4@test.com', senha: hashedPassword }
    });
    await prisma.usuarioNome.create({
      data: { usuario_id: user4.id, nome: 'User 4' }
    });

    // Create cooperativa and add user2 as member
    const cooperativa = await prisma.cooperativa.create({ data: {} });
    await prisma.cooperativaUsuario.create({
      data: {
        cooperativa_id: cooperativa.id,
        usuario_id: user2.id,
        modified_by: user2.id,
        modification_type: 'add'
      }
    });

    // Create grupo and add user3 as member
    const grupo = await prisma.grupo.create({ data: {} });
    await prisma.grupoUsuario.create({
      data: {
        grupo_id: grupo.id,
        usuario_id: user3.id,
        modified_by: user3.id,
        modification_type: 'add'
      }
    });

    // Create posts with different ownership scenarios
    // 1. Direct ownership - owned by user1
    const directPost = await prisma.post.create({
      data: {
        usuario_id: user1.id,
        created_by: user1.id,
        tipo: 'produto'
      }
    });
    await prisma.postNome.create({
      data: { post_id: directPost.id, nome: 'Direct Post', modified_by: user1.id }
    });

    // 2. Cooperativa post - created by user1, belongs to cooperativa (user2 is member)
    const cooperativaPost = await prisma.post.create({
      data: {
        usuario_id: user1.id,
        created_by: user1.id,
        cooperativa_id: cooperativa.id,
        tipo: 'produto'
      }
    });
    await prisma.postNome.create({
      data: { post_id: cooperativaPost.id, nome: 'Cooperativa Post', modified_by: user1.id }
    });

    // 3. Grupo post - created by user1, belongs to grupo (user3 is member)
    const grupoPost = await prisma.post.create({
      data: {
        usuario_id: user1.id,
        created_by: user1.id,
        grupo_id: grupo.id,
        tipo: 'produto'
      }
    });
    await prisma.postNome.create({
      data: { post_id: grupoPost.id, nome: 'Grupo Post', modified_by: user1.id }
    });

    // 4. Unrelated post - owned by user4, no cooperativa/grupo
    const unrelatedPost = await prisma.post.create({
      data: {
        usuario_id: user4.id,
        created_by: user4.id,
        tipo: 'produto'
      }
    });
    await prisma.postNome.create({
      data: { post_id: unrelatedPost.id, nome: 'Unrelated Post', modified_by: user4.id }
    });

    testData = {
      users: [user1, user2, user3, user4],
      cooperativa,
      grupo,
      posts: {
        directOwnership: directPost,
        cooperativaPost,
        grupoPost,
        unrelatedPost
      }
    };
  });

  afterEach(async () => {
    await TestSetup.clearDatabase();
  });

  describe('Direct Ownership (existing behavior)', () => {
    it('allows direct owner to update their post', async () => {
      const token = await loginAs(testData.users[0].id);
      
      const res = await request(app)
        .put(`/posts/${testData.posts.directOwnership.id}`)
        .set('Authorization', `Bearer ${token}`)
        .send({ nome: 'Updated by Owner' })
        .expect(200);

      expect(res.body.post.nome).toBe('Updated by Owner');
    });

    it('allows direct owner to delete their post', async () => {
      const token = await loginAs(testData.users[0].id);
      
      await request(app)
        .delete(`/posts/${testData.posts.directOwnership.id}`)
        .set('Authorization', `Bearer ${token}`)
        .expect(200);

      const deletedPost = await prisma.post.findUnique({
        where: { id: testData.posts.directOwnership.id }
      });
      expect(deletedPost).toBeNull();
    });

    it('denies non-owner from updating post', async () => {
      const token = await loginAs(testData.users[3].id); // user4 (unrelated)
      
      const res = await request(app)
        .put(`/posts/${testData.posts.directOwnership.id}`)
        .set('Authorization', `Bearer ${token}`)
        .send({ nome: 'Hacker Update' })
        .expect(403);

      expect(res.body).toHaveProperty('error');
      expect(res.body.error).toContain('permissão');
    });

    it('denies non-owner from deleting post', async () => {
      const token = await loginAs(testData.users[3].id); // user4 (unrelated)
      
      const res = await request(app)
        .delete(`/posts/${testData.posts.directOwnership.id}`)
        .set('Authorization', `Bearer ${token}`)
        .expect(403);

      expect(res.body).toHaveProperty('error');
    });
  });

  describe('Cooperativa Membership Access', () => {
    it('allows cooperativa member to update cooperativa post', async () => {
      const token = await loginAs(testData.users[1].id); // user2 (cooperativa member)
      
      const res = await request(app)
        .put(`/posts/${testData.posts.cooperativaPost.id}`)
        .set('Authorization', `Bearer ${token}`)
        .send({ nome: 'Updated by Cooperativa Member' })
        .expect(200);

      expect(res.body.post.nome).toBe('Updated by Cooperativa Member');
    });

    it('allows cooperativa member to delete cooperativa post', async () => {
      const token = await loginAs(testData.users[1].id); // user2 (cooperativa member)
      
      await request(app)
        .delete(`/posts/${testData.posts.cooperativaPost.id}`)
        .set('Authorization', `Bearer ${token}`)
        .expect(200);

      const deletedPost = await prisma.post.findUnique({
        where: { id: testData.posts.cooperativaPost.id }
      });
      expect(deletedPost).toBeNull();
    });

    it('denies non-cooperativa member from updating cooperativa post', async () => {
      const token = await loginAs(testData.users[2].id); // user3 (grupo member, not cooperativa)
      
      const res = await request(app)
        .put(`/posts/${testData.posts.cooperativaPost.id}`)
        .set('Authorization', `Bearer ${token}`)
        .send({ nome: 'Unauthorized Update' })
        .expect(403);

      expect(res.body).toHaveProperty('error');
    });

    it('denies non-cooperativa member from deleting cooperativa post', async () => {
      const token = await loginAs(testData.users[2].id); // user3 (grupo member, not cooperativa)
      
      await request(app)
        .delete(`/posts/${testData.posts.cooperativaPost.id}`)
        .set('Authorization', `Bearer ${token}`)
        .expect(403);
    });

    it('allows original creator to update cooperativa post', async () => {
      const token = await loginAs(testData.users[0].id); // user1 (creator)
      
      const res = await request(app)
        .put(`/posts/${testData.posts.cooperativaPost.id}`)
        .set('Authorization', `Bearer ${token}`)
        .send({ nome: 'Updated by Creator' })
        .expect(200);

      expect(res.body.post.nome).toBe('Updated by Creator');
    });
  });

  describe('Grupo Membership Access', () => {
    it('allows grupo member to update grupo post', async () => {
      const token = await loginAs(testData.users[2].id); // user3 (grupo member)
      
      const res = await request(app)
        .put(`/posts/${testData.posts.grupoPost.id}`)
        .set('Authorization', `Bearer ${token}`)
        .send({ nome: 'Updated by Grupo Member' })
        .expect(200);

      expect(res.body.post.nome).toBe('Updated by Grupo Member');
    });

    it('allows grupo member to delete grupo post', async () => {
      const token = await loginAs(testData.users[2].id); // user3 (grupo member)
      
      await request(app)
        .delete(`/posts/${testData.posts.grupoPost.id}`)
        .set('Authorization', `Bearer ${token}`)
        .expect(200);

      const deletedPost = await prisma.post.findUnique({
        where: { id: testData.posts.grupoPost.id }
      });
      expect(deletedPost).toBeNull();
    });

    it('denies non-grupo member from updating grupo post', async () => {
      const token = await loginAs(testData.users[1].id); // user2 (cooperativa member, not grupo)
      
      const res = await request(app)
        .put(`/posts/${testData.posts.grupoPost.id}`)
        .set('Authorization', `Bearer ${token}`)
        .send({ nome: 'Unauthorized Update' })
        .expect(403);

      expect(res.body).toHaveProperty('error');
    });

    it('denies non-grupo member from deleting grupo post', async () => {
      const token = await loginAs(testData.users[1].id); // user2 (cooperativa member, not grupo)
      
      await request(app)
        .delete(`/posts/${testData.posts.grupoPost.id}`)
        .set('Authorization', `Bearer ${token}`)
        .expect(403);
    });

    it('allows original creator to update grupo post', async () => {
      const token = await loginAs(testData.users[0].id); // user1 (creator)
      
      const res = await request(app)
        .put(`/posts/${testData.posts.grupoPost.id}`)
        .set('Authorization', `Bearer ${token}`)
        .send({ nome: 'Updated by Creator' })
        .expect(200);

      expect(res.body.post.nome).toBe('Updated by Creator');
    });
  });

  describe('Mixed Access Scenarios', () => {
    it('cooperativa member cannot access grupo post', async () => {
      const token = await loginAs(testData.users[1].id); // user2 (only cooperativa)
      
      await request(app)
        .put(`/posts/${testData.posts.grupoPost.id}`)
        .set('Authorization', `Bearer ${token}`)
        .send({ nome: 'Should Fail' })
        .expect(403);
    });

    it('grupo member cannot access cooperativa post', async () => {
      const token = await loginAs(testData.users[2].id); // user3 (only grupo)
      
      await request(app)
        .put(`/posts/${testData.posts.cooperativaPost.id}`)
        .set('Authorization', `Bearer ${token}`)
        .send({ nome: 'Should Fail' })
        .expect(403);
    });

    it('completely unrelated user cannot access any group post', async () => {
      const token = await loginAs(testData.users[3].id); // user4 (no memberships)
      
      await Promise.all([
        request(app)
          .put(`/posts/${testData.posts.cooperativaPost.id}`)
          .set('Authorization', `Bearer ${token}`)
          .send({ nome: 'Fail' })
          .expect(403),
        request(app)
          .put(`/posts/${testData.posts.grupoPost.id}`)
          .set('Authorization', `Bearer ${token}`)
          .send({ nome: 'Fail' })
          .expect(403)
      ]);
    });
  });

  describe('Edge Cases', () => {
    it('returns 404 for non-existent post', async () => {
      const token = await loginAs(testData.users[0].id);
      
      await request(app)
        .put('/posts/99999')
        .set('Authorization', `Bearer ${token}`)
        .send({ nome: 'Update' })
        .expect(404);
    });

    it('returns 401 when not authenticated', async () => {
      await request(app)
        .put(`/posts/${testData.posts.directOwnership.id}`)
        .send({ nome: 'No Auth' })
        .expect(401);
    });

    it('returns 400 for invalid post ID format', async () => {
      const token = await loginAs(testData.users[0].id);
      
      await request(app)
        .put('/posts/invalid-id')
        .set('Authorization', `Bearer ${token}`)
        .send({ nome: 'Update' })
        .expect(400);
    });

    it('handles post with both cooperativa and grupo (cooperativa member can access)', async () => {
      // Create post with both cooperativa and grupo
      const mixedPost = await prisma.post.create({
        data: {
          usuario_id: testData.users[0].id,
          created_by: testData.users[0].id,
          cooperativa_id: testData.cooperativa.id,
          grupo_id: testData.grupo.id,
          tipo: 'produto'
        }
      });
      await prisma.postNome.create({
        data: { post_id: mixedPost.id, nome: 'Mixed Post', modified_by: testData.users[0].id }
      });

      const token = await loginAs(testData.users[1].id); // user2 (cooperativa member)
      
      const res = await request(app)
        .put(`/posts/${mixedPost.id}`)
        .set('Authorization', `Bearer ${token}`)
        .send({ nome: 'Updated by Cooperativa Member' })
        .expect(200);

      expect(res.body.post.nome).toBe('Updated by Cooperativa Member');
    });

    it('handles post with both cooperativa and grupo (grupo member can access)', async () => {
      // Create post with both cooperativa and grupo
      const mixedPost = await prisma.post.create({
        data: {
          usuario_id: testData.users[0].id,
          created_by: testData.users[0].id,
          cooperativa_id: testData.cooperativa.id,
          grupo_id: testData.grupo.id,
          tipo: 'produto'
        }
      });
      await prisma.postNome.create({
        data: { post_id: mixedPost.id, nome: 'Mixed Post', modified_by: testData.users[0].id }
      });

      const token = await loginAs(testData.users[2].id); // user3 (grupo member)
      
      const res = await request(app)
        .put(`/posts/${mixedPost.id}`)
        .set('Authorization', `Bearer ${token}`)
        .send({ nome: 'Updated by Grupo Member' })
        .expect(200);

      expect(res.body.post.nome).toBe('Updated by Grupo Member');
    });
  });

  describe('Multiple Membership Scenarios', () => {
    it('user with multiple cooperativa memberships can access all related posts', async () => {
      // Create another cooperativa and add user2 to it
      const cooperativa2 = await prisma.cooperativa.create({ data: {} });
      await prisma.cooperativaUsuario.create({
        data: {
          cooperativa_id: cooperativa2.id,
          usuario_id: testData.users[1].id, // user2
          modified_by: testData.users[1].id,
          modification_type: 'add'
        }
      });

      // Create post for second cooperativa
      const coop2Post = await prisma.post.create({
        data: {
          usuario_id: testData.users[0].id,
          created_by: testData.users[0].id,
          cooperativa_id: cooperativa2.id,
          tipo: 'produto'
        }
      });
      await prisma.postNome.create({
        data: { post_id: coop2Post.id, nome: 'Coop2 Post', modified_by: testData.users[0].id }
      });

      const token = await loginAs(testData.users[1].id); // user2 (member of both cooperativas)
      
      // Can update first cooperativa post
      await request(app)
        .put(`/posts/${testData.posts.cooperativaPost.id}`)
        .set('Authorization', `Bearer ${token}`)
        .send({ nome: 'Updated Coop1' })
        .expect(200);

      // Can update second cooperativa post
      await request(app)
        .put(`/posts/${coop2Post.id}`)
        .set('Authorization', `Bearer ${token}`)
        .send({ nome: 'Updated Coop2' })
        .expect(200);
    });
  });
});
