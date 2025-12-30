"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.UserService = void 0;
const bcrypt_1 = __importDefault(require("bcrypt"));
const client_1 = require("@prisma/client");
const prismaClient_1 = require("../prismaClient");
const sessionServiceSecure_1 = require("./sessionServiceSecure");
const passwordHistoryService_1 = require("./passwordHistoryService");
const validation_1 = require("../middleware/validation");
const passwordReset_1 = require("../utils/passwordReset");
const emailService_1 = require("./emailService");
const errorHandler_1 = require("../utils/errorHandler");
class UserService {
    static async ensureActiveUser(userId) {
        const user = await prismaClient_1.prisma.usuario.findUnique({
            where: { id: userId },
            select: {
                id: true,
                deleted_at: true,
                banned: true
            }
        });
        if (!user || user.deleted_at) {
            throw new errorHandler_1.NotFoundError('Usuário');
        }
        if (user.banned) {
            throw new errorHandler_1.UnauthorizedError('Este usuário foi banido por não cumprir os termos de uso do aplicativo.');
        }
        return user;
    }
    // Create a new user with hashed password
    static async createUser(userData) {
        const { nome, email, senha, whatsapp, website, social_profile_1, social_profile_2, social_profile_3, social_profile_4, cep } = userData;
        // Sanitize inputs
        const sanitizedNome = (0, validation_1.sanitizeString)(nome);
        const sanitizedEmail = (0, validation_1.sanitizeEmail)(email);
        const sanitizedWhatsapp = whatsapp ? (0, validation_1.sanitizeString)(whatsapp) : null;
        const sanitizedWebsite = website ? (0, validation_1.sanitizeString)(website) : null;
        const sanitizedSocial1 = social_profile_1 ? (0, validation_1.sanitizeString)(social_profile_1) : null;
        const sanitizedSocial2 = social_profile_2 ? (0, validation_1.sanitizeString)(social_profile_2) : null;
        const sanitizedSocial3 = social_profile_3 ? (0, validation_1.sanitizeString)(social_profile_3) : null;
        const sanitizedSocial4 = social_profile_4 ? (0, validation_1.sanitizeString)(social_profile_4) : null;
        // Validate inputs
        if (sanitizedNome.length < 2 || sanitizedNome.length > 100) {
            throw new errorHandler_1.ValidationError('Nome deve ter entre 2 e 100 caracteres');
        }
        if (sanitizedWhatsapp && sanitizedWhatsapp.length > 20) {
            throw new errorHandler_1.ValidationError('WhatsApp deve ter no máximo 20 caracteres');
        }
        if (sanitizedWebsite && sanitizedWebsite.length > 255) {
            throw new errorHandler_1.ValidationError('Website deve ter no máximo 255 caracteres');
        }
        if (sanitizedSocial1 && sanitizedSocial1.length > 255) {
            throw new errorHandler_1.ValidationError('Social profile 1 deve ter no máximo 255 caracteres');
        }
        if (sanitizedSocial2 && sanitizedSocial2.length > 255) {
            throw new errorHandler_1.ValidationError('Social profile 2 deve ter no máximo 255 caracteres');
        }
        if (sanitizedSocial3 && sanitizedSocial3.length > 255) {
            throw new errorHandler_1.ValidationError('Social profile 3 deve ter no máximo 255 caracteres');
        }
        if (sanitizedSocial4 && sanitizedSocial4.length > 255) {
            throw new errorHandler_1.ValidationError('Social profile 4 deve ter no máximo 255 caracteres');
        }
        const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
        if (!emailRegex.test(sanitizedEmail)) {
            throw new errorHandler_1.ValidationError('Formato de email inválido');
        }
        if (senha.length < 8) {
            throw new errorHandler_1.ValidationError('Senha deve ter pelo menos 8 caracteres');
        }
        // Check for strong password
        const strongPasswordRegex = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[@$!%*?&])[A-Za-z\d@$!%*?&]+$/;
        if (!strongPasswordRegex.test(senha)) {
            throw new errorHandler_1.ValidationError('Senha deve conter pelo menos: 1 minúscula, 1 maiúscula, 1 número e 1 caractere especial');
        }
        // Hash password
        const hashedPassword = await bcrypt_1.default.hash(senha, 12);
        // Explicit duplicate email check
        const existingUser = await prismaClient_1.prisma.usuario.findUnique({
            where: { email: sanitizedEmail }
        });
        if (existingUser) {
            throw new errorHandler_1.ConflictError('Email já está em uso.');
        }
        // Create user
        const novoUsuario = await prismaClient_1.prisma.usuario.create({
            data: {
                email: sanitizedEmail,
                senha: hashedPassword,
                whatsapp: sanitizedWhatsapp,
                website: sanitizedWebsite,
                social_profile_1: sanitizedSocial1,
                social_profile_2: sanitizedSocial2,
                social_profile_3: sanitizedSocial3,
                social_profile_4: sanitizedSocial4
            }
        });
        // Create user name entry in temporal table
        await prismaClient_1.prisma.usuarioNome.create({
            data: {
                usuario_id: novoUsuario.id,
                nome: sanitizedNome
            }
        });
        // Initialize password history with the first password
        await passwordHistoryService_1.PasswordHistoryService.initializeForUser(novoUsuario.id, hashedPassword);
        // Return user without password but with name
        const { senha: _, ...usuarioResponse } = novoUsuario;
        return {
            ...usuarioResponse,
            nome: sanitizedNome,
            cep // Return CEP for further processing in controller if needed
        };
    }
    // Register a new user and automatically create session
    static async registerUser(userData) {
        const user = await this.createUser(userData);
        // Create session for the new user
        const { sessionToken } = await sessionServiceSecure_1.SecureSessionService.createSession(user.id);
        return {
            user,
            sessionToken
        };
    }
    // Change user password (requires current password verification)
    static async changePassword(userId, passwordData) {
        const { senhaAtual, novaSenha } = passwordData;
        // Get current user
        const user = await prismaClient_1.prisma.usuario.findUnique({
            where: { id: userId }
        });
        if (!user) {
            throw new errorHandler_1.NotFoundError('Usuário');
        }
        // Verify current password
        const isCurrentPasswordValid = await bcrypt_1.default.compare(senhaAtual, user.senha);
        if (!isCurrentPasswordValid) {
            throw new errorHandler_1.ValidationError('Senha atual incorreta');
        }
        // Validate new password
        if (novaSenha.length < 8) {
            throw new errorHandler_1.ValidationError('Nova senha deve ter pelo menos 8 caracteres');
        }
        const strongPasswordRegex = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[@$!%*?&])[A-Za-z\d@$!%*?&]+$/;
        if (!strongPasswordRegex.test(novaSenha)) {
            throw new errorHandler_1.ValidationError('Nova senha deve conter pelo menos: 1 minúscula, 1 maiúscula, 1 número e 1 caractere especial');
        }
        // Check if new password is different from current
        const isSamePassword = await bcrypt_1.default.compare(novaSenha, user.senha);
        if (isSamePassword) {
            throw new errorHandler_1.ValidationError('A nova senha deve ser diferente da senha atual');
        }
        // Check if password was used before (prevent password reuse)
        const isReused = await passwordHistoryService_1.PasswordHistoryService.isPasswordReused(userId, novaSenha);
        if (isReused) {
            throw new errorHandler_1.ValidationError('Esta senha já foi utilizada anteriormente. Por favor, escolha uma senha diferente.');
        }
        // Hash new password
        const hashedNewPassword = await bcrypt_1.default.hash(novaSenha, 12);
        // Update password
        await prismaClient_1.prisma.usuario.update({
            where: { id: userId },
            data: { senha: hashedNewPassword }
        });
        // Store new password in history
        await passwordHistoryService_1.PasswordHistoryService.addToHistory(userId, hashedNewPassword);
        // Optionally, invalidate all sessions except current one
        // This forces user to re-login on other devices
        await sessionServiceSecure_1.SecureSessionService.deleteAllUserSessions(userId);
        return { message: 'Senha alterada com sucesso' };
    }
    // Generate password reset token (for future implementation)
    static async generatePasswordResetToken(email) {
        const sanitizedEmail = (0, validation_1.sanitizeEmail)(email);
        const user = await prismaClient_1.prisma.usuario.findUnique({
            where: { email: sanitizedEmail }
        });
        if (!user) {
            // Don't reveal if email exists or not for security
            return { message: 'Se o email existir, você receberá instruções de recuperação' };
        }
        // Generate stateless HMAC reset token and email it
        const token = await (0, passwordReset_1.createPasswordResetToken)(user.id);
        // Prefer FRONTEND_BASE_URL (as configured in docker.env); fallback to legacy FRONTEND_URL or localhost
        const baseUrlRaw = process.env.FRONTEND_BASE_URL || process.env.FRONTEND_URL || 'http://localhost:5173';
        const baseUrl = baseUrlRaw.replace(/\/$/, ''); // remove trailing slash to avoid double slashes
        const resetUrl = `${baseUrl}/reset-password?token=${encodeURIComponent(token)}`;
        try {
            await (0, emailService_1.sendPasswordResetEmail)(sanitizedEmail, resetUrl);
        }
        catch (e) {
            console.warn('[email] Failed to send password reset email, but token generated.', e);
        }
        return { message: 'Se o email existir, você receberá instruções de recuperação' };
    }
    // Verify user credentials (used by login)
    static async verifyCredentials(email, senha) {
        const sanitizedEmail = (0, validation_1.sanitizeEmail)(email);
        const user = await prismaClient_1.prisma.usuario.findUnique({
            where: { email: sanitizedEmail }
        });
        if (!user) {
            throw new Error('Credenciais inválidas');
        }
        const isPasswordValid = await bcrypt_1.default.compare(senha, user.senha);
        if (!isPasswordValid) {
            throw new Error('Credenciais inválidas');
        }
        // Return user without password
        const { senha: _, ...userResponse } = user;
        return userResponse;
    }
    // Get user profile
    static async getUserProfile(userId) {
        const user = await prismaClient_1.prisma.usuario.findUnique({
            where: { id: userId },
            include: {
                nomes: {
                    orderBy: {
                        timestamp: 'desc'
                    },
                    take: 1
                }
            }
        });
        if (!user) {
            throw new errorHandler_1.NotFoundError('Usuário');
        }
        // Transform to include current name
        return {
            email: user.email,
            nome: user.nomes[0]?.nome || 'Nome não encontrado',
            whatsapp: user.whatsapp,
            website: user.website,
            social_profile_1: user.social_profile_1,
            social_profile_2: user.social_profile_2,
            social_profile_3: user.social_profile_3,
            social_profile_4: user.social_profile_4,
        };
    }
    // Get all users (exclude deleted and banned)
    static async getAllUsers() {
        const usuarios = await prismaClient_1.prisma.usuario.findMany({
            where: {
                deleted_at: null,
                banned: false
            },
            include: {
                nomes: {
                    orderBy: {
                        timestamp: 'desc'
                    },
                    take: 1
                }
            }
        });
        // Transform data to include the latest name and social media fields
        return usuarios.map(usuario => ({
            username_slug: usuario.username_slug,
            nome: usuario.nomes[0]?.nome || 'Nome não encontrado',
            whatsapp: usuario.whatsapp,
            website: usuario.website,
            social_profile_1: usuario.social_profile_1,
            social_profile_2: usuario.social_profile_2,
            social_profile_3: usuario.social_profile_3,
            social_profile_4: usuario.social_profile_4
        }));
    }
    // Get user by ID
    static async getUserById(id) {
        const usuario = await prismaClient_1.prisma.usuario.findFirst({
            where: { id },
            include: {
                nomes: {
                    orderBy: {
                        timestamp: 'desc'
                    },
                    take: 1
                }
            }
        });
        if (!usuario) {
            throw new errorHandler_1.NotFoundError('Usuário');
        }
        // Check if user is deleted
        if (usuario.deleted_at) {
            throw new errorHandler_1.NotFoundError('Usuário');
        }
        // Check if user is banned
        if (usuario.banned) {
            throw new Error('Este usuário foi banido por não cumprir os termos de uso do aplicativo.');
        }
        // Transform data to include the latest name
        return {
            id: usuario.id,
            email: usuario.email,
            nome: usuario.nomes[0]?.nome || 'Nome não encontrado',
            username_slug: usuario.username_slug,
            whatsapp: usuario.whatsapp,
            website: usuario.website,
            social_profile_1: usuario.social_profile_1,
            social_profile_2: usuario.social_profile_2,
            social_profile_3: usuario.social_profile_3,
            social_profile_4: usuario.social_profile_4
        };
    }
    // Get user by username_slug
    static async getUserByUsernameSlug(username_slug) {
        const usuario = await prismaClient_1.prisma.usuario.findFirst({
            where: { username_slug },
            include: {
                nomes: {
                    orderBy: {
                        timestamp: 'desc'
                    },
                    take: 1
                }
            }
        });
        if (!usuario) {
            throw new errorHandler_1.NotFoundError('Usuário');
        }
        // Check if user is deleted
        if (usuario.deleted_at) {
            throw new errorHandler_1.NotFoundError('Usuário');
        }
        // Check if user is banned
        if (usuario.banned) {
            throw new Error('Este usuário foi banido por não cumprir os termos de uso do aplicativo.');
        }
        // Transform data to include the latest name
        return {
            id: usuario.id,
            email: usuario.email,
            nome: usuario.nomes[0]?.nome || 'Nome não encontrado',
            username_slug: usuario.username_slug,
            whatsapp: usuario.whatsapp,
            website: usuario.website,
            social_profile_1: usuario.social_profile_1,
            social_profile_2: usuario.social_profile_2,
            social_profile_3: usuario.social_profile_3,
            social_profile_4: usuario.social_profile_4
        };
    }
    // Update user
    static async updateUser(id, updateData) {
        const { nome, email, senha, whatsapp, website, social_profile_1, social_profile_2, social_profile_3, social_profile_4 } = updateData;
        const updates = {};
        let emailChanged = false;
        let newEmail = '';
        // Sanitize and validate nome
        if (nome !== undefined) {
            const sanitizedNome = (0, validation_1.sanitizeString)(nome);
            if (sanitizedNome.length < 2 || sanitizedNome.length > 100) {
                throw new errorHandler_1.ValidationError('Nome deve ter entre 2 e 100 caracteres');
            }
            updates.nome = sanitizedNome;
        }
        // Sanitize and validate email
        if (email !== undefined) {
            const sanitizedEmail = (0, validation_1.sanitizeEmail)(email);
            const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
            if (!emailRegex.test(sanitizedEmail)) {
                throw new errorHandler_1.ValidationError('Formato de email inválido');
            }
            // Check duplicate email
            const existing = await prismaClient_1.prisma.usuario.findUnique({ where: { email: sanitizedEmail } });
            if (existing && existing.id !== id) {
                throw new errorHandler_1.ConflictError('Email já está em uso.');
            }
            // Check if email is actually changing
            const currentUser = await prismaClient_1.prisma.usuario.findUnique({ where: { id } });
            if (currentUser && currentUser.email !== sanitizedEmail) {
                emailChanged = true;
                newEmail = sanitizedEmail;
                updates.email = sanitizedEmail;
                updates.email_validado = false; // Mark email as unverified
            }
        }
        // Validate and hash password
        if (senha !== undefined) {
            if (senha.length < 8) {
                throw new errorHandler_1.ValidationError('Senha deve ter pelo menos 8 caracteres');
            }
            updates.senha = await bcrypt_1.default.hash(senha, 12);
        }
        // Sanitize contact and social fields
        if (whatsapp !== undefined) {
            const sanitizedWhatsapp = (0, validation_1.sanitizeString)(whatsapp);
            if (sanitizedWhatsapp.length > 20) {
                throw new errorHandler_1.ValidationError('WhatsApp deve ter no máximo 20 caracteres');
            }
            updates.whatsapp = sanitizedWhatsapp || null;
        }
        if (website !== undefined) {
            const sanitizedWebsite = (0, validation_1.sanitizeString)(website);
            if (sanitizedWebsite.length > 255) {
                throw new errorHandler_1.ValidationError('Website deve ter no máximo 255 caracteres');
            }
            updates.website = sanitizedWebsite || null;
        }
        if (social_profile_1 !== undefined) {
            const sanitizedSocial1 = (0, validation_1.sanitizeString)(social_profile_1);
            if (sanitizedSocial1.length > 255) {
                throw new errorHandler_1.ValidationError('Social profile 1 deve ter no máximo 255 caracteres');
            }
            updates.social_profile_1 = sanitizedSocial1 || null;
        }
        if (social_profile_2 !== undefined) {
            const sanitizedSocial2 = (0, validation_1.sanitizeString)(social_profile_2);
            if (sanitizedSocial2.length > 255) {
                throw new errorHandler_1.ValidationError('Social profile 2 deve ter no máximo 255 caracteres');
            }
            updates.social_profile_2 = sanitizedSocial2 || null;
        }
        if (social_profile_3 !== undefined) {
            const sanitizedSocial3 = (0, validation_1.sanitizeString)(social_profile_3);
            if (sanitizedSocial3.length > 255) {
                throw new errorHandler_1.ValidationError('Social profile 3 deve ter no máximo 255 caracteres');
            }
            updates.social_profile_3 = sanitizedSocial3 || null;
        }
        if (social_profile_4 !== undefined) {
            const sanitizedSocial4 = (0, validation_1.sanitizeString)(social_profile_4);
            if (sanitizedSocial4.length > 255) {
                throw new errorHandler_1.ValidationError('Social profile 4 deve ter no máximo 255 caracteres');
            }
            updates.social_profile_4 = sanitizedSocial4 || null;
        }
        // Check if there's anything to update
        if (Object.keys(updates).length === 0) {
            throw new errorHandler_1.ValidationError('Nenhum campo válido para atualizar', [
                'Forneça pelo menos um campo válido: nome, email, senha, whatsapp, website ou social profiles'
            ]);
        }
        // Check if user exists
        const existingUser = await prismaClient_1.prisma.usuario.findUnique({ where: { id } });
        if (!existingUser) {
            throw new errorHandler_1.NotFoundError('Usuario');
        }
        // Handle name update separately
        let nameUpdated = false;
        if (updates.nome) {
            await prismaClient_1.prisma.usuarioNome.create({
                data: {
                    usuario_id: id,
                    nome: updates.nome
                }
            });
            delete updates.nome;
            nameUpdated = true;
        }
        // Execute update
        let usuarioAtualizado;
        if (Object.keys(updates).length > 0) {
            usuarioAtualizado = await prismaClient_1.prisma.usuario.update({
                where: { id },
                data: updates,
                include: {
                    nomes: {
                        orderBy: { timestamp: 'desc' },
                        take: 1
                    }
                }
            });
        }
        else {
            usuarioAtualizado = await prismaClient_1.prisma.usuario.findUnique({
                where: { id },
                include: {
                    nomes: {
                        orderBy: { timestamp: 'desc' },
                        take: 1
                    }
                }
            });
        }
        return {
            emailChanged,
            newEmail,
            user: {
                id: usuarioAtualizado.id,
                email: usuarioAtualizado.email,
                nome: usuarioAtualizado.nomes[0]?.nome || 'Nome não encontrado',
                email_validado: usuarioAtualizado.email_validado
            }
        };
    }
    // Soft delete user
    static async deleteUser(id) {
        const usuarioAtualizado = await prismaClient_1.prisma.usuario.update({
            where: { id },
            data: { deleted_at: new Date() },
            include: {
                nomes: {
                    orderBy: { timestamp: 'desc' },
                    take: 1
                }
            }
        });
        return {
            id: usuarioAtualizado.id,
            email: usuarioAtualizado.email,
            nome: usuarioAtualizado.nomes[0]?.nome || 'Nome não encontrado',
            deleted_at: usuarioAtualizado.deleted_at
        };
    }
    // Login user (verify credentials)
    static async login(email, senha, deviceInfo) {
        const sanitizedEmail = (0, validation_1.sanitizeEmail)(email);
        const user = await prismaClient_1.prisma.usuario.findUnique({
            where: { email: sanitizedEmail },
            include: {
                nomes: {
                    orderBy: { timestamp: 'desc' },
                    take: 1
                }
            }
        });
        if (!user) {
            throw new errorHandler_1.UnauthorizedError('Credenciais inválidas.');
        }
        // Check if user is deleted
        if (user.deleted_at) {
            throw new errorHandler_1.UnauthorizedError('Esta conta foi desativada.');
        }
        // Require verified email before allowing login
        if (!user.email_validado) {
            throw new errorHandler_1.EmailNotVerifiedError();
        }
        // Verify password
        const isPasswordValid = await bcrypt_1.default.compare(senha, user.senha);
        if (!isPasswordValid) {
            throw new errorHandler_1.UnauthorizedError('Credenciais inválidas.');
        }
        // Check if 2FA is enabled
        const twoFactorEnabled = user.two_factor_enabled || false;
        if (twoFactorEnabled) {
            // Return a special response indicating 2FA is required
            // Do NOT create a session yet
            return {
                requiresTwoFactor: true,
                email: user.email,
                user: {
                    nome: user.nomes[0]?.nome || 'Nome não encontrado',
                    email: user.email
                }
            };
        }
        // Create session (only if 2FA is not enabled)
        const { sessionToken } = await sessionServiceSecure_1.SecureSessionService.createSession(user.id, deviceInfo);
        return {
            requiresTwoFactor: false,
            sessionToken,
            user: {
                nome: user.nomes[0]?.nome || 'Nome não encontrado',
                email: user.email
            }
        };
    }
    // Complete login after 2FA verification
    static async completeTwoFactorLogin(email, method = 'totp') {
        const sanitizedEmail = (0, validation_1.sanitizeEmail)(email);
        const user = await prismaClient_1.prisma.usuario.findUnique({
            where: { email: sanitizedEmail },
            include: {
                nomes: {
                    orderBy: { timestamp: 'desc' },
                    take: 1
                }
            }
        });
        if (!user) {
            throw new errorHandler_1.NotFoundError('Usuário não encontrado');
        }
        // Create session with 2FA verified flag  
        const { sessionToken } = await sessionServiceSecure_1.SecureSessionService.createSession(user.id);
        return {
            sessionToken,
            user: {
                nome: user.nomes[0]?.nome || 'Nome não encontrado',
                email: user.email
            }
        };
    }
    // Verify email
    static async verifyEmail(userId) {
        // Set email_validado using raw SQL to avoid client type drift
        await prismaClient_1.prisma.$executeRawUnsafe('UPDATE "usuario" SET email_validado = TRUE WHERE id = $1', userId);
        const updated = await prismaClient_1.prisma.usuario.findUnique({
            where: { id: userId },
            include: {
                nomes: {
                    orderBy: { timestamp: 'desc' },
                    take: 1
                }
            }
        });
        if (!updated) {
            throw new errorHandler_1.NotFoundError('Usuário');
        }
        return {
            id: updated.id,
            email: updated.email,
            nome: updated.nomes[0]?.nome || 'Nome não encontrado'
        };
    }
    // Reset password with token
    static async resetPassword(userId, novaSenha) {
        // Validate new password
        if (novaSenha.length < 8) {
            throw new errorHandler_1.ValidationError('Nova senha deve ter pelo menos 8 caracteres');
        }
        const strongPasswordRegex = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[@$!%*?&])[A-Za-z\d@$!%*?&]+$/;
        if (!strongPasswordRegex.test(novaSenha)) {
            throw new errorHandler_1.ValidationError('Nova senha deve conter pelo menos: 1 minúscula, 1 maiúscula, 1 número e 1 caractere especial');
        }
        // Verify user exists
        const user = await prismaClient_1.prisma.usuario.findUnique({ where: { id: userId } });
        if (!user) {
            throw new errorHandler_1.NotFoundError('Usuário');
        }
        // Check if password was used before
        const isReused = await passwordHistoryService_1.PasswordHistoryService.isPasswordReused(userId, novaSenha);
        if (isReused) {
            throw new errorHandler_1.ValidationError('Esta senha já foi utilizada anteriormente. Por favor, escolha uma senha diferente.');
        }
        const hashedNewPassword = await bcrypt_1.default.hash(novaSenha, 12);
        await prismaClient_1.prisma.usuario.update({
            where: { id: userId },
            data: { senha: hashedNewPassword }
        });
        // Store new password in history
        await passwordHistoryService_1.PasswordHistoryService.addToHistory(userId, hashedNewPassword);
        // Invalidate all sessions for security
        await sessionServiceSecure_1.SecureSessionService.deleteAllUserSessions(userId);
        return { message: 'Senha redefinida com sucesso' };
    }
    static async followUser(followerId, targetId) {
        if (followerId === targetId) {
            throw new errorHandler_1.ValidationError('Não é possível seguir a si mesmo.');
        }
        await this.ensureActiveUser(followerId);
        await this.ensureActiveUser(targetId);
        const blockingEntry = await prismaClient_1.prisma.block.findFirst({
            where: {
                OR: [
                    { blocker_id: followerId, blocked_id: targetId },
                    { blocker_id: targetId, blocked_id: followerId }
                ]
            }
        });
        if (blockingEntry) {
            throw new errorHandler_1.ForbiddenError('Interação não permitida: existe um bloqueio entre os usuários.');
        }
        try {
            await prismaClient_1.prisma.follow.create({
                data: {
                    follower_id: followerId,
                    followed_id: targetId
                }
            });
            return { created: true };
        }
        catch (error) {
            if (error instanceof client_1.Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
                return { created: false };
            }
            throw error;
        }
    }
    static async unfollowUser(followerId, targetId) {
        if (followerId === targetId) {
            throw new errorHandler_1.ValidationError('Operação inválida.');
        }
        await this.ensureActiveUser(followerId);
        await this.ensureActiveUser(targetId);
        try {
            await prismaClient_1.prisma.follow.delete({
                where: {
                    follower_id_followed_id: {
                        follower_id: followerId,
                        followed_id: targetId
                    }
                }
            });
            return { removed: true };
        }
        catch (error) {
            if (error instanceof client_1.Prisma.PrismaClientKnownRequestError && error.code === 'P2025') {
                return { removed: false };
            }
            throw error;
        }
    }
    static async blockUser(blockerId, targetId) {
        if (blockerId === targetId) {
            throw new errorHandler_1.ValidationError('Não é possível bloquear a si mesmo.');
        }
        await this.ensureActiveUser(blockerId);
        await this.ensureActiveUser(targetId);
        let created = false;
        try {
            await prismaClient_1.prisma.block.create({
                data: {
                    blocker_id: blockerId,
                    blocked_id: targetId
                }
            });
            created = true;
        }
        catch (error) {
            if (!(error instanceof client_1.Prisma.PrismaClientKnownRequestError && error.code === 'P2002')) {
                throw error;
            }
        }
        await prismaClient_1.prisma.follow.deleteMany({
            where: {
                OR: [
                    { follower_id: blockerId, followed_id: targetId },
                    { follower_id: targetId, followed_id: blockerId }
                ]
            }
        });
        await prismaClient_1.prisma.mute.deleteMany({
            where: {
                OR: [
                    { muter_id: blockerId, muted_id: targetId },
                    { muter_id: targetId, muted_id: blockerId }
                ]
            }
        });
        return { created };
    }
    static async unblockUser(blockerId, targetId) {
        if (blockerId === targetId) {
            throw new errorHandler_1.ValidationError('Operação inválida.');
        }
        await this.ensureActiveUser(blockerId);
        await this.ensureActiveUser(targetId);
        try {
            await prismaClient_1.prisma.block.delete({
                where: {
                    blocker_id_blocked_id: {
                        blocker_id: blockerId,
                        blocked_id: targetId
                    }
                }
            });
            return { removed: true };
        }
        catch (error) {
            if (error instanceof client_1.Prisma.PrismaClientKnownRequestError && error.code === 'P2025') {
                return { removed: false };
            }
            throw error;
        }
    }
    static async muteUser(muterId, targetId) {
        if (muterId === targetId) {
            throw new errorHandler_1.ValidationError('Não é possível silenciar a si mesmo.');
        }
        await this.ensureActiveUser(muterId);
        await this.ensureActiveUser(targetId);
        const blockingEntry = await prismaClient_1.prisma.block.findFirst({
            where: {
                OR: [
                    { blocker_id: targetId, blocked_id: muterId },
                    { blocker_id: muterId, blocked_id: targetId }
                ]
            }
        });
        if (blockingEntry && blockingEntry.blocker_id === targetId) {
            throw new errorHandler_1.ForbiddenError('Não é possível silenciar um usuário que bloqueou você.');
        }
        try {
            await prismaClient_1.prisma.mute.create({
                data: {
                    muter_id: muterId,
                    muted_id: targetId
                }
            });
            return { created: true };
        }
        catch (error) {
            if (error instanceof client_1.Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
                return { created: false };
            }
            throw error;
        }
    }
    static async unmuteUser(muterId, targetId) {
        if (muterId === targetId) {
            throw new errorHandler_1.ValidationError('Operação inválida.');
        }
        await this.ensureActiveUser(muterId);
        await this.ensureActiveUser(targetId);
        try {
            await prismaClient_1.prisma.mute.delete({
                where: {
                    muter_id_muted_id: {
                        muter_id: muterId,
                        muted_id: targetId
                    }
                }
            });
            return { removed: true };
        }
        catch (error) {
            if (error instanceof client_1.Prisma.PrismaClientKnownRequestError && error.code === 'P2025') {
                return { removed: false };
            }
            throw error;
        }
    }
}
exports.UserService = UserService;
//# sourceMappingURL=userService.js.map