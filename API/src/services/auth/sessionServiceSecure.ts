import { prisma } from '../../prismaClient';
import crypto from 'crypto';
import argon2 from 'argon2';
import { Prisma } from '@prisma/client';
import { motivoBloqueio, resumoDoMotivo, REGRAS } from '../security/motivoBloqueio';
import { DeviceDetailService, DeviceInfo } from '../security/deviceDetailService';
import { ThreatDetectionService } from '../security/threatDetection/ThreatDetectionService';
import { whereSessaoAtiva, whereSessaoOciosa, inactivityTimeoutMs } from './sessaoAtiva';

/**
 * Secure Session Service with Argon2id Token Hashing and Hybrid Device Validation
 * 
 * Security improvements:
 * - Session tokens hashed with Argon2id before database storage
 * - Timing-safe token verification
 * - Device/IP tracking for suspicious activity detection
 * - HYBRID APPROACH (added 2025-12-06):
 *   * Mobile devices: Use device fingerprinting (IP changes ignored)
 *   * Desktop/Tablet: Use IP binding (fingerprint changes monitored)
 * - Trusted device support: Skip all checks for known devices
 * - Anomaly detection: Calculate risk scores based on device type
 * - Inactivity timeout: sessions unused for SESSION_INACTIVITY_DAYS (default 7)
 *   are revoked and stop counting as active (see sessaoAtiva.ts, 2026-11-03)
 * - 30-day absolute expiration
 * - Concurrent session limits (5 per user)
 * - Token rotation support
 * 
 * Updated: 2025-11-15 - Added Adaptive IP Binding support
 * Updated: 2025-12-06 - Added Hybrid Device Fingerprinting
 */

// Configuration - Optimized for E-commerce/Social Media
// Inatividade: ver sessaoAtiva.ts (SESSION_INACTIVITY_DAYS, padrão 7 dias).
const MAX_CONCURRENT_SESSIONS = 5;
const SESSION_EXPIRATION = 30 * 24 * 60 * 60 * 1000; // 30 days absolute expiration

// Pepper for extra security (optional)
function getPepper(): string {
    return process.env.SESSION_TOKEN_PEPPER || process.env.ARGON2_PEPPER || '';
}

// Apply pepper to token before hashing
function applyPepper(token: string): string {
    const pepper = getPepper();
    if (!pepper) {
        return token;
    }
    return crypto.createHmac('sha256', pepper).update(token).digest('hex');
}

/** Exported so other services can compute the same fingerprint without duplicating the logic. */
export { generateDeviceFingerprint as computeDeviceFingerprint };

// Generate device fingerprint from a DeviceInfo object.
// Covers the stable device_detail columns: user_agent, device_type, screen_resolution,
// screen_color_depth, pixel_ratio.  mac_address is excluded from the hash because it is
// unavailable in many browsers; it is stored separately for informational purposes only.
// Used by both createSession and validateSession — single source of truth for the hash.
// 
// NOTE: pixelRatio is normalized to 1 (or omitted) to prevent fingerprint mismatch when
// users zoom their browser. screenResolution uses screen dimensions (not window) so it
// remains stable across window resizes.
/**
 * Browser family + OS family from a User-Agent — deliberately WITHOUT versions.
 * The full UA string carries the browser's major version, which Chrome/Samsung
 * Internet/Firefox bump about monthly (auto-update); binding the session to
 * it meant every browser update revoked every session on that phone ("o app
 * me deslogou do nada"). Family-level still separates a stolen token used from
 * a different machine or browser (Chrome/Android vs Chrome/Windows vs
 * Safari/iOS) — the threat this binding exists for.
 */
export function normalizeUserAgent(ua: string): string {
    const browser =
        /Edg(e|A|iOS)?\//.test(ua) ? 'Edge'
        : /OPR\/|Opera/.test(ua) ? 'Opera'
        : /SamsungBrowser\//.test(ua) ? 'SamsungInternet'
        : /Firefox\/|FxiOS\//.test(ua) ? 'Firefox'
        : /CriOS\//.test(ua) ? 'ChromeiOS'
        : /Chrome\/|Chromium\//.test(ua) ? 'Chrome'
        : /Safari\//.test(ua) ? 'Safari'
        : 'Other';
    const os =
        /Android/.test(ua) ? 'Android'
        : /iPhone|iPad|iPod/.test(ua) ? 'iOS'
        : /Windows/.test(ua) ? 'Windows'
        : /Mac OS X|Macintosh/.test(ua) ? 'macOS'
        : /CrOS/.test(ua) ? 'ChromeOS'
        : /Linux|X11/.test(ua) ? 'Linux'
        : 'Other';
    return `${browser}/${os}`;
}

/**
 * Screen resolution independent of orientation: "390x844" and "844x390" are
 * the same phone held two ways (Android Chrome reports screen.width/height in
 * the current orientation), so both normalize to "390x844".
 */
export function normalizeScreenResolution(res: string | null | undefined): string {
    if (!res) return '';
    const m = /^(\d+)\s*[x×]\s*(\d+)$/i.exec(res.trim());
    if (!m) return res.trim();
    const a = Number(m[1]), b = Number(m[2]);
    return `${Math.min(a, b)}x${Math.max(a, b)}`;
}

/**
 * Identificador do APARELHO (device_detail.fingerprint_hash). Desde 2026-11-28
 * usa os mesmos dados da amarra da sessão (generateBindingFingerprint):
 *
 *   entra:  tipo do navegador + sistema (ex.: "Chrome/Android"), tipo de
 *           aparelho (celular, tablet, computador), tamanho da tela sem
 *           orientação, profundidade de cor;
 *   fica de fora: versão do navegador e do sistema, orientação da tela, zoom.
 *
 * Desde 2026-12-18 a amarra da sessão deixou de olhar a tela no computador
 * (monitor externo), mas ESTE identificador continua olhando.
 *
 * Antes entrava o User-Agent inteiro, com a versão: o mesmo celular virava
 * um aparelho novo a cada atualização do navegador (uma conta chegou a 20
 * "aparelhos" em três meses), e quem era proibida escapava só atualizando.
 *
 * O limite que isso tem: dois aparelhos do mesmo modelo, com o mesmo
 * navegador, têm o MESMO identificador — inclusive de pessoas diferentes. O
 * identificador vale como "este tipo de aparelho, nesta conta"; por isso a
 * lista geral de proibidos não é aplicada às cegas (ver
 * DeviceSecurityService.contasQueUsam). Tudo aqui é informado pelo próprio
 * navegador e pode ser forjado: serve para reconhecer, não para provar.
 * Explicação completa: docs/COMO_OS_APARELHOS_SAO_GUARDADOS.md.
 *
 * O tipo de aparelho, quando não vem, é deduzido do User-Agent, para todo
 * mundo que calcula o identificador chegar ao mesmo resultado.
 */
function generateDeviceFingerprint(fields: DeviceInfo): string | null {
    if (!fields.userAgent) return null;
    return generateBindingFingerprint({
        userAgent: fields.userAgent,
        deviceType: fields.deviceType || detectDeviceType(fields.userAgent),
        screenResolution: fields.screenResolution,
        screenColorDepth: fields.screenColorDepth,
    }, { telaNoComputador: true });
}

/**
 * O mesmo identificador, a partir dos dados do aparelho como os middlewares de
 * segurança os leem da requisição: campos em snake_case (`user_agent`,
 * `device_type`…) e 'unknown' onde falta. Até 2026-11-28 esses middlewares
 * entregavam o objeto em snake_case direto a computeDeviceFingerprint, que lê
 * camelCase — o resultado era sempre nulo, e o aparelho nunca era achado.
 * Aceita os dois formatos e chega ao mesmo identificador do login.
 */
export function fingerprintDoPedido(info: any): string | null {
    if (!info) return null;
    const ua = info.userAgent ?? info.user_agent;
    if (!ua || ua === 'unknown') return null;
    const tipo = info.deviceType ?? info.device_type;
    return generateDeviceFingerprint({
        userAgent: ua,
        deviceType: tipo && tipo !== 'unknown' ? tipo : undefined,
        screenResolution: info.screenResolution ?? info.screen_resolution ?? null,
        screenColorDepth: info.screenColorDepth ?? info.screen_color_depth ?? null,
    });
}

/**
 * Session BINDING hash — the tolerant one validateSession compares. What is
 * bound: browser family + OS family, device class, the physical screen
 * (orientation-free; phones and tablets only — on a desktop it follows the
 * monitor the window is on, so it is left out since 2026-12-18), colour depth. What is NOT bound, on purpose: browser/OS
 * versions (auto-updates), orientation, zoom, window size, IP (IP has its own
 * adaptive rules). A rural user's phone must be able to update itself and be
 * turned sideways without logging them out — while a token replayed from a
 * different machine or browser class still fails.
 */
export function generateBindingFingerprint(fields: {
    userAgent?: string | null;
    deviceType?: string | null;
    screenResolution?: string | null;
    screenColorDepth?: number | null;
}, opcoes: { telaNoComputador?: boolean } = {}): string | null {
    if (!fields.userAgent) return null;
    // 2026-12-18: na AMARRA DA SESSÃO, no computador, o tamanho da tela fica de
    // fora. Ele é o do monitor onde a janela está: ligar ou desligar um monitor
    // externo num notebook (1920x1080 ↔ 2560x1080) derrubava a sessão e gerava
    // alerta de "outro aparelho" — falso positivo repetido. Em celular e tablet
    // a tela é fixa e continua valendo. O valor é informado pelo próprio
    // navegador (quem rouba a sessão copia junto), então pouco se perde;
    // navegador, sistema e tipo de aparelho seguem amarrados.
    // O IDENTIFICADOR DO APARELHO (generateDeviceFingerprint) continua usando a
    // tela também no computador (`telaNoComputador`): sem ela, todo computador
    // com o mesmo navegador e sistema viraria um aparelho só, o que estraga a
    // proibição de aparelho e o histórico.
    const noComputador = !opcoes.telaNoComputador && (fields.deviceType || detectDeviceType(fields.userAgent)) === 'desktop';
    const characteristics = [
        normalizeUserAgent(fields.userAgent),
        fields.deviceType ?? '',
        noComputador ? '' : normalizeScreenResolution(fields.screenResolution),
        fields.screenColorDepth != null ? fields.screenColorDepth.toString() : '',
    ];
    return crypto.createHash('sha256').update(characteristics.join('|')).digest('hex');
}

// Detect device type from user agent
function detectDeviceType(userAgent?: string): 'mobile' | 'tablet' | 'desktop' {
    if (!userAgent) return 'desktop';
    
    const ua = userAgent.toLowerCase();
    
    if (ua.includes('mobile') || ua.includes('iphone') || ua.includes('ipod') || 
        (ua.includes('android') && !ua.includes('tablet'))) {
        return 'mobile';
    } else if (ua.includes('tablet') || ua.includes('ipad')) {
        return 'tablet';
    }
    
    return 'desktop';
}

/**
 * Chave de BUSCA da sessão: SHA-256 do token apimentado. Acha a ÚNICA linha
 * candidata pelo índice; quem confere o segredo é verifySessionToken (HMAC em
 * `token`).
 */
function lookupSessionToken(token: string): string {
    return crypto.createHash('sha256').update(applyPepper(token)).digest('hex');
}

/**
 * Sessões candidatas para um token: só pela chave de busca (uma linha).
 * `where`/`include` são os da consulta original.
 *
 * O caminho lento para sessões ANTIGAS (token_lookup NULL) saiu em 2026-10-06:
 * a chave existe desde 2026-08-22 e a sessão vive no máximo 30 dias, então
 * nenhuma sessão legada pode estar ativa. Enquanto existiu, um token inventado
 * fazia o servidor rodar argon2.verify (32 MB) contra cada sessão legada — de
 * graça, sem login.
 */
async function candidateSessions<T extends { where: any; include?: any }>(token: string, args: T): Promise<any[]> {
    const lookup = lookupSessionToken(token);
    return prisma.sessao.findMany({ ...args, where: { ...args.where, token_lookup: lookup } } as any);
}

/**
 * O que fica gravado em `sessao.token`: HMAC-SHA-256 do token (2026-11-22).
 *
 * Antes era Argon2id (32 MB, 2 threads, ~22 ms) refeito a CADA requisição
 * autenticada. Argon2 existe para segredo fraco (senha); o token de sessão são
 * 32 bytes aleatórios, que ninguém adivinha com conta lenta ou rápida — e a
 * coluna vizinha `token_lookup` já guardava um SHA-256 do mesmo token, então o
 * Argon2 não protegia nada a mais contra roubo do banco. Senha continua em
 * Argon2id (passwordService).
 *
 * O rótulo de domínio separa este valor do `token_lookup` (mesmo token, mesma
 * pimenta, contas diferentes).
 */
const PREFIXO_HMAC = 'hmac256$';
function hashSessionToken(token: string): string {
    const mac = crypto.createHmac('sha256', `sessao-token-v1:${getPepper()}`).update(token).digest('hex');
    return PREFIXO_HMAC + mac;
}

/**
 * Confere o token contra a linha da sessão (comparação em tempo constante).
 *
 * LEGADO — apagar depois de 2026-12-22: sessões abertas antes da troca ainda
 * têm Argon2 em `token`. Elas valem pelo caminho antigo UMA vez e são
 * regravadas em HMAC na hora, para ninguém precisar entrar de novo. A sessão
 * vive no máximo 30 dias, então depois dessa data não resta nenhuma. O Argon2
 * só roda aqui para um token que já achou a própria linha pelo `token_lookup`
 * — um token inventado não chega a custar nada.
 */
async function verifySessionToken(sessao: { id: string; token: string }, token: string): Promise<boolean> {
    try {
        if (sessao.token.startsWith(PREFIXO_HMAC)) {
            const esperado = Buffer.from(hashSessionToken(token));
            const gravado = Buffer.from(sessao.token);
            return esperado.length === gravado.length && crypto.timingSafeEqual(esperado, gravado);
        }
        if (!sessao.token.startsWith('$argon2')) return false;
        if (!(await argon2.verify(sessao.token, applyPepper(token)))) return false;
        await prisma.sessao.update({ where: { id: sessao.id }, data: { token: hashSessionToken(token) } })
            .catch((e: any) => console.error('[Session] Falha ao regravar sessão legada em HMAC:', e?.message));
        return true;
    } catch (error) {
        return false;
    }
}

/**
 * Bloqueios que derrubam uma sessão JÁ ABERTA: os aplicados por uma
 * administradora e os da detecção de ameaças. O bloqueio automático por senhas
 * erradas (reason = 'too_many_failed_attempts', LoginAttemptService) fica de
 * fora de propósito — ele só impede NOVOS logins. Do contrário, quem soubesse
 * o e-mail de uma vendedora errava a senha cinco vezes a cada quinze minutos e
 * a mantinha deslogada, inclusive no aparelho onde ela já estava trabalhando.
 */
const MOTIVO_BLOQUEIO_POR_TENTATIVAS = 'too_many_failed_attempts';
function bloqueioQueDerrubaSessao(usuarioId: string) {
    return {
        usuario_id: usuarioId,
        locked_until: { gt: new Date() },
        OR: [{ reason: null }, { reason: { not: MOTIVO_BLOQUEIO_POR_TENTATIVAS } }],
    };
}

export class SecureSessionService {
    /**
     * Create a new session with hashed token, device fingerprinting, and IP tracking
     * @param userId - The user's ID
     * @param deviceInfo - Device information for fingerprinting
     * @param auditInfo - Audit trail information (login attempt ID, 2FA attempt ID)
     */
    static async createSession(
        userId: string,
        deviceInfo?: (DeviceInfo & { ip?: string }) | null,
        auditInfo?: {
            loginAttemptId?: string;
            twoFactorAttemptId?: string;
        }
    ): Promise<{ sessionToken: string; sessionId: string; deviceDetailId: string }> {
        // Check concurrent session limit (only sessions really in use count;
        // revoked/expired/idle ones no longer take a slot — 2026-11-03)
        const activeSessions = await prisma.sessao.count({
            where: whereSessaoAtiva({ usuario_id: userId })
        });

        if (activeSessions >= MAX_CONCURRENT_SESSIONS) {
            // Revoke (not delete) the oldest active session: keeps the audit trail
            const oldestSession = await prisma.sessao.findFirst({
                where: whereSessaoAtiva({ usuario_id: userId }),
                orderBy: { created_at: 'asc' },
                select: { id: true }
            });

            if (oldestSession) {
                await this.revokeSessionById(oldestSession.id, 'max_sessions', null);
                console.log(`[Session] Revoked oldest session for user ${userId} due to limit`);
            }
        }

        // Generate random session token (what we send to client)
        const sessionToken = crypto.randomBytes(32).toString('base64url');
        
        // Hash token for database storage
        const tokenHash = hashSessionToken(sessionToken);
        
        // Detect device type if not provided, then normalise into a single object
        // so the same reference is used for both the fingerprint and the DB record.
        const resolvedDeviceInfo: DeviceInfo & { ip?: string } = {
            ...(deviceInfo ?? {}),
            deviceType: deviceInfo?.deviceType || detectDeviceType(deviceInfo?.userAgent ?? undefined),
        };

        // A proper fingerprint requires at least a userAgent. When it is absent the
        // session is created and immediately revoked so that the full audit trail is
        // preserved but the token is unusable on first use.
        const isPartialDevice = !resolvedDeviceInfo.userAgent;

        // Build device fingerprint — falls back to an ip- or sentinel-based hash so
        // we can always create a device_detail row, even for the revoked record.
        const deviceFingerprint =
            generateDeviceFingerprint(resolvedDeviceInfo) ??
            (deviceInfo?.ip
                ? crypto.createHash('sha256').update(`ip:${deviceInfo.ip}`).digest('hex')
                : crypto.createHash('sha256').update('unknown-device').digest('hex'));

        // Generate session ID (UUID)
        const sessionId = crypto.randomUUID();

        // Always persist a device_detail row — even for partial/fallback device info.
        const deviceDetail = await DeviceDetailService.findOrCreate(
            deviceFingerprint,
            resolvedDeviceInfo
        );
        const deviceDetailId = deviceDetail.id;

        const now = new Date();
        const expiresAt = new Date(now.getTime() + SESSION_EXPIRATION);

        // Create session row first (sessao_detail has FK to sessao).
        // If device info is partial, pre-mark the session as revoked so it is
        // rejected immediately on first validateSession call.
        const session = await prisma.sessao.create({
            data: {
                id: sessionId,
                usuario_id: userId,
                token: tokenHash,
                token_lookup: lookupSessionToken(sessionToken),
                expires_at: expiresAt,
                last_used_at: now,
                ip_address: deviceInfo?.ip || null,
                ip_change_count: 0,
                trusted_device: false,
                device_detail_id: deviceDetailId,
                device_type: resolvedDeviceInfo.deviceType,
                ...(isPartialDevice ? {
                    revoked: true,
                    revoked_at: now,
                    revoked_reason: 'missing_device_info',
                } : {})
            }
        });

        // Create session detail audit record — device_detail_id is always present.
        await prisma.sessaoDetail.create({
            data: {
                usuario_id: userId,
                sessao_id: sessionId,
                device_detail_id: deviceDetailId,
                login_attempt_id: auditInfo?.loginAttemptId || null,
                two_factor_attempt_id: auditInfo?.twoFactorAttemptId || null,
                ...(isPartialDevice ? {
                    revoked: true,
                    revoked_at: now,
                    revoked_reason: 'missing_device_info',
                    logout_time: now,
                } : {})
            }
        });

        if (isPartialDevice) {
            console.warn(`[Security] Session ${sessionId} created without userAgent for user ${userId} — immediately revoked (missing_device_info)`);
        } else {
            console.log(`[Session] Created ${resolvedDeviceInfo.deviceType} session for user ${userId} with fingerprint: ${deviceFingerprint.substring(0, 8)}...`);
        }

        return {
            sessionToken,  // Return plain token to client (never stored)
            sessionId: session.id,
            deviceDetailId
        };
    }

    /**
     * Validate session token and check for suspicious activity with adaptive IP binding.
     *
     * Fingerprint matching strategy:
     *   At creation the fingerprint is built from the stable client-supplied fields
     *   (UA + deviceType + screenResolution + screenColorDepth + pixelRatio)
     *   and stored in device_detail.fingerprint_hash.
     *
     *   At validation time the client must re-send the same device fields (via the
     *   x-device-info header).  We recompute the fingerprint from those incoming fields
     *   using the exact same function as creation and compare it directly against
     *   stored.fingerprint_hash.  This is a true full-field device binding — not just
     *   a UA comparison.
     */
    static async validateSession(
        token: string,
        currentDeviceInfo?: (DeviceInfo & { ip?: string }) | null
    ): Promise<{
        valid: boolean;
        session?: any;
        user?: any;
        reason?: string;
        suspicious?: boolean;
        requiresReauth?: boolean;
        /** Resultado da detecção de ameaças já rodada aqui — monitorThreats reaproveita em vez de rodar de novo. */
        threat?: { threatDetected: boolean; riskScore: number; reason?: string; recorded: boolean } & Record<string, any>;
    }> {
        // No device info at all on the incoming request — find and revoke the matching
        // session before rejecting, so the event is fully recorded in the audit trail.
        if (!currentDeviceInfo?.userAgent) {
            try {
                const allActive = await candidateSessions(token, {
                    where: { expires_at: { gt: new Date() }, revoked: false }
                });
                for (const s of allActive) {
                    if (await verifySessionToken(s, token)) {
                        console.warn(`[Security] Session ${s.id} accessed without device info — revoking`);
                        await this.revokeSessionById(s.id, 'missing_device_info', null);
                        break;
                    }
                }
            } catch (err) {
                console.error('[Session] Error revoking session on missing device info:', err);
            }
            return {
                valid: false,
                requiresReauth: true,
                reason: 'Informações de dispositivo ausentes. Por favor, faça login novamente.'
            };
        }

        try {
            // Get all non-expired, non-revoked sessions
            const candidates = await candidateSessions(token, {
                where: {
                    expires_at: { gt: new Date() },
                    revoked: false
                },
                include: {
                    usuario: {
                        select: {
                            id: true,
                            email: true,
                            email_validado: true,
                            username_slug: true,
                            banned: true,
                            deleted_at: true,
                            exclusao_solicitada_em: true
                        }
                    },
                    device_detail: {
                        select: {
                            id: true,
                            fingerprint_hash: true,
                            user_agent: true,
                            device_type: true,
                            screen_resolution: true,
                            screen_color_depth: true,
                        }
                    }
                }
            });

            // Confere o token contra a candidata (HMAC, tempo constante)
            for (const candidate of candidates) {
                const matches = await verifySessionToken(candidate, token);
                
                if (matches) {
                    // Check if user is banned or deleted
                    if (candidate.usuario.banned || candidate.usuario.deleted_at) {
                        return { 
                            valid: false, 
                            reason: 'Usuário banido ou deletado' 
                        };
                    }

                    // Check if user account is locked out
                    const activeLockout = await prisma.usuarioLockout.findFirst({
                        where: bloqueioQueDerrubaSessao(candidate.usuario_id),
                        select: { locked_until: true },
                    });
                    if (activeLockout) {
                        return {
                            valid: false,
                            reason: `Conta bloqueada até ${activeLockout.locked_until.toISOString()}`,
                        };
                    }

                    // Check if device is globally forbidden (forbidden_device table).
                    // Global forbidden list applies even to trusted devices — the device itself is banned.
                    const deviceId = candidate.device_detail?.id ?? null;
                    if (deviceId) {
                        const globalBl = await prisma.forbiddenDevice.findFirst({
                            where:  { device_detail_id: deviceId, unforbidden: false },
                            select: { id: true },
                        });
                        if (globalBl) {
                            console.warn(`[Security] Session ${candidate.id} rejected — device ${deviceId} is globally forbidden`);
                            await this.revokeSessionById(candidate.id, 'global_device_forbidden', null);
                            return {
                                valid: false,
                                requiresReauth: true,
                                reason: 'Dispositivo bloqueado globalmente. Por favor, entre em contato com o suporte.',
                            };
                        }
                    }

                    // Inactivity timeout: a session unused for SESSION_INACTIVITY_DAYS is
                    // revoked (not deleted — audit trail) the moment it reappears.
                    if (candidate.last_used_at) {
                        const inactiveTime = Date.now() - candidate.last_used_at.getTime();
                        
                        if (inactiveTime > inactivityTimeoutMs()) {
                            await this.revokeSessionById(candidate.id, 'inactivity_timeout', null);
                            return { 
                                valid: false, 
                                reason: 'Sessão expirada por inatividade' 
                            };
                        }
                    }

                    // ── Fingerprint check (applies to ALL sessions, including trusted) ──────
                    // A stolen token used from a different machine must be caught here regardless
                    // of whether the session is flagged as trusted.
                    if (!candidate.device_detail) {
                        console.warn(`[Security] Session ${candidate.id} has no device_detail — rejecting`);
                        return {
                            valid: false,
                            requiresReauth: true,
                            reason: 'Informações de dispositivo ausentes. Por favor, faça login novamente.',
                        };
                    }

                    // Compare the TOLERANT binding hash, recomputed from the stored
                    // device_detail columns and from the incoming fields — not the
                    // exact identity hash (which changes on every browser update).
                    const storedFingerprint  = generateBindingFingerprint({
                        userAgent: candidate.device_detail.user_agent,
                        deviceType: candidate.device_detail.device_type,
                        screenResolution: candidate.device_detail.screen_resolution,
                        screenColorDepth: candidate.device_detail.screen_color_depth,
                    });
                    const incomingFingerprint = generateBindingFingerprint(currentDeviceInfo);

                    if (!incomingFingerprint || !storedFingerprint) {
                        console.warn(`[Security] Missing fingerprint data for session ${candidate.id} — revoking`);
                        await this.revokeSessionById(candidate.id, 'missing_fingerprint', null);
                        return {
                            valid: false,
                            requiresReauth: true,
                            reason: 'Informações de dispositivo ausentes. Por favor, faça login novamente.',
                        };
                    }

                    if (incomingFingerprint !== storedFingerprint) {
                        console.warn(`[Security] Device fingerprint mismatch for session ${candidate.id} — revoking (trusted=${candidate.trusted_device})`);
                        console.warn(`[Security] Stored fingerprint:  ${storedFingerprint}`);
                        console.warn(`[Security] Incoming fingerprint: ${incomingFingerprint}`);
                        console.warn(`[Security] Incoming device info: ${JSON.stringify({
                            userAgent: currentDeviceInfo.userAgent?.substring(0, 50) + '...',
                            deviceType: currentDeviceInfo.deviceType,
                            screenResolution: currentDeviceInfo.screenResolution,
                            screenColorDepth: currentDeviceInfo.screenColorDepth,
                            pixelRatio: currentDeviceInfo.pixelRatio
                        })}`);
                        let suspiciousDeviceId: string | null = null;
                        try {
                            const suspiciousDevice = await DeviceDetailService.findOrCreate(
                                incomingFingerprint,
                                currentDeviceInfo
                            );
                            suspiciousDeviceId = suspiciousDevice.id;
                        } catch {
                            // Non-fatal
                        }
                        await this.revokeSessionById(candidate.id, 'fingerprint_mismatch', suspiciousDeviceId);
                        return {
                            valid: false,
                            requiresReauth: true,
                            reason: 'Dispositivo não reconhecido. Por favor, faça login novamente.',
                        };
                    }

                    // ── Per-user forbidden device check (applies to ALL sessions, including trusted) ─
                    if (deviceId) {
                        const userBl = await prisma.usuarioForbiddenDevice.findFirst({
                            where: {
                                usuario_id:       candidate.usuario_id,
                                device_detail_id: deviceId,
                                unforbidden:      false,
                            },
                            select: { id: true },
                        });
                        if (userBl) {
                            console.warn(`[Security] Session ${candidate.id} rejected — device ${deviceId} is forbidden for user ${candidate.usuario_id}`);
                            await this.revokeSessionById(candidate.id, 'forbidden_device', null);
                            return {
                                valid: false,
                                requiresReauth: true,
                                reason: 'Dispositivo bloqueado. Por favor, entre em contato com o suporte.',
                            };
                        }
                    }

                    // ── TRUSTED DEVICE: verify persisted trust record ────────────────────────
                    // Fingerprint already matched above. If the trust record was administratively
                    // revoked, clear the flag and fall through to standard (stricter) IP scoring.
                    let isTrusted = false;
                    if (candidate.trusted_device) {
                        const persistedTrust = deviceId
                            ? await prisma.usuarioTrustedDevice.findFirst({
                                where: {
                                    usuario_id:       candidate.usuario_id,
                                    device_detail_id: deviceId,
                                    trusted:          true,
                                },
                                select: { id: true },
                            })
                            : null;

                        if (!persistedTrust) {
                            // Trust was administratively revoked — clear the flag, apply strict thresholds
                            await prisma.sessao.update({
                                where: { id: candidate.id },
                                data:  { trusted_device: false },
                            });
                        } else {
                            isTrusted = true;
                        }
                    }

                    // HYBRID VALIDATION: IP strategy based on device type.
                    // Trusted sessions run the same rotation check but with relaxed thresholds.
                    let suspicious = false;
                    const currentIP = currentDeviceInfo.ip ?? null;
                    const ipChanged  = !!currentIP && candidate.ip_address !== currentIP;

                    if (ipChanged && currentIP) {
                        if (candidate.device_type === 'mobile') {
                            // Mobile IP changes (carrier NAT, wifi handoff) are normal — log but don't score
                            await this.recordIPChange(candidate.id, currentIP, true);
                        } else {
                            // Desktop / tablet: run rotation detection with trust-aware thresholds.
                            const rotationResult = await this.detectIPRotation(
                                candidate.id, currentIP, candidate, isTrusted,
                            );

                            if (rotationResult.autoBlacklist && deviceId) {
                                // Automatic per-user forbidden-device entry for the rotating device
                                const reason = rotationResult.reason ?? 'ip_rotation_detected';
                                console.warn(`[Security] Auto-forbidding device ${deviceId} for user ${candidate.usuario_id} — ${reason}`);
                                await this.revokeSessionById(candidate.id, reason, null);

                                // Create the forbidden-device entry (system-initiated, no human actor)
                                const alreadyForbidden = await prisma.usuarioForbiddenDevice.findFirst({
                                    where: { usuario_id: candidate.usuario_id, device_detail_id: deviceId, unforbidden: false },
                                });
                                if (!alreadyForbidden) {
                                    // D110: fica gravado por que o sistema proibiu o aparelho nesta conta.
                                    const motivoRotacao = motivoBloqueio({
                                        regra: REGRAS.troca_rapida_de_ip,
                                        descricao: `Muitas trocas de IP na mesma sessão (${reason}); ${candidate.ip_change_count + 1} trocas desde que a sessão abriu${isTrusted ? ', em aparelho confiável (limites 3 vezes maiores)' : ''}. Sessão encerrada e aparelho proibido nesta conta.`,
                                        decididoPor: 'sistema',
                                        numeros: {
                                            codigo: reason, trocas_na_sessao: candidate.ip_change_count + 1,
                                            ip_anterior: candidate.ip_address, ip_novo: currentIP,
                                            aparelho_confiavel: isTrusted, tipo_de_aparelho: candidate.device_type,
                                        },
                                        provas: { sessao_id: candidate.id },
                                    });
                                    await prisma.usuarioForbiddenDevice.create({
                                        data: {
                                            usuario_id:       candidate.usuario_id,
                                            device_detail_id: deviceId,
                                            forbidden_by:     null, // system-initiated
                                            unforbidden:      false,
                                            reason:           resumoDoMotivo(motivoRotacao),
                                            detalhes:         motivoRotacao as any,
                                        },
                                    });
                                }

                                // Log to suspicious_activity_log
                                await prisma.suspiciousActivityLog.create({
                                    data: { device_detail_id: deviceId, sessao_id: candidate.id },
                                }).catch(() => {});

                                return {
                                    valid: false,
                                    requiresReauth: true,
                                    reason: 'Atividade suspeita detectada: rotação de IP. Dispositivo bloqueado automaticamente.',
                                };
                            }

                            if (rotationResult.suspicious) {
                                suspicious = true;
                            }

                            await this.recordIPChange(candidate.id, currentIP, false);
                        }
                    }

                    // Update last_used_at
                    await prisma.sessao.update({
                        where: { id: candidate.id },
                        data: { last_used_at: new Date() }
                    });

                    // Run comprehensive threat detection on session validation
                    let threatResult: any = undefined;
                    try {
                        const threat = await ThreatDetectionService.detectThreats({
                            usuarioId: candidate.usuario_id,
                            deviceDetailId: deviceId,
                            ipAddress: currentIP,
                            userAgent: currentDeviceInfo?.userAgent,
                            sessionId: candidate.id,
                            isNewSession: false,
                            previousIpAddress: candidate.ip_address,
                        });

                        threatResult = { ...threat, recorded: threat.threatDetected && threat.riskScore >= 7 };
                        if (threat.threatDetected && threat.riskScore >= 7) {
                            // Only record high-risk threats during session validation
                            await ThreatDetectionService.recordAndRespondToThreat(threat, {
                                usuarioId: candidate.usuario_id,
                                deviceDetailId: deviceId,
                                ipAddress: currentIP,
                                sessionId: candidate.id,
                            });
                            
                            // If threat is critical, mark session as suspicious
                            if (threat.riskScore >= 8) {
                                suspicious = true;
                            }
                        }
                    } catch (error: any) {
                        // Don't fail session validation if threat detection fails
                        console.error('[ThreatDetection] Error during session validation:', error.message);
                    }

                    return {
                        valid: true,
                        session: candidate,
                        user: candidate.usuario,
                        suspicious,
                        threat: threatResult,
                    };
                }
            }

            return { valid: false, reason: 'Token de sessão inválido' };
        } catch (error: any) {
            console.error('[Session] Validation error:', error);
            return { valid: false, reason: 'Erro ao validar sessão' };
        }
    }

    /**
     * Lightweight session lookup for the SSE realtime stream (Phase 11c).
     *
     * The regular `validateSession()` revokes the session whenever it can't
     * compute a fingerprint from the request — and an `EventSource` connection
     * never sends the `x-device-info` header that the fingerprint is built from.
     * Using `validateSession()` for `/auth/stream` would therefore revoke the
     * user's session on every page load, taking the rest of `/auth/*` down with
     * it.
     *
     * This variant verifies the strict-but-safe subset: token matches a session
     * row, session is not expired, not revoked, user not banned/deleted/locked.
     * It does *not* compare device fingerprints — appropriate because the SSE
     * channel is read-only fan-out (notification/chat push). Every mutating
     * `/auth/*` request still goes through full `validateSession()` (which
     * itself compares the device fingerprint and revokes on mismatch) plus
     * `monitorThreats`, so a stolen token can't be used to actually do anything
     * via this relaxation; it can only receive events already destined for its
     * owner.
     */
    static async validateStreamSession(token: string): Promise<{
        valid: boolean;
        session?: any;
        user?: any;
        reason?: string;
    }> {
        try {
            const candidates = await candidateSessions(token, {
                where: { expires_at: { gt: new Date() }, revoked: false },
                include: {
                    usuario: {
                        select: {
                            id: true,
                            email: true,
                            email_validado: true,
                            username_slug: true,
                            banned: true,
                            deleted_at: true,
                            exclusao_solicitada_em: true,
                        },
                    },
                },
            });
            for (const candidate of candidates) {
                if (!(await verifySessionToken(candidate, token))) continue;

                if (candidate.usuario.banned || candidate.usuario.deleted_at) {
                    return { valid: false, reason: 'Usuário banido ou deletado' };
                }
                const lockout = await prisma.usuarioLockout.findFirst({
                    where: bloqueioQueDerrubaSessao(candidate.usuario_id),
                    select: { locked_until: true },
                });
                if (lockout) {
                    return { valid: false, reason: 'Conta bloqueada' };
                }
                return { valid: true, session: candidate, user: candidate.usuario };
            }
            return { valid: false, reason: 'Sessão inválida ou expirada' };
        } catch (e) {
            console.error('[Session] Erro em validateStreamSession:', e);
            return { valid: false, reason: 'Erro interno' };
        }
    }

    /**
     * Delete a specific session and record logout time in sessao_detail.
     * Now marks session as revoked instead of deleting to prevent "zombie" sessions.
     * Revoked sessions are not deleted — their audit records must be preserved.
     */
    static async deleteSession(token: string): Promise<boolean> {
        // Only consider non-revoked sessions — revoked ones must not be touched.
        const sessions = await candidateSessions(token, {
            where: { revoked: false }
        });
        
        for (const session of sessions) {
            const matches = await verifySessionToken(session, token);
            if (matches) {
                const now = new Date();
                
                // Record logout time — only if not already set.
                await prisma.sessaoDetail.updateMany({
                    where: { 
                        sessao_id: session.id,
                        logout_time: null
                    },
                    data: { 
                        logout_time: now,
                        revoked: true,
                        revoked_at: now,
                        revoked_reason: 'user_logout'
                    }
                });
                
                // Mark session as revoked instead of deleting
                await prisma.sessao.update({ 
                    where: { id: session.id },
                    data: {
                        revoked: true,
                        revoked_by: session.usuario_id,
                        revoked_at: now,
                        revoked_reason: 'user_logout'
                    }
                });
                
                console.log(`[Session] User ${session.usuario_id} logged out — session ${session.id} revoked`);
                return true;
            }
        }
        
        return false;
    }

    /**
     * Delete all active (non-revoked) sessions for a user and record logout time in
     * sessao_detail. Now marks sessions as revoked instead of deleting.
     * Revoked sessions are intentionally excluded — their audit records must remain intact.
     */
    static async deleteAllUserSessions(userId: string): Promise<number> {
        // Only touch non-revoked sessions — revoked audit records must be preserved.
        const sessions = await prisma.sessao.findMany({
            where: { usuario_id: userId, revoked: false },
            select: { id: true }
        });
        
        const sessionIds = sessions.map(s => s.id);
        if (sessionIds.length === 0) return 0;

        const now = new Date();

        // Record logout time for detail rows that don't have one yet.
        await prisma.sessaoDetail.updateMany({
            where: { 
                sessao_id: { in: sessionIds },
                logout_time: null
            },
            data: { 
                logout_time: now,
                revoked: true,
                revoked_at: now,
                revoked_reason: 'user_logout_all'
            }
        });
        
        // Mark all sessions as revoked instead of deleting
        const result = await prisma.sessao.updateMany({
            where: { id: { in: sessionIds } },
            data: {
                revoked: true,
                revoked_by: userId,
                revoked_at: now,
                revoked_reason: 'user_logout_all'
            }
        });
        
        console.log(`[Session] User ${userId} logged out from all devices — ${result.count} sessions revoked`);
        return result.count;
    }

    /**
     * Rotate session token (generate new token, same session).
     * Only rotates non-revoked sessions.
     */
    static async rotateToken(oldToken: string): Promise<string | null> {
        const sessions = await candidateSessions(oldToken, {
            where: { revoked: false }
        });
        
        for (const session of sessions) {
            const matches = await verifySessionToken(session, oldToken);
            
            if (matches) {
                // Generate new token
                const newToken = crypto.randomBytes(32).toString('base64url');
                const newTokenHash = hashSessionToken(newToken);
                
                // Update session
                await prisma.sessao.update({
                    where: { id: session.id },
                    data: { token: newTokenHash, token_lookup: lookupSessionToken(newToken) }
                });
                
                return newToken;
            }
        }
        
        return null;
    }

    /**
     * Clean up expired and old revoked sessions
     * - Deletes expired sessions (past their expiration date)
     * - Deletes revoked sessions older than 90 days (to keep audit trail for reasonable period)
     */
    static async cleanupExpiredSessions(): Promise<number> {
        const now = new Date();
        const ninetyDaysAgo = new Date(now.getTime() - 90 * 24 * 60 * 60 * 1000);

        // Sessões abandonadas (sem uso além de SESSION_INACTIVITY_DAYS): revogar,
        // com trilha em sessao_detail, para que parem de contar como ativas.
        const ociosas = await prisma.sessao.findMany({
            where: whereSessaoOciosa(now),
            select: { id: true }
        });
        if (ociosas.length > 0) {
            const ids = ociosas.map(s => s.id);
            await prisma.sessaoDetail.updateMany({
                where: { sessao_id: { in: ids }, logout_time: null },
                data: { logout_time: now, revoked: true, revoked_at: now, revoked_reason: 'inactivity_timeout' }
            });
            await prisma.sessao.updateMany({
                where: { id: { in: ids }, revoked: false },
                data: { revoked: true, revoked_at: now, revoked_reason: 'inactivity_timeout' }
            });
            console.log(`[Session Cleanup] Revoked ${ids.length} idle sessions (inactivity_timeout)`);
        }
        
        // Delete expired sessions
        const expiredResult = await prisma.sessao.deleteMany({
            where: {
                expires_at: { lt: now }
            }
        });
        
        // Delete old revoked sessions (older than 90 days)
        const revokedResult = await prisma.sessao.deleteMany({
            where: {
                revoked: true,
                revoked_at: { lt: ninetyDaysAgo }
            }
        });
        
        const totalDeleted = expiredResult.count + revokedResult.count;
        if (totalDeleted > 0) {
            console.log(`[Session Cleanup] Deleted ${expiredResult.count} expired and ${revokedResult.count} old revoked sessions`);
        }
        
        return totalDeleted;
    }

    /**
     * Get user's active sessions
     */
    static async getUserSessions(userId: string): Promise<any[]> {
        return await prisma.sessao.findMany({
            where: whereSessaoAtiva({ usuario_id: userId }),
            orderBy: { last_used_at: 'desc' }
        });
    }

    /**
     * Revoke a session immediately due to a security event detected during validation.
     * Writes all revocation columns in both sessao and sessao_detail for a full audit trail.
     * @param sessionId      - The session being revoked
     * @param reason         - Short machine-readable reason string (≤100 chars)
     * @param suspiciousDeviceId - device_detail.id of the intruding device (null when not applicable)
     */
    private static async revokeSessionById(
        sessionId: string,
        reason: string,
        suspiciousDeviceId: string | null = null
    ): Promise<void> {
        try {
            const now = new Date();
            await prisma.sessaoDetail.updateMany({
                where: { sessao_id: sessionId, logout_time: null },
                data: {
                    logout_time: now,
                    revoked: true,
                    revoked_at: now,
                    revoked_reason: reason,
                    ...(suspiciousDeviceId ? { suspicious_device_id: suspiciousDeviceId } : {})
                }
            });
            await prisma.sessao.update({
                where: { id: sessionId },
                data: {
                    revoked: true,
                    revoked_by: null,
                    revoked_at: now,
                    revoked_reason: reason
                }
            });
            console.warn(`[Security] Session ${sessionId} revoked — reason: ${reason}${suspiciousDeviceId ? ` — suspicious device: ${suspiciousDeviceId}` : ''}`);
        } catch (error) {
            console.error(`[Security] Failed to revoke session ${sessionId}:`, error);
        }
    }

    /**
     * Append an IP-change entry to sessao_ip_log and increment ip_change_count on sessao.
     * For mobile sessions we still log but caller passes isMobile=true for context.
     */
    private static async recordIPChange(
        sessionId: string,
        newIP: string,
        isMobile: boolean,
    ): Promise<void> {
        await prisma.$transaction([
            prisma.sessaoIpLog.create({
                data: { sessao_id: sessionId, ip_address: newIP },
            }),
            prisma.sessao.update({
                where: { id: sessionId },
                data: {
                    ip_address:      newIP,
                    ip_change_count: { increment: 1 },
                },
            }),
        ]);
        console.log(`[Session] ${isMobile ? 'Mobile' : 'Desktop'} IP change recorded for session ${sessionId}: ${newIP}`);
    }

    /**
     * Analyse the IP-change log for a session to detect rotation / enumeration.
     *
     * Thresholds (all configurable via env vars):
     *   IP_ROTATION_WINDOW_MINUTES      – sliding window (default 10 min)
     *   IP_ROTATION_MAX_CHANGES         – distinct IPs in window before auto-forbid (default 4)
     *   IP_ROTATION_WARN_CHANGES        – distinct IPs before flagging as suspicious (default 2)
     *   IP_ROTATION_SESSION_MAX         – lifetime IP changes before forbid (default 30)
     *
     * Trusted devices get a 3× multiplier on all thresholds, letting them roam across
     * more networks (VPN, office, home, mobile hotspot) before triggering a block.
     *
     * Returns:
     *   { autoBlacklist: true, reason }  → caller should forbid the device and revoke
     *   { suspicious: true }             → caller should flag but allow
     *   {}                               → clean
     */
    private static async detectIPRotation(
        sessionId: string,
        _newIP: string,
        session: { ip_change_count: number; created_at: Date },
        isTrusted: boolean = false,
    ): Promise<{ autoBlacklist?: boolean; suspicious?: boolean; reason?: string }> {
        const TRUSTED_MULTIPLIER = 3;

        const WINDOW_MINUTES   = parseInt(process.env.IP_ROTATION_WINDOW_MINUTES  ?? '10', 10);
        const MAX_IN_WINDOW    = parseInt(process.env.IP_ROTATION_MAX_CHANGES     ?? '4',  10)
                                 * (isTrusted ? TRUSTED_MULTIPLIER : 1);
        const WARN_IN_WINDOW   = parseInt(process.env.IP_ROTATION_WARN_CHANGES    ?? '2',  10)
                                 * (isTrusted ? TRUSTED_MULTIPLIER : 1);
        const SESSION_LIFETIME = parseInt(process.env.IP_ROTATION_SESSION_MAX     ?? '30', 10)
                                 * (isTrusted ? TRUSTED_MULTIPLIER : 1);

        // Lifetime guard — too many total changes regardless of timing
        if (session.ip_change_count >= SESSION_LIFETIME) {
            return { autoBlacklist: true, reason: 'ip_rotation_lifetime_exceeded' };
        }

        // Sliding-window: count distinct IPs (including the incoming one) in the last WINDOW_MINUTES
        const windowStart = new Date(Date.now() - WINDOW_MINUTES * 60_000);
        const recentLogs  = await prisma.sessaoIpLog.findMany({
            where:   { sessao_id: sessionId, recorded_at: { gte: windowStart } },
            select:  { ip_address: true },
            orderBy: { recorded_at: 'asc' },
        });

        // Include the new (not-yet-recorded) IP in the distinct count
        const recentSet = new Set(recentLogs.map(l => l.ip_address));
        recentSet.add(_newIP);
        const distinctRecent = recentSet.size;

        if (distinctRecent >= MAX_IN_WINDOW) {
            return {
                autoBlacklist: true,
                reason: `ip_rotation_${distinctRecent}_ips_in_${WINDOW_MINUTES}min`,
            };
        }

        if (distinctRecent >= WARN_IN_WINDOW) {
            console.warn(`[Security] Session ${sessionId}: ${distinctRecent} distinct IPs in last ${WINDOW_MINUTES} min — suspicious`);
            return { suspicious: true };
        }

        return {};
    }

    /**
     * Mark a session's device as trusted.
     * Persists a cross-session trust record in usuario_trusted_device so that the
     * trust survives token rotation and is visible to admin tooling.
     * Also flips trusted_device on the session row.
     */
    static async trustDevice(sessionId: string): Promise<void> {
        const session = await prisma.sessao.findUnique({
            where:  { id: sessionId },
            select: { usuario_id: true, device_detail_id: true },
        });
        if (!session?.device_detail_id) {
            throw new Error('Sessão não encontrada ou sem dispositivo associado');
        }

        // Upsert the persistent trust record (avoid duplicates on repeated calls)
        const existing = await prisma.usuarioTrustedDevice.findFirst({
            where: {
                usuario_id:       session.usuario_id,
                device_detail_id: session.device_detail_id,
                trusted:          true,
            },
        });
        if (!existing) {
            await prisma.usuarioTrustedDevice.create({
                data: {
                    usuario_id:       session.usuario_id,
                    device_detail_id: session.device_detail_id,
                    trusted:          true,
                    trusted_by:       session.usuario_id, // self-trust via user action
                },
            });
        }

        await prisma.sessao.update({
            where: { id: sessionId },
            data:  { trusted_device: true },
        });

        console.log(`[Session] Session ${sessionId} — device ${session.device_detail_id} trusted by user ${session.usuario_id}`);
    }

    /**
     * ADAPTIVE IP BINDING: Get security info for user sessions
     */
    static async getSecurityInfo(userId: string): Promise<any[]> {
        const sessions = await prisma.sessao.findMany({
            where: whereSessaoAtiva({ usuario_id: userId }),
            select: {
                id: true,
                ip_address: true,
                ip_change_count: true,
                trusted_device: true,
                created_at: true,
                last_used_at: true,
                expires_at: true
            },
            orderBy: { last_used_at: 'desc' }
        });
        
        return sessions;
    }

    /**
     * Revoke a specific session (user revoking their own session)
     * Marks the session as revoked instead of deleting, preserving audit trail
     */
    static async revokeSession(sessionId: string, userId: string): Promise<boolean> {
        try {
            // Verify session belongs to user and is not already revoked
            const session = await prisma.sessao.findFirst({
                where: {
                    id: sessionId,
                    usuario_id: userId,
                    revoked: false
                }
            });
            
            if (!session) {
                return false;
            }
            
            const now = new Date();
            
            // Update logout_time in sessao_detail only if not already set
            await prisma.sessaoDetail.updateMany({
                where: { 
                    sessao_id: sessionId,
                    logout_time: null
                },
                data: { logout_time: now }
            });
            
            // Mark session as revoked (user revoking their own session)
            await prisma.sessao.update({
                where: { id: sessionId },
                data: {
                    revoked: true,
                    revoked_by: userId,
                    revoked_at: now
                }
            });
            
            console.log(`[Session] User ${userId} revoked their own session ${sessionId}`);
            return true;
        } catch (error) {
            console.error('[Session] Error revoking session:', error);
            return false;
        }
    }

    /**
     * Admin revoke a specific session
     * Allows an admin to revoke any user's session with audit trail
     */
    static async adminRevokeSession(sessionId: string, adminUserId: string): Promise<boolean> {
        try {
            // Find the session (regardless of owner)
            const session = await prisma.sessao.findFirst({
                where: {
                    id: sessionId,
                    revoked: false
                }
            });
            
            if (!session) {
                return false;
            }
            
            const now = new Date();
            
            // Update logout_time in sessao_detail only if not already set
            await prisma.sessaoDetail.updateMany({
                where: { 
                    sessao_id: sessionId,
                    logout_time: null
                },
                data: { 
                    logout_time: now,
                    revoked: true,
                    revoked_at: now,
                    revoked_reason: 'admin_revoked'
                }
            });
            
            // Mark session as revoked by admin
            await prisma.sessao.update({
                where: { id: sessionId },
                data: {
                    revoked: true,
                    revoked_by: adminUserId,
                    revoked_at: now,
                    revoked_reason: 'admin_revoked'
                }
            });
            
            console.log(`[Session] Admin ${adminUserId} revoked session ${sessionId} for user ${session.usuario_id}`);
            return true;
        } catch (error) {
            console.error('[Session] Error admin revoking session:', error);
            return false;
        }
    }

    /**
     * Revoke all sessions for a user (e.g., on password change, security concern)
     * @param userId - The user whose sessions to revoke
     * @param revokerUserId - The user performing the revocation (could be same user or admin)
     * @param excludeSessionId - Optional session ID to exclude (e.g., current session)
     */
    static async revokeAllUserSessions(
        userId: string, 
        revokerUserId: string,
        excludeSessionId?: string
    ): Promise<number> {
        try {
            const now = new Date();
            
            // Find all non-revoked sessions for this user
            const whereClause: any = {
                usuario_id: userId,
                revoked: false
            };
            
            if (excludeSessionId) {
                whereClause.id = { not: excludeSessionId };
            }
            
            const sessions = await prisma.sessao.findMany({
                where: whereClause,
                select: { id: true }
            });
            
            if (sessions.length === 0) {
                return 0;
            }
            
            const sessionIds = sessions.map(s => s.id);
            
            // Update logout_time in sessao_detail for sessions that don't have one yet
            await prisma.sessaoDetail.updateMany({
                where: { 
                    sessao_id: { in: sessionIds },
                    logout_time: null
                },
                data: { logout_time: now }
            });
            
            // Mark all sessions as revoked
            const result = await prisma.sessao.updateMany({
                where: { id: { in: sessionIds } },
                data: {
                    revoked: true,
                    revoked_by: revokerUserId,
                    revoked_at: now
                }
            });
            
            console.log(`[Session] User ${revokerUserId} revoked ${result.count} sessions for user ${userId}`);
            return result.count;
        } catch (error) {
            console.error('[Session] Error revoking all user sessions:', error);
            return 0;
        }
    }

    /**
     * Get revoked sessions for a user (for audit/security review)
     */
    static async getRevokedSessions(userId: string, limit: number = 20) {
        return await prisma.sessao.findMany({
            where: {
                usuario_id: userId,
                revoked: true
            },
            select: {
                id: true,
                device_type: true,
                ip_address: true,
                created_at: true,
                revoked_at: true,
                revoked_by: true
            },
            orderBy: { revoked_at: 'desc' },
            take: limit
        });
    }
}

export default SecureSessionService;
