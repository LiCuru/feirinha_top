"use strict";
// STUB VERSION - Minimal implementation to allow tests to compile
// Original backed up as userService.ts.backup
Object.defineProperty(exports, "__esModule", { value: true });
exports.UserService = void 0;
const prismaClient_1 = require("../prismaClient");
const errorHandler_1 = require("../utils/errorHandler");
class UserService {
    static async getUsuarioById(id) {
        const usuario = await prismaClient_1.prisma.usuario.findUnique({
            where: { id },
            select: {
                id: true,
                username_slug: true,
                email: true,
                email_validado: true,
                whatsapp: true,
                website: true,
                social_profile_1: true,
                social_profile_2: true,
                social_profile_3: true,
                social_profile_4: true,
                banned: true,
                deleted_at: true,
                created_at: true
            }
        });
        if (!usuario) {
            throw new errorHandler_1.NotFoundError('Usuário não encontrado');
        }
        return {
            ...usuario,
            nome: 'Nome não disponível' // Stub
        };
    }
    static async createUsuario(userData) {
        throw new Error('User creation disabled in stub version');
    }
    static async updateUsuario(id, updateData) {
        throw new Error('User update disabled in stub version');
    }
    static async updatePassword(userId, passwordData) {
        throw new Error('Password update disabled in stub version');
    }
    static async verifyCredentials(email, senha) {
        throw new Error('Credential verification disabled in stub version');
    }
    static async requestPasswordReset(email) {
        throw new Error('Password reset disabled in stub version');
    }
    static async resetPassword(token, newPassword) {
        throw new Error('Password reset disabled in stub version');
    }
    static async followUsuario(followerId, followedId) {
        console.log(`[STUB] Follow ${followerId} -> ${followedId}`);
        // Stub - do nothing
    }
    static async unfollowUsuario(followerId, followedId) {
        console.log(`[STUB] Unfollow ${followerId} -> ${followedId}`);
        // Stub - do nothing
    }
    static async blockUsuario(blockerId, blockedId) {
        console.log(`[STUB] Block ${blockerId} -> ${blockedId}`);
        // Stub - do nothing
    }
    static async unblockUsuario(blockerId, blockedId) {
        console.log(`[STUB] Unblock ${blockerId} -> ${blockedId}`);
        // Stub - do nothing
    }
    static async muteUsuario(muterId, mutedId) {
        console.log(`[STUB] Mute ${muterId} -> ${mutedId}`);
        // Stub - do nothing
    }
    static async unmuteUsuario(muterId, mutedId) {
        console.log(`[STUB] Unmute ${muterId} -> ${mutedId}`);
        // Stub - do nothing
    }
    static async getUsuarios() {
        const usuarios = await prismaClient_1.prisma.usuario.findMany({
            where: {
                deleted_at: null,
                banned: false
            },
            select: {
                id: true,
                username_slug: true,
                email: true,
                created_at: true
            },
            take: 50
        });
        return usuarios.map(u => ({
            ...u,
            nome: 'Nome não disponível' // Stub
        }));
    }
}
exports.UserService = UserService;
//# sourceMappingURL=userService.stub.js.map