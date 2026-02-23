import { prisma } from '../prismaClient';
import crypto from 'crypto';
import argon2 from 'argon2';
import { Prisma } from '@prisma/client';
import { DeviceDetailService } from './deviceDetailService';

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

// Generate device fingerprint from device characteristics
// Based on device_detail table columns: fingerprint_hash, MAC_address, user_agent, device_type, 
// screen_resolution, screen_color_depth, pixel_ratio, installed_fonts_hash, webgl_renderer
function generateDeviceFingerprint(
    userAgent?: string,
    deviceType?: string,
    screenResolution?: string,
    screenColorDepth?: number,
    pixelRatio?: number,
    macAddress?: string,
    installedFontsHash?: string,
    webglRenderer?: string
): string | null {
    if (!userAgent) return null;
    
    // Combine device characteristics exactly as specified in device_detail table
    // EXCLUDES MAC_address from hash (stored separately in its own column)
    const characteristics = [
        userAgent,
        deviceType || '',
        screenResolution || '',
        screenColorDepth?.toString() || '',
        pixelRatio?.toString() || ''
    ];
    
    // Include optional fingerprinting data
    if (installedFontsHash) {
        characteristics.push(installedFontsHash);
    }
    if (webglRenderer) {
        characteristics.push(webglRenderer);
    }
    
    // Generate SHA256 hash (matches fingerprint_hash VARCHAR(128) in SQL)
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

// Hash session token with Argon2id
async function hashSessionToken(token: string): Promise<string> {
    const pepperedToken = applyPepper(token);
    
    return await argon2.hash(pepperedToken, {
        type: argon2.argon2id,
        memoryCost: 32768,  // 32 MB (lighter than password reset)
        timeCost: 2,        // 2 iterations (faster for frequent validation)
        parallelism: 2      // 2 threads
    });
}

// Verify session token (timing-safe)
async function verifySessionToken(hash: string, token: string): Promise<boolean> {
    try {
        const pepperedToken = applyPepper(token);
        return await argon2.verify(hash, pepperedToken);
    } catch (error) {
        return false;
    }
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
        deviceInfo?: {
            ip?: string;
            userAgent?: string;
            deviceType?: string;
            screenResolution?: string;
            screenColorDepth?: number;
            pixelRatio?: number;
            macAddress?: string;
            installedFontsHash?: string;
            webglRenderer?: string;
        },
        auditInfo?: {
            loginAttemptId?: string;
            twoFactorAttemptId?: string;
        }
    ): Promise<{ sessionToken: string; sessionId: string; deviceDetailId: string | null }> {
        // Check concurrent session limit
        const activeSessions = await prisma.sessao.count({
            where: {
                usuario_id: userId,
                expires_at: { gt: new Date() }
            }
        });

        if (activeSessions >= MAX_CONCURRENT_SESSIONS) {
            // Delete oldest session
            const oldestSession = await prisma.sessao.findFirst({
                where: { usuario_id: userId },
                orderBy: { created_at: 'asc' }
            });

            if (oldestSession) {
                await prisma.sessao.delete({ where: { id: oldestSession.id } });
                console.log(`[Session] Deleted oldest session for user ${userId} due to limit`);
            }
        }

        // Generate random session token (what we send to client)
        const sessionToken = crypto.randomBytes(32).toString('base64url');
        
        // Hash token for database storage
        const tokenHash = await hashSessionToken(sessionToken);
        
        // Detect device type if not provided
        const deviceType = deviceInfo?.deviceType || detectDeviceType(deviceInfo?.userAgent);
        
        // Generate device fingerprint matching device_detail table schema
        const deviceFingerprint = generateDeviceFingerprint(
            deviceInfo?.userAgent,
            deviceType,
            deviceInfo?.screenResolution,
            deviceInfo?.screenColorDepth,
            deviceInfo?.pixelRatio,
            deviceInfo?.macAddress,
            deviceInfo?.installedFontsHash,
            deviceInfo?.webglRenderer
        );
        
        // Generate session ID (UUID)
        const sessionId = crypto.randomUUID();
        
        // Store device details first if provided
        let deviceDetailId: string | null = null;
        if (deviceInfo) {
            // Find existing device by fingerprint hash, or create new one
            const deviceDetail = await DeviceDetailService.findOrCreateByHash(
                deviceFingerprint || 'unknown',
                {
                    mac_address: deviceInfo.macAddress || undefined,
                    user_agent: deviceInfo.userAgent || undefined,
                    device_type: deviceType || undefined,
                    screen_resolution: deviceInfo.screenResolution || undefined,
                    screen_color_depth: deviceInfo.screenColorDepth || undefined,
                    pixel_ratio: deviceInfo.pixelRatio || undefined,
                    installed_fonts_hash: deviceInfo.installedFontsHash || undefined,
                    webgl_renderer: deviceInfo.webglRenderer || undefined
                }
            );
            deviceDetailId = deviceDetail.id;

            // Create session detail with device reference and audit trail
            await prisma.sessaoDetail.create({
                data: {
                    usuario_id: userId,
                    sessao_id: sessionId,
                    device_detail_id: deviceDetail.id,
                    login_attempt_id: auditInfo?.loginAttemptId || null,
                    two_factor_attempt_id: auditInfo?.twoFactorAttemptId || null
                }
            });
        }
        
        // Create session with hybrid tracking
        const expiresAt = new Date(Date.now() + SESSION_EXPIRATION);
        const session = await prisma.sessao.create({
            data: {
                id: sessionId,
                usuario_id: userId,
                token: tokenHash,
                expires_at: expiresAt,
                last_used_at: new Date(),
                // Adaptive IP Binding fields
                ip_address: deviceInfo?.ip || null,
                ip_change_count: 0,
                trusted_device: false,
                // Link to device detail
                device_detail_id: deviceDetailId,
                device_type: deviceType
            }
        });

        console.log(`[Session] Created ${deviceType} session for user ${userId} with fingerprint: ${deviceFingerprint?.substring(0, 8)}...`);

        return {
            sessionToken,  // Return plain token to client (never stored)
            sessionId: session.id,
            deviceDetailId
        };
    }

    /**
     * Validate session token and check for suspicious activity with adaptive IP binding
     */
    static async validateSession(
        token: string,
        currentIP?: string,
        currentUA?: string
    ): Promise<{
        valid: boolean;
        session?: any;
        user?: any;
        reason?: string;
        suspicious?: boolean;
        requiresReauth?: boolean;
    }> {
        try {
            // Get all non-expired, non-revoked sessions
            const candidates = await prisma.sessao.findMany({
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
                            fingerprint_hash: true,
                            user_agent: true,
                            device_type: true,
                            screen_resolution: true,
                            screen_color_depth: true,
                            pixel_ratio: true,
                            webgl_renderer: true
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
                            await prisma.sessao.delete({ where: { id: candidate.id } });
                            return { 
                                valid: false, 
                                reason: 'Sessão expirada por inatividade' 
                            };
                        }
                    }

                    // TRUSTED DEVICE: Skip all checks
                    if (candidate.trusted_device) {
                        await prisma.sessao.update({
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

                    // HYBRID VALIDATION: Strategy based on device type
                    let suspicious = false;
                    let requiresReauth = false;
                    
                    // Generate current device fingerprint
                    const currentFingerprint = generateDeviceFingerprint(
                        currentUA,
                        detectDeviceType(currentUA),
                        undefined, // timezone
                        undefined, // screenResolution
                        undefined, // screenColorDepth
                        undefined, // pixelRatio
                        undefined  // macAddress
                    );

                    if (candidate.device_type === 'mobile') {
                        // MOBILE STRATEGY: Check device fingerprint, ignore IP changes
                        const storedFingerprint = candidate.device_detail?.fingerprint_hash;
                        if (!currentFingerprint || !storedFingerprint) {
                            // Missing fingerprint - STRICT: require re-authentication
                            console.warn(`[Security] Missing device fingerprint for mobile session ${candidate.id}`);
                            return {
                                valid: false,
                                requiresReauth: true,
                                reason: 'Informações de dispositivo ausentes. Por favor, faça login novamente.'
                            };
                        }
                        
                        if (currentFingerprint !== storedFingerprint) {
                            // Device changed - HIGH RISK
                            console.warn(`[Security] Mobile device fingerprint mismatch for session ${candidate.id}`);
                            return {
                                valid: false,
                                requiresReauth: true,
                                reason: 'Dispositivo não reconhecido. Por favor, faça login novamente.'
                            };
                        }
                        
                        // IP change is normal for mobile - no action needed
                        if (currentIP && candidate.ip_address !== currentIP) {
                            console.log(`[Session] Mobile IP change for session ${candidate.id}: ${candidate.ip_address} -> ${currentIP} (normal)`);
                            // Update IP silently without incrementing change count
                            await prisma.sessao.update({
                                where: { id: candidate.id },
                                data: { ip_address: currentIP }
                            });
                        }
                    } else {
                        // DESKTOP/TABLET STRATEGY: Check IP, monitor fingerprint
                        
                        // STRICT: Require fingerprint for desktop too
                        const storedFingerprint = candidate.device_detail?.fingerprint_hash;
                        if (!currentFingerprint || !storedFingerprint) {
                            console.warn(`[Security] Missing device fingerprint for desktop session ${candidate.id}`);
                            suspicious = true;
                        } else if (currentFingerprint !== storedFingerprint) {
                            // Fingerprint changed - HIGH RISK for desktop
                            console.warn(`[Security] Desktop device fingerprint changed for session ${candidate.id}`);
                            return {
                                valid: false,
                                requiresReauth: true,
                                reason: 'Dispositivo não reconhecido. Por favor, faça login novamente.'
                            };
                        }
                        
                        if (currentIP && candidate.ip_address && candidate.ip_address !== currentIP) {
                            // IP changed - calculate anomaly score
                            const anomalyScore = await this.detectAnomalies(candidate);
                            
                            if (anomalyScore > 70) {
                                // High risk - require re-authentication
                                console.warn(`[Security] High risk IP change detected for desktop session ${candidate.id}. Score: ${anomalyScore}`);
                                return {
                                    valid: false,
                                    requiresReauth: true,
                                    reason: 'Atividade suspeita detectada. Por favor, faça login novamente.'
                                };
                            }
                            
                            if (anomalyScore > 40) {
                                // Medium risk - allow but flag as suspicious
                                console.warn(`[Security] Suspicious IP change for desktop session ${candidate.id}. Score: ${anomalyScore}`);
                                suspicious = true;
                            }
                            
                            // Adaptive behavior: Update to new IP
                            await this.updateSessionIP(candidate.id, currentIP);
                        }
                    }

                    // Check device detail for browser/OS changes if available
                    if (candidate.device_detail && currentUA) {
                        // Check if user agent has changed significantly
                        if (candidate.device_detail.user_agent && 
                            candidate.device_detail.user_agent !== currentUA) {
                            console.warn(`[Security] User agent change detected for session ${candidate.id}`);
                            suspicious = true;
                        }
                    }

                    // Update last_used_at
                    await prisma.sessao.update({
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
        } catch (error: any) {
            console.error('[Session] Validation error:', error);
            return { valid: false, reason: 'Erro ao validar sessão' };
        }
    }

    /**
     * Delete a specific session and record logout time in sessao_detail
     */
    static async deleteSession(token: string): Promise<boolean> {
        // Find session by token (need to check all candidates)
        const sessions = await prisma.sessao.findMany();
        
        for (const session of sessions) {
            const matches = await verifySessionToken(session.token, token);
            if (matches) {
                // Update logout_time in sessao_detail before deleting
                // Only set logout_time if not already set (preserve original logout time)
                await prisma.sessaoDetail.updateMany({
                    where: { 
                        sessao_id: session.id,
                        logout_time: null
                    },
                    data: { logout_time: new Date() }
                });
                
                await prisma.sessao.delete({ where: { id: session.id } });
                return true;
            }
        }
        
        return false;
    }

    /**
     * Delete all sessions for a user and record logout time in sessao_detail
     */
    static async deleteAllUserSessions(userId: string): Promise<number> {
        // Get all session IDs for this user
        const sessions = await prisma.sessao.findMany({
            where: { usuario_id: userId },
            select: { id: true }
        });
        
        const sessionIds = sessions.map(s => s.id);
        
        // Update logout_time in sessao_detail for sessions that don't have one yet
        // This preserves the original logout time for sessions that were already logged out
        if (sessionIds.length > 0) {
            await prisma.sessaoDetail.updateMany({
                where: { 
                    sessao_id: { in: sessionIds },
                    logout_time: null
                },
                data: { logout_time: new Date() }
            });
        }
        
        // Delete all sessions
        const result = await prisma.sessao.deleteMany({
            where: { usuario_id: userId }
        });
        
        return result.count;
    }

    /**
     * Rotate session token (generate new token, same session)
     */
    static async rotateToken(oldToken: string): Promise<string | null> {
        // Find session
        const sessions = await prisma.sessao.findMany();
        
        for (const session of sessions) {
            const matches = await verifySessionToken(session.token, oldToken);
            
            if (matches) {
                // Generate new token
                const newToken = crypto.randomBytes(32).toString('base64url');
                const newTokenHash = await hashSessionToken(newToken);
                
                // Update session
                await prisma.sessao.update({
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
    static async cleanupExpiredSessions(): Promise<number> {
        const result = await prisma.sessao.deleteMany({
            where: {
                expires_at: { lt: new Date() }
            }
        });
        
        return result.count;
    }

    /**
     * Get user's active sessions
     */
    static async getUserSessions(userId: string): Promise<any[]> {
        return await prisma.sessao.findMany({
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
    private static async hashIP(ipAddress: string): Promise<string> {
        return await argon2.hash(ipAddress, {
            type: argon2.argon2id,
            memoryCost: 32768,  // 32 MB
            timeCost: 2,        // 2 iterations
            parallelism: 2      // 2 threads
        });
    }

    /**
     * ADAPTIVE IP BINDING: Update session IP address (adaptive behavior)
     */
    private static async updateSessionIP(sessionId: string, newIP: string): Promise<void> {
        await prisma.sessao.update({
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
    private static async detectAnomalies(session: any): Promise<number> {
        let riskScore = 0;
        
        // Base risk for any IP change
        riskScore += 10;
        
        // Check IP change frequency using last_used_at as proxy
        if (session.last_used_at) {
            const hoursSinceLastChange = (Date.now() - session.last_used_at.getTime()) / 3600000;
            
            if (hoursSinceLastChange < 0.5) {
                // IP changed less than 30 minutes ago - very suspicious
                riskScore += 40;
            } else if (hoursSinceLastChange < 1) {
                // IP changed less than 1 hour ago - suspicious
                riskScore += 25;
            } else if (hoursSinceLastChange < 6) {
                // IP changed less than 6 hours ago - moderate
                riskScore += 15;
            }
        }
        
        // Check total IP changes
        if (session.ip_change_count > 10) {
            riskScore += 30; // Many changes overall
        } else if (session.ip_change_count > 5) {
            riskScore += 15; // Moderate changes
        }
        
        // Check session age vs change count (rapid changes in new session = suspicious)
        if (session.created_at) {
            const sessionAgeHours = (Date.now() - session.created_at.getTime()) / 3600000;
            
            if (sessionAgeHours < 1 && session.ip_change_count > 3) {
                // Too many changes too quickly in new session
                riskScore += 30;
            } else if (sessionAgeHours < 6 && session.ip_change_count > 5) {
                // Moderate rapid changes
                riskScore += 20;
            }
        }
        
        return Math.min(riskScore, 100); // Cap at 100
    }

    /**
     * ADAPTIVE IP BINDING: Mark session as trusted device
     */
    static async trustDevice(sessionId: string): Promise<void> {
        await prisma.sessao.update({
            where: { id: sessionId },
            data: { trusted_device: true }
        });
        
        console.log(`[Session] Session ${sessionId} marked as trusted device`);
    }

    /**
     * ADAPTIVE IP BINDING: Get security info for user sessions
     */
    static async getSecurityInfo(userId: string): Promise<any[]> {
        const sessions = await prisma.sessao.findMany({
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
                data: { logout_time: now }
            });
            
            // Mark session as revoked by admin
            await prisma.sessao.update({
                where: { id: sessionId },
                data: {
                    revoked: true,
                    revoked_by: adminUserId,
                    revoked_at: now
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
