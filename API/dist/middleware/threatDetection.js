"use strict";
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
exports.monitorThreats = exports.detectThreats = void 0;
const ThreatDetectionService_1 = require("../services/security/threatDetection/ThreatDetectionService");
const deviceDetailService_1 = require("../services/security/deviceDetailService");
const sessionServiceSecure_1 = require("../services/auth/sessionServiceSecure");
const getClientIP_1 = require("../utils/getClientIP");
/**
 * Extract device info from request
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
            userAgent: parsed.user_agent || parsed.userAgent || rawUA || 'unknown',
            deviceType: parsed.device_type || parsed.deviceType || 'unknown',
            screenResolution: parsed.screen_resolution || parsed.screenResolution || null,
            screenColorDepth: parsed.screen_color_depth || parsed.screenColorDepth || null,
            pixelRatio: parsed.pixel_ratio || parsed.pixelRatio || null,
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
const detectThreats = async (req, res, next) => {
    try {
        const ip = (0, getClientIP_1.getClientIP)(req) || 'unknown';
        const deviceInfo = extractDeviceInfo(req);
        // Get device detail ID if available
        let deviceDetailId = null;
        if (deviceInfo) {
            const fingerprint = (0, sessionServiceSecure_1.computeDeviceFingerprint)(deviceInfo);
            if (fingerprint) {
                const fingerprintHash = deviceDetailService_1.DeviceDetailService.hashFingerprint(fingerprint);
                const { prisma } = await Promise.resolve().then(() => __importStar(require('../prismaClient')));
                const device = await prisma.deviceDetail.findFirst({
                    where: { fingerprint_hash: fingerprintHash },
                });
                if (device) {
                    deviceDetailId = device.id;
                }
            }
        }
        // Get user ID from request (assuming auth middleware has set it)
        const usuarioId = req.user?.id || req.userId;
        // Check if access should be blocked
        const blockCheck = await ThreatDetectionService_1.ThreatDetectionService.shouldBlockAccess({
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
        const threat = await ThreatDetectionService_1.ThreatDetectionService.detectThreats({
            usuarioId,
            email: req.user?.email,
            deviceDetailId,
            ipAddress: ip,
            userAgent: deviceInfo?.userAgent,
        });
        // If high-risk threat detected, record it and potentially block
        if (threat.threatDetected && threat.riskScore >= 8) {
            await ThreatDetectionService_1.ThreatDetectionService.recordAndRespondToThreat(threat, {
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
        req.threatInfo = {
            detected: threat.threatDetected,
            riskScore: threat.riskScore,
            reason: threat.reason,
        };
        next();
    }
    catch (error) {
        console.error('[ThreatDetection] Middleware error:', error.message);
        // On error, allow request to proceed (fail open for availability)
        next();
    }
};
exports.detectThreats = detectThreats;
/**
 * Lighter version for endpoints that need detection but shouldn't block
 * Just records threats without blocking access
 */
const monitorThreats = async (req, res, next) => {
    try {
        const ip = (0, getClientIP_1.getClientIP)(req) || 'unknown';
        const deviceInfo = extractDeviceInfo(req);
        let deviceDetailId = null;
        if (deviceInfo) {
            const fingerprint = (0, sessionServiceSecure_1.computeDeviceFingerprint)(deviceInfo);
            if (fingerprint) {
                const fingerprintHash = deviceDetailService_1.DeviceDetailService.hashFingerprint(fingerprint);
                const { prisma } = await Promise.resolve().then(() => __importStar(require('../prismaClient')));
                const device = await prisma.deviceDetail.findFirst({
                    where: { fingerprint_hash: fingerprintHash },
                });
                if (device) {
                    deviceDetailId = device.id;
                }
            }
        }
        const usuarioId = req.user?.id || req.userId;
        // Run threat detection (non-blocking)
        const threat = await ThreatDetectionService_1.ThreatDetectionService.detectThreats({
            usuarioId,
            email: req.user?.email,
            deviceDetailId,
            ipAddress: ip,
            userAgent: deviceInfo?.userAgent,
        });
        if (threat.threatDetected) {
            // Record but don't block
            await ThreatDetectionService_1.ThreatDetectionService.recordAndRespondToThreat(threat, {
                usuarioId,
                deviceDetailId,
                ipAddress: ip,
            });
        }
        req.threatInfo = {
            detected: threat.threatDetected,
            riskScore: threat.riskScore,
            reason: threat.reason,
        };
        next();
    }
    catch (error) {
        console.error('[ThreatDetection] Monitor middleware error:', error.message);
        next();
    }
};
exports.monitorThreats = monitorThreats;
//# sourceMappingURL=threatDetection.js.map