#!/usr/bin/env ts-node
/**
 * grant-revisor-botanico.ts
 *
 * Grants the 'revisor_botanico / gerenciar' privilege to an existing user by
 * email, making them eligible to confirm or un-confirm crowdsourced botanical
 * contributions (Phase 4 of CROWDSOURCING_BOTANICAL_DATA_STRATEGY.md). Mirrors
 * `grant-admin.ts` / `grant-moderacao.ts` — same flow, different funcionalidade.
 *
 * Intended recipients (per the strategy doc's onboarding plan):
 *   - Agricultural extension agents (EMATER state offices)
 *   - University extension professors (UFV, UFRRJ, ESALQ, UNESP, etc.)
 *   - EMBRAPA-affiliated researchers
 *   - Agroecology cooperative representatives
 *
 * Onboarding is one-on-one, not by public call-for-reviewers. Each reviewer
 * confirmation surfaces as a badge on the contribution; non-confirmed entries
 * still display normally.
 *
 * Usage (from API/ directory):
 *   npx ts-node scripts/grant-revisor-botanico.ts <email>               # uses .env.test (default)
 *   npx ts-node scripts/grant-revisor-botanico.ts <email> --env prod    # uses .env
 *   DATABASE_URL="postgresql://..." npx ts-node scripts/grant-revisor-botanico.ts <email>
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
  console.log(`[grant-revisor-botanico] Loaded ${envFile}`);
} else {
  console.log('[grant-revisor-botanico] Using DATABASE_URL from environment');
}

import { prisma } from '../src/prismaClient';

const email = process.argv.find((arg, i) => i >= 2 && !arg.startsWith('--') && process.argv[i - 1] !== '--env');

async function main() {
  if (!email) {
    console.error('\n❌  No email provided.\n    Usage: npx ts-node scripts/grant-revisor-botanico.ts <email>\n');
    process.exit(1);
  }

  const [funcRow, acessoRow] = await Promise.all([
    prisma.funcionalidade.findUnique({ where: { funcionalidade: 'revisor_botanico' } }),
    prisma.acesso.findUnique({ where: { acesso: 'gerenciar' } }),
  ]);

  if (!funcRow || !acessoRow) {
    console.error(
      '\n❌  Seed rows not found.\n' +
      '    Run the SEED section at the bottom of criacao_das_tabelas.sql first,\n' +
      "    or insert manually:  INSERT INTO funcionalidade (funcionalidade)\n" +
      "                         VALUES ('revisor_botanico') ON CONFLICT DO NOTHING;\n"
    );
    process.exit(1);
  }

  const user = await prisma.usuario.findUnique({ where: { email } });

  if (!user) {
    console.error(`\n❌  No user found with email: ${email}\n`);
    process.exit(1);
  }

  console.log(`[grant-revisor-botanico] Found user: ${user.id} (${email})`);

  const existingGrant = await prisma.usuarioFuncionalidadeAcesso.findFirst({
    where: {
      usuario_id:        user.id,
      funcionalidade_id: funcRow.id,
      acesso_id:         acessoRow.id,
      deleted_at:        null,
    },
  });

  if (existingGrant) {
    console.log('[grant-revisor-botanico] revisor_botanico/gerenciar grant already active — nothing to do');
  } else {
    await prisma.usuarioFuncionalidadeAcesso.create({
      data: {
        usuario_id:        user.id,
        funcionalidade_id: funcRow.id,
        acesso_id:         acessoRow.id,
        granted_by:        user.id,
      },
    });
    console.log('[grant-revisor-botanico] revisor_botanico/gerenciar grant created');
  }

  const nameRow = await prisma.usuarioNome.findFirst({
    where: { usuario_id: user.id },
    orderBy: { timestamp: 'desc' },
  });

  console.log('\n✅  Revisor botânico grant ready:');
  console.log(`    id    : ${user.id}`);
  console.log(`    name  : ${nameRow?.nome ?? '(no name set)'}`);
  console.log(`    email : ${email}`);
  console.log(`    grant : revisor_botanico / gerenciar\n`);
}

main()
  .catch(err => {
    console.error('[grant-revisor-botanico] Fatal error:', err);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
