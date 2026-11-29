// tests/auth.test.ts
import request from 'supertest';
import { PasswordService } from '../src/services/auth/passwordService';
import { app } from './test-app';
import { TestSetup } from './setup';
import { prisma } from '../src/prismaClient';
import { createEmailVerifyToken } from '../src/services/auth/emailVerificationService';
import { TwoFactorPendingService } from '../src/services/auth/twoFactorPendingService';
import { SecureSessionService } from '../src/services/auth/sessionServiceSecure';
import { createUserWithPassword } from './helpers/testHelpers';
import { afterEach, beforeEach, describe, it, expect } from '@jest/globals';
import { setTwoFactorEnabled, getTwoFactorEnabled, setEmailTwoFactorEnabled, getEmailTwoFactorEnabled, setMobileRequired } from '../src/services/auth/twoFactorHistoryService';
import speakeasy from 'speakeasy';
import bcrypt from 'bcrypt';
import { ContaExclusaoService } from '../src/services/user/contaExclusaoService';
const DIA_MS = 24 * 60 * 60 * 1000;

// 2FA pelo aplicativo nos testes: segredo fixo + o código que o app mostraria
// agora. Um código de backup conhecido entra em `two_factor_backup_codes`
// já com hash, como o cadastro grava.
const TEST_TOTP_SECRET = 'JBSWY3DPEHPK3PXP';
const codigoDoApp = () => speakeasy.totp({ secret: TEST_TOTP_SECRET, encoding: 'base32' });
async function ativar2FAPeloApp(userId: string, backupCodes: string[] = []) {
  await setTwoFactorEnabled(userId, true, userId);
  await prisma.usuario.update({
    where: { id: userId },
    data: {
      two_factor_secret: TEST_TOTP_SECRET,
      two_factor_backup_codes: JSON.stringify(await Promise.all(backupCodes.map((c) => bcrypt.hash(c, 10)))),
    },
  });
}
// Um código por e-mail válido, como `emitirOtpPorEmail` grava (hash, 10 min).
async function semearOtpPorEmail(userId: string, code = '123456') {
  await prisma.twoFactorEmailOtp.create({
    data: { usuario_id: userId, code_hash: await bcrypt.hash(code, 10), expires_at: new Date(Date.now() + 10 * 60 * 1000) },
  });
  return code;
}

// Must produce the same fingerprint as TestSetup.createTestSession.
// Fields map 1-to-1 to sessionServiceSecure.generateDeviceFingerprint inputs.
const TEST_DEVICE_INFO = JSON.stringify({
  user_agent: 'Test Agent',
  device_type: 'test',
  screen_resolution: '1920x1080',
  screen_color_depth: 24,
  pixel_ratio: 1,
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

      // E-mail cadastrado mas NÃO verificado: recadastrar não trava — reenvia
      // o link (a posse do e-mail é provada pelo link, então a conta é de quem
      // verificar) e a senha passa a ser a nova.
      const response = await request(app)
        .post('/register')
        .send(duplicateUserData)
        .expect(201);
      expect(response.body.message).toMatch(/já tinha um cadastro sem verificação/);
      const u = await prisma.usuario.findUnique({ where: { email: 'duplicate@example.com' }, select: { id: true } });
      const senhas = await prisma.usuarioPassword.count({ where: { usuario_id: u!.id } });
      expect(senhas).toBe(2);

      // Verificado → aí sim 409.
      await prisma.usuario.update({ where: { email: 'duplicate@example.com' }, data: { email_validado: true } });
      const r409 = await request(app)
        .post('/register')
        .send(duplicateUserData)
        .expect(409);
      expect(r409.body).toHaveProperty('error', 'Email já está em uso.');
    });

    it('POST /auth/resend-verification: resposta neutra sempre; login sem verificar devolve o código', async () => {
      await request(app).post('/register').send({ email: 'perdeu-link@example.com', senha: 'SecurePass123@' }).expect(201);
      const neutra = /cadastro aguardando verificação/;
      // não verificado → 200 (envia)
      let r = await request(app).post('/auth/resend-verification').send({ email: 'perdeu-link@example.com' }).expect(200);
      expect(r.body.message).toMatch(neutra);
      // inexistente → 200, mesma frase (não revela)
      r = await request(app).post('/auth/resend-verification').send({ email: 'ninguem@example.com' }).expect(200);
      expect(r.body.message).toMatch(neutra);
      // inválido → 200, mesma frase
      r = await request(app).post('/auth/resend-verification').send({ email: 'x' }).expect(200);
      expect(r.body.message).toMatch(neutra);
      // login sem verificar → 403 com code EMAIL_NOT_VERIFIED (o front oferece o reenvio)
      r = await request(app).post('/auth/login').set('User-Agent', 'Test-Browser/1.0')
        .send({ email: 'perdeu-link@example.com', senha: 'SecurePass123@' }).expect(403);
      expect(r.body.code).toBe('EMAIL_NOT_VERIFIED');
    });
  });

  describe('POST /auth/login', () => {
  it('should login successfully with correct credentials (verified user)', async () => {
      // Use the test user from seed data with the known password
      const testUser = testData.users[0];
      const plainPassword = 'TestPass123@'; // This matches the password used in test setup

      const response = await request(app)
        .post('/auth/login')
        .set('User-Agent', 'Test-Browser/1.0')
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
        .set('User-Agent', 'Test-Browser/1.0')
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
        .set('User-Agent', 'Test-Browser/1.0')
        .send({ email: userData.email, senha: userData.senha })
        .expect(403);
      expect(res.body.error).toMatch(/Email não verificado/);
    });

    it('should reject login with nonexistent email', async () => {
      const response = await request(app)
        .post('/auth/login')
        .set('User-Agent', 'Test-Browser/1.0')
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
        .set('User-Agent', 'Test-Browser/1.0')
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
        .set('User-Agent', 'Test-Browser/1.0')
        .send({
          email: testData.users[0].email
          // Missing senha
        })
        .expect(400);

      expect(response.body).toHaveProperty('error');
    });
  });

  describe('POST /auth/login — per-account attempt throttling', () => {
    // Each attempt comes from a different device, to prove the throttle binds
    // to the account, not the device. Since 2026-11-28 (D108) the browser
    // VERSION no longer makes a new device — a different screen does — and the
    // per-device 15-minute wait actually works, so attempts that only rotated
    // the User-Agent would all be the same (rate-limited) device.
    const outroAparelho = (i: number) => JSON.stringify({
      user_agent: `Rotating-Browser/${i}.0`, device_type: 'desktop',
      screen_resolution: `${1000 + i}x${700 + i}`, screen_color_depth: 24,
    });
    const wrongLogin = (email: string, i: number) =>
      request(app)
        .post('/auth/login')
        .set('User-Agent', `Rotating-Browser/${i}.0`)
        .set('x-device-info', outroAparelho(i))
        .send({ email, senha: 'WrongPassword123@' });

    it('locks the account after 5 failed attempts even when the device changes', async () => {
      const testUser = testData.users[0];

      for (let i = 1; i <= 4; i++) {
        await wrongLogin(testUser.email, i).expect(401);
      }

      // 5th failure crosses the threshold and locks the account
      const fifth = await wrongLogin(testUser.email, 5).expect(429);
      expect(fifth.body.code).toBe('TOO_MANY_ATTEMPTS');
      expect(fifth.body.retryAfter).toBeGreaterThan(0);

      // Even the correct password from yet another device is refused while locked
      const locked = await request(app)
        .post('/auth/login')
        .set('User-Agent', 'Rotating-Browser/6.0')
        .set('x-device-info', outroAparelho(6))
        .send({ email: testUser.email, senha: 'TestPass123@' })
        .expect(429);
      expect(locked.body.code).toBe('TOO_MANY_ATTEMPTS');
    });

    // D109 (2026-11-28): o bloqueio por senhas erradas vale só para quem não
    // apresenta o código de aparelho conhecido da conta.
    it('a dona, no navegador onde já entrou, entra mesmo com a conta bloqueada pelas senhas erradas de outra pessoa', async () => {
      const testUser = testData.users[0];

      // Login certo: o navegador recebe o código num cookie httpOnly.
      const primeiro = await request(app)
        .post('/auth/login')
        .set('User-Agent', 'Rotating-Browser/20.0')
        .set('x-device-info', outroAparelho(20))
        .send({ email: testUser.email, senha: 'TestPass123@' })
        .expect(200);
      const cookies = ([] as string[]).concat(primeiro.headers['set-cookie'] ?? []);
      const cookieAparelho = cookies.find((c) => c.startsWith('aparelho='));
      expect(cookieAparelho).toBeDefined();
      expect(cookieAparelho).toMatch(/HttpOnly/i);
      expect(cookieAparelho).toMatch(/SameSite=Strict/i);
      const codigo = cookieAparelho!.split(';')[0].slice('aparelho='.length);
      expect(codigo).toHaveLength(43);
      // O código nunca vai no corpo da resposta.
      expect(JSON.stringify(primeiro.body)).not.toContain(codigo);

      // Outra pessoa erra a senha 5 vezes, de aparelhos diferentes.
      for (let i = 21; i <= 24; i++) await wrongLogin(testUser.email, i).expect(401);
      await wrongLogin(testUser.email, 25).expect(429);

      // Navegador desconhecido: bloqueado, mesmo com a senha certa.
      const desconhecido = await request(app)
        .post('/auth/login')
        .set('User-Agent', 'Rotating-Browser/26.0')
        .set('x-device-info', outroAparelho(26))
        .send({ email: testUser.email, senha: 'TestPass123@' })
        .expect(429);
      expect(desconhecido.body.code).toBe('TOO_MANY_ATTEMPTS');

      // O navegador da dona, com o cookie: entra.
      const dona = await request(app)
        .post('/auth/login')
        .set('User-Agent', 'Rotating-Browser/20.0')
        .set('x-device-info', outroAparelho(20))
        .set('Cookie', `aparelho=${codigo}`)
        .send({ email: testUser.email, senha: 'TestPass123@' })
        .expect(200);
      expect(dona.body).toHaveProperty('sessionToken');
    });

    it('allows login again after the lockout expires', async () => {
      const testUser = testData.users[0];

      for (let i = 1; i <= 5; i++) {
        await wrongLogin(testUser.email, i);
      }

      // Simulate the lockout expiring
      await prisma.usuarioLockout.updateMany({
        where: { usuario_id: testUser.id },
        data: { locked_until: new Date(Date.now() - 1000) },
      });

      const response = await request(app)
        .post('/auth/login')
        .set('User-Agent', 'Test-Browser/1.0')
        .send({ email: testUser.email, senha: 'TestPass123@' })
        .expect(200);
      expect(response.body).toHaveProperty('sessionToken');
    });
  });

  // Revisão de segurança 2026-10-06 (ALT-2): o link sozinho não confirma mais
  // a conta. Quem abre o link precisa provar a senha daquele cadastro — o
  // cookie deixado pelo cadastro no mesmo navegador, ou a senha digitada.
  describe('GET /auth/verify-email', () => {
    const naoVerificado = async (email: string) => {
      const user = await createUserWithPassword({ email, senha: 'SecurePass123@' });
      await prisma.usuarioNome.create({ data: { usuario_id: user.id, nome: 'Verify Me' } });
      return user;
    };
    const validado = async (userId: string) =>
      (await prisma.usuario.findUnique({ where: { id: userId }, select: { email_validado: true } }))?.email_validado === true;

    it('should verify email with a valid token plus the signup password', async () => {
      const user = await naoVerificado('verifyme@example.com');
      expect(await validado(user.id)).toBe(false);

      const token = createEmailVerifyToken(user.id, 3600);
      const res = await request(app)
        .post('/auth/verify-email')
        .send({ token, senha: 'SecurePass123@' })
        .expect(200);
      expect(res.body).toHaveProperty('message');

      expect(await validado(user.id)).toBe(true);
    });

    it('should ask for the password when the link is opened without proof of the signup', async () => {
      const user = await naoVerificado('verifyme2@example.com');

      const token = createEmailVerifyToken(user.id, 3600);
      const res = await request(app)
        .get(`/auth/verify-email?token=${encodeURIComponent(token)}`)
        .expect(401);
      expect(res.body.code).toBe('SENHA_NECESSARIA');

      expect(await validado(user.id)).toBe(false);
    });

    it('should refuse a wrong password and leave the account unverified', async () => {
      const user = await naoVerificado('verifyme3@example.com');

      const token = createEmailVerifyToken(user.id, 3600);
      const res = await request(app)
        .post('/auth/verify-email')
        .send({ token, senha: 'OutraSenha123@' })
        .expect(401);
      expect(res.body.code).toBe('SENHA_INCORRETA');

      expect(await validado(user.id)).toBe(false);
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
        .set('x-device-info', TEST_DEVICE_INFO)
        .expect(401);

      expect(response.body).toHaveProperty('error', 'Token de sessão inválido');
    });
  });

  describe('GET /auth/me/dados — cópia dos dados pessoais (LGPD art. 18)', () => {
    it('devolve um JSON como anexo com a conta e as seções esperadas, sem segredos', async () => {
      const user = testData.users[0];
      const sessionToken = await TestSetup.createTestSession(user.id);

      const response = await request(app)
        .get('/auth/me/dados')
        .set('Authorization', `Bearer ${sessionToken}`)
        .set('x-device-info', TEST_DEVICE_INFO)
        .expect(200);

      expect(response.headers['content-type']).toMatch(/application\/json/);
      expect(response.headers['content-disposition']).toMatch(/^attachment; filename="meus-dados-feirinha-\d{4}-\d{2}-\d{2}\.json"$/);

      const body = typeof response.body === 'object' && Object.keys(response.body).length
        ? response.body
        : JSON.parse(response.text);
      expect(body.formato).toBe('feirinha-da-esquina/dados-pessoais/v1');
      expect(body.conta.id).toBe(user.id);
      expect(body.conta.email).toBe(user.email);
      for (const k of ['perfil', 'aceites', 'grupos', 'producao', 'financas_pessoais', 'marketplace', 'seguranca']) {
        expect(body).toHaveProperty(k);
      }
      // A sessão criada no teste aparece no rastro; o token, nunca.
      expect(body.seguranca.sessoes.length).toBeGreaterThanOrEqual(1);
      const texto = response.text;
      expect(texto).not.toContain(sessionToken);
      expect(texto).not.toMatch(/senha_hash|two_factor_secret|p256dh/);
    });

    it('exige sessão', async () => {
      await request(app).get('/auth/me/dados').expect(401);
    });
  });

  describe('POST /auth/logout', () => {
    it('should logout successfully with valid session', async () => {
      const sessionToken = await TestSetup.createTestSession(testData.users[0].id);

      const response = await request(app)
        .post('/auth/logout')
        .set('Authorization', `Bearer ${sessionToken}`)
        .set('x-device-info', TEST_DEVICE_INFO)
        .expect(200);

      expect(response.body).toHaveProperty('message', 'Logout realizado com sucesso');

      // Verify session is deleted by trying to validate it
      const validationResult = await SecureSessionService.validateSession(sessionToken, {
        userAgent: 'Test Agent',
        deviceType: 'test',
        ip: '127.0.0.1'
      });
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
        .set('x-device-info', TEST_DEVICE_INFO)
        .expect(200);

      expect(response.body).toHaveProperty('message', 'Logout realizado de todos os dispositivos com sucesso');

      // Verify all sessions are revoked (not deleted - preserves audit trail)
      const sessions = await prisma.sessao.findMany({
        where: { usuario_id: userId }
      });
      expect(sessions.length).toBeGreaterThan(0); // Sessions exist
      expect(sessions.every(s => s.revoked === true)).toBe(true); // All revoked
      expect(sessions.every(s => s.revoked_reason === 'user_logout_all')).toBe(true);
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
      // Formato do hash é assunto do PasswordService (Argon2id+pepper / bcrypt legado).
      const passwordValid = await PasswordService.verifyPassword('NewPass456@', latestPassword!.senha_hash);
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

      // Get new session after password change — must use the same device as the follow-up request
      const loginRes = await request(app)
        .post('/auth/login')
        .set('x-device-info', TEST_DEVICE_INFO)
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
      const { createPasswordResetToken } = await import('../src/services/auth/passwordResetService');
      const token = await createPasswordResetToken(user.id, 3600);
      const res = await request(app)
        .post('/auth/reset-password')
        .send({ token, novaSenha: 'weak' })
        .expect(400);
      expect(res.body).toHaveProperty('error');
    });

    it('should reset password successfully with valid token and strong password', async () => {
      const user = testData.users[0];
      const { createPasswordResetToken } = await import('../src/services/auth/passwordResetService');
      const token = await createPasswordResetToken(user.id, 3600);

      const response = await request(app)
        .post('/auth/reset-password')
        .send({ token, novaSenha: 'BrandNew123@' })
        .expect(200);
      expect(response.body).toHaveProperty('message', 'Senha redefinida com sucesso');

      // Verify user can login with new password (and old should fail)
      await request(app)
        .post('/auth/login')
        .set('User-Agent', 'Test-Browser/1.0')
        .send({ email: user.email, senha: 'TestPass123@' })
        .expect(401);

      const loginRes = await request(app)
        .post('/auth/login')
        .set('User-Agent', 'Test-Browser/1.0')
        .send({ email: user.email, senha: 'BrandNew123@' })
        .expect(200);
      expect(loginRes.body).toHaveProperty('sessionToken');
    });

    it('should reject reuse of already-used token', async () => {
      const user = testData.users[0];
      const { createPasswordResetToken } = await import('../src/services/auth/passwordResetService');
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
      const { createPasswordResetToken } = await import('../src/services/auth/passwordResetService');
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
      const { createPasswordResetToken } = await import('../src/services/auth/passwordResetService');
      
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
      const { createPasswordResetToken } = await import('../src/services/auth/passwordResetService');
      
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

  // 2026-10-13: a redefinição por e-mail respeita o 2FA da conta. Quem só
  // tem o link (a caixa de e-mail) não troca a senha de uma conta com o
  // aplicativo configurado; o código errado alimenta o bloqueio por conta.
  describe('POST /auth/reset-password — contas com 2FA', () => {
    const novoToken = async (userId: string) => {
      const { createPasswordResetToken } = await import('../src/services/auth/passwordResetService');
      return createPasswordResetToken(userId, 3600);
    };

    it('etapa: sem 2FA o link pede só a senha nova; com o app, pede o código (metodos)', async () => {
      const user = testData.users[0];
      const sem = await request(app).post('/auth/reset-password/etapa').send({ token: await novoToken(user.id) }).expect(200);
      expect(sem.body).toEqual({ valid: true, metodos: [] });

      await ativar2FAPeloApp(user.id);
      const com = await request(app).post('/auth/reset-password/etapa').send({ token: await novoToken(user.id) }).expect(200);
      expect(com.body).toEqual({ valid: true, metodos: ['mobile'] });

      const invalido = await request(app).post('/auth/reset-password/etapa').send({ token: 'a'.repeat(40) }).expect(400);
      expect(invalido.body.valid).toBe(false);
    });

    it('with app 2FA, the link alone does not reset the password (TWO_FACTOR_REQUIRED) and the token survives', async () => {
      const user = testData.users[0];
      await ativar2FAPeloApp(user.id);
      const token = await novoToken(user.id);

      const res = await request(app)
        .post('/auth/reset-password')
        .send({ token, novaSenha: 'BrandNew123@' })
        .expect(400);
      expect(res.body.code).toBe('TWO_FACTOR_REQUIRED');
      expect(res.body.metodos).toEqual(['mobile']);

      // A senha antiga continua valendo e o link não foi queimado.
      await request(app).post('/auth/login').set('User-Agent', 'Test-Browser/1.0')
        .send({ email: user.email, senha: 'TestPass123@' }).expect(200);
      const ok = await request(app)
        .post('/auth/reset-password')
        .send({ token, novaSenha: 'BrandNew123@', metodo: 'mobile', codigo: codigoDoApp() })
        .expect(200);
      expect(ok.body.message).toBe('Senha redefinida com sucesso');
      // Conferência registrada no histórico do 2FA.
      const attempt = await prisma.twoFactorAttempt.findFirst({ where: { usuario_id: user.id, attempt_type: 'password_reset', success: true } });
      expect(attempt).not.toBeNull();
    });

    it('rejects a wrong app code (401), keeps the password, and feeds the per-account lockout', async () => {
      const user = testData.users[0];
      await ativar2FAPeloApp(user.id);
      const token = await novoToken(user.id);

      const res = await request(app)
        .post('/auth/reset-password')
        .send({ token, novaSenha: 'BrandNew123@', metodo: 'mobile', codigo: '000000' })
        .expect(401);
      expect(res.body.code).toBe('INVALID_2FA_CODE');

      const falha = await prisma.twoFactorAttempt.findFirst({ where: { usuario_id: user.id, attempt_type: 'password_reset', success: false } });
      expect(falha?.failure_reason).toBe('Invalid 2FA token');
      const tentativa = await prisma.loginAttempt.findFirst({ where: { usuario_id: user.id, success: false }, orderBy: { attempt_time: 'desc' } });
      expect(tentativa?.failure_reason).toBe('invalid_2fa_token');

      // A senha antiga continua valendo.
      await request(app).post('/auth/login').set('User-Agent', 'Test-Browser/1.0')
        .send({ email: user.email, senha: 'TestPass123@' }).expect(200);
    });

    it('accepts a backup code in place of the app code', async () => {
      const user = testData.users[0];
      await ativar2FAPeloApp(user.id, ['ABCD1234']);
      const token = await novoToken(user.id);
      await request(app)
        .post('/auth/reset-password')
        .send({ token, novaSenha: 'BrandNew123@', metodo: 'mobile', codigo: 'ABCD1234' })
        .expect(200);
    });

    it('email 2FA: the public request-email-otp needs a valid link, and the e-mailed code completes the reset', async () => {
      const user = testData.users[0];
      await setEmailTwoFactorEnabled(user.id, true, user.id);
      const token = await novoToken(user.id);

      await request(app).post('/auth/reset-password/request-email-otp').send({ token: 'a'.repeat(40) }).expect(400);
      await request(app).post('/auth/reset-password/request-email-otp').send({ token }).expect(200);
      expect(await prisma.twoFactorEmailOtp.count({ where: { usuario_id: user.id, used_at: null } })).toBe(1);

      // O código de verdade só chega por e-mail; aqui, um semeado com o mesmo formato.
      const codigo = await semearOtpPorEmail(user.id);
      await request(app)
        .post('/auth/reset-password')
        .send({ token, novaSenha: 'BrandNew123@', metodo: 'email', codigo })
        .expect(200);
      // Uso único.
      const otp = await prisma.twoFactorEmailOtp.findFirst({ where: { usuario_id: user.id }, orderBy: { created_at: 'desc' } });
      expect(otp?.used_at).not.toBeNull();
    });

    it('with the app required, the e-mail code is not an accepted method for the reset', async () => {
      const user = testData.users[0];
      await ativar2FAPeloApp(user.id);
      await setMobileRequired(user.id, true, user.id);
      await setEmailTwoFactorEnabled(user.id, true, user.id);
      const token = await novoToken(user.id);

      await request(app).post('/auth/reset-password/request-email-otp').send({ token }).expect(400);
      const codigo = await semearOtpPorEmail(user.id);
      const res = await request(app)
        .post('/auth/reset-password')
        .send({ token, novaSenha: 'BrandNew123@', metodo: 'email', codigo })
        .expect(400);
      expect(res.body.metodos).toEqual(['mobile']);
    });
  });

  // D57 (2026-10-11): apagar a conta é um PEDIDO com carência de 30 dias.
  // DELETE /auth/me só marca o pedido e derruba as sessões; o apagamento de
  // verdade (anonimização, UserService.deleteUser) é a varredura diária do
  // ContaExclusaoService depois da carência. O detalhe do fluxo está em
  // tests/services/contaExclusao.test.ts; aqui, o contrato da rota.
  describe('DELETE /auth/me', () => {
    it('registers the deletion request (30-day grace) without deleting the account yet', async () => {
      const user = testData.users[0];
      const sessionToken = await TestSetup.createTestSession(user.id);

      const response = await request(app)
        .delete('/auth/me')
        .send({ senha: 'TestPass123@' })
        .set('Authorization', `Bearer ${sessionToken}`)
        .set('x-device-info', TEST_DEVICE_INFO)
        .expect(200);

      expect(response.body.message).toMatch(/será apagada em/);
      expect(response.body.exclusao).toMatchObject({ dias_restantes: ContaExclusaoService.CARENCIA_DIAS });

      // Pedido registrado, conta intacta.
      const u = await prisma.usuario.findUniqueOrThrow({ where: { id: user.id } });
      expect(u.exclusao_solicitada_em).not.toBeNull();
      expect(u.deleted).toBe(false);
      expect(u.deleted_at).toBeNull();
    });

    it('should invalidate all user sessions after account deletion', async () => {
      const user = testData.users[0];
      const sessionToken1 = await TestSetup.createTestSession(user.id);
      const sessionToken2 = await TestSetup.createTestSession(user.id);

      // Delete account
      await request(app)
        .delete('/auth/me')
        .send({ senha: 'TestPass123@' })
        .set('Authorization', `Bearer ${sessionToken1}`)
        .set('x-device-info', TEST_DEVICE_INFO)
        .expect(200);

      // Verify all sessions are revoked (not deleted - preserves audit trail)
      const sessions = await prisma.sessao.findMany({
        where: { usuario_id: user.id }
      });
      expect(sessions.length).toBeGreaterThan(0); // Sessions exist
      expect(sessions.every(s => s.revoked === true)).toBe(true); // All revoked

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
        .send({ senha: 'TestPass123@' })
        .expect(401);

      expect(response.body).toHaveProperty('error', 'Token de sessão não fornecido');
    });

    it('should reject account deletion with invalid session token', async () => {
      const response = await request(app)
        .delete('/auth/me')
        .send({ senha: 'TestPass123@' })
        .set('Authorization', 'Bearer invalid-token-12345')
        .set('x-device-info', TEST_DEVICE_INFO)
        .expect(401);

      expect(response.body).toHaveProperty('error');
      expect(response.body.error).toMatch(/Token de sessão inválido/i);
    });

    it('soft-deletes (sets deleted_at, keeps the row) only when the sweep runs after the grace period', async () => {
      const user = testData.users[0];
      const sessionToken = await TestSetup.createTestSession(user.id);

      await request(app)
        .delete('/auth/me')
        .send({ senha: 'TestPass123@' })
        .set('Authorization', `Bearer ${sessionToken}`)
        .set('x-device-info', TEST_DEVICE_INFO)
        .expect(200);

      // Dentro da carência a varredura não toca na conta.
      expect(await ContaExclusaoService.executarPendentes()).toEqual([]);
      expect((await prisma.usuario.findUniqueOrThrow({ where: { id: user.id } })).deleted_at).toBeNull();

      // Carência vencida: a linha fica (soft delete), com deleted_at marcado.
      await prisma.usuario.update({
        where: { id: user.id },
        data: { exclusao_solicitada_em: new Date(Date.now() - (ContaExclusaoService.CARENCIA_DIAS + 1) * DIA_MS) },
      });
      expect(await ContaExclusaoService.executarPendentes()).toEqual([user.id]);

      const deletedUser = await prisma.usuario.findUnique({ where: { id: user.id } });
      expect(deletedUser).not.toBeNull();
      expect(deletedUser!.deleted).toBe(true);
      expect(deletedUser!.deleted_at).not.toBeNull();
    });

    it('login works during the grace period (and reports the pending deletion); after the sweep it is refused', async () => {
      const user = testData.users[0];
      const sessionToken = await TestSetup.createTestSession(user.id);

      await request(app)
        .delete('/auth/me')
        .send({ senha: 'TestPass123@' })
        .set('Authorization', `Bearer ${sessionToken}`)
        .set('x-device-info', TEST_DEVICE_INFO)
        .expect(200);

      // Entrar de novo é o jeito de desistir: o login passa e avisa o pedido.
      const pendente = await request(app)
        .post('/auth/login')
        .set('User-Agent', 'Test-Browser/1.0')
        .send({ email: user.email, senha: 'TestPass123@' })
        .expect(200);
      expect(pendente.body.exclusaoPendente).toMatchObject({ dias_restantes: ContaExclusaoService.CARENCIA_DIAS });

      // Apagada de verdade: não entra mais.
      await prisma.usuario.update({
        where: { id: user.id },
        data: { exclusao_solicitada_em: new Date(Date.now() - (ContaExclusaoService.CARENCIA_DIAS + 1) * DIA_MS) },
      });
      await ContaExclusaoService.executarPendentes();

      const loginResponse = await request(app)
        .post('/auth/login')
        .set('User-Agent', 'Test-Browser/1.0')
        .send({ email: user.email, senha: 'TestPass123@' })
        .expect(401);
      expect(loginResponse.body).toHaveProperty('error');
      expect(loginResponse.body.error).toMatch(/desativada|inválidas|deletado/i);
    });
  });

  describe('POST /auth/2fa/disable', () => {
    it('should disable 2FA and record successful attempt', async () => {
      const testUser = testData.users[0];
      const sessionToken = await TestSetup.createTestSession(testUser.id);

      // Manually enable 2FA on the user
      await ativar2FAPeloApp(testUser.id);

      // 2026-10-13: senha E código do aplicativo.
      const response = await request(app)
        .post('/auth/2fa/disable')
        .set('Authorization', `Bearer ${sessionToken}`)
        .set('x-device-info', TEST_DEVICE_INFO)
        .send({ senha: 'TestPass123@', codigo: codigoDoApp() })
        .expect(200);

      expect(response.body).toHaveProperty('message', '2FA desativado com sucesso');

      // Verify 2FA is disabled via history table
      const twoFactorEnabled = await getTwoFactorEnabled(testUser.id);
      expect(twoFactorEnabled).toBe(false);
      const user = await prisma.usuario.findUnique({ where: { id: testUser.id } });
      expect(user!.two_factor_secret).toBeNull();

      // Verify a successful disable attempt was recorded
      const attempt = await prisma.twoFactorAttempt.findFirst({
        where: {
          usuario_id: testUser.id,
          attempt_type: 'disable',
          success: true
        },
        orderBy: { created_at: 'desc' }
      });
      expect(attempt).not.toBeNull();
    });

    it('should record failed disable attempt with wrong password', async () => {
      const testUser = testData.users[0];
      const sessionToken = await TestSetup.createTestSession(testUser.id);

      await ativar2FAPeloApp(testUser.id);

      await request(app)
        .post('/auth/2fa/disable')
        .set('Authorization', `Bearer ${sessionToken}`)
        .set('x-device-info', TEST_DEVICE_INFO)
        .send({ senha: 'WrongPassword123@', codigo: codigoDoApp() })
        .expect(401);

      // Verify 2FA is still enabled via history table
      const twoFactorEnabled = await getTwoFactorEnabled(testUser.id);
      expect(twoFactorEnabled).toBe(true);

      // Verify a failed disable attempt was recorded with failure reason
      const attempt = await prisma.twoFactorAttempt.findFirst({
        where: {
          usuario_id: testUser.id,
          attempt_type: 'disable',
          success: false
        },
        orderBy: { created_at: 'desc' }
      });
      expect(attempt).not.toBeNull();
      expect(attempt!.failure_reason).toBe('Invalid password');
    });

    it('should include device_detail_id in the disable attempt', async () => {
      const testUser = testData.users[0];
      const sessionToken = await TestSetup.createTestSession(testUser.id);

      await ativar2FAPeloApp(testUser.id);

      await request(app)
        .post('/auth/2fa/disable')
        .set('Authorization', `Bearer ${sessionToken}`)
        .set('x-device-info', TEST_DEVICE_INFO)
        .send({ senha: 'TestPass123@', codigo: codigoDoApp() })
        .expect(200);

      const attempt = await prisma.twoFactorAttempt.findFirst({
        where: {
          usuario_id: testUser.id,
          attempt_type: 'disable',
          success: true
        },
        orderBy: { created_at: 'desc' }
      });
      expect(attempt).not.toBeNull();
      expect(attempt!.device_detail_id).not.toBeNull();
    });

    it('should reject disable without password', async () => {
      const testUser = testData.users[0];
      const sessionToken = await TestSetup.createTestSession(testUser.id);

      const response = await request(app)
        .post('/auth/2fa/disable')
        .set('Authorization', `Bearer ${sessionToken}`)
        .set('x-device-info', TEST_DEVICE_INFO)
        .send({})
        .expect(400);

      expect(response.body).toHaveProperty('error', 'Senha é obrigatória para desativar 2FA');
    });

    it('should reject disable without authentication', async () => {
      await request(app)
        .post('/auth/2fa/disable')
        .send({ senha: 'TestPass123@', codigo: codigoDoApp() })
        .expect(401);
    });

    // 2026-10-13: a senha sozinha não desativa mais. Uma sessão roubada com
    // a senha em mãos removia o 2FA antes de qualquer outra coisa.
    it('should reject disable without the app code (400) and keep 2FA on', async () => {
      const testUser = testData.users[0];
      const sessionToken = await TestSetup.createTestSession(testUser.id);
      await ativar2FAPeloApp(testUser.id);

      const res = await request(app)
        .post('/auth/2fa/disable')
        .set('Authorization', `Bearer ${sessionToken}`)
        .set('x-device-info', TEST_DEVICE_INFO)
        .send({ senha: 'TestPass123@' })
        .expect(400);
      expect(res.body.error).toMatch(/código/i);
      expect(await getTwoFactorEnabled(testUser.id)).toBe(true);
    });

    it('should reject disable with a wrong app code (401), record it, and keep 2FA on', async () => {
      const testUser = testData.users[0];
      const sessionToken = await TestSetup.createTestSession(testUser.id);
      await ativar2FAPeloApp(testUser.id);

      await request(app)
        .post('/auth/2fa/disable')
        .set('Authorization', `Bearer ${sessionToken}`)
        .set('x-device-info', TEST_DEVICE_INFO)
        .send({ senha: 'TestPass123@', codigo: '000000' })
        .expect(401);

      expect(await getTwoFactorEnabled(testUser.id)).toBe(true);
      const attempt = await prisma.twoFactorAttempt.findFirst({
        where: { usuario_id: testUser.id, attempt_type: 'disable', success: false },
        orderBy: { created_at: 'desc' },
      });
      expect(attempt?.failure_reason).toBe('Invalid 2FA token');
    });

    it('should accept a backup code to disable', async () => {
      const testUser = testData.users[0];
      const sessionToken = await TestSetup.createTestSession(testUser.id);
      await ativar2FAPeloApp(testUser.id, ['ZZZZ9999']);

      await request(app)
        .post('/auth/2fa/disable')
        .set('Authorization', `Bearer ${sessionToken}`)
        .set('x-device-info', TEST_DEVICE_INFO)
        .send({ senha: 'TestPass123@', codigo: 'ZZZZ9999' })
        .expect(200);
      expect(await getTwoFactorEnabled(testUser.id)).toBe(false);
    });
  });

  // ── GET /auth/2fa/status — per-method breakdown ─────────────────────────────

  describe('GET /auth/2fa/status', () => {
    it('returns all-false status for a user with no 2FA configured', async () => {
      const testUser = testData.users[0];
      const sessionToken = await TestSetup.createTestSession(testUser.id);

      const res = await request(app)
        .get('/auth/2fa/status')
        .set('Authorization', `Bearer ${sessionToken}`)
        .set('x-device-info', TEST_DEVICE_INFO)
        .expect(200);

      expect(res.body.enabled).toBe(false);
      expect(res.body.required).toBe(false);
      expect(res.body.mobile_enabled).toBe(false);
      expect(res.body.mobile_required).toBe(false);
      expect(res.body.email_enabled).toBe(false);
      expect(res.body.backupCodesRemaining).toBe(0);
    });

    it('reflects mobile_enabled = true when mobile 2FA is set', async () => {
      const testUser = testData.users[0];
      const sessionToken = await TestSetup.createTestSession(testUser.id);

      await setTwoFactorEnabled(testUser.id, true, testUser.id);

      const res = await request(app)
        .get('/auth/2fa/status')
        .set('Authorization', `Bearer ${sessionToken}`)
        .set('x-device-info', TEST_DEVICE_INFO)
        .expect(200);

      expect(res.body.mobile_enabled).toBe(true);
      expect(res.body.email_enabled).toBe(false);
      expect(res.body.enabled).toBe(true);
    });

    it('reflects email_enabled = true when email 2FA is set', async () => {
      const testUser = testData.users[0];
      const sessionToken = await TestSetup.createTestSession(testUser.id);

      await setEmailTwoFactorEnabled(testUser.id, true, testUser.id);

      const res = await request(app)
        .get('/auth/2fa/status')
        .set('Authorization', `Bearer ${sessionToken}`)
        .set('x-device-info', TEST_DEVICE_INFO)
        .expect(200);

      expect(res.body.email_enabled).toBe(true);
      expect(res.body.mobile_enabled).toBe(false);
      expect(res.body.enabled).toBe(true);
    });

    it('returns 401 without authentication', async () => {
      await request(app)
        .get('/auth/2fa/status')
        .expect(401);
    });
  });

  // ── POST /auth/2fa/email/enable ──────────────────────────────────────────────

  describe('POST /auth/2fa/email/enable', () => {
    it('should enable email 2FA for an authenticated user', async () => {
      const testUser = testData.users[0];
      const sessionToken = await TestSetup.createTestSession(testUser.id);

      const res = await request(app)
        .post('/auth/2fa/email/enable')
        .set('Authorization', `Bearer ${sessionToken}`)
        .set('x-device-info', TEST_DEVICE_INFO)
        .expect(200);

      expect(res.body).toHaveProperty('message');

      const enabled = await getEmailTwoFactorEnabled(testUser.id);
      expect(enabled).toBe(true);
    });

    it('should return 409 when email 2FA is already enabled', async () => {
      const testUser = testData.users[0];
      const sessionToken = await TestSetup.createTestSession(testUser.id);

      await setEmailTwoFactorEnabled(testUser.id, true, testUser.id);

      await request(app)
        .post('/auth/2fa/email/enable')
        .set('Authorization', `Bearer ${sessionToken}`)
        .set('x-device-info', TEST_DEVICE_INFO)
        .expect(409);
    });

    it('should return 401 without authentication', async () => {
      await request(app)
        .post('/auth/2fa/email/enable')
        .expect(401);
    });
  });

  // ── POST /auth/2fa/email/disable ─────────────────────────────────────────────

  describe('POST /auth/2fa/email/disable', () => {
    it('should disable email 2FA with correct password', async () => {
      const testUser = testData.users[0];
      const sessionToken = await TestSetup.createTestSession(testUser.id);

      await setEmailTwoFactorEnabled(testUser.id, true, testUser.id);

      // 2026-10-13: senha E o código que chegou ao e-mail.
      const codigo = await semearOtpPorEmail(testUser.id);
      const res = await request(app)
        .post('/auth/2fa/email/disable')
        .set('Authorization', `Bearer ${sessionToken}`)
        .set('x-device-info', TEST_DEVICE_INFO)
        .send({ senha: 'TestPass123@', codigo })
        .expect(200);

      expect(res.body).toHaveProperty('message');

      const enabled = await getEmailTwoFactorEnabled(testUser.id);
      expect(enabled).toBe(false);
    });

    it('POST /auth/2fa/email/request-otp sends a code to the logged-in person (only with email 2FA on)', async () => {
      const testUser = testData.users[0];
      const sessionToken = await TestSetup.createTestSession(testUser.id);

      await request(app)
        .post('/auth/2fa/email/request-otp')
        .set('Authorization', `Bearer ${sessionToken}`)
        .set('x-device-info', TEST_DEVICE_INFO)
        .send({})
        .expect(400);

      await setEmailTwoFactorEnabled(testUser.id, true, testUser.id);
      await request(app)
        .post('/auth/2fa/email/request-otp')
        .set('Authorization', `Bearer ${sessionToken}`)
        .set('x-device-info', TEST_DEVICE_INFO)
        .send({})
        .expect(200);
      expect(await prisma.twoFactorEmailOtp.count({ where: { usuario_id: testUser.id, used_at: null } })).toBe(1);

      await request(app).post('/auth/2fa/email/request-otp').send({}).expect(401);
    });

    it('should return 400 without the e-mailed code and 401 with a wrong one, keeping email 2FA on', async () => {
      const testUser = testData.users[0];
      const sessionToken = await TestSetup.createTestSession(testUser.id);
      await setEmailTwoFactorEnabled(testUser.id, true, testUser.id);
      await semearOtpPorEmail(testUser.id, '654321');

      await request(app)
        .post('/auth/2fa/email/disable')
        .set('Authorization', `Bearer ${sessionToken}`)
        .set('x-device-info', TEST_DEVICE_INFO)
        .send({ senha: 'TestPass123@' })
        .expect(400);
      await request(app)
        .post('/auth/2fa/email/disable')
        .set('Authorization', `Bearer ${sessionToken}`)
        .set('x-device-info', TEST_DEVICE_INFO)
        .send({ senha: 'TestPass123@', codigo: '000000' })
        .expect(401);
      expect(await getEmailTwoFactorEnabled(testUser.id)).toBe(true);
    });

    it('should return 401 with wrong password', async () => {
      const testUser = testData.users[0];
      const sessionToken = await TestSetup.createTestSession(testUser.id);

      await setEmailTwoFactorEnabled(testUser.id, true, testUser.id);
      const codigo = await semearOtpPorEmail(testUser.id);

      await request(app)
        .post('/auth/2fa/email/disable')
        .set('Authorization', `Bearer ${sessionToken}`)
        .set('x-device-info', TEST_DEVICE_INFO)
        .send({ senha: 'WrongPassword123@', codigo })
        .expect(401);

      const enabled = await getEmailTwoFactorEnabled(testUser.id);
      expect(enabled).toBe(true);
    });

    it('should return 400 without password', async () => {
      const testUser = testData.users[0];
      const sessionToken = await TestSetup.createTestSession(testUser.id);

      const res = await request(app)
        .post('/auth/2fa/email/disable')
        .set('Authorization', `Bearer ${sessionToken}`)
        .set('x-device-info', TEST_DEVICE_INFO)
        .send({})
        .expect(400);

      expect(res.body).toHaveProperty('error');
    });

    it('should return 409 when email 2FA is not enabled', async () => {
      const testUser = testData.users[0];
      const sessionToken = await TestSetup.createTestSession(testUser.id);

      await request(app)
        .post('/auth/2fa/email/disable')
        .set('Authorization', `Bearer ${sessionToken}`)
        .set('x-device-info', TEST_DEVICE_INFO)
        .send({ senha: 'TestPass123@', codigo: '123456' })
        .expect(409);
    });

    it('should return 401 without authentication', async () => {
      await request(app)
        .post('/auth/2fa/email/disable')
        .send({ senha: 'TestPass123@' })
        .expect(401);
    });
  });

  // ── POST /auth/2fa/request-email-otp ─────────────────────────────────────────

  // Revisão de segurança 2026-10-06 (ALT-1): o pedido do código só vale para
  // quem acabou de passar pela senha — prova disso é o token de etapa pendente
  // que o login devolve. O e-mail no corpo não identifica mais ninguém.
  describe('POST /auth/2fa/request-email-otp', () => {
    it('should respond 401 when only an e-mail is sent (no proof of the password step)', async () => {
      const testUser = testData.users[0];
      await setEmailTwoFactorEnabled(testUser.id, true, testUser.id);

      const res = await request(app)
        .post('/auth/2fa/request-email-otp')
        .send({ email: testUser.email })
        .expect(401);

      expect(res.body.code).toBe('TWO_FACTOR_STEP_EXPIRED');
      expect(await prisma.twoFactorEmailOtp.count({ where: { usuario_id: testUser.id } })).toBe(0);
    });

    it('should respond 401 for a forged or expired pending token', async () => {
      const testUser = testData.users[0];
      await setEmailTwoFactorEnabled(testUser.id, true, testUser.id);

      const valido = TwoFactorPendingService.emitir(testUser.id);
      const adulterado = valido.slice(0, -2) + (valido.endsWith('AA') ? 'BB' : 'AA');
      await request(app)
        .post('/auth/2fa/request-email-otp')
        .send({ twoFactorToken: adulterado })
        .expect(401);

      const vencido = TwoFactorPendingService.emitir(testUser.id, -60);
      await request(app)
        .post('/auth/2fa/request-email-otp')
        .send({ twoFactorToken: vencido })
        .expect(401);

      expect(await prisma.twoFactorEmailOtp.count({ where: { usuario_id: testUser.id } })).toBe(0);
    });

    it('should refuse a user without email 2FA enabled and create no code', async () => {
      const testUser = testData.users[0];

      const res = await request(app)
        .post('/auth/2fa/request-email-otp')
        .send({ twoFactorToken: TwoFactorPendingService.emitir(testUser.id) })
        .expect(400);

      expect(res.body).toHaveProperty('error');

      const otpCount = await prisma.twoFactorEmailOtp.count({
        where: { usuario_id: testUser.id },
      });
      expect(otpCount).toBe(0);
    });

    it('should create a TwoFactorEmailOtp record when email 2FA is enabled', async () => {
      const testUser = testData.users[0];
      await setEmailTwoFactorEnabled(testUser.id, true, testUser.id);

      await request(app)
        .post('/auth/2fa/request-email-otp')
        .send({ twoFactorToken: TwoFactorPendingService.emitir(testUser.id) })
        .expect(200);

      const otp = await prisma.twoFactorEmailOtp.findFirst({
        where: { usuario_id: testUser.id, used_at: null },
        orderBy: { created_at: 'desc' },
      });
      expect(otp).not.toBeNull();
      expect(otp!.expires_at.getTime()).toBeGreaterThan(Date.now());
    });

    it('should invalidate previous OTPs when a new one is requested', async () => {
      const testUser = testData.users[0];
      await setEmailTwoFactorEnabled(testUser.id, true, testUser.id);
      const twoFactorToken = TwoFactorPendingService.emitir(testUser.id);

      await request(app)
        .post('/auth/2fa/request-email-otp')
        .send({ twoFactorToken })
        .expect(200);

      await request(app)
        .post('/auth/2fa/request-email-otp')
        .send({ twoFactorToken })
        .expect(200);

      const unusedCount = await prisma.twoFactorEmailOtp.count({
        where: { usuario_id: testUser.id, used_at: null },
      });
      expect(unusedCount).toBe(1);
    });

    it('should return 401 when the body is empty', async () => {
      await request(app)
        .post('/auth/2fa/request-email-otp')
        .send({})
        .expect(401);
    });

    // O token é base64url (tem `_` e `-`). O sanitizador de corpo tirava o `_`
    // e a assinatura deixava de conferir — o login com 2FA falhava para a
    // maioria dos tokens. Ele precisa chegar ao controller byte a byte.
    it('should accept a pending token carrying "_" and "-" (reaches the controller unchanged)', async () => {
      const testUser = testData.users[0];
      await setEmailTwoFactorEnabled(testUser.id, true, testUser.id);

      let twoFactorToken = TwoFactorPendingService.emitir(testUser.id);
      for (let i = 0; i < 500 && !(twoFactorToken.includes('_') && twoFactorToken.includes('-')); i++) {
        twoFactorToken = TwoFactorPendingService.emitir(testUser.id);
      }
      expect(twoFactorToken).toMatch(/_/);
      expect(twoFactorToken).toMatch(/-/);

      await request(app)
        .post('/auth/2fa/request-email-otp')
        .send({ twoFactorToken })
        .expect(200);
    });
  });

  describe('Audit Trail - Login Attempts', () => {
    it('should create login_attempt record on successful login', async () => {
      const testUser = testData.users[0];
      const plainPassword = 'TestPass123@';

      // Perform login
      await request(app)
        .post('/auth/login')
        .set('User-Agent', 'Test-Browser/1.0')
        .send({
          email: testUser.email,
          senha: plainPassword
        })
        .expect(200);

      // Check login_attempt was created
      const loginAttempts = await prisma.loginAttempt.findMany({
        where: { usuario_id: testUser.id },
        orderBy: { attempt_time: 'desc' }
      });

      expect(loginAttempts.length).toBeGreaterThan(0);
      expect(loginAttempts[0].success).toBe(true);
      expect(loginAttempts[0].email).toBe(testUser.email);
    });

    it('should create login_attempt record on failed login', async () => {
      const testUser = testData.users[0];

      // Perform failed login
      await request(app)
        .post('/auth/login')
        .set('User-Agent', 'Test-Browser/1.0')
        .send({
          email: testUser.email,
          senha: 'WrongPassword123@'
        })
        .expect(401);

      // Check login_attempt was created with failure
      const loginAttempts = await prisma.loginAttempt.findMany({
        where: { 
          usuario_id: testUser.id,
          success: false
        },
        orderBy: { attempt_time: 'desc' }
      });

      expect(loginAttempts.length).toBeGreaterThan(0);
      expect(loginAttempts[0].success).toBe(false);
      expect(loginAttempts[0].failure_reason).toBe('Invalid password');
    });

    it('should link login_attempt_id to sessao_detail on successful login', async () => {
      const testUser = testData.users[0];
      const plainPassword = 'TestPass123@';

      // Perform login with device info
      await request(app)
        .post('/auth/login')
        .set('x-device-info', TEST_DEVICE_INFO)
        .send({
          email: testUser.email,
          senha: plainPassword,
          deviceInfo: {
            user_agent: 'Mozilla/5.0 (Test)',
            fingerprint: 'test-fingerprint-login-audit'
          }
        })
        .expect(200);

      // Get the latest login attempt
      const loginAttempt = await prisma.loginAttempt.findFirst({
        where: { usuario_id: testUser.id, success: true },
        orderBy: { attempt_time: 'desc' }
      });

      expect(loginAttempt).not.toBeNull();

      // Get the session detail and verify login_attempt_id is linked
      const sessaoDetail = await prisma.sessaoDetail.findFirst({
        where: { 
          usuario_id: testUser.id,
          login_attempt_id: loginAttempt!.id
        }
      });

      expect(sessaoDetail).not.toBeNull();
      expect(sessaoDetail!.login_attempt_id).toBe(loginAttempt!.id);
    });
  });

  describe('Audit Trail - Logout', () => {
    it('should set logout_time in sessao_detail when logging out', async () => {
      const user = testData.users[0];
      
      // Create session with the canonical test device so the fingerprint matches
      // when the logout request arrives with TEST_DEVICE_INFO.
      const { sessionToken, sessionId } = await SecureSessionService.createSession(
        user.id,
        TestSetup.TEST_DEVICE
      );

      // Verify sessao_detail exists and save its id
      const sessaoDetailBefore = await prisma.sessaoDetail.findFirst({
        where: { sessao_id: sessionId }
      });
      expect(sessaoDetailBefore).not.toBeNull();
      expect(sessaoDetailBefore!.logout_time).toBeNull();

      // Perform logout (revokes session instead of deleting for audit trail)
      await request(app)
        .post('/auth/logout')
        .set('Authorization', `Bearer ${sessionToken}`)
        .set('x-device-info', TEST_DEVICE_INFO)
        .expect(200);

      // Verify sessao_detail has logout_time set
      const sessaoDetailAfter = await prisma.sessaoDetail.findFirst({
        where: { sessao_id: sessionId }
      });
      expect(sessaoDetailAfter).not.toBeNull();
      expect(sessaoDetailAfter!.logout_time).not.toBeNull();
      expect(sessaoDetailAfter!.revoked).toBe(true);
      expect(sessaoDetailAfter!.revoked_reason).toBe('user_logout');
      
      // Verify session is revoked, not deleted
      const sessaoAfter = await prisma.sessao.findUnique({
        where: { id: sessionId }
      });
      expect(sessaoAfter).not.toBeNull();
      expect(sessaoAfter!.revoked).toBe(true);
    });

    it('should set logout_time for all sessions on logout-all', async () => {
      const user = testData.users[0];
      
      // Create multiple sessions with the canonical test device so fingerprints match.
      const session1 = await SecureSessionService.createSession(user.id, TestSetup.TEST_DEVICE);
      const session2 = await SecureSessionService.createSession(user.id, TestSetup.TEST_DEVICE);

      // Verify sessao_details exist with null logout_time and save their ids
      const detailsBefore = await prisma.sessaoDetail.findMany({
        where: { 
          sessao_id: { in: [session1.sessionId, session2.sessionId] }
        }
      });
      expect(detailsBefore.length).toBe(2);
      expect(detailsBefore.every(d => d.logout_time === null)).toBe(true);

      const detailIds = detailsBefore.map(d => d.id);

      // Perform logout-all (revokes sessions instead of deleting for audit trail)
      await request(app)
        .post('/auth/logout-all')
        .set('Authorization', `Bearer ${session1.sessionToken}`)
        .set('x-device-info', TEST_DEVICE_INFO)
        .expect(200);

      // Verify logout_time is set for all session details
      const detailsAfter = await prisma.sessaoDetail.findMany({
        where: { sessao_id: { in: [session1.sessionId, session2.sessionId] } }
      });
      expect(detailsAfter.length).toBe(2);
      expect(detailsAfter.every(d => d.logout_time !== null)).toBe(true);
      expect(detailsAfter.every(d => d.revoked === true)).toBe(true);
      expect(detailsAfter.every(d => d.revoked_reason === 'user_logout_all')).toBe(true);
      
      // Verify sessions are revoked, not deleted
      const sessionsAfter = await prisma.sessao.findMany({
        where: { id: { in: [session1.sessionId, session2.sessionId] } }
      });
      expect(sessionsAfter.length).toBe(2);
      expect(sessionsAfter.every(s => s.revoked === true)).toBe(true);
    });
  });

  describe('Audit Trail - Device Detail', () => {
    it('should create device_detail record with login info', async () => {
      const testUser = testData.users[0];
      const plainPassword = 'TestPass123@';
      const uniqueUserAgent = `Mozilla/5.0 (Test Device Detail ${Date.now()})`;

      // Perform login with device info
      await request(app)
        .post('/auth/login')
        .send({
          email: testUser.email,
          senha: plainPassword,
          deviceInfo: {
            user_agent: uniqueUserAgent,
            device_type: 'desktop',
            screen_resolution: '1920x1080'
          }
        })
        .expect(200);

      // Find device_detail by the user agent we used (since fingerprint is auto-generated)
      const deviceDetail = await prisma.deviceDetail.findFirst({
        where: { user_agent: uniqueUserAgent },
        orderBy: { created_at: 'desc' }
      });

      expect(deviceDetail).not.toBeNull();
      expect(deviceDetail!.user_agent).toBe(uniqueUserAgent);
      expect(deviceDetail!.device_type).toBe('desktop');
    });

    it('should link device_detail to login_attempt', async () => {
      const testUser = testData.users[0];
      const plainPassword = 'TestPass123@';
      const uniqueUserAgent = `Mozilla/5.0 (Link Test ${Date.now()})`;

      // Perform login with device info
      await request(app)
        .post('/auth/login')
        .send({
          email: testUser.email,
          senha: plainPassword,
          deviceInfo: {
            user_agent: uniqueUserAgent
          }
        })
        .expect(200);

      // Get the latest login attempt for this user
      const loginAttempt = await prisma.loginAttempt.findFirst({
        where: { 
          usuario_id: testUser.id,
          success: true
        },
        orderBy: { attempt_time: 'desc' }
      });

      expect(loginAttempt).not.toBeNull();
      
      // Verify device_detail_id is linked
      expect(loginAttempt!.device_detail_id).not.toBeNull();

      // Verify the device detail exists and has correct info
      const deviceDetail = await prisma.deviceDetail.findUnique({
        where: { id: loginAttempt!.device_detail_id! }
      });

      expect(deviceDetail).not.toBeNull();
      expect(deviceDetail!.user_agent).toBe(uniqueUserAgent);
    });
  });
});

// ─── One-time password feature ────────────────────────────────────────────────

/** Create funcionalidade='seguranca' and acesso='gerenciar' (idempotent) and grant them to a user. */
async function makeAdmin(userId: string): Promise<void> {
  const [func, acesso] = await Promise.all([
    prisma.funcionalidade.upsert({
      where: { funcionalidade: 'seguranca' },
      update: {},
      create: { funcionalidade: 'seguranca' },
    }),
    prisma.acesso.upsert({
      where: { acesso: 'gerenciar' },
      update: {},
      create: { acesso: 'gerenciar' },
    }),
  ]);

  const existing = await prisma.usuarioFuncionalidadeAcesso.findFirst({
    where: { usuario_id: userId, funcionalidade_id: func.id, acesso_id: acesso.id, deleted_at: null },
  });
  if (!existing) {
    await prisma.usuarioFuncionalidadeAcesso.create({
      data: { usuario_id: userId, funcionalidade_id: func.id, acesso_id: acesso.id, granted_by: userId },
    });
  }
}

describe('One-time password feature', () => {
  let testData: any;
  let adminId: string;
  let targetId: string;
  let adminToken: string;

  beforeEach(async () => {
    await TestSetup.clearDatabase();
    testData = await TestSetup.seedTestData();

    adminId  = testData.users[0].id;
    targetId = testData.users[1].id;

    await makeAdmin(adminId);
    adminToken = await TestSetup.createTestSession(adminId);
  });

  afterEach(async () => {
    await TestSetup.clearDatabase();
  });

  // ── POST /admin/access/set-one-time-password ────────────────────────────────

  describe('POST /admin/access/set-one-time-password', () => {
    it('returns 403 when caller is not an admin', async () => {
      const nonAdminToken = await TestSetup.createTestSession(targetId);
      const res = await request(app)
        .post('/admin/access/set-one-time-password')
        .set('Authorization', `Bearer ${nonAdminToken}`)
        .set('x-device-info', TEST_DEVICE_INFO)
        .send({ targetUserId: targetId, reason: 'reset de teste' })
        .expect(403);

      expect(res.body).toHaveProperty('error');
    });

    it('returns 401 when unauthenticated', async () => {
      await request(app)
        .post('/admin/access/set-one-time-password')
        .send({ targetUserId: targetId, reason: 'reset de teste' })
        .expect(401);
    });

    it('returns 400 when targetUserId is missing', async () => {
      const res = await request(app)
        .post('/admin/access/set-one-time-password')
        .set('Authorization', `Bearer ${adminToken}`)
        .set('x-device-info', TEST_DEVICE_INFO)
        .send({})
        .expect(400);

      expect(res.body).toHaveProperty('error');
    });

    it('returns 400 when reason is missing (BE-04)', async () => {
      const res = await request(app)
        .post('/admin/access/set-one-time-password')
        .set('Authorization', `Bearer ${adminToken}`)
        .set('x-device-info', TEST_DEVICE_INFO)
        .send({ targetUserId: targetId })
        .expect(400);

      expect(res.body).toHaveProperty('error');
    });

    it('returns 404 for a non-existent targetUserId', async () => {
      const res = await request(app)
        .post('/admin/access/set-one-time-password')
        .set('Authorization', `Bearer ${adminToken}`)
        .set('x-device-info', TEST_DEVICE_INFO)
        .send({ targetUserId: '00000000-0000-0000-0000-000000000000', reason: 'reset de teste' })
        .expect(404);

      expect(res.body).toHaveProperty('error');
    });

    it('returns 200 with temporaryPassword for a valid target', async () => {
      const res = await request(app)
        .post('/admin/access/set-one-time-password')
        .set('Authorization', `Bearer ${adminToken}`)
        .set('x-device-info', TEST_DEVICE_INFO)
        .send({ targetUserId: targetId, reason: 'reset de teste' })
        .expect(200);

      expect(res.body).toHaveProperty('temporaryPassword');
      expect(typeof res.body.temporaryPassword).toBe('string');
      expect(res.body.temporaryPassword.length).toBeGreaterThanOrEqual(12);
    });

    it('stores the latest password with is_one_time = true and created_by = admin', async () => {
      const res = await request(app)
        .post('/admin/access/set-one-time-password')
        .set('Authorization', `Bearer ${adminToken}`)
        .set('x-device-info', TEST_DEVICE_INFO)
        .send({ targetUserId: targetId, reason: 'reset de teste' })
        .expect(200);

      const { temporaryPassword } = res.body;

      const latest = await prisma.usuarioPassword.findFirst({
        where: { usuario_id: targetId },
        orderBy: { created_at: 'desc' },
      });

      expect(latest).not.toBeNull();
      expect(latest!.is_one_time).toBe(true);
      expect(latest!.created_by).toBe(adminId);

      expect(await PasswordService.verifyPassword(temporaryPassword, latest!.senha_hash)).toBe(true);
    });
  });

  // ── POST /auth/login — requiresPasswordChange ───────────────────────────────

  describe('POST /auth/login — requiresPasswordChange flag', () => {
    it('returns requiresPasswordChange = false for a normal login', async () => {
      const res = await request(app)
        .post('/auth/login')
        .set('x-device-info', TEST_DEVICE_INFO)
        .send({ email: testData.users[0].email, senha: 'TestPass123@' })
        .expect(200);

      expect(res.body.requiresPasswordChange).toBe(false);
    });

    it('returns requiresPasswordChange = true when latest password is a one-time password', async () => {
      // Admin sets an OTP for the target user
      const otpRes = await request(app)
        .post('/admin/access/set-one-time-password')
        .set('Authorization', `Bearer ${adminToken}`)
        .set('x-device-info', TEST_DEVICE_INFO)
        .send({ targetUserId: targetId, reason: 'reset de teste' })
        .expect(200);

      const { temporaryPassword } = otpRes.body;

      const loginRes = await request(app)
        .post('/auth/login')
        .set('x-device-info', TEST_DEVICE_INFO)
        .send({ email: testData.users[1].email, senha: temporaryPassword })
        .expect(200);

      expect(loginRes.body.requiresPasswordChange).toBe(true);
      expect(loginRes.body.sessionToken).toBeDefined();
    });
  });

  // ── POST /auth/force-change-password ───────────────────────────────────────

  describe('POST /auth/force-change-password', () => {
    let targetToken: string;
    let temporaryPassword: string;

    beforeEach(async () => {
      // Admin sets an OTP for the target user
      const otpRes = await request(app)
        .post('/admin/access/set-one-time-password')
        .set('Authorization', `Bearer ${adminToken}`)
        .set('x-device-info', TEST_DEVICE_INFO)
        .send({ targetUserId: targetId, reason: 'reset de teste' })
        .expect(200);

      temporaryPassword = otpRes.body.temporaryPassword;

      // Target user logs in with the OTP and gets a session token
      const loginRes = await request(app)
        .post('/auth/login')
        .set('x-device-info', TEST_DEVICE_INFO)
        .send({ email: testData.users[1].email, senha: temporaryPassword })
        .expect(200);

      targetToken = loginRes.body.sessionToken;
    });

    it('returns 401 when unauthenticated', async () => {
      await request(app)
        .post('/auth/force-change-password')
        .send({ novaSenha: 'NewReal123@' })
        .expect(401);
    });

    it('returns 403 when current password is NOT a one-time password', async () => {
      // Admin's current password is a normal one, not OTP
      const res = await request(app)
        .post('/auth/force-change-password')
        .set('Authorization', `Bearer ${adminToken}`)
        .set('x-device-info', TEST_DEVICE_INFO)
        .send({ novaSenha: 'NewReal123@' })
        .expect(403);

      expect(res.body).toHaveProperty('error');
      expect(res.body.error).toMatch(/temporár/i);
    });

    it('returns 400 when novaSenha is missing', async () => {
      const res = await request(app)
        .post('/auth/force-change-password')
        .set('Authorization', `Bearer ${targetToken}`)
        .set('x-device-info', TEST_DEVICE_INFO)
        .send({})
        .expect(400);

      expect(res.body).toHaveProperty('error');
    });

    it('changes the password successfully and new record has is_one_time = false', async () => {
      const res = await request(app)
        .post('/auth/force-change-password')
        .set('Authorization', `Bearer ${targetToken}`)
        .set('x-device-info', TEST_DEVICE_INFO)
        .send({ novaSenha: 'NewReal123@' })
        .expect(200);

      expect(res.body).toHaveProperty('message', 'Senha alterada com sucesso');

      const latest = await prisma.usuarioPassword.findFirst({
        where: { usuario_id: targetId },
        orderBy: { created_at: 'desc' },
      });

      expect(latest).not.toBeNull();
      expect(latest!.is_one_time).toBe(false);
      expect(latest!.created_by).toBe(targetId);

      expect(await PasswordService.verifyPassword('NewReal123@', latest!.senha_hash)).toBe(true);
    });

    it('after force-change, login no longer returns requiresPasswordChange = true', async () => {
      await request(app)
        .post('/auth/force-change-password')
        .set('Authorization', `Bearer ${targetToken}`)
        .set('x-device-info', TEST_DEVICE_INFO)
        .send({ novaSenha: 'NewReal123@' })
        .expect(200);

      const loginRes = await request(app)
        .post('/auth/login')
        .set('x-device-info', TEST_DEVICE_INFO)
        .send({ email: testData.users[1].email, senha: 'NewReal123@' })
        .expect(200);

      expect(loginRes.body.requiresPasswordChange).toBe(false);
    });

    it('returns 400 when new password was recently used', async () => {
      // The OTP itself is in the history, but 'TestPass123@' is also there from seed
      // Use a clearly new password first, then try to reuse it
      await request(app)
        .post('/auth/force-change-password')
        .set('Authorization', `Bearer ${targetToken}`)
        .set('x-device-info', TEST_DEVICE_INFO)
        .send({ novaSenha: 'FirstNew123@' })
        .expect(200);

      // Log in again with new password to get a fresh session
      const loginRes = await request(app)
        .post('/auth/login')
        .set('x-device-info', TEST_DEVICE_INFO)
        .send({ email: testData.users[1].email, senha: 'FirstNew123@' })
        .expect(200);

      const staleToken = loginRes.body.sessionToken;

      // Set another OTP so force-change-password is allowed again
      const otpRes = await request(app)
        .post('/admin/access/set-one-time-password')
        .set('Authorization', `Bearer ${adminToken}`)
        .set('x-device-info', TEST_DEVICE_INFO)
        .send({ targetUserId: targetId, reason: 'reset de teste' })
        .expect(200);

      // A new temporary password ends the target's open sessions (BAI-4): the
      // session from before it no longer works, the user logs in with the OTP.
      await request(app)
        .post('/auth/force-change-password')
        .set('Authorization', `Bearer ${staleToken}`)
        .set('x-device-info', TEST_DEVICE_INFO)
        .send({ novaSenha: 'AnotherNew123@' })
        .expect(401);

      const otpLogin = await request(app)
        .post('/auth/login')
        .set('x-device-info', TEST_DEVICE_INFO)
        .send({ email: testData.users[1].email, senha: otpRes.body.temporaryPassword })
        .expect(200);
      const freshToken = otpLogin.body.sessionToken;

      // Try to reuse the recently-used password
      const reuseRes = await request(app)
        .post('/auth/force-change-password')
        .set('Authorization', `Bearer ${freshToken}`)
        .set('x-device-info', TEST_DEVICE_INFO)
        .send({ novaSenha: 'FirstNew123@' })
        .expect(400);

      expect(reuseRes.body.error).toMatch(/já foi utilizada/i);
    });
  });

  describe('GET /auth/security-info', () => {
    it('should not return revoked sessions in active sessions list', async () => {
      const userId: string = testData.users[0].id;
      
      // Create two sessions
      const token1 = await TestSetup.createTestSession(userId);
      const token2 = await TestSetup.createTestSession(userId);

      // Get security info with first token - should see 2 sessions
      const response1 = await request(app)
        .get('/auth/security-info')
        .set('Authorization', `Bearer ${token1}`)
        .set('x-device-info', TEST_DEVICE_INFO)
        .expect(200);

      expect(response1.body).toHaveProperty('sessions');
      expect(response1.body).toHaveProperty('total');
      expect(response1.body.sessions).toBeInstanceOf(Array);
      const initialSessionCount = response1.body.sessions.length;
      expect(initialSessionCount).toBeGreaterThanOrEqual(2);

      // Logout the first session
      await request(app)
        .post('/auth/logout')
        .set('Authorization', `Bearer ${token1}`)
        .set('x-device-info', TEST_DEVICE_INFO)
        .expect(200);

      // Get security info with second token - should only see 1 session (the logged out one should be excluded)
      const response2 = await request(app)
        .get('/auth/security-info')
        .set('Authorization', `Bearer ${token2}`)
        .set('x-device-info', TEST_DEVICE_INFO)
        .expect(200);

      expect(response2.body).toHaveProperty('sessions');
      expect(response2.body.sessions).toBeInstanceOf(Array);
      expect(response2.body.sessions.length).toBe(initialSessionCount - 1);
      expect(response2.body.total).toBe(initialSessionCount - 1);
      
      // Verify that the revoked session ID is not in the list
      const session1 = await prisma.sessao.findFirst({
        where: { usuario_id: userId, revoked: true }
      });
      expect(session1).not.toBeNull();
      
      const sessionIds = response2.body.sessions.map((s: any) => s.id);
      expect(sessionIds).not.toContain(session1!.id);
    });

    it('should return only new session when all previous sessions are revoked', async () => {
      const userId: string = testData.users[0].id;
      const token = await TestSetup.createTestSession(userId);

      // Logout from all devices
      await request(app)
        .post('/auth/logout-all')
        .set('Authorization', `Bearer ${token}`)
        .set('x-device-info', TEST_DEVICE_INFO)
        .expect(200);

      // Create a new session after logout-all
      const newToken = await TestSetup.createTestSession(userId);

      // Get security info - should only see the new session
      const response = await request(app)
        .get('/auth/security-info')
        .set('Authorization', `Bearer ${newToken}`)
        .set('x-device-info', TEST_DEVICE_INFO)
        .expect(200);

      expect(response.body).toHaveProperty('sessions');
      expect(response.body.sessions).toBeInstanceOf(Array);
      expect(response.body.sessions.length).toBe(1); // Only the new session
      expect(response.body.total).toBe(1);
    });
  });
});

