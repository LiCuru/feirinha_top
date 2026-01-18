import { prisma } from '../prismaClient';
import { NotFoundError, ValidationError } from '../utils/errorHandler';
import * as bcrypt from 'bcrypt';
import { generatePasswordResetToken as generateResetToken } from '../utils/passwordReset';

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
            throw new NotFoundError('Usuário não encontrado');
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
            throw new ValidationError('Email já está em uso');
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
    static async updatePassword(userId: string, passwordData: UpdatePasswordData) {
        const user = await prisma.usuario.findUnique({
            where: { id: userId },
            include: {
                password: true
            }
        });

        if (!user || !user.password) {
            throw new NotFoundError('Usuário não encontrado');
        }

        // Verify current password
        const valid = await bcrypt.compare(passwordData.senhaAtual, user.password.senha_hash);

        if (!valid) {
            throw new ValidationError('Senha atual incorreta');
        }

        // Hash new password
        const hashedPassword = await bcrypt.hash(passwordData.novaSenha, 10);

        // Update password
        await prisma.usuarioPassword.update({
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
    static async verifyCredentials(email: string, senha: string) {
        const user = await prisma.usuario.findUnique({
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
    static async resetPassword(token: string, newPassword: string) {
        const { verifyAndConsumeToken } = require('../utils/passwordReset');
        const result = await verifyAndConsumeToken(token);

        if (!result.valid || !result.userId) {
            throw new ValidationError('Token inválido ou expirado');
        }

        const user = await prisma.usuario.findUnique({
            where: { id: result.userId },
            include: { password: true }
        });

        if (!user || !user.password) {
            throw new NotFoundError('Usuário não encontrado');
        }

        // Hash new password
        const hashedPassword = await bcrypt.hash(newPassword, 10);

        // Update password
        await prisma.usuarioPassword.update({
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
    static async login(email: string, senha: string, deviceInfo?: any) {
        const user = await prisma.usuario.findUnique({
            where: { email },
            include: {
                password: true
            }
        });

        if (!user || !user.password) {
            throw new ValidationError('Credenciais inválidas');
        }

        const valid = await bcrypt.compare(senha, user.password.senha_hash);

        if (!valid) {
            throw new ValidationError('Credenciais inválidas');
        }

        // Check if 2FA is enabled
        const twoFactor = await prisma.twoFactorSecret.findUnique({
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
    static async getUserProfile(userId: string) {
        const user = await prisma.usuario.findUnique({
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
    static async followUsuario(followerId: string, followedId: string) {
        const follow = await prisma.usuarioSegue.create({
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
    static async unfollowUsuario(followerId: string, followedId: string) {
        await prisma.usuarioSegue.deleteMany({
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
    static async blockUsuario(blockerId: string, blockedId: string) {
        const block = await prisma.usuarioBloqueia.create({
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
    static async unblockUsuario(blockerId: string, blockedId: string) {
        await prisma.usuarioBloqueia.deleteMany({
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
    static async muteUsuario(muterId: string, mutedId: string) {
        const mute = await prisma.usuarioSilencia.create({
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
    static async unmuteUsuario(muterId: string, mutedId: string) {
        await prisma.usuarioSilencia.deleteMany({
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
        const usuarios = await prisma.usuario.findMany({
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
