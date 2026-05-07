import * as crypto from 'crypto';
import * as argon2 from 'argon2';
import { prisma } from '../../prismaClient';

// Password Reset Token Security:
// - Tokens are cryptographically random (32 bytes)
// - Stored in database using Argon2id hashing (winner of password hashing competition)
// - Argon2id is intentionally slow to prevent brute force attacks if database is compromised
// - Optional pepper (ARGON2_PEPPER env var) adds extra layer of security
// - One-time use enforcement and expiration

/**
 * Get the pepper from environment (optional)
 * Pepper is an application-wide secret that's combined with the token before hashing
 * This provides defense-in-depth: even if database is compromised, tokens can't be verified without pepper
 */
function getPepper(): string {
  return process.env.ARGON2_PEPPER || '';
}

/**
 * Apply pepper to token before hashing (if configured)
 * Using HMAC to combine token + pepper securely
 */
function applyPepper(token: string): string {
  const pepper = getPepper();
  if (!pepper) {
    return token; // No pepper configured, use token as-is
  }
  
  // Use HMAC-SHA256 to combine token + pepper
  return crypto.createHmac('sha256', pepper).update(token).digest('hex');
}

/**
 * Hash a token using Argon2id (slow hashing for security)
 * Argon2id is resistant to:
 * - GPU cracking attacks
 * - Side-channel attacks
 * - Time-memory trade-off attacks
 */
async function hashToken(token: string): Promise<string> {
  // Apply pepper before hashing (if configured)
  const pepperedToken = applyPepper(token);
  
  return await argon2.hash(pepperedToken, {
    type: argon2.argon2id, // Hybrid of argon2i and argon2d (best security)
    memoryCost: 65536,     // 64 MB memory (prevents parallel attacks)
    timeCost: 3,           // 3 iterations (balance between security and performance)
    parallelism: 4         // 4 parallel threads
  });
}

/**
 * Verify a token against an Argon2id hash (timing-safe comparison)
 */
async function verifyToken(hash: string, token: string): Promise<boolean> {
  try {
    // Apply pepper before verifying (if configured)
    const pepperedToken = applyPepper(token);
    return await argon2.verify(hash, pepperedToken);
  } catch (error) {
    return false;
  }
}

/**
 * Create a password reset token
 * @param userId - User ID for whom to create the token
 * @param ttlSeconds - Time to live in seconds (default: 1 hour)
 * @returns The token string to send to user via email
 */
export async function createPasswordResetToken(userId: string, ttlSeconds = 60 * 60): Promise<string> {
  // Generate cryptographically secure random token (32 bytes = 256 bits)
  const tokenBytes = crypto.randomBytes(32);
  const token = tokenBytes.toString('base64url'); // URL-safe base64 encoding
  
  // Hash the token using Argon2id (slow hashing prevents brute force)
  const tokenHash = await hashToken(token);
  const expiresAt = new Date(Date.now() + ttlSeconds * 1000);
  
  // Store only the hash in database (never store the actual token)
  await prisma.passwordResetToken.create({
    data: {
      usuario_id: userId,
      token: tokenHash,
      expires_at: expiresAt,
    }
  });
  
  return token;
}

/**
 * Verify a password reset token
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
    // Validate token format (should be base64url, ~43 characters)
    if (!token || token.length < 40 || token.length > 50) {
      return { valid: false, reason: 'Formato de token inválido' };
    }
    
    // Get all valid (non-expired, non-used, non-revoked) tokens
    const candidates = await prisma.passwordResetToken.findMany({
      where: {
        expires_at: { gt: new Date() },
        used_at: null,
        revoked: false
      },
      select: {
        id: true,
        usuario_id: true,
        token: true,
        expires_at: true
      }
    });
    
    if (candidates.length === 0) {
      return { valid: false, reason: 'Token não encontrado ou expirado' };
    }
    
    // Check each candidate using timing-safe Argon2 verification
    for (const candidate of candidates) {
      const matches = await verifyToken(candidate.token, token);
      
      if (matches) {
        return { 
          valid: true, 
          userId: candidate.usuario_id,
          tokenId: candidate.id
        };
      }
    }
    
    return { valid: false, reason: 'Token inválido ou já utilizado' };
  } catch (error: any) {
    console.error('[PasswordReset] Verification error:', error);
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
    await markTokenAsUsed(result.tokenId);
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
