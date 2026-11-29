/**
 * Threat Detection Middleware
 * 
 * Apply comprehensive threat detection to sensitive endpoints.
 * Should be used on endpoints like:
 * - Password reset
 * - 2FA setup/disable
 * - Account deletion
 * - Email change
 */

import { Request, Response, NextFunction } from 'express';
import { ThreatDetectionService } from '../services/security/threatDetection/ThreatDetectionService';
import { fingerprintDoPedido } from '../services/auth/sessionServiceSecure';
import { getClientIP } from '../utils/getClientIP';

/**
 * Extract device info from request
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
 * Middleware for threat detection on sensitive endpoints
 * Blocks access if high-risk threats are detected
 */
export const detectThreats = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const ip = getClientIP(req) || 'unknown';
    const deviceInfo = extractDeviceInfo(req);
    
    // Get device detail ID if available
    let deviceDetailId: string | null = null;
    if (deviceInfo) {
      const fingerprint = fingerprintDoPedido(deviceInfo);
      if (fingerprint) {
        // fingerprintDoPedido já devolve o resumo gravado em fingerprint_hash;
        // aplicar outro resumo por cima fazia a busca nunca achar o aparelho (corrigido em 2026-11-28).
        const fingerprintHash = fingerprint;
        const { prisma } = await import('../prismaClient');
        const device = await prisma.deviceDetail.findFirst({
          where: { fingerprint_hash: fingerprintHash },
        });
        if (device) {
          deviceDetailId = device.id;
        }
      }
    }

    // Get user ID from request (assuming auth middleware has set it)
    const usuarioId = (req as any).user?.id || (req as any).userId;

    // Check if access should be blocked
    const blockCheck = await ThreatDetectionService.shouldBlockAccess({
      usuarioId,
      deviceDetailId,
      ipAddress: ip,
    });

    if (blockCheck.blocked) {
      res.status(403).json({
        error: blockCheck.reason || 'Acesso bloqueado devido a atividade suspeita.',
      });
      return;
    }

    // Run threat detection
    const threat = await ThreatDetectionService.detectThreats({
      usuarioId,
      email: (req as any).user?.email,
      deviceDetailId,
      ipAddress: ip,
      userAgent: deviceInfo?.userAgent,
    });

    // If high-risk threat detected, record it and potentially block
    if (threat.threatDetected && threat.riskScore >= 8) {
      await ThreatDetectionService.recordAndRespondToThreat(threat, {
        usuarioId,
        deviceDetailId,
        ipAddress: ip,
      });

      // Block critical threats
      if (threat.riskScore >= 9) {
        res.status(403).json({
          error: 'Atividade suspeita detectada. Por favor, entre em contato com o suporte.',
        });
        return;
      }
    }

    // Attach threat info to request for controllers to use
    (req as any).threatInfo = {
      detected: threat.threatDetected,
      riskScore: threat.riskScore,
      reason: threat.reason,
    };

    next();
  } catch (error: any) {
    console.error('[ThreatDetection] Middleware error:', error.message);
    // On error, allow request to proceed (fail open for availability)
    next();
  }
};

/**
 * Lighter version for endpoints that need detection but shouldn't block
 * Just records threats without blocking access
 */
export const monitorThreats = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const ip = getClientIP(req) || 'unknown';

    // authenticateSession já rodou os mesmos detectores dentro de
    // validateSession (com o aparelho e a sessão em mãos). Reaproveita o
    // resultado: antes, cada requisição autenticada repetia ~15 consultas para
    // responder a mesma pergunta — e uma ameaça de nota >= 7 era registrada
    // duas vezes. Aqui sobra a tentativa de registrar as de nota menor, que
    // validateSession não grava.
    //
    // ATENÇÃO (comportamento antigo, mantido de propósito): este registro vai
    // SEM id de sessão, e recordSuspiciousActivity recusa registro sem sessão
    // ou tentativa — então, na prática, ameaça de nota < 7 numa requisição
    // autenticada nunca foi gravada nem gerou ação automática. Passar o
    // sessionId aqui LIGARIA ações automáticas (captcha, limite de taxa…) para
    // notas 3 a 6; é decisão de produto, não foi tomada.
    const daSessao = (req as any).sessionThreat;
    if (daSessao) {
      if (daSessao.threatDetected && !daSessao.recorded) {
        await ThreatDetectionService.recordAndRespondToThreat(daSessao, {
          usuarioId: (req as any).user?.id,
          deviceDetailId: (req as any).deviceDetailId ?? null,
          ipAddress: ip,
        });
      }
      (req as any).threatInfo = {
        detected: daSessao.threatDetected,
        riskScore: daSessao.riskScore,
        reason: daSessao.reason,
      };
      next();
      return;
    }

    // Sem resultado da sessão (rota sem authenticateSession antes, ou a
    // detecção falhou lá): roda aqui.
    const deviceInfo = extractDeviceInfo(req);
    
    let deviceDetailId: string | null = null;
    if (deviceInfo) {
      const fingerprint = fingerprintDoPedido(deviceInfo);
      if (fingerprint) {
        // fingerprintDoPedido já devolve o resumo gravado em fingerprint_hash;
        // aplicar outro resumo por cima fazia a busca nunca achar o aparelho (corrigido em 2026-11-28).
        const fingerprintHash = fingerprint;
        const { prisma } = await import('../prismaClient');
        const device = await prisma.deviceDetail.findFirst({
          where: { fingerprint_hash: fingerprintHash },
        });
        if (device) {
          deviceDetailId = device.id;
        }
      }
    }

    const usuarioId = (req as any).user?.id || (req as any).userId;

    // Run threat detection (non-blocking)
    const threat = await ThreatDetectionService.detectThreats({
      usuarioId,
      email: (req as any).user?.email,
      deviceDetailId,
      ipAddress: ip,
      userAgent: deviceInfo?.userAgent,
    });

    if (threat.threatDetected) {
      // Record but don't block
      await ThreatDetectionService.recordAndRespondToThreat(threat, {
        usuarioId,
        deviceDetailId,
        ipAddress: ip,
      });
    }

    (req as any).threatInfo = {
      detected: threat.threatDetected,
      riskScore: threat.riskScore,
      reason: threat.reason,
    };

    next();
  } catch (error: any) {
    console.error('[ThreatDetection] Monitor middleware error:', error.message);
    next();
  }
};
