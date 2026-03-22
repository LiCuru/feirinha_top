#!/usr/bin/env ts-node
/**
 * seed-security-data.ts
 *
 * Populates the security-related tables with realistic demo data:
 *   usuario, usuario_password, sessao, sessao_detail, device_detail,
 *   login_attempt, usuario_lockout, two_factor_attempt, two_factor_recovery,
 *   password_reset_token, password_reset_attempt, suspicious_device_activity,
 *   usuario_blacklisted_device, user_activity_log
 *
 * Usage (from API/ directory):
 *   npx ts-node scripts/seed-security-data.ts
 *
 * The script automatically loads .env.test for database credentials.
 * To target a different database, set DATABASE_URL before running:
 *   DATABASE_URL="postgresql://..." npx ts-node scripts/seed-security-data.ts
 *
 * Safe to re-run — all created records are scoped to seed emails and cleaned up
 * at the start of each run so it is idempotent.
 */

import * as dotenv from 'dotenv';
import * as path from 'path';
// Load .env.test so the script uses the dev/test database by default
dotenv.config({ path: path.resolve(__dirname, '../.env.test') });
import { UserService }           from '../src/services/userService';
import { SecureSessionService, computeDeviceFingerprint } from '../src/services/sessionServiceSecure';
import { LoginAttemptService }   from '../src/services/loginAttemptService';
import { TwoFactorService }      from '../src/services/twoFactorService';
import { DeviceDetailService }   from '../src/services/deviceDetailService';
import { DeviceSecurityService } from '../src/services/deviceSecurityService';
import { ActivityLogService }    from '../src/services/activityLogService';
import {
  createPasswordResetToken,
} from '../src/services/passwordResetService';
import { prisma } from '../src/prismaClient';

// ─── Config ──────────────────────────────────────────────────────────────────

const SEED_PASSWORD = 'SeedPass123!';

const SEED_USERS = [
  { email: 'seed.alice@feirinha.dev',   username_slug: 'seed-alice'   },
  { email: 'seed.bob@feirinha.dev',     username_slug: 'seed-bob'     },
  { email: 'seed.carlos@feirinha.dev',  username_slug: 'seed-carlos'  },
  { email: 'seed.diana@feirinha.dev',   username_slug: 'seed-diana'   },
];

// Realistic device profiles
const DEVICES = {
  desktop_chrome: {
    userAgent: 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36',
    deviceType: 'desktop' as const,
    screenResolution: '1920x1080',
    screenColorDepth: 24,
    pixelRatio: 1,
    webglRenderer: 'NVIDIA GeForce RTX 3060',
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
  attacker_device: {
    userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:123.0) Gecko/20100101 Firefox/123.0',
    deviceType: 'desktop' as const,
    screenResolution: '1366x768',
    screenColorDepth: 24,
    pixelRatio: 1,
    ip: '45.33.32.156',  // shodan.io — well-known scanner IP
  },
};

// ─── Helpers ─────────────────────────────────────────────────────────────────

function log(msg: string) {
  console.log(`[seed] ${msg}`);
}

function section(title: string) {
  console.log(`\n${'─'.repeat(60)}`);
  console.log(`  ${title}`);
  console.log('─'.repeat(60));
}

async function getDevice(profile: typeof DEVICES[keyof typeof DEVICES]) {
  const hash = computeDeviceFingerprint(profile)!;
  return DeviceDetailService.findOrCreate(hash, profile);
}

// ─── Cleanup ─────────────────────────────────────────────────────────────────

async function cleanup() {
  section('Cleaning up previous seed data');

  const seedEmails = SEED_USERS.map(u => u.email);
  const users = await prisma.usuario.findMany({
    where: { email: { in: seedEmails } },
    select: { id: true },
  });
  const ids = users.map(u => u.id);

  if (ids.length === 0) {
    log('Nothing to clean up.');
    return;
  }

  // Delete in FK-safe order.
  // suspicious_device_activity must be removed first because it holds RESTRICT FKs
  // pointing at sessao, login_attempt, two_factor_attempt, and password_reset_attempt.
  await prisma.suspiciousDeviceActivity.deleteMany({
    where: {
      OR: [
        { sessao:                 { usuario_id: { in: ids } } },
        { login_attempt:          { usuario_id: { in: ids } } },
        { two_factor_attempt:     { usuario_id: { in: ids } } },
        { password_reset_attempt: { usuario_id: { in: ids } } },
      ],
    },
  });
  await prisma.userActivityLog.deleteMany({ where: { usuario_id: { in: ids } } });
  await prisma.twoFactorRecovery.deleteMany({ where: { usuario_id: { in: ids } } });
  await prisma.twoFactorAttempt.deleteMany({ where: { usuario_id: { in: ids } } });
  await prisma.passwordResetAttempt.deleteMany({ where: { usuario_id: { in: ids } } });
  await prisma.passwordResetToken.deleteMany({ where: { usuario_id: { in: ids } } });
  await prisma.usuarioBlacklistedDevice.deleteMany({ where: { usuario_id: { in: ids } } });
  await prisma.usuarioLockout.deleteMany({ where: { usuario_id: { in: ids } } });
  await prisma.sessaoDetail.deleteMany({ where: { usuario_id: { in: ids } } });
  await prisma.sessao.deleteMany({ where: { usuario_id: { in: ids } } });
  await prisma.loginAttempt.deleteMany({ where: { usuario_id: { in: ids } } });
  await prisma.usuarioNome.deleteMany({ where: { usuario_id: { in: ids } } });
  await prisma.usuarioPassword.deleteMany({ where: { usuario_id: { in: ids } } });
  await prisma.usuario.deleteMany({ where: { id: { in: ids } } });

  log(`Removed ${ids.length} seed user(s) and all related records.`);
}

// ─── Main ─────────────────────────────────────────────────────────────────────

async function main() {
  console.log('\n══════════════════════════════════════════════════════════');
  console.log('  Feirinha da Esquina — Security Data Seed');
  console.log('══════════════════════════════════════════════════════════');

  await cleanup();

  // ── 1. Create users ────────────────────────────────────────────────────────
  section('1. Creating users');

  const createdUsers: Record<string, string> = {}; // email → id

  for (const u of SEED_USERS) {
    const result = await UserService.createUser({ email: u.email, senha: SEED_PASSWORD, username_slug: u.username_slug });
    // Verify email so login succeeds
    await prisma.usuario.update({ where: { id: result.id }, data: { email_validado: true } });
    createdUsers[u.email] = result.id;
    log(`Created user: ${u.email}  (${result.id})`);
  }

  const alice  = createdUsers['seed.alice@feirinha.dev'];
  const bob    = createdUsers['seed.bob@feirinha.dev'];
  const carlos = createdUsers['seed.carlos@feirinha.dev'];
  const diana  = createdUsers['seed.diana@feirinha.dev'];

  // ── 2. Device details ──────────────────────────────────────────────────────
  section('2. Registering devices');

  const desktopDevice  = await getDevice(DEVICES.desktop_chrome);
  const mobileDevice   = await getDevice(DEVICES.mobile_android);
  const attackerDevice = await getDevice(DEVICES.attacker_device);

  log(`Desktop device:  ${desktopDevice.id}`);
  log(`Mobile device:   ${mobileDevice.id}`);
  log(`Attacker device: ${attackerDevice.id}`);

  // ── 3. Successful logins → sessions ───────────────────────────────────────
  section('3. Successful logins and sessions');

  // Alice logs in from desktop
  const aliceLogin = await UserService.login('seed.alice@feirinha.dev', SEED_PASSWORD, DEVICES.desktop_chrome);
  log(`Alice desktop login — session token: ${(aliceLogin as any).sessionToken?.substring(0, 12)}...`);

  // Bob logs in from mobile
  const bobLogin = await UserService.login('seed.bob@feirinha.dev', SEED_PASSWORD, DEVICES.mobile_android);
  log(`Bob mobile login — session token: ${(bobLogin as any).sessionToken?.substring(0, 12)}...`);

  // Diana logs in from both desktop and mobile (two active sessions)
  await UserService.login('seed.diana@feirinha.dev', SEED_PASSWORD, DEVICES.desktop_chrome);
  await UserService.login('seed.diana@feirinha.dev', SEED_PASSWORD, DEVICES.mobile_android);
  log('Diana logged in from desktop and mobile (2 sessions)');

  // ── 4. Failed login attempts ───────────────────────────────────────────────
  section('4. Failed login attempts');

  // Carlos: 6 wrong-password attempts from attacker device → triggers lockout
  for (let i = 1; i <= 6; i++) {
    await LoginAttemptService.recordLoginAttempt({
      usuario_id: carlos,
      email: 'seed.carlos@feirinha.dev',
      success: false,
      failure_reason: 'Invalid password',
      device_detail_id: attackerDevice.id,
    });
    log(`Carlos failed attempt ${i}/6`);
  }

  // Unknown email (credential stuffing simulation)
  await LoginAttemptService.recordLoginAttempt({
    usuario_id: null,
    email: 'notauser@feirinha.dev',
    success: false,
    failure_reason: 'user_not_found',
    device_detail_id: attackerDevice.id,
  });
  log('Credential stuffing attempt recorded for unknown email');

  // Bob: one wrong password attempt then success
  await LoginAttemptService.recordLoginAttempt({
    usuario_id: bob,
    email: 'seed.bob@feirinha.dev',
    success: false,
    failure_reason: 'Invalid password',
    device_detail_id: mobileDevice.id,
  });
  log('Bob: one wrong password before successful login');

  // ── 5. Account lockout ────────────────────────────────────────────────────
  section('5. Account lockout');

  const { shouldLock, failedAttempts } = await LoginAttemptService.shouldLockAccount(carlos, 5, 60);
  if (shouldLock) {
    await LoginAttemptService.lockAccount(carlos, 30, failedAttempts, attackerDevice.id);
    log(`Carlos locked for 30 min after ${failedAttempts} failed attempts`);
  }

  // Alice: one historical lockout that has already expired
  await prisma.usuarioLockout.create({
    data: {
      usuario_id: alice,
      locked_at: new Date(Date.now() - 2 * 24 * 60 * 60 * 1000), // 2 days ago
      locked_until: new Date(Date.now() - 2 * 24 * 60 * 60 * 1000 + 30 * 60 * 1000), // expired
      failed_attempts_count: 3,
      device_detail_id: attackerDevice.id,
    },
  });
  log('Alice: historical (expired) lockout recorded');

  // ── 6. Two-factor attempts ─────────────────────────────────────────────────
  section('6. Two-factor attempts');

  // Setup 2FA for Alice (without actually enabling it via TOTP verification —
  // we write the attempt rows directly to populate the table realistically)
  await prisma.twoFactorAttempt.create({
    data: {
      usuario_id: alice,
      device_detail_id: desktopDevice.id,
      attempt_type: 'setup',
      success: true,
    },
  });
  log('Alice: 2FA setup attempt recorded');

  // Simulated failed TOTP login attempts on Bob's account from attacker device
  for (let i = 1; i <= 3; i++) {
    await prisma.twoFactorAttempt.create({
      data: {
        usuario_id: bob,
        device_detail_id: attackerDevice.id,
        attempt_type: 'login',
        success: false,
        failure_reason: 'Invalid TOTP token',
      },
    });
    log(`Bob: failed 2FA login attempt ${i}/3 from attacker device`);
  }

  // Diana: successful 2FA verification (simulated)
  await prisma.twoFactorAttempt.create({
    data: {
      usuario_id: diana,
      device_detail_id: mobileDevice.id,
      attempt_type: 'login',
      success: true,
    },
  });
  log('Diana: successful 2FA login attempt');

  // Carlos: backup code usage attempt (failed — account already locked)
  await prisma.twoFactorAttempt.create({
    data: {
      usuario_id: carlos,
      device_detail_id: attackerDevice.id,
      attempt_type: 'backup_code_login',
      success: false,
      failure_reason: 'Invalid backup code',
    },
  });
  log('Carlos: failed backup code attempt');

  // ── 7. Password reset tokens and attempts ──────────────────────────────────
  section('7. Password reset tokens and attempts');

  // Alice: valid (unused) password reset token
  const aliceResetToken = await createPasswordResetToken(alice, 60 * 60);
  log(`Alice: password reset token created (${aliceResetToken.substring(0, 12)}...)`);

  // Bob: password reset token that has been used
  const bobResetToken = await createPasswordResetToken(bob, 60 * 60);
  await prisma.passwordResetToken.updateMany({
    where: { usuario_id: bob, used_at: null },
    data: { used_at: new Date() },
  });
  log(`Bob: password reset token created and consumed (${bobResetToken.substring(0, 12)}...)`);

  // Carlos: password reset token that was revoked (suspicious)
  await createPasswordResetToken(carlos, 60 * 60);
  await prisma.passwordResetToken.updateMany({
    where: { usuario_id: carlos, revoked: false, used_at: null },
    data: { revoked: true, revoked_by: carlos, revoked_at: new Date() },
  });
  log('Carlos: password reset token created and revoked');

  // Password reset attempts
  await prisma.passwordResetAttempt.create({
    data: {
      usuario_id: alice,
      email: 'seed.alice@feirinha.dev',
      success: true,
      ip_address: DEVICES.desktop_chrome.ip,
      device_detail_asking_id: desktopDevice.id,
    },
  });
  log('Alice: successful password reset attempt');

  await prisma.passwordResetAttempt.create({
    data: {
      usuario_id: carlos,
      email: 'seed.carlos@feirinha.dev',
      success: false,
      ip_address: DEVICES.attacker_device.ip,
      failure_reason: 'account_locked',
      device_detail_asking_id: attackerDevice.id,
    },
  });
  log('Carlos: failed password reset attempt (account locked)');

  // Unknown email password reset (enumeration attempt)
  await prisma.passwordResetAttempt.create({
    data: {
      usuario_id: null,
      email: 'notauser@feirinha.dev',
      success: false,
      ip_address: DEVICES.attacker_device.ip,
      failure_reason: 'user_not_found',
      device_detail_asking_id: attackerDevice.id,
    },
  });
  log('Unknown email: password reset enumeration attempt recorded');

  // ── 8. Two-factor recovery ─────────────────────────────────────────────────
  section('8. Two-factor recovery');

  // Bob: pending 2FA recovery request
  await prisma.twoFactorRecovery.create({
    data: {
      usuario_id: bob,
      token_hash: `recovery-token-hash-bob-${Date.now()}`,
      status: 'pending',
      expires_at: new Date(Date.now() + 60 * 60 * 1000),
    },
  });
  log('Bob: pending 2FA recovery request created');

  // Alice: completed 2FA recovery (historical)
  await prisma.twoFactorRecovery.create({
    data: {
      usuario_id: alice,
      token_hash: `recovery-token-hash-alice-${Date.now()}`,
      status: 'completed',
      expires_at: new Date(Date.now() - 12 * 60 * 60 * 1000),     // expired
      completed_at: new Date(Date.now() - 13 * 60 * 60 * 1000),   // completed before expiry
    },
  });
  log('Alice: completed (historical) 2FA recovery');

  // Carlos: expired pending recovery (never completed)
  await prisma.twoFactorRecovery.create({
    data: {
      usuario_id: carlos,
      token_hash: `recovery-token-hash-carlos-${Date.now()}`,
      status: 'pending',
      expires_at: new Date(Date.now() - 2 * 60 * 60 * 1000), // expired 2 hours ago
    },
  });
  log('Carlos: expired 2FA recovery request');

  // ── 9. Blacklisted devices ─────────────────────────────────────────────────
  section('9. Blacklisted devices');

  await DeviceSecurityService.blacklistDevice({ usuarioId: alice,  deviceDetailId: attackerDevice.id });
  log(`Alice blacklisted attacker device`);

  await DeviceSecurityService.blacklistDevice({ usuarioId: carlos, deviceDetailId: attackerDevice.id });
  log(`Carlos blacklisted attacker device`);

  // Bob blacklisted and then unblacklisted (audit trail)
  await DeviceSecurityService.blacklistDevice({ usuarioId: bob, deviceDetailId: attackerDevice.id });
  await DeviceSecurityService.removeFromBlacklist({
    usuarioId: bob,
    deviceDetailId: attackerDevice.id,
    unblacklistedBy: bob,
  });
  log('Bob blacklisted then unblacklisted attacker device (soft-delete audit trail)');

  // ── 10. Suspicious device activity ────────────────────────────────────────
  section('10. Suspicious device activity');

  // Pull a login attempt and session to link into suspicious_device_activity
  const carlosLoginAttempt = await prisma.loginAttempt.findFirst({
    where: { usuario_id: carlos, success: false },
    orderBy: { attempt_time: 'desc' },
  });
  const aliceSessao = await prisma.sessao.findFirst({
    where: { usuario_id: alice },
    orderBy: { created_at: 'desc' },
  });
  const bob2faAttempt = await prisma.twoFactorAttempt.findFirst({
    where: { usuario_id: bob, success: false },
    orderBy: { created_at: 'desc' },
  });
  const carlasResetAttempt = await prisma.passwordResetAttempt.findFirst({
    where: { usuario_id: carlos, success: false },
    orderBy: { attempted_at: 'desc' },
  });

  if (carlosLoginAttempt) {
    await DeviceSecurityService.recordSuspiciousActivity({
      deviceDetailId: attackerDevice.id,
      loginAttemptId: carlosLoginAttempt.id,
    });
    log('Suspicious activity: brute force login attempt from attacker device → linked to Carlos login attempt');
  }

  if (aliceSessao) {
    await DeviceSecurityService.recordSuspiciousActivity({
      deviceDetailId: attackerDevice.id,
      sessaoId: aliceSessao.id,
    });
    log('Suspicious activity: session fingerprint probe linked to Alice session');
  }

  if (bob2faAttempt) {
    await DeviceSecurityService.recordSuspiciousActivity({
      deviceDetailId: attackerDevice.id,
      twoFactorAttemptId: bob2faAttempt.id,
    });
    log('Suspicious activity: 2FA brute force from attacker device → linked to Bob 2FA attempt');
  }

  if (carlasResetAttempt) {
    await DeviceSecurityService.recordSuspiciousActivity({
      deviceDetailId: attackerDevice.id,
      passwordResetAttemptId: carlasResetAttempt.id,
    });
    log('Suspicious activity: password reset enumeration from attacker device → linked to Carlos reset attempt');
  }

  // ── 11. User activity logs ─────────────────────────────────────────────────
  section('11. User activity logs');

  const activityEntries: Array<Parameters<typeof ActivityLogService.logActivity>[0]> = [
    { usuarioId: alice,  httpMethod: 'GET',    endpoint: '/api/posts',             statusCode: 200 },
    { usuarioId: alice,  httpMethod: 'POST',   endpoint: '/api/posts',             statusCode: 201 },
    { usuarioId: alice,  httpMethod: 'PUT',    endpoint: '/api/posts/1',           statusCode: 200 },
    { usuarioId: alice,  httpMethod: 'GET',    endpoint: '/api/usuarios/me',       statusCode: 200 },
    { usuarioId: bob,    httpMethod: 'GET',    endpoint: '/api/posts',             statusCode: 200 },
    { usuarioId: bob,    httpMethod: 'POST',   endpoint: '/api/compras',           statusCode: 201 },
    { usuarioId: bob,    httpMethod: 'GET',    endpoint: '/api/usuarios/me',       statusCode: 200 },
    { usuarioId: carlos, httpMethod: 'GET',    endpoint: '/api/admin/usuarios',    statusCode: 403 },
    { usuarioId: carlos, httpMethod: 'POST',   endpoint: '/api/auth/login',        statusCode: 401 },
    { usuarioId: diana,  httpMethod: 'GET',    endpoint: '/api/posts',             statusCode: 200 },
    { usuarioId: diana,  httpMethod: 'DELETE', endpoint: '/api/posts/99',          statusCode: 204 },
    { usuarioId: diana,  httpMethod: 'GET',    endpoint: '/api/imagens',           statusCode: 200 },
  ];

  for (const entry of activityEntries) {
    await ActivityLogService.logActivity(entry);
  }
  log(`Logged ${activityEntries.length} user activity entries across 4 users`);

  // ── Summary ────────────────────────────────────────────────────────────────
  section('Summary');

  const counts = await Promise.all([
    prisma.usuario.count({ where: { email: { in: SEED_USERS.map(u => u.email) } } }),
    prisma.sessao.count({ where: { usuario_id: { in: Object.values(createdUsers) } } }),
    prisma.loginAttempt.count({ where: { usuario_id: { in: Object.values(createdUsers) } } }),
    prisma.usuarioLockout.count({ where: { usuario_id: { in: Object.values(createdUsers) } } }),
    prisma.twoFactorAttempt.count({ where: { usuario_id: { in: Object.values(createdUsers) } } }),
    prisma.twoFactorRecovery.count({ where: { usuario_id: { in: Object.values(createdUsers) } } }),
    prisma.passwordResetToken.count({ where: { usuario_id: { in: Object.values(createdUsers) } } }),
    prisma.passwordResetAttempt.count(),
    prisma.usuarioBlacklistedDevice.count({ where: { usuario_id: { in: Object.values(createdUsers) } } }),
    prisma.suspiciousDeviceActivity.count(),
    prisma.userActivityLog.count({ where: { usuario_id: { in: Object.values(createdUsers) } } }),
  ]);

  const labels = [
    'usuarios',
    'sessao',
    'login_attempt',
    'usuario_lockout',
    'two_factor_attempt',
    'two_factor_recovery',
    'password_reset_token',
    'password_reset_attempt',
    'usuario_blacklisted_device',
    'suspicious_device_activity',
    'user_activity_log',
  ];

  console.log('');
  labels.forEach((label, i) => {
    console.log(`  ${label.padEnd(32)} ${counts[i]} rows`);
  });

  console.log('\n══════════════════════════════════════════════════════════');
  console.log('  Seed complete.');
  console.log('══════════════════════════════════════════════════════════\n');
}

main()
  .catch(err => {
    console.error('\n[seed] Fatal error:', err);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
