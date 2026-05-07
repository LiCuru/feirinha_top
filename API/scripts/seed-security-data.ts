#!/usr/bin/env ts-node
/**
 * seed-security-data.ts
 *
 * Populates security-related tables with 30 days of realistic demo data so the
 * information-security dashboard has meaningful timelines, risk scores, and
 * table entries to display.
 *
 * Usage (from API/ directory):
 *   npx ts-node scripts/seed-security-data.ts
 *
 * The script loads .env.test for database credentials.  To target a different
 * database set DATABASE_URL before running:
 *   DATABASE_URL="postgresql://..." npx ts-node scripts/seed-security-data.ts
 *
 * Safe to re-run — all created records are scoped to seed emails and cleaned
 * up at the start of each run (idempotent).
 */

import * as dotenv from 'dotenv';
import * as path from 'path';
dotenv.config({ path: path.resolve(__dirname, '../.env.test') });

import { UserService }           from '../src/services/user/userService';
import { SecureSessionService, computeDeviceFingerprint } from '../src/services/auth/sessionServiceSecure';
import { LoginAttemptService }   from '../src/services/auth/loginAttemptService';
import { DeviceDetailService }   from '../src/services/security/deviceDetailService';
import { DeviceSecurityService } from '../src/services/security/deviceSecurityService';
import { ActivityLogService }    from '../src/services/security/activityLogService';
import { createPasswordResetToken } from '../src/services/auth/passwordResetService';
import {
  setMobileEnabled,
  setMobileRequired,
  setEmailTwoFactorEnabled,
} from '../src/services/auth/twoFactorHistoryService';
import { 
  SuspiciousActivityAutoActionService,
  type AutoActionType,
  type AutoActionContext
} from '../src/services/security/suspiciousActivityAutoActionService';
import { prisma } from '../src/prismaClient';
import bcrypt from 'bcrypt';

// ─── Config ───────────────────────────────────────────────────────────────────

const SEED_PASSWORD = 'SeedPass123!';
const DAYS = 30; // how many days back to spread data

const SEED_USERS = [
  { email: 'seed.alice@feirinha.dev',   username_slug: 'seed-alice',   name: 'Alice Souza'   },
  { email: 'seed.bob@feirinha.dev',     username_slug: 'seed-bob',     name: 'Bob Lima'      },
  { email: 'seed.carlos@feirinha.dev',  username_slug: 'seed-carlos',  name: 'Carlos Mendes' },
  { email: 'seed.diana@feirinha.dev',   username_slug: 'seed-diana',   name: 'Diana Rocha'   },
  { email: 'seed.eve@feirinha.dev',     username_slug: 'seed-eve',     name: 'Eve Martins'   },
];

// Realistic device profiles
const DEVICES = {
  desktop_chrome: {
    userAgent: 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36',
    deviceType: 'desktop' as const,
    screenResolution: '1920x1080',
    screenColorDepth: 24,
    pixelRatio: 1,
    ip: '177.68.10.1',
  },
  mobile_android: {
    userAgent: 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 Mobile Safari/537.36',
    deviceType: 'mobile' as const,
    screenResolution: '1080x2400',
    screenColorDepth: 32,
    pixelRatio: 2.625,
    ip: '200.201.50.22',
  },
  laptop_safari: {
    userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 14_4) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Safari/605.1.15',
    deviceType: 'desktop' as const,
    screenResolution: '2560x1600',
    screenColorDepth: 30,
    pixelRatio: 2,
    ip: '189.45.20.100',
  },
  attacker_device: {
    userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:123.0) Gecko/20100101 Firefox/123.0',
    deviceType: 'desktop' as const,
    screenResolution: '1366x768',
    screenColorDepth: 24,
    pixelRatio: 1,
    ip: '45.33.32.156', // well-known scanner IP
  },
  tor_device: {
    userAgent: 'Mozilla/5.0 (Windows NT 10.0; rv:109.0) Gecko/20100101 Firefox/109.0',
    deviceType: 'desktop' as const,
    screenResolution: '1024x768',
    screenColorDepth: 24,
    pixelRatio: 1,
    ip: '176.10.99.200', // known Tor exit node range
  },
};

// ─── Helpers ──────────────────────────────────────────────────────────────────

function log(msg: string) { console.log(`[seed] ${msg}`); }
function section(title: string) {
  console.log(`\n${'─'.repeat(60)}\n  ${title}\n${'─'.repeat(60)}`);
}

/** Returns a Date that is `daysAgo` days before now, offset by `offsetMs`. */
function daysAgo(daysAgo: number, offsetMs = 0): Date {
  return new Date(Date.now() - daysAgo * 86_400_000 + offsetMs);
}

/** Random integer in [min, max]. */
function rand(min: number, max: number) {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

async function getDevice(profile: typeof DEVICES[keyof typeof DEVICES]) {
  const hash = computeDeviceFingerprint(profile)!;
  return DeviceDetailService.findOrCreate(hash, profile);
}

/** Create a revoked session directly in the DB (bypasses normal login flow). */
async function insertRevokedSession(
  usuarioId: string,
  deviceDetailId: string | null,
  createdAt: Date,
  revokedAt: Date,
  revokedReason: string,
  ip: string,
  deviceType: string,
) {
  const token = `revoked-seed-${Math.random().toString(36).slice(2)}-${Date.now()}`;
  return prisma.sessao.create({
    data: {
      usuario_id: usuarioId,
      token,
      expires_at: new Date(createdAt.getTime() + 86_400_000),
      created_at: createdAt,
      ip_address: ip,
      device_type: deviceType,
      device_detail_id: deviceDetailId,
      revoked: true,
      revoked_at: revokedAt,
      revoked_reason: revokedReason,
    },
  });
}

/** Insert a login attempt with a historical timestamp. */
async function insertLoginAttempt(
  usuarioId: string | null,
  email: string,
  success: boolean,
  failureReason: string | null,
  deviceDetailId: string,
  attemptTime: Date,
) {
  return prisma.loginAttempt.create({
    data: {
      usuario_id: usuarioId,
      email,
      success,
      failure_reason: failureReason,
      device_detail_id: deviceDetailId,
      attempt_time: attemptTime,
    },
  });
}

/** Insert a suspicious_activity_log row with a historical timestamp and security metadata. */
async function insertSuspiciousActivity(
  deviceDetailId: string | null, // Made optional for IP spoofing logs
  createdAt: Date,
  opts: {
    loginAttemptId?: string;
    sessaoId?: string;
    twoFactorAttemptId?: string;
    passwordResetAttemptId?: string;
    forbiddenUserActivityLogId?: string;
    riskScore?: number;
    reason?: string;
    autoActionTaken?: string;
    reviewedBy?: string;
    reviewedAt?: Date;
    usuarioId?: string;
    ipAddress?: string;
  },
) {
  const activity = await prisma.suspiciousActivityLog.create({
    data: {
      device_detail_id: deviceDetailId ?? null,
      login_attempt_id: opts.loginAttemptId ?? null,
      sessao_id: opts.sessaoId ?? null,
      two_factor_attempt_id: opts.twoFactorAttemptId ?? null,
      password_reset_attempt_id: opts.passwordResetAttemptId ?? null,
      forbidden_user_activity_log_id: opts.forbiddenUserActivityLogId ?? null,
      risk_score: opts.riskScore ?? null,
      reason: opts.reason ?? null,
      auto_action_taken: opts.autoActionTaken ?? null,
      reviewed_by: opts.reviewedBy ?? null,
      reviewed_at: opts.reviewedAt ?? null,
      created_at: createdAt,
    },
  });

  // Execute the auto-action if specified (creates entry in auto_action_log)
  if (opts.autoActionTaken && opts.autoActionTaken !== 'none' && opts.riskScore) {
    try {
      const context: AutoActionContext = {
        suspiciousActivityId: activity.id,
        deviceDetailId,
        usuarioId: opts.usuarioId ?? null,
        ipAddress: opts.ipAddress ?? null,
        riskScore: opts.riskScore,
        reason: opts.reason ?? 'unknown_threat',
        action: opts.autoActionTaken as AutoActionType,
        sessaoId: opts.sessaoId ?? null,
        loginAttemptId: opts.loginAttemptId ?? null,
        twoFactorAttemptId: opts.twoFactorAttemptId ?? null,
        passwordResetAttemptId: opts.passwordResetAttemptId ?? null,
      };
      
      await SuspiciousActivityAutoActionService.executeAutoAction(context);
    } catch (error: any) {
      // Log but don't fail the seed - some actions may fail due to missing references
      console.warn(`[seed] Failed to execute auto-action ${opts.autoActionTaken}:`, error.message);
    }
  }

  return activity;
}

// ─── Cleanup ──────────────────────────────────────────────────────────────────

async function cleanup() {
  section('Cleaning up previous seed data');
  const seedEmails = SEED_USERS.map(u => u.email);
  const users = await prisma.usuario.findMany({
    where: { email: { in: seedEmails } },
    select: { id: true },
  });
  const ids = users.map(u => u.id);
  if (ids.length === 0) { log('Nothing to clean up.'); return; }

  // IP blocks reference auto_action_log which references suspicious_activity_log
  // Delete IP blocks first (they have CASCADE FK to auto_action_log)
  await prisma.$executeRaw`
    DELETE FROM ip_block
    WHERE auto_action_log_id IN (
      SELECT id FROM auto_action_log
      WHERE suspicious_activity_log_id IN (
        SELECT id FROM suspicious_activity_log
        WHERE login_attempt_id IN (SELECT id FROM login_attempt WHERE usuario_id = ANY(${ids}::uuid[]))
           OR sessao_id IN (SELECT id FROM sessao WHERE usuario_id = ANY(${ids}::uuid[]))
           OR two_factor_attempt_id IN (SELECT id FROM two_factor_attempt WHERE usuario_id = ANY(${ids}::uuid[]))
           OR password_reset_attempt_id IN (SELECT id FROM password_reset_attempt WHERE usuario_id = ANY(${ids}::uuid[]))
      )
    )
  `;
  // Also delete any manual IP blocks created by seed users
  await prisma.$executeRaw`
    DELETE FROM ip_block
    WHERE blocked_by = ANY(${ids}::uuid[])
       OR unblocked_by = ANY(${ids}::uuid[])
  `;
  // Delete seed IP blocks (identifiable by known test IPs)
  const seedIPs = [
    DEVICES.attacker_device.ip, 
    DEVICES.tor_device.ip,
    '203.0.113.42', '198.51.100.88', '192.0.2.15', '198.18.0.50', '45.33.32.100'
  ];
  await prisma.$executeRaw`
    DELETE FROM ip_block WHERE ip_address = ANY(${seedIPs}::varchar[])
  `;
  
  // Auto action logs reference suspicious_activity_log — delete before suspicious_activity_log
  await prisma.$executeRaw`
    DELETE FROM auto_action_log
    WHERE suspicious_activity_log_id IN (
      SELECT id FROM suspicious_activity_log
      WHERE login_attempt_id IN (SELECT id FROM login_attempt WHERE usuario_id = ANY(${ids}::uuid[]))
         OR sessao_id IN (SELECT id FROM sessao WHERE usuario_id = ANY(${ids}::uuid[]))
         OR two_factor_attempt_id IN (SELECT id FROM two_factor_attempt WHERE usuario_id = ANY(${ids}::uuid[]))
         OR password_reset_attempt_id IN (SELECT id FROM password_reset_attempt WHERE usuario_id = ANY(${ids}::uuid[]))
    )
  `;
  
  // suspicious_activity_log holds RESTRICT FKs — delete after auto_action_log and ip_block
  await prisma.suspiciousActivityLog.deleteMany({
    where: {
      OR: [
        { sessao:                 { usuario_id: { in: ids } } },
        { login_attempt:          { usuario_id: { in: ids } } },
        { two_factor_attempt:     { usuario_id: { in: ids } } },
        { password_reset_attempt: { usuario_id: { in: ids } } },
      ],
    },
  });
  // Collect tabela_modificada IDs referenced by these users' activity logs before deleting.
  const activityLogs = await prisma.userActivityLog.findMany({
    where: { usuario_id: { in: ids }, tabela_modificada_id: { not: null } },
    select: { tabela_modificada_id: true },
  });
  const tabelaModificadaIds = activityLogs
    .map(l => l.tabela_modificada_id)
    .filter(Boolean) as string[];

  await prisma.userActivityLog.deleteMany({ where: { usuario_id: { in: ids } } });

  // Delete orphaned tabela_modificada rows (no longer referenced by any log).
  if (tabelaModificadaIds.length > 0) {
    await prisma.$executeRaw`
      DELETE FROM tabela_modificada
      WHERE id = ANY(${tabelaModificadaIds}::uuid[])
        AND NOT EXISTS (
          SELECT 1 FROM user_activity_log WHERE tabela_modificada_id = tabela_modificada.id
        )
    `;
  }
  await prisma.twoFactorRecovery.deleteMany({ where: { usuario_id: { in: ids } } });
  await prisma.twoFactorAttempt.deleteMany({ where: { usuario_id: { in: ids } } });
  await prisma.passwordResetAttempt.deleteMany({ where: { usuario_id: { in: ids } } });
  await prisma.passwordResetToken.deleteMany({ where: { usuario_id: { in: ids } } });
  await prisma.usuarioForbiddenDevice.deleteMany({ where: { usuario_id: { in: ids } } });
  await prisma.usuarioLockout.deleteMany({ where: { usuario_id: { in: ids } } });
  await prisma.usuarioTwoFactorMobileEnabled.deleteMany({ where: { usuario_id: { in: ids } } });
  await prisma.usuarioTwoFactorMobileRequired.deleteMany({ where: { usuario_id: { in: ids } } });
  await prisma.usuarioTwoFactorEmailEnabled.deleteMany({ where: { usuario_id: { in: ids } } });
  await prisma.twoFactorEmailOtp.deleteMany({ where: { usuario_id: { in: ids } } });
  await prisma.sessaoDetail.deleteMany({ where: { usuario_id: { in: ids } } });
  await prisma.sessao.deleteMany({ where: { usuario_id: { in: ids } } });
  await prisma.loginAttempt.deleteMany({ where: { usuario_id: { in: ids } } });

  // Commerce & product data seeded by this script (skip if tables don't exist).
  try {
    await prisma.$executeRaw`
      DELETE FROM pagamento_pix
      WHERE compra_id IN (
        SELECT id FROM compra WHERE usuario_comprador_id = ANY(${ids}::uuid[])
      )
    `;
    await prisma.$executeRaw`
      DELETE FROM compra_produto
      WHERE compra_id IN (
        SELECT id FROM compra WHERE usuario_comprador_id = ANY(${ids}::uuid[])
      )
    `;
    await prisma.$executeRaw`DELETE FROM compra WHERE usuario_comprador_id = ANY(${ids}::uuid[])`;

    await prisma.$executeRaw`
      DELETE FROM compra_produto
      WHERE post_id IN (SELECT id FROM post WHERE usuario_vendedor_id = ANY(${ids}::uuid[]))
    `;
    await prisma.$executeRaw`
      DELETE FROM post_imagem
      WHERE post_id IN (SELECT id FROM post WHERE usuario_vendedor_id = ANY(${ids}::uuid[]))
    `;
    await prisma.$executeRaw`
      DELETE FROM post_nome
      WHERE post_id IN (SELECT id FROM post WHERE usuario_vendedor_id = ANY(${ids}::uuid[]))
    `;
    await prisma.$executeRaw`
      DELETE FROM post_descricao
      WHERE post_id IN (SELECT id FROM post WHERE usuario_vendedor_id = ANY(${ids}::uuid[]))
    `;
    await prisma.$executeRaw`
      DELETE FROM post_preco
      WHERE post_id IN (SELECT id FROM post WHERE usuario_vendedor_id = ANY(${ids}::uuid[]))
    `;
    await prisma.$executeRaw`
      DELETE FROM post_tag
      WHERE post_id IN (SELECT id FROM post WHERE usuario_vendedor_id = ANY(${ids}::uuid[]))
    `;
    await prisma.$executeRaw`DELETE FROM post WHERE usuario_vendedor_id = ANY(${ids}::uuid[])`;

    await prisma.$executeRaw`
      DELETE FROM produto_imagem
      WHERE produto_id IN (SELECT id FROM produto WHERE usuario_produtor_id = ANY(${ids}::uuid[]))
    `;
    await prisma.$executeRaw`
      DELETE FROM produto_nome
      WHERE produto_id IN (SELECT id FROM produto WHERE usuario_produtor_id = ANY(${ids}::uuid[]))
    `;
    await prisma.$executeRaw`
      DELETE FROM produto_descricao
      WHERE produto_id IN (SELECT id FROM produto WHERE usuario_produtor_id = ANY(${ids}::uuid[]))
    `;
    await prisma.$executeRaw`DELETE FROM produto WHERE usuario_produtor_id = ANY(${ids}::uuid[])`;
    await prisma.$executeRaw`DELETE FROM imagem WHERE uploaded_by = ANY(${ids}::uuid[])`;
    // produto_tipo and especie rows tagged with a seed sentinel name
    await prisma.$executeRaw`DELETE FROM produto_tipo WHERE tipo LIKE 'seed:%'`;
    await prisma.$executeRaw`DELETE FROM especie WHERE nome_cientifico LIKE 'seed:%'`;
    log('Cleaned up domain/catalog data.');
  } catch (error: any) {
    // Tables don't exist — skip cleanup
    log('Skipped domain/catalog cleanup (tables not found).');
  }

  await prisma.usuarioSocialProfile.deleteMany({ where: { usuario_id: { in: ids } } });
  await prisma.usuarioWhatsapp.deleteMany({ where: { usuario_id: { in: ids } } });
  await prisma.usuarioNome.deleteMany({ where: { usuario_id: { in: ids } } });
  await prisma.usuarioPassword.deleteMany({ where: { usuario_id: { in: ids } } });
  await prisma.usuario.deleteMany({ where: { id: { in: ids } } });
  log(`Removed ${ids.length} seed user(s) and all related records.`);
}

// ─── Main ─────────────────────────────────────────────────────────────────────

async function main() {
  console.log('\n══════════════════════════════════════════════════════════');
  console.log('  Feirinha da Esquina — Security Dashboard Seed (30 days)');
  console.log('══════════════════════════════════════════════════════════');

  await cleanup();

  // ── 1. Users ──────────────────────────────────────────────────────────────
  section('1. Creating users');
  const createdUsers: Record<string, string> = {};
  for (const u of SEED_USERS) {
    const result = await UserService.createUser({ email: u.email, senha: SEED_PASSWORD, username_slug: u.username_slug });
    await prisma.usuario.update({ where: { id: result.id }, data: { email_validado: true } });
    createdUsers[u.email] = result.id;
    log(`Created ${u.email}  (${result.id})`);
  }

  const alice  = createdUsers['seed.alice@feirinha.dev'];
  const bob    = createdUsers['seed.bob@feirinha.dev'];
  const carlos = createdUsers['seed.carlos@feirinha.dev'];
  const diana  = createdUsers['seed.diana@feirinha.dev'];
  const eve    = createdUsers['seed.eve@feirinha.dev'];

  // Eve is a banned account
  await prisma.usuario.update({ where: { id: eve }, data: { banned: true } });
  log('Eve banned (demonstrates banned account metric)');

  // ── 1b. Two-factor enabled / required history ──────────────────────────────
  section('1b. 2FA mobile & email enabled/required history');

  // ── Alice: mobile 2FA history ─────────────────────────────────────────────
  // Enabled 20d ago (self), disabled by admin (diana) 10d ago, re-enabled 5d ago (self).
  await prisma.usuarioTwoFactorMobileEnabled.createMany({ data: [
    { usuario_id: alice, enabled: true,  activated_by: alice, activated_at: daysAgo(20) },
    { usuario_id: alice, enabled: false, cancelled_by: diana, cancelled_at: daysAgo(10) },
    { usuario_id: alice, enabled: true,  activated_by: alice, activated_at: daysAgo(5)  },
  ]});
  // Alice activated email 2FA 8d ago as backup, admin briefly disabled it 4d ago, she re-enabled 3d ago.
  await prisma.usuarioTwoFactorEmailEnabled.createMany({ data: [
    { usuario_id: alice, enabled: true,  activated_by: alice, activated_at: daysAgo(8)  },
    { usuario_id: alice, enabled: false, cancelled_by: diana, cancelled_at: daysAgo(4)  },
    { usuario_id: alice, enabled: true,  activated_by: alice, activated_at: daysAgo(3)  },
  ]});
  log('Alice: mobile 2FA (20d→10d disabled by admin→5d re-enabled); email 2FA (8d→4d disabled by admin→3d re-enabled)');

  // ── Bob: email 2FA only — enabled, briefly disabled, re-enabled ────────────
  // Bob never set up mobile 2FA; uses email OTP instead.
  await prisma.usuarioTwoFactorEmailEnabled.createMany({ data: [
    { usuario_id: bob, enabled: true,  activated_by: bob,   activated_at: daysAgo(20) },
    { usuario_id: bob, enabled: false, cancelled_by: alice, cancelled_at: daysAgo(16) }, // admin disabled
    { usuario_id: bob, enabled: true,  activated_by: bob,   activated_at: daysAgo(14) }, // re-enabled self
  ]});
  // Mobile required policy toggled 3 times by alice (admin).
  await prisma.usuarioTwoFactorMobileRequired.createMany({ data: [
    { usuario_id: bob, required: true,  activated_by: alice, activated_at: daysAgo(15) },
    { usuario_id: bob, required: false, cancelled_by: alice, cancelled_at: daysAgo(7)  },
    { usuario_id: bob, required: true,  activated_by: alice, activated_at: daysAgo(2)  },
  ]});
  log('Bob: email 2FA (20d enabled → 16d admin disabled → 14d re-enabled); mobile required policy toggled 3×');

  // ── Carlos: mobile 2FA enabled then disabled via recovery ─────────────────
  await prisma.usuarioTwoFactorMobileEnabled.createMany({ data: [
    { usuario_id: carlos, enabled: true,  activated_by: carlos, activated_at: daysAgo(25) },
    { usuario_id: carlos, enabled: false, cancelled_by: carlos, cancelled_at: daysAgo(3)  },
  ]});
  // Admin (alice) enforced mobile 2FA requirement 12 days ago.
  await prisma.usuarioTwoFactorMobileRequired.createMany({ data: [
    { usuario_id: carlos, required: true, activated_by: alice, activated_at: daysAgo(12) },
  ]});
  log('Carlos: mobile 2FA enabled then disabled via recovery; mobile required policy enforced by admin');

  // ── Diana: mobile 2FA active + email 2FA active (both enabled, alternating usage) ──
  await prisma.usuarioTwoFactorMobileEnabled.createMany({ data: [
    { usuario_id: diana, enabled: true, activated_by: diana, activated_at: daysAgo(8) },
  ]});
  await prisma.usuarioTwoFactorEmailEnabled.createMany({ data: [
    { usuario_id: diana, enabled: true, activated_by: diana, activated_at: daysAgo(6) },
  ]});
  log('Diana: mobile 2FA enabled 8d ago + email 2FA enabled 6d ago (both active — chooses method at each login)');

  // ── Eve: no 2FA (banned account — no rows needed).

  // ── 1c. Social profiles & WhatsApp numbers ────────────────────────────────
  section('1c. usuario_social_profile & usuario_whatsapp');

  await prisma.usuarioSocialProfile.createMany({ data: [
    { usuario_id: alice,  social_profile: 'https://instagram.com/alice.feirinha', added_by: alice,  added_at: daysAgo(25) },
    { usuario_id: alice,  social_profile: 'https://twitter.com/alicesouza',       added_by: alice,  added_at: daysAgo(24) },
    { usuario_id: bob,    social_profile: 'https://linkedin.com/in/bob-lima',     added_by: bob,    added_at: daysAgo(20) },
    // Carlos added one then deleted it
    { usuario_id: carlos, social_profile: 'https://facebook.com/carlos.mendes',   added_by: carlos, added_at: daysAgo(15),
      deleted_by: carlos, deleted_at: daysAgo(5) },
    { usuario_id: carlos, social_profile: 'https://instagram.com/carlosmendes',   added_by: carlos, added_at: daysAgo(4) },
    { usuario_id: diana,  social_profile: 'https://tiktok.com/@diana.rocha',      added_by: diana,  added_at: daysAgo(10) },
  ]});
  log('Social profiles: Alice (2), Bob (1), Carlos (1 deleted + 1 active), Diana (1)');

  await prisma.usuarioWhatsapp.createMany({ data: [
    { usuario_id: alice,  whatsapp_number: '+55 11 91234-5678', added_by: alice,  added_at: daysAgo(25) },
    { usuario_id: bob,    whatsapp_number: '+55 21 99876-5432', added_by: bob,    added_at: daysAgo(18) },
    // Carlos updated his number (old one deleted)
    { usuario_id: carlos, whatsapp_number: '+55 31 98000-1111', added_by: carlos, added_at: daysAgo(20),
      deleted_by: carlos, deleted_at: daysAgo(3) },
    { usuario_id: carlos, whatsapp_number: '+55 31 98000-2222', added_by: carlos, added_at: daysAgo(3) },
    { usuario_id: diana,  whatsapp_number: '+55 47 97654-3210', added_by: diana,  added_at: daysAgo(12) },
  ]});
  log('WhatsApp numbers: Alice (1), Bob (1), Carlos (1 old deleted + 1 current), Diana (1)');

  // ── 1.5. Catalogue prerequisites (OPTIONAL — skip if tables don't exist) ──
  section('1.5. Catalogue prerequisites (especie, produto_tipo, post_unidade)');
  
  let seedEspecie: { id: string } | null = null;
  let seedTipo: { id: string } | null = null;
  let seedUnidade: { id: string } | null = null;

  try {
    // Check if produto_tipo table exists
    await prisma.$queryRaw`SELECT 1 FROM produto_tipo LIMIT 1`;
    
    // If we got here, tables exist — create seed data
    const [especieResult, tipoResult, unidadeResult] = await Promise.all([
      prisma.$queryRaw<{ id: string }[]>`
        INSERT INTO especie (nome_cientifico, genero, familia, variedade, especie_crioula)
        VALUES ('seed:Solanum lycopersicum', 'Solanum', 'Solanaceae', 'Tomate Cereja', true)
        RETURNING id
      `,
      prisma.$queryRaw<{ id: string }[]>`
        INSERT INTO produto_tipo (tipo, modification_type, modified_by)
        VALUES ('seed:Hortaliça', 'create', ${alice}::uuid)
        RETURNING id
      `,
      prisma.$queryRaw<{ id: string }[]>`
        WITH existing AS (SELECT id FROM post_unidade WHERE unidade = 'kg' LIMIT 1),
             inserted AS (
               INSERT INTO post_unidade (unidade)
               SELECT 'kg' WHERE NOT EXISTS (SELECT 1 FROM existing)
               RETURNING id
             )
        SELECT id FROM existing
        UNION ALL
        SELECT id FROM inserted
        LIMIT 1
      `,
    ]);

    seedEspecie = especieResult[0];
    seedTipo = tipoResult[0];
    seedUnidade = unidadeResult[0];

    log(`Especie:      ${seedEspecie.id}`);
    log(`ProdutoTipo:  ${seedTipo.id}`);
    log(`PostUnidade:  ${seedUnidade.id} (kg)`);
  } catch (error: any) {
    log('⚠️  Catalog tables (produto_tipo, especie, post) not found — skipping domain data');
    log('   Security dashboard data will still be seeded correctly.');
  }

  // ── 2. Devices ────────────────────────────────────────────────────────────
  section('2. Registering devices');
  const desktopDevice  = await getDevice(DEVICES.desktop_chrome);
  const mobileDevice   = await getDevice(DEVICES.mobile_android);
  const laptopDevice   = await getDevice(DEVICES.laptop_safari);
  const attackerDevice = await getDevice(DEVICES.attacker_device);
  const torDevice      = await getDevice(DEVICES.tor_device);
  log(`Desktop Chrome:  ${desktopDevice.id}`);
  log(`Mobile Android:  ${mobileDevice.id}`);
  log(`Laptop Safari:   ${laptopDevice.id}`);
  log(`Attacker device: ${attackerDevice.id}`);
  log(`Tor device:      ${torDevice.id}`);

  // ── 3. Active sessions (today) ────────────────────────────────────────────
  section('3. Active sessions');
  const aliceLogin = await UserService.login('seed.alice@feirinha.dev', SEED_PASSWORD, DEVICES.desktop_chrome);
  log(`Alice desktop login — token: ${(aliceLogin as any).sessionToken?.substring(0, 12)}...`);
  const bobLogin = await UserService.login('seed.bob@feirinha.dev', SEED_PASSWORD, DEVICES.mobile_android);
  log(`Bob mobile login — token: ${(bobLogin as any).sessionToken?.substring(0, 12)}...`);
  await UserService.login('seed.diana@feirinha.dev', SEED_PASSWORD, DEVICES.desktop_chrome);
  await UserService.login('seed.diana@feirinha.dev', SEED_PASSWORD, DEVICES.mobile_android);
  log('Diana: 2 active sessions (desktop + mobile)');

  // ── 4. Historical login attempts — 30 days ────────────────────────────────
  section('4. Historical login attempts (30 days)');

  // Normal daily successful logins for Alice (desktop) and Bob (mobile) — 2–5/day.
  // Attacker brute-force pattern: escalates in the last 7 days.
  let loginAttemptCount = 0;
  const attackerLoginAttempts: string[] = []; // IDs from the last-7-day spike

  for (let day = DAYS; day >= 0; day--) {
    const base = daysAgo(day);

    // Alice: 2–4 successful logins per day
    const aliceCount = rand(2, 4);
    for (let i = 0; i < aliceCount; i++) {
      await insertLoginAttempt(alice, 'seed.alice@feirinha.dev', true, null, desktopDevice.id,
        new Date(base.getTime() + rand(28_800_000, 72_000_000))); // 8 am – 8 pm
    }
    loginAttemptCount += aliceCount;

    // Bob: 1–3 successful logins per day
    const bobCount = rand(1, 3);
    for (let i = 0; i < bobCount; i++) {
      await insertLoginAttempt(bob, 'seed.bob@feirinha.dev', true, null, mobileDevice.id,
        new Date(base.getTime() + rand(21_600_000, 79_200_000)));
    }
    loginAttemptCount += bobCount;

    // Diana: 1 laptop login per day
    await insertLoginAttempt(diana, 'seed.diana@feirinha.dev', true, null, laptopDevice.id,
      new Date(base.getTime() + rand(32_400_000, 64_800_000)));
    loginAttemptCount++;

    // Attacker: low-level noise (1–2 failed attempts) every day
    const noiseCount = rand(1, 2);
    for (let i = 0; i < noiseCount; i++) {
      const at = await insertLoginAttempt(carlos, 'seed.carlos@feirinha.dev', false, 'Invalid password',
        attackerDevice.id, new Date(base.getTime() + rand(0, 86_400_000)));
      if (day <= 7) attackerLoginAttempts.push(at.id);
    }
    loginAttemptCount += noiseCount;

    // Last 7 days: escalating brute-force on Carlos (5–15 attempts/day)
    if (day <= 7) {
      const bruteCount = rand(5, 15);
      for (let i = 0; i < bruteCount; i++) {
        const at = await insertLoginAttempt(carlos, 'seed.carlos@feirinha.dev', false, 'Invalid password',
          attackerDevice.id, new Date(base.getTime() + rand(0, 86_400_000)));
        attackerLoginAttempts.push(at.id);
      }
      loginAttemptCount += bruteCount;

      // Tor device also attempting on Bob
      const torCount = rand(2, 6);
      for (let i = 0; i < torCount; i++) {
        await insertLoginAttempt(bob, 'seed.bob@feirinha.dev', false, 'Invalid password',
          torDevice.id, new Date(base.getTime() + rand(0, 86_400_000)));
      }
      loginAttemptCount += torCount;
    }

    // Credential stuffing: 2–5 unknown-email attempts per day from attacker
    const stuffCount = rand(2, 5);
    for (let i = 0; i < stuffCount; i++) {
      await insertLoginAttempt(null, `unknown${i}@example.com`, false, 'user_not_found',
        attackerDevice.id, new Date(base.getTime() + rand(0, 86_400_000)));
    }
    loginAttemptCount += stuffCount;
  }
  log(`Inserted ${loginAttemptCount} login attempts across ${DAYS + 1} days`);

  // ── 5. Revoked sessions — historical ─────────────────────────────────────
  section('5. Historical revoked sessions');
  const revokedReasons = ['suspicious_device', 'manual_revoke', 'ip_change', 'session_expired'];
  const revokedUsers   = [alice, bob, carlos, diana];
  let revokedCount = 0;

  for (let day = DAYS; day >= 1; day--) {
    // 1–3 revoked sessions per day, escalating in the attack window
    const count = day <= 7 ? rand(2, 5) : rand(0, 2);
    for (let i = 0; i < count; i++) {
      const uid    = revokedUsers[rand(0, revokedUsers.length - 1)];
      const reason = revokedReasons[rand(0, revokedReasons.length - 1)];
      const createdAt = daysAgo(day, rand(0, 43_200_000));
      const revokedAt = new Date(createdAt.getTime() + rand(300_000, 7_200_000));
      await insertRevokedSession(uid, desktopDevice.id, createdAt, revokedAt, reason,
        DEVICES.attacker_device.ip, 'desktop');
      revokedCount++;
    }
  }
  log(`Inserted ${revokedCount} revoked sessions`);

  // ── 6. Account lockouts — historical ─────────────────────────────────────
  section('6. Account lockouts');
  const now = new Date();

  // Carlos: 3 historical lockouts — 2 expired (auto), 1 manually unlocked by alice (admin)
  for (let i = 1; i <= 2; i++) {
    const lockedAt    = daysAgo(rand(8, 28));
    const lockedUntil = new Date(lockedAt.getTime() + 30 * 60_000); // already expired
    await prisma.usuarioLockout.create({
      data: { usuario_id: carlos, locked_at: lockedAt, locked_until: lockedUntil,
              device_detail_id: attackerDevice.id, locked_by: null },
    });
  }
  // One lockout manually unlocked by alice (admin) 6 days ago
  const carlosLock6d = daysAgo(6);
  await prisma.usuarioLockout.create({
    data: {
      usuario_id: carlos, locked_at: carlosLock6d,
      locked_until: new Date(carlosLock6d.getTime() + 60 * 60_000),
      device_detail_id: attackerDevice.id, locked_by: null,
      unlocked_at: daysAgo(6, 20 * 60_000), unlocked_by: alice,
    },
  });
  // Active lockout for Carlos (system-triggered, no locked_by)
  await prisma.usuarioLockout.create({
    data: { usuario_id: carlos, locked_at: daysAgo(0, -60_000),
            locked_until: new Date(now.getTime() + 25 * 60_000),
            device_detail_id: attackerDevice.id },
  });
  log('Carlos: 2 expired lockouts + 1 manually unlocked by admin + 1 active (25 min remaining)');

  // Alice: one expired lockout (2 days ago), manually unlocked by herself
  const aliceLock2d = daysAgo(2);
  await prisma.usuarioLockout.create({
    data: {
      usuario_id: alice, locked_at: aliceLock2d,
      locked_until: new Date(aliceLock2d.getTime() + 30 * 60_000),
      device_detail_id: attackerDevice.id,
      unlocked_at: daysAgo(2, 10 * 60_000), unlocked_by: alice,
    },
  });
  log('Alice: 1 expired lockout (2 days ago, self-unlocked)');

  // Bob: one active lockout from Tor device (system-triggered)
  await prisma.usuarioLockout.create({
    data: { usuario_id: bob, locked_at: daysAgo(0, -10 * 60_000),
            locked_until: new Date(now.getTime() + 20 * 60_000),
            device_detail_id: torDevice.id },
  });
  log('Bob: 1 active lockout (20 min remaining, Tor device)');

  // ── 7. Two-factor attempts ─────────────────────────────────────────────────
  section('7. Two-factor attempts');

  // ── Alice: mobile app 2FA lifecycle ───────────────────────────────────────
  await prisma.twoFactorAttempt.createMany({ data: [
    { usuario_id: alice, device_detail_id: desktopDevice.id, attempt_type: 'setup',
      method: 'app', success: true, created_at: daysAgo(20) },
    { usuario_id: alice, device_detail_id: desktopDevice.id, attempt_type: 'verify',
      method: 'app', success: true, created_at: daysAgo(20, 2 * 60_000) },
    { usuario_id: alice, device_detail_id: desktopDevice.id, attempt_type: 'disable',
      method: 'app', success: true, created_at: daysAgo(10) },
    { usuario_id: alice, device_detail_id: desktopDevice.id, attempt_type: 'setup',
      method: 'app', success: true, created_at: daysAgo(5) },
    { usuario_id: alice, device_detail_id: desktopDevice.id, attempt_type: 'verify',
      method: 'app', success: true, created_at: daysAgo(5, 2 * 60_000) },
    { usuario_id: alice, device_detail_id: desktopDevice.id, attempt_type: 'regenerate_backup_codes',
      method: 'app', success: true, created_at: daysAgo(4) },
  ]});
  // Regular app logins spread over last 30 days
  for (let day = DAYS; day >= 1; day -= rand(3, 7)) {
    await prisma.twoFactorAttempt.create({
      data: { usuario_id: alice, device_detail_id: desktopDevice.id,
              attempt_type: 'login', method: 'app', success: true,
              created_at: daysAgo(day, rand(0, 43_200_000)) },
    });
  }
  // Alice also uses email OTP occasionally (last 3 days)
  for (let day = 3; day >= 1; day--) {
    await prisma.twoFactorAttempt.create({
      data: { usuario_id: alice, device_detail_id: desktopDevice.id,
              attempt_type: 'login', method: 'email', success: true,
              created_at: daysAgo(day, rand(0, 43_200_000)) },
    });
  }
  log('Alice: mobile setup→verify→logins (app) + email OTP logins (last 3d)');

  // ── Bob: email OTP only — attacker tries to brute-force it ────────────────
  // Bob's legitimate email OTP logins (last 14 days)
  for (let day = 14; day >= 1; day -= rand(2, 4)) {
    await prisma.twoFactorAttempt.create({
      data: { usuario_id: bob, device_detail_id: mobileDevice.id,
              attempt_type: 'login', method: 'email', success: true,
              created_at: daysAgo(day, rand(0, 43_200_000)) },
    });
  }
  // Attacker tries email OTP brute-force (last 7 days)
  for (let day = 7; day >= 0; day--) {
    const count = rand(1, 4);
    for (let i = 0; i < count; i++) {
      await prisma.twoFactorAttempt.create({
        data: { usuario_id: bob, device_detail_id: attackerDevice.id,
                attempt_type: 'login', method: 'email', success: false,
                failure_reason: 'Invalid email OTP',
                created_at: daysAgo(day, rand(0, 86_400_000)) },
      });
    }
  }
  log('Bob: email OTP logins (legitimate) + failed email OTP brute-force from attacker (last 7d)');

  // ── Carlos: mobile 2FA with backup codes + recovery ───────────────────────
  await prisma.twoFactorAttempt.createMany({ data: [
    { usuario_id: carlos, device_detail_id: desktopDevice.id, attempt_type: 'setup',
      method: 'app', success: true, created_at: daysAgo(25) },
    { usuario_id: carlos, device_detail_id: desktopDevice.id, attempt_type: 'verify',
      method: 'app', success: true, created_at: daysAgo(25, 2 * 60_000) },
  ]});
  // Failed backup code attempts during the attack window
  for (let i = 0; i < 3; i++) {
    await prisma.twoFactorAttempt.create({
      data: { usuario_id: carlos, device_detail_id: attackerDevice.id,
              attempt_type: 'backup_code_login', method: 'backup_code', success: false,
              failure_reason: 'Invalid backup code',
              created_at: daysAgo(rand(4, 5), rand(0, 86_400_000)) },
    });
  }
  // One used (consumed) backup code login
  await prisma.twoFactorAttempt.create({
    data: { usuario_id: carlos, device_detail_id: desktopDevice.id,
            attempt_type: 'backup_code_used', method: 'backup_code',
            success: true, created_at: daysAgo(3, 1 * 60_000) },
  });
  // Recovery flow
  await prisma.twoFactorAttempt.createMany({ data: [
    { usuario_id: carlos, device_detail_id: null, attempt_type: 'recovery_request',
      method: 'app', success: true, created_at: daysAgo(3, 5 * 60_000) },
    { usuario_id: carlos, device_detail_id: null, attempt_type: 'recovery_verify',
      method: 'app', success: false, failure_reason: 'Invalid password',
      created_at: daysAgo(3, 8 * 60_000) },
    { usuario_id: carlos, device_detail_id: null, attempt_type: 'recovery_verify',
      method: 'app', success: true, created_at: daysAgo(3, 10 * 60_000) },
  ]});
  log('Carlos: mobile setup → backup code attacks → backup code used → recovery');

  // ── Diana: both mobile app + email OTP ────────────────────────────────────
  await prisma.twoFactorAttempt.createMany({ data: [
    { usuario_id: diana, device_detail_id: mobileDevice.id, attempt_type: 'setup',
      method: 'app', success: true, created_at: daysAgo(8) },
    { usuario_id: diana, device_detail_id: mobileDevice.id, attempt_type: 'verify',
      method: 'app', success: true, created_at: daysAgo(8, 2 * 60_000) },
    // Email 2FA setup
    { usuario_id: diana, device_detail_id: mobileDevice.id, attempt_type: 'login',
      method: 'app', success: true, created_at: daysAgo(5) },
    { usuario_id: diana, device_detail_id: mobileDevice.id, attempt_type: 'login',
      method: 'email', success: true, created_at: daysAgo(3) },
    { usuario_id: diana, device_detail_id: laptopDevice.id, attempt_type: 'login',
      method: 'email', success: true, created_at: daysAgo(1) },
    { usuario_id: diana, device_detail_id: laptopDevice.id, attempt_type: 'login',
      method: 'app', success: true, created_at: daysAgo(0, -3_600_000) },
  ]});
  log('Diana: mobile setup → logins via app + email OTP alternating');

  // ── 7b. Email OTP records (two_factor_email_otp) ──────────────────────────
  section('7b. Email OTP records');

  // Represent historical OTPs that were sent and consumed during login.
  // In production these are created by the login flow; here we seed them as
  // used (used_at set) so the table has realistic history data.
  const emailOtpData: { usuario_id: string; days_ago: number }[] = [
    // Bob — active email-only user, one OTP per login attempt over last 14 days
    ...Array.from({ length: 8 }, (_, i) => ({ usuario_id: bob,   days_ago: 14 - i * rand(1, 2) })),
    // Alice — used email OTP on a few logins (last 3 days active)
    { usuario_id: alice, days_ago: 3 },
    { usuario_id: alice, days_ago: 2 },
    { usuario_id: alice, days_ago: 1 },
    // Diana — alternates; used email OTP on 3 of her recent logins
    { usuario_id: diana, days_ago: 3 },
    { usuario_id: diana, days_ago: 1 },
  ];

  let emailOtpCount = 0;
  for (const { usuario_id, days_ago } of emailOtpData) {
    const sentAt    = daysAgo(days_ago, rand(0, 43_200_000));
    const usedAt    = new Date(sentAt.getTime() + rand(30_000, 300_000)); // used 30s–5min after sent
    const codeHash  = await bcrypt.hash(String(Math.floor(100000 + Math.random() * 900000)), 10);
    await prisma.twoFactorEmailOtp.create({
      data: {
        usuario_id,
        code_hash:  codeHash,
        expires_at: new Date(sentAt.getTime() + 10 * 60_000),
        created_at: sentAt,
        used_at:    usedAt,
      },
    });
    emailOtpCount++;
  }
  // One unused (expired) OTP for Bob — represents a code he requested but never used
  const expiredSentAt = daysAgo(5, rand(0, 3_600_000));
  await prisma.twoFactorEmailOtp.create({
    data: {
      usuario_id: bob,
      code_hash:  await bcrypt.hash('000000', 10),
      expires_at: new Date(expiredSentAt.getTime() + 10 * 60_000), // already past
      created_at: expiredSentAt,
      used_at:    null,
    },
  });
  emailOtpCount++;
  log(`Email OTP records: ${emailOtpCount} (${emailOtpCount - 1} consumed, 1 expired-unused)`);

  // ── 8. Password resets ────────────────────────────────────────────────────
  section('8. Password reset tokens & attempts');

  // Alice: valid unused token
  const aliceResetToken = await createPasswordResetToken(alice, 3600);
  log(`Alice: active password reset token (${aliceResetToken.substring(0, 12)}...)`);

  // Bob: used token (2 days ago)
  await createPasswordResetToken(bob, 3600);
  await prisma.passwordResetToken.updateMany({ where: { usuario_id: bob, used_at: null },
    data: { used_at: daysAgo(2) } });
  log('Bob: consumed password reset token');

  // Carlos: revoked token
  await createPasswordResetToken(carlos, 3600);
  await prisma.passwordResetToken.updateMany({
    where: { usuario_id: carlos, revoked: false, used_at: null },
    data: { revoked: true, revoked_by: carlos, revoked_at: daysAgo(1) },
  });
  log('Carlos: revoked password reset token');

  // Password reset attempts spread over 30 days
  for (let day = DAYS; day >= 0; day--) {
    const baseTs = daysAgo(day, rand(0, 86_400_000));
    // Alice: legitimate resets (~every 3rd day)
    if (rand(0, 2) === 0) {
      await prisma.passwordResetAttempt.create({
        data: { usuario_id: alice, email: 'seed.alice@feirinha.dev',
                success: true, ip_address: DEVICES.desktop_chrome.ip,
                device_detail_asking_id: desktopDevice.id, attempted_at: baseTs },
      });
    }
    // Bob: occasional legitimate attempt (~every 5th day)
    if (rand(0, 4) === 0) {
      await prisma.passwordResetAttempt.create({
        data: { usuario_id: bob, email: 'seed.bob@feirinha.dev',
                success: true, ip_address: DEVICES.mobile_android.ip,
                device_detail_asking_id: mobileDevice.id, attempted_at: new Date(baseTs.getTime() + 500) },
      });
    }
    // Carlos: failed reset attempts — wrong token during attack window
    if (day <= 7) {
      await prisma.passwordResetAttempt.create({
        data: { usuario_id: carlos, email: 'seed.carlos@feirinha.dev',
                success: false, failure_reason: 'invalid_token',
                ip_address: DEVICES.attacker_device.ip,
                device_detail_asking_id: attackerDevice.id,
                attempted_at: new Date(baseTs.getTime() + 200) },
      });
    }
    // Attacker enumeration: unknown email probes
    if (day <= 7) {
      await prisma.passwordResetAttempt.create({
        data: { usuario_id: null, email: 'notauser@example.com',
                success: false, failure_reason: 'user_not_found',
                ip_address: DEVICES.attacker_device.ip,
                device_detail_asking_id: attackerDevice.id,
                attempted_at: new Date(baseTs.getTime() + 1000) },
      });
    }
  }
  log('Password reset attempts distributed over 30 days (alice, bob, carlos, attacker enumeration)');

  // ── 9. Two-factor recovery ────────────────────────────────────────────────
  section('9. Two-factor recovery requests');

  // Bob: pending recovery (valid for 1 hour from now)
  const bobRecoveryToken = `seed-recovery-bob-${Date.now()}`;
  await prisma.twoFactorRecovery.create({
    data: {
      usuario_id: bob,
      token_hash: await bcrypt.hash(bobRecoveryToken, 10),
      status: 'pending',
      expires_at: new Date(Date.now() + 3_600_000),
    },
  });
  log('Bob: pending 2FA recovery request (bcrypt-hashed token)');

  // Alice: completed recovery (5 days ago) — also an older expired one (15 days ago)
  await prisma.twoFactorRecovery.create({
    data: {
      usuario_id: alice,
      token_hash: await bcrypt.hash(`seed-recovery-alice-old-${Date.now()}`, 10),
      status: 'expired',
      expires_at: daysAgo(15),
    },
  });
  await prisma.twoFactorRecovery.create({
    data: {
      usuario_id: alice,
      token_hash: await bcrypt.hash(`seed-recovery-alice-${Date.now()}`, 10),
      status: 'completed',
      expires_at: daysAgo(5, 3_600_000),
      completed_at: daysAgo(5, 1_800_000),
    },
  });
  log('Alice: 1 expired + 1 completed 2FA recovery (5 days ago)');

  // Carlos: expired recovery (requested 3 days ago, now completed via recovery_verify above)
  await prisma.twoFactorRecovery.create({
    data: {
      usuario_id: carlos,
      token_hash: await bcrypt.hash(`seed-recovery-carlos-${Date.now()}`, 10),
      status: 'completed',
      expires_at: daysAgo(3, 3_600_000),
      completed_at: daysAgo(3, 10 * 60_000),
    },
  });
  log('Carlos: completed 2FA recovery (3 days ago, matching recovery_verify attempt)');

  // ── 10. Forbidden devices ─────────────────────────────────────────────────
  section('10. Forbidden devices');

  await DeviceSecurityService.forbidDevice({ usuarioId: alice,  deviceDetailId: attackerDevice.id });
  await DeviceSecurityService.forbidDevice({ usuarioId: alice,  deviceDetailId: torDevice.id });
  log('Alice: forbidden attacker + Tor devices');

  await DeviceSecurityService.forbidDevice({ usuarioId: carlos, deviceDetailId: attackerDevice.id });
  log('Carlos: forbidden attacker device');

  await DeviceSecurityService.forbidDevice({ usuarioId: diana,  deviceDetailId: torDevice.id });
  log('Diana: forbidden Tor device');

  // Bob forbid then unforbid (audit trail)
  await DeviceSecurityService.forbidDevice({ usuarioId: bob, deviceDetailId: attackerDevice.id });
  await DeviceSecurityService.unforbidDevice({
    usuarioId: bob, deviceDetailId: attackerDevice.id, unforbiddenBy: bob,
  });
  log('Bob: forbidden then unforbidden attacker device (soft-delete audit trail)');

  // ── 11. Suspicious activity — historical ──────────────────────────────────
  section('11. Historical suspicious device activity (30 days) — comprehensive threat scenarios');

  let suspCount = 0;

  // ═══ 11.1 Brute Force Attack Pattern (Carlos) — HIGH SEVERITY ═══
  const carlosBruteForceLogins = await prisma.loginAttempt.findMany({
    where: { 
      usuario_id: carlos, 
      device_detail_id: attackerDevice.id, 
      success: false,
      attempt_time: { gte: daysAgo(7) },
    },
    orderBy: { attempt_time: 'asc' },
    take: 35,
    select: { id: true, attempt_time: true },
  });

  // Early attempts (days 7-5): lower risk, pattern detection phase
  for (let i = 0; i < Math.min(10, carlosBruteForceLogins.length); i++) {
    const la = carlosBruteForceLogins[i];
    await insertSuspiciousActivity(attackerDevice.id, la.attempt_time, {
      loginAttemptId: la.id,
      usuarioId: carlos,
      ipAddress: DEVICES.attacker_device.ip,
      riskScore: rand(4, 6),
      reason: 'brute_force_pattern_detected',
      autoActionTaken: 'rate_limited',
    });
    suspCount++;
  }

  // Middle attempts (days 4-2): escalating severity
  for (let i = 10; i < Math.min(20, carlosBruteForceLogins.length); i++) {
    const la = carlosBruteForceLogins[i];
    await insertSuspiciousActivity(attackerDevice.id, la.attempt_time, {
      loginAttemptId: la.id,
      usuarioId: carlos,
      ipAddress: DEVICES.attacker_device.ip,
      riskScore: rand(7, 8),
      reason: 'brute_force_attack',
      autoActionTaken: 'temporary_ip_block',
    });
    suspCount++;
  }

  // Final attempts (last 2 days): critical severity, device blacklisted
  for (let i = 20; i < carlosBruteForceLogins.length; i++) {
    const la = carlosBruteForceLogins[i];
    const isReviewed = rand(0, 2) === 0; // ~33% reviewed by admin
    await insertSuspiciousActivity(attackerDevice.id, la.attempt_time, {
      loginAttemptId: la.id,
      usuarioId: carlos,
      ipAddress: DEVICES.attacker_device.ip,
      riskScore: rand(9, 10),
      reason: 'brute_force_critical',
      autoActionTaken: 'device_blacklisted',
      reviewedBy: isReviewed ? alice : undefined,
      reviewedAt: isReviewed ? new Date(la.attempt_time.getTime() + rand(3600_000, 86400_000)) : undefined,
    });
    suspCount++;
  }
  log(`  Brute force pattern (Carlos): ${carlosBruteForceLogins.length} events (risk 4-10)`);

  // ═══ 11.2 Tor Network Access (Bob) — MEDIUM-HIGH SEVERITY ═══
  const bobTorLogins = await prisma.loginAttempt.findMany({
    where: { 
      usuario_id: bob, 
      device_detail_id: torDevice.id, 
      success: false,
      attempt_time: { gte: daysAgo(7) },
    },
    orderBy: { attempt_time: 'asc' },
    select: { id: true, attempt_time: true },
  });

  for (const la of bobTorLogins) {
    const isReviewed = rand(0, 3) === 0; // ~25% reviewed
    await insertSuspiciousActivity(torDevice.id, la.attempt_time, {
      loginAttemptId: la.id,
      usuarioId: bob,
      ipAddress: DEVICES.tor_device.ip,
      riskScore: rand(6, 8),
      reason: 'tor_network_access',
      autoActionTaken: 'additional_verification_required',
      reviewedBy: isReviewed ? diana : undefined,
      reviewedAt: isReviewed ? new Date(la.attempt_time.getTime() + rand(7200_000, 172800_000)) : undefined,
    });
    suspCount++;
  }
  log(`  Tor network access (Bob): ${bobTorLogins.length} events (risk 6-8)`);

  // ═══ 11.3 Credential Stuffing — CRITICAL SEVERITY ═══
  const credentialStuffingLogins = await prisma.loginAttempt.findMany({
    where: { 
      usuario_id: null,
      failure_reason: 'user_not_found',
      device_detail_id: attackerDevice.id,
      attempt_time: { gte: daysAgo(30) },
    },
    orderBy: { attempt_time: 'asc' },
    take: 50,
    select: { id: true, attempt_time: true },
  });

  for (const la of credentialStuffingLogins) {
    const isLast7Days = la.attempt_time >= daysAgo(7);
    await insertSuspiciousActivity(attackerDevice.id, la.attempt_time, {
      loginAttemptId: la.id,
      ipAddress: DEVICES.attacker_device.ip,
      riskScore: isLast7Days ? rand(8, 10) : rand(5, 7),
      reason: 'credential_stuffing',
      autoActionTaken: isLast7Days ? 'account_enumeration_blocked' : 'rate_limited',
      reviewedBy: isLast7Days && rand(0, 1) === 0 ? alice : undefined,
      reviewedAt: isLast7Days && rand(0, 1) === 0 ? new Date(la.attempt_time.getTime() + rand(3600_000, 43200_000)) : undefined,
    });
    suspCount++;
  }
  log(`  Credential stuffing: ${credentialStuffingLogins.length} events (risk 5-10)`);

  // ═══ 11.4 2FA Bypass Attempts — HIGH SEVERITY ═══
  const failedTfa = await prisma.twoFactorAttempt.findMany({
    where: { 
      success: false, 
      device_detail_id: attackerDevice.id,
      created_at: { gte: daysAgo(7) },
    },
    orderBy: { created_at: 'asc' },
    select: { id: true, created_at: true, attempt_type: true },
  });

  for (const tfa of failedTfa) {
    const isCritical = tfa.attempt_type === 'backup_code_login';
    await insertSuspiciousActivity(attackerDevice.id, tfa.created_at, {
      twoFactorAttemptId: tfa.id,
      usuarioId: alice,
      ipAddress: DEVICES.attacker_device.ip,
      riskScore: isCritical ? rand(8, 9) : rand(6, 7),
      reason: isCritical ? '2fa_backup_code_brute_force' : '2fa_bypass_attempt',
      autoActionTaken: isCritical ? 'account_locked' : 'rate_limited',
      reviewedBy: isCritical ? diana : undefined,
      reviewedAt: isCritical ? new Date(tfa.created_at.getTime() + rand(1800_000, 7200_000)) : undefined,
    });
    suspCount++;
  }
  log(`  2FA bypass attempts: ${failedTfa.length} events (risk 6-9)`);

  // ═══ 11.5 Password Reset Abuse — MEDIUM SEVERITY ═══
  const suspiciousResets = await prisma.passwordResetAttempt.findMany({
    where: { 
      usuario_id: carlos,
      success: false,
      device_detail_asking_id: attackerDevice.id,
      attempted_at: { gte: daysAgo(7) },
    },
    orderBy: { attempted_at: 'asc' },
    select: { id: true, attempted_at: true },
  });

  for (const pra of suspiciousResets) {
    await insertSuspiciousActivity(attackerDevice.id, pra.attempted_at, {
      passwordResetAttemptId: pra.id,
      ipAddress: DEVICES.attacker_device.ip,
      riskScore: rand(5, 7),
      reason: 'password_reset_abuse',
      autoActionTaken: 'rate_limited',
    });
    suspCount++;
  }
  log(`  Password reset abuse: ${suspiciousResets.length} events (risk 5-7)`);

  // ═══ 11.6 Session Hijacking / IP Rotation — CRITICAL SEVERITY ═══
  const revokedSessions = await prisma.sessao.findMany({
    where: { 
      revoked: true,
      revoked_reason: { in: ['ip_change', 'suspicious_device'] },
      revoked_at: { gte: daysAgo(30) },
    },
    orderBy: { revoked_at: 'asc' },
    take: 25,
    select: { id: true, revoked_at: true, revoked_reason: true, usuario_id: true, ip_address: true },
  });

  for (const sess of revokedSessions) {
    const isCritical = sess.revoked_reason === 'suspicious_device';
    await insertSuspiciousActivity(attackerDevice.id, sess.revoked_at!, {
      sessaoId: sess.id,
      usuarioId: sess.usuario_id,
      ipAddress: sess.ip_address ?? DEVICES.attacker_device.ip,
      riskScore: isCritical ? rand(9, 10) : rand(7, 8),
      reason: isCritical ? 'session_hijacking_detected' : 'ip_rotation',
      autoActionTaken: 'session_revoked',
      reviewedBy: rand(0, 2) === 0 ? alice : undefined,
      reviewedAt: rand(0, 2) === 0 ? new Date(sess.revoked_at!.getTime() + rand(3600_000, 14400_000)) : undefined,
    });
    suspCount++;
  }
  log(`  Session hijacking/IP rotation: ${revokedSessions.length} events (risk 7-10)`);

  // ═══ 11.7 Account Enumeration — LOW-MEDIUM SEVERITY ═══
  const enumerationAttempts = await prisma.loginAttempt.findMany({
    where: { 
      usuario_id: null,
      success: false,
      device_detail_id: attackerDevice.id,
      attempt_time: { gte: daysAgo(14), lte: daysAgo(8) },
    },
    orderBy: { attempt_time: 'asc' },
    take: 20,
    select: { id: true, attempt_time: true },
  });

  for (const la of enumerationAttempts) {
    await insertSuspiciousActivity(attackerDevice.id, la.attempt_time, {
      loginAttemptId: la.id,
      ipAddress: DEVICES.attacker_device.ip,
      riskScore: rand(3, 5),
      reason: 'account_enumeration',
      autoActionTaken: 'account_enumeration_blocked',
    });
    suspCount++;
  }
  log(`  Account enumeration: ${enumerationAttempts.length} events (risk 3-5)`);

  // ═══ 11.8 Rapid-Fire Requests (API Abuse) — MEDIUM SEVERITY ═══
  // Link to user_activity_log entries with 403/429 status codes
  const forbiddenActivities = await prisma.userActivityLog.findMany({
    where: { 
      device_detail_id: attackerDevice.id,
      status_code: { in: [403, 429] },
      timestamp: { gte: daysAgo(7) },
    },
    orderBy: { timestamp: 'asc' },
    take: 15,
    select: { id: true, timestamp: true, status_code: true, usuario_id: true, ip_address: true },
  });

  for (const activity of forbiddenActivities) {
    await insertSuspiciousActivity(attackerDevice.id, activity.timestamp, {
      forbiddenUserActivityLogId: activity.id,
      usuarioId: activity.usuario_id ?? undefined,
      ipAddress: activity.ip_address ?? DEVICES.attacker_device.ip,
      riskScore: activity.status_code === 429 ? rand(6, 7) : rand(5, 6),
      reason: activity.status_code === 429 ? 'rate_limit_exceeded' : 'unauthorized_access_attempt',
      autoActionTaken: activity.status_code === 429 ? 'rate_limited' : 'request_blocked',
    });
    suspCount++;
  }
  log(`  API abuse (403/429): ${forbiddenActivities.length} events (risk 5-7)`);

  // ═══ 11.9 Geolocation Anomaly (simulated) — MEDIUM SEVERITY ═══
  // Legitimate users suddenly accessing from known malicious IPs
  const legitimateUsers = [alice, bob, diana];
  for (let day = 15; day >= 8; day--) {
    if (rand(0, 2) === 0) { // ~33% of days have geo anomalies
      const targetUser = legitimateUsers[rand(0, legitimateUsers.length - 1)];
      const loginAttempt = await prisma.loginAttempt.findFirst({
        where: { 
          usuario_id: targetUser,
          success: true,
          attempt_time: { 
            gte: daysAgo(day),
            lte: daysAgo(day - 1),
          },
        },
        orderBy: { attempt_time: 'desc' },
        select: { id: true, attempt_time: true },
      });

      if (loginAttempt) {
        await insertSuspiciousActivity(attackerDevice.id, loginAttempt.attempt_time, {
          loginAttemptId: loginAttempt.id,
          usuarioId: diana,
          ipAddress: DEVICES.attacker_device.ip,
          riskScore: rand(5, 7),
          reason: 'geolocation_anomaly',
          autoActionTaken: 'additional_verification_required',
        });
        suspCount++;
      }
    }
  }
  log(`  Geolocation anomalies: ~${Math.floor(suspCount * 0.05)} events (risk 5-7)`);

  // ═══ 11.10 Impossible Travel Detection — HIGH SEVERITY ═══
  // User appears to log in from two distant locations within minutes
  for (let i = 0; i < 3; i++) {
    const targetUser = legitimateUsers[rand(0, legitimateUsers.length - 1)];
    const baseTime = daysAgo(rand(10, 20), rand(0, 43200_000));
    
    // First login (legitimate location)
    const login1 = await insertLoginAttempt(
      targetUser,
      SEED_USERS.find(u => createdUsers[u.email] === targetUser)!.email,
      true,
      null,
      desktopDevice.id,
      baseTime,
    );

    // Second login (suspicious location, 10 minutes later)
    const login2 = await insertLoginAttempt(
      targetUser,
      SEED_USERS.find(u => createdUsers[u.email] === targetUser)!.email,
      true,
      null,
      attackerDevice.id,
      new Date(baseTime.getTime() + 600_000),
    );

    // Create suspicious activity for the impossible travel
    await insertSuspiciousActivity(attackerDevice.id, login2.attempt_time, {
      loginAttemptId: login2.id,
      usuarioId: eve,
      ipAddress: DEVICES.attacker_device.ip,
      riskScore: rand(8, 9),
      reason: 'impossible_travel',
      autoActionTaken: 'session_revoked',
      reviewedBy: alice,
      reviewedAt: new Date(login2.attempt_time.getTime() + rand(3600_000, 10800_000)),
    });
    suspCount++;
  }
  log(`  Impossible travel: 3 events (risk 8-9)`);

  // ═══ 11.11 Suspicious User Agent / Automation Detection — MEDIUM SEVERITY ═══
  // Detecting headless browsers, bots, or automation tools
  for (let day = 10; day >= 1; day -= 2) {
    const targetUser = legitimateUsers[rand(0, legitimateUsers.length - 1)];
    const baseTime = daysAgo(day, rand(0, 43200_000));
    
    // Rapid-fire requests with suspicious User-Agent patterns
    const suspiciousUA = await insertLoginAttempt(
      targetUser,
      SEED_USERS.find(u => createdUsers[u.email] === targetUser)!.email,
      false,
      'rate_limit_exceeded',
      attackerDevice.id,
      baseTime,
    );

    await insertSuspiciousActivity(attackerDevice.id, baseTime, {
      loginAttemptId: suspiciousUA.id,
      usuarioId: bob,
      ipAddress: DEVICES.attacker_device.ip,
      riskScore: rand(5, 7),
      reason: 'bot_detected',
      autoActionTaken: 'rate_limited',
    });
    suspCount++;
  }
  log(`  Bot/automation detection: 5 events (risk 5-7)`);

  // ═══ 11.12 Password Spray Attack — HIGH SEVERITY ═══
  // Attacker tries common password across multiple accounts
  for (let i = 0; i < 4; i++) {
    const targetUser = legitimateUsers[rand(0, legitimateUsers.length - 1)];
    const baseTime = daysAgo(rand(5, 10), rand(0, 43200_000));
    
    const sprayAttempt = await insertLoginAttempt(
      targetUser,
      SEED_USERS.find(u => createdUsers[u.email] === targetUser)!.email,
      false,
      'Invalid password',
      attackerDevice.id,
      baseTime,
    );

    await insertSuspiciousActivity(attackerDevice.id, baseTime, {
      loginAttemptId: sprayAttempt.id,
      ipAddress: DEVICES.attacker_device.ip,
      riskScore: rand(7, 9),
      reason: 'password_spray_attack',
      autoActionTaken: 'temporary_ip_block',
      reviewedBy: rand(0, 1) === 0 ? alice : undefined,
      reviewedAt: rand(0, 1) === 0 ? new Date(baseTime.getTime() + rand(3600_000, 86400_000)) : undefined,
    });
    suspCount++;
  }
  log(`  Password spray attack: 4 events (risk 7-9)`);

  // ═══ 11.13 Time-Based Anomaly — MEDIUM SEVERITY ═══
  // Access at unusual hours (3-5 AM) for typically day-active users
  for (let i = 0; i < 3; i++) {
    const targetUser = legitimateUsers[rand(0, legitimateUsers.length - 1)];
    const unusualTime = daysAgo(rand(5, 15));
    unusualTime.setHours(rand(2, 5), rand(0, 59), 0, 0); // 2-5 AM
    
    const nightLogin = await insertLoginAttempt(
      targetUser,
      SEED_USERS.find(u => createdUsers[u.email] === targetUser)!.email,
      true,
      null,
      desktopDevice.id,
      unusualTime,
    );

    await insertSuspiciousActivity(desktopDevice.id, unusualTime, {
      loginAttemptId: nightLogin.id,
      usuarioId: alice,
      ipAddress: DEVICES.desktop_chrome.ip,
      riskScore: rand(4, 6),
      reason: 'unusual_access_time',
      autoActionTaken: 'additional_verification_required',
    });
    suspCount++;
  }
  log(`  Unusual access time: 3 events (risk 4-6)`);

  // ═══ 11.14 Concurrent Session Anomaly — HIGH SEVERITY ═══
  // User has active sessions from multiple distant locations simultaneously
  for (let i = 0; i < 2; i++) {
    const targetUser = legitimateUsers[rand(0, legitimateUsers.length - 1)];
    const baseTime = daysAgo(rand(8, 18), rand(0, 43200_000));
    
    // Second login while first session still active (suspicious overlap)
    const concurrentLogin = await insertLoginAttempt(
      targetUser,
      SEED_USERS.find(u => createdUsers[u.email] === targetUser)!.email,
      true,
      null,
      attackerDevice.id,
      baseTime,
    );

    await insertSuspiciousActivity(attackerDevice.id, baseTime, {
      loginAttemptId: concurrentLogin.id,
      usuarioId: carlos,
      ipAddress: DEVICES.attacker_device.ip,
      riskScore: rand(7, 8),
      reason: 'concurrent_session_anomaly',
      autoActionTaken: 'additional_verification_required',
      reviewedBy: diana,
      reviewedAt: new Date(baseTime.getTime() + rand(3600_000, 7200_000)),
    });
    suspCount++;
  }
  log(`  Concurrent session anomaly: 2 events (risk 7-8)`);

  // ═══ 11.15 Account Takeover Indicators — CRITICAL SEVERITY ═══
  // Successful login followed by immediate profile/security changes
  for (let i = 0; i < 2; i++) {
    const targetUser = legitimateUsers[rand(0, legitimateUsers.length - 1)];
    const baseTime = daysAgo(rand(12, 20), rand(0, 43200_000));
    
    const suspiciousLogin = await insertLoginAttempt(
      targetUser,
      SEED_USERS.find(u => createdUsers[u.email] === targetUser)!.email,
      true,
      null,
      attackerDevice.id,
      baseTime,
    );

    // Immediate password change or 2FA disable after suspicious login
    await insertSuspiciousActivity(attackerDevice.id, baseTime, {
      loginAttemptId: suspiciousLogin.id,
      usuarioId: diana,
      ipAddress: DEVICES.attacker_device.ip,
      riskScore: rand(9, 10),
      reason: 'account_takeover_indicator',
      autoActionTaken: 'session_revoked',
      reviewedBy: alice,
      reviewedAt: new Date(baseTime.getTime() + rand(1800_000, 3600_000)),
    });
    suspCount++;
  }
  log(`  Account takeover indicators: 2 events (risk 9-10)`);

  // ═══ 11.16 VPN/Proxy Detection — MEDIUM SEVERITY ═══
  // Known VPN/proxy IP ranges being used
  for (let day = 18; day >= 10; day -= 3) {
    const targetUser = legitimateUsers[rand(0, legitimateUsers.length - 1)];
    const baseTime = daysAgo(day, rand(0, 43200_000));
    
    const vpnLogin = await insertLoginAttempt(
      targetUser,
      SEED_USERS.find(u => createdUsers[u.email] === targetUser)!.email,
      true,
      null,
      attackerDevice.id,
      baseTime,
    );

    await insertSuspiciousActivity(attackerDevice.id, baseTime, {
      loginAttemptId: vpnLogin.id,
      usuarioId: eve,
      ipAddress: DEVICES.attacker_device.ip,
      riskScore: rand(5, 6),
      reason: 'vpn_proxy_detected',
      autoActionTaken: 'additional_verification_required',
    });
    suspCount++;
  }
  log(`  VPN/Proxy detection: 3 events (risk 5-6)`);

  // ═══ 11.17 Device Fingerprint Mismatch — HIGH SEVERITY ═══
  // Valid session token used from device with different fingerprint
  const fingerprintMismatchSessions = await prisma.sessao.findMany({
    where: { 
      revoked: true,
      revoked_reason: 'fingerprint_mismatch',
      revoked_at: { gte: daysAgo(30) },
    },
    orderBy: { revoked_at: 'asc' },
    take: 10,
    select: { id: true, revoked_at: true, usuario_id: true, ip_address: true },
  });

  for (const sess of fingerprintMismatchSessions) {
    if (sess.revoked_at && sess.usuario_id) {
      await insertSuspiciousActivity(attackerDevice.id, sess.revoked_at, {
        sessaoId: sess.id,
        usuarioId: sess.usuario_id,
        ipAddress: sess.ip_address ?? DEVICES.attacker_device.ip,
        riskScore: rand(8, 9),
        reason: 'device_fingerprint_mismatch',
        autoActionTaken: 'session_revoked',
      });
      suspCount++;
    }
  }
  log(`  Device fingerprint mismatch: ${fingerprintMismatchSessions.length} events (risk 8-9)`);

  // ═══ 11.18 Failed 2FA Recovery Abuse — CRITICAL SEVERITY ═══
  // Multiple failed recovery attempts suggesting account takeover attempt
  for (let i = 0; i < 2; i++) {
    const targetUser = legitimateUsers[rand(0, legitimateUsers.length - 1)];
    const baseTime = daysAgo(rand(6, 14), rand(0, 43200_000));
    
    const failedRecovery = await prisma.twoFactorAttempt.create({
      data: {
        usuario_id: targetUser,
        device_detail_id: attackerDevice.id,
        attempt_type: 'recovery_verify',
        method: 'app',
        success: false,
        failure_reason: 'Invalid password',
        created_at: baseTime,
      },
    });

    await insertSuspiciousActivity(attackerDevice.id, baseTime, {
      twoFactorAttemptId: failedRecovery.id,
      usuarioId: alice,
      ipAddress: DEVICES.attacker_device.ip,
      riskScore: rand(9, 10),
      reason: '2fa_recovery_abuse',
      autoActionTaken: 'account_locked',
      reviewedBy: diana,
      reviewedAt: new Date(baseTime.getTime() + rand(1800_000, 5400_000)),
    });
    suspCount++;
  }
  log(`  2FA recovery abuse: 2 events (risk 9-10)`);

  // ── IP Spoofing Attempts (X-Forwarded-For, X-Real-IP, CF-Connecting-IP) ──
  log(`\n  • IP Spoofing Detection:`);
  
  // IP spoofing attempts from various attackers trying to fake their IPs
  const ipSpoofingAttempts = [
    {
      timestamp: daysAgo(6),
      attemptedIP: '8.8.8.8',
      realIP: DEVICES.attacker_device.ip,
      headers: ['X-Forwarded-For'],
      reason: 'IP spoofing: Client from ' + DEVICES.attacker_device.ip + ' attempted to spoof IP using headers: X-Forwarded-For (claiming to be 8.8.8.8)',
    },
    {
      timestamp: daysAgo(5),
      attemptedIP: '1.1.1.1',
      realIP: DEVICES.attacker_device.ip,
      headers: ['X-Real-IP'],
      reason: 'IP spoofing: Client from ' + DEVICES.attacker_device.ip + ' attempted to spoof IP using headers: X-Real-IP (claiming to be 1.1.1.1)',
    },
    {
      timestamp: daysAgo(4),
      attemptedIP: '9.9.9.9',
      realIP: DEVICES.tor_device.ip,
      headers: ['CF-Connecting-IP'],
      reason: 'IP spoofing: Client from ' + DEVICES.tor_device.ip + ' attempted to spoof IP using headers: CF-Connecting-IP (claiming to be 9.9.9.9)',
    },
    {
      timestamp: daysAgo(3),
      attemptedIP: '203.0.113.5',
      realIP: DEVICES.attacker_device.ip,
      headers: ['X-Forwarded-For', 'X-Real-IP'],
      reason: 'IP spoofing: Client from ' + DEVICES.attacker_device.ip + ' attempted to spoof IP using headers: X-Forwarded-For, X-Real-IP (claiming to be 203.0.113.5)',
    },
    {
      timestamp: daysAgo(2),
      attemptedIP: '198.51.100.1',
      realIP: DEVICES.attacker_device.ip,
      headers: ['X-Forwarded-For', 'X-Real-IP', 'CF-Connecting-IP'],
      reason: 'IP spoofing: Client from ' + DEVICES.attacker_device.ip + ' attempted to spoof IP using headers: X-Forwarded-For, X-Real-IP, CF-Connecting-IP (claiming to be 198.51.100.1)',
    },
    {
      timestamp: daysAgo(1),
      attemptedIP: '192.0.2.1',
      realIP: DEVICES.tor_device.ip,
      headers: ['X-Forwarded-For'],
      reason: 'IP spoofing: Client from ' + DEVICES.tor_device.ip + ' attempted to spoof IP using headers: X-Forwarded-For (claiming to be 192.0.2.1)',
    },
  ];

  for (const spoof of ipSpoofingAttempts) {
    // IP spoofing attempts typically don't have a registered device
    // (attackers trying to bypass detection), so deviceDetailId is null
    await insertSuspiciousActivity(null, spoof.timestamp, {
      ipAddress: spoof.realIP,
      riskScore: 80, // High risk for IP spoofing
      reason: spoof.reason,
      autoActionTaken: undefined, // No automatic action yet (just logging)
    });
    suspCount++;
  }
  log(`  IP spoofing attempts: ${ipSpoofingAttempts.length} events (risk 80, no device)`);

  // ═══ Summary of suspicious activity categories ═══
  const reviewedCount = await prisma.suspiciousActivityLog.count({
    where: { reviewed_by: { not: null } },
  });
  log(`\nTotal suspicious events: ${suspCount}`);
  log(`  Reviewed by admin: ${reviewedCount} (${Math.round(reviewedCount / suspCount * 100)}%)`);
  log(`  Auto-mitigated: ${suspCount - reviewedCount} (${Math.round((suspCount - reviewedCount) / suspCount * 100)}%)`);
  log(`\nSuspicious Activity Categories:`);
  log(`  • Brute force patterns`);
  log(`  • Tor network access`);
  log(`  • Credential stuffing`);
  log(`  • 2FA bypass attempts`);
  log(`  • Password reset abuse`);
  log(`  • Session hijacking`);
  log(`  • Account enumeration`);
  log(`  • API abuse (rate limiting)`);
  log(`  • Geolocation anomalies`);
  log(`  • Impossible travel`);
  log(`  • Bot/automation detection`);
  log(`  • Password spray attacks`);
  log(`  • Unusual access times`);
  log(`  • Concurrent session anomalies`);
  log(`  • Account takeover indicators`);
  log(`  • VPN/Proxy detection`);
  log(`  • Device fingerprint mismatches`);
  log(`  • 2FA recovery abuse`);
  log(`  • IP spoofing attempts (X-Forwarded-For, etc.)`);

  // ── 11.19. IP Block Management — Historical and Active ───────────────────
  section('11.19. IP Block Management (automatic + manual blocks)');

  let ipBlockCount = 0;

  // ═══ Automatic IP blocks from high-risk threats (last 7 days) ═══
  // These should have been created by the auto-action execution above,
  // but we'll create additional historical blocks for demonstration

  // Attacker IP - multiple automatic blocks over time
  const attackerIPBlocks = [
    { daysAgo: 6, hours: 4, riskScore: 9, reason: 'brute_force_critical' },
    { daysAgo: 4, hours: 24, riskScore: 8, reason: 'password_spray_attack' },
    { daysAgo: 2, hours: 4, riskScore: 7, reason: 'credential_stuffing' },
  ];

  for (const block of attackerIPBlocks) {
    const blockedAt = daysAgo(block.daysAgo);
    const expiresAt = new Date(blockedAt.getTime() + block.hours * 60 * 60 * 1000);
    
    await prisma.ipBlock.create({
      data: {
        ip_address: DEVICES.attacker_device.ip,
        blocked_at: blockedAt,
        expires_at: expiresAt,
        reason: block.reason,
        risk_score: block.riskScore,
        blocked_by: null, // Automatic
        auto_action_log_id: null, // Would be linked if we had the exact auto_action_log ID
      },
    });
    ipBlockCount++;
  }
  log(`  Attacker IP (${DEVICES.attacker_device.ip}): ${attackerIPBlocks.length} automatic blocks (expired)`);

  // Tor exit node - automatic blocks
  const torIPBlocks = [
    { daysAgo: 5, hours: 1, riskScore: 7, reason: 'tor_network_access' },
    { daysAgo: 3, hours: 1, riskScore: 6, reason: 'tor_network_access' },
  ];

  for (const block of torIPBlocks) {
    const blockedAt = daysAgo(block.daysAgo);
    const expiresAt = new Date(blockedAt.getTime() + block.hours * 60 * 60 * 1000);
    
    await prisma.ipBlock.create({
      data: {
        ip_address: DEVICES.tor_device.ip,
        blocked_at: blockedAt,
        expires_at: expiresAt,
        reason: block.reason,
        risk_score: block.riskScore,
        blocked_by: null, // Automatic
      },
    });
    ipBlockCount++;
  }
  log(`  Tor exit node (${DEVICES.tor_device.ip}): ${torIPBlocks.length} automatic blocks (expired)`);

  // ═══ Manual IP blocks by administrators ═══
  
  // Alice manually blocks a known malicious IP (still active)
  const manualBlock1 = await prisma.ipBlock.create({
    data: {
      ip_address: '203.0.113.42', // Known malicious IP from documentation range
      blocked_at: daysAgo(10),
      expires_at: new Date(Date.now() + 14 * 24 * 60 * 60 * 1000), // 14 days from now
      reason: 'Repeated unauthorized access attempts targeting admin panel',
      risk_score: 10,
      blocked_by: alice,
    },
  });
  ipBlockCount++;
  log(`  Manual block by Alice: 203.0.113.42 (active, expires in 14 days)`);

  // Diana manually blocks and then unblocks an IP (false positive)
  const manualBlock2 = await prisma.ipBlock.create({
    data: {
      ip_address: '198.51.100.88',
      blocked_at: daysAgo(8),
      expires_at: new Date(daysAgo(8).getTime() + 7 * 24 * 60 * 60 * 1000), // Would expire in 7 days
      reason: 'Suspected VPN/proxy - unusual access pattern',
      risk_score: 6,
      blocked_by: diana,
      unblocked_at: daysAgo(7),
      unblocked_by: diana,
      unblock_reason: 'False positive - legitimate user traveling abroad',
    },
  });
  ipBlockCount++;
  log(`  Manual block by Diana: 198.51.100.88 (unblocked after 1 day - false positive)`);

  // Bob manually blocks a scanner IP
  const manualBlock3 = await prisma.ipBlock.create({
    data: {
      ip_address: '192.0.2.15',
      blocked_at: daysAgo(15),
      expires_at: daysAgo(8), // Already expired
      reason: 'Automated port scanning detected',
      risk_score: 8,
      blocked_by: bob,
    },
  });
  ipBlockCount++;
  log(`  Manual block by Bob: 192.0.2.15 (expired 8 days ago)`);

  // Alice manually unblocks the attacker IP (after investigation)
  const unblockAttacker = await prisma.ipBlock.create({
    data: {
      ip_address: DEVICES.attacker_device.ip,
      blocked_at: daysAgo(1),
      expires_at: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000), // Would expire in 7 days
      reason: 'Account takeover attempt - immediate containment',
      risk_score: 10,
      blocked_by: alice,
      unblocked_at: daysAgo(0, -3 * 60 * 60 * 1000), // Unblocked 3 hours ago
      unblocked_by: alice,
      unblock_reason: 'Investigation complete - threat neutralized, user password reset',
    },
  });
  ipBlockCount++;
  log(`  Manual block by Alice: ${DEVICES.attacker_device.ip} (unblocked after investigation)`);

  // ═══ Currently active automatic IP block (high risk, recent) ═══
  const activeAutoBlock = await prisma.ipBlock.create({
    data: {
      ip_address: '198.18.0.50', // Another malicious IP
      blocked_at: daysAgo(0, -30 * 60 * 1000), // 30 minutes ago
      expires_at: new Date(Date.now() + 4 * 60 * 60 * 1000), // Expires in 4 hours
      reason: 'brute_force_attack',
      risk_score: 9,
      blocked_by: null, // Automatic
    },
  });
  ipBlockCount++;
  log(`  Active automatic block: 198.18.0.50 (expires in 4 hours, risk 9)`);

  // ═══ Multiple blocks of the same IP over time (persistent threat) ═══
  const persistentThreatIP = '45.33.32.100';
  for (let i = 0; i < 5; i++) {
    const blockedAt = daysAgo(20 - i * 3); // Every 3 days
    const expiresAt = new Date(blockedAt.getTime() + 1 * 60 * 60 * 1000); // 1 hour each
    
    await prisma.ipBlock.create({
      data: {
        ip_address: persistentThreatIP,
        blocked_at: blockedAt,
        expires_at: expiresAt,
        reason: i % 2 === 0 ? 'brute_force_pattern_detected' : 'account_enumeration',
        risk_score: rand(5, 7),
        blocked_by: null, // Automatic
      },
    });
    ipBlockCount++;
  }
  log(`  Persistent threat ${persistentThreatIP}: 5 automatic blocks over 20 days (all expired)`);

  log(`\nTotal IP blocks created: ${ipBlockCount}`);
  log(`  Automatic blocks: ${ipBlockCount - 4}`);
  log(`  Manual blocks (active): 1`);
  log(`  Manual blocks (unblocked): 2`);
  log(`  Manual blocks (expired): 1`);

  // ── 12a. Domain records (imagem, produto, post, compra) — OPTIONAL ────────
  section('12a. Domain records — imagem, produto, post, compra');

  const seedImagens: string[] = [];
  const seedProdutos: string[] = [];
  const seedPosts: string[] = [];
  const seedCompras: string[] = [];

  if (seedEspecie && seedTipo && seedUnidade) {
    try {
      // Imagens — one per active user
      for (const uid of [alice, bob, carlos, diana]) {
        const [row] = await prisma.$queryRaw<{ id: string }[]>`
          INSERT INTO imagem (imagem_url, uploaded_by, file_size, mime_type, approved)
          VALUES (
            ${'https://cdn.feirinha.dev/seed/' + uid + '.jpg'},
            ${uid}::uuid,
            ${rand(50_000, 500_000)},
            'image/jpeg',
            true
          )
          RETURNING id
        `;
        seedImagens.push(row.id);
      }
      log(`Created ${seedImagens.length} seed imagens`);

      // Produtos — 3 per active user
      const produtoOwners = [alice, bob, carlos, diana];
      const produtoNames = ['Tomate Cereja', 'Alface Crespa', 'Cenoura Orgânica', 'Abóbora Moranga',
                            'Brócolis', 'Couve-Flor', 'Pepino', 'Berinjela', 'Pimentão', 'Cebola',
                            'Batata Doce', 'Rabanete'];
      for (let i = 0; i < produtoOwners.length * 3; i++) {
        const owner = produtoOwners[i % produtoOwners.length];
        const certificado = rand(0, 1) === 1;
        const validade = rand(3, 14);

        const [produto] = await prisma.$queryRaw<{ id: string }[]>`
          INSERT INTO produto (usuario_produtor_id, tipo_id, especie_id, certificado,
                               ingrediente_nao_organico, validade_estimada_dias, modified_by)
          VALUES (
            ${owner}::uuid, ${seedTipo.id}::uuid, ${seedEspecie.id}::uuid,
            ${certificado}, false, ${validade}, ${owner}::uuid
          )
          RETURNING id
        `;
        await prisma.$executeRaw`
          INSERT INTO produto_nome (produto_id, nome, named_by)
          VALUES (${produto.id}::uuid, ${produtoNames[i % produtoNames.length]}, ${owner}::uuid)
        `;
        await prisma.$executeRaw`
          INSERT INTO produto_descricao (produto_id, descricao, described_by)
          VALUES (${produto.id}::uuid, ${'Produto orgânico cultivado localmente. Lote seed #' + (i + 1) + '.'}, ${owner}::uuid)
        `;
        seedProdutos.push(produto.id);
      }
      log(`Created ${seedProdutos.length} seed produtos`);

      // Posts — one per produto
      for (let i = 0; i < seedProdutos.length; i++) {
        const owner = produtoOwners[i % produtoOwners.length];
        const preco = (rand(3, 25) + rand(0, 99) / 100).toFixed(4);

        const [post] = await prisma.$queryRaw<{ id: string }[]>`
          INSERT INTO post (produto_id, usuario_vendedor_id, quantidade, unidade_id,
                            a_venda, modification_type, modified_by)
          VALUES (
            ${seedProdutos[i]}::uuid, ${owner}::uuid, ${rand(5, 50)}, ${seedUnidade.id}::uuid,
            true, 'create', ${owner}::uuid
          )
          RETURNING id
        `;
        await prisma.$executeRaw`
          INSERT INTO post_nome (post_id, nome, named_by)
          VALUES (${post.id}::uuid, ${produtoNames[i % produtoNames.length]}, ${owner}::uuid)
        `;
        await prisma.$executeRaw`
          INSERT INTO post_preco (post_id, preco_unitario, priced_by)
          VALUES (${post.id}::uuid, ${preco}::numeric, ${owner}::uuid)
        `;
        await prisma.$executeRaw`
          INSERT INTO post_descricao (post_id, descricao, described_by)
          VALUES (${post.id}::uuid, ${'Disponível para entrega. Cultivo agroecológico. Lote seed #' + (i + 1) + '.'}, ${owner}::uuid)
        `;
        seedPosts.push(post.id);
      }
      log(`Created ${seedPosts.length} seed posts`);

      // Compras — buyers purchase from seed posts across the 30-day window
      const buyers = [alice, bob, diana];
      for (let day = DAYS; day >= 1; day -= rand(3, 6)) {
        const buyer  = buyers[rand(0, buyers.length - 1)];
        const postId = seedPosts[rand(0, seedPosts.length - 1)];
        // Derive produto_id from post (needed by compra_produto FK)
        const [postRow] = await prisma.$queryRaw<{ produto_id: string }[]>`
          SELECT produto_id FROM post WHERE id = ${postId}::uuid
        `;
        const qty    = rand(1, 5);
        const preco  = (rand(3, 25) + rand(0, 99) / 100).toFixed(4);
        const total  = (qty * parseFloat(preco)).toFixed(4);
        const status = rand(0, 3) === 0 ? 'cancelado' : 'entregue';
        const ts     = daysAgo(day, rand(0, 43_200_000));

        const [compra] = await prisma.$queryRaw<{ id: string }[]>`
          INSERT INTO compra (usuario_comprador_id, total_amount, status, payment_method, timestamp)
          VALUES (
            ${buyer}::uuid, ${total}::numeric,
            ${status}, ${rand(0, 1) === 0 ? 'pix' : 'dinheiro'}, ${ts}
          )
          RETURNING id
        `;
        await prisma.$executeRaw`
          INSERT INTO compra_produto (compra_id, post_id, produto_id, quantidade, preco_unitario)
          VALUES (
            ${compra.id}::uuid, ${postId}::uuid, ${postRow.produto_id}::uuid,
            ${qty}, ${preco}::numeric
          )
        `;
        seedCompras.push(compra.id);
      }
      log(`Created ${seedCompras.length} seed compras`);
    } catch (error: any) {
      log(`⚠️  Error creating domain data: ${error.message}`);
      log('   Continuing with security data only...');
    }
  } else {
    log('⚠️  Skipping domain data (catalog tables not available)');
  }

  // ── 12. User activity logs ────────────────────────────────────────────────
  section('12. User activity logs');

  // Ensure tabela catalogue is populated (idempotent).
  const allTableNames = [
    'usuario','usuario_social_profile','usuario_whatsapp','usuario_is_vendedor',
    'usuario_nome','usuario_password','usuario_commission',
    'usuario_endereco','usuario_imagem','usuario_funcionalidade_acesso','usuario_lockout',
    'usuario_trusted_device','usuario_forbidden_device',
    'usuario_two_factor_mobile_enabled','usuario_two_factor_mobile_required',
    'usuario_two_factor_email_enabled',
    'two_factor_email_otp',
    'sessao','sessao_detail','sessao_ip_log','device_detail',
    'login_attempt','two_factor_attempt','two_factor_recovery','password_reset_token',
    'password_reset_attempt','user_activity_log','tabela','tabela_modificada',
    'suspicious_activity_log','tag','grupo','grupo_nome','grupo_descricao',
    'grupo_commission','grupo_endereco','grupo_imagem','grupo_usuario_funcionalidade_acesso',
    'grupo_ou_usuario_fornece','funcionalidade','acesso','imagem','endereco','flag_reason',
    'especie','produto','produto_tipo','produto_categoria','produto_nome','produto_descricao',
    'produto_imagem','post','post_unidade','post_nome','post_descricao','post_preco',
    'post_imagem','post_tag','compra','compra_produto','pagamento_pix',
  ];
  for (const nome of allTableNames) {
    await prisma.$executeRaw`INSERT INTO tabela (nome) VALUES (${nome}) ON CONFLICT (nome) DO NOTHING`;
  }
  log(`Ensured ${allTableNames.length} rows in tabela catalogue`);

  // Resolve tabela.id for all table names used in activity logs.
  const tabelaRows = await prisma.$queryRaw<{ id: string; nome: string }[]>`
    SELECT id, nome FROM tabela WHERE nome IN (
      'post','produto','imagem','compra','usuario','sessao_detail',
      'login_attempt','two_factor_attempt','two_factor_recovery',
      'usuario_lockout',
      'usuario_two_factor_mobile_enabled','usuario_two_factor_mobile_required',
      'usuario_two_factor_email_enabled',
      'password_reset_attempt','suspicious_activity_log'
    )
  `;
  const tabelaIdByName = Object.fromEntries(tabelaRows.map(r => [r.nome, r.id]));

  /** Inserts a tabela_modificada row and returns its id. */
  async function insertTabelaModificada(tableName: string, rowId: string | null): Promise<string | null> {
    const tabelaId = tabelaIdByName[tableName] ?? null;
    if (!tabelaId) return null;
    const [tmRow] = await prisma.$queryRaw<{ id: string }[]>`
      INSERT INTO tabela_modificada (tabela_id, id_na_tabela_modificada)
      VALUES (${tabelaId}::uuid, ${rowId ?? null}::uuid)
      RETURNING id
    `;
    return tmRow.id;
  }

  /** Inserts a user_activity_log row. */
  async function insertActivityLog(opts: {
    uid: string;
    deviceId: string | null; // Made optional for IP spoofing logs
    ip: string;
    sessaoDetailId: string | null;
    method: string;
    endpoint: string;
    status: number;
    tabelaModificadaId: string | null;
    ts: Date;
  }) {
    await prisma.$executeRaw`
      INSERT INTO user_activity_log
        (usuario_id, device_detail_id, ip_address, sessao_detail_id,
         http_method, endpoint, status_code, tabela_modificada_id, timestamp)
      VALUES (
        ${opts.uid}::uuid,
        ${opts.deviceId ?? null}::uuid,
        ${opts.ip},
        ${opts.sessaoDetailId ?? null}::uuid,
        ${opts.method},
        ${opts.endpoint},
        ${opts.status},
        ${opts.tabelaModificadaId ?? null}::uuid,
        ${opts.ts}
      )
    `;
  }

  // Fetch IDs of the history rows seeded above for activity log references.
  const twoFactorMobileEnabledRows = await prisma.usuarioTwoFactorMobileEnabled.findMany({
    where: { usuario_id: { in: [alice, carlos, diana] } },
    select: { id: true },
  });
  const twoFactorMobileRequiredRows = await prisma.usuarioTwoFactorMobileRequired.findMany({
    where: { usuario_id: { in: [bob, carlos] } },
    select: { id: true },
  });
  const twoFactorEmailEnabledRows = await prisma.usuarioTwoFactorEmailEnabled.findMany({
    where: { usuario_id: { in: [alice, bob, diana] } },
    select: { id: true },
  });
  const twoFactorRecoveryRows = await prisma.twoFactorRecovery.findMany({
    where: { usuario_id: { in: [alice, bob, carlos] } },
    select: { id: true },
  });

  // Pool of real row IDs keyed by table name — tabela_modificada will reference these.
  const tableIdPool: Record<string, string[]> = {
    post:    seedPosts,
    produto: seedProdutos,
    imagem:  seedImagens,
    compra:  seedCompras,
    usuario: [alice, bob, carlos, diana],
    usuario_two_factor_mobile_enabled:  twoFactorMobileEnabledRows.map(r => r.id),
    usuario_two_factor_mobile_required: twoFactorMobileRequiredRows.map(r => r.id),
    usuario_two_factor_email_enabled:   twoFactorEmailEnabledRows.map(r => r.id),
    two_factor_recovery:                twoFactorRecoveryRows.map(r => r.id),
  };

  const endpoints: { method: string; path: string; table: string | null; status: number }[] = [
    { method: 'GET',    path: '/api/posts',           table: 'post',    status: 200 },
    { method: 'POST',   path: '/api/posts',           table: 'post',    status: 201 },
    { method: 'PUT',    path: '/api/posts/:id',       table: 'post',    status: 200 },
    { method: 'DELETE', path: '/api/posts/:id',       table: 'post',    status: 204 },
    { method: 'GET',    path: '/api/usuarios/me',     table: 'usuario', status: 200 },
    { method: 'PUT',    path: '/api/usuarios/me',     table: 'usuario', status: 200 },
    { method: 'GET',    path: '/api/imagens',         table: 'imagem',  status: 200 },
    { method: 'POST',   path: '/api/imagens',         table: 'imagem',  status: 201 },
    { method: 'GET',    path: '/api/produtos',        table: 'produto', status: 200 },
    { method: 'GET',    path: '/api/produtos/:id',    table: 'produto', status: 200 },
    { method: 'POST',   path: '/api/compras',         table: 'compra',  status: 201 },
    { method: 'GET',    path: '/api/admin/usuarios',  table: 'usuario', status: 403 },
    { method: 'POST',   path: '/api/auth/login',      table: null,      status: 200 },
    { method: 'POST',   path: '/api/auth/logout',     table: null,      status: 200 },
    { method: 'GET',    path: '/api/auth/session',    table: null,      status: 200 },
  ];

  const userDeviceMap: Record<string, { deviceId: string; ip: string }[]> = {
    [alice]:  [{ deviceId: desktopDevice.id,  ip: DEVICES.desktop_chrome.ip  }],
    [bob]:    [{ deviceId: mobileDevice.id,   ip: DEVICES.mobile_android.ip  }],
    [carlos]: [{ deviceId: laptopDevice.id,   ip: DEVICES.laptop_safari.ip   },
               { deviceId: attackerDevice.id, ip: DEVICES.attacker_device.ip }],
    [diana]:  [{ deviceId: laptopDevice.id,   ip: DEVICES.laptop_safari.ip   },
               { deviceId: mobileDevice.id,   ip: DEVICES.mobile_android.ip  }],
  };

  const sessaoDetails = await prisma.sessaoDetail.findMany({
    where: { usuario_id: { in: [alice, bob, carlos, diana] } },
    orderBy: { id: 'desc' },
    distinct: ['usuario_id'],
    select: { id: true, usuario_id: true },
  });
  const userSessaoDetailId: Record<string, string | null> = {
    [alice]: null, [bob]: null, [carlos]: null, [diana]: null,
  };
  for (const sd of sessaoDetails) {
    if (sd.usuario_id) userSessaoDetailId[sd.usuario_id] = sd.id;
  }

  const activeUsers = [alice, bob, carlos, diana];
  let activityCount = 0;

  // ── 12a. Regular endpoint activity logs ──────────────────────────────────
  for (let day = DAYS; day >= 0; day--) {
    for (const uid of activeUsers) {
      const dailyCount = (uid === carlos && day <= 7) ? rand(8, 16) : rand(2, 8);
      const deviceOptions = userDeviceMap[uid];

      for (let i = 0; i < dailyCount; i++) {
        const ep      = endpoints[rand(0, endpoints.length - 1)];
        const dev     = deviceOptions[rand(0, deviceOptions.length - 1)];
        const ts      = daysAgo(day, rand(0, 86_400_000));
        const pool    = ep.table ? tableIdPool[ep.table] : null;
        const rowId   = pool && pool.length > 0 ? pool[rand(0, pool.length - 1)] : null;
        const tabelaModificadaId = ep.table
          ? await insertTabelaModificada(ep.table, rowId)
          : null;

        await insertActivityLog({
          uid, deviceId: dev.deviceId, ip: dev.ip,
          sessaoDetailId: userSessaoDetailId[uid] ?? null,
          method: ep.method, endpoint: ep.path,
          status: ep.status, tabelaModificadaId, ts,
        });
        activityCount++;
      }
    }
  }
  log(`Inserted ${activityCount} regular activity log entries across ${DAYS + 1} days`);

  // ── 12b. Security-event activity logs ────────────────────────────────────
  // Mirror what the live system now logs: failed login attempts, lockouts,
  // 2FA failures, and password reset attempts are all written to
  // user_activity_log referencing the relevant security table.
  section('12b. Security-event activity logs');

  let securityLogCount = 0;

  // Failed login attempts → login_attempt rows (carlos: attacker pattern, bob: Tor)
  const failedLoginAttempts = await prisma.loginAttempt.findMany({
    where: {
      usuario_id: { in: [carlos, bob] },
      success: false,
    },
    select: { id: true, usuario_id: true, device_detail_id: true, attempt_time: true },
    orderBy: { attempt_time: 'asc' },
  });

  for (const la of failedLoginAttempts) {
    if (!la.usuario_id) continue;
    const dev = la.device_detail_id === attackerDevice.id
      ? { deviceId: attackerDevice.id, ip: DEVICES.attacker_device.ip }
      : { deviceId: torDevice.id,      ip: DEVICES.tor_device.ip };

    const tabelaModificadaId = await insertTabelaModificada('login_attempt', la.id);
    await insertActivityLog({
      uid: la.usuario_id, deviceId: dev.deviceId, ip: dev.ip,
      sessaoDetailId: null,
      method: 'POST', endpoint: '/auth/login',
      status: 401, tabelaModificadaId, ts: la.attempt_time,
    });
    securityLogCount++;
  }
  log(`  Failed login attempts logged: ${securityLogCount}`);

  // Account lockouts → usuario_lockout rows
  const lockouts = await prisma.usuarioLockout.findMany({
    where: { usuario_id: { in: [carlos, bob, alice] } },
    select: { id: true, usuario_id: true, device_detail_id: true, locked_at: true },
    orderBy: { locked_at: 'asc' },
  });

  let lockoutLogCount = 0;
  for (const lk of lockouts) {
    const deviceId = lk.device_detail_id ?? attackerDevice.id;
    const ip = deviceId === torDevice.id ? DEVICES.tor_device.ip : DEVICES.attacker_device.ip;

    const tabelaModificadaId = await insertTabelaModificada('usuario_lockout', lk.id);
    await insertActivityLog({
      uid: lk.usuario_id, deviceId, ip,
      sessaoDetailId: null,
      method: 'POST', endpoint: '/auth/login',
      status: 429, tabelaModificadaId, ts: lk.locked_at,
    });
    lockoutLogCount++;
    securityLogCount++;
  }
  log(`  Lockout events logged: ${lockoutLogCount}`);

  // Failed 2FA attempts → two_factor_attempt rows
  const failedTfaAttempts = await prisma.twoFactorAttempt.findMany({
    where: {
      usuario_id: { in: [bob, carlos] },
      success: false,
    },
    select: { id: true, usuario_id: true, device_detail_id: true, created_at: true, attempt_type: true },
    orderBy: { created_at: 'asc' },
  });

  let tfaLogCount = 0;
  for (const tfa of failedTfaAttempts) {
    const deviceId = tfa.device_detail_id ?? attackerDevice.id;
    const ip = DEVICES.attacker_device.ip;
    const endpoint = tfa.attempt_type === 'disable' ? '/auth/2fa/disable' : '/auth/2fa/verify-login';

    const tabelaModificadaId = await insertTabelaModificada('two_factor_attempt', tfa.id);
    await insertActivityLog({
      uid: tfa.usuario_id, deviceId, ip,
      sessaoDetailId: null,
      method: 'POST', endpoint,
      status: 401, tabelaModificadaId, ts: tfa.created_at,
    });
    tfaLogCount++;
    securityLogCount++;
  }
  log(`  Failed 2FA attempts logged: ${tfaLogCount}`);

  // Password reset attempts → password_reset_attempt rows
  const resetAttempts = await prisma.passwordResetAttempt.findMany({
    where: { usuario_id: { in: [alice, bob, carlos] } },
    select: { id: true, usuario_id: true, device_detail_asking_id: true, attempted_at: true, success: true },
    orderBy: { attempted_at: 'asc' },
  });

  let resetLogCount = 0;
  for (const ra of resetAttempts) {
    if (!ra.usuario_id) continue;
    const deviceId = ra.device_detail_asking_id ?? desktopDevice.id;
    const ip = deviceId === attackerDevice.id ? DEVICES.attacker_device.ip : DEVICES.desktop_chrome.ip;

    const tabelaModificadaId = await insertTabelaModificada('password_reset_attempt', ra.id);
    await insertActivityLog({
      uid: ra.usuario_id, deviceId, ip,
      sessaoDetailId: null,
      method: 'POST', endpoint: '/auth/reset-password-request',
      status: ra.success ? 200 : 400, tabelaModificadaId, ts: ra.attempted_at,
    });
    resetLogCount++;
    securityLogCount++;
  }
  log(`  Password reset attempts logged: ${resetLogCount}`);

  // Mobile 2FA enabled/disabled history → usuario_two_factor_mobile_enabled rows
  const allMobileEnabledRows = await prisma.usuarioTwoFactorMobileEnabled.findMany({
    where: { usuario_id: { in: [alice, carlos, diana] } },
    select: { id: true, usuario_id: true, enabled: true, activated_by: true, activated_at: true, cancelled_by: true, cancelled_at: true },
    orderBy: { activated_at: { sort: 'asc', nulls: 'last' } },
  });
  let tfeLogCount = 0;
  for (const row of allMobileEnabledRows) {
    const actorId  = row.enabled ? (row.activated_by ?? row.usuario_id) : (row.cancelled_by ?? row.usuario_id);
    const ts       = row.enabled ? (row.activated_at ?? new Date()) : (row.cancelled_at ?? new Date());
    const deviceId = row.usuario_id === diana ? mobileDevice.id : desktopDevice.id;
    const ip       = row.usuario_id === diana ? DEVICES.mobile_android.ip : DEVICES.desktop_chrome.ip;
    const endpoint = row.enabled ? '/auth/2fa/verify-setup' : '/auth/2fa/disable';
    const tabelaModificadaId = await insertTabelaModificada('usuario_two_factor_mobile_enabled', row.id);
    await insertActivityLog({
      uid: actorId, deviceId, ip,
      sessaoDetailId: null,
      method: 'POST', endpoint,
      status: 200, tabelaModificadaId, ts,
    });
    tfeLogCount++;
    securityLogCount++;
  }
  log(`  Mobile 2FA enabled/disabled history logged: ${tfeLogCount}`);

  // Email 2FA enabled/disabled history → usuario_two_factor_email_enabled rows
  const allEmailEnabledRows = await prisma.usuarioTwoFactorEmailEnabled.findMany({
    where: { usuario_id: { in: [alice, bob, diana] } },
    select: { id: true, usuario_id: true, enabled: true, activated_by: true, activated_at: true, cancelled_by: true, cancelled_at: true },
    orderBy: { activated_at: { sort: 'asc', nulls: 'last' } },
  });
  let emailEnabledLogCount = 0;
  for (const row of allEmailEnabledRows) {
    const actorId  = row.enabled ? (row.activated_by ?? row.usuario_id) : (row.cancelled_by ?? row.usuario_id);
    const ts       = row.enabled ? (row.activated_at ?? new Date()) : (row.cancelled_at ?? new Date());
    const deviceId = row.usuario_id === bob ? mobileDevice.id : desktopDevice.id;
    const ip       = row.usuario_id === bob ? DEVICES.mobile_android.ip : DEVICES.desktop_chrome.ip;
    const tabelaModificadaId = await insertTabelaModificada('usuario_two_factor_email_enabled', row.id);
    // Self-activations → /auth/2fa/email/enable (or /disable)
    // Admin actions (cancelled_by != usuario_id) → /admin/access/two-factor/email/:id
    const isAdminAction = !row.enabled && row.cancelled_by && row.cancelled_by !== row.usuario_id;
    const endpoint = isAdminAction
      ? `/admin/access/two-factor/email/${row.usuario_id}`
      : (row.enabled ? '/auth/2fa/email/enable' : '/auth/2fa/email/disable');
    const httpMethod = isAdminAction ? 'PATCH' : 'POST';
    await insertActivityLog({
      uid: actorId, deviceId, ip,
      sessaoDetailId: null,
      method: httpMethod, endpoint,
      status: 200, tabelaModificadaId, ts,
    });
    emailEnabledLogCount++;
    securityLogCount++;
  }
  log(`  Email 2FA enabled/disabled history logged: ${emailEnabledLogCount}`);

  // Email OTP requests (two_factor_email_otp) → activity log entries
  const allEmailOtpRows = await prisma.twoFactorEmailOtp.findMany({
    where: { usuario_id: { in: [alice, bob, diana] } },
    orderBy: { created_at: 'asc' },
    select: { id: true, usuario_id: true, created_at: true },
  });
  let emailOtpLogCount = 0;
  for (const row of allEmailOtpRows) {
    const deviceId = row.usuario_id === bob ? mobileDevice.id : desktopDevice.id;
    const ip       = row.usuario_id === bob ? DEVICES.mobile_android.ip : DEVICES.desktop_chrome.ip;
    // OTPs don't have a tabela_modificada reference (they're transient records)
    await insertActivityLog({
      uid: row.usuario_id, deviceId, ip,
      sessaoDetailId: null,
      method: 'POST', endpoint: '/auth/2fa/request-email-otp',
      status: 200, tabelaModificadaId: null, ts: row.created_at,
    });
    emailOtpLogCount++;
    securityLogCount++;
  }
  log(`  Email OTP request logs: ${emailOtpLogCount}`);

  // Mobile 2FA required policy changes → usuario_two_factor_mobile_required rows
  const allMobileRequiredRows = await prisma.usuarioTwoFactorMobileRequired.findMany({
    where: { usuario_id: { in: [bob, carlos] } },
    select: { id: true, usuario_id: true, required: true, activated_by: true, activated_at: true, cancelled_by: true, cancelled_at: true },
    orderBy: { activated_at: { sort: 'asc', nulls: 'last' } },
  });
  let tfrLogCount = 0;
  for (const row of allMobileRequiredRows) {
    const actorId = row.required ? (row.activated_by ?? alice) : (row.cancelled_by ?? alice);
    const ts      = row.required ? (row.activated_at ?? new Date()) : (row.cancelled_at ?? new Date());
    const tabelaModificadaId = await insertTabelaModificada('usuario_two_factor_mobile_required', row.id);
    await insertActivityLog({
      uid: actorId, deviceId: desktopDevice.id, ip: DEVICES.desktop_chrome.ip,
      sessaoDetailId: null,
      method: 'POST', endpoint: '/admin/access/two-factor-required',
      status: 200, tabelaModificadaId, ts,
    });
    tfrLogCount++;
    securityLogCount++;
  }
  log(`  Mobile 2FA required policy changes logged: ${tfrLogCount}`);

  // 2FA recovery requests/completions → two_factor_recovery rows
  const allRecoveryRows = await prisma.twoFactorRecovery.findMany({
    where: { usuario_id: { in: [alice, bob, carlos] } },
    select: { id: true, usuario_id: true, status: true, created_at: true },
    orderBy: { created_at: 'asc' },
  });
  let recoveryLogCount = 0;
  for (const row of allRecoveryRows) {
    const tabelaModificadaId = await insertTabelaModificada('two_factor_recovery', row.id);
    await insertActivityLog({
      uid: row.usuario_id, deviceId: desktopDevice.id, ip: DEVICES.desktop_chrome.ip,
      sessaoDetailId: null,
      method: 'POST', endpoint: '/auth/2fa/request-recovery',
      status: 200, tabelaModificadaId, ts: row.created_at,
    });
    recoveryLogCount++;
    securityLogCount++;
  }
  log(`  2FA recovery records logged: ${recoveryLogCount}`);

  // Suspicious device activity → suspicious_activity_log rows
  const allSuspiciousActivities = await prisma.suspiciousActivityLog.findMany({
    where: { created_at: { gte: daysAgo(30) } },
    select: { 
      id: true, 
      device_detail_id: true, 
      created_at: true, 
      reason: true,
      risk_score: true,
      sessao: { select: { usuario_id: true } },
      login_attempt: { select: { usuario_id: true } },
      two_factor_attempt: { select: { usuario_id: true } },
      password_reset_attempt: { select: { usuario_id: true } },
    },
    orderBy: { created_at: 'asc' },
  });

  let suspiciousLogCount = 0;
  for (const susp of allSuspiciousActivities) {
    // Determine usuario_id from the linked event
    const usuarioId = 
      susp.sessao?.usuario_id || 
      susp.login_attempt?.usuario_id || 
      susp.two_factor_attempt?.usuario_id || 
      susp.password_reset_attempt?.usuario_id ||
      alice; // fallback to admin

    const deviceId = susp.device_detail_id;
    const ip = deviceId === torDevice.id ? DEVICES.tor_device.ip : DEVICES.attacker_device.ip;
    
    // Determine endpoint based on reason
    let endpoint = '/admin/security/suspicious-activities';
    if (susp.reason?.includes('login') || susp.reason?.includes('brute_force')) {
      endpoint = '/auth/login';
    } else if (susp.reason?.includes('2fa')) {
      endpoint = '/auth/2fa/verify-login';
    } else if (susp.reason?.includes('password_reset')) {
      endpoint = '/auth/reset-password';
    } else if (susp.reason?.includes('session')) {
      endpoint = '/auth/session';
    }

    const tabelaModificadaId = await insertTabelaModificada('suspicious_activity_log', susp.id);
    await insertActivityLog({
      uid: usuarioId,
      deviceId,
      ip,
      sessaoDetailId: null,
      method: 'POST',
      endpoint,
      status: susp.risk_score && susp.risk_score >= 8 ? 429 : 403, // High risk = rate limited
      tabelaModificadaId,
      ts: susp.created_at,
    });
    suspiciousLogCount++;
    securityLogCount++;
  }
  log(`  Suspicious device activities logged: ${suspiciousLogCount}`);

  log(`Security event logs total: ${securityLogCount}`);

  // ── Summary ───────────────────────────────────────────────────────────────
  section('Summary');
  const allIds = Object.values(createdUsers);
  const [
    usuarioCount, sessaoCount, loginAttemptCount2, lockoutCount,
    tfaCount, tfaRecoveryCount, prtCount, praCount,
    forbiddenCount, suspCount2,
    mobileEnabledCount, mobileRequiredCount,
    emailEnabledCount, emailOtpTotal,
    socialProfileCount, whatsappCount,
    imagemCount, produtoCount, postCount, compraCount,
    activityLogTotal, ipBlockTotal, ipBlockActive, ipBlockUnblocked,
  ] = await Promise.all([
    prisma.usuario.count({ where: { email: { in: SEED_USERS.map(u => u.email) } } }),
    prisma.sessao.count({ where: { usuario_id: { in: allIds } } }),
    prisma.loginAttempt.count({ where: { usuario_id: { in: allIds } } }),
    prisma.usuarioLockout.count({ where: { usuario_id: { in: allIds } } }),
    prisma.twoFactorAttempt.count({ where: { usuario_id: { in: allIds } } }),
    prisma.twoFactorRecovery.count({ where: { usuario_id: { in: allIds } } }),
    prisma.passwordResetToken.count({ where: { usuario_id: { in: allIds } } }),
    prisma.passwordResetAttempt.count({ where: { usuario_id: { in: allIds } } }),
    prisma.usuarioForbiddenDevice.count({ where: { usuario_id: { in: allIds } } }),
    prisma.suspiciousActivityLog.count(),
    prisma.usuarioTwoFactorMobileEnabled.count({ where: { usuario_id: { in: allIds } } }),
    prisma.usuarioTwoFactorMobileRequired.count({ where: { usuario_id: { in: allIds } } }),
    prisma.usuarioTwoFactorEmailEnabled.count({ where: { usuario_id: { in: allIds } } }),
    prisma.twoFactorEmailOtp.count({ where: { usuario_id: { in: allIds } } }),
    prisma.usuarioSocialProfile.count({ where: { usuario_id: { in: allIds } } }),
    prisma.usuarioWhatsapp.count({ where: { usuario_id: { in: allIds } } }),
    (async () => {
      try {
        const result = await prisma.$queryRaw<{c:bigint}[]>`SELECT COUNT(*)::bigint AS c FROM imagem WHERE uploaded_by = ANY(${allIds}::uuid[])`;
        return Number(result[0].c);
      } catch { return 0; }
    })(),
    (async () => {
      try {
        const result = await prisma.$queryRaw<{c:bigint}[]>`SELECT COUNT(*)::bigint AS c FROM produto WHERE usuario_produtor_id = ANY(${allIds}::uuid[])`;
        return Number(result[0].c);
      } catch { return 0; }
    })(),
    (async () => {
      try {
        const result = await prisma.$queryRaw<{c:bigint}[]>`SELECT COUNT(*)::bigint AS c FROM post WHERE usuario_vendedor_id = ANY(${allIds}::uuid[])`;
        return Number(result[0].c);
      } catch { return 0; }
    })(),
    (async () => {
      try {
        const result = await prisma.$queryRaw<{c:bigint}[]>`SELECT COUNT(*)::bigint AS c FROM compra WHERE usuario_comprador_id = ANY(${allIds}::uuid[])`;
        return Number(result[0].c);
      } catch { return 0; }
    })(),
    prisma.userActivityLog.count({ where: { usuario_id: { in: allIds } } }),
    prisma.ipBlock.count(),
    prisma.ipBlock.count({ where: { expires_at: { gt: new Date() }, unblocked_at: null } }),
    prisma.ipBlock.count({ where: { unblocked_at: { not: null } } }),
  ]);

  const rows: [string, number][] = [
    ['usuarios',                              usuarioCount],
    ['sessao (total incl. revoked)',          sessaoCount],
    ['login_attempt',                         loginAttemptCount2],
    ['usuario_lockout',                       lockoutCount],
    ['two_factor_attempt',                    tfaCount],
    ['two_factor_recovery',                   tfaRecoveryCount],
    ['usuario_two_factor_mobile_enabled',     mobileEnabledCount],
    ['usuario_two_factor_mobile_required',    mobileRequiredCount],
    ['usuario_two_factor_email_enabled',      emailEnabledCount],
    ['two_factor_email_otp',                  emailOtpTotal],
    ['usuario_social_profile',                socialProfileCount],
    ['usuario_whatsapp',                      whatsappCount],
    ['password_reset_token',                  prtCount],
    ['password_reset_attempt',                praCount],
    ['usuario_forbidden_device',              forbiddenCount],
    ['suspicious_activity_log',               suspCount2],
    ['ip_block (total)',                      ipBlockTotal],
    ['  ↳ currently active',                  ipBlockActive],
    ['  ↳ manually unblocked',                ipBlockUnblocked],
    ['imagem',                                imagemCount],
    ['produto',                               produtoCount],
    ['post',                                  postCount],
    ['compra',                                compraCount],
    ['user_activity_log (total)',             activityLogTotal],
    ['  ↳ regular endpoint logs',            activityCount],
    ['  ↳ security event logs',              securityLogCount],
  ];
  console.log('');
  rows.forEach(([label, count]) => console.log(`  ${label.padEnd(36)} ${String(count).padStart(5)} rows`));
  console.log('\n══════════════════════════════════════════════════════════');
  console.log('  Seed complete. Refresh the dashboard to see the data.');
  console.log('══════════════════════════════════════════════════════════\n');
}

main()
  .catch(err => { console.error('\n[seed] Fatal error:', err); process.exit(1); })
  .finally(() => prisma.$disconnect());
