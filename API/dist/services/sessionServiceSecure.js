"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.SecureSessionService = void 0;
exports.computeDeviceFingerprint = generateDeviceFingerprint;
const prismaClient_1 = require("../prismaClient");
const crypto_1 = __importDefault(require("crypto"));
const argon2_1 = __importDefault(require("argon2"));
const deviceDetailService_1 = require("./deviceDetailService");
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
 * - NO inactivity timeout (better for e-commerce/social)
 * - 30-day absolute expiration
 * - Concurrent session limits (5 per user)
 * - Token rotation support
 *
 * Updated: 2025-11-15 - Added Adaptive IP Binding support
 * Updated: 2025-12-06 - Added Hybrid Device Fingerprinting
 */
// Configuration - Optimized for E-commerce/Social Media
const INACTIVITY_TIMEOUT = null; // NO inactivity timeout (better UX for marketplace)
const MAX_CONCURRENT_SESSIONS = 5;
const SESSION_EXPIRATION = 30 * 24 * 60 * 60 * 1000; // 30 days absolute expiration
// Pepper for extra security (optional)
function getPepper() {
    return process.env.SESSION_TOKEN_PEPPER || process.env.ARGON2_PEPPER || '';
}
// Apply pepper to token before hashing
function applyPepper(token) {
    const pepper = getPepper();
    if (!pepper) {
        return token;
    }
    return crypto_1.default.createHmac('sha256', pepper).update(token).digest('hex');
}
// Generate device fingerprint from a DeviceInfo object.
// Covers the stable device_detail columns: user_agent, device_type, screen_resolution,
// screen_color_depth, pixel_ratio.  mac_address is excluded from the hash because it is
// unavailable in many browsers; it is stored separately for informational purposes only.
// Used by both createSession and validateSession — single source of truth for the hash.
function generateDeviceFingerprint(fields) {
    if (!fields.userAgent)
        return null;
    const characteristics = [
        fields.userAgent,
        fields.deviceType ?? '',
        fields.screenResolution ?? '',
        fields.screenColorDepth != null ? fields.screenColorDepth.toString() : '',
        fields.pixelRatio != null ? fields.pixelRatio.toString() : '',
    ];
    return crypto_1.default.createHash('sha256').update(characteristics.join('|')).digest('hex');
}
// Detect device type from user agent
function detectDeviceType(userAgent) {
    if (!userAgent)
        return 'desktop';
    const ua = userAgent.toLowerCase();
    if (ua.includes('mobile') || ua.includes('iphone') || ua.includes('ipod') ||
        (ua.includes('android') && !ua.includes('tablet'))) {
        return 'mobile';
    }
    else if (ua.includes('tablet') || ua.includes('ipad')) {
        return 'tablet';
    }
    return 'desktop';
}
// Hash session token with Argon2id
async function hashSessionToken(token) {
    const pepperedToken = applyPepper(token);
    return await argon2_1.default.hash(pepperedToken, {
        type: argon2_1.default.argon2id,
        memoryCost: 32768, // 32 MB (lighter than password reset)
        timeCost: 2, // 2 iterations (faster for frequent validation)
        parallelism: 2 // 2 threads
    });
}
// Verify session token (timing-safe)
async function verifySessionToken(hash, token) {
    try {
        const pepperedToken = applyPepper(token);
        return await argon2_1.default.verify(hash, pepperedToken);
    }
    catch (error) {
        return false;
    }
}
class SecureSessionService {
    /**
     * Create a new session with hashed token, device fingerprinting, and IP tracking
     * @param userId - The user's ID
     * @param deviceInfo - Device information for fingerprinting
     * @param auditInfo - Audit trail information (login attempt ID, 2FA attempt ID)
     */
    static async createSession(userId, deviceInfo, auditInfo) {
        // Check concurrent session limit
        const activeSessions = await prismaClient_1.prisma.sessao.count({
            where: {
                usuario_id: userId,
                expires_at: { gt: new Date() }
            }
        });
        if (activeSessions >= MAX_CONCURRENT_SESSIONS) {
            // Delete oldest session
            const oldestSession = await prismaClient_1.prisma.sessao.findFirst({
                where: { usuario_id: userId },
                orderBy: { created_at: 'asc' }
            });
            if (oldestSession) {
                await prismaClient_1.prisma.sessao.delete({ where: { id: oldestSession.id } });
                console.log(`[Session] Deleted oldest session for user ${userId} due to limit`);
            }
        }
        // Generate random session token (what we send to client)
        const sessionToken = crypto_1.default.randomBytes(32).toString('base64url');
        // Hash token for database storage
        const tokenHash = await hashSessionToken(sessionToken);
        // Detect device type if not provided, then normalise into a single object
        // so the same reference is used for both the fingerprint and the DB record.
        const resolvedDeviceInfo = {
            ...(deviceInfo ?? {}),
            deviceType: deviceInfo?.deviceType || detectDeviceType(deviceInfo?.userAgent ?? undefined),
        };
        // A proper fingerprint requires at least a userAgent. When it is absent the
        // session is created and immediately revoked so that the full audit trail is
        // preserved but the token is unusable on first use.
        const isPartialDevice = !resolvedDeviceInfo.userAgent;
        // Build device fingerprint — falls back to an ip- or sentinel-based hash so
        // we can always create a device_detail row, even for the revoked record.
        const deviceFingerprint = generateDeviceFingerprint(resolvedDeviceInfo) ??
            (deviceInfo?.ip
                ? crypto_1.default.createHash('sha256').update(`ip:${deviceInfo.ip}`).digest('hex')
                : crypto_1.default.createHash('sha256').update('unknown-device').digest('hex'));
        // Generate session ID (UUID)
        const sessionId = crypto_1.default.randomUUID();
        // Always persist a device_detail row — even for partial/fallback device info.
        const deviceDetail = await deviceDetailService_1.DeviceDetailService.findOrCreate(deviceFingerprint, resolvedDeviceInfo);
        const deviceDetailId = deviceDetail.id;
        const now = new Date();
        const expiresAt = new Date(now.getTime() + SESSION_EXPIRATION);
        // Create session row first (sessao_detail has FK to sessao).
        // If device info is partial, pre-mark the session as revoked so it is
        // rejected immediately on first validateSession call.
        const session = await prismaClient_1.prisma.sessao.create({
            data: {
                id: sessionId,
                usuario_id: userId,
                token: tokenHash,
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
        await prismaClient_1.prisma.sessaoDetail.create({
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
        }
        else {
            console.log(`[Session] Created ${resolvedDeviceInfo.deviceType} session for user ${userId} with fingerprint: ${deviceFingerprint.substring(0, 8)}...`);
        }
        return {
            sessionToken, // Return plain token to client (never stored)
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
    static async validateSession(token, currentDeviceInfo) {
        // No device info at all on the incoming request — find and revoke the matching
        // session before rejecting, so the event is fully recorded in the audit trail.
        if (!currentDeviceInfo?.userAgent) {
            try {
                const allActive = await prismaClient_1.prisma.sessao.findMany({
                    where: { expires_at: { gt: new Date() }, revoked: false }
                });
                for (const s of allActive) {
                    if (await verifySessionToken(s.token, token)) {
                        console.warn(`[Security] Session ${s.id} accessed without device info — revoking`);
                        await this.revokeSessionById(s.id, 'missing_device_info', null);
                        break;
                    }
                }
            }
            catch (err) {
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
            const candidates = await prismaClient_1.prisma.sessao.findMany({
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
                            deleted_at: true
                        }
                    },
                    device_detail: {
                        select: {
                            id: true,
                            fingerprint_hash: true
                        }
                    }
                }
            });
            // Find matching session using timing-safe Argon2 verification
            for (const candidate of candidates) {
                const matches = await verifySessionToken(candidate.token, token);
                if (matches) {
                    // Check if user is banned or deleted
                    if (candidate.usuario.banned || candidate.usuario.deleted_at) {
                        return {
                            valid: false,
                            reason: 'Usuário banido ou deletado'
                        };
                    }
                    // Check inactivity timeout (disabled for e-commerce - better UX)
                    if (INACTIVITY_TIMEOUT && candidate.last_used_at) {
                        const inactiveTime = Date.now() - candidate.last_used_at.getTime();
                        if (inactiveTime > INACTIVITY_TIMEOUT) {
                            await prismaClient_1.prisma.sessao.delete({ where: { id: candidate.id } });
                            return {
                                valid: false,
                                reason: 'Sessão expirada por inatividade'
                            };
                        }
                    }
                    // TRUSTED DEVICE: Skip all checks
                    if (candidate.trusted_device) {
                        await prismaClient_1.prisma.sessao.update({
                            where: { id: candidate.id },
                            data: { last_used_at: new Date() }
                        });
                        return {
                            valid: true,
                            session: candidate,
                            user: candidate.usuario,
                            suspicious: false
                        };
                    }
                    // All non-trusted sessions must have a linked device_detail.
                    // A missing device_detail means the session was created without device
                    // info — reject unconditionally regardless of device type.
                    if (!candidate.device_detail) {
                        console.warn(`[Security] Session ${candidate.id} has no device_detail — rejecting`);
                        return {
                            valid: false,
                            requiresReauth: true,
                            reason: 'Informações de dispositivo ausentes. Por favor, faça login novamente.'
                        };
                    }
                    const storedFingerprint = candidate.device_detail.fingerprint_hash;
                    // Compute the fingerprint from the full device info the client sent
                    // on this request — same function, same field set as creation.
                    // This is a true full-field comparison against the stored hash.
                    const incomingFingerprint = generateDeviceFingerprint(currentDeviceInfo);
                    if (!incomingFingerprint || !storedFingerprint) {
                        console.warn(`[Security] Missing fingerprint data for session ${candidate.id} — revoking`);
                        await this.revokeSessionById(candidate.id, 'missing_fingerprint', null);
                        return {
                            valid: false,
                            requiresReauth: true,
                            reason: 'Informações de dispositivo ausentes. Por favor, faça login novamente.'
                        };
                    }
                    // Check if this device is globally blacklisted (device_detail level)
                    if (candidate.device_detail.id) {
                        const globalBl = await prismaClient_1.prisma.deviceDetail.findUnique({
                            where: { id: candidate.device_detail.id },
                            select: { blacklisted: true },
                        });
                        if (globalBl?.blacklisted) {
                            console.warn(`[Security] Session ${candidate.id} blocked — device ${candidate.device_detail.id} is globally blacklisted`);
                            await this.revokeSessionById(candidate.id, 'global_device_blacklist', null);
                            return {
                                valid: false,
                                requiresReauth: true,
                                reason: 'Dispositivo bloqueado globalmente. Por favor, entre em contato com o suporte.',
                            };
                        }
                    }
                    // Check if this device is blacklisted for this user
                    const blacklisted = await prismaClient_1.prisma.usuarioBlacklistedDevice.findFirst({
                        where: {
                            usuario_id: candidate.usuario_id,
                            device_detail_id: candidate.device_detail.id,
                            unblacklisted: false,
                        },
                        select: { id: true },
                    });
                    if (blacklisted) {
                        console.warn(`[Security] Session ${candidate.id} blocked — device ${candidate.device_detail.id} is blacklisted for user ${candidate.usuario_id}`);
                        await this.revokeSessionById(candidate.id, 'blacklisted_device', null);
                        return {
                            valid: false,
                            requiresReauth: true,
                            reason: 'Dispositivo bloqueado. Por favor, entre em contato com o suporte.',
                        };
                    }
                    if (incomingFingerprint !== storedFingerprint) {
                        console.warn(`[Security] Device fingerprint mismatch for session ${candidate.id} — revoking`);
                        // Register the intruding device so its ID can be stored in sessao_detail
                        let suspiciousDeviceId = null;
                        try {
                            const suspiciousDevice = await deviceDetailService_1.DeviceDetailService.findOrCreate(incomingFingerprint, currentDeviceInfo);
                            suspiciousDeviceId = suspiciousDevice.id;
                        }
                        catch {
                            // Non-fatal: proceed with revocation even if device registration fails
                        }
                        await this.revokeSessionById(candidate.id, 'fingerprint_mismatch', suspiciousDeviceId);
                        return {
                            valid: false,
                            requiresReauth: true,
                            reason: 'Dispositivo não reconhecido. Por favor, faça login novamente.'
                        };
                    }
                    // HYBRID VALIDATION: IP strategy based on device type
                    let suspicious = false;
                    const currentIP = currentDeviceInfo.ip;
                    if (candidate.device_type === 'mobile') {
                        // IP change is normal for mobile — update silently
                        if (currentIP && candidate.ip_address !== currentIP) {
                            console.log(`[Session] Mobile IP change for session ${candidate.id}: ${candidate.ip_address} -> ${currentIP} (normal)`);
                            await prismaClient_1.prisma.sessao.update({
                                where: { id: candidate.id },
                                data: { ip_address: currentIP }
                            });
                        }
                    }
                    else {
                        // DESKTOP/TABLET: score IP changes
                        if (currentIP && candidate.ip_address && candidate.ip_address !== currentIP) {
                            const anomalyScore = await this.detectAnomalies(candidate);
                            if (anomalyScore > 70) {
                                console.warn(`[Security] High risk IP change for desktop session ${candidate.id}. Score: ${anomalyScore} — revoking`);
                                await this.revokeSessionById(candidate.id, 'ip_anomaly', null);
                                return {
                                    valid: false,
                                    requiresReauth: true,
                                    reason: 'Atividade suspeita detectada. Por favor, faça login novamente.'
                                };
                            }
                            if (anomalyScore > 40) {
                                console.warn(`[Security] Suspicious IP change for desktop session ${candidate.id}. Score: ${anomalyScore}`);
                                suspicious = true;
                            }
                            await this.updateSessionIP(candidate.id, currentIP);
                        }
                    }
                    // Update last_used_at
                    await prismaClient_1.prisma.sessao.update({
                        where: { id: candidate.id },
                        data: { last_used_at: new Date() }
                    });
                    return {
                        valid: true,
                        session: candidate,
                        user: candidate.usuario,
                        suspicious
                    };
                }
            }
            return { valid: false, reason: 'Token de sessão inválido' };
        }
        catch (error) {
            console.error('[Session] Validation error:', error);
            return { valid: false, reason: 'Erro ao validar sessão' };
        }
    }
    /**
     * Delete a specific session and record logout time in sessao_detail.
     * Revoked sessions are not deleted — their audit records must be preserved.
     */
    static async deleteSession(token) {
        // Only consider non-revoked sessions — revoked ones must not be touched.
        const sessions = await prismaClient_1.prisma.sessao.findMany({
            where: { revoked: false }
        });
        for (const session of sessions) {
            const matches = await verifySessionToken(session.token, token);
            if (matches) {
                // Record logout time before deleting — only if not already set.
                await prismaClient_1.prisma.sessaoDetail.updateMany({
                    where: {
                        sessao_id: session.id,
                        logout_time: null
                    },
                    data: { logout_time: new Date() }
                });
                await prismaClient_1.prisma.sessao.delete({ where: { id: session.id } });
                return true;
            }
        }
        return false;
    }
    /**
     * Delete all active (non-revoked) sessions for a user and record logout time in
     * sessao_detail. Revoked sessions are intentionally excluded — their audit records
     * must remain intact.
     */
    static async deleteAllUserSessions(userId) {
        // Only touch non-revoked sessions — revoked audit records must be preserved.
        const sessions = await prismaClient_1.prisma.sessao.findMany({
            where: { usuario_id: userId, revoked: false },
            select: { id: true }
        });
        const sessionIds = sessions.map(s => s.id);
        if (sessionIds.length === 0)
            return 0;
        // Record logout time for detail rows that don't have one yet.
        await prismaClient_1.prisma.sessaoDetail.updateMany({
            where: {
                sessao_id: { in: sessionIds },
                logout_time: null
            },
            data: { logout_time: new Date() }
        });
        const result = await prismaClient_1.prisma.sessao.deleteMany({
            where: { id: { in: sessionIds } }
        });
        return result.count;
    }
    /**
     * Rotate session token (generate new token, same session).
     * Only rotates non-revoked sessions.
     */
    static async rotateToken(oldToken) {
        const sessions = await prismaClient_1.prisma.sessao.findMany({
            where: { revoked: false }
        });
        for (const session of sessions) {
            const matches = await verifySessionToken(session.token, oldToken);
            if (matches) {
                // Generate new token
                const newToken = crypto_1.default.randomBytes(32).toString('base64url');
                const newTokenHash = await hashSessionToken(newToken);
                // Update session
                await prismaClient_1.prisma.sessao.update({
                    where: { id: session.id },
                    data: { token: newTokenHash }
                });
                return newToken;
            }
        }
        return null;
    }
    /**
     * Clean up expired sessions
     */
    static async cleanupExpiredSessions() {
        const result = await prismaClient_1.prisma.sessao.deleteMany({
            where: {
                expires_at: { lt: new Date() }
            }
        });
        return result.count;
    }
    /**
     * Get user's active sessions
     */
    static async getUserSessions(userId) {
        return await prismaClient_1.prisma.sessao.findMany({
            where: {
                usuario_id: userId,
                expires_at: { gt: new Date() }
            },
            orderBy: { last_used_at: 'desc' }
        });
    }
    /**
     * ADAPTIVE IP BINDING: Hash IP address with Argon2id
     */
    static async hashIP(ipAddress) {
        return await argon2_1.default.hash(ipAddress, {
            type: argon2_1.default.argon2id,
            memoryCost: 32768, // 32 MB
            timeCost: 2, // 2 iterations
            parallelism: 2 // 2 threads
        });
    }
    /**
     * Revoke a session immediately due to a security event detected during validation.
     * Writes all revocation columns in both sessao and sessao_detail for a full audit trail.
     * @param sessionId      - The session being revoked
     * @param reason         - Short machine-readable reason string (≤100 chars)
     * @param suspiciousDeviceId - device_detail.id of the intruding device (null when not applicable)
     */
    static async revokeSessionById(sessionId, reason, suspiciousDeviceId = null) {
        try {
            const now = new Date();
            await prismaClient_1.prisma.sessaoDetail.updateMany({
                where: { sessao_id: sessionId, logout_time: null },
                data: {
                    logout_time: now,
                    revoked: true,
                    revoked_at: now,
                    revoked_reason: reason,
                    ...(suspiciousDeviceId ? { suspicious_device_id: suspiciousDeviceId } : {})
                }
            });
            await prismaClient_1.prisma.sessao.update({
                where: { id: sessionId },
                data: {
                    revoked: true,
                    revoked_by: null,
                    revoked_at: now,
                    revoked_reason: reason
                }
            });
            console.warn(`[Security] Session ${sessionId} revoked — reason: ${reason}${suspiciousDeviceId ? ` — suspicious device: ${suspiciousDeviceId}` : ''}`);
        }
        catch (error) {
            console.error(`[Security] Failed to revoke session ${sessionId}:`, error);
        }
    }
    /**
     * ADAPTIVE IP BINDING: Update session IP address (adaptive behavior)
     */
    static async updateSessionIP(sessionId, newIP) {
        await prismaClient_1.prisma.sessao.update({
            where: { id: sessionId },
            data: {
                ip_address: newIP,
                ip_change_count: { increment: 1 },
                last_used_at: new Date() // Track last change via last_used_at
            }
        });
        console.log(`[Session] Updated session ${sessionId} to new IP: ${newIP}`);
    }
    /**
     * ADAPTIVE IP BINDING: Detect anomalies based on IP change patterns
     * Returns risk score: 0-100 (higher = more suspicious)
     */
    static async detectAnomalies(session) {
        let riskScore = 0;
        // Base risk for any IP change
        riskScore += 10;
        // Check IP change frequency using last_used_at as proxy
        if (session.last_used_at) {
            const hoursSinceLastChange = (Date.now() - session.last_used_at.getTime()) / 3600000;
            if (hoursSinceLastChange < 0.5) {
                // IP changed less than 30 minutes ago - very suspicious
                riskScore += 40;
            }
            else if (hoursSinceLastChange < 1) {
                // IP changed less than 1 hour ago - suspicious
                riskScore += 25;
            }
            else if (hoursSinceLastChange < 6) {
                // IP changed less than 6 hours ago - moderate
                riskScore += 15;
            }
        }
        // Check total IP changes
        if (session.ip_change_count > 10) {
            riskScore += 30; // Many changes overall
        }
        else if (session.ip_change_count > 5) {
            riskScore += 15; // Moderate changes
        }
        // Check session age vs change count (rapid changes in new session = suspicious)
        if (session.created_at) {
            const sessionAgeHours = (Date.now() - session.created_at.getTime()) / 3600000;
            if (sessionAgeHours < 1 && session.ip_change_count > 3) {
                // Too many changes too quickly in new session
                riskScore += 30;
            }
            else if (sessionAgeHours < 6 && session.ip_change_count > 5) {
                // Moderate rapid changes
                riskScore += 20;
            }
        }
        return Math.min(riskScore, 100); // Cap at 100
    }
    /**
     * ADAPTIVE IP BINDING: Mark session as trusted device
     */
    static async trustDevice(sessionId) {
        await prismaClient_1.prisma.sessao.update({
            where: { id: sessionId },
            data: { trusted_device: true }
        });
        console.log(`[Session] Session ${sessionId} marked as trusted device`);
    }
    /**
     * ADAPTIVE IP BINDING: Get security info for user sessions
     */
    static async getSecurityInfo(userId) {
        const sessions = await prismaClient_1.prisma.sessao.findMany({
            where: {
                usuario_id: userId,
                expires_at: { gt: new Date() }
            },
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
    static async revokeSession(sessionId, userId) {
        try {
            // Verify session belongs to user and is not already revoked
            const session = await prismaClient_1.prisma.sessao.findFirst({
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
            await prismaClient_1.prisma.sessaoDetail.updateMany({
                where: {
                    sessao_id: sessionId,
                    logout_time: null
                },
                data: { logout_time: now }
            });
            // Mark session as revoked (user revoking their own session)
            await prismaClient_1.prisma.sessao.update({
                where: { id: sessionId },
                data: {
                    revoked: true,
                    revoked_by: userId,
                    revoked_at: now
                }
            });
            console.log(`[Session] User ${userId} revoked their own session ${sessionId}`);
            return true;
        }
        catch (error) {
            console.error('[Session] Error revoking session:', error);
            return false;
        }
    }
    /**
     * Admin revoke a specific session
     * Allows an admin to revoke any user's session with audit trail
     */
    static async adminRevokeSession(sessionId, adminUserId) {
        try {
            // Find the session (regardless of owner)
            const session = await prismaClient_1.prisma.sessao.findFirst({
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
            await prismaClient_1.prisma.sessaoDetail.updateMany({
                where: {
                    sessao_id: sessionId,
                    logout_time: null
                },
                data: { logout_time: now }
            });
            // Mark session as revoked by admin
            await prismaClient_1.prisma.sessao.update({
                where: { id: sessionId },
                data: {
                    revoked: true,
                    revoked_by: adminUserId,
                    revoked_at: now
                }
            });
            console.log(`[Session] Admin ${adminUserId} revoked session ${sessionId} for user ${session.usuario_id}`);
            return true;
        }
        catch (error) {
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
    static async revokeAllUserSessions(userId, revokerUserId, excludeSessionId) {
        try {
            const now = new Date();
            // Find all non-revoked sessions for this user
            const whereClause = {
                usuario_id: userId,
                revoked: false
            };
            if (excludeSessionId) {
                whereClause.id = { not: excludeSessionId };
            }
            const sessions = await prismaClient_1.prisma.sessao.findMany({
                where: whereClause,
                select: { id: true }
            });
            if (sessions.length === 0) {
                return 0;
            }
            const sessionIds = sessions.map(s => s.id);
            // Update logout_time in sessao_detail for sessions that don't have one yet
            await prismaClient_1.prisma.sessaoDetail.updateMany({
                where: {
                    sessao_id: { in: sessionIds },
                    logout_time: null
                },
                data: { logout_time: now }
            });
            // Mark all sessions as revoked
            const result = await prismaClient_1.prisma.sessao.updateMany({
                where: { id: { in: sessionIds } },
                data: {
                    revoked: true,
                    revoked_by: revokerUserId,
                    revoked_at: now
                }
            });
            console.log(`[Session] User ${revokerUserId} revoked ${result.count} sessions for user ${userId}`);
            return result.count;
        }
        catch (error) {
            console.error('[Session] Error revoking all user sessions:', error);
            return 0;
        }
    }
    /**
     * Get revoked sessions for a user (for audit/security review)
     */
    static async getRevokedSessions(userId, limit = 20) {
        return await prismaClient_1.prisma.sessao.findMany({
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
exports.SecureSessionService = SecureSessionService;
exports.default = SecureSessionService;
//# sourceMappingURL=sessionServiceSecure.js.map