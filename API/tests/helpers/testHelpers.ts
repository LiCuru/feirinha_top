// tests/helpers/testHelpers.ts
import { Request } from 'express';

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

export default { extractClientIp, generateDeviceFingerprint };
