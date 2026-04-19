// API Key Authentication Middleware
// Validates that requests come from authorized frontend(s)

import { Request, Response, NextFunction } from 'express';
import { getClientIP } from '../utils/getClientIP';

/**
 * Middleware to validate API key from frontend
 * Adds an extra layer of security beyond CORS
 * 
 * Frontend should send: X-API-Key header
 * Backend should have: FRONTEND_API_KEY environment variable
 */
export const validateApiKey = (req: Request, res: Response, next: NextFunction): void => {
    // Get API key from request header
    const apiKey = req.headers['x-api-key'] as string | undefined;
    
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
        console.warn('[Security] Request without API key from:', getClientIP(req), req.path);
        res.status(401).json({ 
            error: 'Authentication required',
            details: ['API key is required']
        });
        return;
    }
    
    // Validate API key
    if (apiKey !== validApiKey) {
        console.warn('[Security] Invalid API key attempt:', {
            ip: getClientIP(req),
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

/**
 * Optional: Middleware to skip API key validation for specific routes
 * Use this wrapper to bypass API key check for public endpoints
 */
export const optionalApiKey = (req: Request, res: Response, next: NextFunction): void => {
    const apiKey = req.headers['x-api-key'] as string | undefined;
    const validApiKey = process.env.FRONTEND_API_KEY;
    
    // If API key provided and valid, mark request as authenticated
    if (apiKey && validApiKey && apiKey === validApiKey) {
        (req as any).apiKeyValidated = true;
    }
    
    // Continue regardless of API key validity
    next();
};

/**
 * Health check middleware - bypasses API key validation
 * Use for Kubernetes health/readiness probes
 */
export const skipApiKeyForHealthChecks = (req: Request, res: Response, next: NextFunction): void => {
    const healthPaths = ['/health', '/readiness', '/liveness'];
    
    if (healthPaths.includes(req.path)) {
        return next();
    }
    
    // Not a health check, validate API key
    validateApiKey(req, res, next);
};
