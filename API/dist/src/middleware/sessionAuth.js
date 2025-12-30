"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.optionalAuth = exports.authenticateSession = void 0;
const sessionService_1 = require("../services/sessionService");
const authenticateSession = async (req, res, next) => {
    try {
        // Get session token from cookie or Authorization header
        let sessionToken = null;
        // Try to get from Authorization header (Bearer token)
        const authHeader = req.headers.authorization;
        if (authHeader && authHeader.startsWith('Bearer ')) {
            sessionToken = authHeader.substring(7);
        }
        // Try to get from cookie as fallback
        if (!sessionToken && req.cookies && req.cookies.session) {
            sessionToken = req.cookies.session;
        }
        if (!sessionToken) {
            res.status(401).json({
                error: 'Token de sessão não fornecido'
            });
            return;
        }
        // Validate session
        const sessionData = await sessionService_1.SessionService.validateSession(sessionToken);
        if (!sessionData) {
            res.status(401).json({
                error: 'Sessão inválida ou expirada.'
            });
            return;
        }
        // Attach user data to request
        req.user = sessionData.usuario;
        req.sessionId = sessionData.id;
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
        const authHeader = req.headers.authorization;
        if (authHeader && authHeader.startsWith('Bearer ')) {
            sessionToken = authHeader.substring(7);
        }
        if (!sessionToken && req.cookies && req.cookies.session) {
            sessionToken = req.cookies.session;
        }
        if (sessionToken) {
            const sessionData = await sessionService_1.SessionService.validateSession(sessionToken);
            if (sessionData) {
                req.user = sessionData.usuario;
                req.sessionId = sessionData.id;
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