// tests/auth.test.ts
import request from 'supertest';
import { app } from './test-app';
import { TestSetup } from './setup';
import { prisma } from '../src/prismaClient';
import { createEmailVerifyToken } from '../src/services/emailVerificationService';
import { SecureSessionService } from '../src/services/sessionServiceSecure';
import { createUserWithPassword } from './helpers/testHelpers';
import { afterEach, beforeEach, describe, it, expect } from '@jest/globals';

// Test device info for authenticated requests
const TEST_DEVICE_INFO = JSON.stringify({
  fingerprint: 'test-fingerprint-123',
  user_agent: 'Mozilla/5.0 (Test)',
  screen_resolution: '1920x1080',
  timezone: 'UTC'
});

describe('Authentication Endpoints', () => {
  let testData: any;

  beforeEach(async () => {
    await TestSetup.clearDatabase();
    testData = await TestSetup.seedTestData();
  });

  afterEach(async () => {
    await TestSetup.clearDatabase();
  });

  describe('POST /register', () => {
  it('should register a new user successfully (sends verification email, no session)', async () => {
      const userData = {
        nome: 'New User',
        email: 'newuser@example.com',
        senha: 'SecurePass123@'
      };

      const response = await request(app)
        .post('/register')
        .send(userData)
        .expect(201);

      expect(response.body.message).toMatch(/Usuário registrado com sucesso/);
      expect(response.body).not.toHaveProperty('user');
      expect(response.body).not.toHaveProperty('sessionToken');
    });

    it('should reject registration with invalid email', async () => {
      const userData = {
        nome: 'Test User',
        email: 'invalid-email',
        senha: 'SecurePass123@'
      };

      const response = await request(app)
        .post('/register')
        .send(userData)
        .expect(400);

      expect(response.body).toHaveProperty('error');
      expect(response.body.details).toContain('Email deve ter um formato válido');
    });

    it('should reject registration with weak password', async () => {
      const userData = {
        nome: 'Test User',
        email: 'test@example.com',
        senha: 'weak'
      };

      const response = await request(app)
        .post('/register')
        .send(userData)
        .expect(400);

      expect(response.body).toHaveProperty('error');
    });

    it('should reject registration with existing email', async () => {
      // First, register a user
      const userData = {
        nome: 'First User',
        email: 'duplicate@example.com',
        senha: 'SecurePass123@'
      };

      await request(app)
        .post('/register')
        .send(userData)
        .expect(201);

      // Then try to register again with same email
      const duplicateUserData = {
        nome: 'Second User',
        email: 'duplicate@example.com', // Same email
        senha: 'AnotherPass456@'
      };

      const response = await request(app)
        .post('/register')
        .send(duplicateUserData)
        .expect(409);

      expect(response.body).toHaveProperty('error', 'Email já está em uso.');
    });
  });

  describe('POST /auth/login', () => {
  it('should login successfully with correct credentials (verified user)', async () => {
      // Use the test user from seed data with the known password
      const testUser = testData.users[0];
      const plainPassword = 'TestPass123@'; // This matches the password used in test setup

      const response = await request(app)
        .post('/auth/login')
        .send({
          email: testUser.email,
          senha: plainPassword
        })
        .expect(200);

      expect(response.body).toHaveProperty('message', 'Login realizado com sucesso');
      expect(response.body).toHaveProperty('sessionToken');
      expect(response.body).toHaveProperty('user');
      expect(response.body.user.email).toBe(testUser.email);
      expect(response.body.user).not.toHaveProperty('senha');
    });

    it('should set secure HTTP-only cookie on login', async () => {
      const testUser = testData.users[0];
      const plainPassword = 'TestPass123@';

      const response = await request(app)
        .post('/auth/login')
        .send({
          email: testUser.email,
          senha: plainPassword
        })
        .expect(200);

      // Check for Set-Cookie header
      const setCookieHeader = response.headers['set-cookie'];
      expect(setCookieHeader).toBeDefined();

      if (setCookieHeader) {
        const cookieString = Array.isArray(setCookieHeader) 
          ? setCookieHeader.join('; ') 
          : setCookieHeader;

        // Verify secure cookie flags
        expect(cookieString).toContain('session=');
        expect(cookieString).toContain('HttpOnly'); // XSS protection
        expect(cookieString).toContain('SameSite=Strict'); // CSRF protection
        expect(cookieString).toContain('Path=/');
        console.log('✅ Secure cookie flags verified');
      }
    });

    // Device tracking has been moved to sessao_detail table
    // This test is removed as SessionService no longer tracks device info directly

    it('should reject login if email not verified', async () => {
      const userData = { nome: 'No Verify', email: 'noverify@example.com', senha: 'SecurePass123@' };
      await request(app).post('/register').send(userData).expect(201);

      const res = await request(app)
        .post('/auth/login')
        .send({ email: userData.email, senha: userData.senha })
        .expect(403);
      expect(res.body.error).toMatch(/Email não verificado/);
    });

    it('should reject login with invalid email', async () => {
      const response = await request(app)
        .post('/auth/login')
        .send({
          email: 'nonexistent@example.com',
          senha: 'TestPass123@'
        })
        .expect(401);

      expect(response.body).toHaveProperty('error', 'Credenciais inválidas.');
    });

    it('should reject login with incorrect password', async () => {
      const response = await request(app)
        .post('/auth/login')
        .send({
          email: testData.users[0].email,
          senha: 'WrongPassword123@'
        })
        .expect(401);

      expect(response.body).toHaveProperty('error', 'Credenciais inválidas.');
    });

    it('should reject login with missing fields', async () => {
      const response = await request(app)
        .post('/auth/login')
        .send({
          email: testData.users[0].email
          // Missing senha
        })
        .expect(400);

      expect(response.body).toHaveProperty('error');
    });
  });

  describe('GET /auth/verify-email', () => {
    it('should verify email with a valid token', async () => {
      // Create an unverified user directly
      const user = await createUserWithPassword({
        email: 'verifyme@example.com',
        senha: 'SecurePass123@'
      });
      
      // Create name entry in temporal table
      await prisma.usuarioNome.create({
        data: {
          usuario_id: user.id,
          nome: 'Verify Me'
        }
      });

      // Assert initially unverified
      let raw = await prisma.$queryRawUnsafe<any[]>(`SELECT email_validado FROM "usuario" WHERE id = $1::uuid`, user.id);
      // raw can vary by driver; accept falsy
      expect(raw && raw[0] && (raw[0].email_validado === false || raw[0].email_validado === null)).toBeTruthy();

      const token = createEmailVerifyToken(user.id, 3600);
      const res = await request(app)
        .get(`/auth/verify-email?token=${encodeURIComponent(token)}`)
        .expect(200);
      expect(res.body).toHaveProperty('message');

      raw = await prisma.$queryRawUnsafe<any[]>(`SELECT email_validado FROM "usuario" WHERE id = $1::uuid`, user.id);
      expect(raw && raw[0] && raw[0].email_validado === true).toBe(true);
    });

    it('should fail with invalid token', async () => {
      const res = await request(app)
        .get('/auth/verify-email?token=invalid')
        .expect(400);
      expect(res.body).toHaveProperty('error');
    });
  });

  describe('GET /auth/me', () => {
    it('should return current user info with valid session', async () => {
      const sessionToken = await TestSetup.createTestSession(testData.users[0].id);

      const response = await request(app)
        .get('/auth/me')
        .set('Authorization', `Bearer ${sessionToken}`)
        .set('x-device-info', TEST_DEVICE_INFO)
        .expect(200);

      expect(response.body).toHaveProperty('user');
      expect(response.body.user.id).toBe(testData.users[0].id);
      expect(response.body.user.email).toBe(testData.users[0].email);
      expect(response.body.user).not.toHaveProperty('senha');
    });

    it('should reject request without authorization header', async () => {
      const response = await request(app)
        .get('/auth/me')
        .expect(401);

      expect(response.body).toHaveProperty('error', 'Token de sessão não fornecido');
    });

    it('should reject request with invalid session token', async () => {
      const response = await request(app)
        .get('/auth/me')
        .set('Authorization', 'Bearer invalid-token')
        .expect(401);

      expect(response.body).toHaveProperty('error', 'Token de sessão inválido');
    });
  });

  describe('POST /auth/logout', () => {
    it('should logout successfully with valid session', async () => {
      const sessionToken = await TestSetup.createTestSession(testData.users[0].id);

      const response = await request(app)
        .post('/auth/logout')
        .set('Authorization', `Bearer ${sessionToken}`)
        .expect(200);

      expect(response.body).toHaveProperty('message', 'Logout realizado com sucesso');

      // Verify session is deleted by trying to validate it
      const validationResult = await SecureSessionService.validateSession(sessionToken);
      expect(validationResult.valid).toBe(false);
    });

    it('should allow logout even with invalid token', async () => {
      const response = await request(app)
        .post('/auth/logout')
        .set('Authorization', 'Bearer invalid-token')
        .expect(401);

      expect(response.body).toHaveProperty('error');
    });
  });

  describe('POST /auth/logout-all', () => {
    it('should logout from all sessions', async () => {
      const userId: string = testData.users[0].id;
      const token1 = await TestSetup.createTestSession(userId);
      const token2 = await TestSetup.createTestSession(userId);

      const response = await request(app)
        .post('/auth/logout-all')
        .set('Authorization', `Bearer ${token1}`)
        .expect(200);

      expect(response.body).toHaveProperty('message', 'Logout realizado de todos os dispositivos com sucesso');

      // Verify all sessions are deleted
      const sessions = await prisma.sessao.findMany({
        where: { usuario_id: userId }
      });
      expect(sessions).toHaveLength(0);
    });
  });

  describe('PUT /auth/change-password', () => {
    it('should change password successfully', async () => {
      // Use the test user from seed data
      const testUser = testData.users[0];
      const currentPassword = 'TestPass123@'; // This matches the password used in test setup

      const sessionToken = await TestSetup.createTestSession(testUser.id);

      const response = await request(app)
        .put('/auth/change-password')
        .set('Authorization', `Bearer ${sessionToken}`)
        .set('x-device-info', TEST_DEVICE_INFO)
        .send({
          senhaAtual: currentPassword,
          novaSenha: 'NewPass456@'
        })
        .expect(200);

      expect(response.body).toHaveProperty('message', 'Senha alterada com sucesso');

      // Verify password was changed - check latest password in password table
      const latestPassword = await prisma.usuarioPassword.findFirst({
        where: { usuario_id: testUser.id },
        orderBy: { created_at: 'desc' }
      });
      
      expect(latestPassword).not.toBeNull();
      
      // The password should be the new one
      const bcrypt = require('bcrypt');
      const passwordValid = await bcrypt.compare('NewPass456@', latestPassword!.senha_hash);
      expect(passwordValid).toBe(true);
    });

    it('should reject password change with wrong current password', async () => {
      const sessionToken = await TestSetup.createTestSession(testData.users[0].id);

      const response = await request(app)
        .put('/auth/change-password')
        .set('Authorization', `Bearer ${sessionToken}`)
        .set('x-device-info', TEST_DEVICE_INFO)
        .send({
          senhaAtual: 'WrongPassword123@',
          novaSenha: 'NewPass456@'
        })
        .expect(400);

      expect(response.body).toHaveProperty('error');
      expect(response.body.error).toMatch(/Senha atual incorreta/i);
    });

    it('should reject password change when reusing old password', async () => {
      const testUser = testData.users[0];
      const sessionToken = await TestSetup.createTestSession(testUser.id);

      // First change password
      await request(app)
        .put('/auth/change-password')
        .set('Authorization', `Bearer ${sessionToken}`)
        .set('x-device-info', TEST_DEVICE_INFO)
        .send({
          senhaAtual: 'TestPass123@',
          novaSenha: 'NewPass456@'
        })
        .expect(200);

      // Get new session after password change
      const loginRes = await request(app)
        .post('/auth/login')
        .send({ email: testUser.email, senha: 'NewPass456@' })
        .expect(200);
      const newSessionToken = loginRes.body.sessionToken;

      // Try to change back to the original password
      const response = await request(app)
        .put('/auth/change-password')
        .set('Authorization', `Bearer ${newSessionToken}`)
        .set('x-device-info', TEST_DEVICE_INFO)
        .send({
          senhaAtual: 'NewPass456@',
          novaSenha: 'TestPass123@'
        })
        .expect(400);

      expect(response.body).toHaveProperty('error');
      expect(response.body.error).toMatch(/já foi utilizada/i);
    });
  });

  describe('POST /auth/reset-password-request', () => {
    it('should accept password reset request for existing email', async () => {
      const response = await request(app)
        .post('/auth/reset-password-request')
        .send({
          email: testData.users[0].email
        })
        .expect(200);

      expect(response.body).toHaveProperty('message', 'Se o email existir, um link de recuperação será enviado');
    });

    it('should accept password reset request for non-existing email', async () => {
      const response = await request(app)
        .post('/auth/reset-password-request')
        .send({
          email: 'nonexistent@example.com'
        })
        .expect(200);

      expect(response.body).toHaveProperty('message', 'Se o email existir, um link de recuperação será enviado');
    });
  });

  describe('POST /auth/reset-password', () => {
    it('should reject reset with invalid token', async () => {
      const response = await request(app)
        .post('/auth/reset-password')
        .send({ token: 'invalid', novaSenha: 'NewPass456@' })
        .expect(400);
      expect(response.body).toHaveProperty('error');
    });

    it('should reject reset with weak password', async () => {
      // create a real user and a valid token
      const user = testData.users[0];
      // craft a valid token by calling the public request API to avoid peeking into token internals
      // we cannot extract token from email easily here; simulate by generating directly via service util
      const { createPasswordResetToken } = await import('../src/services/passwordResetService');
      const token = await createPasswordResetToken(user.id, 3600);
      const res = await request(app)
        .post('/auth/reset-password')
        .send({ token, novaSenha: 'weak' })
        .expect(400);
      expect(res.body).toHaveProperty('error');
    });

    it('should reset password successfully with valid token and strong password', async () => {
      const user = testData.users[0];
      const { createPasswordResetToken } = await import('../src/services/passwordResetService');
      const token = await createPasswordResetToken(user.id, 3600);

      const response = await request(app)
        .post('/auth/reset-password')
        .send({ token, novaSenha: 'BrandNew123@' })
        .expect(200);
      expect(response.body).toHaveProperty('message', 'Senha redefinida com sucesso');

      // Verify user can login with new password (and old should fail)
      await request(app)
        .post('/auth/login')
        .send({ email: user.email, senha: 'TestPass123@' })
        .expect(401);

      const loginRes = await request(app)
        .post('/auth/login')
        .send({ email: user.email, senha: 'BrandNew123@' })
        .expect(200);
      expect(loginRes.body).toHaveProperty('sessionToken');
    });

    it('should reject reuse of already-used token', async () => {
      const user = testData.users[0];
      const { createPasswordResetToken } = await import('../src/services/passwordResetService');
      const token = await createPasswordResetToken(user.id, 3600);

      // First use - should succeed
      await request(app)
        .post('/auth/reset-password')
        .send({ token, novaSenha: 'FirstReset123@' })
        .expect(200);

      // Second use of same token - should fail
      const response = await request(app)
        .post('/auth/reset-password')
        .send({ token, novaSenha: 'SecondReset456@' })
        .expect(400);
      
      expect(response.body).toHaveProperty('error');
      expect(response.body.error).toMatch(/já foi utilizado|Token inválido/i);
    });

    it('should reject expired token (TTL)', async () => {
      const user = testData.users[0];
      const { createPasswordResetToken } = await import('../src/services/passwordResetService');
      // Create token that expires in -1 second (already expired)
      const token = await createPasswordResetToken(user.id, -1);

      const response = await request(app)
        .post('/auth/reset-password')
        .send({ token, novaSenha: 'NewPass789@' })
        .expect(400);
      
      expect(response.body).toHaveProperty('error');
      expect(response.body.error).toMatch(/expirado|Token inválido/i);
    });

    it('should reject password reuse on reset', async () => {
      const user = testData.users[0];
      const { createPasswordResetToken } = await import('../src/services/passwordResetService');
      
      // First reset with a new password
      const token1 = await createPasswordResetToken(user.id, 3600);
      await request(app)
        .post('/auth/reset-password')
        .send({ token: token1, novaSenha: 'FirstNewPass123@' })
        .expect(200);

      // Try to reset back to the original password
      const token2 = await createPasswordResetToken(user.id, 3600);
      const response = await request(app)
        .post('/auth/reset-password')
        .send({ token: token2, novaSenha: 'TestPass123@' })
        .expect(400);
      
      expect(response.body).toHaveProperty('error');
      expect(response.body.error).toMatch(/já foi utilizada|senha diferente/i);
    });

    it('should reject reusing recent password on reset', async () => {
      const user = testData.users[0];
      const { createPasswordResetToken } = await import('../src/services/passwordResetService');
      
      // First reset
      const token1 = await createPasswordResetToken(user.id, 3600);
      await request(app)
        .post('/auth/reset-password')
        .send({ token: token1, novaSenha: 'FirstNewPass123@' })
        .expect(200);

      // Try to reuse the same password immediately
      const token2 = await createPasswordResetToken(user.id, 3600);
      const response = await request(app)
        .post('/auth/reset-password')
        .send({ token: token2, novaSenha: 'FirstNewPass123@' })
        .expect(400);
      
      expect(response.body).toHaveProperty('error');
      expect(response.body.error).toMatch(/já foi utilizada/i);
    });
  });

  describe('DELETE /auth/me', () => {
    it('should delete authenticated user account successfully', async () => {
      const user = testData.users[0];
      const sessionToken = await TestSetup.createTestSession(user.id);

      const response = await request(app)
        .delete('/auth/me')
        .set('Authorization', `Bearer ${sessionToken}`)
        .set('x-device-info', TEST_DEVICE_INFO)
        .expect(200);

      expect(response.body).toHaveProperty('message', 'Sua conta foi desativada com sucesso');
      expect(response.body).toHaveProperty('usuario');

      // Verify user is marked as deleted in the database
      const deletedUser = await prisma.usuario.findUnique({
        where: { id: user.id }
      });
      expect(deletedUser).not.toBeNull();
      expect(deletedUser!.deleted_at).not.toBeNull();
    });

    it('should invalidate all user sessions after account deletion', async () => {
      const user = testData.users[0];
      const sessionToken1 = await TestSetup.createTestSession(user.id);
      const sessionToken2 = await TestSetup.createTestSession(user.id);

      // Delete account
      await request(app)
        .delete('/auth/me')
        .set('Authorization', `Bearer ${sessionToken1}`)
        .set('x-device-info', TEST_DEVICE_INFO)
        .expect(200);

      // Verify all sessions are deleted
      const sessions = await prisma.sessao.findMany({
        where: { usuario_id: user.id }
      });
      expect(sessions.length).toBe(0);

      // Verify cannot use old session token
      const response = await request(app)
        .get('/auth/me')
        .set('Authorization', `Bearer ${sessionToken2}`)
        .expect(401);

      expect(response.body).toHaveProperty('error');
    });

    it('should require authentication for account deletion', async () => {
      const response = await request(app)
        .delete('/auth/me')
        .expect(401);

      expect(response.body).toHaveProperty('error', 'Token de sessão não fornecido');
    });

    it('should reject account deletion with invalid session token', async () => {
      const response = await request(app)
        .delete('/auth/me')
        .set('Authorization', 'Bearer invalid-token-12345')
        .expect(401);

      expect(response.body).toHaveProperty('error');
      expect(response.body.error).toMatch(/Token de sessão inválido/i);
    });

    it('should soft delete user (sets deleted_at instead of hard delete)', async () => {
      const user = testData.users[0];
      const sessionToken = await TestSetup.createTestSession(user.id);

      // Delete the user
      const deleteResponse = await request(app)
        .delete('/auth/me')
        .set('Authorization', `Bearer ${sessionToken}`)
        .set('x-device-info', TEST_DEVICE_INFO)
        .expect(200);

      // Verify user is soft deleted (deleted_at is set)
      const { prisma } = require('./testPrismaClient');
      const deletedUser = await prisma.usuario.findUnique({
        where: { id: user.id }
      });

      expect(deletedUser).not.toBeNull();
      expect(deletedUser.deleted_at).not.toBeNull();
    });

    it('should prevent deleted user from logging in', async () => {
      const user = testData.users[0];
      const sessionToken = await TestSetup.createTestSession(user.id);

      // Delete account
      await request(app)
        .delete('/auth/me')
        .set('Authorization', `Bearer ${sessionToken}`)
        .set('x-device-info', TEST_DEVICE_INFO)
        .expect(200);

      // Try to login with deleted account
      const loginResponse = await request(app)
        .post('/auth/login')
        .send({
          email: user.email,
          senha: 'TestPass123@' // Original password from test data
        })
        .expect(401);

      expect(loginResponse.body).toHaveProperty('error');
      expect(loginResponse.body.error).toMatch(/desativada|inválidas|deletado/i);
    });
  });
});

