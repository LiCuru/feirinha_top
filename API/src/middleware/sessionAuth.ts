import { Request, Response, NextFunction } from 'express';
import { SecureSessionService } from '../services/auth/sessionServiceSecure';
import { DeviceInfo } from '../services/security/deviceDetailService';
import { getClientIP } from '../utils/getClientIP';
import { TermsService } from '../services/user/termsService';
import { PasswordService } from '../services/auth/passwordService';
import { ContaExclusaoService } from '../services/user/contaExclusaoService';
import { getMobileEnabled, getMobileRequired } from '../services/auth/twoFactorHistoryService';

// Paths that bypass the consent check (so users can still log out, read/sign
// docs, and admins can publish new versions even if their own consent lapsed).
//
// A lista é de rotas de CONTA, não o prefixo '/auth/': quase toda a API vive
// em /auth/* (compras, anúncios, grupos, chat…), então isentar o prefixo era
// isentar tudo — quem nunca assinou, ou revogou o aceite, seguia comprando e
// vendendo. Ficam de fora só o que a pessoa precisa para se identificar, sair,
// cuidar da própria segurança e exercer direitos da LGPD (ver, exportar e
// apagar os próprios dados não dependem de aceitar os termos).
/** Rotas que uma sessão aberta com senha temporária ainda pode chamar. */
const PASSWORD_CHANGE_EXEMPT = new Set(['/auth/force-change-password', '/auth/logout', '/auth/logout-all', '/auth/me']);

/**
 * 2FA de aplicativo OBRIGATÓRIO e ainda não configurado (A07-5, revisão de
 * 2026-12-21): a sessão só serve para configurá-lo. Antes o login devolvia
 * `requiresTwoFactorSetup` e a TELA segurava a pessoa; a API não. Quem tinha
 * a senha de uma conta de operação nessa situação ignorava o aviso e chamava
 * /admin/* direto.
 */
const SETUP_2FA_EXEMPT = new Set([
    '/auth/2fa/setup', '/auth/2fa/verify-setup', '/auth/2fa/status',
    '/auth/logout', '/auth/logout-all', '/auth/me', '/auth/force-change-password',
]);
// "Não é obrigatório" fica guardado por um minuto por conta: a pergunta é
// feita em toda requisição autenticada. A resposta "é obrigatório" nunca é
// guardada — quem acabou de configurar passa na requisição seguinte.
const semExigenciaDe2FA = new Map<string, number>();
async function falta2FAObrigatorio(usuarioId: string): Promise<boolean> {
    const agora = Date.now();
    const ate = semExigenciaDe2FA.get(usuarioId);
    if (ate && ate > agora) return false;
    if (!(await getMobileRequired(usuarioId))) {
        if (semExigenciaDe2FA.size > 5000) semExigenciaDe2FA.clear();
        semExigenciaDe2FA.set(usuarioId, agora + 60_000);
        return false;
    }
    semExigenciaDe2FA.delete(usuarioId);
    return !(await getMobileEnabled(usuarioId));
}
/** Para os testes e para quem acaba de mudar a exigência de uma conta. */
export function esquecerExigenciaDe2FA(usuarioId?: string): void {
    if (usuarioId) semExigenciaDe2FA.delete(usuarioId); else semExigenciaDe2FA.clear();
}

const CONSENT_EXEMPT_EXACT = new Set([
    '/auth/logout', '/auth/logout-all', '/auth/me', '/auth/me/dados', '/auth/me/exclusao/cancelar',
    '/auth/profile', '/auth/change-password', '/auth/force-change-password',
    '/auth/trust-device', '/auth/security-info',
]);
const CONSENT_EXEMPT_PREFIXES = ['/auth/2fa/', '/auth/sessions/', '/terms/', '/admin/terms/'];
export function isConsentExempt(path: string): boolean {
    return CONSENT_EXEMPT_EXACT.has(path) || CONSENT_EXEMPT_PREFIXES.some(prefix => path.startsWith(prefix));
}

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
                /** Pedido de exclusão pendente (carência de 30 dias, D57). */
                exclusao_solicitada_em?: Date | null;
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
        // validateSession já rodou os detectores de ameaça: monitorThreats usa
        // este resultado em vez de repetir as mesmas consultas.
        (req as any).sessionThreat = sessionData.threat;

        // Senha temporária: a sessão só serve para trocá-la (e sair / ler os
        // termos). Sem esta trava a "troca obrigatória" era um aviso que o
        // cliente podia ignorar e seguir usando a conta com a senha que a
        // administradora conhece.
        if (req.user && !PASSWORD_CHANGE_EXEMPT.has(req.path) && !req.path.startsWith('/terms/')) {
            if (await PasswordService.exigeTrocaDeSenha(req.user.id)) {
                res.status(403).json({
                    error: 'Troque a senha temporária antes de continuar',
                    code: 'PASSWORD_CHANGE_REQUIRED',
                });
                return;
            }
        }

        if (req.user && !SETUP_2FA_EXEMPT.has(req.path) && !req.path.startsWith('/terms/')) {
            if (await falta2FAObrigatorio(req.user.id)) {
                res.status(403).json({
                    error: 'Configure a verificação em duas etapas pelo aplicativo antes de continuar',
                    code: 'TWO_FACTOR_SETUP_REQUIRED',
                });
                return;
            }
        }

        // Conta com exclusão pedida (carência de 30 dias): a sessão só serve
        // para ver a situação, cancelar o pedido, baixar os dados ou sair. O
        // app leva a pessoa à tela de cancelar; a API garante que nada mais
        // passa. Mesma lista de isenção do consentimento.
        if (req.user?.exclusao_solicitada_em && !isConsentExempt(req.path)) {
            res.status(403).json({
                error: 'Exclusão da conta pendente',
                code: 'ACCOUNT_DELETION_PENDING',
                details: ContaExclusaoService.descreverPedido(req.user.exclusao_solicitada_em),
            });
            return;
        }

        // Block any authenticated action when the user has not signed a
        // currently-valid Termos de Uso or Política de Privacidade, except on
        // whitelisted paths so they can read/sign the docs and log out.
        // `consentPendente` guarda o resultado positivo por alguns minutos:
        // sem isso eram quatro consultas ao banco em toda requisição.
        const path = req.path;
        const exempt = isConsentExempt(path);
        if (!exempt && req.user) {
            const pendente = await TermsService.consentPendente(req.user.id);
            if (pendente) {
                res.status(403).json({
                    error: 'Consentimento obrigatório',
                    code: 'CONSENT_REQUIRED',
                    details: pendente,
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
        // Token na query string só em development/test (2026-10-21): em
        // produção a sessão viaja no cookie httpOnly, que o EventSource
        // manda sozinho; um token na URL cai em logs de acesso (Caddy,
        // Cloudflare) e no histórico do navegador.
        const queryTokenPermitido = process.env.NODE_ENV !== 'production' && process.env.NODE_ENV !== 'staging';
        if (!sessionToken && queryTokenPermitido && typeof req.query.token === 'string' && req.query.token) {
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
