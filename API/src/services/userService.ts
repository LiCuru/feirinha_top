import { prisma } from '../prismaClient';
import { NotFoundError, ValidationError, EmailNotVerifiedError, ConflictError, UnauthorizedError } from '../middleware/errorHandler';
import * as bcrypt from 'bcrypt';
import { createPasswordResetToken as generateResetToken, verifyAndConsumeToken } from './passwordResetService';
import { SecureSessionService } from './sessionServiceSecure';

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

export interface UpdatePasswordData {
    senhaAtual: string;
    novaSenha: string;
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
                deleted_at: true
            }
        });

        if (!usuario) {
            throw new NotFoundError('Usuário');
        }

        return usuario;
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
        const hashedPassword = await bcrypt.hash(userData.senha, 10);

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
        const user = await prisma.usuario.findUnique({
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
            throw new NotFoundError('Usuário não encontrado');
        }

        // Verify current password
        const valid = await bcrypt.compare(passwordData.senhaAtual, user.usuario_passwords[0]?.senha_hash);

        if (!valid) {
            throw new ValidationError('Senha atual incorreta');
        }

        // Check if new password matches any recent passwords
        for (const oldPassword of user.usuario_passwords) {
            const matches = await bcrypt.compare(passwordData.novaSenha, oldPassword.senha_hash);
            if (matches) {
                throw new ValidationError('Esta senha já foi utilizada recentemente. Por favor, escolha uma senha diferente.');
            }
        }

        // Hash new password
        const hashedPassword = await bcrypt.hash(passwordData.novaSenha, 10);

        // Create new password record (maintains history)
        const newPasswordRecord = await prisma.usuarioPassword.create({
            data: {
                usuario_id: userId,
                senha_hash: hashedPassword
            }
        });

        // Update user to point to new password
        await prisma.usuario.update({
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
    static async verifyCredentials(email: string, senha: string) {
        const user = await prisma.usuario.findUnique({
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

        const password = await prisma.usuarioPassword.findUnique({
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
    static async requestPasswordReset(email: string) {
        const user = await prisma.usuario.findUnique({
            where: { email }
        });

        if (!user) {
            // Return success even if user not found (security best practice)
            return {
                message: 'Se o email existir, um link de recuperação será enviado'
            };
        }

        const token = await generateResetToken(user.id);

        // Send password reset email
        const frontendBaseUrl = (process.env.FRONTEND_BASE_URL || 'http://localhost:5173').replace(/\/$/, '');
        const resetUrl = `${frontendBaseUrl}/reset-password?token=${token}`;
        
        try {
            const { sendPasswordResetEmail } = await import('./emailService');
            await sendPasswordResetEmail(email, resetUrl);
            console.log(`✅ Password reset email sent to ${email}`);
        } catch (error) {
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
    static async resetPassword(userId: string, newPassword: string) {
        const user = await prisma.usuario.findUnique({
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
            throw new NotFoundError('Usuário não encontrado');
        }

        // Check if new password matches any recent passwords
        for (const oldPassword of user.usuario_passwords) {
            const matches = await bcrypt.compare(newPassword, oldPassword.senha_hash);
            if (matches) {
                throw new ValidationError('Esta senha já foi utilizada recentemente. Por favor, escolha uma senha diferente.');
            }
        }

        // Hash new password
        const hashedPassword = await bcrypt.hash(newPassword, 10);

        // Create new password record (maintains history)
        const newPasswordRecord = await prisma.usuarioPassword.create({
            data: {
                usuario_id: userId,
                senha_hash: hashedPassword
            }
        });

        // Update user to point to new password
        await prisma.usuario.update({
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
    static async login(email: string, senha: string, deviceInfo?: any) {
        const user = await prisma.usuario.findUnique({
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
            throw new UnauthorizedError('Credenciais inválidas.');
        }

        const password = await prisma.usuarioPassword.findUnique({
            where: { id: user.password_id }
        });

        if (!password) {
            throw new UnauthorizedError('Credenciais inválidas.');
        }

        // Check if user is deleted (soft delete)
        if (user.deleted_at) {
            throw new UnauthorizedError('Conta desativada ou deletada.');
        }

        const valid = await bcrypt.compare(senha, password.senha_hash);

        if (!valid) {
            throw new UnauthorizedError('Credenciais inválidas.');
        }

        // Check if email is verified
        if (!user.email_validado) {
            throw new EmailNotVerifiedError();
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
        const { sessionToken } = await SecureSessionService.createSession(user.id, deviceInfo);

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
        return UserService.updatePassword(userId, passwordData);
    }

    /**
     * Generate password reset token
     */
    static async generatePasswordResetToken(email: string) {
        return UserService.requestPasswordReset(email);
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
