"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
Object.defineProperty(exports, "__esModule", { value: true });
exports.UserService = void 0;
const prismaClient_1 = require("../prismaClient");
const errorHandler_1 = require("../utils/errorHandler");
const bcrypt = __importStar(require("bcrypt"));
const passwordReset_1 = require("../utils/passwordReset");
class UserService {
    /**
     * Get user by ID
     */
    static async getUsuarioById(id) {
        const usuario = await prismaClient_1.prisma.usuario.findUnique({
            where: { id },
            select: {
                id: true,
                username_slug: true,
                email: true,
                cpf: true,
                email_validado: true,
                whatsapp: true,
                website: true,
                social_profile_1: true,
                social_profile_2: true,
                social_profile_3: true,
                social_profile_4: true,
                bio: true,
                profile_image: true,
                telefone: true,
                celular: true,
                genero: true,
                data_nascimento: true,
                created_at: true,
                updated_at: true,
                deleted_at: true
            }
        });
        if (!usuario) {
            throw new errorHandler_1.NotFoundError('Usuário não encontrado');
        }
        return usuario;
    }
    /**
     * Get user by username slug
     */
    static async getUserByUsernameSlug(slug) {
        const usuario = await prismaClient_1.prisma.usuario.findFirst({
            where: { username_slug: slug },
            select: {
                id: true,
                username_slug: true,
                email: true,
                cpf: true,
                email_validado: true,
                whatsapp: true,
                website: true,
                social_profile_1: true,
                social_profile_2: true,
                social_profile_3: true,
                social_profile_4: true,
                bio: true,
                profile_image: true,
                telefone: true,
                celular: true,
                genero: true,
                data_nascimento: true,
                created_at: true,
                updated_at: true
            }
        });
        if (!usuario) {
            throw new errorHandler_1.NotFoundError('Usuário não encontrado');
        }
        return usuario;
    }
    /**
     * Create new user with password
     */
    static async createUser(userData) {
        // Check if email already exists
        const existingUser = await prismaClient_1.prisma.usuario.findUnique({
            where: { email: userData.email }
        });
        if (existingUser) {
            throw new errorHandler_1.ValidationError('Email já está em uso');
        }
        // Hash password
        const hashedPassword = await bcrypt.hash(userData.senha, 10);
        // Create user and password in transaction
        const user = await prismaClient_1.prisma.$transaction(async (tx) => {
            // Create usuario
            const newUser = await tx.usuario.create({
                data: {
                    email: userData.email,
                    username_slug: userData.username_slug,
                    cpf: userData.cpf,
                    whatsapp: userData.whatsapp,
                    website: userData.website,
                    social_profile_1: userData.social_profile_1,
                    social_profile_2: userData.social_profile_2,
                    social_profile_3: userData.social_profile_3,
                    social_profile_4: userData.social_profile_4,
                    bio: userData.bio,
                    profile_image: userData.profile_image,
                    telefone: userData.telefone,
                    celular: userData.celular,
                    genero: userData.genero,
                    data_nascimento: userData.data_nascimento,
                    email_validado: false
                }
            });
            // Create password record
            const password = await tx.usuarioPassword.create({
                data: {
                    usuario_id: newUser.id,
                    senha_hash: hashedPassword
                }
            });
            // Link password to user
            await tx.usuario.update({
                where: { id: newUser.id },
                data: { password_id: password.id }
            });
            return newUser;
        });
        return {
            id: user.id,
            email: user.email,
            username_slug: user.username_slug,
            email_validado: user.email_validado
        };
    }
    /**
     * Alias for createUser
     */
    static async createUsuario(userData) {
        return UserService.createUser(userData);
    }
    /**
     * Update user data
     */
    static async updateUsuario(id, updateData) {
        const user = await prismaClient_1.prisma.usuario.update({
            where: { id },
            data: {
                ...updateData,
                updated_at: new Date()
            },
            select: {
                id: true,
                username_slug: true,
                email: true,
                cpf: true,
                email_validado: true,
                whatsapp: true,
                website: true,
                social_profile_1: true,
                social_profile_2: true,
                social_profile_3: true,
                social_profile_4: true,
                bio: true,
                profile_image: true,
                telefone: true,
                celular: true,
                genero: true,
                data_nascimento: true,
                updated_at: true
            }
        });
        return user;
    }
    /**
     * Update user password
     */
    static async updatePassword(userId, passwordData) {
        const user = await prismaClient_1.prisma.usuario.findUnique({
            where: { id: userId },
            include: {
                password: true
            }
        });
        if (!user || !user.password) {
            throw new errorHandler_1.NotFoundError('Usuário não encontrado');
        }
        // Verify current password
        const valid = await bcrypt.compare(passwordData.senhaAtual, user.password.senha_hash);
        if (!valid) {
            throw new errorHandler_1.ValidationError('Senha atual incorreta');
        }
        // Hash new password
        const hashedPassword = await bcrypt.hash(passwordData.novaSenha, 10);
        // Update password
        await prismaClient_1.prisma.usuarioPassword.update({
            where: { id: user.password.id },
            data: {
                senha_hash: hashedPassword,
                modified_at: new Date()
            }
        });
        return {
            message: 'Senha alterada com sucesso'
        };
    }
    /**
     * Verify user credentials
     */
    static async verifyCredentials(email, senha) {
        const user = await prismaClient_1.prisma.usuario.findUnique({
            where: { email },
            include: {
                password: true
            }
        });
        if (!user || !user.password) {
            return null;
        }
        const valid = await bcrypt.compare(senha, user.password.senha_hash);
        if (!valid) {
            return null;
        }
        return {
            id: user.id,
            email: user.email,
            username_slug: user.username_slug,
            email_validado: user.email_validado
        };
    }
    /**
     * Request password reset
     */
    static async requestPasswordReset(email) {
        const user = await prismaClient_1.prisma.usuario.findUnique({
            where: { email }
        });
        if (!user) {
            // Return success even if user not found (security best practice)
            return {
                message: 'Se o email existir, um link de recuperação será enviado'
            };
        }
        const token = await (0, passwordReset_1.generatePasswordResetToken)(user.id);
        // TODO: Send email with token
        console.log(`Password reset token for ${email}: ${token}`);
        return {
            message: 'Se o email existir, um link de recuperação será enviado',
            ...(process.env.NODE_ENV === 'development' && { token })
        };
    }
    /**
     * Reset password with token
     */
    static async resetPassword(token, newPassword) {
        const { verifyAndConsumeToken } = require('../utils/passwordReset');
        const result = await verifyAndConsumeToken(token);
        if (!result.valid || !result.userId) {
            throw new errorHandler_1.ValidationError('Token inválido ou expirado');
        }
        const user = await prismaClient_1.prisma.usuario.findUnique({
            where: { id: result.userId },
            include: { password: true }
        });
        if (!user || !user.password) {
            throw new errorHandler_1.NotFoundError('Usuário não encontrado');
        }
        // Hash new password
        const hashedPassword = await bcrypt.hash(newPassword, 10);
        // Update password
        await prismaClient_1.prisma.usuarioPassword.update({
            where: { id: user.password.id },
            data: {
                senha_hash: hashedPassword,
                modified_at: new Date()
            }
        });
        return {
            message: 'Senha redefinida com sucesso'
        };
    }
    /**
     * Login user with credentials
     */
    static async login(email, senha, deviceInfo) {
        const user = await prismaClient_1.prisma.usuario.findUnique({
            where: { email },
            include: {
                password: true
            }
        });
        if (!user || !user.password) {
            throw new errorHandler_1.ValidationError('Credenciais inválidas');
        }
        const valid = await bcrypt.compare(senha, user.password.senha_hash);
        if (!valid) {
            throw new errorHandler_1.ValidationError('Credenciais inválidas');
        }
        // Check if 2FA is enabled
        const twoFactor = await prismaClient_1.prisma.twoFactorSecret.findUnique({
            where: { usuario_id: user.id }
        });
        if (twoFactor && twoFactor.enabled) {
            return {
                requiresTwoFactor: true,
                email: user.email,
                userId: user.id
            };
        }
        return {
            requiresTwoFactor: false,
            user: {
                id: user.id,
                email: user.email,
                username_slug: user.username_slug,
                email_validado: user.email_validado
            }
        };
    }
    /**
     * Get user profile by ID
     */
    static async getUserProfile(userId) {
        const user = await prismaClient_1.prisma.usuario.findUnique({
            where: { id: userId },
            select: {
                id: true,
                email: true,
                username_slug: true,
                cpf: true,
                email_validado: true,
                whatsapp: true,
                website: true,
                social_profile_1: true,
                social_profile_2: true,
                social_profile_3: true,
                social_profile_4: true,
                bio: true,
                profile_image: true,
                telefone: true,
                celular: true,
                genero: true,
                data_nascimento: true,
                created_at: true,
                updated_at: true
            }
        });
        if (!user) {
            throw new errorHandler_1.NotFoundError('Usuário não encontrado');
        }
        return user;
    }
    /**
     * Verify user email
     */
    static async verifyEmail(userId) {
        const user = await prismaClient_1.prisma.usuario.update({
            where: { id: userId },
            data: { email_validado: true },
            select: {
                id: true,
                email: true,
                username_slug: true,
                email_validado: true
            }
        });
        return user;
    }
    /**
     * Change user password
     */
    static async changePassword(userId, passwordData) {
        return UserService.updatePassword(userId, passwordData);
    }
    /**
     * Generate password reset token
     */
    static async generatePasswordResetToken(email) {
        return UserService.requestPasswordReset(email);
    }
    /**
     * Soft delete user
     */
    static async deleteUser(userId) {
        const user = await prismaClient_1.prisma.usuario.update({
            where: { id: userId },
            data: {
                deleted_at: new Date()
            },
            select: {
                id: true,
                email: true,
                username_slug: true,
                deleted_at: true
            }
        });
        return user;
    }
    /**
     * Follow a user
     */
    static async followUsuario(followerId, followedId) {
        const follow = await prismaClient_1.prisma.usuarioSegue.create({
            data: {
                usuario_seguidor_id: followerId,
                usuario_seguido_id: followedId
            }
        });
        return { created: true, follow };
    }
    /**
     * Unfollow a user
     */
    static async unfollowUsuario(followerId, followedId) {
        await prismaClient_1.prisma.usuarioSegue.deleteMany({
            where: {
                usuario_seguidor_id: followerId,
                usuario_seguido_id: followedId
            }
        });
        return { removed: true };
    }
    /**
     * Block a user
     */
    static async blockUsuario(blockerId, blockedId) {
        const block = await prismaClient_1.prisma.usuarioBloqueia.create({
            data: {
                usuario_bloqueador_id: blockerId,
                usuario_bloqueado_id: blockedId
            }
        });
        return { created: true, block };
    }
    /**
     * Unblock a user
     */
    static async unblockUsuario(blockerId, blockedId) {
        await prismaClient_1.prisma.usuarioBloqueia.deleteMany({
            where: {
                usuario_bloqueador_id: blockerId,
                usuario_bloqueado_id: blockedId
            }
        });
        return { removed: true };
    }
    /**
     * Mute a user
     */
    static async muteUsuario(muterId, mutedId) {
        const mute = await prismaClient_1.prisma.usuarioSilencia.create({
            data: {
                usuario_silenciador_id: muterId,
                usuario_silenciado_id: mutedId
            }
        });
        return { created: true, mute };
    }
    /**
     * Unmute a user
     */
    static async unmuteUsuario(muterId, mutedId) {
        await prismaClient_1.prisma.usuarioSilencia.deleteMany({
            where: {
                usuario_silenciador_id: muterId,
                usuario_silenciado_id: mutedId
            }
        });
        return { removed: true };
    }
    /**
     * Get all users (paginated)
     */
    static async getAllUsers(skip = 0, take = 50) {
        const usuarios = await prismaClient_1.prisma.usuario.findMany({
            where: {
                deleted_at: null
            },
            select: {
                id: true,
                username_slug: true,
                email: true,
                email_validado: true,
                bio: true,
                profile_image: true,
                created_at: true
            },
            skip,
            take,
            orderBy: {
                created_at: 'desc'
            }
        });
        return usuarios;
    }
    /**
     * Alias for getAllUsers
     */
    static async getUsuarios() {
        return UserService.getAllUsers();
    }
}
exports.UserService = UserService;
//# sourceMappingURL=userService.js.map