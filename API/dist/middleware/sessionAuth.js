"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.authenticateStream = exports.optionalAuth = exports.authenticateSession = void 0;
exports.isConsentExempt = isConsentExempt;
const sessionServiceSecure_1 = require("../services/auth/sessionServiceSecure");
const getClientIP_1 = require("../utils/getClientIP");
const termsService_1 = require("../services/user/termsService");
const passwordService_1 = require("../services/auth/passwordService");
const contaExclusaoService_1 = require("../services/user/contaExclusaoService");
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
const CONSENT_EXEMPT_EXACT = new Set([
    '/auth/logout', '/auth/logout-all', '/auth/me', '/auth/me/dados', '/auth/me/exclusao/cancelar',
    '/auth/profile', '/auth/change-password', '/auth/force-change-password',
    '/auth/trust-device', '/auth/security-info',
]);
const CONSENT_EXEMPT_PREFIXES = ['/auth/2fa/', '/auth/sessions/', '/terms/', '/admin/terms/'];
function isConsentExempt(path) {
    return CONSENT_EXEMPT_EXACT.has(path) || CONSENT_EXEMPT_PREFIXES.some(prefix => path.startsWith(prefix));
}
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
        // Senha temporária: a sessão só serve para trocá-la (e sair / ler os
        // termos). Sem esta trava a "troca obrigatória" era um aviso que o
        // cliente podia ignorar e seguir usando a conta com a senha que a
        // administradora conhece.
        if (req.user && !PASSWORD_CHANGE_EXEMPT.has(req.path) && !req.path.startsWith('/terms/')) {
            if (await passwordService_1.PasswordService.exigeTrocaDeSenha(req.user.id)) {
                res.status(403).json({
                    error: 'Troque a senha temporária antes de continuar',
                    code: 'PASSWORD_CHANGE_REQUIRED',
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
                details: contaExclusaoService_1.ContaExclusaoService.descreverPedido(req.user.exclusao_solicitada_em),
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
            const pendente = await termsService_1.TermsService.consentPendente(req.user.id);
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
const authenticateStream = async (req, res, next) => {
    try {
        let sessionToken = null;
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
        const sessionData = await sessionServiceSecure_1.SecureSessionService.validateStreamSession(sessionToken);
        if (!sessionData.valid || !sessionData.user) {
            res.status(401).json({ error: sessionData.reason || 'Sessão inválida ou expirada' });
            return;
        }
        req.user = sessionData.user;
        req.sessionId = sessionData.session?.id;
        req.sessionToken = sessionToken;
        next();
    }
    catch (error) {
        console.error('Erro na autenticação do stream:', error);
        res.status(500).json({ error: 'Erro interno do servidor' });
    }
};
exports.authenticateStream = authenticateStream;
//# sourceMappingURL=sessionAuth.js.map