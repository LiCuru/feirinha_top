#!/usr/bin/env ts-node
/**
 * grant-mensalidades.ts
 *
 * Grants the 'mensalidades / gerenciar' privilege to an existing user by
 * email, making them the OPERADORA of the mensalidades (D93): the
 * /mensalidades administration tab in the frontend and the
 * `/auth/plataforma/mensalidades*` endpoints (comprovante queue, price table,
 * cortesia). Same flow as `grant-mensalidades.ts`, different funcionalidade.
 * Since 2026-11-23 this replaces `financeiro / gerenciar` in the platform
 * grupo as what makes someone the operadora.
 *
 * Usage (from API/ directory):
 *   npx ts-node scripts/grant-mensalidades.ts <email>               # uses .env.test (default)
 *   npx ts-node scripts/grant-mensalidades.ts <email> --env prod    # uses .env
 *   DATABASE_URL="postgresql://..." npx ts-node scripts/grant-mensalidades.ts <email>
 *
 * Safe to re-run — does nothing if the grant already exists.
 */

import * as dotenv from 'dotenv';
import * as path from 'path';

if (!process.env.DATABASE_URL) {
  const envFlag = process.argv.includes('--env')
    ? process.argv[process.argv.indexOf('--env') + 1]
    : null;

  const envFile = envFlag === 'prod' ? '.env' : '.env.test';
  dotenv.config({ path: path.resolve(__dirname, '..', envFile) });
  console.log(`[grant-mensalidades] Loaded ${envFile}`);
} else {
  console.log('[grant-mensalidades] Using DATABASE_URL from environment');
}

import { prisma } from '../src/prismaClient';

const email = process.argv.find((arg, i) => i >= 2 && !arg.startsWith('--') && process.argv[i - 1] !== '--env');

async function main() {
  if (!email) {
    console.error('\n❌  No email provided.\n    Usage: npx ts-node scripts/grant-mensalidades.ts <email>\n');
    process.exit(1);
  }

  // 1. Resolve funcionalidade and acesso rows
  const [funcRow, acessoRow] = await Promise.all([
    prisma.funcionalidade.findUnique({ where: { funcionalidade: 'mensalidades' } }),
    prisma.acesso.findUnique({ where: { acesso: 'gerenciar' } }),
  ]);

  if (!funcRow || !acessoRow) {
    console.error(
      '\n❌  Seed rows not found.\n' +
      '    Run the SEED section at the bottom of criacao_das_tabelas.sql first:\n' +
      '      psql $DATABASE_URL -f banco_de_dados/criacao_das_tabelas.sql\n' +
      "    (or insert manually:  INSERT INTO funcionalidade (funcionalidade)" +
      " VALUES ('mensalidades') ON CONFLICT DO NOTHING;)\n"
    );
    process.exit(1);
  }

  // 2. Find the user
  const user = await prisma.usuario.findUnique({ where: { email } });

  if (!user) {
    console.error(`\n❌  No user found with email: ${email}\n`);
    process.exit(1);
  }

  console.log(`[grant-mensalidades] Found user: ${user.id} (${email})`);

  // 3. Grant mensalidades / gerenciar if no active grant exists
  const existingGrant = await prisma.usuarioFuncionalidadeAcesso.findFirst({
    where: {
      usuario_id:        user.id,
      funcionalidade_id: funcRow.id,
      acesso_id:         acessoRow.id,
      deleted_at:        null,
    },
  });

  if (existingGrant) {
    console.log('[grant-mensalidades] mensalidades/gerenciar grant already active — nothing to do');
  } else {
    await prisma.usuarioFuncionalidadeAcesso.create({
      data: {
        usuario_id:        user.id,
        funcionalidade_id: funcRow.id,
        acesso_id:         acessoRow.id,
        granted_by:        user.id,
      },
    });
    console.log('[grant-mensalidades] mensalidades/gerenciar grant created');
  }

  const nameRow = await prisma.usuarioNome.findFirst({
    where: { usuario_id: user.id },
    orderBy: { timestamp: 'desc' },
  });

  console.log('\n✅  Mensalidades grant ready:');
  console.log(`    id    : ${user.id}`);
  console.log(`    name  : ${nameRow?.nome ?? '(no name set)'}`);
  console.log(`    email : ${email}`);
  console.log(`    grant : mensalidades / gerenciar\n`);
}

main()
  .catch(err => {
    console.error('[grant-mensalidades] Fatal error:', err);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
