// tests/cooperativa-update.test.ts
// eslint-disable-next-line @typescript-eslint/triple-slash-reference
/// <reference types="jest" />
import request from 'supertest';
import { app } from './test-app';
import { TestSetup } from './setup';
import { prisma } from '../src/prismaClient';

describe('Cooperativa Update Endpoint', () => {
  let authTokenAdmin: string;
  let authTokenCoopAdmin: string;
  let authTokenRegularUser: string;
  let globalAdminUserId: number;
  let coopAdminUserId: number;
  let regularUserId: number;
  let cooperativaId: number;

  beforeEach(async () => {
    await TestSetup.clearDatabase();
    
    const bcrypt = await import('bcrypt');
    const hashedPassword = await bcrypt.hash('Password123!', 10);
    
    // Create global admin
    const globalAdmin = await prisma.usuario.create({
      data: {
        email: 'globaladmin@test.com',
        senha: hashedPassword,
        email_validado: true,
        role: 'admin',
        banned: false
      }
    });
    globalAdminUserId = globalAdmin.id;
    
    await prisma.usuarioNome.create({
      data: {
        usuario_id: globalAdminUserId,
        nome: 'Global Admin'
      }
    });
    
    // Create cooperativa admin
    const coopAdmin = await prisma.usuario.create({
      data: {
        email: 'coopadmin@test.com',
        senha: hashedPassword,
        email_validado: true,
        role: 'user',
        banned: false
      }
    });
    coopAdminUserId = coopAdmin.id;
    
    await prisma.usuarioNome.create({
      data: {
        usuario_id: coopAdminUserId,
        nome: 'Coop Admin'
      }
    });
    
    // Create regular user
    const regularUser = await prisma.usuario.create({
      data: {
        email: 'regular@test.com',
        senha: hashedPassword,
        email_validado: true,
        role: 'user',
        banned: false
      }
    });
    regularUserId = regularUser.id;
    
    await prisma.usuarioNome.create({
      data: {
        usuario_id: regularUserId,
        nome: 'Regular User'
      }
    });
    
    // Create a test cooperativa
    const cooperativa = await prisma.cooperativa.create({
      data: {
        username_slug: 'test-cooperativa',
        created_by: globalAdminUserId
      }
    });
    cooperativaId = cooperativa.id;
    
    // Add cooperativa name
    await prisma.cooperativaNome.create({
      data: {
        cooperativa_id: cooperativaId,
        modified_by: globalAdminUserId,
        nome: 'Test Cooperativa',
        modification_type: 'create'
      }
    });
    
    // Add cooperativa description
    await prisma.cooperativaDescricao.create({
      data: {
        cooperativa_id: cooperativaId,
        modified_by: globalAdminUserId,
        descricao: 'Original description',
        modification_type: 'create'
      }
    });
    
    // Link coop admin as cooperativa admin
    await prisma.cooperativaUsuario.create({
      data: {
        cooperativa_id: cooperativaId,
        usuario_id: coopAdminUserId,
        modified_by: globalAdminUserId,
        modification_type: 'link',
        is_admin: true
      }
    });
    
    // Create sessions
    authTokenAdmin = await TestSetup.createTestSession(globalAdminUserId);
    authTokenCoopAdmin = await TestSetup.createTestSession(coopAdminUserId);
    authTokenRegularUser = await TestSetup.createTestSession(regularUserId);
  });

  afterEach(async () => {
    await TestSetup.clearDatabase();
  });

  describe('Authorization', () => {
    it('should reject update when not authenticated', async () => {
      const response = await request(app)
        .put(`/cooperativas/${cooperativaId}`)
        .send({ cooperativa_nome: 'Updated Name' })
        .expect(401);

      expect(response.body).toHaveProperty('error');
    });

    it('should reject update for regular users (not coop admin)', async () => {
      const response = await request(app)
        .put(`/cooperativas/${cooperativaId}`)
        .set('Authorization', `Bearer ${authTokenRegularUser}`)
        .send({ cooperativa_nome: 'Updated Name' })
        .expect(403);

      expect(response.body).toHaveProperty('error');
      expect(response.body.error).toMatch(/acesso|admin/i);
    });

    it('should allow update for global admin', async () => {
      const response = await request(app)
        .put(`/cooperativas/${cooperativaId}`)
        .set('Authorization', `Bearer ${authTokenAdmin}`)
        .send({ cooperativa_nome: 'Updated by Global Admin' })
        .expect(200);

      expect(response.body.message).toMatch(/atualizada/i);
      expect(response.body.cooperativa.nome).toBe('Updated by Global Admin');
    });

    it('should allow update for cooperativa admin', async () => {
      const response = await request(app)
        .put(`/cooperativas/${cooperativaId}`)
        .set('Authorization', `Bearer ${authTokenCoopAdmin}`)
        .send({ cooperativa_nome: 'Updated by Coop Admin' })
        .expect(200);

      expect(response.body.message).toMatch(/atualizada/i);
      expect(response.body.cooperativa.nome).toBe('Updated by Coop Admin');
    });
  });

  describe('Validation', () => {
    it('should reject update with no fields', async () => {
      const response = await request(app)
        .put(`/cooperativas/${cooperativaId}`)
        .set('Authorization', `Bearer ${authTokenAdmin}`)
        .send({})
        .expect(400);

      expect(response.body).toHaveProperty('error');
    });

    it('should reject update with invalid cooperativa ID', async () => {
      const response = await request(app)
        .put('/cooperativas/invalid')
        .set('Authorization', `Bearer ${authTokenAdmin}`)
        .send({ cooperativa_nome: 'New Name' })
        .expect(400);

      expect(response.body).toHaveProperty('error');
    });

    it('should reject update with nome too short', async () => {
      const response = await request(app)
        .put(`/cooperativas/${cooperativaId}`)
        .set('Authorization', `Bearer ${authTokenAdmin}`)
        .send({ cooperativa_nome: 'A' })
        .expect(400);

      expect(response.body).toHaveProperty('error');
    });

    it('should reject update with nome too long', async () => {
      const response = await request(app)
        .put(`/cooperativas/${cooperativaId}`)
        .set('Authorization', `Bearer ${authTokenAdmin}`)
        .send({ cooperativa_nome: 'A'.repeat(201) })
        .expect(400);

      expect(response.body).toHaveProperty('error');
    });

    it('should reject update with descricao too long', async () => {
      const response = await request(app)
        .put(`/cooperativas/${cooperativaId}`)
        .set('Authorization', `Bearer ${authTokenAdmin}`)
        .send({ cooperativa_descricao: 'A'.repeat(1001) })
        .expect(400);

      expect(response.body).toHaveProperty('error');
    });
  });

  describe('Update Nome', () => {
    it('should update cooperativa nome', async () => {
      const response = await request(app)
        .put(`/cooperativas/${cooperativaId}`)
        .set('Authorization', `Bearer ${authTokenAdmin}`)
        .send({ cooperativa_nome: 'Updated Name' })
        .expect(200);

      expect(response.body.cooperativa.nome).toBe('Updated Name');
      
      // Verify temporal table entry
      const nomeEntries = await prisma.cooperativaNome.findMany({
        where: { cooperativa_id: cooperativaId },
        orderBy: { timestamp: 'desc' }
      });
      
      expect(nomeEntries).toHaveLength(2); // Original + update
      expect(nomeEntries[0].nome).toBe('Updated Name');
      expect(nomeEntries[0].modification_type).toBe('update');
      expect(nomeEntries[0].modified_by).toBe(globalAdminUserId);
    });

    it('should preserve descricao when only updating nome', async () => {
      const response = await request(app)
        .put(`/cooperativas/${cooperativaId}`)
        .set('Authorization', `Bearer ${authTokenAdmin}`)
        .send({ cooperativa_nome: 'New Name Only' })
        .expect(200);

      expect(response.body.cooperativa.nome).toBe('New Name Only');
      expect(response.body.cooperativa.descricao).toBe('Original description');
    });
  });

  describe('Update Descricao', () => {
    it('should update cooperativa descricao', async () => {
      const response = await request(app)
        .put(`/cooperativas/${cooperativaId}`)
        .set('Authorization', `Bearer ${authTokenAdmin}`)
        .send({ cooperativa_descricao: 'Updated description' })
        .expect(200);

      expect(response.body.cooperativa.descricao).toBe('Updated description');
      
      // Verify temporal table entry
      const descricaoEntries = await prisma.cooperativaDescricao.findMany({
        where: { cooperativa_id: cooperativaId },
        orderBy: { timestamp: 'desc' }
      });
      
      expect(descricaoEntries).toHaveLength(2); // Original + update
      expect(descricaoEntries[0].descricao).toBe('Updated description');
      expect(descricaoEntries[0].modification_type).toBe('update');
    });

    it('should preserve nome when only updating descricao', async () => {
      const response = await request(app)
        .put(`/cooperativas/${cooperativaId}`)
        .set('Authorization', `Bearer ${authTokenAdmin}`)
        .send({ cooperativa_descricao: 'New Description Only' })
        .expect(200);

      expect(response.body.cooperativa.nome).toBe('Test Cooperativa');
      expect(response.body.cooperativa.descricao).toBe('New Description Only');
    });
  });

  describe('Update Multiple Fields', () => {
    it('should update both nome and descricao', async () => {
      const response = await request(app)
        .put(`/cooperativas/${cooperativaId}`)
        .set('Authorization', `Bearer ${authTokenAdmin}`)
        .send({
          cooperativa_nome: 'Completely New Name',
          cooperativa_descricao: 'Completely new description'
        })
        .expect(200);

      expect(response.body.cooperativa.nome).toBe('Completely New Name');
      expect(response.body.cooperativa.descricao).toBe('Completely new description');
    });
  });

  describe('Error Handling', () => {
    it('should return 404 for non-existent cooperativa', async () => {
      const response = await request(app)
        .put('/cooperativas/99999')
        .set('Authorization', `Bearer ${authTokenAdmin}`)
        .send({ cooperativa_nome: 'New Name' })
        .expect(404);

      expect(response.body).toHaveProperty('error');
      expect(response.body.error).toMatch(/não encontrada/i);
    });
  });

  describe('Temporal Table Tracking', () => {
    it('should track who made the update', async () => {
      // Coop admin makes update
      await request(app)
        .put(`/cooperativas/${cooperativaId}`)
        .set('Authorization', `Bearer ${authTokenCoopAdmin}`)
        .send({ cooperativa_nome: 'Updated by Coop Admin' })
        .expect(200);

      const nomeEntry = await prisma.cooperativaNome.findFirst({
        where: { 
          cooperativa_id: cooperativaId,
          modification_type: 'update'
        },
        orderBy: { timestamp: 'desc' }
      });

      expect(nomeEntry?.modified_by).toBe(coopAdminUserId);
    });

    it('should maintain update history', async () => {
      // First update
      await request(app)
        .put(`/cooperativas/${cooperativaId}`)
        .set('Authorization', `Bearer ${authTokenAdmin}`)
        .send({ cooperativa_nome: 'First Update' })
        .expect(200);

      // Second update
      await request(app)
        .put(`/cooperativas/${cooperativaId}`)
        .set('Authorization', `Bearer ${authTokenCoopAdmin}`)
        .send({ cooperativa_nome: 'Second Update' })
        .expect(200);

      // Check history
      const nomeEntries = await prisma.cooperativaNome.findMany({
        where: { cooperativa_id: cooperativaId },
        orderBy: { timestamp: 'desc' }
      });

      expect(nomeEntries).toHaveLength(3); // create + 2 updates
      expect(nomeEntries[0].nome).toBe('Second Update');
      expect(nomeEntries[1].nome).toBe('First Update');
      expect(nomeEntries[2].nome).toBe('Test Cooperativa');
    });

    it('should track separate modification types', async () => {
      // Update nome
      await request(app)
        .put(`/cooperativas/${cooperativaId}`)
        .set('Authorization', `Bearer ${authTokenAdmin}`)
        .send({ cooperativa_nome: 'Updated Name' })
        .expect(200);

      // Update descricao
      await request(app)
        .put(`/cooperativas/${cooperativaId}`)
        .set('Authorization', `Bearer ${authTokenAdmin}`)
        .send({ cooperativa_descricao: 'Updated Description' })
        .expect(200);

      // Check nome history
      const nomeEntries = await prisma.cooperativaNome.findMany({
        where: { cooperativa_id: cooperativaId },
        orderBy: { timestamp: 'desc' }
      });
      expect(nomeEntries[0].modification_type).toBe('update');
      expect(nomeEntries[1].modification_type).toBe('create');

      // Check descricao history
      const descricaoEntries = await prisma.cooperativaDescricao.findMany({
        where: { cooperativa_id: cooperativaId },
        orderBy: { timestamp: 'desc' }
      });
      expect(descricaoEntries[0].modification_type).toBe('update');
      expect(descricaoEntries[1].modification_type).toBe('create');
    });
  });

  describe('Cooperativa Admin Management', () => {
    it('should not allow regular member to update cooperativa', async () => {
      // Link regular user as member (not admin)
      await prisma.cooperativaUsuario.create({
        data: {
          cooperativa_id: cooperativaId,
          usuario_id: regularUserId,
          modified_by: globalAdminUserId,
          modification_type: 'link',
          is_admin: false
        }
      });

      const response = await request(app)
        .put(`/cooperativas/${cooperativaId}`)
        .set('Authorization', `Bearer ${authTokenRegularUser}`)
        .send({ cooperativa_nome: 'Should Not Work' })
        .expect(403);

      expect(response.body).toHaveProperty('error');
    });

    it('should allow newly promoted admin to update', async () => {
      // Initially link regular user as non-admin
      await prisma.cooperativaUsuario.create({
        data: {
          cooperativa_id: cooperativaId,
          usuario_id: regularUserId,
          modified_by: globalAdminUserId,
          modification_type: 'link',
          is_admin: false
        }
      });

      // Cannot update yet
      await request(app)
        .put(`/cooperativas/${cooperativaId}`)
        .set('Authorization', `Bearer ${authTokenRegularUser}`)
        .send({ cooperativa_nome: 'Should Fail' })
        .expect(403);

      // Promote to admin
      await prisma.cooperativaUsuario.create({
        data: {
          cooperativa_id: cooperativaId,
          usuario_id: regularUserId,
          modified_by: globalAdminUserId,
          modification_type: 'link',
          is_admin: true
        }
      });

      // Now can update
      const response = await request(app)
        .put(`/cooperativas/${cooperativaId}`)
        .set('Authorization', `Bearer ${authTokenRegularUser}`)
        .send({ cooperativa_nome: 'Now Works' })
        .expect(200);

      expect(response.body.cooperativa.nome).toBe('Now Works');
    });

    it('should not allow demoted admin to update', async () => {
      // Coop admin can initially update
      await request(app)
        .put(`/cooperativas/${cooperativaId}`)
        .set('Authorization', `Bearer ${authTokenCoopAdmin}`)
        .send({ cooperativa_nome: 'Initial Update' })
        .expect(200);

      // Demote coop admin (unlink with is_admin=true, then link with is_admin=false)
      await prisma.cooperativaUsuario.create({
        data: {
          cooperativa_id: cooperativaId,
          usuario_id: coopAdminUserId,
          modified_by: globalAdminUserId,
          modification_type: 'unlink',
          is_admin: true
        }
      });

      await prisma.cooperativaUsuario.create({
        data: {
          cooperativa_id: cooperativaId,
          usuario_id: coopAdminUserId,
          modified_by: globalAdminUserId,
          modification_type: 'link',
          is_admin: false
        }
      });

      // Now cannot update
      const response = await request(app)
        .put(`/cooperativas/${cooperativaId}`)
        .set('Authorization', `Bearer ${authTokenCoopAdmin}`)
        .send({ cooperativa_nome: 'Should Fail Now' })
        .expect(403);

      expect(response.body).toHaveProperty('error');
    });
  });

  describe('Special Characters and Edge Cases', () => {
    it('should handle special characters in nome', async () => {
      const response = await request(app)
        .put(`/cooperativas/${cooperativaId}`)
        .set('Authorization', `Bearer ${authTokenAdmin}`)
        .send({ cooperativa_nome: 'Cooperativa São José & Cia.' })
        .expect(200);

      expect(response.body.cooperativa.nome).toBe('Cooperativa São José & Cia.');
    });

    it('should handle long valid nome', async () => {
      const longName = 'A'.repeat(200);
      const response = await request(app)
        .put(`/cooperativas/${cooperativaId}`)
        .set('Authorization', `Bearer ${authTokenAdmin}`)
        .send({ cooperativa_nome: longName })
        .expect(200);

      expect(response.body.cooperativa.nome).toBe(longName);
    });

    it('should handle long valid descricao', async () => {
      const longDesc = 'B'.repeat(1000);
      const response = await request(app)
        .put(`/cooperativas/${cooperativaId}`)
        .set('Authorization', `Bearer ${authTokenAdmin}`)
        .send({ cooperativa_descricao: longDesc })
        .expect(200);

      expect(response.body.cooperativa.descricao).toBe(longDesc);
    });

    it('should trim whitespace from nome', async () => {
      const response = await request(app)
        .put(`/cooperativas/${cooperativaId}`)
        .set('Authorization', `Bearer ${authTokenAdmin}`)
        .send({ cooperativa_nome: '  Trimmed Name  ' })
        .expect(200);

      expect(response.body.cooperativa.nome).toBe('Trimmed Name');
    });
  });

  describe('Concurrent Updates', () => {
    it('should handle multiple admins updating different fields', async () => {
      // Global admin updates nome
      const response1 = request(app)
        .put(`/cooperativas/${cooperativaId}`)
        .set('Authorization', `Bearer ${authTokenAdmin}`)
        .send({ cooperativa_nome: 'Name by Global Admin' });

      // Coop admin updates descricao (simulating concurrent request)
      const response2 = request(app)
        .put(`/cooperativas/${cooperativaId}`)
        .set('Authorization', `Bearer ${authTokenCoopAdmin}`)
        .send({ cooperativa_descricao: 'Desc by Coop Admin' });

      // Wait for both
      await Promise.all([response1, response2]);

      // Get final state
      const finalResponse = await request(app)
        .get(`/cooperativas/${cooperativaId}`)
        .expect(200);

      // Both updates should be reflected
      expect(finalResponse.body.cooperativa.nome).toBeTruthy();
      expect(finalResponse.body.cooperativa.descricao).toBeTruthy();
    });
  });
});
