"use strict";
/**
 * Session Threat Detector
 *
 * Detects threats based on session patterns:
 * - Concurrent session anomalies
 * - Device fingerprint mismatches
 * - Account takeover indicators
 * - 2FA bypass attempts
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.SessionThreatDetector = void 0;
exports.faixaDeRede = faixaDeRede;
exports.minimoDeFaixas = minimoDeFaixas;
const ipLocalidadeService_1 = require("../../ipLocalidadeService");
const prismaClient_1 = require("../../../../prismaClient");
/** Navegador + sistema, em uma linha, a partir do user-agent (sem biblioteca). */
function resumoDispositivo(ua, tipo) {
    const u = (ua ?? '').toLowerCase();
    const nav = u.includes('edg/') ? 'Edge' : u.includes('samsungbrowser') ? 'Samsung Internet' : u.includes('firefox') ? 'Firefox'
        : u.includes('chrome') ? 'Chrome' : u.includes('safari') ? 'Safari' : ua ? 'navegador' : '—';
    const so = u.includes('android') ? 'Android' : u.includes('iphone') || u.includes('ipad') ? 'iOS' : u.includes('windows') ? 'Windows'
        : u.includes('mac os') ? 'macOS' : u.includes('linux') ? 'Linux' : '';
    return [tipo, nav, so].filter(Boolean).join(' · ');
}
/**
 * "Faixa de rede" de um IP, para julgar se sessões vêm de redes diferentes:
 * - privado/loopback/Docker → 'local' (todos os aparelhos da casa/LAN contam como UMA rede);
 * - IPv4 (inclusive ::ffff:a.b.c.d) → /16 (a.b);
 * - IPv6 → /32 (dois primeiros grupos), o bloco típico de uma operadora.
 * Antes, IPv6 não era dividido e cada endereço virava uma "rede" própria.
 */
function faixaDeRede(ip) {
    const v = ip.trim().toLowerCase();
    if ((0, ipLocalidadeService_1.ehPrivado)(v))
        return 'local';
    const v4 = v.startsWith('::ffff:') ? v.slice(7) : v;
    if (/^\d{1,3}(\.\d{1,3}){3}$/.test(v4))
        return v4.split('.').slice(0, 2).join('.');
    if (v4.includes(':')) {
        const grupos = v4.split(':').filter(Boolean);
        return grupos.slice(0, 2).join(':') || v4;
    }
    return v4;
}
/** Mínimo de faixas de rede distintas para alertar (env CONCURRENT_SESSION_MIN_NETWORKS, padrão 3, mínimo 2). */
function minimoDeFaixas() {
    const n = Number.parseInt(process.env.CONCURRENT_SESSION_MIN_NETWORKS ?? '', 10);
    return Number.isFinite(n) && n >= 2 ? n : 3;
}
class SessionThreatDetector {
    /**
     * Detect session-based threats
     */
    static async detect(context) {
        if (!context.usuarioId) {
            return { threatDetected: false, riskScore: 0 };
        }
        // Check for concurrent session anomaly
        const concurrentAnomaly = await this.detectConcurrentSessionAnomaly(context);
        if (concurrentAnomaly.detected) {
            return {
                threatDetected: true,
                reason: 'concurrent_session_anomaly',
                riskScore: 7,
                recommendedAction: 'additional_verification_required',
                details: concurrentAnomaly,
            };
        }
        // Check for account takeover indicators
        const takeoverIndicator = await this.detectAccountTakeoverIndicator(context);
        if (takeoverIndicator.detected) {
            return {
                threatDetected: true,
                reason: 'account_takeover_indicator',
                riskScore: 9,
                recommendedAction: 'session_revoked',
                details: takeoverIndicator,
            };
        }
        // Check for 2FA abuse
        const tfaAbuse = await this.detect2FAAbuse(context);
        if (tfaAbuse.detected) {
            return {
                threatDetected: true,
                reason: tfaAbuse.reason || '2fa_bypass_attempt',
                riskScore: tfaAbuse.riskScore || 7,
                recommendedAction: tfaAbuse.action || 'rate_limited',
                details: tfaAbuse,
            };
        }
        return { threatDetected: false, riskScore: 0 };
    }
    /**
     * A anomalia de sessões simultâneas ainda vale para este usuário AGORA?
     * Mesma régua do detector: sessões ativas (não revogadas, não expiradas)
     * em `minimoDeFaixas()` faixas de rede distintas ou mais. Serve para o
     * painel deixar de mostrar um alerta cuja condição passou (a pessoa trocou
     * a senha e encerrou as outras sessões, por exemplo) sem exigir que a
     * moderação marque como revisado um fato que já se resolveu.
     */
    static async anomaliaDeSessoesPersiste(usuarioId) {
        const ativas = await prismaClient_1.prisma.sessao.findMany({
            where: { usuario_id: usuarioId, revoked: false, expires_at: { gt: new Date() } },
            select: { ip_address: true },
        });
        if (ativas.length < 2)
            return false;
        const faixas = new Set(ativas.filter((s) => s.ip_address).map((s) => faixaDeRede(s.ip_address)));
        return faixas.size >= minimoDeFaixas();
    }
    /**
     * Detect suspicious concurrent sessions from different locations
     */
    static async detectConcurrentSessionAnomaly(context) {
        if (!context.usuarioId) {
            return { detected: false };
        }
        // A anomalia é "uma sessão NOVA apareceu enquanto outras, de redes
        // diferentes, seguem abertas". Só se avalia quando uma sessão nasce (login
        // ou 2FA concluído). Reavaliar a cada requisição repetia o mesmo fato e
        // gerava um alerta (e um rate_limited) por chamada de API.
        if (!context.isLoginSuccess && !context.isNewSession) {
            return { detected: false };
        }
        // Get active sessions for this user
        const activeSessions = await prismaClient_1.prisma.sessao.findMany({
            where: {
                usuario_id: context.usuarioId,
                revoked: false,
                expires_at: { gt: new Date() },
            },
            select: {
                id: true, ip_address: true, device_detail_id: true, device_type: true,
                created_at: true, last_used_at: true, expires_at: true,
                device_detail: { select: { user_agent: true, device_type: true } },
            },
            orderBy: { created_at: 'asc' },
        });
        if (activeSessions.length < 2) {
            return { detected: false };
        }
        // Faixas de rede distintas (LAN/Docker colapsam em 'local'; IPv6 por /32)
        const ipPrefixes = new Set(activeSessions
            .filter((s) => s.ip_address)
            .map((s) => faixaDeRede(s.ip_address)));
        // Multiple active sessions from different network ranges (suspicious)
        if (ipPrefixes.size >= minimoDeFaixas()) {
            return {
                detected: true,
                activeSessions: activeSessions.length,
                locations: Array.from(ipPrefixes),
                // Localidade: privado/LAN sem rede; público via consulta env-gated
                // (IpLocalidadeService), com cache — o snapshot fica gravado no alerta.
                sessoes: await Promise.all(activeSessions.map(async (s) => {
                    const localidade = await ipLocalidadeService_1.IpLocalidadeService.localidadeDoIP(s.ip_address);
                    return {
                        id: s.id,
                        atual: s.id === context.sessionId,
                        ip: s.ip_address,
                        localidade,
                        dispositivo: resumoDispositivo(s.device_detail?.user_agent, s.device_type ?? s.device_detail?.device_type),
                        criada_em: s.created_at,
                        ultimo_uso: s.last_used_at,
                        expira_em: s.expires_at,
                    };
                })),
            };
        }
        return { detected: false };
    }
    /**
     * Detect indicators of account takeover
     */
    static async detectAccountTakeoverIndicator(context) {
        if (!context.usuarioId || !context.isLoginSuccess) {
            return { detected: false };
        }
        const indicators = [];
        // Check for immediate password change after suspicious login.
        // OTPs (is_one_time = true) are set by admins intentionally and are NOT suspicious.
        const recentPasswordChange = await prismaClient_1.prisma.usuarioPassword.findFirst({
            where: {
                usuario_id: context.usuarioId,
                is_one_time: false,
                created_at: {
                    gte: new Date(Date.now() - 5 * 60 * 1000), // Last 5 minutes
                },
            },
        });
        if (recentPasswordChange) {
            indicators.push('immediate_password_change');
        }
        // Check for 2FA self-disable shortly after login.
        // Only count self-initiated disables (cancelled_by = usuario_id).
        // Admin-initiated disables (e.g. OTP setup) are legitimate and should not be flagged.
        const recent2FADisable = await prismaClient_1.prisma.usuarioTwoFactorMobileEnabled.findFirst({
            where: {
                usuario_id: context.usuarioId,
                enabled: false,
                cancelled_by: context.usuarioId,
                cancelled_at: {
                    gte: new Date(Date.now() - 5 * 60 * 1000),
                },
            },
        });
        if (recent2FADisable) {
            indicators.push('2fa_disabled_after_login');
        }
        // Check for login from previously forbidden device
        if (context.deviceDetailId) {
            const wasForbidden = await prismaClient_1.prisma.usuarioForbiddenDevice.findFirst({
                where: {
                    usuario_id: context.usuarioId,
                    device_detail_id: context.deviceDetailId,
                },
            });
            if (wasForbidden) {
                indicators.push('login_from_previously_forbidden_device');
            }
        }
        // Multiple indicators suggest takeover
        if (indicators.length >= 2) {
            return {
                detected: true,
                indicators,
            };
        }
        return { detected: false };
    }
    /**
     * Detect 2FA abuse patterns
     */
    static async detect2FAAbuse(context) {
        if (!context.usuarioId) {
            return { detected: false };
        }
        // Check for failed 2FA attempts in last 15 minutes
        const failed2FA = await prismaClient_1.prisma.twoFactorAttempt.count({
            where: {
                usuario_id: context.usuarioId,
                success: false,
                created_at: {
                    gte: new Date(Date.now() - 15 * 60 * 1000),
                },
            },
        });
        if (failed2FA >= 10) {
            return {
                detected: true,
                reason: '2fa_backup_code_brute_force',
                riskScore: 9,
                action: 'account_locked',
                failedAttempts: failed2FA,
            };
        }
        else if (failed2FA >= 5) {
            return {
                detected: true,
                reason: '2fa_bypass_attempt',
                riskScore: 7,
                action: 'rate_limited',
                failedAttempts: failed2FA,
            };
        }
        // Check for suspicious 2FA recovery attempts
        const failedRecovery = await prismaClient_1.prisma.twoFactorAttempt.count({
            where: {
                usuario_id: context.usuarioId,
                attempt_type: 'recovery_verify',
                success: false,
                created_at: {
                    gte: new Date(Date.now() - 60 * 60 * 1000), // Last hour
                },
            },
        });
        if (failedRecovery >= 3) {
            return {
                detected: true,
                reason: '2fa_recovery_abuse',
                riskScore: 9,
                action: 'account_locked',
                failedAttempts: failedRecovery,
            };
        }
        return { detected: false };
    }
}
exports.SessionThreatDetector = SessionThreatDetector;
//# sourceMappingURL=SessionThreatDetector.js.map