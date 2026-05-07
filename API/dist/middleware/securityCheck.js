"use strict";
/**
 * Security Check Middleware
 *
 * Enforces automated security actions:
 * - Blocks rate-limited devices
 * - Blocks temporarily blocked IPs
 * - Returns appropriate HTTP status codes
 */
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
Object.defineProperty(exports, "__esModule", { value: true });
exports.checkSecurityRestrictions = void 0;
exports.checkSecurityRestrictionsForDevice = checkSecurityRestrictionsForDevice;
const suspiciousActivityAutoActionService_1 = require("../services/security/suspiciousActivityAutoActionService");
const deviceDetailService_1 = require("../services/security/deviceDetailService");
const sessionServiceSecure_1 = require("../services/auth/sessionServiceSecure");
const getClientIP_1 = require("../utils/getClientIP");
/**
 * Middleware to check if a device is rate-limited or IP is blocked
 * Should be applied to sensitive endpoints (login, password reset, etc.)
 */
const checkSecurityRestrictions = async (req, res, next) => {
    try {
        const ip = (0, getClientIP_1.getClientIP)(req) || 'unknown';
        // Check IP block first (faster, no device fingerprint needed)
        const ipBlocked = await suspiciousActivityAutoActionService_1.SuspiciousActivityAutoActionService.isIPBlocked(ip);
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
            const fingerprint = (0, sessionServiceSecure_1.computeDeviceFingerprint)(deviceInfo);
            if (fingerprint) {
                const fingerprintHash = deviceDetailService_1.DeviceDetailService.hashFingerprint(fingerprint);
                // Find device in database by fingerprint hash
                const { prisma } = await Promise.resolve().then(() => __importStar(require('../prismaClient')));
                const device = await prisma.deviceDetail.findFirst({
                    where: { fingerprint_hash: fingerprintHash }
                });
                if (device) {
                    const rateLimited = await suspiciousActivityAutoActionService_1.SuspiciousActivityAutoActionService.isDeviceRateLimited(device.id);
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
    }
    catch (error) {
        console.error('[Security] Error checking security restrictions:', error.message);
        // On error, allow request to proceed (fail open for availability)
        next();
    }
};
exports.checkSecurityRestrictions = checkSecurityRestrictions;
/**
 * Extract device info from request (same logic as auth controllers)
 */
function extractDeviceInfo(req) {
    const rawUA = req.headers['user-agent'];
    const headerRaw = req.headers['x-device-info'];
    let parsed = null;
    if (headerRaw) {
        try {
            parsed = JSON.parse(headerRaw);
        }
        catch {
            /* ignore */
        }
    }
    if (!parsed && req.body?.deviceInfo) {
        parsed = req.body.deviceInfo;
    }
    if (parsed) {
        return {
            user_agent: parsed.user_agent || rawUA || 'unknown',
            device_type: parsed.device_type || 'unknown',
            screen_resolution: parsed.screen_resolution || null,
            screen_color_depth: parsed.screen_color_depth || null,
            pixel_ratio: parsed.pixel_ratio || null,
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
async function checkSecurityRestrictionsForDevice(deviceDetailId, ipAddress) {
    // Check IP block
    const ipBlocked = await suspiciousActivityAutoActionService_1.SuspiciousActivityAutoActionService.isIPBlocked(ipAddress);
    if (ipBlocked) {
        return {
            allowed: false,
            reason: 'IP temporariamente bloqueado devido a atividade suspeita',
            statusCode: 429,
        };
    }
    // Check device rate limiting
    const rateLimited = await suspiciousActivityAutoActionService_1.SuspiciousActivityAutoActionService.isDeviceRateLimited(deviceDetailId);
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
//# sourceMappingURL=securityCheck.js.map