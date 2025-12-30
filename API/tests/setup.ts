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
    // Ensure usuario.role exists with default 'user'
    await prisma.$executeRawUnsafe(
      'ALTER TABLE "usuario" ADD COLUMN IF NOT EXISTS "role" VARCHAR(20) NOT NULL DEFAULT \'user\''
    );
    console.log('[tests/setup] ensureSchema: verified/added usuario.role');
  } catch (err) {
    console.error('[tests/setup] ensureSchema (role) failed (non-fatal):', err);
  }

  try {
    // Ensure cooperativa.created_by exists
    await prisma.$executeRawUnsafe(
      'ALTER TABLE "cooperativa" ADD COLUMN IF NOT EXISTS "created_by" INT'
    );
    await prisma.$executeRawUnsafe(
      'ALTER TABLE "cooperativa" ADD COLUMN IF NOT EXISTS "created_at" TIMESTAMP(3) DEFAULT CURRENT_TIMESTAMP'
    );
    console.log('[tests/setup] ensureSchema: verified/added cooperativa.created_by and created_at');
  } catch (err) {
    console.error('[tests/setup] ensureSchema (cooperativa) failed (non-fatal):', err);
  }

  // CEP table is created by prisma db push, no need to create it manually
  // Manual creation can cause UUID casting issues with foreign keys
}

// Test database setup and cleanup utilities
export class TestSetup {
  // Note: Tables are now created by `prisma db push` instead of raw SQL
  // This ensures schema consistency and avoids duplicate constraints
  
  static async clearDatabase() {
    try {
      // Try to delete tables that exist, ignore errors for tables that don't exist
      const clearOperations = [
        () => prisma.cep.deleteMany().catch(() => {}), // Ignore errors
        () => prisma.usuarioNome.deleteMany().catch(() => {}), // Add usuario_nome table
        () => prisma.imagem.deleteMany().catch(() => {}),
        () => prisma.passwordResetToken.deleteMany().catch(() => {}),
        () => prisma.passwordHistory.deleteMany().catch(() => {}),
  () => prisma.mute.deleteMany().catch(() => {}),
  () => prisma.block.deleteMany().catch(() => {}),
  () => prisma.follow.deleteMany().catch(() => {}),
        () => prisma.sessao.deleteMany().catch(() => {}),
        // Clear post tables (in reverse order of dependencies)
        () => prisma.postImagem.deleteMany().catch(() => {}),
        () => prisma.postDescricao.deleteMany().catch(() => {}),
        () => prisma.postPreco.deleteMany().catch(() => {}),
        () => prisma.postNome.deleteMany().catch(() => {}),
        () => prisma.post.deleteMany().catch(() => {}),
        // Clear cooperativa temporal tables
        () => prisma.cooperativaImagem.deleteMany().catch(() => {}),
        () => prisma.cooperativaDescricao.deleteMany().catch(() => {}),
        () => prisma.cooperativaNome.deleteMany().catch(() => {}),
        // Clear cooperativa and grupo membership tables
        () => prisma.cooperativaUsuario.deleteMany().catch(() => {}),
        () => prisma.grupoUsuario.deleteMany().catch(() => {}),
        () => prisma.cooperativa.deleteMany().catch(() => {}),
        () => prisma.grupo.deleteMany().catch(() => {}),
        // Clear users last
        () => prisma.usuario.deleteMany().catch(() => {}),
      ];

      // Execute clear operations sequentially to avoid deadlocks between related tables
      for (const op of clearOperations) {
        await op();
      }
    } catch (error: any) {
      console.error('Error clearing database:', error);
      // For debugging purposes, still continue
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
        senha: hashedPassword,
        email_validado: true,
        banned: false
      }
    });
    
    // Create name entry in temporal table
    await prisma.usuarioNome.create({
      data: {
        usuario_id: testUser.id,
        nome: 'Test User'
      }
    });
    
    // Initialize password history for test user
    await prisma.passwordHistory.create({
      data: {
        usuario_id: testUser.id,
        senha_hash: hashedPassword
      }
    });

    // Create second test user directly (not in transaction)
    const testUser2 = await prisma.usuario.create({
      data: {
        email: 'test2@example.com',
        senha: hashedPassword,
        email_validado: true,
        banned: false
      }
    });
    
    // Create name entry in temporal table for second user
    await prisma.usuarioNome.create({
      data: {
        usuario_id: testUser2.id,
        nome: 'Test User 2'
      }
    });
    
    // Initialize password history for test user 2
    await prisma.passwordHistory.create({
      data: {
        usuario_id: testUser2.id,
        senha_hash: hashedPassword
      }
    });

    // Create right-wing flagged user for filtering tests
    const rightWingUser = await prisma.usuario.create({
      data: {
        email: 'rightwing@example.com',
        senha: hashedPassword,
        email_validado: true,
        banned: false
      }
    });

    await prisma.usuarioNome.create({
      data: {
        usuario_id: rightWingUser.id,
        nome: 'User Direita'
      }
    });

    await prisma.passwordHistory.create({
      data: {
        usuario_id: rightWingUser.id,
        senha_hash: hashedPassword
      }
    });

    // Create user objects with names for testing
    const testUserWithName = {
      id: testUser.id,
      email: testUser.email,
      email_validado: testUser.email_validado,
      senha: testUser.senha,
      whatsapp: testUser.whatsapp,
      website: testUser.website,
      social_profile_1: testUser.social_profile_1,
      social_profile_2: testUser.social_profile_2,
      social_profile_3: testUser.social_profile_3,
      social_profile_4: testUser.social_profile_4,
      banned: testUser.banned,
      created_at: testUser.created_at,
      nome: 'Test User'
    };
    
    const testUser2WithName = {
      id: testUser2.id,
      email: testUser2.email,
      email_validado: testUser2.email_validado,
      senha: testUser2.senha,
      whatsapp: testUser2.whatsapp,
      website: testUser2.website,
      social_profile_1: testUser2.social_profile_1,
      social_profile_2: testUser2.social_profile_2,
      social_profile_3: testUser2.social_profile_3,
      social_profile_4: testUser2.social_profile_4,
      banned: testUser2.banned,
      created_at: testUser2.created_at,
      nome: 'Test User 2'
    };

    const rightWingUserWithName = {
      id: rightWingUser.id,
      email: rightWingUser.email,
      email_validado: rightWingUser.email_validado,
      senha: rightWingUser.senha,
      whatsapp: rightWingUser.whatsapp,
      website: rightWingUser.website,
      social_profile_1: rightWingUser.social_profile_1,
      social_profile_2: rightWingUser.social_profile_2,
      social_profile_3: rightWingUser.social_profile_3,
      social_profile_4: rightWingUser.social_profile_4,
      banned: rightWingUser.banned,
      created_at: rightWingUser.created_at,
      nome: 'Right Wing User'
    };

    const basePost = await prisma.post.create({
      data: {
        usuario_id: testUser.id,
        created_by: testUser.id,
        tipo: 'anuncio',
        cooperativa_id: null,
        grupo_id: null,
        banned: false
      }
    });

    await prisma.postNome.create({
      data: {
        post_id: basePost.id,
        nome: 'Produto Teste',
        modified_by: testUser.id
      }
    });

    await prisma.postDescricao.create({
      data: {
        post_id: basePost.id,
        descricao: 'Descrição de teste',
        modified_by: testUser.id
      }
    });

    await prisma.postPreco.create({
      data: {
        post_id: basePost.id,
        preco: 10.0,
        modified_by: testUser.id
      }
    });

    const rightWingPost = await prisma.post.create({
      data: {
        usuario_id: rightWingUser.id,
        created_by: rightWingUser.id,
        tipo: 'anuncio',
        cooperativa_id: null,
        grupo_id: null,
        banned: false
      }
    });

    await prisma.postNome.create({
      data: {
        post_id: rightWingPost.id,
        nome: 'Produto Direita',
        modified_by: rightWingUser.id
      }
    });

    await prisma.postDescricao.create({
      data: {
        post_id: rightWingPost.id,
        descricao: 'Descrição direitista',
        modified_by: rightWingUser.id
      }
    });

    await prisma.postPreco.create({
      data: {
        post_id: rightWingPost.id,
        preco: 777.0,
        modified_by: rightWingUser.id
      }
    });

    // Return with explicit usuario and usuario2 keys
    const returnValue: any = {};
    returnValue.usuario = testUserWithName;
    returnValue.usuario2 = testUser2WithName;
    returnValue.users = [testUserWithName, testUser2WithName];
    returnValue.rightWingUser = rightWingUserWithName;
    returnValue.posts = [basePost, rightWingPost];
    returnValue.rightWingPost = rightWingPost;
    
    return returnValue;
  }

  static async createTestSession(userId: number) {
    // Use SecureSessionService to create properly hashed session
    const { sessionToken } = await SecureSessionService.createSession(userId);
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
