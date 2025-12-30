// tests/twoFactor.test.ts
import request from 'supertest';
import { app } from './test-app';
import { TestSetup } from './setup';
import speakeasy from 'speakeasy';
import { prisma } from '../src/prismaClient';
import { SecureSessionService } from '../src/services/sessionServiceSecure';
import { afterEach, beforeEach, describe, it, expect } from '@jest/globals';

describe('Two-Factor Authentication Endpoints', () => {
  let testData: any;
  let userSessionToken: string;
  let userId: number; // Changed from number to string (UUID)
  let userEmail: string;

  beforeEach(async () => {
    await TestSetup.clearDatabase();
    testData = await TestSetup.seedTestData();
    
    // Create and login a test user
    const loginResponse = await request(app)
      .post('/auth/login')
      .send({
        email: testData.users[0].email,
        senha: 'TestPass123@'
      })
      .expect(200);

    userSessionToken = loginResponse.body.sessionToken;
    userId = testData.users[0].id;
    userEmail = testData.users[0].email;
  });

  afterEach(async () => {
    await TestSetup.clearDatabase();
  });

  describe('POST /auth/2fa/setup', () => {
    it('should setup 2FA and return QR code and backup codes', async () => {
      const response = await request(app)
        .post('/auth/2fa/setup')
        .set('Authorization', `Bearer ${userSessionToken}`)
        .expect(200);

      expect(response.body).toHaveProperty('message');
      expect(response.body.message).toContain('2FA configurado com sucesso');
      expect(response.body).toHaveProperty('secret');
      expect(response.body.secret).toHaveLength(32); // Base32 secret
      expect(response.body).toHaveProperty('qrCodeUrl');
      expect(response.body.qrCodeUrl).toContain('data:image/png;base64');
      expect(response.body).toHaveProperty('backupCodes');
      expect(response.body.backupCodes).toHaveLength(10);
      
      // Verify each backup code is 8 characters
      response.body.backupCodes.forEach((code: string) => {
        expect(code).toHaveLength(8);
        expect(code).toMatch(/^[A-Z0-9]+$/);
      });

      // Verify database was updated
      const user = await prisma.usuario.findUnique({
        where: { id: userId }
      });
      
      expect(user?.two_factor_secret).toBe(response.body.secret);
      expect(user?.two_factor_backup_codes).toBeTruthy();
      expect(user?.two_factor_enabled).toBe(false); // Not enabled until verified
    });

    it('should reject setup without authentication', async () => {
      await request(app)
        .post('/auth/2fa/setup')
        .expect(401);
    });

    it('should allow re-setup (overwrites previous setup)', async () => {
      // First setup
      const firstSetup = await request(app)
        .post('/auth/2fa/setup')
        .set('Authorization', `Bearer ${userSessionToken}`)
        .expect(200);

      const firstSecret = firstSetup.body.secret;

      // Second setup
      const secondSetup = await request(app)
        .post('/auth/2fa/setup')
        .set('Authorization', `Bearer ${userSessionToken}`)
        .expect(200);

      const secondSecret = secondSetup.body.secret;

      // Secrets should be different
      expect(firstSecret).not.toBe(secondSecret);
    });
  });

  describe('POST /auth/2fa/verify-setup', () => {
    let secret: string;
    let backupCodes: string[];

    beforeEach(async () => {
      // Setup 2FA first
      const setupResponse = await request(app)
        .post('/auth/2fa/setup')
        .set('Authorization', `Bearer ${userSessionToken}`)
        .expect(200);

      secret = setupResponse.body.secret;
      backupCodes = setupResponse.body.backupCodes;
    });

    it('should verify setup with valid TOTP token and enable 2FA', async () => {
      // Generate valid TOTP token
      const token = speakeasy.totp({
        secret: secret,
        encoding: 'base32'
      });

      const response = await request(app)
        .post('/auth/2fa/verify-setup')
        .set('Authorization', `Bearer ${userSessionToken}`)
        .send({ token })
        .expect(200);

      expect(response.body.message).toBe('2FA ativado com sucesso!');

      // Verify 2FA is now enabled in database
      const user = await prisma.usuario.findUnique({
        where: { id: userId }
      });

      expect(user?.two_factor_enabled).toBe(true);

      // Verify attempt was logged
      const attempts = await prisma.twoFactorAttempts.findMany({
        where: { usuario_id: userId }
      });

      expect(attempts.length).toBeGreaterThan(0);
      const verifyAttempt = attempts.find(a => a.attempt_type === 'verify');
      expect(verifyAttempt?.successful).toBe(true);
    });

    it('should reject invalid TOTP token', async () => {
      await request(app)
        .post('/auth/2fa/verify-setup')
        .set('Authorization', `Bearer ${userSessionToken}`)
        .send({ token: '000000' })
        .expect(401);

      // Verify 2FA is still disabled
      const user = await prisma.usuario.findUnique({
        where: { id: userId }
      });

      expect(user?.two_factor_enabled).toBe(false);

      // Verify failed attempt was logged
      const attempts = await prisma.twoFactorAttempts.findMany({
        where: { usuario_id: userId, successful: false }
      });

      expect(attempts.length).toBeGreaterThan(0);
    });

    it('should reject verification without token', async () => {
      await request(app)
        .post('/auth/2fa/verify-setup')
        .set('Authorization', `Bearer ${userSessionToken}`)
        .send({})
        .expect(400);
    });

    it('should reject verification without authentication', async () => {
      const token = speakeasy.totp({
        secret: secret,
        encoding: 'base32'
      });

      await request(app)
        .post('/auth/2fa/verify-setup')
        .send({ token })
        .expect(401);
    });
  });

  describe('Login Flow with 2FA', () => {
    let secret: string;
    let backupCodes: string[];

    beforeEach(async () => {
      // Setup and enable 2FA
      const setupResponse = await request(app)
        .post('/auth/2fa/setup')
        .set('Authorization', `Bearer ${userSessionToken}`)
        .expect(200);

      secret = setupResponse.body.secret;
      backupCodes = setupResponse.body.backupCodes;

      const token = speakeasy.totp({
        secret: secret,
        encoding: 'base32'
      });

      await request(app)
        .post('/auth/2fa/verify-setup')
        .set('Authorization', `Bearer ${userSessionToken}`)
        .send({ token })
        .expect(200);
    });

    it('should return requiresTwoFactor=true on login with 2FA enabled', async () => {
      const response = await request(app)
        .post('/auth/login')
        .send({
          email: userEmail,
          senha: 'TestPass123@'
        })
        .expect(200);

      expect(response.body.requiresTwoFactor).toBe(true);
      expect(response.body).not.toHaveProperty('sessionToken');
      expect(response.body).toHaveProperty('email');
      expect(response.body.email).toBe(userEmail);
    });

    it('should complete login after valid 2FA verification', async () => {
      // Step 1: Initial login
      const loginResponse = await request(app)
        .post('/auth/login')
        .send({
          email: userEmail,
          senha: 'TestPass123@'
        })
        .expect(200);

      expect(loginResponse.body.requiresTwoFactor).toBe(true);

      // Step 2: Verify 2FA
      const token = speakeasy.totp({
        secret: secret,
        encoding: 'base32'
      });

      const verifyResponse = await request(app)
        .post('/auth/2fa/verify-login')
        .send({
          email: userEmail,
          token: token
        })
        .expect(200);

      expect(verifyResponse.body.message).toContain('2FA verificado com sucesso');
      expect(verifyResponse.body).toHaveProperty('sessionToken');
      expect(verifyResponse.body.sessionToken).toBeTruthy();

      // Verify we can use the session token
      const meResponse = await request(app)
        .get('/auth/me')
        .set('Authorization', `Bearer ${verifyResponse.body.sessionToken}`)
        .expect(200);

      expect(meResponse.body.user.email).toBe(userEmail);

      // Verify session is valid by validating it
      const validationResult = await SecureSessionService.validateSession(verifyResponse.body.sessionToken);
      expect(validationResult.valid).toBe(true);
      expect(validationResult.user?.email).toBe(userEmail);
    });

    it('should complete login with backup code', async () => {
      // Step 1: Initial login
      await request(app)
        .post('/auth/login')
        .send({
          email: userEmail,
          senha: 'TestPass123@'
        })
        .expect(200);

      // Step 2: Verify with backup code
      const backupCode = backupCodes[0];

      const verifyResponse = await request(app)
        .post('/auth/2fa/verify-login')
        .send({
          email: userEmail,
          token: backupCode
        })
        .expect(200);

      expect(verifyResponse.body).toHaveProperty('sessionToken');

      // Verify backup code was removed
      const user = await prisma.usuario.findUnique({
        where: { id: userId }
      });

      const storedCodes = JSON.parse(user?.two_factor_backup_codes || '[]');
      expect(storedCodes.length).toBe(9); // One code used

      // Verify attempt was logged as recovery
      const attempts = await prisma.twoFactorAttempts.findMany({
        where: { 
          usuario_id: userId,
          attempt_type: 'recovery'
        }
      });

      expect(attempts.length).toBeGreaterThan(0);
      expect(attempts[0].successful).toBe(true);
    });

    it('should reject invalid 2FA token during login', async () => {
      // Step 1: Initial login
      await request(app)
        .post('/auth/login')
        .send({
          email: userEmail,
          senha: 'TestPass123@'
        })
        .expect(200);

      // Step 2: Try invalid token
      await request(app)
        .post('/auth/2fa/verify-login')
        .send({
          email: userEmail,
          token: '000000'
        })
        .expect(401);
    });

    it('should not allow same backup code twice', async () => {
      const backupCode = backupCodes[0];

      // First use
      await request(app)
        .post('/auth/login')
        .send({ email: userEmail, senha: 'TestPass123@' })
        .expect(200);

      await request(app)
        .post('/auth/2fa/verify-login')
        .send({ email: userEmail, token: backupCode })
        .expect(200);

      // Try to use same code again
      await request(app)
        .post('/auth/login')
        .send({ email: userEmail, senha: 'TestPass123@' })
        .expect(200);

      await request(app)
        .post('/auth/2fa/verify-login')
        .send({ email: userEmail, token: backupCode })
        .expect(401);
    });
  });

  describe('POST /auth/2fa/disable', () => {
    beforeEach(async () => {
      // Setup and enable 2FA
      const setupResponse = await request(app)
        .post('/auth/2fa/setup')
        .set('Authorization', `Bearer ${userSessionToken}`)
        .expect(200);

      const token = speakeasy.totp({
        secret: setupResponse.body.secret,
        encoding: 'base32'
      });

      await request(app)
        .post('/auth/2fa/verify-setup')
        .set('Authorization', `Bearer ${userSessionToken}`)
        .send({ token })
        .expect(200);
    });

    it('should disable 2FA successfully', async () => {
      const response = await request(app)
        .post('/auth/2fa/disable')
        .set('Authorization', `Bearer ${userSessionToken}`)
        .send({ senha: 'TestPass123@' })
        .expect(200);

      expect(response.body.message).toBe('2FA desativado com sucesso');

      // Verify 2FA is disabled in database
      const user = await prisma.usuario.findUnique({
        where: { id: userId }
      });

      expect(user?.two_factor_enabled).toBe(false);
      expect(user?.two_factor_secret).toBeNull();
      expect(user?.two_factor_backup_codes).toBeNull();
    });

    it('should reject disable without password', async () => {
      await request(app)
        .post('/auth/2fa/disable')
        .set('Authorization', `Bearer ${userSessionToken}`)
        .send({})
        .expect(400);
    });

    it('should reject disable without authentication', async () => {
      await request(app)
        .post('/auth/2fa/disable')
        .send({ senha: 'TestPass123@' })
        .expect(401);
    });
  });

  describe('POST /auth/2fa/regenerate-backup-codes', () => {
    let originalBackupCodes: string[];

    beforeEach(async () => {
      // Setup and enable 2FA
      const setupResponse = await request(app)
        .post('/auth/2fa/setup')
        .set('Authorization', `Bearer ${userSessionToken}`)
        .expect(200);

      originalBackupCodes = setupResponse.body.backupCodes;

      const token = speakeasy.totp({
        secret: setupResponse.body.secret,
        encoding: 'base32'
      });

      await request(app)
        .post('/auth/2fa/verify-setup')
        .set('Authorization', `Bearer ${userSessionToken}`)
        .send({ token })
        .expect(200);
    });

    it('should regenerate backup codes successfully', async () => {
      const response = await request(app)
        .post('/auth/2fa/regenerate-backup-codes')
        .set('Authorization', `Bearer ${userSessionToken}`)
        .expect(200);

      expect(response.body.message).toContain('Novos códigos de backup gerados');
      expect(response.body).toHaveProperty('backupCodes');
      expect(response.body.backupCodes).toHaveLength(10);

      // Verify codes are different from original
      const newCodes = response.body.backupCodes;
      const intersection = originalBackupCodes.filter(code => 
        newCodes.includes(code)
      );
      expect(intersection.length).toBe(0); // No overlap

      // Verify old codes no longer work
      await request(app)
        .post('/auth/login')
        .send({ email: userEmail, senha: 'TestPass123@' })
        .expect(200);

      await request(app)
        .post('/auth/2fa/verify-login')
        .send({ email: userEmail, token: originalBackupCodes[0] })
        .expect(401);
    });

    it('should reject regeneration without authentication', async () => {
      await request(app)
        .post('/auth/2fa/regenerate-backup-codes')
        .expect(401);
    });

    it('should reject regeneration when 2FA is not enabled', async () => {
      // Disable 2FA first
      await request(app)
        .post('/auth/2fa/disable')
        .set('Authorization', `Bearer ${userSessionToken}`)
        .send({ senha: 'TestPass123@' })
        .expect(200);

      // Try to regenerate
      await request(app)
        .post('/auth/2fa/regenerate-backup-codes')
        .set('Authorization', `Bearer ${userSessionToken}`)
        .expect(400);
    });
  });

  describe('GET /auth/2fa/status', () => {
    it('should return 2FA disabled status by default', async () => {
      const response = await request(app)
        .get('/auth/2fa/status')
        .set('Authorization', `Bearer ${userSessionToken}`)
        .expect(200);

      expect(response.body.enabled).toBe(false);
      expect(response.body.required).toBe(false);
      expect(response.body.backupCodesRemaining).toBe(0);
    });

    it('should return 2FA enabled status after setup', async () => {
      // Setup and enable 2FA
      const setupResponse = await request(app)
        .post('/auth/2fa/setup')
        .set('Authorization', `Bearer ${userSessionToken}`)
        .expect(200);

      const token = speakeasy.totp({
        secret: setupResponse.body.secret,
        encoding: 'base32'
      });

      await request(app)
        .post('/auth/2fa/verify-setup')
        .set('Authorization', `Bearer ${userSessionToken}`)
        .send({ token })
        .expect(200);

      // Check status
      const statusResponse = await request(app)
        .get('/auth/2fa/status')
        .set('Authorization', `Bearer ${userSessionToken}`)
        .expect(200);

      expect(statusResponse.body.enabled).toBe(true);
      expect(statusResponse.body.required).toBe(false);
      expect(statusResponse.body.backupCodesRemaining).toBe(10);
    });

    it('should show decreased backup codes after use', async () => {
      // Setup and enable 2FA
      const setupResponse = await request(app)
        .post('/auth/2fa/setup')
        .set('Authorization', `Bearer ${userSessionToken}`)
        .expect(200);

      const backupCode = setupResponse.body.backupCodes[0];

      const token = speakeasy.totp({
        secret: setupResponse.body.secret,
        encoding: 'base32'
      });

      await request(app)
        .post('/auth/2fa/verify-setup')
        .set('Authorization', `Bearer ${userSessionToken}`)
        .send({ token })
        .expect(200);

      // Use a backup code
      await request(app)
        .post('/auth/login')
        .send({ email: userEmail, senha: 'TestPass123@' })
        .expect(200);

      const verifyResponse = await request(app)
        .post('/auth/2fa/verify-login')
        .send({ email: userEmail, token: backupCode })
        .expect(200);

      // Check status with new session
      const statusResponse = await request(app)
        .get('/auth/2fa/status')
        .set('Authorization', `Bearer ${verifyResponse.body.sessionToken}`)
        .expect(200);

      expect(statusResponse.body.backupCodesRemaining).toBe(9);
    });

    it('should reject status check without authentication', async () => {
      await request(app)
        .get('/auth/2fa/status')
        .expect(401);
    });
  });

  describe('Security Features', () => {
    it('should log all 2FA attempts', async () => {
      // Setup 2FA
      const setupResponse = await request(app)
        .post('/auth/2fa/setup')
        .set('Authorization', `Bearer ${userSessionToken}`)
        .expect(200);

      // Check setup attempt was logged
      let attempts = await prisma.twoFactorAttempts.findMany({
        where: { usuario_id: userId }
      });

      expect(attempts.length).toBeGreaterThan(0);
      expect(attempts[0].attempt_type).toBe('setup');
      expect(attempts[0].successful).toBe(true);

      // Try valid verification
      const validToken = speakeasy.totp({
        secret: setupResponse.body.secret,
        encoding: 'base32'
      });

      await request(app)
        .post('/auth/2fa/verify-setup')
        .set('Authorization', `Bearer ${userSessionToken}`)
        .send({ token: validToken })
        .expect(200);

      // Check verify attempt was logged
      attempts = await prisma.twoFactorAttempts.findMany({
        where: { usuario_id: userId }
      });

      const verifyAttempts = attempts.filter(a => a.attempt_type === 'verify');
      expect(verifyAttempts.length).toBeGreaterThan(0);
      expect(verifyAttempts[0].successful).toBe(true);

      // Try invalid verification
      await request(app)
        .post('/auth/login')
        .send({ email: userEmail, senha: 'TestPass123@' })
        .expect(200);

      await request(app)
        .post('/auth/2fa/verify-login')
        .send({ email: userEmail, token: '000000' })
        .expect(401);

      // Check failed attempt was logged
      attempts = await prisma.twoFactorAttempts.findMany({
        where: { 
          usuario_id: userId,
          successful: false
        }
      });

      expect(attempts.length).toBeGreaterThan(0);
    });

    it('should accept tokens within time window', async () => {
      // Setup 2FA
      const setupResponse = await request(app)
        .post('/auth/2fa/setup')
        .set('Authorization', `Bearer ${userSessionToken}`)
        .expect(200);

      const secret = setupResponse.body.secret;

      // Generate token for previous time step (window = 2)
      const oldToken = speakeasy.totp({
        secret: secret,
        encoding: 'base32',
        time: Math.floor(Date.now() / 1000) - 30 // 30 seconds ago
      });

      // Should still work within window
      await request(app)
        .post('/auth/2fa/verify-setup')
        .set('Authorization', `Bearer ${userSessionToken}`)
        .send({ token: oldToken })
        .expect(200);
    });
  });
});
