import { prisma } from '../prismaClient';
import crypto from 'crypto';

export class SessionService {
    // Create a new session
    static async createSession(
        userId: string,
        ipAddress?: string,
        deviceFingerprint?: string,
        deviceType?: string
    ): Promise<string> {
        // Generate a random session token
        const sessionToken = crypto.randomBytes(32).toString('hex');
        const now = new Date();
        const expiresAt = new Date();
        expiresAt.setHours(expiresAt.getHours() + 24); // 24 hours from now

        await prisma.sessao.create({
            data: {
                usuario_id: userId,
                token: sessionToken,
                expires_at: expiresAt,
                created_at: now,
                last_used_at: now,
                ip_address: ipAddress,
                ip_change_count: 0,
                trusted_device: false,
                device_fingerprint: deviceFingerprint,
                device_type: deviceType,
                revoked: false
            },
        });

        return sessionToken;
    }

    // Validate and get session
    static async validateSession(
        sessionToken: string, 
        currentIpAddress?: string,
        currentFingerprint?: string
    ) {
        const session = await prisma.sessao.findUnique({
            where: {
                token: sessionToken,
            },
            include: {
                usuario: {
                    include: {
                        usuario_nomes: {
                            orderBy: {
                                timestamp: 'desc'
                            },
                            take: 1
                        }
                    }
                },
            },
        });

        if (!session) {
            return null;
        }

        // Check if session is revoked
        if (session.revoked) {
            return null;
        }

        // Check if session has expired
        if (session.expires_at < new Date()) {
            // Delete expired session
            await this.deleteSession(sessionToken);
            return null;
        }

        // Check for IP address change
        let ipChangeCount = session.ip_change_count || 0;
        if (currentIpAddress && session.ip_address && currentIpAddress !== session.ip_address) {
            ipChangeCount++;
        }

        // Check for fingerprint change - suspicious activity
        if (currentFingerprint && session.device_fingerprint && 
            currentFingerprint !== session.device_fingerprint) {
            // Mark as suspicious and revoke session
            await this.markDeviceAsSuspicious(session.id, session.usuario_id);
            await this.revokeSession(sessionToken);
            return null;
        }

        // Extend session expiration (sliding session)
        const newExpiresAt = new Date();
        newExpiresAt.setHours(newExpiresAt.getHours() + 24);
        
        await prisma.sessao.update({
            where: {
                token: sessionToken,
            },
            data: {
                expires_at: newExpiresAt,
                last_used_at: new Date(),
                ip_address: currentIpAddress || session.ip_address,
                ip_change_count: ipChangeCount,
            },
        });

        return {
            id: session.id,
            usuario: {
                id: session.usuario.id,
                email: session.usuario.email,
                nome: session.usuario.usuario_nomes[0]?.nome || 'Nome não encontrado'
            },
            expiresAt: newExpiresAt,
        };
    }

    // Mark device as suspicious
    private static async markDeviceAsSuspicious(sessaoId: string, usuarioId: string): Promise<void> {
        // TODO: Re-implement when suspicious_device_activity table is added
        // Table was removed from schema
        console.log(`⚠️ Suspicious device detected for session ${sessaoId}`);
        
        // For now, just revoke the session
        await prisma.sessao.update({
            where: { id: sessaoId },
            data: { revoked: true }
        });
    }

    // Revoke a session
    static async revokeSession(sessionToken: string): Promise<void> {
        await prisma.sessao.update({
            where: {
                token: sessionToken,
            },
            data: {
                revoked: true
            }
        }).catch(() => {
            // Ignore errors if session doesn't exist
        });
    }

    // Delete a specific session (logout)
    static async deleteSession(sessionToken: string): Promise<void> {
        await prisma.sessao.delete({
            where: {
                token: sessionToken,
            },
        }).catch(() => {
            // Ignore errors if session doesn't exist
        });
    }

    // Delete all sessions for a user (logout from all devices)
    static async deleteAllUserSessions(userId: string): Promise<void> {
        await prisma.sessao.deleteMany({
            where: {
                usuario_id: userId,
            },
        });
    }

    // Clean up expired sessions (should be run periodically)
    static async cleanupExpiredSessions(): Promise<void> {
        await prisma.sessao.deleteMany({
            where: {
                expires_at: {
                    lt: new Date(),
                },
            },
        });
    }
}
