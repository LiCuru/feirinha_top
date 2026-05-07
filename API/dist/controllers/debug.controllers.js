"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.debugDeploymentInfo = exports.debugFingerprintCheck = void 0;
const prismaClient_1 = require("../prismaClient");
const crypto_1 = __importDefault(require("crypto"));
/**
 * Debug endpoint to check what fingerprint the client is sending vs what's stored
 * GET /debug/fingerprint-check
 */
const debugFingerprintCheck = async (req, res) => {
    try {
        const sessionId = req.sessionId;
        const userId = req.user?.id;
        if (!sessionId || !userId) {
            res.status(400).json({ error: 'Session not found' });
            return;
        }
        // Get current session from DB
        const session = await prismaClient_1.prisma.sessao.findUnique({
            where: { id: sessionId },
            include: {
                device_detail: {
                    select: {
                        id: true,
                        fingerprint_hash: true,
                        user_agent: true,
                        device_type: true,
                        screen_resolution: true,
                        screen_color_depth: true,
                        pixel_ratio: true,
                    }
                }
            }
        });
        if (!session) {
            res.status(404).json({ error: 'Session not found in database' });
            return;
        }
        // Parse incoming device info from header
        const deviceHeader = req.headers['x-device-info'];
        let incomingDeviceInfo = null;
        let incomingFingerprint = null;
        if (deviceHeader) {
            try {
                const parsed = JSON.parse(deviceHeader);
                incomingDeviceInfo = {
                    user_agent: parsed.user_agent || req.headers['user-agent'] || null,
                    device_type: parsed.device_type || null,
                    screen_resolution: parsed.screen_resolution || null,
                    screen_color_depth: parsed.screen_color_depth ?? null,
                    pixel_ratio: parsed.pixel_ratio ?? null,
                };
                // Compute fingerprint the same way the backend does
                // Normalize pixelRatio to 1 (as per the fix)
                const normalizedPixelRatio = 1;
                const characteristics = [
                    incomingDeviceInfo.user_agent,
                    incomingDeviceInfo.device_type ?? '',
                    incomingDeviceInfo.screen_resolution ?? '',
                    incomingDeviceInfo.screen_color_depth != null ? incomingDeviceInfo.screen_color_depth.toString() : '',
                    normalizedPixelRatio.toString(),
                ];
                incomingFingerprint = crypto_1.default.createHash('sha256').update(characteristics.join('|')).digest('hex');
            }
            catch (e) {
                incomingDeviceInfo = { error: 'Failed to parse x-device-info header' };
            }
        }
        // Response with debug info
        res.json({
            sessionId: session.id,
            userId: session.usuario_id,
            storedDevice: {
                id: session.device_detail?.id,
                fingerprint_hash: session.device_detail?.fingerprint_hash,
                user_agent: session.device_detail?.user_agent,
                device_type: session.device_detail?.device_type,
                screen_resolution: session.device_detail?.screen_resolution,
                screen_color_depth: session.device_detail?.screen_color_depth,
                pixel_ratio: session.device_detail?.pixel_ratio,
            },
            incomingDevice: incomingDeviceInfo,
            incomingFingerprint,
            fingerprintsMatch: incomingFingerprint === session.device_detail?.fingerprint_hash,
            sessionStatus: {
                revoked: session.revoked,
                revoked_reason: session.revoked_reason,
                created_at: session.created_at,
                last_used_at: session.last_used_at,
                expires_at: session.expires_at,
            }
        });
    }
    catch (e) {
        console.error('[debug] fingerprintCheck error:', e);
        res.status(500).json({ error: 'Internal server error', message: e.message });
    }
};
exports.debugFingerprintCheck = debugFingerprintCheck;
/**
 * Debug endpoint to show deployment info
 * GET /debug/deployment-info
 */
const debugDeploymentInfo = async (_req, res) => {
    const fs = require('fs');
    const path = require('path');
    try {
        // Read the deviceInfo.ts file to check if it has the fix
        const frontendDeviceInfoPath = path.join(__dirname, '../../frontend/src/utils/deviceInfo.ts');
        let frontendHasFix = false;
        try {
            if (fs.existsSync(frontendDeviceInfoPath)) {
                const content = fs.readFileSync(frontendDeviceInfoPath, 'utf8');
                frontendHasFix = content.includes('const pixelRatio = 1');
            }
        }
        catch {
            // File doesn't exist in API container
        }
        // Check backend file
        const backendServicePath = path.join(__dirname, '../services/auth/sessionServiceSecure.ts');
        let backendHasFix = false;
        try {
            if (fs.existsSync(backendServicePath)) {
                const content = fs.readFileSync(backendServicePath, 'utf8');
                backendHasFix = content.includes('const normalizedPixelRatio = 1');
            }
        }
        catch (e) {
            console.log('Could not read backend file:', e);
        }
        res.json({
            timestamp: new Date().toISOString(),
            nodeVersion: process.version,
            env: process.env.NODE_ENV,
            backendHasFix: backendHasFix,
            frontendHasFix: frontendHasFix || 'Cannot check from backend (separate container)',
            message: 'If backendHasFix is false, the deployment did not include the fingerprint fix'
        });
    }
    catch (e) {
        console.error('[debug] deploymentInfo error:', e);
        res.status(500).json({ error: 'Internal server error', message: e.message });
    }
};
exports.debugDeploymentInfo = debugDeploymentInfo;
//# sourceMappingURL=debug.controllers.js.map