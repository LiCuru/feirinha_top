import crypto from 'crypto';

// Token format: base64url(userId).base64url(expiryEpoch).base64url(HMAC(userId.expiry))
// No DB storage required; verification checks signature and expiry.

const b64url = (buf: Buffer | string) =>
  Buffer.from(buf).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');

const fromB64url = (str: string) =>
  Buffer.from(str.replace(/-/g, '+').replace(/_/g, '/'), 'base64').toString();

function getSecret() {
  const secret = process.env.EMAIL_VERIFY_SECRET;
  if (!secret) {
    throw new Error('EMAIL_VERIFY_SECRET não está configurado');
  }
  return secret;
}

export function createEmailVerifyToken(userId: number, ttlSeconds = 60 * 60 * 24): string {
  const exp = Math.floor(Date.now() / 1000) + ttlSeconds;
  const header = `${userId}.${exp}`;
  const sig = crypto.createHmac('sha256', getSecret()).update(header).digest();
  return `${b64url(Buffer.from(String(userId)))}.${b64url(Buffer.from(String(exp)))}.${b64url(sig)}`;
}

export function verifyEmailVerifyToken(token: string): { valid: boolean; userId?: number; reason?: string } {
  try {
    const parts = token.split('.');
    if (parts.length !== 3) return { valid: false, reason: 'Formato de token inválido' };
    const userIdStr = fromB64url(parts[0]);
    const expStr = fromB64url(parts[1]);
    const sigB64 = parts[2];
    const header = `${userIdStr}.${expStr}`;
    const expectedSig = b64url(crypto.createHmac('sha256', getSecret()).update(header).digest());
    if (expectedSig !== sigB64) return { valid: false, reason: 'Assinatura inválida' };
    const exp = parseInt(expStr, 10);
    if (!Number.isFinite(exp) || Math.floor(Date.now() / 1000) > exp) {
      return { valid: false, reason: 'Token expirado' };
    }
    // Parse userIdStr as number
    const userId = parseInt(userIdStr, 10);
    if (!userId || isNaN(userId)) return { valid: false, reason: 'ID inválido' };
    return { valid: true, userId };
  } catch (e: any) {
    return { valid: false, reason: e.message };
  }
}
