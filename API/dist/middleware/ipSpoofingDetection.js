"use strict";
/**
 * IP Spoofing Detection Middleware
 *
 * Detects when clients attempt to spoof their IP address using proxy headers
 * (X-Forwarded-For, X-Real-IP, CF-Connecting-IP) from untrusted sources.
 *
 * Logs spoofing attempts to suspicious_activity_log with high risk score.
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.detectAndLogIPSpoofing = void 0;
exports.checkAndLogIPSpoofing = checkAndLogIPSpoofing;
const getClientIP_1 = require("../utils/getClientIP");
const deviceDetailService_1 = require("../services/security/deviceDetailService");
const sessionServiceSecure_1 = require("../services/auth/sessionServiceSecure");
const prismaClient_1 = require("../prismaClient");
/**
 * Extract device info from request for logging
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
 * Middleware to detect and log IP spoofing attempts
 * Does NOT block the request - only logs for monitoring
 */
const detectAndLogIPSpoofing = async (req, res, next) => {
    try {
        // In test environments allow overriding the socket IP via a header so
        // integration tests can simulate requests from non-localhost addresses.
        const socketIPOverride = process.env.NODE_ENV === 'test'
            ? req.headers['x-test-socket-ip']
            : undefined;
        // Guarda o IP do socket enquanto a conexão existe — as checagens
        // assíncronas (sessão) o reutilizam.
        (0, getClientIP_1.captureSocketIP)(req);
        // Detect spoofing attempt
        const detection = (0, getClientIP_1.detectIPSpoofing)(req, socketIPOverride);
        if (detection.spoofingDetected) {
            console.warn(`[IPSpoofing] Spoofing attempt detected from ${detection.socketIP}`, {
                attemptedIP: detection.attemptedIP,
                headers: detection.spoofedHeaders,
            });
            // Get device details for logging
            const deviceInfo = extractDeviceInfo(req);
            let deviceDetailId;
            if (deviceInfo) {
                const fingerprint = (0, sessionServiceSecure_1.computeDeviceFingerprint)(deviceInfo);
                if (fingerprint) {
                    const fingerprintHash = deviceDetailService_1.DeviceDetailService.hashFingerprint(fingerprint);
                    const device = await prismaClient_1.prisma.deviceDetail.findFirst({
                        where: { fingerprint_hash: fingerprintHash },
                    });
                    if (device) {
                        deviceDetailId = device.id;
                    }
                }
            }
            // Log to suspicious_activity_log (device_detail_id is now optional)
            // User is inferred from sessao_id relation if session exists
            await prismaClient_1.prisma.suspiciousActivityLog.create({
                data: {
                    sessao_id: req.sessionId,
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
    }
    catch (error) {
        console.error('[IPSpoofing] Error detecting/logging IP spoofing:', error.message);
        // On error, proceed anyway (fail open)
        next();
    }
};
exports.detectAndLogIPSpoofing = detectAndLogIPSpoofing;
/**
 * Programmatic function to check for IP spoofing (for use in services/tests)
 */
async function checkAndLogIPSpoofing(req, sessionId) {
    try {
        const socketIPOverride = process.env.NODE_ENV === 'test'
            ? req.headers['x-test-socket-ip']
            : undefined;
        const detection = (0, getClientIP_1.detectIPSpoofing)(req, socketIPOverride);
        if (detection.spoofingDetected) {
            const deviceInfo = extractDeviceInfo(req);
            let deviceDetailId;
            if (deviceInfo) {
                const fingerprint = (0, sessionServiceSecure_1.computeDeviceFingerprint)(deviceInfo);
                if (fingerprint) {
                    const fingerprintHash = deviceDetailService_1.DeviceDetailService.hashFingerprint(fingerprint);
                    const device = await prismaClient_1.prisma.deviceDetail.findFirst({
                        where: { fingerprint_hash: fingerprintHash },
                    });
                    if (device) {
                        deviceDetailId = device.id;
                    }
                }
            }
            await prismaClient_1.prisma.suspiciousActivityLog.create({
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
    }
    catch (error) {
        console.error('[IPSpoofing] Error checking/logging IP spoofing:', error.message);
        return false;
    }
}
//# sourceMappingURL=ipSpoofingDetection.js.map