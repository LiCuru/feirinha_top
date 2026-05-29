import { Request, Response, NextFunction } from 'express';
import { SecureSessionService } from '../services/auth/sessionServiceSecure';
import { DeviceInfo } from '../services/security/deviceDetailService';
import { getClientIP } from '../utils/getClientIP';
import { TermsService } from '../services/user/termsService';

// Paths that bypass the consent check (so users can still log out, read/sign
// docs, and admins can publish new versions even if their own consent lapsed).
const CONSENT_EXEMPT_PREFIXES = ['/auth/', '/terms/', '/admin/terms/'];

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
            /** device_detail.id for the session — used by activity-log helpers */
            deviceDetailId?: string;
        }
    }
}

/** Parse the x-device-info header (or body.deviceInfo) into a DeviceInfo object. */
function parseDeviceInfo(req: Request): DeviceInfo & { ip?: string } {
    const ip = getClientIP(req);
    const rawUA = req.headers['user-agent'];

    const header = req.headers['x-device-info'];
    if (header) {
        try {
            const p = JSON.parse(header as string);
            return {
                ip,
                userAgent:        p.user_agent         || rawUA          || null,
                deviceType:       p.device_type                           || null,
                screenResolution: p.screen_resolution                     || null,
                screenColorDepth: p.screen_color_depth  ?? null,
                pixelRatio:       p.pixel_ratio         ?? null,
                macAddress:       p.mac_address         || p.MAC_address  || null,
            };
        } catch {
            // malformed header — fall through to UA-only fallback
        }
    }

    // Fallback: only the User-Agent is available (e.g. server-to-server calls)
    return { ip, userAgent: rawUA || null };
}

export const authenticateSession = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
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

        if (headerToken && cookieToken && headerToken !== cookieToken) {
            res.status(401).json({ error: 'Token mismatch entre header e cookie' });
            return;
        }

        sessionToken = headerToken || cookieToken;

        if (!sessionToken) {
            res.status(401).json({ error: 'Token de sessão não fornecido' });
            return;
        }

        const sessionData = await SecureSessionService.validateSession(
            sessionToken,
            parseDeviceInfo(req)
        );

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
            const consent = await TermsService.getUserConsentStatus(req.user.id);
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
    } catch (error) {
        console.error('Erro na autenticação de sessão:', error);
        res.status(500).json({ error: 'Erro interno do servidor' });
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

        if (headerToken && cookieToken && headerToken !== cookieToken) {
            next();
            return;
        }

        sessionToken = headerToken || cookieToken;

        if (sessionToken) {
            const sessionData = await SecureSessionService.validateSession(
                sessionToken,
                parseDeviceInfo(req)
            );

            if (sessionData.valid) {
                req.user = sessionData.user;
                req.sessionId = sessionData.session?.id;
                req.sessionToken = sessionToken;
                req.deviceDetailId = sessionData.session?.device_detail_id ?? undefined;
            }
        }

        next();
    } catch (error) {
        next();
    }
};

/**
 * Auth for the SSE stream (Phase 11c). `EventSource` can't set custom headers,
 * so the token is accepted from `?token=` in addition to the usual Authorization
 * header / session cookie. Device verification and threat monitoring are skipped
 * here because EventSource also can't send `x-device-info`.
 *
 * **Critical**: this calls `validateStreamSession`, *not* the regular
 * `validateSession`. The regular path revokes the underlying session whenever
 * the device fingerprint can't be computed — and an EventSource request never
 * carries the headers the fingerprint is built from. Using `validateSession`
 * here would revoke the user's session on every page load, taking the rest of
 * `/auth/*` down with it. The stream variant verifies token + expiry +
 * revocation + ban/lockout, but skips the fingerprint compare; that's safe
 * because the stream is read-only fan-out — every mutating action still goes
 * through the full guard chain.
 *
 * The token in a query string can land in access logs — keep this endpoint
 * limited to the realtime fan-out, and treat the token as having the same
 * sensitivity it already has in localStorage.
 */
export const authenticateStream = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
        let sessionToken: string | null = null;

        const authHeader = req.headers.authorization;
        if (authHeader && authHeader.startsWith('Bearer ')) {
            sessionToken = authHeader.substring(7);
        }
        if (!sessionToken && typeof req.query.token === 'string' && req.query.token) {
            sessionToken = req.query.token;
        }
        if (!sessionToken && req.cookies && req.cookies.session) {
            sessionToken = req.cookies.session;
        }
        if (!sessionToken) {
            res.status(401).json({ error: 'Token de sessão não fornecido' });
            return;
        }

        const sessionData = await SecureSessionService.validateStreamSession(sessionToken);
        if (!sessionData.valid || !sessionData.user) {
            res.status(401).json({ error: sessionData.reason || 'Sessão inválida ou expirada' });
            return;
        }

        req.user = sessionData.user;
        req.sessionId = sessionData.session?.id;
        req.sessionToken = sessionToken;
        next();
    } catch (error) {
        console.error('Erro na autenticação do stream:', error);
        res.status(500).json({ error: 'Erro interno do servidor' });
    }
};

// Export AuthenticatedRequest type for use in other middleware
export type AuthenticatedRequest = Request;
