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
      // Try to delete tables that exist, ignore errors for tables that don't exist
      const clearOperations = [
        () => prisma.usuarioNome.deleteMany().catch(() => {}),
        () => prisma.imagem.deleteMany().catch(() => {}),
        () => prisma.passwordResetToken.deleteMany().catch(() => {}),
        () => prisma.sessao.deleteMany().catch(() => {}),
        // Clear post tables (in reverse order of dependencies)
        () => prisma.postImagem.deleteMany().catch(() => {}),
        () => prisma.postDescricao.deleteMany().catch(() => {}),
        () => prisma.postNome.deleteMany().catch(() => {}),
        () => prisma.postPrecoFinal.deleteMany().catch(() => {}),
        () => prisma.postPrecoProdutor.deleteMany().catch(() => {}),
        () => prisma.post.deleteMany().catch(() => {}),
        // Clear grupo tables
        () => prisma.grupoNome.deleteMany().catch(() => {}),
        () => prisma.grupoDescricao.deleteMany().catch(() => {}),
        () => prisma.grupo.deleteMany().catch(() => {}),
        // Clear produto tables
        () => prisma.produtoNome.deleteMany().catch(() => {}),
        () => prisma.produtoImagem.deleteMany().catch(() => {}),
        () => prisma.produto.deleteMany().catch(() => {}),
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
        email_validado: true,
        banned: false
      }
    });
    
    // Create password entry in UsuarioPassword table
    const testUserPassword = await prisma.usuarioPassword.create({
      data: {
        usuario_id: testUser.id,
        senha_hash: hashedPassword
      }
    });

    // Link password to user
    await prisma.usuario.update({
      where: { id: testUser.id },
      data: { password_id: testUserPassword.id }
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
        email_validado: true,
        banned: false
      }
    });
    
    // Create password entry for test user 2
    const testUser2Password = await prisma.usuarioPassword.create({
      data: {
        usuario_id: testUser2.id,
        senha_hash: hashedPassword
      }
    });

    // Link password to user 2
    await prisma.usuario.update({
      where: { id: testUser2.id },
      data: { password_id: testUser2Password.id }
    });
    
    // Create name entry in temporal table for second user
    await prisma.usuarioNome.create({
      data: {
        usuario_id: testUser2.id,
        nome: 'Test User 2'
      }
    });

    // Create right-wing flagged user for filtering tests
    const rightWingUser = await prisma.usuario.create({
      data: {
        email: 'rightwing@example.com',
        email_validado: true,
        banned: false
      }
    });

    // Create password entry for right wing user
    const rightWingUserPassword = await prisma.usuarioPassword.create({
      data: {
        usuario_id: rightWingUser.id,
        senha_hash: hashedPassword
      }
    });

    // Link password to right wing user
    await prisma.usuario.update({
      where: { id: rightWingUser.id },
      data: { password_id: rightWingUserPassword.id }
    });

    await prisma.usuarioNome.create({
      data: {
        usuario_id: rightWingUser.id,
        nome: 'User Direita'
      }
    });

    // Create user objects with names for testing (with senha for backward compatibility)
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
      nome: 'Test User'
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
      nome: 'Test User 2'
    };

    const rightWingUserWithName = {
      id: rightWingUser.id,
      email: rightWingUser.email,
      email_validado: rightWingUser.email_validado,
      senha: hashedPassword, // For backward compatibility with existing tests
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

    // Create product-related data for Posts
    // Create ProdutoTipo
    const produtoTipo = await prisma.produtoTipo.create({
      data: {
        tipo: 'Vegetal',
        modified_by: testUser.id,
        modification_type: 'CREATE'
      }
    });

    // Create Produto
    const produto = await prisma.produto.create({
      data: {
        usuario_produtor_id: testUser.id,
        tipo_id: produtoTipo.id,
        modified_by: testUser.id
      }
    });

    // Create ProdutoNome
    await prisma.produtoNome.create({
      data: {
        produto_id: produto.id,
        nome: 'Tomate Orgânico',
        modified_by: testUser.id
      }
    });

    // Create PostUnidade
    const postUnidade = await prisma.postUnidade.create({
      data: {
        unidade: 'kg'
      }
    });

    // Create base post with new schema
    const basePost = await prisma.post.create({
      data: {
        produto_id: produto.id,
        unidade_id: postUnidade.id,
        usuario_vendedor_id: testUser.id,
        quantidade: 100,
        modified_by: testUser.id,
        modification_type: 'CREATE'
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

    await prisma.postPrecoFinal.create({
      data: {
        post_id: basePost.id,
        preco: 10.0,
        modified_by: testUser.id
      }
    });

    await prisma.postPrecoProdutor.create({
      data: {
        post_id: basePost.id,
        preco: 8.0,
        modified_by: testUser.id
      }
    });

    // Create produto for right wing user
    const produtoRightWing = await prisma.produto.create({
      data: {
        usuario_produtor_id: rightWingUser.id,
        tipo_id: produtoTipo.id,
        modified_by: rightWingUser.id
      }
    });

    await prisma.produtoNome.create({
      data: {
        produto_id: produtoRightWing.id,
        nome: 'Produto Direita',
        modified_by: rightWingUser.id
      }
    });

    const rightWingPost = await prisma.post.create({
      data: {
        produto_id: produtoRightWing.id,
        unidade_id: postUnidade.id,
        usuario_vendedor_id: rightWingUser.id,
        quantidade: 50,
        modified_by: rightWingUser.id,
        modification_type: 'CREATE'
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

    await prisma.postPrecoFinal.create({
      data: {
        post_id: rightWingPost.id,
        preco: 777.0,
        modified_by: rightWingUser.id
      }
    });

    await prisma.postPrecoProdutor.create({
      data: {
        post_id: rightWingPost.id,
        preco: 700.0,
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
    returnValue.produto = produto;
    returnValue.produtoTipo = produtoTipo;
    returnValue.postUnidade = postUnidade;
    
    return returnValue;
  }

  static async createTestSession(userId: string) {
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
