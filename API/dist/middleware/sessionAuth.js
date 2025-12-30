"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.optionalAuth = exports.authenticateSession = void 0;
const sessionServiceSecure_1 = require("../services/sessionServiceSecure");
const authenticateSession = async (req, res, next) => {
    try {
        // Get session token from cookie or Authorization header
        let sessionToken = null;
        let headerToken = null;
        let cookieToken = null;
        // Try to get from Authorization header (Bearer token)
        const authHeader = req.headers.authorization;
        if (authHeader && authHeader.startsWith('Bearer ')) {
            headerToken = authHeader.substring(7);
        }
        // Try to get from cookie
        if (req.cookies && req.cookies.session) {
            cookieToken = req.cookies.session;
        }
        // If both are provided, they must match
        if (headerToken && cookieToken && headerToken !== cookieToken) {
            res.status(401).json({
                error: 'Token mismatch entre header e cookie'
            });
            return;
        }
        // Use whichever token is available
        sessionToken = headerToken || cookieToken;
        if (!sessionToken) {
            res.status(401).json({
                error: 'Token de sessão não fornecido'
            });
            return;
        }
        // Get current IP and user agent for adaptive IP binding
        const currentIP = req.ip || req.socket.remoteAddress;
        const currentUA = req.headers['user-agent'];
        // Validate session with IP tracking
        const sessionData = await sessionServiceSecure_1.SecureSessionService.validateSession(sessionToken, currentIP, currentUA);
        if (!sessionData.valid) {
            // Check if re-authentication is required (high risk detected)
            if (sessionData.requiresReauth) {
                res.status(401).json({
                    error: sessionData.reason || 'Atividade suspeita detectada',
                    requiresReauth: true,
                    hint: 'Por favor, faça login novamente para sua segurança'
                });
                return;
            }
            res.status(401).json({
                error: sessionData.reason || 'Sessão inválida ou expirada'
            });
            return;
        }
        // Log suspicious activity (but allow the request)
        if (sessionData.suspicious) {
            console.warn(`[Security] Suspicious activity detected for user ${sessionData.user?.id}: IP change from session ${sessionData.session?.id}`);
        }
        // Attach user data to request
        req.user = sessionData.user;
        req.sessionId = sessionData.session?.id;
        req.sessionToken = sessionToken;
        next();
    }
    catch (error) {
        console.error('Erro na autenticação de sessão:', error);
        res.status(500).json({
            error: 'Erro interno do servidor'
        });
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
        // If both are provided, they must match
        if (headerToken && cookieToken && headerToken !== cookieToken) {
            // For optional auth, just skip authentication on mismatch
            next();
            return;
        }
        // Use whichever token is available
        sessionToken = headerToken || cookieToken;
        if (sessionToken) {
            // Get current IP and user agent for adaptive IP binding
            const currentIP = req.ip || req.socket.remoteAddress;
            const currentUA = req.headers['user-agent'];
            const sessionData = await sessionServiceSecure_1.SecureSessionService.validateSession(sessionToken, currentIP, currentUA);
            if (sessionData.valid) {
                req.user = sessionData.user;
                req.sessionId = sessionData.session?.id;
                req.sessionToken = sessionToken;
            }
        }
        next();
    }
    catch (error) {
        // Continue without authentication on error
        next();
    }
};
exports.optionalAuth = optionalAuth;
//# sourceMappingURL=sessionAuth.js.map