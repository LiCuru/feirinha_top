#!/usr/bin/env ts-node
/**
 * create-admin.ts
 *
 * Creates (or re-uses) the bootstrap admin account and ensures it holds the
 * 'seguranca / gerenciar' grant that requireAdmin checks.
 *
 * Usage (from API/ directory):
 *   npx ts-node scripts/create-admin.ts               # uses .env.test (default)
 *   npx ts-node scripts/create-admin.ts --env prod    # uses .env
 *   DATABASE_URL="postgresql://..." npx ts-node scripts/create-admin.ts  # explicit URL
 *
 * Safe to re-run — all steps are idempotent:
 *   • usuario row: upserted by email
 *   • usuario_nome row: created only when absent
 *   • usuario_password row: created only when absent
 *   • grant row: created only when no active grant already exists
 */

import * as dotenv from 'dotenv';
import * as path from 'path';

// DATABASE_URL already in environment (e.g. set by caller) takes priority over any file.
if (!process.env.DATABASE_URL) {
  const envFlag = process.argv.includes('--env')
    ? process.argv[process.argv.indexOf('--env') + 1]
    : null;

  const envFile = envFlag === 'prod' ? '.env' : '.env.test';
  dotenv.config({ path: path.resolve(__dirname, '..', envFile) });
  console.log(`[create-admin] Loaded ${envFile}`);
} else {
  console.log('[create-admin] Using DATABASE_URL from environment');
}

import { prisma }          from '../src/prismaClient';
import { PasswordService } from '../src/services/auth/passwordService';

// ─── Admin account details ────────────────────────────────────────────────────

// Tudo por variável de ambiente (2026-11-02): nunca nome, e-mail ou senha
// reais num arquivo versionado. Ex.: ADMIN_EMAIL=... ADMIN_PASS=... npx ts-node scripts/create-admin.ts
const ADMIN_NAME  = process.env.ADMIN_NAME  ?? 'Administração';
const ADMIN_EMAIL = process.env.ADMIN_EMAIL ?? 'admin@example.com';
const ADMIN_PASS  = process.env.ADMIN_PASS;
if (!ADMIN_PASS) {
  console.error('[create-admin] Defina ADMIN_PASS (e, se quiser, ADMIN_EMAIL e ADMIN_NAME) no ambiente.');
  process.exit(1);
}

// ─── Main ─────────────────────────────────────────────────────────────────────

async function main() {
  // 1. Resolve funcionalidade and acesso rows — fail early if seed is missing
  const [funcRow, acessoRow] = await Promise.all([
    prisma.funcionalidade.findUnique({ where: { funcionalidade: 'seguranca' } }),
    prisma.acesso.findUnique({ where: { acesso: 'gerenciar' } }),
  ]);

  if (!funcRow || !acessoRow) {
    console.error(
      '\n❌  Seed rows not found.\n' +
      '    Run the SEED section at the bottom of criacao_das_tabelas.sql first:\n' +
      '      psql $DATABASE_URL -f banco_de_dados/criacao_das_tabelas.sql\n' +
      '    (or execute only the INSERT blocks manually)\n'
    );
    process.exit(1);
  }

  // 2. Upsert the usuario row
  let user = await prisma.usuario.findUnique({
    where: { email: ADMIN_EMAIL },
    select: { id: true, email_validado: true },
  });

  if (user) {
    console.log(`[create-admin] Usuario already exists: ${user.id}`);
    if (!user.email_validado) {
      await prisma.usuario.update({
        where: { id: user.id },
        data: { email_validado: true },
      });
      console.log('[create-admin] Email marked as verified');
    } else {
      console.log('[create-admin] Email already verified — skipping');
    }
  } else {
    user = await prisma.usuario.create({
      data: {
        email: ADMIN_EMAIL,
        email_validado: true,
      },
    });
    console.log(`[create-admin] Created usuario: ${user.id}`);
  }

  // 3. Add the name if there is no entry yet
  const existingName = await prisma.usuarioNome.findFirst({
    where: { usuario_id: user.id },
    orderBy: { timestamp: 'desc' },
  });

  if (existingName) {
    console.log(`[create-admin] Name already set: "${existingName.nome}"`);
  } else {
    await prisma.usuarioNome.create({
      data: { usuario_id: user.id, nome: ADMIN_NAME },
    });
    console.log(`[create-admin] Name set: "${ADMIN_NAME}"`);
  }

  // 4. Create password record only when no password exists yet
  const existingPassword = await PasswordService.getLatestPassword(user.id);

  if (existingPassword) {
    console.log('[create-admin] Password already set — skipping (use the change-password flow to update it)');
  } else {
    await PasswordService.createPassword(user.id, ADMIN_PASS);
    console.log('[create-admin] Password created');
  }

  // 5. Grant seguranca / gerenciar if no active grant exists yet
  const existingGrant = await prisma.usuarioFuncionalidadeAcesso.findFirst({
    where: {
      usuario_id: user.id,
      funcionalidade_id: funcRow.id,
      acesso_id: acessoRow.id,
      deleted_at: null,
    },
  });

  if (existingGrant) {
    console.log('[create-admin] seguranca/gerenciar grant already active — skipping');
  } else {
    await prisma.usuarioFuncionalidadeAcesso.create({
      data: {
        usuario_id:        user.id,
        funcionalidade_id: funcRow.id,
        acesso_id:         acessoRow.id,
        granted_by:        user.id,   // self-bootstrap
      },
    });
    console.log('[create-admin] seguranca/gerenciar grant created');
  }

  console.log('\n✅  Admin account ready:');
  console.log(`    id    : ${user.id}`);
  console.log(`    name  : ${ADMIN_NAME}`);
  console.log(`    email : ${ADMIN_EMAIL}`);
  console.log(`    grant : seguranca / gerenciar\n`);
}

main()
  .catch(err => {
    console.error('[create-admin] Fatal error:', err);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
