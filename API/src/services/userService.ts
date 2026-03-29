import crypto from 'crypto';
import { prisma } from '../prismaClient';
import { NotFoundError, ValidationError, EmailNotVerifiedError, ConflictError, UnauthorizedError } from '../middleware/errorHandler';
import { SecureSessionService, computeDeviceFingerprint } from './sessionServiceSecure';
import { PasswordService, UpdatePasswordData } from './passwordService';
import { LoginAttemptService } from './loginAttemptService';
import { DeviceDetailService, DeviceInfo } from './deviceDetailService';

export interface CreateUserData {
    email: string;
    senha: string;
    username_slug?: string;
    cpf?: string;
    whatsapp?: string;
    website?: string;
    social_profile_1?: string;
    social_profile_2?: string;
    social_profile_3?: string;
    social_profile_4?: string;
    bio?: string;
    profile_image?: string;
    telefone?: string;
    celular?: string;
    genero?: string;
    data_nascimento?: Date;
}

export interface UpdateUserData {
    username_slug?: string;
    cpf?: string;
    whatsapp?: string;
    website?: string;
    social_profile_1?: string;
    social_profile_2?: string;
    social_profile_3?: string;
    social_profile_4?: string;
    bio?: string;
    profile_image?: string;
    telefone?: string;
    celular?: string;
    genero?: string;
    data_nascimento?: Date;
}

export class UserService {
    
    /**
     * Get user by ID
     */
    static async getUsuarioById(id: string) {
        const usuario = await prisma.usuario.findUnique({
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
            throw new NotFoundError('Usuário');
        }

        // Extract the latest nome from the temporal table
        const { usuario_nomes, ...rest } = usuario;
        const nome = usuario_nomes[0]?.nome || null;

        return { ...rest, nome };
    }

    /**
     * Get user by username slug
     */
    static async getUserByUsernameSlug(slug: string) {
        const usuario = await prisma.usuario.findFirst({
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
            throw new NotFoundError('Usuário não encontrado');
        }

        return usuario;
    }

    /**
     * Create new user with password
     */
    static async createUser(userData: CreateUserData) {
        // Check if email already exists
        const existingUser = await prisma.usuario.findUnique({
            where: { email: userData.email }
        });

        if (existingUser) {
            throw new ConflictError('Email já está em uso.');
        }

        // Hash password
        const hashedPassword = await PasswordService.hashPassword(userData.senha);

        // Create user and password in transaction
        const user = await prisma.$transaction(async (tx) => {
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
                    senha_hash: hashedPassword,
                    created_by: newUser.id,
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
    static async createUsuario(userData: CreateUserData) {
        return UserService.createUser(userData);
    }

    /**
     * Update user data
     */
    static async updateUsuario(id: string, updateData: UpdateUserData) {
        const user = await prisma.usuario.update({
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
    static async updatePassword(userId: string, passwordData: UpdatePasswordData) {
        return PasswordService.updatePassword(userId, passwordData);
    }

    /**
     * Verify user credentials
     */
    static async verifyCredentials(email: string, senha: string) {
        return PasswordService.verifyCredentials(email, senha);
    }

    /**
     * Request password reset
     */
    static async requestPasswordReset(email: string) {
        return PasswordService.requestPasswordReset(email);
    }

    /**
     * Reset password with token
     */
    static async resetPassword(userId: string, newPassword: string) {
        return PasswordService.resetPassword(userId, newPassword);
    }

    /**
     * Login user with credentials
     * Records login attempts and links them to session details for audit trail
     */
    static async login(email: string, senha: string, deviceInfo?: DeviceInfo & { ip?: string }) {
        // Get or create device detail using the canonical fingerprint function so
        // the hash matches what createSession will store on the resulting session.
        let deviceDetailId: string | null = null;
        if (deviceInfo?.userAgent) {
            const fingerprintHash =
                computeDeviceFingerprint(deviceInfo) ??
                (deviceInfo.ip
                    ? crypto.createHash('sha256').update(`ip:${deviceInfo.ip}`).digest('hex')
                    : crypto.createHash('sha256').update('unknown-device').digest('hex'));
            const deviceDetail = await DeviceDetailService.findOrCreate(fingerprintHash, deviceInfo);
            deviceDetailId = deviceDetail.id;
        }

        const user = await prisma.usuario.findUnique({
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
            // Record the attempt even for unknown emails — essential for detecting
            // credential stuffing and email enumeration attacks.
            await LoginAttemptService.recordLoginAttempt({
                usuario_id: null,
                email,
                success: false,
                failure_reason: 'user_not_found',
                device_detail_id: deviceDetailId || undefined,
                logContext: { ipAddress: deviceInfo?.ip, deviceDetailId },
            });
            throw new UnauthorizedError('Credenciais inválidas.');
        }

        // Get the latest password by timestamp
        const password = await PasswordService.getLatestPassword(user.id);

        if (!password) {
            await LoginAttemptService.recordLoginAttempt({
                usuario_id: user.id,
                email,
                success: false,
                failure_reason: 'No password set',
                device_detail_id: deviceDetailId || undefined,
                logContext: { ipAddress: deviceInfo?.ip, deviceDetailId },
            });
            throw new UnauthorizedError('Credenciais inválidas.');
        }

        // Check if user is deleted (soft delete)
        if (user.deleted_at) {
            await LoginAttemptService.recordLoginAttempt({
                usuario_id: user.id,
                email,
                success: false,
                failure_reason: 'Account deleted',
                device_detail_id: deviceDetailId || undefined,
                logContext: { ipAddress: deviceInfo?.ip, deviceDetailId },
            });
            throw new UnauthorizedError('Conta desativada ou deletada.');
        }

        const valid = await PasswordService.verifyPassword(senha, password.senha_hash);

        if (!valid) {
            await LoginAttemptService.recordLoginAttempt({
                usuario_id: user.id,
                email,
                success: false,
                failure_reason: 'Invalid password',
                device_detail_id: deviceDetailId || undefined,
                logContext: { ipAddress: deviceInfo?.ip, deviceDetailId },
            });
            throw new UnauthorizedError('Credenciais inválidas.');
        }

        // Check if email is verified
        if (!user.email_validado) {
            await LoginAttemptService.recordLoginAttempt({
                usuario_id: user.id,
                email,
                success: false,
                failure_reason: 'Email not verified',
                device_detail_id: deviceDetailId || undefined,
                logContext: { ipAddress: deviceInfo?.ip, deviceDetailId },
            });
            throw new EmailNotVerifiedError();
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
        const loginAttempt = await LoginAttemptService.recordLoginAttempt({
            usuario_id: user.id,
            email,
            success: true,
            device_detail_id: deviceDetailId || undefined
        });

        if (!deviceInfo?.userAgent) {
            throw new Error('Device info with userAgent is required to create a session');
        }

        // Create session with audit trail
        const { sessionToken } = await SecureSessionService.createSession(
            user.id,
            deviceInfo,
            { loginAttemptId: loginAttempt.id }
        );

        return {
            requiresTwoFactor: false,
            requiresPasswordChange: password.is_one_time,
            sessionToken,
            deviceDetailId,
            user: {
                id: user.id,
                email: user.email,
                username_slug: user.username_slug,
                email_validado: user.email_validado
            }
        };
    }

    /**
     * Complete login after successful 2FA verification.
     * Creates a session using the same device info the user sent during verification.
     */
    static async completeTwoFactorLogin(
        email: string,
        deviceInfo?: (DeviceInfo & { ip?: string }) | null,
    ): Promise<{ sessionToken: string; user: { id: string; email: string; username_slug: string | null; email_validado: boolean } }> {
        const user = await prisma.usuario.findUnique({
            where: { email },
            select: {
                id: true,
                email: true,
                username_slug: true,
                email_validado: true,
            },
        });

        if (!user) {
            throw new NotFoundError('Usuário não encontrado');
        }

        const loginAttempt = await LoginAttemptService.recordLoginAttempt({
            usuario_id: user.id,
            email,
            success: true,
            device_detail_id: undefined,
        });

        const { sessionToken } = await SecureSessionService.createSession(
            user.id,
            deviceInfo ?? null,
            { loginAttemptId: loginAttempt.id },
        );

        return {
            sessionToken,
            user: {
                id: user.id,
                email: user.email,
                username_slug: user.username_slug,
                email_validado: user.email_validado,
            },
        };
    }

    /**
     * Get user profile by ID
     */
    static async getUserProfile(userId: string) {
        const user = await prisma.usuario.findUnique({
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
            throw new NotFoundError('Usuário não encontrado');
        }

        return user;
    }

    /**
     * Verify user email
     */
    static async verifyEmail(userId: string) {
        const user = await prisma.usuario.update({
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
    static async changePassword(userId: string, passwordData: { senhaAtual: string; novaSenha: string }) {
        return PasswordService.changePassword(userId, passwordData);
    }

    /**
     * Generate password reset token
     */
    static async generatePasswordResetToken(email: string) {
        return PasswordService.generatePasswordResetToken(email);
    }

    /**
     * Soft delete user
     */
    static async deleteUser(userId: string) {
        const user = await prisma.usuario.update({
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
        const usuarios = await prisma.usuario.findMany({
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
