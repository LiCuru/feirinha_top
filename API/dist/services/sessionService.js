"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.SessionService = void 0;
const prismaClient_1 = require("../prismaClient");
const crypto_1 = require("crypto");
class SessionService {
    static generateToken() {
        return (0, crypto_1.randomBytes)(32).toString('hex');
    }
    static hashToken(token) {
        return (0, crypto_1.createHash)('sha256').update(token).digest('hex');
    }
    static async createSession(data) {
        const token = this.generateToken();
        const expiresAt = new Date(Date.now() + (data.expiresInHours || 24) * 60 * 60 * 1000);
        const session = await prismaClient_1.prisma.sessao.create({
            data: {
                usuario_id: data.userId,
                token: this.hashToken(token),
                expires_at: expiresAt,
                ip_address: data.ip_address,
                device_type: data.device_type,
                device_fingerprint: data.device_fingerprint,
                trusted_device: data.trusted_device || false,
                last_used_at: new Date()
            }
        });
        if (data.deviceDetailId) {
            await prismaClient_1.prisma.sessaoDetail.create({
                data: {
                    usuario_id: data.userId,
                    sessao_id: session.id,
                    device_detail_id: data.deviceDetailId
                }
            });
        }
        return {
            session,
            token
        };
    }
    static async validateSession(token) {
        const tokenHash = this.hashToken(token);
        const session = await prismaClient_1.prisma.sessao.findFirst({
            where: {
                token: tokenHash,
                revoked: false,
                expires_at: {
                    gt: new Date()
                }
            },
            include: {
                usuario: {
                    select: {
                        id: true,
                        email: true,
                        email_validado: true,
                        banned: true,
                        deleted_at: true
                    }
                }
            }
        });
        if (!session) {
            return null;
        }
        if (session.usuario.banned || session.usuario.deleted_at) {
            return null;
        }
        await this.updateSessionActivity(session.id);
        return session;
    }
    static async updateSessionActivity(sessionId, newIpAddress) {
        const updateData = {
            last_used_at: new Date()
        };
        if (newIpAddress) {
            const session = await prismaClient_1.prisma.sessao.findUnique({
                where: { id: sessionId },
                select: { ip_address: true, ip_change_count: true }
            });
            if (session && session.ip_address !== newIpAddress) {
                updateData.ip_change_count = (session.ip_change_count || 0) + 1;
            }
        }
        return await prismaClient_1.prisma.sessao.update({
            where: { id: sessionId },
            data: updateData
        });
    }
    static async revokeSession(sessionId) {
        return await prismaClient_1.prisma.sessao.update({
            where: { id: sessionId },
            data: { revoked: true }
        });
    }
    static async revokeSessionByToken(token) {
        const tokenHash = this.hashToken(token);
        return await prismaClient_1.prisma.sessao.updateMany({
            where: { token: tokenHash },
            data: { revoked: true }
        });
    }
    static async revokeAllUserSessions(userId) {
        return await prismaClient_1.prisma.sessao.updateMany({
            where: {
                usuario_id: userId,
                revoked: false
            },
            data: { revoked: true }
        });
    }
    static async getActiveSessions(userId) {
        return await prismaClient_1.prisma.sessao.findMany({
            where: {
                usuario_id: userId,
                revoked: false,
                expires_at: {
                    gt: new Date()
                }
            },
            orderBy: { last_used_at: 'desc' }
        });
    }
    static async cleanupExpiredSessions() {
        const result = await prismaClient_1.prisma.sessao.deleteMany({
            where: {
                OR: [
                    { expires_at: { lt: new Date() } },
                    { revoked: true }
                ]
            }
        });
        return result.count;
    }
    static async logoutSession(sessionId) {
        await prismaClient_1.prisma.sessaoDetail.updateMany({
            where: { sessao_id: sessionId },
            data: { logout_time: new Date() }
        });
        return await this.revokeSession(sessionId);
    }
    static async extendSession(sessionId, hoursToAdd = 24) {
        const session = await prismaClient_1.prisma.sessao.findUnique({
            where: { id: sessionId }
        });
        if (!session || session.revoked) {
            return null;
        }
        const newExpiresAt = new Date(Date.now() + hoursToAdd * 60 * 60 * 1000);
        return await prismaClient_1.prisma.sessao.update({
            where: { id: sessionId },
            data: { expires_at: newExpiresAt }
        });
    }
}
exports.SessionService = SessionService;
//# sourceMappingURL=sessionService.js.map