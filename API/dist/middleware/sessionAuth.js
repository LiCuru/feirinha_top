"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.optionalAuth = exports.authenticateSession = void 0;
const sessionServiceSecure_1 = require("../services/auth/sessionServiceSecure");
const getClientIP_1 = require("../utils/getClientIP");
const termsService_1 = require("../services/user/termsService");
// Paths that bypass the consent check (so users can still log out, read/sign
// docs, and admins can publish new versions even if their own consent lapsed).
const CONSENT_EXEMPT_PREFIXES = ['/auth/', '/terms/', '/admin/terms/'];
/** Parse the x-device-info header (or body.deviceInfo) into a DeviceInfo object. */
function parseDeviceInfo(req) {
    const ip = (0, getClientIP_1.getClientIP)(req);
    const rawUA = req.headers['user-agent'];
    const header = req.headers['x-device-info'];
    if (header) {
        try {
            const p = JSON.parse(header);
            return {
                ip,
                userAgent: p.user_agent || rawUA || null,
                deviceType: p.device_type || null,
                screenResolution: p.screen_resolution || null,
                screenColorDepth: p.screen_color_depth ?? null,
                pixelRatio: p.pixel_ratio ?? null,
                macAddress: p.mac_address || p.MAC_address || null,
            };
        }
        catch {
            // malformed header — fall through to UA-only fallback
        }
    }
    // Fallback: only the User-Agent is available (e.g. server-to-server calls)
    return { ip, userAgent: rawUA || null };
}
const authenticateSession = async (req, res, next) => {
    try {
        let sessionToken = null;
        let headerToken = null;
        let cookieToken = null;
        const authHeader = req.headers.authorization;
        if (authHeader && authHeader.startsWith('Bearer ')) {
            headerToken = authHeader.substring(7);
        }
        if (req.cookies && req.cookies.session) {
            cookieToken = req.cookies.session;
        }
        if (headerToken && cookieToken && headerToken !== cookieToken) {
            res.status(401).json({ error: 'Token mismatch entre header e cookie' });
            return;
        }
        sessionToken = headerToken || cookieToken;
        if (!sessionToken) {
            res.status(401).json({ error: 'Token de sessão não fornecido' });
            return;
        }
        const sessionData = await sessionServiceSecure_1.SecureSessionService.validateSession(sessionToken, parseDeviceInfo(req));
        if (!sessionData.valid) {
            if (sessionData.requiresReauth) {
                res.status(401).json({
                    error: sessionData.reason || 'Atividade suspeita detectada',
                    requiresReauth: true,
                    hint: 'Por favor, faça login novamente para sua segurança'
                });
                return;
            }
            res.status(401).json({ error: sessionData.reason || 'Sessão inválida ou expirada' });
            return;
        }
        if (sessionData.suspicious) {
            console.warn(`[Security] Suspicious activity detected for user ${sessionData.user?.id}: IP change from session ${sessionData.session?.id}`);
        }
        req.user = sessionData.user;
        req.sessionId = sessionData.session?.id;
        req.sessionToken = sessionToken;
        req.deviceDetailId = sessionData.session?.device_detail_id ?? undefined;
        // Block any authenticated action when the user has not signed a
        // currently-valid Termos de Uso or Política de Privacidade, except on
        // whitelisted paths so they can read/sign the docs and log out.
        const path = req.path;
        const exempt = CONSENT_EXEMPT_PREFIXES.some(prefix => path.startsWith(prefix));
        if (!exempt && req.user) {
            const consent = await termsService_1.TermsService.getUserConsentStatus(req.user.id);
            if (consent.consentRequired) {
                res.status(403).json({
                    error: 'Consentimento obrigatório',
                    code: 'CONSENT_REQUIRED',
                    details: consent,
                });
                return;
            }
        }
        next();
    }
    catch (error) {
        console.error('Erro na autenticação de sessão:', error);
        res.status(500).json({ error: 'Erro interno do servidor' });
        return;
    }
};
exports.authenticateSession = authenticateSession;
// Optional middleware for routes that work with or without authentication
const optionalAuth = async (req, res, next) => {
    try {
        let sessionToken = null;
        let headerToken = null;
        let cookieToken = null;
        const authHeader = req.headers.authorization;
        if (authHeader && authHeader.startsWith('Bearer ')) {
            headerToken = authHeader.substring(7);
        }
        if (req.cookies && req.cookies.session) {
            cookieToken = req.cookies.session;
        }
        if (headerToken && cookieToken && headerToken !== cookieToken) {
            next();
            return;
        }
        sessionToken = headerToken || cookieToken;
        if (sessionToken) {
            const sessionData = await sessionServiceSecure_1.SecureSessionService.validateSession(sessionToken, parseDeviceInfo(req));
            if (sessionData.valid) {
                req.user = sessionData.user;
                req.sessionId = sessionData.session?.id;
                req.sessionToken = sessionToken;
                req.deviceDetailId = sessionData.session?.device_detail_id ?? undefined;
            }
        }
        next();
    }
    catch (error) {
        next();
    }
};
exports.optionalAuth = optionalAuth;
//# sourceMappingURL=sessionAuth.js.map