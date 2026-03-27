// tests/setup.ts
import { prisma } from './testPrismaClient';
import { beforeAll, afterAll } from '@jest/globals';
import bcrypt from 'bcrypt';
import { SecureSessionService } from '../src/services/sessionServiceSecure';

// We previously attempted to run `prisma db push --force-reset` from here, but that
// relied on the CLI reading .env (pointing at the docker host) and failed. Instead
// of a destructive reset, we perform a surgical schema check to ensure the one
// missing piece (the `updated_at` column on `sessao`) exists. This avoids wiping
// data unnecessarily and removes the dependency on the Prisma CLI inside tests.

async function ensureSchema() {
  try {
    // Add the column if it does not exist. Provide a DEFAULT so NOT NULL passes.
    await prisma.$executeRawUnsafe(
      'ALTER TABLE "sessao" ADD COLUMN IF NOT EXISTS "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP'
    );
    // Ensure any existing rows (if the column was just added without default applied retroactively) have a value.
    await prisma.$executeRawUnsafe(
      'UPDATE "sessao" SET "updated_at" = NOW() WHERE "updated_at" IS NULL'
    );
    // eslint-disable-next-line no-console
    console.log('[tests/setup] ensureSchema: verified/added sessao.updated_at');
  } catch (err) {
    // eslint-disable-next-line no-console
    console.error('[tests/setup] ensureSchema failed (non-fatal):', err);
  }

  try {
    // Ensure usuario.email_validado exists with default false
    await prisma.$executeRawUnsafe(
      'ALTER TABLE "usuario" ADD COLUMN IF NOT EXISTS "email_validado" BOOLEAN NOT NULL DEFAULT FALSE'
    );
    console.log('[tests/setup] ensureSchema: verified/added usuario.email_validado');
  } catch (err) {
    console.error('[tests/setup] ensureSchema (email_validado) failed (non-fatal):', err);
  }

  try {
    // Ensure usuario.role exists with default 'user' (if still needed for legacy code)
    await prisma.$executeRawUnsafe(
      'ALTER TABLE "usuario" ADD COLUMN IF NOT EXISTS "role" VARCHAR(20) NOT NULL DEFAULT \'user\''
    );
    console.log('[tests/setup] ensureSchema: verified/added usuario.role');
  } catch (err) {
    console.error('[tests/setup] ensureSchema (role) failed (non-fatal):', err);
  }

  // login_attempt.usuario_id must be nullable to record attempts for unknown emails
  try {
    await prisma.$executeRawUnsafe(
      'ALTER TABLE "login_attempt" ALTER COLUMN "usuario_id" DROP NOT NULL'
    );
    console.log('[tests/setup] ensureSchema: made login_attempt.usuario_id nullable');
  } catch {
    // Already nullable — ignore
  }

  // New revocation columns on sessao
  const sessaoColumns: [string, string][] = [
    ['revoked_reason', 'VARCHAR(100)'],
  ];
  for (const [col, type] of sessaoColumns) {
    try {
      await prisma.$executeRawUnsafe(
        `ALTER TABLE "sessao" ADD COLUMN IF NOT EXISTS "${col}" ${type}`
      );
      console.log(`[tests/setup] ensureSchema: verified/added sessao.${col}`);
    } catch (err) {
      console.error(`[tests/setup] ensureSchema (sessao.${col}) failed (non-fatal):`, err);
    }
  }

  // New revocation columns on sessao_detail
  const sessaoDetailColumns: [string, string][] = [
    ['revoked',              'BOOLEAN DEFAULT FALSE'],
    ['revoked_by',           'UUID'],
    ['revoked_at',           'TIMESTAMP(3)'],
    ['revoked_reason',       'VARCHAR(100)'],
    ['suspicious_device_id', 'UUID'],
  ];
  for (const [col, type] of sessaoDetailColumns) {
    try {
      await prisma.$executeRawUnsafe(
        `ALTER TABLE "sessao_detail" ADD COLUMN IF NOT EXISTS "${col}" ${type}`
      );
      console.log(`[tests/setup] ensureSchema: verified/added sessao_detail.${col}`);
    } catch (err) {
      console.error(`[tests/setup] ensureSchema (sessao_detail.${col}) failed (non-fatal):`, err);
    }
  }

  // The original SQL used attempt_time; the Prisma model uses attempted_at — rename if needed.
  try {
    await prisma.$executeRawUnsafe(
      'ALTER TABLE "password_reset_attempt" RENAME COLUMN "attempt_time" TO "attempted_at"'
    );
    console.log('[tests/setup] ensureSchema: renamed password_reset_attempt.attempt_time → attempted_at');
  } catch {
    // Column already renamed or doesn't exist — ignore
  }

  // The original SQL had usuario_id NOT NULL, but we need it nullable to record
  // attempts for unknown emails (no user found).
  try {
    await prisma.$executeRawUnsafe(
      'ALTER TABLE "password_reset_attempt" ALTER COLUMN "usuario_id" DROP NOT NULL'
    );
    console.log('[tests/setup] ensureSchema: made password_reset_attempt.usuario_id nullable');
  } catch {
    // Already nullable — ignore
  }

  // Ensure all expected columns exist on password_reset_attempt
  const passwordResetAttemptColumns: [string, string][] = [
    ['email',                         "VARCHAR(100) NOT NULL DEFAULT ''"],
    ['ip_address',                    'VARCHAR(45)'],
    ['failure_reason',                'VARCHAR(255)'],
    ['attempted_at',                  'TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP'],
    ['device_detail_asking_id',       'UUID'],
    ['device_detail_confirmation_id', 'UUID'],
  ];
  for (const [col, type] of passwordResetAttemptColumns) {
    try {
      await prisma.$executeRawUnsafe(
        `ALTER TABLE "password_reset_attempt" ADD COLUMN IF NOT EXISTS "${col}" ${type}`
      );
      console.log(`[tests/setup] ensureSchema: verified/added password_reset_attempt.${col}`);
    } catch (err) {
      console.error(`[tests/setup] ensureSchema (password_reset_attempt.${col}) failed (non-fatal):`, err);
    }
  }

  // NOTE: cooperativa table no longer exists in the new schema
  // Removed cooperativa schema checks

  // CEP table is created by prisma db push, no need to create it manually
  // Manual creation can cause UUID casting issues with foreign keys
}

// Test database setup and cleanup utilities
export class TestSetup {
  // Note: Tables are now created by `prisma db push` instead of raw SQL
  // This ensures schema consistency and avoids duplicate constraints
  
  static async clearDatabase() {
    try {
      // Use raw SQL with TRUNCATE CASCADE to handle FK constraints properly
      // This is more reliable than deleteMany for clearing test data
      await prisma.$executeRawUnsafe(`
        DO $$ 
        DECLARE
          tables_to_truncate TEXT[] := ARRAY[
            'sessao_detail', 'sessao', 'device_detail',
            'usuario_password', 'password_reset_token',
            'usuario_nome', 'imagem',
            'post_imagem', 'post_descricao', 'post_nome', 'post_preco', 'post',
            'post_unidade',
            'grupo_nome', 'grupo_descricao', 'grupo',
            'produto_nome', 'produto_imagem', 'produto',
            'produto_tipo', 'especie',
            'usuario'
          ];
          tbl TEXT;
        BEGIN
          FOREACH tbl IN ARRAY tables_to_truncate
          LOOP
            BEGIN
              EXECUTE format('TRUNCATE TABLE %I CASCADE', tbl);
            EXCEPTION WHEN undefined_table THEN
              -- Table doesn't exist, skip it
            END;
          END LOOP;
        END $$;
      `);
    } catch (error: any) {
      // Fallback to deleteMany if raw SQL fails
      console.error('TRUNCATE failed, falling back to deleteMany:', error.message);
      try {
        const clearOperations = [
          () => prisma.sessaoDetail.deleteMany().catch(() => {}),
          () => prisma.sessao.deleteMany().catch(() => {}),
          () => prisma.deviceDetail.deleteMany().catch(() => {}),
          () => prisma.usuarioPassword.deleteMany().catch(() => {}),
          () => prisma.passwordResetToken.deleteMany().catch(() => {}),
          () => prisma.usuarioNome.deleteMany().catch(() => {}),
          () => prisma.imagem.deleteMany().catch(() => {}),
          () => prisma.postImagem.deleteMany().catch(() => {}),
          () => prisma.postDescricao.deleteMany().catch(() => {}),
          () => prisma.postNome.deleteMany().catch(() => {}),
          () => prisma.postPreco.deleteMany().catch(() => {}),
          () => prisma.post.deleteMany().catch(() => {}),
          () => prisma.postUnidade.deleteMany().catch(() => {}),
          () => prisma.grupoNome.deleteMany().catch(() => {}),
          () => prisma.grupoDescricao.deleteMany().catch(() => {}),
          () => prisma.grupo.deleteMany().catch(() => {}),
          () => prisma.produtoNome.deleteMany().catch(() => {}),
          () => prisma.produtoImagem.deleteMany().catch(() => {}),
          () => prisma.produto.deleteMany().catch(() => {}),
          () => prisma.produtoTipo.deleteMany().catch(() => {}),
          () => prisma.especie.deleteMany().catch(() => {}),
          () => prisma.usuario.deleteMany().catch(() => {}),
        ];
        for (const op of clearOperations) {
          await op();
        }
      } catch (fallbackError) {
        console.error('Fallback cleanup also failed:', fallbackError);
      }
    }
  }

  static async seedTestData() {
    // Hash a known password for testing
    const testPassword = 'TestPass123@';
    const hashedPassword = await bcrypt.hash(testPassword, 12);
    
    // Create test users directly (not in transaction to avoid UUID casting issues)
    const testUser = await prisma.usuario.create({
      data: {
        email: 'test@example.com',
        username_slug: 'test-user',
        email_validado: true,
        banned: false
      }
    });
    
    // Create password entry in UsuarioPassword table (latest by timestamp is used)
    await prisma.usuarioPassword.create({
      data: {
        usuario_id: testUser.id,
        senha_hash: hashedPassword,
        created_by: testUser.id,
      }
    });
    
    // Create name entry in temporal table
    await prisma.usuarioNome.create({
      data: {
        usuario_id: testUser.id,
        nome: 'Test User'
      }
    });

    // Create second test user directly (not in transaction)
    const testUser2 = await prisma.usuario.create({
      data: {
        email: 'test2@example.com',
        username_slug: 'test-user-2',
        email_validado: true,
        banned: false
      }
    });
    
    // Create password entry for test user 2 (latest by timestamp is used)
    await prisma.usuarioPassword.create({
      data: {
        usuario_id: testUser2.id,
        senha_hash: hashedPassword,
        created_by: testUser2.id,
      }
    });
    
    // Create name entry in temporal table for second user
    await prisma.usuarioNome.create({
      data: {
        usuario_id: testUser2.id,
        nome: 'Test User 2'
      }
    });

    // Create user objects with names for testing (with senha for backward compatibility)
    // Note: API now returns actual nome from usuario_nome temporal table
    const testUserWithName = {
      id: testUser.id,
      email: testUser.email,
      email_validado: testUser.email_validado,
      senha: hashedPassword, // For backward compatibility with existing tests
      whatsapp: testUser.whatsapp,
      website: testUser.website,
      social_profile_1: testUser.social_profile_1,
      social_profile_2: testUser.social_profile_2,
      social_profile_3: testUser.social_profile_3,
      social_profile_4: testUser.social_profile_4,
      banned: testUser.banned,
      created_at: testUser.created_at,
      nome: 'Test User', // Actual name from usuario_nome table
      username_slug: 'test-user'
    };
    
    const testUser2WithName = {
      id: testUser2.id,
      email: testUser2.email,
      email_validado: testUser2.email_validado,
      senha: hashedPassword, // For backward compatibility with existing tests
      whatsapp: testUser2.whatsapp,
      website: testUser2.website,
      social_profile_1: testUser2.social_profile_1,
      social_profile_2: testUser2.social_profile_2,
      social_profile_3: testUser2.social_profile_3,
      social_profile_4: testUser2.social_profile_4,
      banned: testUser2.banned,
      created_at: testUser2.created_at,
      nome: 'Test User 2', // Actual name from usuario_nome table
      username_slug: 'test-user-2'
    };

    // Note: Post-related test data creation removed as posts feature is being redone

    // Return with explicit usuario and usuario2 keys
    const returnValue: any = {};
    returnValue.usuario = testUserWithName;
    returnValue.usuario2 = testUser2WithName;
    returnValue.users = [testUserWithName, testUser2WithName];
    returnValue.posts = []; // Empty for now, posts feature being redone
    
    return returnValue;
  }

  // Device info that exactly matches TEST_DEVICE_INFO in auth.test.ts so that
  // fingerprint validation passes when tests send the x-device-info header.
  static readonly TEST_DEVICE = {
    ip: '127.0.0.1',
    userAgent: 'Test Agent',
    deviceType: 'test',
    screenResolution: '1920x1080',
    screenColorDepth: 24,
    pixelRatio: 1,
  };

  static async createTestSession(userId: string) {
    // Use SecureSessionService to create properly hashed session (Argon2id)
    const { sessionToken } = await SecureSessionService.createSession(userId, this.TEST_DEVICE);
    return sessionToken;
  }
}

// Global test setup and teardown - only handle the overall lifecycle
beforeAll(async () => {
  await ensureSchema();
  // Tables are created by prisma db push, no need for createTables()
  // Clean database before starting all tests
  await TestSetup.clearDatabase();
}, 30000); // 30 second timeout

afterAll(async () => {
  // Clean database and disconnect after all tests
  try {
    await TestSetup.clearDatabase();
  } catch (error) {
    console.error('Error in afterAll cleanup:', error);
  } finally {
    await prisma.$disconnect();
  }
}, 30000); // 30 second timeout

// Handle process cleanup
process.on('SIGTERM', async () => {
  await prisma.$disconnect();
  process.exit(0);
});

process.on('SIGINT', async () => {
  await prisma.$disconnect();
  process.exit(0);
});
