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

import { UserService }           from '../src/services/userService';
import { SecureSessionService, computeDeviceFingerprint } from '../src/services/sessionServiceSecure';
import { LoginAttemptService }   from '../src/services/loginAttemptService';
import { DeviceDetailService }   from '../src/services/deviceDetailService';
import { DeviceSecurityService } from '../src/services/deviceSecurityService';
import { ActivityLogService }    from '../src/services/activityLogService';
import { createPasswordResetToken } from '../src/services/passwordResetService';
import { prisma } from '../src/prismaClient';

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

/** Insert a suspicious_device_activity row with a historical timestamp. */
async function insertSuspiciousActivity(
  deviceDetailId: string,
  createdAt: Date,
  opts: { loginAttemptId?: string; sessaoId?: string; twoFactorAttemptId?: string },
) {
  return prisma.suspiciousDeviceActivity.create({
    data: {
      device_detail_id: deviceDetailId,
      login_attempt_id: opts.loginAttemptId ?? null,
      sessao_id: opts.sessaoId ?? null,
      two_factor_attempt_id: opts.twoFactorAttemptId ?? null,
      created_at: createdAt,
    },
  });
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

  // suspicious_device_activity holds RESTRICT FKs — delete first.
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

  // Alice has 2FA enabled
  await prisma.usuario.update({ where: { id: alice }, data: { two_factor_enabled: true } });
  log('Alice: 2FA enabled');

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

  // Carlos: 3 historical lockouts (expired) + 1 active right now
  for (let i = 1; i <= 3; i++) {
    const lockedAt    = daysAgo(rand(8, 28));
    const lockedUntil = new Date(lockedAt.getTime() + 30 * 60_000); // already expired
    await prisma.usuarioLockout.create({
      data: { usuario_id: carlos, locked_at: lockedAt, locked_until: lockedUntil,
              failed_attempts_count: rand(5, 10), device_detail_id: attackerDevice.id },
    });
  }
  // Active lockout for Carlos
  const now = new Date();
  await prisma.usuarioLockout.create({
    data: { usuario_id: carlos, locked_at: daysAgo(0, -60_000), // 1 min ago
            locked_until: new Date(now.getTime() + 25 * 60_000), // 25 min from now
            failed_attempts_count: 8, device_detail_id: attackerDevice.id },
  });
  log('Carlos: 3 historical lockouts + 1 active lockout (25 min remaining)');

  // Alice: one expired lockout (2 days ago)
  await prisma.usuarioLockout.create({
    data: { usuario_id: alice, locked_at: daysAgo(2), locked_until: daysAgo(2, 30 * 60_000),
            failed_attempts_count: 5, device_detail_id: attackerDevice.id },
  });
  log('Alice: 1 expired lockout (2 days ago)');

  // Bob: one active lockout from Tor device
  await prisma.usuarioLockout.create({
    data: { usuario_id: bob, locked_at: daysAgo(0, -10 * 60_000), // 10 min ago
            locked_until: new Date(now.getTime() + 20 * 60_000), // 20 min remaining
            failed_attempts_count: 6, device_detail_id: torDevice.id },
  });
  log('Bob: 1 active lockout (20 min remaining, Tor device)');

  // ── 7. Two-factor attempts ─────────────────────────────────────────────────
  section('7. Two-factor attempts');

  // Alice: successful 2FA setups and logins spread over 30 days
  for (let day = DAYS; day >= 1; day -= rand(3, 7)) {
    await prisma.twoFactorAttempt.create({
      data: { usuario_id: alice, device_detail_id: desktopDevice.id,
              attempt_type: 'login', success: true,
              created_at: daysAgo(day, rand(0, 43_200_000)) },
    });
  }
  log('Alice: regular successful 2FA logins across 30 days');

  // Bob: failed 2FA attempts from attacker (last 7 days)
  for (let day = 7; day >= 0; day--) {
    const count = rand(1, 4);
    for (let i = 0; i < count; i++) {
      await prisma.twoFactorAttempt.create({
        data: { usuario_id: bob, device_detail_id: attackerDevice.id,
                attempt_type: 'login', success: false,
                failure_reason: 'Invalid TOTP token',
                created_at: daysAgo(day, rand(0, 86_400_000)) },
      });
    }
  }
  log('Bob: failed 2FA brute-force from attacker device (last 7 days)');

  // Carlos: backup code attempts
  for (let i = 0; i < 3; i++) {
    await prisma.twoFactorAttempt.create({
      data: { usuario_id: carlos, device_detail_id: attackerDevice.id,
              attempt_type: 'backup_code_login', success: false,
              failure_reason: 'Invalid backup code',
              created_at: daysAgo(rand(0, 5), rand(0, 86_400_000)) },
    });
  }
  log('Carlos: 3 failed backup code attempts');

  // Diana: one successful 2FA login
  await prisma.twoFactorAttempt.create({
    data: { usuario_id: diana, device_detail_id: mobileDevice.id,
            attempt_type: 'login', success: true, created_at: daysAgo(1) },
  });
  log('Diana: 1 successful 2FA login');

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
    // Legitimate resets
    if (rand(0, 2) === 0) {
      await prisma.passwordResetAttempt.create({
        data: { usuario_id: alice, email: 'seed.alice@feirinha.dev',
                success: true, ip_address: DEVICES.desktop_chrome.ip,
                device_detail_asking_id: desktopDevice.id, attempted_at: baseTs },
      });
    }
    // Attacker enumeration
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
  log('Password reset attempts distributed over 30 days');

  // ── 9. Two-factor recovery ────────────────────────────────────────────────
  section('9. Two-factor recovery requests');

  await prisma.twoFactorRecovery.create({
    data: { usuario_id: bob, token_hash: `recovery-bob-${Date.now()}`,
            status: 'pending', expires_at: new Date(Date.now() + 3_600_000) },
  });
  log('Bob: pending 2FA recovery request');

  await prisma.twoFactorRecovery.create({
    data: { usuario_id: alice, token_hash: `recovery-alice-${Date.now()}`,
            status: 'completed', expires_at: daysAgo(5, 3_600_000),
            completed_at: daysAgo(5, 1_800_000) },
  });
  log('Alice: completed 2FA recovery (5 days ago)');

  await prisma.twoFactorRecovery.create({
    data: { usuario_id: carlos, token_hash: `recovery-carlos-${Date.now()}`,
            status: 'pending', expires_at: daysAgo(0, -2 * 3_600_000) }, // expired
  });
  log('Carlos: expired 2FA recovery request');

  // ── 10. Blacklisted devices ───────────────────────────────────────────────
  section('10. Blacklisted devices');

  await DeviceSecurityService.blacklistDevice({ usuarioId: alice,  deviceDetailId: attackerDevice.id });
  await DeviceSecurityService.blacklistDevice({ usuarioId: alice,  deviceDetailId: torDevice.id });
  log('Alice: blacklisted attacker + Tor devices');

  await DeviceSecurityService.blacklistDevice({ usuarioId: carlos, deviceDetailId: attackerDevice.id });
  log('Carlos: blacklisted attacker device');

  await DeviceSecurityService.blacklistDevice({ usuarioId: diana,  deviceDetailId: torDevice.id });
  log('Diana: blacklisted Tor device');

  // Bob blacklisted then unblacklisted (audit trail)
  await DeviceSecurityService.blacklistDevice({ usuarioId: bob, deviceDetailId: attackerDevice.id });
  await DeviceSecurityService.removeFromBlacklist({
    usuarioId: bob, deviceDetailId: attackerDevice.id, unblacklistedBy: bob,
  });
  log('Bob: blacklisted then unblacklisted attacker device (soft-delete audit trail)');

  // ── 11. Suspicious activity — historical ──────────────────────────────────
  section('11. Historical suspicious device activity (30 days)');

  // Pull login attempts so we can link suspicious events to them
  const recentAttackerLogins = await prisma.loginAttempt.findMany({
    where: { device_detail_id: attackerDevice.id, success: false },
    orderBy: { attempt_time: 'desc' },
    take: 40,
    select: { id: true, attempt_time: true },
  });
  const recentTorLogins = await prisma.loginAttempt.findMany({
    where: { device_detail_id: torDevice.id, success: false },
    orderBy: { attempt_time: 'desc' },
    take: 20,
    select: { id: true, attempt_time: true },
  });
  const recentSessions = await prisma.sessao.findMany({
    where: { usuario_id: { in: [alice, bob, diana] }, revoked: true },
    orderBy: { revoked_at: 'desc' },
    take: 20,
    select: { id: true, revoked_at: true },
  });

  let suspCount = 0;

  // Link suspicious events to attacker login attempts spread over 30 days
  for (const la of recentAttackerLogins) {
    if (rand(0, 1) === 0) { // ~50 % of failed logins get a suspicious event
      await insertSuspiciousActivity(attackerDevice.id, la.attempt_time,
        { loginAttemptId: la.id });
      suspCount++;
    }
  }

  // Link suspicious events to Tor login attempts (last 7 days)
  for (const la of recentTorLogins) {
    await insertSuspiciousActivity(torDevice.id, la.attempt_time,
      { loginAttemptId: la.id });
    suspCount++;
  }

  // Link suspicious events to revoked sessions
  for (const sess of recentSessions) {
    if (sess.revoked_at && rand(0, 1) === 0) {
      await insertSuspiciousActivity(attackerDevice.id, sess.revoked_at,
        { sessaoId: sess.id });
      suspCount++;
    }
  }

  // Link to 2FA failures (last 7 days)
  const failedTfa = await prisma.twoFactorAttempt.findMany({
    where: { success: false, device_detail_id: attackerDevice.id },
    orderBy: { created_at: 'desc' },
    take: 10,
    select: { id: true, created_at: true },
  });
  for (const tfa of failedTfa) {
    await insertSuspiciousActivity(attackerDevice.id, tfa.created_at,
      { twoFactorAttemptId: tfa.id });
    suspCount++;
  }

  log(`Inserted ${suspCount} suspicious device activity events`);

  // ── 12. User activity logs ────────────────────────────────────────────────
  section('12. User activity logs');

  const endpoints = [
    { method: 'GET',    path: '/api/posts',          status: 200 },
    { method: 'POST',   path: '/api/posts',          status: 201 },
    { method: 'PUT',    path: '/api/posts/1',        status: 200 },
    { method: 'DELETE', path: '/api/posts/5',        status: 204 },
    { method: 'GET',    path: '/api/usuarios/me',    status: 200 },
    { method: 'GET',    path: '/api/imagens',        status: 200 },
    { method: 'POST',   path: '/api/compras',        status: 201 },
    { method: 'GET',    path: '/api/admin/usuarios', status: 403 },
    { method: 'POST',   path: '/api/auth/login',     status: 401 },
  ];
  const activeUsers = [alice, bob, carlos, diana];
  let activityCount = 0;

  for (let day = DAYS; day >= 0; day--) {
    for (const uid of activeUsers) {
      const dailyCount = rand(2, 8);
      for (let i = 0; i < dailyCount; i++) {
        const ep = endpoints[rand(0, endpoints.length - 1)];
        await ActivityLogService.logActivity({
          usuarioId: uid,
          httpMethod: ep.method,
          endpoint: ep.path,
          statusCode: ep.status,
        });
        activityCount++;
      }
    }
  }
  log(`Inserted ${activityCount} activity log entries across ${DAYS + 1} days`);

  // ── Summary ───────────────────────────────────────────────────────────────
  section('Summary');
  const allIds = Object.values(createdUsers);
  const counts = await Promise.all([
    prisma.usuario.count({ where: { email: { in: SEED_USERS.map(u => u.email) } } }),
    prisma.sessao.count({ where: { usuario_id: { in: allIds } } }),
    prisma.loginAttempt.count({ where: { usuario_id: { in: allIds } } }),
    prisma.usuarioLockout.count({ where: { usuario_id: { in: allIds } } }),
    prisma.twoFactorAttempt.count({ where: { usuario_id: { in: allIds } } }),
    prisma.twoFactorRecovery.count({ where: { usuario_id: { in: allIds } } }),
    prisma.passwordResetToken.count({ where: { usuario_id: { in: allIds } } }),
    prisma.passwordResetAttempt.count(),
    prisma.usuarioBlacklistedDevice.count({ where: { usuario_id: { in: allIds } } }),
    prisma.suspiciousDeviceActivity.count(),
    prisma.userActivityLog.count({ where: { usuario_id: { in: allIds } } }),
  ]);
  const labels = [
    'usuarios',
    'sessao (total incl. revoked)',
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
  labels.forEach((label, i) => console.log(`  ${label.padEnd(36)} ${String(counts[i]).padStart(5)} rows`));
  console.log('\n══════════════════════════════════════════════════════════');
  console.log('  Seed complete. Refresh the dashboard to see the data.');
  console.log('══════════════════════════════════════════════════════════\n');
}

main()
  .catch(err => { console.error('\n[seed] Fatal error:', err); process.exit(1); })
  .finally(() => prisma.$disconnect());
