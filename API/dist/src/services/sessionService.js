"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.SessionService = void 0;
const prismaClient_1 = require("../prismaClient");
const crypto_1 = __importDefault(require("crypto"));
class SessionService {
    // Create a new session
    static async createSession(userId, twoFactorVerified = false, twoFactorMethod = 'none') {
        // Generate a random session token
        const sessionToken = crypto_1.default.randomBytes(32).toString('hex');
        const now = new Date();
        const expiresAt = new Date();
        expiresAt.setHours(expiresAt.getHours() + 24); // 24 hours from now
        await prismaClient_1.prisma.sessao.create({
            data: {
                usuario_id: userId,
                token: sessionToken,
                expires_at: expiresAt,
                created_at: now,
                last_used_at: now,
                two_factor_verified: twoFactorVerified,
                two_factor_method: twoFactorMethod
            },
        });
        return sessionToken;
    }
    // Validate and get session
    static async validateSession(sessionToken) {
        const session = await prismaClient_1.prisma.sessao.findUnique({
            where: {
                token: sessionToken,
            },
            include: {
                usuario: {
                    include: {
                        nomes: {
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
        // Check if session has expired
        if (session.expires_at < new Date()) {
            // Delete expired session
            await this.deleteSession(sessionToken);
            return null;
        }
        // Extend session expiration (sliding session)
        const newExpiresAt = new Date();
        newExpiresAt.setHours(newExpiresAt.getHours() + 24);
        await prismaClient_1.prisma.sessao.update({
            where: {
                token: sessionToken,
            },
            data: {
                expires_at: newExpiresAt,
                last_used_at: new Date(),
            },
        });
        return {
            id: session.id,
            usuario: {
                id: session.usuario.id,
                email: session.usuario.email,
                nome: session.usuario.nomes[0]?.nome || 'Nome não encontrado'
            },
            expiresAt: newExpiresAt,
        };
    }
    // Delete a specific session (logout)
    static async deleteSession(sessionToken) {
        await prismaClient_1.prisma.sessao.delete({
            where: {
                token: sessionToken,
            },
        }).catch(() => {
            // Ignore errors if session doesn't exist
        });
    }
    // Delete all sessions for a user (logout from all devices)
    static async deleteAllUserSessions(userId) {
        await prismaClient_1.prisma.sessao.deleteMany({
            where: {
                usuario_id: userId,
            },
        });
    }
    // Clean up expired sessions (should be run periodically)
    static async cleanupExpiredSessions() {
        await prismaClient_1.prisma.sessao.deleteMany({
            where: {
                expires_at: {
                    lt: new Date(),
                },
            },
        });
    }
}
exports.SessionService = SessionService;
//# sourceMappingURL=sessionService.js.map