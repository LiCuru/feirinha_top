import { Request, Response, NextFunction } from 'express';
import { SecureSessionService } from '../services/sessionServiceSecure';

// Extend Express Request interface to include user
declare global {
    namespace Express {
        interface Request {
            user?: {
                id: string;
                email: string;
                username_slug?: string | null;
                email_validado?: boolean;
                banned?: boolean;
                deleted_at?: Date | null;
                role?: string;
            };
            sessionId?: string;
            sessionToken?: string;
            sessionDetailId?: string;
        }
    }
}

export const authenticateSession = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
        // Get session token from cookie or Authorization header
        let sessionToken: string | null = null;
        let headerToken: string | null = null;
        let cookieToken: string | null = null;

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
        const sessionData = await SecureSessionService.validateSession(
            sessionToken,
            currentIP,
            currentUA
        );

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
    } catch (error) {
        console.error('Erro na autenticação de sessão:', error);
        res.status(500).json({ 
            error: 'Erro interno do servidor' 
        });
        return;
    }
};

// Optional middleware for routes that work with or without authentication
export const optionalAuth = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
        let sessionToken: string | null = null;
        let headerToken: string | null = null;
        let cookieToken: string | null = null;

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

            const sessionData = await SecureSessionService.validateSession(
                sessionToken,
                currentIP,
                currentUA
            );
            
            if (sessionData.valid) {
                req.user = sessionData.user;
                req.sessionId = sessionData.session?.id;
                req.sessionToken = sessionToken;
            }
        }

        next();
    } catch (error) {
        // Continue without authentication on error
        next();
    }
};

// Export AuthenticatedRequest type for use in other middleware
export type AuthenticatedRequest = Request;
