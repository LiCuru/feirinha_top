// tests/setup.ts
import { prisma } from './testPrismaClient';
import { beforeAll, afterAll } from '@jest/globals';
import bcrypt from 'bcrypt';
import { SecureSessionService } from '../src/services/auth/sessionServiceSecure';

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

  // Ensure usuario_password.is_one_time exists (one-time/temporary password flag)
  try {
    await prisma.$executeRawUnsafe(
      'ALTER TABLE "usuario_password" ADD COLUMN IF NOT EXISTS "is_one_time" BOOLEAN NOT NULL DEFAULT FALSE'
    );
    console.log('[tests/setup] ensureSchema: verified/added usuario_password.is_one_time');
  } catch (err) {
    console.error('[tests/setup] ensureSchema (usuario_password.is_one_time) failed (non-fatal):', err);
  }

  // Ensure usuario_password.created_by exists (non-nullable, defaults to owner for legacy rows)
  try {
    // Add the column as nullable first, populate existing rows, then add a default
    await prisma.$executeRawUnsafe(
      'ALTER TABLE "usuario_password" ADD COLUMN IF NOT EXISTS "created_by" UUID'
    );
    await prisma.$executeRawUnsafe(
      'UPDATE "usuario_password" SET "created_by" = "usuario_id" WHERE "created_by" IS NULL'
    );
    console.log('[tests/setup] ensureSchema: verified/added usuario_password.created_by');
  } catch (err) {
    console.error('[tests/setup] ensureSchema (usuario_password.created_by) failed (non-fatal):', err);
  }

  // two_factor_attempt.method column
  try {
    await prisma.$executeRawUnsafe(`ALTER TABLE "two_factor_attempt" ADD COLUMN IF NOT EXISTS "method" VARCHAR(20)`);
    console.log('[tests/setup] ensureSchema: verified/added two_factor_attempt.method');
  } catch (err) {
    console.error('[tests/setup] ensureSchema (two_factor_attempt.method) failed (non-fatal):', err);
  }

  // New table: two_factor_email_otp
  try {
    await prisma.$executeRawUnsafe(`
      CREATE TABLE IF NOT EXISTS "two_factor_email_otp" (
        "id"         UUID         NOT NULL DEFAULT gen_random_uuid(),
        "usuario_id" UUID         NOT NULL,
        "code_hash"  VARCHAR(255) NOT NULL,
        "expires_at" TIMESTAMP(3) NOT NULL,
        "used_at"    TIMESTAMP(3),
        "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
        CONSTRAINT "two_factor_email_otp_pkey" PRIMARY KEY ("id")
      )
    `);
    console.log('[tests/setup] ensureSchema: created/verified two_factor_email_otp');
  } catch (err) {
    console.error('[tests/setup] ensureSchema (two_factor_email_otp) failed (non-fatal):', err);
  }

  // Drop legacy globally_forbidden columns from device_detail if they still exist
  for (const col of ['globally_forbidden', 'globally_forbidden_by', 'blacklisted', 'blacklisted_by']) {
    try {
      await prisma.$executeRawUnsafe(`ALTER TABLE "device_detail" DROP COLUMN IF EXISTS "${col}"`);
    } catch {
      // non-fatal
    }
  }
  console.log('[tests/setup] ensureSchema: dropped legacy globally_forbidden cols from device_detail (if any)');

  // New table: forbidden_device (global device blacklist history)
  try {
    await prisma.$executeRawUnsafe(`
      CREATE TABLE IF NOT EXISTS "forbidden_device" (
        "id"               UUID         NOT NULL DEFAULT gen_random_uuid(),
        "device_detail_id" UUID         NOT NULL,
        "timestamp"        TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
        "forbidden_by"     UUID,
        "unforbidden"      BOOLEAN      NOT NULL DEFAULT FALSE,
        "unforbidden_at"   TIMESTAMP(3),
        "unforbidden_by"   UUID,
        CONSTRAINT "forbidden_device_pkey" PRIMARY KEY ("id")
      )
    `);
    console.log('[tests/setup] ensureSchema: created/verified forbidden_device');
  } catch (err) {
    console.error('[tests/setup] ensureSchema (forbidden_device) failed (non-fatal):', err);
  }

  // New columns on usuario_lockout (locked_by, unlocked_at, unlocked_by)
  for (const col of [
    'ALTER TABLE "usuario_lockout" ADD COLUMN IF NOT EXISTS "locked_by" UUID',
    'ALTER TABLE "usuario_lockout" ADD COLUMN IF NOT EXISTS "unlocked_at" TIMESTAMP(3)',
    'ALTER TABLE "usuario_lockout" ADD COLUMN IF NOT EXISTS "unlocked_by" UUID',
  ]) {
    try {
      await prisma.$executeRawUnsafe(col);
    } catch (err) {
      console.error('[tests/setup] ensureSchema (usuario_lockout) failed (non-fatal):', err);
    }
  }
  console.log('[tests/setup] ensureSchema: verified/added usuario_lockout.locked_by + unlocked_at + unlocked_by');

  // Rename usuario_blacklisted_device → usuario_forbidden_device (if needed) and add/rename columns
  try {
    await prisma.$executeRawUnsafe(`
      DO $$ BEGIN
        IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'usuario_blacklisted_device') THEN
          ALTER TABLE "usuario_blacklisted_device" RENAME TO "usuario_forbidden_device";
        END IF;
      END $$;
    `);
    console.log('[tests/setup] ensureSchema: renamed table usuario_blacklisted_device → usuario_forbidden_device (if existed)');
  } catch (err) {
    console.error('[tests/setup] ensureSchema (rename blacklisted_device table) failed (non-fatal):', err);
  }
  // Create the table if it doesn't exist yet
  try {
    await prisma.$executeRawUnsafe(`
      CREATE TABLE IF NOT EXISTS "usuario_forbidden_device" (
        "id"               UUID         NOT NULL DEFAULT gen_random_uuid(),
        "usuario_id"       UUID         NOT NULL,
        "device_detail_id" UUID         NOT NULL,
        "timestamp"        TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
        "forbidden_by"     UUID,
        "unforbidden"      BOOLEAN      NOT NULL DEFAULT FALSE,
        "unforbidden_at"   TIMESTAMP(3),
        "unforbidden_by"   UUID,
        CONSTRAINT "usuario_forbidden_device_pkey" PRIMARY KEY ("id")
      )
    `);
    console.log('[tests/setup] ensureSchema: created/verified usuario_forbidden_device');
  } catch (err) {
    console.error('[tests/setup] ensureSchema (usuario_forbidden_device create) failed (non-fatal):', err);
  }
  // Rename old columns if they still have old names
  for (const [oldCol, newCol] of [
    ['blacklisted_by', 'forbidden_by'],
    ['unblacklisted',  'unforbidden'],
    ['unblacklisted_at', 'unforbidden_at'],
    ['unblacklisted_by', 'unforbidden_by'],
  ] as [string, string][]) {
    try {
      await prisma.$executeRawUnsafe(`
        DO $$ BEGIN
          IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='usuario_forbidden_device' AND column_name='${oldCol}') THEN
            ALTER TABLE "usuario_forbidden_device" RENAME COLUMN "${oldCol}" TO "${newCol}";
          END IF;
        END $$;
      `);
    } catch (err) {
      console.error(`[tests/setup] ensureSchema (rename ${oldCol}) failed (non-fatal):`, err);
    }
  }
  // Add any missing columns
  for (const [col, type] of [
    ['forbidden_by',   'UUID'],
    ['unforbidden',    'BOOLEAN NOT NULL DEFAULT FALSE'],
    ['unforbidden_at', 'TIMESTAMP(3)'],
    ['unforbidden_by', 'UUID'],
  ] as [string, string][]) {
    try {
      await prisma.$executeRawUnsafe(`ALTER TABLE "usuario_forbidden_device" ADD COLUMN IF NOT EXISTS "${col}" ${type}`);
    } catch (err) {
      console.error(`[tests/setup] ensureSchema (usuario_forbidden_device.${col}) failed (non-fatal):`, err);
    }
  }
  console.log('[tests/setup] ensureSchema: verified/added usuario_forbidden_device columns');

  // New table: usuario_trusted_device
  try {
    await prisma.$executeRawUnsafe(`
      CREATE TABLE IF NOT EXISTS "usuario_trusted_device" (
        "id"               UUID        NOT NULL DEFAULT gen_random_uuid(),
        "usuario_id"       UUID        NOT NULL,
        "device_detail_id" UUID        NOT NULL,
        "timestamp"        TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
        "trusted"          BOOLEAN     NOT NULL DEFAULT TRUE,
        "trusted_by"       UUID,
        CONSTRAINT "pk_usuario_trusted_device" PRIMARY KEY ("id")
      )
    `);
    console.log('[tests/setup] ensureSchema: verified/created usuario_trusted_device');
  } catch (err) {
    console.error('[tests/setup] ensureSchema (usuario_trusted_device) failed (non-fatal):', err);
  }

  // Add untrusted_at / untrusted_by to usuario_trusted_device if missing
  try {
    await prisma.$executeRawUnsafe(`ALTER TABLE "usuario_trusted_device" ADD COLUMN IF NOT EXISTS "untrusted_at" TIMESTAMP(3)`);
    await prisma.$executeRawUnsafe(`ALTER TABLE "usuario_trusted_device" ADD COLUMN IF NOT EXISTS "untrusted_by" UUID`);
    console.log('[tests/setup] ensureSchema: verified/added untrusted columns to usuario_trusted_device');
  } catch (err) {
    console.error('[tests/setup] ensureSchema (usuario_trusted_device untrusted cols) failed (non-fatal):', err);
  }

  // two_factor_used_backup_codes column on usuario
  try {
    await prisma.$executeRawUnsafe(`ALTER TABLE "usuario" ADD COLUMN IF NOT EXISTS "two_factor_used_backup_codes" TEXT`);
    console.log('[tests/setup] ensureSchema: verified/added usuario.two_factor_used_backup_codes');
  } catch (err) {
    console.error('[tests/setup] ensureSchema (usuario two_factor_used_backup_codes) failed (non-fatal):', err);
  }

  // Widen two_factor_attempt.attempt_type to VARCHAR(30) to fit 'regenerate_backup_codes' (22 chars)
  try {
    await prisma.$executeRawUnsafe(`ALTER TABLE "two_factor_attempt" ALTER COLUMN "attempt_type" TYPE VARCHAR(30)`);
    console.log('[tests/setup] ensureSchema: widened two_factor_attempt.attempt_type to VARCHAR(30)');
  } catch (err) {
    console.error('[tests/setup] ensureSchema (two_factor_attempt.attempt_type VARCHAR(30)) failed (non-fatal):', err);
  }

  // Drop legacy two_factor_enabled / two_factor_required boolean columns from usuario
  for (const col of ['two_factor_enabled', 'two_factor_required']) {
    try {
      await prisma.$executeRawUnsafe(`ALTER TABLE "usuario" DROP COLUMN IF EXISTS "${col}"`);
      console.log(`[tests/setup] ensureSchema: dropped usuario.${col}`);
    } catch (err) {
      console.error(`[tests/setup] ensureSchema (drop usuario.${col}) failed (non-fatal):`, err);
    }
  }

  // Rename legacy tables if they still exist under the old names
  for (const [oldName, newName] of [
    ['usuario_two_factor_enabled',  'usuario_two_factor_mobile_enabled'],
    ['usuario_two_factor_required', 'usuario_two_factor_mobile_required'],
  ]) {
    try {
      await prisma.$executeRawUnsafe(`
        DO $$ BEGIN
          IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = '${oldName}')
          AND NOT EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = '${newName}') THEN
            ALTER TABLE "${oldName}" RENAME TO "${newName}";
          END IF;
        END $$;
      `);
    } catch { /* non-fatal */ }
  }

  // Create mobile 2FA tables
  for (const [tableName, valueCol, pk] of [
    ['usuario_two_factor_mobile_enabled',  'enabled BOOLEAN NOT NULL',  'pk_utfme'],
    ['usuario_two_factor_mobile_required', 'required BOOLEAN NOT NULL', 'pk_utfmr'],
    ['usuario_two_factor_email_enabled',   'enabled BOOLEAN NOT NULL',  'pk_utfee'],
  ] as [string, string, string][]) {
    try {
      await prisma.$executeRawUnsafe(`
        CREATE TABLE IF NOT EXISTS "${tableName}" (
          "id"           UUID         NOT NULL DEFAULT gen_random_uuid(),
          "usuario_id"   UUID         NOT NULL,
          ${valueCol},
          "activated_by" UUID,
          "activated_at" TIMESTAMP(3),
          "cancelled_by" UUID,
          "cancelled_at" TIMESTAMP(3),
          CONSTRAINT "${pk}" PRIMARY KEY ("id"),
          CONSTRAINT "${pk}_usuario_id" FOREIGN KEY ("usuario_id") REFERENCES "usuario"("id") ON DELETE CASCADE
        )
      `);
      // If the table was just renamed from the old schema it still has modified_by/modified_at;
      // add the new columns if missing and leave the old ones (they are harmless).
      await prisma.$executeRawUnsafe(`ALTER TABLE "${tableName}" ADD COLUMN IF NOT EXISTS "activated_by" UUID`);
      await prisma.$executeRawUnsafe(`ALTER TABLE "${tableName}" ADD COLUMN IF NOT EXISTS "activated_at" TIMESTAMP(3)`);
      await prisma.$executeRawUnsafe(`ALTER TABLE "${tableName}" ADD COLUMN IF NOT EXISTS "cancelled_by" UUID`);
      await prisma.$executeRawUnsafe(`ALTER TABLE "${tableName}" ADD COLUMN IF NOT EXISTS "cancelled_at" TIMESTAMP(3)`);
      console.log(`[tests/setup] ensureSchema: verified/created ${tableName}`);
    } catch (err) {
      console.error(`[tests/setup] ensureSchema (${tableName}) failed (non-fatal):`, err);
    }
  }

  // sessao_ip_log — per-session timestamped IP change history
  try {
    await prisma.$executeRawUnsafe(`
      CREATE TABLE IF NOT EXISTS "sessao_ip_log" (
        "id"          UUID         NOT NULL DEFAULT gen_random_uuid(),
        "sessao_id"   UUID         NOT NULL,
        "ip_address"  VARCHAR(45)  NOT NULL,
        "recorded_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
        CONSTRAINT "pk_sessao_ip_log" PRIMARY KEY ("id"),
        CONSTRAINT "fk_sessao_ip_log_sessao_id"
          FOREIGN KEY ("sessao_id") REFERENCES "sessao"("id") ON DELETE CASCADE
      )
    `);
    console.log('[tests/setup] ensureSchema: verified/created sessao_ip_log');
  } catch (err) {
    console.error('[tests/setup] ensureSchema (sessao_ip_log) failed (non-fatal):', err);
  }

  // Drop legacy social_profile_* and whatsapp columns from usuario
  for (const col of ['social_profile_1', 'social_profile_2', 'social_profile_3', 'social_profile_4', 'whatsapp']) {
    try {
      await prisma.$executeRawUnsafe(`ALTER TABLE "usuario" DROP COLUMN IF EXISTS "${col}"`);
      console.log(`[tests/setup] ensureSchema: dropped usuario.${col}`);
    } catch (err) {
      console.error(`[tests/setup] ensureSchema (drop usuario.${col}) failed (non-fatal):`, err);
    }
  }

  // Create usuario_social_profile table
  try {
    await prisma.$executeRawUnsafe(`
      CREATE TABLE IF NOT EXISTS "usuario_social_profile" (
        "id"             UUID         NOT NULL DEFAULT gen_random_uuid(),
        "usuario_id"     UUID         NOT NULL,
        "social_profile" VARCHAR(255) NOT NULL,
        "added_by"       UUID         NOT NULL,
        "added_at"       TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
        "deleted_by"     UUID,
        "deleted_at"     TIMESTAMP(3),
        CONSTRAINT "pk_usuario_social_profile" PRIMARY KEY ("id"),
        CONSTRAINT "fk_usp_usuario_id" FOREIGN KEY ("usuario_id") REFERENCES "usuario"("id") ON DELETE CASCADE,
        CONSTRAINT "fk_usp_added_by"   FOREIGN KEY ("added_by")   REFERENCES "usuario"("id") ON DELETE RESTRICT,
        CONSTRAINT "fk_usp_deleted_by" FOREIGN KEY ("deleted_by") REFERENCES "usuario"("id") ON DELETE SET NULL
      )
    `);
    console.log('[tests/setup] ensureSchema: verified/created usuario_social_profile');
  } catch (err) {
    console.error('[tests/setup] ensureSchema (usuario_social_profile) failed (non-fatal):', err);
  }

  // Create usuario_whatsapp table
  try {
    await prisma.$executeRawUnsafe(`
      CREATE TABLE IF NOT EXISTS "usuario_whatsapp" (
        "id"               UUID         NOT NULL DEFAULT gen_random_uuid(),
        "usuario_id"       UUID         NOT NULL,
        "whatsapp_number"  VARCHAR(30)  NOT NULL,
        "added_by"         UUID         NOT NULL,
        "added_at"         TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
        "deleted_by"       UUID,
        "deleted_at"       TIMESTAMP(3),
        CONSTRAINT "pk_usuario_whatsapp" PRIMARY KEY ("id"),
        CONSTRAINT "fk_uw_usuario_id" FOREIGN KEY ("usuario_id") REFERENCES "usuario"("id") ON DELETE CASCADE,
        CONSTRAINT "fk_uw_added_by"   FOREIGN KEY ("added_by")   REFERENCES "usuario"("id") ON DELETE RESTRICT,
        CONSTRAINT "fk_uw_deleted_by" FOREIGN KEY ("deleted_by") REFERENCES "usuario"("id") ON DELETE SET NULL
      )
    `);
    console.log('[tests/setup] ensureSchema: verified/created usuario_whatsapp');
  } catch (err) {
    console.error('[tests/setup] ensureSchema (usuario_whatsapp) failed (non-fatal):', err);
  }

  // ip_block table for IP blocking feature
  try {
    await prisma.$executeRawUnsafe(`
      CREATE TABLE IF NOT EXISTS "ip_block" (
        "id"                  UUID         NOT NULL DEFAULT gen_random_uuid(),
        "ip_address"          VARCHAR(45)  NOT NULL,
        "blocked_at"          TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
        "expires_at"          TIMESTAMP(3) NOT NULL,
        "reason"              TEXT         NOT NULL,
        "risk_score"          INTEGER,
        "blocked_by"          UUID,
        "auto_action_log_id"  UUID,
        "unblocked_at"        TIMESTAMP(3),
        "unblocked_by"        UUID,
        "unblock_reason"      TEXT,
        "created_at"          TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
        "updated_at"          TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
        CONSTRAINT "pk_ip_block" PRIMARY KEY ("id"),
        CONSTRAINT "fk_ip_block_blocked_by" FOREIGN KEY ("blocked_by") REFERENCES "usuario"("id") ON DELETE SET NULL,
        CONSTRAINT "fk_ip_block_unblocked_by" FOREIGN KEY ("unblocked_by") REFERENCES "usuario"("id") ON DELETE SET NULL,
        CONSTRAINT "fk_ip_block_auto_action" FOREIGN KEY ("auto_action_log_id") REFERENCES "auto_action_log"("id") ON DELETE CASCADE
      )
    `);
    console.log('[tests/setup] ensureSchema: verified/created ip_block');
  } catch (err) {
    console.error('[tests/setup] ensureSchema (ip_block) failed (non-fatal):', err);
  }

  // Create indexes for ip_block if they don't exist
  try {
    await prisma.$executeRawUnsafe(`
      CREATE INDEX IF NOT EXISTS "idx_ip_block_active" ON "ip_block"("ip_address", "expires_at")
    `);
    await prisma.$executeRawUnsafe(`
      CREATE INDEX IF NOT EXISTS "idx_ip_block_lookup" ON "ip_block"("ip_address", "blocked_at")
    `);
    await prisma.$executeRawUnsafe(`
      CREATE INDEX IF NOT EXISTS "idx_ip_block_auto_action" ON "ip_block"("auto_action_log_id")
    `);
    console.log('[tests/setup] ensureSchema: verified/created ip_block indexes');
  } catch (err) {
    console.error('[tests/setup] ensureSchema (ip_block indexes) failed (non-fatal):', err);
  }

  // termos_de_uso and politica_de_privacidade tables
  try {
    await prisma.$executeRawUnsafe(`
      CREATE TABLE IF NOT EXISTS "termos_de_uso" (
        "id"         UUID         NOT NULL DEFAULT gen_random_uuid(),
        "text"       TEXT         NOT NULL,
        "created_by" UUID         NOT NULL,
        "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
        CONSTRAINT "termos_de_uso_pkey" PRIMARY KEY ("id"),
        CONSTRAINT "fk_termos_de_uso_created_by" FOREIGN KEY ("created_by") REFERENCES "usuario"("id") ON DELETE RESTRICT
      )
    `);
    console.log('[tests/setup] ensureSchema: verified/created termos_de_uso');
  } catch (err) {
    console.error('[tests/setup] ensureSchema (termos_de_uso) failed (non-fatal):', err);
  }

  try {
    await prisma.$executeRawUnsafe(`
      CREATE TABLE IF NOT EXISTS "usuario_termos_de_uso" (
        "id"               UUID         NOT NULL DEFAULT gen_random_uuid(),
        "termos_de_uso_id" UUID         NOT NULL,
        "usuario_id"       UUID         NOT NULL,
        "signed"           BOOLEAN      NOT NULL DEFAULT FALSE,
        "signed_at"        TIMESTAMP(3),
        "revoked"          BOOLEAN      NOT NULL DEFAULT FALSE,
        "revoked_at"       TIMESTAMP(3),
        CONSTRAINT "usuario_termos_de_uso_pkey" PRIMARY KEY ("id"),
        CONSTRAINT "fk_utdu_termos_id"    FOREIGN KEY ("termos_de_uso_id") REFERENCES "termos_de_uso"("id") ON DELETE RESTRICT,
        CONSTRAINT "fk_utdu_usuario_id"   FOREIGN KEY ("usuario_id")       REFERENCES "usuario"("id")       ON DELETE CASCADE
      )
    `);
    console.log('[tests/setup] ensureSchema: verified/created usuario_termos_de_uso');
  } catch (err) {
    console.error('[tests/setup] ensureSchema (usuario_termos_de_uso) failed (non-fatal):', err);
  }

  try {
    await prisma.$executeRawUnsafe(`
      CREATE TABLE IF NOT EXISTS "politica_de_privacidade" (
        "id"         UUID         NOT NULL DEFAULT gen_random_uuid(),
        "text"       TEXT         NOT NULL,
        "created_by" UUID         NOT NULL,
        "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
        CONSTRAINT "politica_de_privacidade_pkey" PRIMARY KEY ("id"),
        CONSTRAINT "fk_politica_created_by" FOREIGN KEY ("created_by") REFERENCES "usuario"("id") ON DELETE RESTRICT
      )
    `);
    console.log('[tests/setup] ensureSchema: verified/created politica_de_privacidade');
  } catch (err) {
    console.error('[tests/setup] ensureSchema (politica_de_privacidade) failed (non-fatal):', err);
  }

  try {
    await prisma.$executeRawUnsafe(`
      CREATE TABLE IF NOT EXISTS "usuario_politica_de_privacidade" (
        "id"                         UUID         NOT NULL DEFAULT gen_random_uuid(),
        "politica_de_privacidade_id" UUID         NOT NULL,
        "usuario_id"                 UUID         NOT NULL,
        "signed"                     BOOLEAN      NOT NULL DEFAULT FALSE,
        "signed_at"                  TIMESTAMP(3),
        "revoked"                    BOOLEAN      NOT NULL DEFAULT FALSE,
        "revoked_at"                 TIMESTAMP(3),
        CONSTRAINT "usuario_politica_de_privacidade_pkey" PRIMARY KEY ("id"),
        CONSTRAINT "fk_updp_politica_id"  FOREIGN KEY ("politica_de_privacidade_id") REFERENCES "politica_de_privacidade"("id") ON DELETE RESTRICT,
        CONSTRAINT "fk_updp_usuario_id"   FOREIGN KEY ("usuario_id")                 REFERENCES "usuario"("id")                ON DELETE CASCADE
      )
    `);
    console.log('[tests/setup] ensureSchema: verified/created usuario_politica_de_privacidade');
  } catch (err) {
    console.error('[tests/setup] ensureSchema (usuario_politica_de_privacidade) failed (non-fatal):', err);
  }

  // New nullable FK columns on user_activity_log for consent tracking
  for (const col of ['usuario_termos_de_uso_id', 'usuario_politica_de_privacidade_id']) {
    try {
      await prisma.$executeRawUnsafe(`ALTER TABLE "user_activity_log" ADD COLUMN IF NOT EXISTS "${col}" UUID`);
      console.log(`[tests/setup] ensureSchema: verified/added user_activity_log.${col}`);
    } catch (err) {
      console.error(`[tests/setup] ensureSchema (user_activity_log.${col}) failed (non-fatal):`, err);
    }
  }

  // CEP table is created by prisma db push, no need to create it manually
  // Manual creation can cause UUID casting issues with foreign keys
}

// Test database setup and cleanup utilities
export class TestSetup {
  // Note: Tables are now created by `prisma db push` instead of raw SQL
  // This ensures schema consistency and avoids duplicate constraints
  
  /**
   * Delete ONLY test-owned users and all their cascading data.
   *
   * Test users are identified by email domain: @example.com or @test.com.
   * Real users (e.g. seed.* @feirinha.dev) are never touched.
   *
   * All child rows are deleted in FK-safe order before the usuario rows.
   */
  static async clearDatabase() {
    try {
      // Resolve IDs of test-only users — never touch any other rows.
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

      // Delete in FK-safe order (children before parents).
      // All deletes are scoped to the resolved test-user IDs.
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
      await prisma.sessaoDetail.deleteMany({ where: { usuario_id: { in: ids } } });
      await prisma.sessao.deleteMany({ where: { usuario_id: { in: ids } } });
      await prisma.loginAttempt.deleteMany({ where: { usuario_id: { in: ids } } });
      await prisma.$executeRaw`
        DELETE FROM imagem WHERE uploaded_by = ANY(${ids}::uuid[])
      `;
      await prisma.$executeRaw`
        DELETE FROM compra_produto
        WHERE compra_id IN (
          SELECT id FROM compra WHERE usuario_comprador_id = ANY(${ids}::uuid[])
        )
      `;
      await prisma.$executeRaw`
        DELETE FROM compra WHERE usuario_comprador_id = ANY(${ids}::uuid[])
      `;
      await prisma.$executeRaw`
        DELETE FROM post_imagem   WHERE post_id IN (SELECT id FROM post WHERE usuario_vendedor_id = ANY(${ids}::uuid[]))
      `;
      await prisma.$executeRaw`
        DELETE FROM post_descricao WHERE post_id IN (SELECT id FROM post WHERE usuario_vendedor_id = ANY(${ids}::uuid[]))
      `;
      await prisma.$executeRaw`
        DELETE FROM post_nome     WHERE post_id IN (SELECT id FROM post WHERE usuario_vendedor_id = ANY(${ids}::uuid[]))
      `;
      await prisma.$executeRaw`
        DELETE FROM post_preco    WHERE post_id IN (SELECT id FROM post WHERE usuario_vendedor_id = ANY(${ids}::uuid[]))
      `;
      await prisma.$executeRaw`
        DELETE FROM post_tag      WHERE post_id IN (SELECT id FROM post WHERE usuario_vendedor_id = ANY(${ids}::uuid[]))
      `;
      await prisma.$executeRaw`
        DELETE FROM post WHERE usuario_vendedor_id = ANY(${ids}::uuid[])
      `;
      await prisma.$executeRaw`
        DELETE FROM produto_imagem  WHERE produto_id IN (SELECT id FROM produto WHERE usuario_produtor_id = ANY(${ids}::uuid[]))
      `;
      await prisma.$executeRaw`
        DELETE FROM produto_nome    WHERE produto_id IN (SELECT id FROM produto WHERE usuario_produtor_id = ANY(${ids}::uuid[]))
      `;
      await prisma.$executeRaw`
        DELETE FROM produto_descricao WHERE produto_id IN (SELECT id FROM produto WHERE usuario_produtor_id = ANY(${ids}::uuid[]))
      `;
      await prisma.$executeRaw`
        DELETE FROM produto WHERE usuario_produtor_id = ANY(${ids}::uuid[])
      `;
      await prisma.usuarioPassword.deleteMany({ where: { usuario_id: { in: ids } } });
      await prisma.usuarioTermosDeUso.deleteMany({ where: { usuario_id: { in: ids } } });
      await prisma.usuarioPoliticaDePrivacidade.deleteMany({ where: { usuario_id: { in: ids } } });
      await prisma.usuarioNome.deleteMany({ where: { usuario_id: { in: ids } } });
      await prisma.usuario.deleteMany({ where: { id: { in: ids } } });
    } catch (error: any) {
      console.error('[TestSetup] clearDatabase (scoped) failed:', error.message);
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
      website: testUser.website,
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
      website: testUser2.website,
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

// Global test setup — schema checks only, no data wipe.
beforeAll(async () => {
  await ensureSchema();
}, 30000);

afterAll(async () => {
  await prisma.$disconnect();
}, 30000);

// Handle process cleanup
process.on('SIGTERM', async () => {
  await prisma.$disconnect();
  process.exit(0);
});

process.on('SIGINT', async () => {
  await prisma.$disconnect();
  process.exit(0);
});
