/**
 * Security Check Middleware
 * 
 * Enforces automated security actions:
 * - Blocks rate-limited devices
 * - Blocks temporarily blocked IPs
 * - Returns appropriate HTTP status codes
 */

import { Request, Response, NextFunction } from 'express';
import { SuspiciousActivityAutoActionService } from '../services/security/suspiciousActivityAutoActionService';
import { fingerprintDoPedido } from '../services/auth/sessionServiceSecure';
import { getClientIP } from '../utils/getClientIP';

export interface SecurityCheckResult {
    allowed: boolean;
    reason?: string;
    statusCode: number;
}

/**
 * Middleware to check if a device is rate-limited or IP is blocked
 * Should be applied to sensitive endpoints (login, password reset, etc.)
 */
export const checkSecurityRestrictions = async (
    req: Request,
    res: Response,
    next: NextFunction
): Promise<void> => {
    try {
        const ip = getClientIP(req) || 'unknown';
        
        // Check IP block first (faster, no device fingerprint needed)
        const ipBlocked = await SuspiciousActivityAutoActionService.isIPBlocked(ip);
        if (ipBlocked) {
            console.warn(`[Security] IP blocked: ${ip}`);
            res.status(429).json({
                error: 'Muitas tentativas suspeitas. Tente novamente mais tarde.',
                retryAfter: 3600, // 1 hour in seconds
            });
            return;
        }

        // Check device rate limiting (requires device fingerprint)
        const deviceInfo = extractDeviceInfo(req);
        if (deviceInfo) {
            const fingerprint = fingerprintDoPedido(deviceInfo);
            if (fingerprint) {
                // fingerprintDoPedido já devolve o resumo gravado em fingerprint_hash;
                // aplicar outro resumo por cima fazia a busca nunca achar o aparelho (corrigido em 2026-11-28).
                const fingerprintHash = fingerprint;
                // Find device in database by fingerprint hash
                const { prisma } = await import('../prismaClient');
                const device = await prisma.deviceDetail.findFirst({
                    where: { fingerprint_hash: fingerprintHash }
                });
                if (device) {
                    // Identificador de uma conta só: a espera vale para ele. Usado
                    // por várias contas (mesmo modelo de celular e navegador): vale
                    // só para a faixa de rede de onde partiu o ataque — a regra
                    // mora em isDeviceRateLimited.
                    const rateLimited = await SuspiciousActivityAutoActionService.isDeviceRateLimited(device.id, ip);
                    if (rateLimited) {
                        console.warn(`[Security] Device rate-limited: ${device.id}`);
                        res.status(429).json({
                            error: 'Muitas tentativas. Aguarde alguns minutos antes de tentar novamente.',
                            retryAfter: 900, // 15 minutes in seconds
                        });
                        return;
                    }
                }
            }
        }

        // All checks passed, proceed
        next();
    } catch (error: any) {
        console.error('[Security] Error checking security restrictions:', error.message);
        // On error, allow request to proceed (fail open for availability)
        next();
    }
};

/**
 * Extract device info from request (same logic as auth controllers)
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
            user_agent: (parsed.user_agent as string) || rawUA || 'unknown',
            device_type: (parsed.device_type as string) || 'unknown',
            screen_resolution: (parsed.screen_resolution as string) || null,
            screen_color_depth: (parsed.screen_color_depth as number) || null,
            pixel_ratio: (parsed.pixel_ratio as number) || null,
        };
    }

    if (rawUA) {
        return {
            user_agent: rawUA,
            device_type: 'unknown',
            screen_resolution: null,
            screen_color_depth: null,
            pixel_ratio: null,
        };
    }

    return null;
}

/**
 * Programmatic check without middleware (for use in services)
 */
export async function checkSecurityRestrictionsForDevice(
    deviceDetailId: string,
    ipAddress: string
): Promise<SecurityCheckResult> {
    // Check IP block
    const ipBlocked = await SuspiciousActivityAutoActionService.isIPBlocked(ipAddress);
    if (ipBlocked) {
        return {
            allowed: false,
            reason: 'IP temporariamente bloqueado devido a atividade suspeita',
            statusCode: 429,
        };
    }

    // Check device rate limiting
    const rateLimited = await SuspiciousActivityAutoActionService.isDeviceRateLimited(deviceDetailId);
    if (rateLimited) {
        return {
            allowed: false,
            reason: 'Dispositivo temporariamente limitado devido a tentativas suspeitas',
            statusCode: 429,
        };
    }

    return {
        allowed: true,
        statusCode: 200,
    };
}
