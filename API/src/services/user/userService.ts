import crypto from 'crypto';
import { prisma } from '../../prismaClient';
import { NotFoundError, ValidationError, EmailNotVerifiedError, ConflictError, UnauthorizedError, TooManyRequestsError } from '../../middleware/errorHandler';
import { SecureSessionService, computeDeviceFingerprint } from '../auth/sessionServiceSecure';
import { PasswordService, UpdatePasswordData } from '../auth/passwordService';
import { LoginAttemptService } from '../auth/loginAttemptService';
import { DeviceDetailService, DeviceInfo } from '../security/deviceDetailService';
import { getTwoFactorEnabled, getTwoFactorRequired, getMobileEnabled, getMobileRequired, getEmailTwoFactorEnabled } from '../auth/twoFactorHistoryService';
import { ThreatDetectionService } from '../security/threatDetection/ThreatDetectionService';
import { userProfileSelect, toUserProfile } from './userProfileSelect';

export interface CreateUserData {
    email: string;
    senha: string;
    username_slug?: string;
    cpf?: string;
    website?: string;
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
    website?: string;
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
                website: true,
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
                website: true,
                // Drives whether logged-out visitors may view this storefront.
                perfil_publico: true,
                created_at: true,
                // Latest bio row (append-only history) for the public profile.
                usuario_bios: { orderBy: { created_at: 'desc' }, take: 1, select: { bio: true } },
            }
        });

        if (!usuario) {
            throw new NotFoundError('Usuário não encontrado');
        }

        const { usuario_bios, ...rest } = usuario;

        // Every grupo this person belongs to, shown on their public profile.
        //
        // NOTE — this publishes MEMBERSHIP. Until now the list was derived only
        // from their published, approved listings: that association was already
        // public (a live listing openly credits the grupo), so the profile
        // revealed nothing new, and someone who had merely joined a grupo was
        // not exposed. Sourcing it from the grant table instead means a person
        // who has never listed anything is now publicly linked to their grupos,
        // on an unauthenticated endpoint. Changed deliberately on request; see
        // the note in UserProfile.vue's template.
        //
        // Three sources, unioned:
        //   · active accepted grants  — the membership proper
        //   · grupos they created     — a creator holds the grupo without
        //                               necessarily carrying a grant row
        //   · their public listings   — kept so nothing that used to show
        //                               disappears
        //
        // The first two are GATED ON `perfil_publico`. Membership is otherwise
        // private (only fellow members read the roster), and this endpoint takes
        // no authentication — so a person who has not opted their profile public
        // must not have their affiliations readable by anyone with their slug.
        // The listings source stays ungated: an approved, live listing already
        // credits the grupo publicly, so it reveals nothing the marketplace
        // doesn't already show.
        const [acessos, criados, listagens] = await Promise.all([
            usuario.perfil_publico
                ? prisma.grupoUsuarioFuncionalidadeAcesso.findMany({
                    where: {
                        usuario_id: usuario.id,
                        // Pending invitations (accepted_at NULL) are not
                        // membership yet, and revoked grants are not membership
                        // any more.
                        accepted_at: { not: null },
                        deleted_at: null,
                    },
                    select: { grupo_id: true },
                    distinct: ['grupo_id'],
                })
                : Promise.resolve([] as { grupo_id: string }[]),
            usuario.perfil_publico
                ? prisma.grupo.findMany({
                    where: { created_by: usuario.id },
                    select: { id: true },
                })
                : Promise.resolve([] as { id: string }[]),
            prisma.produtoVenda.findMany({
                where: {
                    usuario_vendedor_id: usuario.id,
                    grupo_vendedor_id: { not: null },
                    ativo: true,
                    // Group listings only go live once approved — an unapproved
                    // one is not public, so it must not leak the association.
                    aprovado_em: { not: null },
                },
                select: { grupo_vendedor_id: true },
                distinct: ['grupo_vendedor_id'],
            }),
        ]);

        const grupoIds = [...new Set([
            ...acessos.map((a) => a.grupo_id),
            ...criados.map((g) => g.id),
            ...listagens.map((l) => l.grupo_vendedor_id),
        ].filter((id): id is string => !!id))];

        const grupos = grupoIds.length
            ? (await prisma.grupo.findMany({
                where: { id: { in: grupoIds } },
                select: {
                    id: true,
                    username_slug: true,
                    grupo_nomes: { orderBy: { created_at: 'desc' }, take: 1, select: { nome: true } },
                },
            })).map((g) => ({
                id: g.id,
                nome: g.grupo_nomes[0]?.nome ?? null,
                username_slug: g.username_slug,
            }))
            : [];

        // Contacts the person explicitly marked público — the identity header
        // on /u/<slug> renders them, mirroring GrupoService.getPublicBySlug.
        //
        // DOUBLE-GATED, and deliberately so: this endpoint takes no
        // authentication, and these are personal phone numbers and street
        // addresses. A contact leaves only when its owner flipped THAT contact
        // to público AND opted the whole profile public. Either switch off and
        // the arrays come back empty.
        const [whatsapps, redesSociais, enderecoEvents] = usuario.perfil_publico
            ? await Promise.all([
                prisma.usuarioWhatsapp.findMany({
                    where: { usuario_id: usuario.id, deleted_at: null, publico: true },
                    orderBy: { added_at: 'desc' },
                    select: { id: true, whatsapp_number: true },
                }),
                prisma.usuarioSocialProfile.findMany({
                    where: { usuario_id: usuario.id, deleted_at: null, publico: true },
                    orderBy: { added_at: 'desc' },
                    select: { id: true, social_profile: true },
                }),
                // Event-sourced: pull every link event and keep the latest per
                // endereco_id, exactly as listEnderecos does. Filtering on
                // `publico: true` in SQL would be wrong — it could surface an
                // address whose LATEST event is a DELETE (or a privado update)
                // just because an older público event still matches.
                prisma.usuarioEndereco.findMany({
                    where: { usuario_id: usuario.id },
                    orderBy: { timestamp: 'desc' },
                    include: { endereco: true },
                }),
            ])
            : [[], [], []] as const;

        const latestPorEndereco = new Map<string, typeof enderecoEvents[number]>();
        for (const ev of enderecoEvents) {
            if (!latestPorEndereco.has(ev.endereco_id)) latestPorEndereco.set(ev.endereco_id, ev);
        }
        const enderecos = Array.from(latestPorEndereco.values())
            .filter((ev) => ev.modification_type !== 'DELETE' && ev.publico)
            .map((ev) => ev.endereco);

        return {
            ...rest,
            bio: usuario_bios[0]?.bio ?? null,
            grupos,
            whatsapps,
            redes_sociais: redesSociais,
            enderecos,
        };
    }

    /** Owner-only: flip the public-storefront flag on the caller's own profile. */
    static async setPerfilPublico(userId: string, publico: boolean) {
        return prisma.usuario.update({
            where: { id: userId },
            data: { perfil_publico: publico },
            select: { id: true, username_slug: true, perfil_publico: true },
        });
    }

    /**
     * Create new user with password
     */
    static async createUser(userData: CreateUserData) {
        // Check if email already exists
        const existingUser = await prisma.usuario.findUnique({
            where: { email: userData.email }
        });

        if (existingUser && existingUser.email_validado) {
            throw new ConflictError('Email já está em uso.');
        }

        // Hash password
        const hashedPassword = await PasswordService.hashPassword(userData.senha);

        // E-mail cadastrado mas NUNCA verificado (link de 24 h perdido): quem
        // está se cadastrando de novo vai provar a posse do e-mail pelo novo
        // link, então a conta é dela — grava a senha nova (a antiga nunca foi
        // usável) e devolve o usuário para o controller reenviar a verificação.
        // Sem isso a pessoa fica presa: não loga (não verificado) e não
        // cadastra ("já está em uso").
        if (existingUser) {
            await prisma.usuarioPassword.create({
                data: { usuario_id: existingUser.id, senha_hash: hashedPassword, created_by: existingUser.id },
            });
            console.log(`[UserService] Recadastro de e-mail não verificado: ${existingUser.id}`);
            return {
                id: existingUser.id,
                email: existingUser.email,
                username_slug: existingUser.username_slug,
                email_validado: false,
                recadastro: true,
            };
        }

        // Create user and password in transaction
        const user = await prisma.$transaction(async (tx) => {
            // Create usuario
            const newUser = await tx.usuario.create({
                data: {
                    email: userData.email,
                    username_slug: userData.username_slug,
                    cpf: userData.cpf,
                    website: userData.website,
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
                website: true,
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
    /**
     * Usuário para REENVIO da verificação de e-mail: só existe se o e-mail
     * está cadastrado e ainda não verificado. null em qualquer outro caso —
     * o controller responde igual nos dois (não revela se o e-mail existe).
     */
    static async findUnverifiedByEmail(email: string): Promise<{ id: string; email: string } | null> {
        const u = await prisma.usuario.findUnique({ where: { email }, select: { id: true, email: true, email_validado: true, deleted_at: true } });
        if (!u || u.email_validado || u.deleted_at) return null;
        return { id: u.id, email: u.email };
    }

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

        // Check if access should be blocked before processing login
        const blockCheck = await ThreatDetectionService.shouldBlockAccess({
            email,
            deviceDetailId,
            ipAddress: deviceInfo?.ip,
        });

        if (blockCheck.blocked) {
            throw new UnauthorizedError(blockCheck.reason || 'Acesso bloqueado temporariamente.');
        }

        const user = await prisma.usuario.findUnique({
            where: { email },
            select: {
                id: true,
                email: true,
                username_slug: true,
                email_validado: true,
                deleted_at: true,
            }
        });

        if (!user) {
            // Record the attempt even for unknown emails — essential for detecting
            // credential stuffing and email enumeration attacks.
            const loginAttempt = await LoginAttemptService.recordLoginAttempt({
                usuario_id: null,
                email,
                success: false,
                failure_reason: 'user_not_found',
                device_detail_id: deviceDetailId || undefined,
                logContext: { ipAddress: deviceInfo?.ip, deviceDetailId },
            });

            // Run threat detection for unknown user attempts
            const threat = await ThreatDetectionService.detectThreats({
                email,
                deviceDetailId,
                ipAddress: deviceInfo?.ip,
                userAgent: deviceInfo?.userAgent,
                loginAttemptId: loginAttempt.id,
                isLoginSuccess: false,
            });

            if (threat.threatDetected) {
                await ThreatDetectionService.recordAndRespondToThreat(threat, {
                    email,
                    deviceDetailId,
                    ipAddress: deviceInfo?.ip,
                    loginAttemptId: loginAttempt.id,
                });
            }

            throw new UnauthorizedError('Credenciais inválidas.');
        }

        // Per-account throttling: refuse a locked account before verifying the
        // password, so the lockout cannot be used as a password oracle.
        const lockoutStatus = await LoginAttemptService.checkLockoutStatus(user.id);
        if (lockoutStatus.isLocked) {
            await LoginAttemptService.recordLoginAttempt({
                usuario_id: user.id,
                email,
                success: false,
                failure_reason: 'account_locked',
                device_detail_id: deviceDetailId || undefined,
                logContext: { ipAddress: deviceInfo?.ip, deviceDetailId },
            });
            throw new TooManyRequestsError(
                'Conta temporariamente bloqueada por excesso de tentativas. Tente novamente mais tarde.',
                LoginAttemptService.secondsUntil(lockoutStatus.lockoutUntil!),
            );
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
            const loginAttempt = await LoginAttemptService.recordLoginAttempt({
                usuario_id: user.id,
                email,
                success: false,
                failure_reason: 'Invalid password',
                device_detail_id: deviceDetailId || undefined,
                logContext: { ipAddress: deviceInfo?.ip, deviceDetailId },
            });

            // Run threat detection for failed login
            const threat = await ThreatDetectionService.detectThreats({
                usuarioId: user.id,
                email,
                deviceDetailId,
                ipAddress: deviceInfo?.ip,
                userAgent: deviceInfo?.userAgent,
                loginAttemptId: loginAttempt.id,
                isLoginSuccess: false,
            });

            if (threat.threatDetected) {
                await ThreatDetectionService.recordAndRespondToThreat(threat, {
                    usuarioId: user.id,
                    email,
                    deviceDetailId,
                    ipAddress: deviceInfo?.ip,
                    loginAttemptId: loginAttempt.id,
                });
            }

            // Per-account throttling: the counter binds to the user, so rotating
            // devices or IPs between attempts does not reset it.
            const lock = await LoginAttemptService.lockIfThresholdReached(user.id, deviceDetailId, {
                ipAddress: deviceInfo?.ip,
            });
            if (lock.locked) {
                throw new TooManyRequestsError(
                    `Muitas tentativas de login. Conta temporariamente bloqueada por ${LoginAttemptService.LOCKOUT_DURATION_MINUTES} minutos.`,
                    LoginAttemptService.secondsUntil(lock.lockedUntil!),
                );
            }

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

        // Fetch all 2FA flags in one round-trip.
        const [mobileEnabled, mobileRequired, emailEnabled] = await Promise.all([
            getMobileEnabled(user.id),
            getMobileRequired(user.id),
            getEmailTwoFactorEnabled(user.id),
        ]);

        // Mobile 2FA is required but NOT yet configured → force setup regardless of
        // whether email 2FA is active (email OTP must not be used to bypass the policy).
        if (mobileRequired && !mobileEnabled) {
            // Record the login as successful (password was correct), then signal the
            // frontend to force the user through mobile 2FA setup before granting access.
            const loginAttempt = await LoginAttemptService.recordLoginAttempt({
                usuario_id: user.id,
                email,
                success: true,
                device_detail_id: deviceDetailId || undefined
            });

            if (!deviceInfo?.userAgent) {
                throw new Error('Device info with userAgent is required to create a session');
            }

            const { sessionToken } = await SecureSessionService.createSession(
                user.id,
                deviceInfo,
                { loginAttemptId: loginAttempt.id }
            );

            return {
                requiresTwoFactor: false,
                requiresPasswordChange: password.is_one_time,
                requiresTwoFactorSetup: true,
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

        // If any 2FA method is enabled, require verification before granting access.
        if (mobileEnabled || emailEnabled) {
            const twoFactorMethods: ('mobile' | 'email')[] = [];
            if (mobileEnabled) twoFactorMethods.push('mobile');
            if (emailEnabled)  twoFactorMethods.push('email');
            return {
                requiresTwoFactor: true,
                email: user.email,
                userId: user.id,
                deviceDetailId,
                twoFactorMethods,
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

        // Run threat detection for successful login (check for takeover indicators, concurrent sessions, etc.)
        const threat = await ThreatDetectionService.detectThreats({
            usuarioId: user.id,
            email,
            deviceDetailId,
            ipAddress: deviceInfo?.ip,
            userAgent: deviceInfo?.userAgent,
            loginAttemptId: loginAttempt.id,
            isLoginSuccess: true,
        });

        if (threat.threatDetected) {
            await ThreatDetectionService.recordAndRespondToThreat(threat, {
                usuarioId: user.id,
                email,
                deviceDetailId,
                ipAddress: deviceInfo?.ip,
                loginAttemptId: loginAttempt.id,
            });
        }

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
    ): Promise<{
        sessionToken: string;
        userId: string;
        deviceDetailId: string | null;
        isAdmin: boolean;
        user: { id: string; email: string; username_slug: string | null; email_validado: boolean };
    }> {
        const user = await prisma.usuario.findUnique({
            where: { email },
            select: { id: true, email: true, username_slug: true, email_validado: true },
        });

        if (!user) throw new NotFoundError('Usuário não encontrado');

        const loginAttempt = await LoginAttemptService.recordLoginAttempt({
            usuario_id: user.id,
            email,
            success: true,
            device_detail_id: undefined,
        });

        const { sessionToken, deviceDetailId } = await SecureSessionService.createSession(
            user.id,
            deviceInfo ?? null,
            { loginAttemptId: loginAttempt.id },
        );

        // Run threat detection for 2FA-completed login
        const threat = await ThreatDetectionService.detectThreats({
            usuarioId: user.id,
            email,
            deviceDetailId,
            ipAddress: deviceInfo?.ip,
            userAgent: deviceInfo?.userAgent,
            loginAttemptId: loginAttempt.id,
            isLoginSuccess: true,
        });

        if (threat.threatDetected) {
            await ThreatDetectionService.recordAndRespondToThreat(threat, {
                usuarioId: user.id,
                email,
                deviceDetailId,
                ipAddress: deviceInfo?.ip,
                loginAttemptId: loginAttempt.id,
            });
        }

        // Resolve admin status
        let isAdmin = false;
        const [funcRow, acessoRow] = await Promise.all([
            prisma.funcionalidade.findUnique({ where: { funcionalidade: 'seguranca' } }),
            prisma.acesso.findUnique({ where: { acesso: 'gerenciar' } }),
        ]);
        if (funcRow && acessoRow) {
            const grant = await prisma.usuarioFuncionalidadeAcesso.findFirst({
                where: {
                    usuario_id:        user.id,
                    funcionalidade_id: funcRow.id,
                    acesso_id:         acessoRow.id,
                    deleted_at:        null,
                },
            });
            isAdmin = grant !== null;
        }

        return {
            sessionToken,
            userId:         user.id,
            deviceDetailId: deviceDetailId ?? null,
            isAdmin,
            user: {
                id:             user.id,
                email:          user.email,
                username_slug:  user.username_slug,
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
                website: true,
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

    /**
     * Public directory: users who opted into a public profile/storefront
     * (perfil_publico = true). Safe for unauthenticated consumption — only
     * the minimal profile shape (slug, display name, avatar, bio) leaves.
     * `q` narrows by username slug or display name (case-insensitive).
     */
    static async getPublicUsers(skip = 0, take = 50, q?: string) {
        const usuarios = await prisma.usuario.findMany({
            where: {
                deleted_at: null,
                perfil_publico: true,
                username_slug: { not: null },
                ...(q ? {
                    OR: [
                        { username_slug: { contains: q, mode: 'insensitive' as const } },
                        { usuario_nomes: { some: { nome: { contains: q, mode: 'insensitive' as const } } } },
                    ],
                } : {}),
            },
            select: {
                ...userProfileSelect,
                created_at: true,
                usuario_bios: { orderBy: { created_at: 'desc' as const }, take: 1, select: { bio: true } },
            },
            skip,
            take,
            orderBy: { created_at: 'desc' },
        });

        return usuarios.map(u => ({
            ...toUserProfile(u)!,
            bio: (u as any).usuario_bios?.[0]?.bio ?? null,
            created_at: u.created_at,
        }));
    }
}
