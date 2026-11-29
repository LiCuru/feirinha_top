// tests/setup.ts
import { prisma } from './testPrismaClient';
// Most test suites import their prisma from src/prismaClient, which Jest
// re-evaluates per test file (each gets its own VM context). Without an
// explicit per-suite disconnect for that instance the connections stay open
// long enough to exhaust Postgres' max_connections partway through the run.
// We disconnect BOTH here so every suite cleans up its own pool, regardless
// of which prisma it imported.
import { prisma as srcPrisma } from '../src/prismaClient';
import { afterAll, jest } from '@jest/globals';
import bcrypt from 'bcrypt';
import { SecureSessionService } from '../src/services/auth/sessionServiceSecure';
import { TermsService } from '../src/services/user/termsService';

// Object storage NUNCA sai para a rede nos testes. O .env.test tem chaves
// falsas de Spaces (SpacesService.isConfigured() === true), e o checkout
// agora arquiva o PNG do QR Pix no bucket privado (PixQrArquivoService) —
// sem este mock cada compra de teste faria uma chamada real ao endpoint da
// DigitalOcean com credenciais inválidas (NoSuchBucket; lenta e com retries
// em CI sem egress). Mock no nível do SDK, não do SpacesService, para o
// serviço rodar inteiro (keys, pastas, buckets) sem I/O — mesmo padrão de
// tests/images.test.ts, que sobrepõe com o mock próprio dele quando precisa
// inspecionar as chamadas.
jest.mock('@aws-sdk/client-s3', () => {
  class Cmd { input: any; constructor(input: any) { this.input = input; } }
  return {
    S3Client: class { async send(_cmd: any) { return { $metadata: { httpStatusCode: 200 } }; } },
    PutObjectCommand: Cmd,
    GetObjectCommand: Cmd,
    DeleteObjectCommand: Cmd,
    HeadObjectCommand: Cmd,
  };
});

// Compra em nome do grupo está desligada por padrão (2026-11-28, ver
// src/services/marketplace/recursos.ts). Os testes exercitam a função
// inteira, então rodam com ela ligada; o teste do desligamento troca o valor.
process.env.COMPRA_POR_GRUPO ??= 'true';

// Schema is applied by pretest.sh via banco_de_dados/criacao_das_tabelas.sql before
// any test run. No patching needed here.

export class TestSetup {
  /**
   * Delete ONLY test-owned users and all their cascading data.
   *
   * Test users are identified by email domain: @example.com or @test.com.
   * Real users (e.g. seed.* @feirinha.dev) are never touched.
   *
   * All child rows are deleted in FK-safe order before the usuario rows.
   */
  static async clearDatabase() {
    // Os usuários de fixture têm o MESMO id entre testes (upsert por e-mail):
    // um "em dia" guardado no cache de consentimento num teste vazaria para o
    // seguinte, que publica termos e espera 403.
    TermsService.invalidateConsentCache();
    try {
      const testUsers = await prisma.usuario.findMany({
        where: {
          OR: [
            { email: { endsWith: '@example.com' } },
            { email: { endsWith: '@test.com'    } },
          ],
        },
        select: { id: true },
      });
      if (testUsers.length === 0) return;

      const ids = testUsers.map(u => u.id);

      await prisma.$executeRaw`
        DELETE FROM user_activity_log WHERE usuario_id = ANY(${ids}::uuid[])
      `;
      await prisma.$executeRaw`
        DELETE FROM suspicious_activity_log
        WHERE sessao_id IN (
          SELECT id FROM sessao WHERE usuario_id = ANY(${ids}::uuid[])
        )
        OR login_attempt_id IN (
          SELECT id FROM login_attempt WHERE usuario_id = ANY(${ids}::uuid[])
        )
        OR two_factor_attempt_id IN (
          SELECT id FROM two_factor_attempt WHERE usuario_id = ANY(${ids}::uuid[])
        )
        OR password_reset_attempt_id IN (
          SELECT id FROM password_reset_attempt WHERE usuario_id = ANY(${ids}::uuid[])
        )
      `;
      await prisma.twoFactorRecovery.deleteMany({ where: { usuario_id: { in: ids } } });
      await prisma.twoFactorAttempt.deleteMany({ where: { usuario_id: { in: ids } } });
      await prisma.usuarioTwoFactorMobileEnabled.deleteMany({ where: { usuario_id: { in: ids } } });
      await prisma.usuarioTwoFactorMobileRequired.deleteMany({ where: { usuario_id: { in: ids } } });
      await prisma.usuarioTwoFactorEmailEnabled.deleteMany({ where: { usuario_id: { in: ids } } });
      await prisma.usuarioSocialProfile.deleteMany({ where: { usuario_id: { in: ids } } });
      await prisma.usuarioWhatsapp.deleteMany({ where: { usuario_id: { in: ids } } });
      await prisma.passwordResetAttempt.deleteMany({ where: { usuario_id: { in: ids } } });
      await prisma.passwordResetToken.deleteMany({ where: { usuario_id: { in: ids } } });
      await prisma.twoFactorEmailOtp.deleteMany({ where: { usuario_id: { in: ids } } });
      await prisma.usuarioForbiddenDevice.deleteMany({ where: { usuario_id: { in: ids } } });
      await prisma.usuarioLockout.deleteMany({ where: { usuario_id: { in: ids } } });
      // admin_action_log.admin_id is ON DELETE RESTRICT — clear audit rows for these users first
      await prisma.adminActionLog.deleteMany({ where: { admin_id: { in: ids } } });
      await prisma.sessaoDetail.deleteMany({ where: { usuario_id: { in: ids } } });
      await prisma.sessao.deleteMany({ where: { usuario_id: { in: ids } } });
      await prisma.loginAttempt.deleteMany({ where: { usuario_id: { in: ids } } });
      await prisma.$executeRaw`
        DELETE FROM imagem WHERE uploaded_by = ANY(${ids}::uuid[])
      `;
      await prisma.usuarioPassword.deleteMany({ where: { usuario_id: { in: ids } } });
      await prisma.usuarioTermosDeUso.deleteMany({ where: { usuario_id: { in: ids } } });
      await prisma.usuarioPoliticaDePrivacidade.deleteMany({ where: { usuario_id: { in: ids } } });
      // ON DELETE RESTRICT on termos/politica requires deleting docs before their creator
      await prisma.termosDeUso.deleteMany({ where: { created_by: { in: ids } } });
      await prisma.politicaDePrivacidade.deleteMany({ where: { created_by: { in: ids } } });
      await prisma.usuarioNome.deleteMany({ where: { usuario_id: { in: ids } } });
      // The remaining NO ACTION / RESTRICT FKs into usuario (everything else
      // cascades with the user row). produto_unidade was the one actually
      // pinning users in practice: a marketplace suite that dies mid-run
      // leaves its vocabulary rows behind, usuario.deleteMany throws, and —
      // when this failure was swallowed — every later suite's seedTestData
      // collided on username_slug (231 cascading failures, 2026-07-17).
      await prisma.produtoUnidade.deleteMany({ where: { created_by: { in: ids } } });
      await prisma.grupoSocialProfile.deleteMany({ where: { added_by: { in: ids } } });
      await prisma.grupoWhatsapp.deleteMany({ where: { added_by: { in: ids } } });
      await prisma.usuario.deleteMany({ where: { id: { in: ids } } });
    } catch (error: any) {
      // Log AND rethrow: a swallowed failure here leaves test users behind
      // and cascades unique-constraint collisions into every later suite —
      // one loud beforeAll failure beats hundreds of misleading ones.
      console.error('[TestSetup] clearDatabase (scoped) failed:', error.message);
      throw error;
    }
  }

  /**
   * Create (or reuse) one of the two shared fixture users. Upsert keyed on the
   * unique email so a leftover row from a crashed earlier suite is recycled
   * instead of colliding on the username_slug unique — collisions here used to
   * cascade a single leaked user into failures across every later suite.
   */
  private static async upsertFixtureUser(email: string, slug: string, nome: string, senhaHash: string) {
    const user = await prisma.usuario.upsert({
      where:  { email },
      update: { username_slug: slug, email_validado: true, banned: false },
      create: { email, username_slug: slug, email_validado: true, banned: false },
    });
    await prisma.usuarioPassword.deleteMany({ where: { usuario_id: user.id } });
    await prisma.usuarioPassword.create({
      data: { usuario_id: user.id, senha_hash: senhaHash, created_by: user.id },
    });
    await prisma.usuarioNome.deleteMany({ where: { usuario_id: user.id } });
    await prisma.usuarioNome.create({ data: { usuario_id: user.id, nome } });
    return user;
  }

  static async seedTestData() {
    const testPassword = 'TestPass123@';
    const hashedPassword = await bcrypt.hash(testPassword, 12);

    const testUser = await this.upsertFixtureUser('test@example.com', 'test-user', 'Test User', hashedPassword);
    const testUser2 = await this.upsertFixtureUser('test2@example.com', 'test-user-2', 'Test User 2', hashedPassword);

    const testUserWithName = {
      id: testUser.id,
      email: testUser.email,
      email_validado: testUser.email_validado,
      senha: hashedPassword,
      website: testUser.website,
      banned: testUser.banned,
      created_at: testUser.created_at,
      nome: 'Test User',
      username_slug: 'test-user',
    };

    const testUser2WithName = {
      id: testUser2.id,
      email: testUser2.email,
      email_validado: testUser2.email_validado,
      senha: hashedPassword,
      website: testUser2.website,
      banned: testUser2.banned,
      created_at: testUser2.created_at,
      nome: 'Test User 2',
      username_slug: 'test-user-2',
    };

    const returnValue: any = {};
    returnValue.usuario = testUserWithName;
    returnValue.usuario2 = testUser2WithName;
    returnValue.users = [testUserWithName, testUser2WithName];
    returnValue.posts = [];

    return returnValue;
  }

  static readonly TEST_DEVICE = {
    ip: '127.0.0.1',
    userAgent: 'Test Agent',
    deviceType: 'test',
    screenResolution: '1920x1080',
    screenColorDepth: 24,
    pixelRatio: 1,
  };

  static async createTestSession(userId: string) {
    const { sessionToken } = await SecureSessionService.createSession(userId, this.TEST_DEVICE);
    return sessionToken;
  }
}

afterAll(async () => {
  // Disconnect BOTH prisma instances so the pool is freed before the next
  // test file's VM context creates its own.
  await Promise.allSettled([
    prisma.$disconnect(),
    srcPrisma.$disconnect(),
  ]);
}, 30000);

process.on('SIGTERM', async () => {
  await prisma.$disconnect();
  process.exit(0);
});

process.on('SIGINT', async () => {
  await prisma.$disconnect();
  process.exit(0);
});
