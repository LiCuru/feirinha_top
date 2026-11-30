import { ContaAnteriorService } from './contaAnteriorService';
import { motivoParaTela } from '../security/motivoBloqueio';
import { GrupoMemberService } from '../grupo/grupoMemberService';
import { ContaExclusaoHistoricoService } from './contaExclusaoHistoricoService';
import { ContaExclusaoService } from './contaExclusaoService';
import crypto from 'crypto';
import { prisma } from '../../prismaClient';
import { AppError, NotFoundError, ValidationError, EmailNotVerifiedError, ConflictError, UnauthorizedError, TooManyRequestsError } from '../../middleware/errorHandler';
import { SecureSessionService, computeDeviceFingerprint } from '../auth/sessionServiceSecure';
import { PasswordService, UpdatePasswordData } from '../auth/passwordService';
import { LoginAttemptService } from '../auth/loginAttemptService';
import { DeviceDetailService, DeviceInfo } from '../security/deviceDetailService';
import { getTwoFactorEnabled, getTwoFactorRequired, getMobileEnabled, getMobileRequired, getEmailTwoFactorEnabled, metodosDeSegundoFator } from '../auth/twoFactorHistoryService';
import { TwoFactorPendingService } from '../auth/twoFactorPendingService';
import { ThreatDetectionService } from '../security/threatDetection/ThreatDetectionService';
import { SpacesService } from '../infra/spacesService';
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
    /**
     * Versão para a rota PÚBLICA GET /usuarios/:id (sem login): conta apagada
     * não existe; perfil privado devolve só o id e o @ — nome, site e datas
     * ficam para dentro, como em getUserByUsernameSlug.
     */
    static async getUsuarioPublicoById(id: string) {
        const u = await prisma.usuario.findUnique({ where: { id }, select: { perfil_publico: true, deleted_at: true, username_slug: true, banned: true } });
        // F9: conta suspensa pela moderação some como a apagada — nome e foto
        // podem ser de outra pessoa (identidade usada).
        if (!u || u.deleted_at || u.banned) throw new NotFoundError('Usuário');
        if (!u.perfil_publico) return { id, username_slug: u.username_slug, perfil_publico: false };
        const { deleted_at: _apagado, ...publico } = await this.getUsuarioById(id);
        return { ...publico, perfil_publico: true };
    }

    static async getUsuarioById(id: string) {
        const usuario = await prisma.usuario.findUnique({
            where: { id },
            select: {
                id: true,
                username_slug: true,
                // NÃO selecionar `email` aqui: esta consulta alimenta rotas
                // públicas (sem login), e e-mail é dado pessoal. Vazava o
                // e-mail de qualquer usuário — A1 no scan de segurança.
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
    /**
     * Every grupo each of these people belongs to, keyed by user id — the
     * affiliation list shown on a public profile (/u/<slug>) and, for the same
     * reason, on each card of the logged-out Usuários directory.
     *
     * NOTE — this publishes MEMBERSHIP. The list used to be derived only from
     * published, approved listings: that association was already public (a
     * live listing openly credits the grupo), so the profile revealed nothing
     * new, and someone who had merely joined a grupo was not exposed. Sourcing
     * it from the grant table instead means a person who has never listed
     * anything is now publicly linked to their grupos, on unauthenticated
     * endpoints. Changed deliberately on request; see the note in
     * UserProfile.vue's template.
     *
     * Three sources, unioned:
     *   · active accepted grants  — the membership proper
     *   · grupos they created     — a creator holds the grupo without
     *                               necessarily carrying a grant row
     *   · their public listings   — kept so nothing that used to show
     *                               disappears
     *
     * ALL THREE are gated on `perfil_mostra_grupos` (2026-10-31), the
     * person's own authorization to show their grupos (and the listings they
     * post through them) on the profile. Membership + created are ALSO gated
     * on `perfil_publico`: a private profile publishes no affiliation. The
     * listings source used to be ungated ("the listing already credits the
     * grupo") — circular: it was public only because the profile showed it,
     * and the person who typed a grupo listing never agreed to carry it on
     * their personal page.
     *
     * Batched (one round of queries for N people) so the directory doesn't
     * fan out into N×3 lookups.
     */
    static async gruposPublicosPorUsuario(
        usuarios: { id: string; perfil_publico: boolean; perfil_mostra_grupos: boolean }[],
    ): Promise<Map<string, { id: string; nome: string | null; username_slug: string | null }[]>> {
        const porUsuario = new Map<string, Set<string>>();
        for (const u of usuarios) porUsuario.set(u.id, new Set());
        if (usuarios.length === 0) return new Map();

        const autorizados = usuarios.filter((u) => u.perfil_mostra_grupos);
        const publicos = autorizados.filter((u) => u.perfil_publico).map((u) => u.id);
        const todos = autorizados.map((u) => u.id);
        if (todos.length === 0) return new Map(usuarios.map((u) => [u.id, []]));

        const [acessos, criados, listagens] = await Promise.all([
            publicos.length
                ? prisma.grupoUsuarioFuncionalidadeAcesso.findMany({
                    where: {
                        usuario_id: { in: publicos },
                        // Pending invitations (accepted_at NULL) are not
                        // membership yet, and revoked grants are not membership
                        // any more.
                        accepted_at: { not: null },
                        deleted_at: null,
                    },
                    select: { usuario_id: true, grupo_id: true },
                    distinct: ['usuario_id', 'grupo_id'],
                })
                : Promise.resolve([] as { usuario_id: string; grupo_id: string }[]),
            publicos.length
                ? prisma.grupo.findMany({
                    where: { created_by: { in: publicos } },
                    select: { id: true, created_by: true },
                })
                : Promise.resolve([] as { id: string; created_by: string | null }[]),
            prisma.produtoVenda.findMany({
                where: {
                    usuario_vendedor_id: { in: todos },
                    grupo_vendedor_id: { not: null },
                    ativo: true,
                    // Group listings only go live once approved — an unapproved
                    // one is not public, so it must not leak the association.
                    aprovado_em: { not: null },
                },
                select: { usuario_vendedor_id: true, grupo_vendedor_id: true },
                distinct: ['usuario_vendedor_id', 'grupo_vendedor_id'],
            }),
        ]);

        for (const a of acessos) porUsuario.get(a.usuario_id)?.add(a.grupo_id);
        for (const g of criados) if (g.created_by) porUsuario.get(g.created_by)?.add(g.id);
        for (const l of listagens) {
            if (l.usuario_vendedor_id && l.grupo_vendedor_id) porUsuario.get(l.usuario_vendedor_id)?.add(l.grupo_vendedor_id);
        }

        const grupoIds = [...new Set([...porUsuario.values()].flatMap((s) => [...s]))];
        const grupos = grupoIds.length
            ? await prisma.grupo.findMany({
                where: { id: { in: grupoIds } },
                select: {
                    id: true,
                    username_slug: true,
                    grupo_nomes: { orderBy: { created_at: 'desc' }, take: 1, select: { nome: true } },
                },
            })
            : [];
        const porId = new Map(grupos.map((g) => [g.id, {
            id: g.id,
            nome: g.grupo_nomes[0]?.nome ?? null,
            username_slug: g.username_slug,
        }]));

        const resultado = new Map<string, { id: string; nome: string | null; username_slug: string | null }[]>();
        for (const [usuarioId, ids] of porUsuario) {
            resultado.set(usuarioId, [...ids].map((id) => porId.get(id)).filter((g): g is NonNullable<typeof g> => !!g));
        }
        return resultado;
    }

    static async getUserByUsernameSlug(slug: string) {
        const usuario = await prisma.usuario.findFirst({
            where: { username_slug: slug },
            select: {
                id: true,
                username_slug: true,
                // NÃO selecionar `email`: rota pública (sem login) da vitrine.
                // E-mail é dado pessoal e vazava para qualquer visitante com o
                // slug — A1 no scan de segurança.
                email_validado: true,
                website: true,
                // F9: conta suspensa não tem página pública.
                banned: true,
                // Drives whether logged-out visitors may view this storefront.
                perfil_publico: true,
                // Autorização para listar grupos e anúncios feitos pelo grupo.
                perfil_mostra_grupos: true,
                created_at: true,
                // Latest bio row (append-only history) for the public profile.
                usuario_bios: { orderBy: { created_at: 'desc' }, take: 1, select: { bio: true } },
                // Nome + avatar em exibição — o cabeçalho de /u/<slug> antes
                // dependia do primeiro anúncio, e sumia sem anúncios.
                usuario_nomes: userProfileSelect.usuario_nomes,
                usuario_imagens: userProfileSelect.usuario_imagens,
            }
        });

        if (!usuario || usuario.banned) {
            throw new NotFoundError('Usuário não encontrado');
        }

        const { usuario_bios, usuario_nomes, usuario_imagens, banned: _suspenso, ...rest } = usuario;
        // Perfil privado: só o @ sai; nome e foto ficam para dentro.
        const identidade = usuario.perfil_publico
            ? toUserProfile({ ...usuario, usuario_nomes, usuario_imagens })
            : null;

        // Every grupo this person belongs to, shown on their public profile.
        // Sourcing rules (and why they publish membership) live on the helper.
        const grupos = (await UserService.gruposPublicosPorUsuario([usuario])).get(usuario.id) ?? [];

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
            // Perfil privado: site e bio também ficam para dentro (rota sem login).
            website: usuario.perfil_publico ? rest.website : null,
            nome: identidade?.nome ?? null,
            avatar_url: identidade?.avatar_url ?? null,
            bio: usuario.perfil_publico ? (usuario_bios[0]?.bio ?? null) : null,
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

    /** Owner-only (2026-10-31): autoriza (ou não) o perfil público a mostrar os
     *  grupos da pessoa e os anúncios que ela faz pelo grupo. */
    static async setPerfilMostraGrupos(userId: string, mostra: boolean) {
        return prisma.usuario.update({
            where: { id: userId },
            data: { perfil_mostra_grupos: mostra },
            select: { id: true, username_slug: true, perfil_mostra_grupos: true },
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
        // A senha nova NÃO substitui a anterior aqui: o link de verificação
        // sai amarrado a ESTA linha (senha_id) e só a senha de quem confirmar
        // o e-mail sobrevive (confirmarEmail). Quem recadastra o e-mail de
        // outra pessoa não herda a conta quando a dona clicar no link dela.
        if (existingUser) {
            const senhaNova = await prisma.usuarioPassword.create({
                data: { usuario_id: existingUser.id, senha_hash: hashedPassword, created_by: existingUser.id },
                select: { id: true },
            });
            console.log(`[UserService] Recadastro de e-mail não verificado: ${existingUser.id}`);
            return {
                id: existingUser.id,
                email: existingUser.email,
                username_slug: existingUser.username_slug,
                email_validado: false,
                recadastro: true,
                senha_id: senhaNova.id,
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
            const senha = await tx.usuarioPassword.create({
                data: {
                    usuario_id: newUser.id,
                    senha_hash: hashedPassword,
                    created_by: newUser.id,
                },
                select: { id: true },
            });

            return { ...newUser, senha_id: senha.id };
        });

        return {
            id: user.id,
            email: user.email,
            username_slug: user.username_slug,
            email_validado: user.email_validado,
            senha_id: user.senha_id as string | undefined,
        };
    }

    /** Linha de senha mais recente da conta (a que o link de verificação reenviado amarra). */
    static async senhaAtualId(userId: string): Promise<string | null> {
        const linha = await prisma.usuarioPassword.findFirst({
            where: { usuario_id: userId },
            orderBy: { created_at: 'desc' },
            select: { id: true },
        });
        return linha?.id ?? null;
    }

    /**
     * Confirma o e-mail a partir do link de verificação.
     *
     * Quem clica no link prova que lê a caixa de entrada, mas não que foi quem
     * fez o cadastro: qualquer pessoa pode cadastrar o e-mail de outra com a
     * própria senha e esperar a dona clicar. Por isso a confirmação também
     * exige prova da SENHA daquele cadastro — o cookie do navegador que
     * cadastrou (mesma pessoa, sem atrito) ou a senha digitada — e, ao
     * confirmar, só a senha provada fica; as outras da conta são apagadas.
     */
    static async confirmarEmail(
        userId: string,
        senhaId: string | null,
        prova: { senha?: string | null; mesmoNavegador: (senhaId: string) => boolean },
    ) {
        const selectUser = { id: true, email: true, username_slug: true, email_validado: true } as const;
        const user = await prisma.usuario.findUnique({ where: { id: userId }, select: { ...selectUser, deleted_at: true } });
        if (!user || user.deleted_at) throw new NotFoundError('Usuário');
        const publico = { id: user.id, email: user.email, username_slug: user.username_slug, email_validado: true };
        if (user.email_validado) return publico;

        const linha = senhaId
            ? await prisma.usuarioPassword.findFirst({ where: { id: senhaId, usuario_id: userId }, select: { id: true, senha_hash: true } })
            : await prisma.usuarioPassword.findFirst({ where: { usuario_id: userId }, orderBy: { created_at: 'desc' }, select: { id: true, senha_hash: true } });
        if (!linha) {
            // Link amarrado a uma senha que não existe mais (outro cadastro do
            // mesmo e-mail já foi confirmado ou a linha foi descartada).
            if (senhaId) throw new ValidationError('Este link de verificação foi substituído. Peça um link novo.');
            // Conta sem senha nenhuma: não há senha alheia para herdar.
            await prisma.usuario.update({ where: { id: userId }, data: { email_validado: true } });
            return publico;
        }

        if (!prova.mesmoNavegador(linha.id)) {
            if (!prova.senha) {
                throw new AppError(401, 'Digite a senha que você criou no cadastro para confirmar o e-mail.', 'SENHA_NECESSARIA');
            }
            if (!(await PasswordService.verifyPassword(prova.senha, linha.senha_hash))) {
                throw new AppError(401, 'Senha incorreta. Use a senha criada no cadastro que gerou este link.', 'SENHA_INCORRETA');
            }
        }

        await prisma.$transaction([
            prisma.usuarioPassword.deleteMany({ where: { usuario_id: userId, id: { not: linha.id } } }),
            prisma.usuario.update({ where: { id: userId }, data: { email_validado: true } }),
        ]);
        return publico;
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

    static async login(email: string, senha: string, deviceInfo?: DeviceInfo & { ip?: string; aparelhoToken?: string | null; porta?: number | null }) {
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
                banned: true,
            }
        });

        if (!user) {
            // Record the attempt even for unknown emails — essential for detecting
            // credential stuffing and email enumeration attacks.
            const loginAttempt = await LoginAttemptService.recordLoginAttempt({
                ip_address: deviceInfo?.ip ?? null,
                aparelho_token: deviceInfo?.aparelhoToken ?? null,
                porta_origem: deviceInfo?.porta ?? null,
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
        const lockoutStatus = await LoginAttemptService.checkLockoutStatus(user.id, deviceInfo?.aparelhoToken);
        if (lockoutStatus.isLocked) {
            await LoginAttemptService.recordLoginAttempt({
                ip_address: deviceInfo?.ip ?? null,
                aparelho_token: deviceInfo?.aparelhoToken ?? null,
                porta_origem: deviceInfo?.porta ?? null,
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
                ip_address: deviceInfo?.ip ?? null,
                aparelho_token: deviceInfo?.aparelhoToken ?? null,
                porta_origem: deviceInfo?.porta ?? null,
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
                ip_address: deviceInfo?.ip ?? null,
                aparelho_token: deviceInfo?.aparelhoToken ?? null,
                porta_origem: deviceInfo?.porta ?? null,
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
                ip_address: deviceInfo?.ip ?? null,
                aparelho_token: deviceInfo?.aparelhoToken ?? null,
                porta_origem: deviceInfo?.porta ?? null,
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
            }, deviceInfo?.aparelhoToken);
            if (lock.locked) {
                throw new TooManyRequestsError(
                    `Muitas tentativas de login. Conta temporariamente bloqueada por ${LoginAttemptService.LOCKOUT_DURATION_MINUTES} minutos.`,
                    LoginAttemptService.secondsUntil(lock.lockedUntil!),
                );
            }

            throw new UnauthorizedError('Credenciais inválidas.');
        }

        // Senha temporária (entregue por administradora) vencida não entra.
        if (PasswordService.senhaTemporariaExpirada(password)) {
            await LoginAttemptService.recordLoginAttempt({
                ip_address: deviceInfo?.ip ?? null,
                aparelho_token: deviceInfo?.aparelhoToken ?? null,
                porta_origem: deviceInfo?.porta ?? null,
                usuario_id: user.id,
                email,
                success: false,
                failure_reason: 'One-time password expired',
                device_detail_id: deviceDetailId || undefined,
                logContext: { ipAddress: deviceInfo?.ip, deviceDetailId },
            });
            throw new UnauthorizedError('Senha temporária expirada. Peça uma nova ou use "Esqueci minha senha".');
        }

        // Check if email is verified
        // Conta suspensa pela moderação não entra — mesmo com a senha certa. A
        // conferência vem DEPOIS da senha para a suspensão não denunciar a
        // existência da conta a quem só tem o e-mail. Sessões antigas já caem no
        // validateSession; aqui fecha a porta da frente.
        if (user.banned) {
            throw new UnauthorizedError('Conta suspensa pela moderação. Fale com o suporte.');
        }
        if (!user.email_validado) {
            await LoginAttemptService.recordLoginAttempt({
                ip_address: deviceInfo?.ip ?? null,
                aparelho_token: deviceInfo?.aparelhoToken ?? null,
                porta_origem: deviceInfo?.porta ?? null,
                usuario_id: user.id,
                email,
                success: false,
                failure_reason: 'Email not verified',
                device_detail_id: deviceDetailId || undefined,
                logContext: { ipAddress: deviceInfo?.ip, deviceDetailId },
            });
            throw new EmailNotVerifiedError();
        }

        return this.concluirLogin(user, email, deviceInfo, deviceDetailId, password.is_one_time);
    }

    /**
     * Segunda metade do login, comum à senha e ao provedor externo (Google):
     * 2FA obrigatório sem configurar → forçar configuração; 2FA ativo → pedir
     * o código; senão cria a sessão com trilha de auditoria.
     */
    private static async concluirLogin(
        user: { id: string; email: string; username_slug: string | null; email_validado: boolean },
        email: string,
        deviceInfo: (DeviceInfo & { ip?: string; aparelhoToken?: string | null; porta?: number | null }) | undefined,
        deviceDetailId: string | null,
        requiresPasswordChange: boolean,
    ) {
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
                ip_address: deviceInfo?.ip ?? null,
                aparelho_token: deviceInfo?.aparelhoToken ?? null,
                porta_origem: deviceInfo?.porta ?? null,
                usuario_id: user.id,
                email,
                success: true,
                device_detail_id: deviceDetailId || undefined
            });

            if (!deviceInfo?.userAgent) {
                throw new Error('Device info with userAgent is required to create a session');
            }

            const { sessionToken, sessionId } = await SecureSessionService.createSession(
                user.id,
                deviceInfo,
                { loginAttemptId: loginAttempt.id }
            );

            return {
                requiresTwoFactor: false,
                requiresPasswordChange,
                requiresTwoFactorSetup: true,
                sessionToken,
                /** Sessão recém-criada: só para o registro de atividade do login; não vai para o cliente. */
                sessionId,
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
            // O código por e-mail só é oferecido a quem o ativou e não está sob
            // a exigência do aplicativo: sem isso o 2FA do app (obrigatório para
            // contas administrativas) era rebaixado a "código por e-mail".
            const twoFactorMethods = metodosDeSegundoFator({ mobileEnabled, mobileRequired, emailEnabled });
            return {
                requiresTwoFactor: true,
                email: user.email,
                userId: user.id,
                deviceDetailId,
                twoFactorMethods,
                // Prova de que a 1ª etapa (senha/provedor) conferiu: sem este
                // token a 2ª etapa não aceita código nenhum.
                twoFactorToken: TwoFactorPendingService.emitir(user.id),
            };
        }

        // Record successful login attempt
        const loginAttempt = await LoginAttemptService.recordLoginAttempt({
            ip_address: deviceInfo?.ip ?? null,
            aparelho_token: deviceInfo?.aparelhoToken ?? null,
            porta_origem: deviceInfo?.porta ?? null,
            usuario_id: user.id,
            email,
            success: true,
            device_detail_id: deviceDetailId || undefined
        });

        if (!deviceInfo?.userAgent) {
            throw new Error('Device info with userAgent is required to create a session');
        }

        // Create session with audit trail
        const { sessionToken, sessionId } = await SecureSessionService.createSession(
            user.id,
            deviceInfo,
            { loginAttemptId: loginAttempt.id }
        );

        // Run threat detection for successful login (check for takeover indicators, concurrent sessions, etc.)
        // sessionId só entra na detecção (marca a sessão "atual" no snapshot de
        // sessões simultâneas); o registro continua ligado à tentativa de login.
        const threat = await ThreatDetectionService.detectThreats({
            usuarioId: user.id,
            email,
            deviceDetailId,
            ipAddress: deviceInfo?.ip,
            userAgent: deviceInfo?.userAgent,
            loginAttemptId: loginAttempt.id,
            sessionId,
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
            requiresPasswordChange,
            sessionToken,
            /** Sessão recém-criada: só para o registro de atividade do login; não vai para o cliente. */
            sessionId,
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
     * Login sem senha, para quem entrou por um provedor externo (Google) que
     * já provou a posse do e-mail. Mesmos bloqueios, mesma trilha, mesmo 2FA
     * e mesma sessão do login por senha — só a senha não é conferida.
     */
    static async loginComProvedor(usuarioId: string, deviceInfo?: DeviceInfo & { ip?: string; aparelhoToken?: string | null; porta?: number | null }) {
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
            where: { id: usuarioId },
            select: { id: true, email: true, username_slug: true, email_validado: true, deleted_at: true, banned: true },
        });
        if (!user || user.deleted_at) throw new UnauthorizedError('Conta desativada ou deletada.');
        if (user.banned) throw new UnauthorizedError('Conta suspensa pela moderação. Fale com o suporte.');
        const blockCheck = await ThreatDetectionService.shouldBlockAccess({
            email: user.email,
            deviceDetailId,
            ipAddress: deviceInfo?.ip,
        });
        if (blockCheck.blocked) {
            throw new UnauthorizedError(blockCheck.reason || 'Acesso bloqueado temporariamente.');
        }
        const lockoutStatus = await LoginAttemptService.checkLockoutStatus(user.id, deviceInfo?.aparelhoToken);
        if (lockoutStatus.isLocked) {
            throw new TooManyRequestsError(
                'Conta temporariamente bloqueada por excesso de tentativas. Tente novamente mais tarde.',
                LoginAttemptService.secondsUntil(lockoutStatus.lockoutUntil!),
            );
        }
        if (!user.email_validado) throw new EmailNotVerifiedError();
        return this.concluirLogin(user, user.email, deviceInfo, deviceDetailId, false);
    }

    /**
     * Complete login after successful 2FA verification.
     * Creates a session using the same device info the user sent during verification.
     */
    static async completeTwoFactorLogin(
        email: string,
        deviceInfo?: (DeviceInfo & { ip?: string; aparelhoToken?: string | null; porta?: number | null }) | null,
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
            ip_address: deviceInfo?.ip ?? null,
            aparelho_token: deviceInfo?.aparelhoToken ?? null,
            porta_origem: deviceInfo?.porta ?? null,
            usuario_id: user.id,
            email,
            success: true,
            device_detail_id: undefined,
        });

        const { sessionToken, sessionId, deviceDetailId } = await SecureSessionService.createSession(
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
            sessionId,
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
     * Apagamento de conta a pedido do titular (LGPD, direito à eliminação).
     *
     * Implementado por ANONIMIZAÇÃO (LGPD art. 12): a linha `usuario` é mantida
     * como casca anônima — assim registros de contrapartes (uma venda de outra
     * pessoa que cite este usuário) e as dezenas de FKs `onDelete: Restrict` não
     * quebram — mas TODO identificador pessoal direto, credencial, contato e
     * documento enviado é removido de fato.
     *
     * O que FICA, de propósito (Política de Privacidade, item 5):
     *  - logs de acesso e segurança, pela retenção de 2 anos
     *    (SecurityLogCleanupService);
     *  - DADOS FISCAIS, por 6 anos (obrigação fiscal: CTN arts. 173/174,
     *    cinco anos contados do exercício seguinte): um retrato final de
     *    cpf/cnpj/razão social/MEI/IE/perfil vai para cadastro_fiscal_historico
     *    (motivo 'exclusao_de_conta'), que já guarda cada mudança anterior, e
     *    os retratos nos pedidos ficam. As colunas VIVAS são zeradas — o CPF
     *    tem índice único (uq_usuario_cpf) e a pessoa precisa poder se
     *    cadastrar de novo. ContaExclusaoService apaga o histórico quando a
     *    conta excluída completa 6 anos.
     * Chamado pela varredura diária depois da carência de 30 dias
     * (ContaExclusaoService), não mais direto pela rota.
     */
    static async deleteUser(userId: string) {
        const anonEmail = `removido+${crypto.randomBytes(8).toString('hex')}@feirinha.invalido`;

        // 2026-10-22: grupos que esta pessoa criou passam para a gestora mais
        // antiga ANTES de a conta ser anonimizada — senão o grupo fica apontando
        // para uma conta que não existe e ninguém mais concede acesso total.
        const criados = await prisma.grupo.findMany({ where: { created_by: userId }, select: { id: true } });
        for (const g of criados) {
            try { await GrupoMemberService.sucederCriador(g.id, userId, 'apagou a conta'); }
            catch (e) { console.error(`[Grupo] sucessão do criador em ${g.id} falhou:`, (e as any)?.message); }
        }

        // Chave do arquivo de identidade ANTES de apagar a linha — o objeto no
        // bucket é removido depois do commit, em melhor-esforço.
        const identidade = await prisma.usuarioIdentidade.findUnique({
            where: { usuario_id: userId },
            select: { imagem: { select: { id: true, imagem_url: true } } },
        });

        let fiscalRetido: { cpf: boolean; cnpj: boolean; inscricao_estadual: boolean; perfil_fiscal: string } | null = null;
        await prisma.$transaction(async (tx) => {
            // 0. Retrato fiscal final → histórico (retenção de 6 anos), antes de
            //    zerar as colunas. Só se houver algo fiscal para guardar.
            const fiscal = await tx.usuario.findUnique({
                where: { id: userId },
                select: { cpf: true, cnpj: true, razao_social: true, mei: true, inscricao_estadual: true, inscricao_estadual_uf: true, perfil_fiscal: true, perfil_fiscal_em: true },
            });
            if (fiscal && (fiscal.cpf || fiscal.cnpj || fiscal.inscricao_estadual || fiscal.perfil_fiscal_em)) {
                fiscalRetido = { cpf: !!fiscal.cpf, cnpj: !!fiscal.cnpj, inscricao_estadual: !!fiscal.inscricao_estadual, perfil_fiscal: fiscal.perfil_fiscal };
                await tx.cadastroFiscalHistorico.create({
                    data: {
                        usuario_id: userId,
                        de_perfil: fiscal.perfil_fiscal,
                        para_perfil: fiscal.perfil_fiscal,
                        snapshot: { ...fiscal, perfil_fiscal_em: fiscal.perfil_fiscal_em?.toISOString() ?? null, motivo: 'exclusao_de_conta' },
                        alterado_por: userId,
                    },
                });
            }

            // 1. Contatos e credenciais — apagados de vez (dados só pessoais).
            await tx.usuarioWhatsapp.deleteMany({ where: { usuario_id: userId } });
            await tx.usuarioSocialProfile.deleteMany({ where: { usuario_id: userId } });
            await tx.usuarioEndereco.deleteMany({ where: { usuario_id: userId } });
            await tx.usuarioPassword.deleteMany({ where: { usuario_id: userId } });
            await tx.pushSubscription.deleteMany({ where: { usuario_id: userId } });
            // Autorização da conta do Melhor Envio (tokens cifrados) — Política 5.6.
            await tx.melhorEnvioConta.deleteMany({ where: { usuario_id: userId } });
            await tx.uberDirectConta.deleteMany({ where: { usuario_id: userId } });
            await tx.twoFactorAttempt.deleteMany({ where: { usuario_id: userId } });
            await tx.twoFactorEmailOtp.deleteMany({ where: { usuario_id: userId } });
            await tx.twoFactorRecovery.deleteMany({ where: { usuario_id: userId } });

            // 2. Bio e nome: apaga o histórico e deixa um rótulo neutro, para
            //    que telas que resolvem "nome do usuário" (chat, pedidos de
            //    contrapartes) mostrem "Conta removida" em vez de vazio/erro.
            await tx.usuarioBio.deleteMany({ where: { usuario_id: userId } });
            await tx.usuarioNome.deleteMany({ where: { usuario_id: userId } });
            await tx.usuarioNome.create({ data: { usuario_id: userId, nome: 'Conta removida' } });

            // 3. Documento de identidade: linha + imagem (arquivo após o commit).
            if (identidade?.imagem) {
                await tx.usuarioIdentidade.deleteMany({ where: { usuario_id: userId } });
                await tx.imagem.deleteMany({ where: { id: identidade.imagem.id } });
            }

            // 3b. Conversas e visitas da moderação (D102): a ANOTAÇÃO é texto
            //     livre sobre a pessoa e sai; ficam o tipo e o dia, que são a
            //     prova de que houve o cuidado (Política, item 5.7 c).
            await tx.vendedorContato.updateMany({ where: { usuario_id: userId, nota: { not: null } }, data: { nota: null } });

            // 3b'. Pedidos de correção de CPF (D106): guardam CPFs em claro e
            //     saem inteiros; a troca aprovada já está no histórico fiscal.
            await tx.usuarioCpfCorrecao.deleteMany({ where: { usuario_id: userId } });

            // 3c. Convite da fase de teste (D100): a linha guarda o E-MAIL da
            //     pessoa, que não pode sobrar depois do apagamento (Política,
            //     itens 3.11 e 5.6). Lido aqui, antes de o e-mail ser trocado.
            const conta = await tx.usuario.findUnique({ where: { id: userId }, select: { email: true } });
            if (conta?.email) {
                await tx.conviteTeste.deleteMany({ where: { tipo: 'pessoa', email: conta.email.trim().toLowerCase() } });
            }

            // 3d. Aparelhos conhecidos (D109): a conta acabou, os códigos
            //     guardados nos navegadores deixam de significar qualquer coisa.
            await tx.usuarioAparelhoConhecido.deleteMany({ where: { usuario_id: userId } });

            // 4. Aceites: remove IP e navegador (PII), preserva a prova do
            //    consentimento em si (o hash do texto e a data continuam).
            await tx.usuarioTermosDeUso.updateMany({
                where: { usuario_id: userId },
                data: { signed_ip: null, signed_user_agent: null },
            });
            await tx.usuarioPoliticaDePrivacidade.updateMany({
                where: { usuario_id: userId },
                data: { signed_ip: null, signed_user_agent: null },
            });

            // 5. Finanças PESSOAIS: soft-delete (a lente de grupo fica intocada —
            //    ledger de grupo não é dado pessoal só deste titular).
            const del = { deleted: true, deleted_by: userId, deleted_at: new Date() };
            await tx.atividadeFinanceira.updateMany({ where: { created_by: userId, grupo_id: null, deleted: false }, data: del });
            await tx.atividadeAvulsa.updateMany({ where: { created_by: userId, grupo_id: null, deleted: false }, data: del });

            // 6. Anonimiza a conta e marca como excluída.
            await tx.usuario.update({
                where: { id: userId },
                data: {
                    email: anonEmail,
                    username_slug: null,
                    website: null,
                    genero: null,
                    data_de_nascimento: null,
                    // Fiscal: o retrato já foi para o histórico (passo 0); as
                    // colunas vivas saem para liberar o CPF/CNPJ (índices únicos).
                    cpf: null, cnpj: null, razao_social: null, mei: null,
                    inscricao_estadual: null, inscricao_estadual_uf: null,
                    perfil_fiscal: 'nao_contribuinte', perfil_fiscal_em: null,
                    pix_key: null, pix_key_type: null,
                    two_factor_secret: null, two_factor_backup_codes: null,
                    two_factor_used_backup_codes: null, two_factor_recovery_token: null,
                    two_factor_recovery_expires: null,
                    perfil_publico: false,
                    deleted: true, deleted_by: userId, deleted_at: new Date(),
                },
                select: { id: true },
            });
        });

        // Trilha de exclusão (D57): o que ficou retido por obrigação fiscal.
        // Só "tem cpf/cnpj", nunca o número — a trilha é lida pela moderação.
        if (fiscalRetido) {
            await ContaExclusaoHistoricoService.registrar({
                usuarioId: userId, evento: 'fiscal_retido',
                detalhe: `Retrato fiscal final guardado em cadastro_fiscal_historico por ${ContaExclusaoService.RETENCAO_FISCAL_ANOS} anos.`,
                metadata: fiscalRetido,
            });
        }

        // 7. Arquivo do documento no bucket — melhor-esforço, fora da transação:
        //    uma falha de storage não pode desfazer o apagamento no banco.
        if (identidade?.imagem?.imagem_url) {
            try {
                await SpacesService.deleteFile(identidade.imagem.imagem_url);
            } catch (e) {
                console.error('[deleteUser] falha ao apagar arquivo de identidade (best-effort):', e);
            }
        }

        return { id: userId, deleted_at: new Date() };
    }

    /**
     * Cópia dos dados pessoais do titular (LGPD art. 18, II e V — acesso e
     * portabilidade). Devolve um objeto JSON com tudo que o sistema guarda
     * SOBRE a pessoa e o que ela mesma produziu: conta, contatos, endereços,
     * aceites, cadastro fiscal, grupos de que participa, conteúdo criado,
     * compras/vendas/anúncios, notificações e o rastro de
     * segurança (sessões, tentativas de login, acessos).
     *
     * O que fica de fora, de propósito:
     *  - segredos e credenciais (hash de senha, segredo/códigos de 2FA, tokens
     *    de sessão, chaves da push subscription) — não são "dados pessoais"
     *    no sentido de portabilidade e expô-los só cria risco;
     *  - dados de TERCEIROS (nomes de contrapartes,
     *    denúncias recebidas com quem denunciou) — o direito é sobre os dados
     *    do titular, não sobre os dos outros;
     *  - o ledger financeiro de GRUPO (só o pessoal, grupo_id null — a lente de
     *    grupo é dado do grupo, não do titular);
     *  - o arquivo do documento de identidade (bucket privado) — informamos
     *    que existe e o status, não o binário.
     * Logs de acesso: só os últimos N (o resto é rastro operacional retido por
     * legítimo interesse; o total vai como contagem).
     */
    static async exportUserData(userId: string) {
        const LOG_LIMIT = 2000;

        const usuario = await prisma.usuario.findFirst({
            where: { id: userId, deleted: false },
            select: {
                id: true, email: true, email_validado: true, username_slug: true,
                cpf: true, genero: true, data_de_nascimento: true, website: true,
                pix_key: true, pix_key_type: true,
                cnpj: true, razao_social: true, mei: true,
                inscricao_estadual: true, inscricao_estadual_uf: true,
                perfil_fiscal: true, perfil_fiscal_em: true,
                entrega_local_valor: true, envio_correios: true, retirada_local: true,
                perfil_publico: true, perfil_mostra_grupos: true,
                horario_pedidos_inicio: true, horario_pedidos_fim: true, horario_pedidos_dias: true,
                horario_entregas_inicio: true, horario_entregas_fim: true, horario_entregas_dias: true,
                banned: true, banned_at: true, banned_motivo: true,
                created_at: true,
            },
        });
        if (!usuario) throw new NotFoundError('Usuário não encontrado');

        const own = { usuario_id: userId };
        const mine = { created_by: userId };

        const [
            nomes, bios, whatsapps, socialProfiles, enderecos, imagensPerfil, identidade,
            aceitesTermos, aceitesPolitica, cadastroFiscalHistorico,
            grupos, autorizacoesSementes, autorizacoesVendedor,
            produtosArtesanais, atividades, trabalhoRegistros,
            atividadesFinanceiras, atividadesAvulsas,
            anuncios, compras, vendas,
            notificacoes,
            seguindo, bloqueios, denunciasFeitas,
            sessoes, tentativasLogin, dispositivosConfiaveis, pushSubscriptions,
            totalAcessos, acessos,
        ] = await Promise.all([
            prisma.usuarioNome.findMany({ where: own, orderBy: { timestamp: 'asc' }, select: { nome: true, timestamp: true } }),
            prisma.usuarioBio.findMany({ where: own, orderBy: { created_at: 'asc' }, select: { bio: true, created_at: true } }),
            prisma.usuarioWhatsapp.findMany({ where: own, select: { whatsapp_number: true, on_display: true, publico: true, added_at: true, deleted_at: true } }),
            prisma.usuarioSocialProfile.findMany({ where: own, select: { social_profile: true, on_display: true, publico: true, added_at: true, deleted_at: true } }),
            prisma.usuarioEndereco.findMany({
                where: own, orderBy: { timestamp: 'asc' },
                select: {
                    modification_type: true, publico: true, timestamp: true,
                    endereco: { select: { cep: true, logradouro: true, complemento: true, bairro: true, localidade: true, uf: true, estado: true, nome: true, horario: true, latitude: true, longitude: true } },
                },
            }),
            prisma.usuarioImagem.findMany({
                where: own, orderBy: { timestamp: 'asc' },
                select: { on_display: true, timestamp: true, imagem: { select: { imagem_url: true, mime_type: true, uploaded_at: true, deleted: true } } },
            }),
            prisma.usuarioIdentidade.findUnique({ where: own, select: { status: true, enviado_em: true, reviewed_at: true, rejection_reason: true } }),
            prisma.usuarioTermosDeUso.findMany({ where: own, orderBy: { signed_at: 'asc' }, select: { termos_de_uso_id: true, signed: true, signed_at: true, revoked: true, revoked_at: true, signed_ip: true, signed_user_agent: true, signed_text_sha256: true } }),
            prisma.usuarioPoliticaDePrivacidade.findMany({ where: own, orderBy: { signed_at: 'asc' }, select: { politica_de_privacidade_id: true, signed: true, signed_at: true, revoked: true, revoked_at: true, signed_ip: true, signed_user_agent: true, signed_text_sha256: true } }),
            prisma.cadastroFiscalHistorico.findMany({ where: own, orderBy: { criado_em: 'asc' }, select: { de_perfil: true, para_perfil: true, snapshot: true, ip: true, criado_em: true } }),
            prisma.grupoUsuarioFuncionalidadeAcesso.findMany({
                where: own,
                select: {
                    grupo_id: true, granted_at: true, accepted_at: true, deleted_at: true,
                    funcionalidade: { select: { funcionalidade: true } },
                    acesso: { select: { acesso: true } },
                    grupo: { select: { username_slug: true, grupo_nomes: { orderBy: { created_at: 'desc' }, take: 1, select: { nome: true } } } },
                },
            }),
            prisma.usuarioSementesAutorizacao.findMany({ where: own, select: { categoria: true, status: true, observacao: true, submitted_at: true, reviewed_at: true, rejection_reason: true } }),
            prisma.usuarioVendedorAutorizacao.findMany({ where: own, select: { status: true, observacao: true, submitted_at: true, reviewed_at: true, rejection_reason: true } }),
            prisma.produtoArtesanal.findMany({ where: mine, select: { id: true, grupo_id: true, visibility: true, created_at: true, deleted_at: true } }),
            prisma.atividade.findMany({ where: mine, select: { id: true, tipo: true, subtipo: true, grupo_id: true, produto_artesanal_id: true, data: true, quantidade: true, lote: true, taxa_germinacao: true, descricao: true, visibility: true, created_at: true, deleted: true } }),
            prisma.trabalhoRegistro.findMany({ where: mine, select: { horas: true, nota: true, data_trabalho: true, produto_artesanal_id: true, produto_venda_id: true, grupo_id: true, created_at: true } }),
            prisma.atividadeFinanceira.findMany({ where: { ...mine, grupo_id: null }, select: { id: true, tipo: true, nome: true, processo_rotulo: true, valor: true, quantidade: true, valor_unitario: true, descricao: true, data_atividade: true, atividade_id: true, atividade_avulsa_id: true, produto_artesanal_id: true, created_at: true, deleted: true } }),
            prisma.atividadeAvulsa.findMany({ where: { ...mine, grupo_id: null }, select: { id: true, nome: true, created_at: true, deleted: true } }),
            prisma.produtoVenda.findMany({ where: { usuario_vendedor_id: userId }, select: { id: true, atividades: { select: { atividade_id: true } }, ativo: true, semente_crioula: true, is_doacao: true, enviavel_correios: true, perecivel: true, peso_gramas: true, created_at: true } }),
            prisma.compra.findMany({
                where: { usuario_comprador_id: userId, grupo_comprador_id: null },
                orderBy: { timestamp: 'asc' },
                select: {
                    id: true, timestamp: true, status: true, payment_method: true, total_amount: true, paid_at: true,
                    frete_metodo: true, frete_valor: true, frete_servico: true, frete_prazo_dias: true, frete_rastreio: true,
                    nota_fiscal_chave: true, nota_fiscal_anexada_em: true,
                    endereco: { select: { cep: true, logradouro: true, complemento: true, bairro: true, localidade: true, uf: true } },
                    itens: { select: { titulo_snapshot: true, quantidade: true, preco_unitario_snapshot: true, quantidade_por_unidade_snapshot: true, unidade_snapshot: true, nao_entregue: true } },
                },
            }),
            prisma.compra.findMany({
                where: { usuario_vendedor_id: userId },
                orderBy: { timestamp: 'asc' },
                select: {
                    id: true, timestamp: true, status: true, payment_method: true, total_amount: true, paid_at: true,
                    frete_metodo: true, frete_valor: true, frete_custo_real: true, frete_rastreio: true,
                    vendedor_perfil_fiscal: true, vendedor_documento: true, vendedor_uf: true,
                    nota_fiscal_chave: true, nota_fiscal_modelo: true, nota_fiscal_anexada_em: true,
                    itens: { select: { titulo_snapshot: true, quantidade: true, preco_unitario_snapshot: true, unidade_snapshot: true, nao_entregue: true } },
                },
            }),
            prisma.notificacao.findMany({ where: own, orderBy: { created_at: 'asc' }, select: { tipo: true, titulo: true, corpo: true, lida: true, lida_at: true, created_at: true } }),
            prisma.usuarioFollow.findMany({ where: { follower_id: userId }, select: { followed_id: true, created_at: true } }),
            prisma.usuarioBlock.findMany({ where: { blocker_id: userId }, select: { blocked_id: true, reason: true, created_at: true } }),
            prisma.denuncia.findMany({ where: { denunciante_id: userId }, select: { motivo: true, detalhe: true, status: true, action_taken: true, created_at: true, reviewed_at: true } }),
            prisma.sessao.findMany({ where: own, orderBy: { created_at: 'desc' }, take: LOG_LIMIT, select: { created_at: true, last_used_at: true, expires_at: true, ip_address: true, device_type: true, trusted_device: true, revoked: true, revoked_at: true, revoked_reason: true } }),
            prisma.loginAttempt.findMany({ where: own, orderBy: { attempt_time: 'desc' }, take: LOG_LIMIT, select: { attempt_time: true, success: true, failure_reason: true, ip_address: true, porta_origem: true } }),
            prisma.usuarioTrustedDevice.findMany({ where: own, select: { timestamp: true, trusted: true, untrusted_at: true } }),
            prisma.pushSubscription.findMany({ where: own, select: { endpoint: true, user_agent: true, created_at: true } }),
            prisma.userActivityLog.count({ where: own }),
            prisma.userActivityLog.findMany({ where: own, orderBy: { timestamp: 'desc' }, take: LOG_LIMIT, select: { timestamp: true, ip_address: true, porta_origem: true, http_method: true, endpoint: true, status_code: true } }),
        ]);

        return {
            exportado_em: new Date(),
            formato: 'feirinha-da-esquina/dados-pessoais/v1',
            observacoes: [
                'Cópia dos dados pessoais do titular (LGPD, art. 18). Senhas, segredos de 2FA e tokens de sessão não são exportados.',
                'Dados de outras pessoas (nomes de contrapartes) não fazem parte desta cópia.',
                'Registros financeiros feitos em nome de um grupo pertencem ao grupo e ficam de fora; só o ledger pessoal está aqui.',
                `Rastro de segurança limitado aos ${LOG_LIMIT} registros mais recentes de cada tipo; o total de acessos registrados está em seguranca.total_acessos.`,
            ],
            conta: usuario,
            perfil: {
                nomes, bios, whatsapps, redes_sociais: socialProfiles, enderecos,
                fotos: imagensPerfil,
                documento_identidade: identidade ? { enviado: true, ...identidade } : { enviado: false },
            },
            aceites: { termos_de_uso: aceitesTermos, politica_de_privacidade: aceitesPolitica },
            cadastro_fiscal_historico: cadastroFiscalHistorico,
            // D106: pedidos de correção de CPF feitos à moderação.
            cpf_correcoes: await prisma.usuarioCpfCorrecao.findMany({ where: own, orderBy: { created_at: 'asc' }, select: { cpf_anterior: true, cpf_novo: true, motivo: true, status: true, created_at: true, decidido_em: true, motivo_recusa: true } }),
            // Histórico recuperado de uma conta apagada (D57), só se a moderação vinculou.
            conta_anterior: await ContaAnteriorService.dadosRecuperados(userId),
            grupos: grupos.map((g) => ({
                grupo_id: g.grupo_id,
                grupo_slug: g.grupo.username_slug,
                grupo_nome: g.grupo.grupo_nomes[0]?.nome ?? null,
                funcionalidade: g.funcionalidade.funcionalidade,
                acesso: g.acesso.acesso,
                granted_at: g.granted_at, accepted_at: g.accepted_at, deleted_at: g.deleted_at,
            })),
            autorizacoes: { sementes: autorizacoesSementes, vendedor: autorizacoesVendedor },
            producao: { produtos_artesanais: produtosArtesanais, atividades, horas_de_trabalho: trabalhoRegistros },
            financas_pessoais: { atividades_financeiras: atividadesFinanceiras, atividades_avulsas: atividadesAvulsas },
            marketplace: { anuncios, compras, vendas },
            notificacoes,
            relacoes: { seguindo, bloqueios, denuncias_feitas: denunciasFeitas },
            seguranca: {
                sessoes, tentativas_de_login: tentativasLogin, dispositivos_confiaveis: dispositivosConfiaveis,
                // D110: bloqueios da conta e aparelhos proibidos nela, com a frase do motivo. Só a frase:
                // os números e as provas trazem endereços de terceiros (quem tentou entrar) e ficam com a administração.
                bloqueios_da_conta: (await prisma.usuarioLockout.findMany({ where: own, orderBy: { locked_at: 'desc' }, take: LOG_LIMIT, select: { locked_at: true, locked_until: true, unlocked_at: true, reason: true, detalhes: true } }))
                    .map((b) => ({ bloqueada_em: b.locked_at, ate: b.locked_until, desbloqueada_em: b.unlocked_at, motivo: motivoParaTela(b).reason })),
                aparelhos_proibidos: (await prisma.usuarioForbiddenDevice.findMany({ where: own, orderBy: { timestamp: 'desc' }, take: LOG_LIMIT, select: { timestamp: true, unforbidden: true, unforbidden_at: true, reason: true, detalhes: true } }))
                    .map((p) => ({ proibido_em: p.timestamp, liberado: p.unforbidden, liberado_em: p.unforbidden_at, motivo: motivoParaTela(p).reason })),
                // D109: navegadores que já entraram certo nesta conta (só as datas; o código em si não é guardado, só um resumo).
                aparelhos_conhecidos: await prisma.usuarioAparelhoConhecido.findMany({ where: own, orderBy: { created_at: 'desc' }, take: LOG_LIMIT, select: { created_at: true, last_used_at: true, expires_at: true, revoked_at: true, revoked_reason: true } }),
                notificacoes_push: pushSubscriptions,
                total_acessos: totalAcessos, acessos,
            },
        };
    }

    /**
     * Follow a user
     */

    /**
     * Get all users (paginated)
     */
    static async getAllUsers(skip = 0, take = 50, opts: { apenasPublicos?: boolean } = {}) {
        const usuarios = await prisma.usuario.findMany({
            where: {
                deleted_at: null,
                ...(opts.apenasPublicos ? { perfil_publico: true, banned: false } : {}),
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
                perfil_mostra_grupos: true,
                usuario_bios: { orderBy: { created_at: 'desc' as const }, take: 1, select: { bio: true } },
            },
            skip,
            take,
            orderBy: { created_at: 'desc' },
        });

        // Same affiliation list the public profile shows (all of these opted
        // public; each one's `perfil_mostra_grupos` decides if grupos appear).
        const grupos = await UserService.gruposPublicosPorUsuario(
            usuarios.map((u) => ({ id: u.id, perfil_publico: true, perfil_mostra_grupos: u.perfil_mostra_grupos })),
        );

        return usuarios.map(u => ({
            ...toUserProfile(u)!,
            bio: (u as any).usuario_bios?.[0]?.bio ?? null,
            created_at: u.created_at,
            grupos: grupos.get(u.id) ?? [],
        }));
    }
}
