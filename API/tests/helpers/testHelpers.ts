// tests/helpers/testHelpers.ts
import { Request } from 'express';
import { prisma } from '../testPrismaClient';
import bcrypt from 'bcrypt';

/**
 * Extract client IP from request headers (test-friendly version)
 */
export function extractClientIp(req: Request): string | null {
  const forwardedFor = req.headers['x-forwarded-for'];
  if (forwardedFor) {
    if (typeof forwardedFor === 'string') {
      return forwardedFor.split(',')[0].trim();
    }
    if (Array.isArray(forwardedFor) && forwardedFor.length > 0) {
      return forwardedFor[0].split(',')[0].trim();
    }
  }

  const realIp = req.headers['x-real-ip'];
  if (realIp && typeof realIp === 'string') {
    return realIp;
  }

  if (req.socket?.remoteAddress) {
    return req.socket.remoteAddress;
  }

  return null;
}

/**
 * Generate consistent device fingerprint for testing
 */
export function generateDeviceFingerprint(userAgent: string | undefined): string | null {
  if (!userAgent) return null;

  let hash = 0;
  for (let i = 0; i < userAgent.length; i++) {
    const char = userAgent.charCodeAt(i);
    hash = ((hash << 5) - hash) + char;
    hash = hash & hash;
  }

  const hexHash = Math.abs(hash).toString(16).padStart(16, '0');
  return hexHash + hexHash + hexHash + hexHash;
}

/**
 * Create a user with password using the new schema
 * Password is stored in separate usuario_password table
 */
export async function createUserWithPassword(data: {
  email: string;
  senha: string;
  banned?: boolean;
  email_validado?: boolean;
  two_factor_enabled?: boolean;
  two_factor_required?: boolean;
}) {
  // Step 1: Create user
  const user = await prisma.usuario.create({
    data: {
      email: data.email,
      banned: data.banned ?? false,
      email_validado: data.email_validado ?? false,
      two_factor_enabled: data.two_factor_enabled ?? false,
      two_factor_required: data.two_factor_required ?? false,
    }
  });

  // Step 2: Create password in separate table
  const senhaHash = await bcrypt.hash(data.senha, 10);
  const password = await prisma.usuarioPassword.create({
    data: {
      usuario_id: user.id,
      senha_hash: senhaHash
    }
  });

  // Step 3: Link password to user
  await prisma.usuario.update({
    where: { id: user.id },
    data: { password_id: password.id }
  });

  return user;
}

/**
 * Update user password using the new schema
 */
export async function updateUserPassword(usuarioId: string, newPassword: string) {
  const user = await prisma.usuario.findUnique({
    where: { id: usuarioId },
    select: { password_id: true }
  });

  if (!user || !user.password_id) {
    throw new Error('User or password not found');
  }

  const senhaHash = await bcrypt.hash(newPassword, 10);

  // Create new password record
  const newPasswordRecord = await prisma.usuarioPassword.create({
    data: {
      usuario_id: usuarioId,
      senha_hash: senhaHash
    }
  });

  // Update user to point to new password
  await prisma.usuario.update({
    where: { id: usuarioId },
    data: { password_id: newPasswordRecord.id }
  });

  return newPasswordRecord;
}

export default { 
  extractClientIp, 
  generateDeviceFingerprint,
  createUserWithPassword,
  updateUserPassword
};
