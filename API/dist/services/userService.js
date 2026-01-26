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
const errorHandler_1 = require("../middleware/errorHandler");
const bcrypt = __importStar(require("bcrypt"));
const passwordResetService_1 = require("./passwordResetService");
const sessionServiceSecure_1 = require("./sessionServiceSecure");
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
                email_validado: true,
                whatsapp: true,
                website: true,
                social_profile_1: true,
                social_profile_2: true,
                social_profile_3: true,
                social_profile_4: true,
                created_at: true,
                deleted_at: true
            }
        });
        if (!usuario) {
            throw new errorHandler_1.NotFoundError('Usuário');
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
                email_validado: true,
                whatsapp: true,
                website: true,
                social_profile_1: true,
                social_profile_2: true,
                social_profile_3: true,
                social_profile_4: true,
                created_at: true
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
            throw new errorHandler_1.ConflictError('Email já está em uso.');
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
                ...updateData
            },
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
                usuario_passwords: {
                    orderBy: {
                        created_at: 'desc'
                    },
                    take: 5 // Check last 5 passwords
                }
            }
        });
        if (!user || !user.usuario_passwords[0]?.senha_hash) {
            throw new errorHandler_1.NotFoundError('Usuário não encontrado');
        }
        // Verify current password
        const valid = await bcrypt.compare(passwordData.senhaAtual, user.usuario_passwords[0]?.senha_hash);
        if (!valid) {
            throw new errorHandler_1.ValidationError('Senha atual incorreta');
        }
        // Check if new password matches any recent passwords
        for (const oldPassword of user.usuario_passwords) {
            const matches = await bcrypt.compare(passwordData.novaSenha, oldPassword.senha_hash);
            if (matches) {
                throw new errorHandler_1.ValidationError('Esta senha já foi utilizada recentemente. Por favor, escolha uma senha diferente.');
            }
        }
        // Hash new password
        const hashedPassword = await bcrypt.hash(passwordData.novaSenha, 10);
        // Create new password record (maintains history)
        const newPasswordRecord = await prismaClient_1.prisma.usuarioPassword.create({
            data: {
                usuario_id: userId,
                senha_hash: hashedPassword
            }
        });
        // Update user to point to new password
        await prismaClient_1.prisma.usuario.update({
            where: { id: userId },
            data: {
                password_id: newPasswordRecord.id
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
            select: {
                id: true,
                email: true,
                username_slug: true,
                email_validado: true,
                password_id: true
            }
        });
        if (!user || !user.password_id) {
            return null;
        }
        const password = await prismaClient_1.prisma.usuarioPassword.findUnique({
            where: { id: user.password_id }
        });
        if (!password) {
            return null;
        }
        const valid = await bcrypt.compare(senha, password.senha_hash);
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
        const token = await (0, passwordResetService_1.createPasswordResetToken)(user.id);
        // Send password reset email
        const frontendBaseUrl = (process.env.FRONTEND_BASE_URL || 'http://localhost:5173').replace(/\/$/, '');
        const resetUrl = `${frontendBaseUrl}/reset-password?token=${token}`;
        try {
            const { sendPasswordResetEmail } = await Promise.resolve().then(() => __importStar(require('./emailService')));
            await sendPasswordResetEmail(email, resetUrl);
            console.log(`✅ Password reset email sent to ${email}`);
        }
        catch (error) {
            console.error(`❌ Failed to send password reset email to ${email}:`, error);
            // Log the token in development mode even if email fails
            if (process.env.NODE_ENV === 'development') {
                console.log(`Password reset token for ${email}: ${token}`);
                console.log(`Reset URL: ${resetUrl}`);
            }
        }
        return {
            message: 'Se o email existir, um link de recuperação será enviado',
            ...(process.env.NODE_ENV === 'development' && { token })
        };
    }
    /**
     * Reset password with token
     */
    static async resetPassword(userId, newPassword) {
        const user = await prismaClient_1.prisma.usuario.findUnique({
            where: { id: userId },
            include: {
                usuario_passwords: {
                    orderBy: {
                        created_at: 'desc'
                    },
                    take: 5 // Check last 5 passwords
                }
            }
        });
        if (!user || !user.usuario_passwords[0]?.senha_hash) {
            throw new errorHandler_1.NotFoundError('Usuário não encontrado');
        }
        // Check if new password matches any recent passwords
        for (const oldPassword of user.usuario_passwords) {
            const matches = await bcrypt.compare(newPassword, oldPassword.senha_hash);
            if (matches) {
                throw new errorHandler_1.ValidationError('Esta senha já foi utilizada recentemente. Por favor, escolha uma senha diferente.');
            }
        }
        // Hash new password
        const hashedPassword = await bcrypt.hash(newPassword, 10);
        // Create new password record (maintains history)
        const newPasswordRecord = await prismaClient_1.prisma.usuarioPassword.create({
            data: {
                usuario_id: userId,
                senha_hash: hashedPassword
            }
        });
        // Update user to point to new password
        await prismaClient_1.prisma.usuario.update({
            where: { id: userId },
            data: {
                password_id: newPasswordRecord.id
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
            select: {
                id: true,
                email: true,
                username_slug: true,
                email_validado: true,
                deleted_at: true,
                two_factor_enabled: true,
                password_id: true
            }
        });
        if (!user || !user.password_id) {
            throw new errorHandler_1.UnauthorizedError('Credenciais inválidas.');
        }
        const password = await prismaClient_1.prisma.usuarioPassword.findUnique({
            where: { id: user.password_id }
        });
        if (!password) {
            throw new errorHandler_1.UnauthorizedError('Credenciais inválidas.');
        }
        // Check if user is deleted (soft delete)
        if (user.deleted_at) {
            throw new errorHandler_1.UnauthorizedError('Conta desativada ou deletada.');
        }
        const valid = await bcrypt.compare(senha, password.senha_hash);
        if (!valid) {
            throw new errorHandler_1.UnauthorizedError('Credenciais inválidas.');
        }
        // Check if email is verified
        if (!user.email_validado) {
            throw new errorHandler_1.EmailNotVerifiedError();
        }
        // Check if 2FA is enabled (stored in Usuario table)
        if (user.two_factor_enabled) {
            return {
                requiresTwoFactor: true,
                email: user.email,
                userId: user.id
            };
        }
        // Create session
        const { sessionToken } = await sessionServiceSecure_1.SecureSessionService.createSession(user.id, deviceInfo);
        return {
            requiresTwoFactor: false,
            sessionToken,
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
                email_validado: true,
                whatsapp: true,
                website: true,
                social_profile_1: true,
                social_profile_2: true,
                social_profile_3: true,
                social_profile_4: true,
                created_at: true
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