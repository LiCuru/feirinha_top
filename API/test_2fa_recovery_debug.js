const request = require('supertest');
const { app } = require('./tests/test-app');
const { prisma } = require('./tests/testPrismaClient');
const speakeasy = require('speakeasy');

async function test() {
  try {
    // Clean database
    await prisma.twoFactorAttempt.deleteMany();
    await prisma.twoFactorRecovery.deleteMany();
    await prisma.passwordResetToken.deleteMany();
    await prisma.sessao.deleteMany();
    await prisma.password.deleteMany();
    await prisma.usuario.deleteMany();
    
    // Create test user
    const userResp = await request(app)
      .post('/register')
      .send({
        email: 'test@example.com',
        senha: 'TestPass123@',
        username: 'testuser',
        username_slug: 'testuser',
        full_name: 'Test User'
      });
    
    console.log('User created:', userResp.status);
    
    // Login
    const loginResp = await request(app)
      .post('/auth/login')
      .send({
        email: 'test@example.com',
        senha: 'TestPass123@'
      });
    
    console.log('Login:', loginResp.status);
    const sessionToken = loginResp.body.sessionToken;
    const userId = loginResp.body.user.id;
    
    // Setup 2FA
    const setupResp = await request(app)
      .post('/auth/2fa/setup')
      .set('Authorization', `Bearer ${sessionToken}`);
    
    console.log('2FA Setup:', setupResp.status);
    const secret = setupResp.body.secret;
    
    // Verify and enable 2FA
    const token = speakeasy.totp({
      secret: secret,
      encoding: 'base32'
    });
    
    const verifyResp = await request(app)
      .post('/auth/2fa/verify-setup')
      .set('Authorization', `Bearer ${sessionToken}`)
      .send({ token });
    
    console.log('2FA Enabled:', verifyResp.status);
    
    // Request recovery
    const recoveryReqResp = await request(app)
      .post('/auth/2fa/request-recovery')
      .send({ email: 'test@example.com' });
    
    console.log('Recovery requested:', recoveryReqResp.status);
    console.log('Recovery message:', recoveryReqResp.body.message);
    
    // Check what was created
    const resetToken = await prisma.passwordResetToken.findFirst({
      where: { usuario_id: userId },
      orderBy: { expires_at: 'desc' }
    });
    
    console.log('Reset token found:', !!resetToken);
    if (resetToken) {
      console.log('Token:', resetToken.token);
      console.log('Expires:', resetToken.expires_at);
    }
    
    const recovery = await prisma.twoFactorRecovery.findFirst({
      where: { usuario_id: userId },
      orderBy: { created_at: 'desc' }
    });
    
    console.log('Recovery record found:', !!recovery);
    
    // Try to verify recovery
    if (resetToken) {
      const verifyRecovResp = await request(app)
        .post('/auth/2fa/verify-recovery')
        .send({
          senha: 'TestPass123@',
          token: resetToken.token
        });
      
      console.log('Verify recovery:', verifyRecovResp.status);
      console.log('Response:', verifyRecovResp.body);
    }
    
  } catch (error) {
    console.error('Error:', error);
  } finally {
    await prisma.$disconnect();
    process.exit(0);
  }
}

test();
