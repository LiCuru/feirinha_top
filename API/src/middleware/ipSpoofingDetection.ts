/**
 * IP Spoofing Detection Middleware
 * 
 * Detects when clients attempt to spoof their IP address using proxy headers
 * (X-Forwarded-For, X-Real-IP, CF-Connecting-IP) from untrusted sources.
 * 
 * Logs spoofing attempts to suspicious_activity_log with high risk score.
 */

import { Request, Response, NextFunction } from 'express';
import { detectIPSpoofing, captureSocketIP } from '../utils/getClientIP';
import { fingerprintDoPedido } from '../services/auth/sessionServiceSecure';
import { prisma } from '../prismaClient';

/**
 * Extract device info from request for logging
 */
function extractDeviceInfo(req: Request): any | null {
  const rawUA = req.headers['user-agent'];
  const headerRaw = req.headers['x-device-info'];

  let parsed: Record<string, unknown> | null = null;
  if (headerRaw) {
    try {
      parsed = JSON.parse(headerRaw as string);
    } catch {
      /* ignore */
    }
  }
  if (!parsed && req.body?.deviceInfo) {
    parsed = req.body.deviceInfo;
  }

  if (parsed) {
    return {
      userAgent: (parsed.user_agent as string) || (parsed.userAgent as string) || rawUA || 'unknown',
      deviceType: (parsed.device_type as string) || (parsed.deviceType as string) || 'unknown',
      screenResolution: (parsed.screen_resolution as string) || (parsed.screenResolution as string) || null,
      screenColorDepth: (parsed.screen_color_depth as number) || (parsed.screenColorDepth as number) || null,
      pixelRatio: (parsed.pixel_ratio as number) || (parsed.pixelRatio as number) || null,
    };
  }

  if (rawUA) {
    return {
      userAgent: rawUA,
      deviceType: 'unknown',
      screenResolution: null,
      screenColorDepth: null,
      pixelRatio: null,
    };
  }

  return null;
}

/**
 * Middleware to detect and log IP spoofing attempts
 * Does NOT block the request - only logs for monitoring
 */
export const detectAndLogIPSpoofing = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    // In test environments allow overriding the socket IP via a header so
    // integration tests can simulate requests from non-localhost addresses.
    const socketIPOverride =
      process.env.NODE_ENV === 'test'
        ? (req.headers['x-test-socket-ip'] as string | undefined)
        : undefined;

    // Guarda o IP do socket enquanto a conexão existe — as checagens
    // assíncronas (sessão) o reutilizam.
    captureSocketIP(req);
    // Detect spoofing attempt
    const detection = detectIPSpoofing(req, socketIPOverride);
    
    if (detection.spoofingDetected) {
      console.warn(`[IPSpoofing] Spoofing attempt detected from ${detection.socketIP}`, {
        attemptedIP: detection.attemptedIP,
        headers: detection.spoofedHeaders,
      });
      
      // Get device details for logging
      const deviceInfo = extractDeviceInfo(req);
      let deviceDetailId: string | undefined;
      
      if (deviceInfo) {
        const fingerprint = fingerprintDoPedido(deviceInfo);
        if (fingerprint) {
          // fingerprintDoPedido já devolve o resumo gravado em fingerprint_hash;
          // aplicar outro resumo por cima fazia a busca nunca achar o aparelho (corrigido em 2026-11-28).
          const fingerprintHash = fingerprint;
          const device = await prisma.deviceDetail.findFirst({
            where: { fingerprint_hash: fingerprintHash },
          });
          
          if (device) {
            deviceDetailId = device.id;
          }
        }
      }
      
      // Log to suspicious_activity_log (device_detail_id is now optional)
      // User is inferred from sessao_id relation if session exists
      await prisma.suspiciousActivityLog.create({
        data: {
          sessao_id: (req as any).sessionId,
          device_detail_id: deviceDetailId,
          risk_score: 8, // FE-02: 0-10 scale (was 80 on legacy 0-100 scale)
          reason: `IP spoofing attempt: ${detection.reason}`,
          auto_action_taken: null, // No automatic action (yet)
        },
      });
      
      console.log(`[IPSpoofing] Logged spoofing attempt to suspicious_activity_log`);
    }
    
    // Always proceed with request (non-blocking)
    next();
  } catch (error: any) {
    console.error('[IPSpoofing] Error detecting/logging IP spoofing:', error.message);
    // On error, proceed anyway (fail open)
    next();
  }
};

/**
 * Programmatic function to check for IP spoofing (for use in services/tests)
 */
export async function checkAndLogIPSpoofing(
  req: Request,
  sessionId?: string
): Promise<boolean> {
  try {
    const socketIPOverride =
      process.env.NODE_ENV === 'test'
        ? (req.headers['x-test-socket-ip'] as string | undefined)
        : undefined;

    const detection = detectIPSpoofing(req, socketIPOverride);
    
    if (detection.spoofingDetected) {
      const deviceInfo = extractDeviceInfo(req);
      let deviceDetailId: string | undefined;
      
      if (deviceInfo) {
        const fingerprint = fingerprintDoPedido(deviceInfo);
        if (fingerprint) {
          // fingerprintDoPedido já devolve o resumo gravado em fingerprint_hash;
          // aplicar outro resumo por cima fazia a busca nunca achar o aparelho (corrigido em 2026-11-28).
          const fingerprintHash = fingerprint;
          const device = await prisma.deviceDetail.findFirst({
            where: { fingerprint_hash: fingerprintHash },
          });
          if (device) {
            deviceDetailId = device.id;
          }
        }
      }
      
      await prisma.suspiciousActivityLog.create({
        data: {
          sessao_id: sessionId,
          device_detail_id: deviceDetailId,
          risk_score: 8, // FE-02: 0-10 scale
          reason: `IP spoofing: ${detection.reason}`,
          auto_action_taken: null,
        },
      });
      
      return true;
    }
    
    return false;
  } catch (error: any) {
    console.error('[IPSpoofing] Error checking/logging IP spoofing:', error.message);
    return false;
  }
}
