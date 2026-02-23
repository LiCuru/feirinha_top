"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.UserService = void 0;
const prismaClient_1 = require("../prismaClient");
const errorHandler_1 = require("../middleware/errorHandler");
const sessionServiceSecure_1 = require("./sessionServiceSecure");
const passwordService_1 = require("./passwordService");
const loginAttemptService_1 = require("./loginAttemptService");
const deviceDetailService_1 = require("./deviceDetailService");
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
                deleted_at: true,
                // Include the latest name from temporal table
                usuario_nomes: {
                    orderBy: { timestamp: 'desc' },
                    take: 1,
                    select: { nome: true }
                }
            }
        });
        if (!usuario) {
            throw new errorHandler_1.NotFoundError('Usuário');
        }
        // Extract the latest nome from the temporal table
        const { usuario_nomes, ...rest } = usuario;
        const nome = usuario_nomes[0]?.nome || null;
        return { ...rest, nome };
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
        const hashedPassword = await passwordService_1.PasswordService.hashPassword(userData.senha);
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
            // Create password record (linked via usuario_id, latest by timestamp is used)
            await tx.usuarioPassword.create({
                data: {
                    usuario_id: newUser.id,
                    senha_hash: hashedPassword
                }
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
        return passwordService_1.PasswordService.updatePassword(userId, passwordData);
    }
    /**
     * Verify user credentials
     */
    static async verifyCredentials(email, senha) {
        return passwordService_1.PasswordService.verifyCredentials(email, senha);
    }
    /**
     * Request password reset
     */
    static async requestPasswordReset(email) {
        return passwordService_1.PasswordService.requestPasswordReset(email);
    }
    /**
     * Reset password with token
     */
    static async resetPassword(userId, newPassword) {
        return passwordService_1.PasswordService.resetPassword(userId, newPassword);
    }
    /**
     * Login user with credentials
     * Records login attempts and links them to session details for audit trail
     */
    static async login(email, senha, deviceInfo) {
        // Get or create device detail for tracking
        let deviceDetailId = null;
        if (deviceInfo?.userAgent) {
            const deviceDetail = await deviceDetailService_1.DeviceDetailService.findOrCreateByHash(deviceInfo.fingerprint || 'unknown', {
                user_agent: deviceInfo.userAgent,
                device_type: deviceInfo.deviceType,
                screen_resolution: deviceInfo.screenResolution,
                screen_color_depth: deviceInfo.screenColorDepth,
                pixel_ratio: deviceInfo.pixelRatio,
                mac_address: deviceInfo.macAddress,
                installed_fonts_hash: deviceInfo.installedFontsHash,
                webgl_renderer: deviceInfo.webglRenderer
            });
            deviceDetailId = deviceDetail.id;
        }
        const user = await prismaClient_1.prisma.usuario.findUnique({
            where: { email },
            select: {
                id: true,
                email: true,
                username_slug: true,
                email_validado: true,
                deleted_at: true,
                two_factor_enabled: true
            }
        });
        if (!user) {
            // Can't record login attempt for unknown user due to foreign key constraint
            // Rate limiting at the IP/endpoint level handles brute force protection
            throw new errorHandler_1.UnauthorizedError('Credenciais inválidas.');
        }
        // Get the latest password by timestamp
        const password = await passwordService_1.PasswordService.getLatestPassword(user.id);
        if (!password) {
            await loginAttemptService_1.LoginAttemptService.recordLoginAttempt({
                usuario_id: user.id,
                email,
                success: false,
                failure_reason: 'No password set',
                device_detail_id: deviceDetailId || undefined
            });
            throw new errorHandler_1.UnauthorizedError('Credenciais inválidas.');
        }
        // Check if user is deleted (soft delete)
        if (user.deleted_at) {
            await loginAttemptService_1.LoginAttemptService.recordLoginAttempt({
                usuario_id: user.id,
                email,
                success: false,
                failure_reason: 'Account deleted',
                device_detail_id: deviceDetailId || undefined
            });
            throw new errorHandler_1.UnauthorizedError('Conta desativada ou deletada.');
        }
        const valid = await passwordService_1.PasswordService.verifyPassword(senha, password.senha_hash);
        if (!valid) {
            await loginAttemptService_1.LoginAttemptService.recordLoginAttempt({
                usuario_id: user.id,
                email,
                success: false,
                failure_reason: 'Invalid password',
                device_detail_id: deviceDetailId || undefined
            });
            throw new errorHandler_1.UnauthorizedError('Credenciais inválidas.');
        }
        // Check if email is verified
        if (!user.email_validado) {
            await loginAttemptService_1.LoginAttemptService.recordLoginAttempt({
                usuario_id: user.id,
                email,
                success: false,
                failure_reason: 'Email not verified',
                device_detail_id: deviceDetailId || undefined
            });
            throw new errorHandler_1.EmailNotVerifiedError();
        }
        // Check if 2FA is enabled (stored in Usuario table)
        if (user.two_factor_enabled) {
            // Don't record as successful yet - 2FA still required
            // Return device detail ID so it can be used in 2FA verification
            return {
                requiresTwoFactor: true,
                email: user.email,
                userId: user.id,
                deviceDetailId
            };
        }
        // Record successful login attempt
        const loginAttempt = await loginAttemptService_1.LoginAttemptService.recordLoginAttempt({
            usuario_id: user.id,
            email,
            success: true,
            device_detail_id: deviceDetailId || undefined
        });
        // Create session with audit trail
        const { sessionToken } = await sessionServiceSecure_1.SecureSessionService.createSession(user.id, deviceInfo, { loginAttemptId: loginAttempt.id });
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
        return passwordService_1.PasswordService.changePassword(userId, passwordData);
    }
    /**
     * Generate password reset token
     */
    static async generatePasswordResetToken(email) {
        return passwordService_1.PasswordService.generatePasswordResetToken(email);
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