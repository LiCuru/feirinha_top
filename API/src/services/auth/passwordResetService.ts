import * as crypto from 'crypto';
import { prisma } from '../../prismaClient';

// Password Reset Token Security:
// - O token entregue por e-mail é `<id da linha>.<segredo>`: o id localiza UMA
//   linha, o segredo (32 bytes aleatórios) é o que se confere.
// - No banco fica só `s256:` + HMAC-SHA256(pepper, segredo) — nunca o segredo.
// - Uso único (consumo atômico) e validade de 1 hora.
//
// Por que não Argon2 aqui: Argon2 existe para segredos FRACOS (senhas), onde
// encarecer cada tentativa é a defesa. Um segredo de 256 bits aleatórios não é
// adivinhável nem com hash rápido. O desenho anterior rodava Argon2id de 64 MB
// contra TODOS os tokens válidos do sistema a cada tentativa — um pedido com
// token qualquer custava dezenas de megabytes por token pendente, sem login.

const PREFIXO = 's256:';

/**
 * Pepper opcional (ARGON2_PEPPER, nome herdado): segredo da aplicação que entra
 * no hash, para um dump do banco sozinho não permitir nem conferir um token.
 */
function getPepper(): string {
  return process.env.ARGON2_PEPPER || '';
}

function hashSegredo(segredo: string): string {
  return PREFIXO + crypto.createHmac('sha256', getPepper()).update(segredo).digest('hex');
}

function iguais(a: string, b: string): boolean {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && crypto.timingSafeEqual(x, y);
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Create a password reset token
 * @param userId - User ID for whom to create the token
 * @param ttlSeconds - Time to live in seconds (default: 1 hour)
 * @returns The token string to send to user via email
 */
export async function createPasswordResetToken(userId: string, ttlSeconds = 60 * 60): Promise<string> {
  const id = crypto.randomUUID();
  const segredo = crypto.randomBytes(32).toString('base64url');
  const expiresAt = new Date(Date.now() + ttlSeconds * 1000);

  // Store only the hash in database (never store the actual token)
  await prisma.passwordResetToken.create({
    data: {
      id,
      usuario_id: userId,
      token: hashSegredo(segredo),
      expires_at: expiresAt,
    }
  });

  return `${id}.${segredo}`;
}

/**
 * Verify a password reset token (does NOT consume it — see consumeToken).
 * @param token - The token string from the user
 * @returns Object with validity status, userId, and tokenId
 */
export async function verifyPasswordResetToken(token: string): Promise<{ 
  valid: boolean; 
  userId?: string; 
  tokenId?: string;
  reason?: string 
}> {
  try {
    const ponto = typeof token === 'string' ? token.indexOf('.') : -1;
    if (ponto < 0 || token.length > 128) {
      return { valid: false, reason: 'Formato de token inválido' };
    }
    const id = token.slice(0, ponto);
    const segredo = token.slice(ponto + 1);
    if (!UUID_RE.test(id) || segredo.length < 40 || segredo.length > 50) {
      return { valid: false, reason: 'Formato de token inválido' };
    }

    // Uma linha, pela chave primária — nada de varrer os tokens do sistema.
    const linha = await prisma.passwordResetToken.findUnique({
      where: { id },
      select: { id: true, usuario_id: true, token: true, expires_at: true, used_at: true, revoked: true }
    });

    if (!linha || linha.used_at || linha.revoked || linha.expires_at <= new Date()) {
      return { valid: false, reason: 'Token não encontrado, já utilizado ou expirado' };
    }
    if (!iguais(linha.token, hashSegredo(segredo))) {
      return { valid: false, reason: 'Token inválido ou já utilizado' };
    }
    return { valid: true, userId: linha.usuario_id, tokenId: linha.id };
  } catch (error: any) {
    console.error('[PasswordReset] Verification error:', error?.message ?? error);
    return { valid: false, reason: 'Erro ao verificar token' };
  }
}

/**
 * Mark a token as used to prevent reuse
 * @param tokenId - The database ID of the token to mark as used
 */
export async function markTokenAsUsed(tokenId: string): Promise<void> {
  await prisma.passwordResetToken.update({
    where: { id: tokenId },
    data: { used_at: new Date() }
  });
}

/**
 * Consumo ATÔMICO: só uma chamada concorrente consegue marcar a linha (o
 * `used_at: null` no where é a trava). Devolve false se outra já consumiu.
 */
export async function consumeToken(tokenId: string): Promise<boolean> {
  const { count } = await prisma.passwordResetToken.updateMany({
    where: { id: tokenId, used_at: null, revoked: false, expires_at: { gt: new Date() } },
    data: { used_at: new Date() }
  });
  return count === 1;
}

/**
 * Convenience function: Verify and mark token as used in one operation
 * Use this in password reset flow to prevent race conditions
 */
export async function verifyAndConsumeToken(token: string): Promise<{
  valid: boolean;
  userId?: string;
  reason?: string;
}> {
  const result = await verifyPasswordResetToken(token);
  
  if (result.valid && result.tokenId) {
    if (!(await consumeToken(result.tokenId))) {
      return { valid: false, reason: 'Token inválido ou já utilizado' };
    }
    return { valid: true, userId: result.userId };
  }
  
  return { valid: false, reason: result.reason };
}

/**
 * Revoke a specific password reset token
 * @param tokenId - The database ID of the token to revoke
 * @param revokerUserId - The user performing the revocation (admin or user)
 */
export async function revokePasswordResetToken(tokenId: string, revokerUserId: string): Promise<boolean> {
  try {
    const token = await prisma.passwordResetToken.findFirst({
      where: {
        id: tokenId,
        revoked: false,
        used_at: null
      }
    });
    
    if (!token) {
      return false;
    }
    
    await prisma.passwordResetToken.update({
      where: { id: tokenId },
      data: {
        revoked: true,
        revoked_by: revokerUserId,
        revoked_at: new Date()
      }
    });
    
    console.log(`[PasswordReset] Token ${tokenId} revoked by user ${revokerUserId}`);
    return true;
  } catch (error) {
    console.error('[PasswordReset] Error revoking token:', error);
    return false;
  }
}

/**
 * Revoke all pending password reset tokens for a user
 * Useful when user successfully resets password or for security concerns
 * @param userId - The user whose tokens to revoke
 * @param revokerUserId - The user performing the revocation
 */
export async function revokeAllUserPasswordResetTokens(userId: string, revokerUserId: string): Promise<number> {
  try {
    const now = new Date();
    
    const result = await prisma.passwordResetToken.updateMany({
      where: {
        usuario_id: userId,
        revoked: false,
        used_at: null,
        expires_at: { gt: now }
      },
      data: {
        revoked: true,
        revoked_by: revokerUserId,
        revoked_at: now
      }
    });
    
    if (result.count > 0) {
      console.log(`[PasswordReset] Revoked ${result.count} tokens for user ${userId} by ${revokerUserId}`);
    }
    
    return result.count;
  } catch (error) {
    console.error('[PasswordReset] Error revoking user tokens:', error);
    return 0;
  }
}

/**
 * Get token status for audit purposes
 * @param tokenId - The database ID of the token
 */
export async function getPasswordResetTokenStatus(tokenId: string): Promise<{
  exists: boolean;
  status?: 'valid' | 'used' | 'revoked' | 'expired';
  userId?: string;
  createdAt?: Date;
  expiresAt?: Date;
  usedAt?: Date;
  revokedAt?: Date;
  revokedBy?: string;
}> {
  const token = await prisma.passwordResetToken.findUnique({
    where: { id: tokenId },
    select: {
      id: true,
      usuario_id: true,
      expires_at: true,
      used_at: true,
      revoked: true,
      revoked_by: true,
      revoked_at: true,
      created_at: true
    }
  });
  
  if (!token) {
    return { exists: false };
  }
  
  let status: 'valid' | 'used' | 'revoked' | 'expired';
  
  if (token.used_at) {
    status = 'used';
  } else if (token.revoked) {
    status = 'revoked';
  } else if (token.expires_at < new Date()) {
    status = 'expired';
  } else {
    status = 'valid';
  }
  
  return {
    exists: true,
    status,
    userId: token.usuario_id,
    createdAt: token.created_at,
    expiresAt: token.expires_at,
    usedAt: token.used_at || undefined,
    revokedAt: token.revoked_at || undefined,
    revokedBy: token.revoked_by || undefined
  };
}
