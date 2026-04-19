"use strict";
// API Key Authentication Middleware
// Validates that requests come from authorized frontend(s)
Object.defineProperty(exports, "__esModule", { value: true });
exports.skipApiKeyForHealthChecks = exports.optionalApiKey = exports.validateApiKey = void 0;
const getClientIP_1 = require("../utils/getClientIP");
/**
 * Middleware to validate API key from frontend
 * Adds an extra layer of security beyond CORS
 *
 * Frontend should send: X-API-Key header
 * Backend should have: FRONTEND_API_KEY environment variable
 */
const validateApiKey = (req, res, next) => {
    // Get API key from request header
    const apiKey = req.headers['x-api-key'];
    // Get expected API key from environment
    const validApiKey = process.env.FRONTEND_API_KEY;
    // Check if API key is configured
    if (!validApiKey) {
        console.error('[Security] FRONTEND_API_KEY environment variable not set!');
        res.status(500).json({
            error: 'Server configuration error',
            details: ['API key validation is not properly configured']
        });
        return;
    }
    // Check if API key was provided
    if (!apiKey) {
        console.warn('[Security] Request without API key from:', (0, getClientIP_1.getClientIP)(req), req.path);
        res.status(401).json({
            error: 'Authentication required',
            details: ['API key is required']
        });
        return;
    }
    // Validate API key
    if (apiKey !== validApiKey) {
        console.warn('[Security] Invalid API key attempt:', {
            ip: (0, getClientIP_1.getClientIP)(req),
            path: req.path,
            origin: req.headers.origin,
            userAgent: req.headers['user-agent'],
            providedKey: apiKey.substring(0, 8) + '...' // Log only first 8 chars for security
        });
        res.status(403).json({
            error: 'Invalid API key',
            details: ['The provided API key is not valid']
        });
        return;
    }
    // API key is valid, continue
    next();
};
exports.validateApiKey = validateApiKey;
/**
 * Optional: Middleware to skip API key validation for specific routes
 * Use this wrapper to bypass API key check for public endpoints
 */
const optionalApiKey = (req, res, next) => {
    const apiKey = req.headers['x-api-key'];
    const validApiKey = process.env.FRONTEND_API_KEY;
    // If API key provided and valid, mark request as authenticated
    if (apiKey && validApiKey && apiKey === validApiKey) {
        req.apiKeyValidated = true;
    }
    // Continue regardless of API key validity
    next();
};
exports.optionalApiKey = optionalApiKey;
/**
 * Health check middleware - bypasses API key validation
 * Use for Kubernetes health/readiness probes
 */
const skipApiKeyForHealthChecks = (req, res, next) => {
    const healthPaths = ['/health', '/readiness', '/liveness'];
    if (healthPaths.includes(req.path)) {
        return next();
    }
    // Not a health check, validate API key
    (0, exports.validateApiKey)(req, res, next);
};
exports.skipApiKeyForHealthChecks = skipApiKeyForHealthChecks;
//# sourceMappingURL=apiKeyAuth.js.map