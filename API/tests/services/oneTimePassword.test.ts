import { describe, it, expect, beforeAll, afterAll } from '@jest/globals';
import { PasswordService } from '../../src/services/auth/passwordService';
import { prisma } from '../../src/prismaClient';
import { TestSetup } from '../setup';
import bcrypt from 'bcrypt';

// ─── Fixtures ──────────────────────────────────────────────────────────────────

let adminId: string;
let targetId: string;

beforeAll(async () => {
  await TestSetup.clearDatabase();
  const ts = Date.now();
  const [admin, target] = await Promise.all([
    prisma.usuario.create({ data: { email: `otp-admin-${ts}@test.com`, email_validado: true } }),
    prisma.usuario.create({ data: { email: `otp-target-${ts}@test.com`, email_validado: true } }),
  ]);
  adminId  = admin.id;
  targetId = target.id;

  // Give the target user an initial password so verifyCredentials works
  const hash = await bcrypt.hash('Initial123@', 10);
  await prisma.usuarioPassword.create({
    data: { usuario_id: targetId, senha_hash: hash, created_by: targetId },
  });
});

afterAll(async () => {
  await TestSetup.clearDatabase();
  await prisma.$disconnect();
});

// ─── setOneTimePassword ────────────────────────────────────────────────────────

describe('PasswordService.setOneTimePassword', () => {
  it('returns a non-empty temporary password string', async () => {
    const { temporaryPassword } = await PasswordService.setOneTimePassword(targetId, adminId);
    expect(typeof temporaryPassword).toBe('string');
    expect(temporaryPassword.length).toBeGreaterThanOrEqual(12);
  });

  it('stores the new password as the latest record with is_one_time = true', async () => {
    const { temporaryPassword } = await PasswordService.setOneTimePassword(targetId, adminId);

    const latest = await PasswordService.getLatestPassword(targetId);
    expect(latest).not.toBeNull();
    expect(latest!.is_one_time).toBe(true);

    const valid = await PasswordService.verifyPassword(temporaryPassword, latest!.senha_hash);
    expect(valid).toBe(true);
  });

  it('records created_by as the admin who set the password', async () => {
    await PasswordService.setOneTimePassword(targetId, adminId);

    const latest = await PasswordService.getLatestPassword(targetId);
    expect(latest!.created_by).toBe(adminId);
  });

  it('generates a password with at least one uppercase, lowercase, digit and special char', async () => {
    // Run several times to reduce probability of false pass
    for (let i = 0; i < 5; i++) {
      const { temporaryPassword } = await PasswordService.setOneTimePassword(targetId, adminId);
      expect(temporaryPassword).toMatch(/[A-Z]/);
      expect(temporaryPassword).toMatch(/[a-z]/);
      expect(temporaryPassword).toMatch(/[0-9]/);
      expect(temporaryPassword).toMatch(/[@$!%*?&]/);
    }
  });

  it('generates unique passwords on each call', async () => {
    const passwords = new Set<string>();
    for (let i = 0; i < 5; i++) {
      const { temporaryPassword } = await PasswordService.setOneTimePassword(targetId, adminId);
      passwords.add(temporaryPassword);
    }
    expect(passwords.size).toBe(5);
  });

  it('throws NotFoundError for a non-existent user', async () => {
    const fakeId = '00000000-0000-0000-0000-000000000000';
    await expect(PasswordService.setOneTimePassword(fakeId, adminId)).rejects.toThrow(
      /não encontrado/i,
    );
  });
});

// ─── verifyCredentials reflects is_one_time ────────────────────────────────────

describe('PasswordService.verifyCredentials — requiresPasswordChange', () => {
  let targetEmail: string;

  beforeAll(async () => {
    const user = await prisma.usuario.findUnique({ where: { id: targetId } });
    targetEmail = user!.email;
  });

  it('returns requiresPasswordChange = false for a normal password', async () => {
    // Create a normal (non-OTP) password
    await PasswordService.createPassword(targetId, 'Normal123@');

    const result = await PasswordService.verifyCredentials(targetEmail, 'Normal123@');
    expect(result).not.toBeNull();
    expect(result!.requiresPasswordChange).toBe(false);
  });

  it('returns requiresPasswordChange = true after an OTP is set', async () => {
    const { temporaryPassword } = await PasswordService.setOneTimePassword(targetId, adminId);

    const result = await PasswordService.verifyCredentials(targetEmail, temporaryPassword);
    expect(result).not.toBeNull();
    expect(result!.requiresPasswordChange).toBe(true);
  });

  it('requiresPasswordChange returns to false after user changes away from OTP', async () => {
    // Set an OTP
    const { temporaryPassword } = await PasswordService.setOneTimePassword(targetId, adminId);

    // User "changes" to a real password via createPassword (simulates forceChangePassword)
    await PasswordService.createPassword(targetId, 'NewReal123@');

    const result = await PasswordService.verifyCredentials(targetEmail, 'NewReal123@');
    expect(result).not.toBeNull();
    expect(result!.requiresPasswordChange).toBe(false);

    // Old OTP is no longer the latest — it is superseded
    const latest = await PasswordService.getLatestPassword(targetId);
    expect(latest!.is_one_time).toBe(false);
  });
});

// ─── Normal createPassword always sets is_one_time = false ────────────────────

describe('PasswordService.createPassword — is_one_time defaults to false', () => {
  it('stores is_one_time = false by default', async () => {
    await PasswordService.createPassword(targetId, 'Default123@');

    const latest = await PasswordService.getLatestPassword(targetId);
    expect(latest!.is_one_time).toBe(false);
  });

  it('stores created_by as the user themselves when createdBy not supplied', async () => {
    await PasswordService.createPassword(targetId, 'SelfSet123@');

    const latest = await PasswordService.getLatestPassword(targetId);
    expect(latest!.created_by).toBe(targetId);
  });

  it('stores created_by as the supplied createdBy argument', async () => {
    await PasswordService.createPassword(targetId, 'AdminSet123@', undefined, undefined, adminId);

    const latest = await PasswordService.getLatestPassword(targetId);
    expect(latest!.created_by).toBe(adminId);
    expect(latest!.is_one_time).toBe(false);
  });
});

// ─── updatePassword creates record with is_one_time = false and created_by = owner ──

describe('PasswordService.updatePassword — created_by audit trail', () => {
  let ownerEmail: string;

  beforeAll(async () => {
    // Ensure a clean normal password exists so updatePassword can verify current
    await PasswordService.createPassword(targetId, 'Current123@');
    const user = await prisma.usuario.findUnique({ where: { id: targetId } });
    ownerEmail = user!.email;
  });

  it('new record has is_one_time = false and created_by = userId', async () => {
    await PasswordService.updatePassword(targetId, {
      senhaAtual: 'Current123@',
      novaSenha: 'Updated123@',
    });

    const latest = await PasswordService.getLatestPassword(targetId);
    expect(latest!.is_one_time).toBe(false);
    expect(latest!.created_by).toBe(targetId);
  });
});
