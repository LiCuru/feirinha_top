// Authentication controller - handles all authentication and authorization operations
import { entrarNaFila } from '../utils/filaPorChave';
import { Request, Response } from 'express';
import { UserProfileService } from '../services/user/userProfileService';
import { UserService } from '../services/user/userService';
import { GoogleAuthService } from '../services/auth/googleAuthService';
import { PasswordService } from '../services/auth/passwordService';
import { SecureSessionService, computeDeviceFingerprint } from '../services/auth/sessionServiceSecure';
import { DeviceDetailService, DeviceInfo } from '../services/security/deviceDetailService';
import { LoginAttemptService } from '../services/auth/loginAttemptService';
import { AparelhoConhecidoService, APARELHO_COOKIE, APARELHO_HEADER, APARELHO_VALIDADE_DIAS } from '../services/auth/aparelhoConhecidoService';
import { handleServiceError, ValidationError } from '../middleware/errorHandler';
import { createEmailVerifyToken, verifyEmailVerifyToken, marcaDoCadastro, marcaDoCadastroConfere, destinoDoCadastro } from '../services/auth/emailVerificationService';
import { verifyPasswordResetToken, consumeToken, revokeAllUserPasswordResetTokens } from '../services/auth/passwordResetService';
import { sendVerificationEmail, sendLoginAlertEmail, sendExclusaoAgendadaEmail, sendPasswordChangedEmail } from '../services/infra/emailService';
import { prisma } from '../prismaClient';
import { TwoFactorService } from '../services/auth/twoFactorService';
import { ActivityLogService } from '../services/security/activityLogService';
import { TermsService } from '../services/user/termsService';
import { ContaExclusaoService } from '../services/user/contaExclusaoService';
import { getClientIP, getClientPort } from '../utils/getClientIP';
import {
    getTwoFactorEnabled,
    getTwoFactorStatus as get2FAHistoryStatus,
    setTwoFactorEnabled,
    setEmailTwoFactorEnabled,
    getEmailTwoFactorEnabled,
    getMobileEnabled,
    getMobileRequired,
    metodosDeSegundoFator,
    getMetodosDeSegundoFator,
} from '../services/auth/twoFactorHistoryService';
import { TwoFactorPendingService } from '../services/auth/twoFactorPendingService';
import { isRateLimitingDisabled } from '../middleware/validation';
import crypto from 'crypto';
import { logAuthenticatedAction } from '../middleware/activityLogger';
// Import 2FA libraries
import speakeasy from 'speakeasy';
import { cifrarSemente, conferirTotp } from '../utils/semente2fa';
import QRCode from 'qrcode';
import bcrypt from 'bcrypt';
// Import to ensure Request type extension is available
import '../middleware/sessionAuth';

/**
 * Resolve the platform-level access flags for a user, used to drive which
 * admin tabs the frontend shows. Each flag is a `<funcionalidade>/gerenciar`
 * grant: seguranca → admin, compliance → legal, moderacao → moderação,
 * mensalidades → operadora das mensalidades (2026-11-23).
 */
async function resolveAccessFlags(userId: string): Promise<{
    isAdmin: boolean;
    hasLegalAccess: boolean;
    hasModerationAccess: boolean;
    hasMensalidadesAccess: boolean;
}> {
    const [segurancaFunc, complianceFunc, moderacaoFunc, mensalidadesFunc, gerenciarAcesso] = await Promise.all([
        prisma.funcionalidade.findUnique({ where: { funcionalidade: 'seguranca' } }),
        prisma.funcionalidade.findUnique({ where: { funcionalidade: 'compliance' } }),
        prisma.funcionalidade.findUnique({ where: { funcionalidade: 'moderacao' } }),
        prisma.funcionalidade.findUnique({ where: { funcionalidade: 'mensalidades' } }),
        prisma.acesso.findUnique({ where: { acesso: 'gerenciar' } }),
    ]);
    const hasGrant = async (func: { id: string } | null): Promise<boolean> => {
        if (!func || !gerenciarAcesso) return false;
        const grant = await prisma.usuarioFuncionalidadeAcesso.findFirst({
            where: {
                usuario_id: userId,
                funcionalidade_id: func.id,
                acesso_id: gerenciarAcesso.id,
                deleted_at: null,
            },
            select: { id: true },
        });
        return grant !== null;
    };
    const [isAdmin, hasLegalAccess, hasModerationAccess, hasMensalidadesAccess] = await Promise.all([
        hasGrant(segurancaFunc),
        hasGrant(complianceFunc),
        hasGrant(moderacaoFunc),
        hasGrant(mensalidadesFunc),
    ]);
    return { isAdmin, hasLegalAccess, hasModerationAccess, hasMensalidadesAccess };
}

/**
 * Parse raw device info out of a request without touching the database.
 * Returns a DeviceInfo object (plus ip) or null when no device data is present.
 */
/**
 * O código de aparelho conhecido que o navegador apresenta (D109). Em
 * produção só vale o cookie httpOnly, que as páginas não leem. Fora dela
 * (desenvolvimento por túnel, onde o cookie não atravessa) vale também o
 * cabeçalho `x-aparelho`.
 */
const EM_PRODUCAO = () => process.env.NODE_ENV === 'production' || process.env.NODE_ENV === 'staging';
function lerAparelhoToken(req: Request): string | null {
    const doCookie = (req as any).cookies?.[APARELHO_COOKIE];
    if (AparelhoConhecidoService.formatoValido(doCookie)) return doCookie;
    if (!EM_PRODUCAO()) {
        const doCabecalho = req.headers[APARELHO_HEADER];
        if (AparelhoConhecidoService.formatoValido(doCabecalho)) return doCabecalho;
    }
    return null;
}

/**
 * Login certo (ou senha trocada pela própria pessoa): liga este navegador à
 * conta e grava o cookie. Fora de produção o código vai também no cabeçalho
 * de resposta `x-aparelho`, para o frontend de desenvolvimento guardá-lo (o
 * cookie não atravessa o túnel); em produção ele só existe no cookie.
 * Falha aqui não derruba o login: o navegador só segue "desconhecido".
 */
async function entregarAparelhoConhecido(req: Request, res: Response, usuarioId: string, deviceDetailId?: string | null): Promise<void> {
    try {
        const token = await AparelhoConhecidoService.registrar(usuarioId, lerAparelhoToken(req), deviceDetailId ?? null);
        res.cookie(APARELHO_COOKIE, token, {
            httpOnly: true,
            secure: EM_PRODUCAO(),
            sameSite: 'strict',
            maxAge: APARELHO_VALIDADE_DIAS * 24 * 60 * 60 * 1000,
            path: '/',
        });
        if (!EM_PRODUCAO()) res.setHeader(APARELHO_HEADER, token);
    } catch (e: any) {
        console.error('[AparelhoConhecido] não foi possível registrar o navegador:', e?.message);
    }
}

function getDeviceInfoFromRequest(req: Request): (DeviceInfo & { ip?: string; aparelhoToken?: string | null; porta?: number | null }) | null {
    const ip = getClientIP(req);
    const aparelhoToken = lerAparelhoToken(req);
    const rawUA = req.headers['user-agent'];
    const headerRaw = req.headers['x-device-info'];

    let parsed: Record<string, unknown> | null = null;
    if (headerRaw) {
        try { parsed = JSON.parse(headerRaw as string); } catch { /* ignore */ }
    }
    if (!parsed && req.body?.deviceInfo) {
        parsed = req.body.deviceInfo;
    }

    if (parsed) {
        return {
            ip,
            aparelhoToken,
            porta: getClientPort(req),
            userAgent:        (parsed.user_agent         as string) || rawUA || null,
            deviceType:       (parsed.device_type        as string) || null,
            screenResolution: (parsed.screen_resolution  as string) || null,
            screenColorDepth: (parsed.screen_color_depth as number) ?? null,
            pixelRatio:       (parsed.pixel_ratio        as number) ?? null,
            macAddress:       ((parsed.mac_address || parsed.MAC_address) as string) || null,
        };
    }

    if (rawUA) return { ip, aparelhoToken, porta: getClientPort(req), userAgent: rawUA };
    return null;
}

/**
 * Helper to extract device info from request and get/create device_detail record
 */
async function getDeviceDetailFromRequest(req: Request): Promise<{ deviceDetailId: string | null; deviceInfo: DeviceInfo | null }> {
    const deviceInfoHeader = req.headers['x-device-info'];
    let fingerprint: string | null = null;
    let deviceInfo: DeviceInfo | null = null;

    if (deviceInfoHeader) {
        try {
            const parsed = JSON.parse(deviceInfoHeader as string);
            fingerprint = parsed.fingerprint || parsed.fingerprint_hash || null;
            deviceInfo = {
                userAgent:        parsed.user_agent         || req.headers['user-agent'] || null,
                deviceType:       parsed.device_type        || null,
                screenResolution: parsed.screen_resolution  || null,
                screenColorDepth: parsed.screen_color_depth ?? null,
                pixelRatio:       parsed.pixel_ratio        ?? null,
                macAddress:       parsed.mac_address        || parsed.MAC_address || null,
            };
        } catch (e) {
            // Failed to parse header
        }
    }

    if (!deviceInfo && req.body?.deviceInfo) {
        const b = req.body.deviceInfo;
        fingerprint = b.fingerprint || b.fingerprint_hash || null;
        deviceInfo = {
            userAgent:        b.user_agent         || req.headers['user-agent'] || null,
            deviceType:       b.device_type        || null,
            screenResolution: b.screen_resolution  || null,
            screenColorDepth: b.screen_color_depth ?? null,
            pixelRatio:       b.pixel_ratio        ?? null,
            macAddress:       b.mac_address        || b.MAC_address || null,
        };
    }

    let deviceDetailId: string | null = null;
    if (deviceInfo?.userAgent) {
        // Always compute the server-side fingerprint so findOrCreate resolves the same
        // device_detail row that was created during login — the client hash (djb2) differs
        // from the server hash (SHA-256) so we never use the client-supplied value.
        const serverFingerprint = computeDeviceFingerprint(deviceInfo) ?? fingerprint ?? 'unknown';
        const deviceDetail = await DeviceDetailService.findOrCreate(serverFingerprint, deviceInfo);
        deviceDetailId = deviceDetail.id;
    }

    return { deviceDetailId, deviceInfo };
}

/**
 * Register a new user (public endpoint)
 * POST /register
 */
export const register = async (req: Request, res: Response): Promise<void> => {
    try {
        const { email, senha } = req.body;

        if (!email || !senha) {
            res.status(400).json({
                error: 'Dados obrigatórios ausentes',
                details: ['Email e senha são obrigatórios']
            });
            return;
        }

        const user = await UserService.createUser({ email, senha });
        const senhaId = (user as any).senha_id as string | undefined;

        // Generate verification token (amarrado à senha deste cadastro) and send email
        await enviarVerificacao(user.id, user.email, senhaId ?? null, destinoDoCadastro(req.body?.destino));

        // Marca o navegador que fez o cadastro: abrir o link de verificação
        // aqui mesmo não pede a senha de novo (ver UserService.confirmarEmail).
        if (senhaId) {
            res.cookie('cadastro', marcaDoCadastro(senhaId), {
                httpOnly: true,
                secure: process.env.NODE_ENV === 'production' || process.env.NODE_ENV === 'staging',
                sameSite: 'strict',
                maxAge: 24 * 60 * 60 * 1000,
                path: '/',
            });
        }

        res.status(201).json({
            message: (user as any).recadastro
                ? 'Esse e-mail já tinha um cadastro sem verificação. Enviamos um link novo — confira a caixa de entrada (e o spam).'
                : 'Usuário registrado com sucesso. Verifique seu email para ativar sua conta.',
        });
    } catch (error) {
        handleServiceError(error, res);
    }
};

/**
 * Gera o token (24 h) e manda o e-mail de verificação. `destino` (já passado
 * por destinoDoCadastro) vai no link como `redirect`: a tela de verificação o
 * entrega ao login, que o leva pelo aceite dos termos até a página certa.
 */
async function enviarVerificacao(userId: string, email: string, senhaId: string | null, destino: string | null = null): Promise<void> {
    const token = createEmailVerifyToken(userId, 60 * 60 * 24, senhaId);
    // Sem padrão: um domínio "de reserva" mandaria o token de verificação
    // para um site que pode nem ser nosso.
    const frontendBase = (process.env.FRONTEND_BASE_URL || '').trim().replace(/\/+$/, '');
    if (!frontendBase) throw new Error('FRONTEND_BASE_URL não está configurado');
    const verifyUrl = `${frontendBase}/verify-email?token=${encodeURIComponent(token)}${destino ? `&redirect=${encodeURIComponent(destino)}` : ''}`;
    await sendVerificationEmail(email, verifyUrl);
}

/**
 * Reenvio do e-mail de verificação — a saída para quem perdeu o link de 24 h.
 * POST /auth/resend-verification { email }
 * Resposta sempre igual (200, mesma frase), exista ou não o e-mail, esteja ou
 * não verificado: não revela cadastro. Só envia de fato quando há conta não
 * verificada. Limitado por IP (3/h) e por e-mail (1 a cada 2 min).
 */
const ultimoReenvio = new Map<string, number>();
export const resendVerification = async (req: Request, res: Response): Promise<void> => {
    try {
        const email = String(req.body?.email ?? '').trim().toLowerCase();
        const resposta = { message: 'Se esse e-mail tiver um cadastro aguardando verificação, enviamos um link novo. Confira a caixa de entrada e o spam.' };
        if (!email || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) { res.status(200).json(resposta); return; }
        const agora = Date.now();
        if ((ultimoReenvio.get(email) ?? 0) > agora - 2 * 60_000) { res.status(200).json(resposta); return; }
        const user = await UserService.findUnverifiedByEmail(email);
        if (user) {
            ultimoReenvio.set(email, agora);
            await enviarVerificacao(user.id, user.email, await UserService.senhaAtualId(user.id), destinoDoCadastro(req.body?.destino));
            console.log(`[Auth] Verificação de e-mail reenviada: ${user.id}`);
        }
        res.status(200).json(resposta);
    } catch (error) {
        handleServiceError(error, res);
    }
};

/** Troca de senha: encerra as demais sessões da conta, preservando a atual. */
async function encerrarOutrasSessoes(userId: string, sessaoAtualId?: string): Promise<void> {
    await SecureSessionService.revokeAllUserSessions(userId, userId, sessaoAtualId);
    await revokeAllUserPasswordResetTokens(userId, userId);
}

/**
 * Aviso por e-mail de que a senha mudou (2026-10-13) — em toda troca, por
 * qualquer caminho. Nunca derruba a resposta: a senha já foi gravada.
 */
function avisarSenhaAlterada(req: Request, email: string, origem: 'perfil' | 'temporaria' | 'redefinicao'): void {
    const base = (process.env.FRONTEND_BASE_URL || 'http://localhost:5173').replace(/\/+$/, '');
    sendPasswordChangedEmail(email, {
        ip:           getClientIP(req) || null,
        userAgent:    (req.headers['user-agent'] as string) || null,
        timestamp:    new Date(),
        origem,
        recuperarUrl: `${base}/?forgot=1`,
    }).catch((err) => { console.error('[senha] Falha ao enviar aviso de senha alterada:', err); });
}

/**
 * Código de backup do 2FA: 8 caracteres de [A-Z0-9] sorteados com o gerador
 * criptográfico do sistema (crypto.randomInt). Math.random não serve para
 * segredo — a sequência é reconstituível a partir de saídas observadas.
 */
const ALFABETO_BACKUP = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
function gerarCodigoDeBackup(): string {
    let code = '';
    for (let i = 0; i < 8; i++) code += ALFABETO_BACKUP[crypto.randomInt(ALFABETO_BACKUP.length)];
    return code;
}

/**
 * Teto de envio do código 2FA por e-mail, POR CONTA (2026-10-21): 1 envio a
 * cada 60 s e no máximo 3 a cada 10 min. O limitador por IP não bastava —
 * cada envio invalida o código anterior, então quem tem a senha e martela
 * a rota derruba o código que a dona acabou de receber (ela não entra) e
 * dispara um e-mail por chamada. Em memória, como os outros limitadores.
 */
const OTP_EMAIL_INTERVALO_MS = 60_000;
const OTP_EMAIL_JANELA_MS = 10 * 60_000;
const OTP_EMAIL_MAX_NA_JANELA = 3;
export const OTP_EMAIL_LIMITE_MSG = 'Já enviamos um código há pouco. Aguarde um minuto antes de pedir outro.';
const otpEmailEnvios = new Map<string, number[]>();
export function otpPorEmailPermitido(usuarioId: string): boolean {
    if (isRateLimitingDisabled()) return true;
    const agora = Date.now();
    const envios = (otpEmailEnvios.get(usuarioId) ?? []).filter((t) => agora - t < OTP_EMAIL_JANELA_MS);
    const ultimo = envios[envios.length - 1];
    if ((ultimo !== undefined && agora - ultimo < OTP_EMAIL_INTERVALO_MS) || envios.length >= OTP_EMAIL_MAX_NA_JANELA) {
        otpEmailEnvios.set(usuarioId, envios);
        return false;
    }
    envios.push(agora);
    otpEmailEnvios.set(usuarioId, envios);
    if (otpEmailEnvios.size > 10_000) {
        for (const [k, v] of otpEmailEnvios) if (!v.some((t) => agora - t < OTP_EMAIL_JANELA_MS)) otpEmailEnvios.delete(k);
    }
    return true;
}

/** Janela em que "confiar neste aparelho" é aceito depois de a sessão nascer. */
const TRUST_DEVICE_JANELA_MS = 15 * 60_000;

/** Device info do login: body.deviceInfo, senão o header x-device-info, senão só o UA. */
function deviceInfoDoLogin(req: Request) {
    // Extract device info — prefer body.deviceInfo, then x-device-info header, then UA-only fallback.
    let clientDeviceInfo: Record<string, unknown> = req.body.deviceInfo || {};
    if (!req.body.deviceInfo) {
        const headerRaw = req.headers['x-device-info'];
        if (headerRaw) {
            try { clientDeviceInfo = JSON.parse(headerRaw as string); } catch { /* ignore */ }
        }
    }
    // user_agent do cliente: só string e no máximo 512 chars (2026-10-21) —
    // vai parar no device_detail e nos e-mails de alerta.
    const uaCliente = typeof clientDeviceInfo.user_agent === 'string' ? clientDeviceInfo.user_agent.slice(0, 512) : undefined;
    const deviceInfo = {
        ip: getClientIP(req),
        // Aparelho conhecido (D109): o código que este navegador apresenta, se apresenta.
        aparelhoToken: lerAparelhoToken(req),
        porta: getClientPort(req),
        userAgent:        uaCliente || req.headers['user-agent'],
        deviceType:       clientDeviceInfo.device_type        as string | undefined,
        screenResolution: clientDeviceInfo.screen_resolution  as string | undefined,
        screenColorDepth: clientDeviceInfo.screen_color_depth as number | undefined,
        pixelRatio:       clientDeviceInfo.pixel_ratio        as number | undefined,
        macAddress:       (clientDeviceInfo.MAC_address || clientDeviceInfo.mac_address) as string | undefined,
    };
    return deviceInfo;
}

/**
 * Grava a sessão no cookie httpOnly. É o ÚNICO lugar que faz isso, chamado
 * pelo login simples e pela segunda etapa do 2FA (A07-2, 2026-12-21: a
 * segunda etapa devolvia o token só no corpo; em produção, onde a tela não
 * usa o corpo, quem tinha 2FA ficava sem sessão).
 */
function gravarCookieDaSessao(res: Response, sessionToken: string): void {
    const exposto = process.env.NODE_ENV === 'production' || process.env.NODE_ENV === 'staging';
    res.cookie('session', sessionToken, {
        httpOnly: true,      // o JavaScript da página não lê
        secure: exposto,     // só HTTPS em produção
        sameSite: 'strict',  // não viaja em pedido vindo de outro site
        maxAge: 24 * 60 * 60 * 1000,
        path: '/',
    });
}

/**
 * O token no CORPO da resposta. Em produção a tela vive do cookie, e devolver
 * o token também no corpo o deixava ao alcance de qualquer script da página
 * no instante do login — o contrário do que o httpOnly protege (A02-2). Fora
 * de produção (túnel: o cookie não atravessa) o corpo continua levando o token.
 * SESSAO_TOKEN_NO_CORPO=true mantém o comportamento antigo numa instalação
 * cujo frontend não foi construído em modo cookie.
 */
function tokenParaOCorpo(sessionToken: string): string | undefined {
    const exposto = process.env.NODE_ENV === 'production' || process.env.NODE_ENV === 'staging';
    if (exposto && (process.env.SESSAO_TOKEN_NO_CORPO || '').toLowerCase() !== 'true') return undefined;
    return sessionToken;
}

/**
 * Resposta do login (senha ou Google): cookie de sessão, flags de acesso,
 * alerta de login, status de consentimento — ou o pedido de 2FA.
 */
async function responderLogin(
    req: Request,
    res: Response,
    result: Awaited<ReturnType<typeof UserService.login>>,
    email: string,
    deviceInfo: ReturnType<typeof deviceInfoDoLogin>,
): Promise<void> {

    if (result.requiresTwoFactor) {
        res.status(200).json({
            message: 'Login requer verificação em duas etapas',
            requiresTwoFactor: true,
            email: result.email,
            twoFactorMethods: (result as any).twoFactorMethods ?? ['mobile'],
            // Devolvido a /auth/2fa/verify-login e /auth/2fa/request-email-otp:
            // é o que prova que a senha desta conta foi conferida.
            twoFactorToken: (result as any).twoFactorToken,
        });
        return;
    }

    // Check if result has sessionToken (login successful)
    if ('sessionToken' in result && result.sessionToken) {
        gravarCookieDaSessao(res, result.sessionToken);

        // Resolve admin/legal/moderation status so the frontend can show tabs immediately.
        let isAdmin = false;
        let hasLegalAccess = false;
        let hasModerationAccess = false;
        let hasMensalidadesAccess = false;
        if (result.user?.id) {
            ({ isAdmin, hasLegalAccess, hasModerationAccess, hasMensalidadesAccess } = await resolveAccessFlags(String(result.user.id)));
        }

        logAuthenticatedAction(String(result.user!.id), req as any, 200, { deviceDetailId: (result as any).deviceDetailId ?? null, sessaoId: (result as any).sessionId ?? null }).catch(() => { /* non-fatal */ });

        sendLoginAlertEmail(email, {
            ip: getClientIP(req) ?? null,
            userAgent: deviceInfo.userAgent || null,
            timestamp: new Date(),
        }).catch(() => { /* non-fatal */ });

        const consentStatus = await TermsService.getUserConsentStatus(String(result.user!.id));
        const exclusaoPendente = await ContaExclusaoService.status(String(result.user!.id));

        await entregarAparelhoConhecido(req, res, String(result.user!.id), (result as any).deviceDetailId ?? null);
        res.status(200).json({
            message: 'Login realizado com sucesso',
            requiresTwoFactor: false,
            requiresPasswordChange: (result as any).requiresPasswordChange ?? false,
            requiresTwoFactorSetup: (result as any).requiresTwoFactorSetup ?? false,
            sessionToken: tokenParaOCorpo(result.sessionToken),
            user: { ...result.user, avatar_url: await UserProfileService.getCurrentAvatarUrl(String(result.user.id)).catch(() => null) },
            isAdmin,
            hasLegalAccess,
            hasModerationAccess,
            hasMensalidadesAccess,
            consentStatus,
            exclusaoPendente,
        });
    } else {
        // 2FA required
        res.status(200).json(result);
    }
}

/**
 * User login
 * POST /auth/login
 */
export const login = async (req: Request, res: Response): Promise<void> => {
    try {
        const { email, senha, captchaToken } = req.body;

        if (!email || !senha) {
            res.status(400).json({
                error: 'Dados obrigatórios ausentes',
                details: ['Email e senha são obrigatórios']
            });
            return;
        }

        // Verify captcha token
        const { validateCaptcha } = await import('../services/infra/captchaService');
        const captchaResult = await validateCaptcha(
            captchaToken,
            getClientIP(req)
        );
        
        if (!captchaResult.valid) {
            res.status(400).json({
                error: captchaResult.error || 'Verificação de segurança falhou'
            });
            return;
        }

        const deviceInfo = deviceInfoDoLogin(req);
        const result = await UserService.login(email, senha, deviceInfo);
        await responderLogin(req, res, result, email, deviceInfo);
    } catch (error) {
        handleServiceError(error, res);
    }
};

/**
 * Entrar com Google — POST /auth/google { credential }
 * Verifica o ID token, resolve/cria a conta pelo e-mail verificado e segue o
 * MESMO caminho do login por senha (sessão, aparelho, 2FA, consentimento).
 */
export const googleLogin = async (req: Request, res: Response): Promise<void> => {
    try {
        const identidade = await GoogleAuthService.verificar(req.body?.credential);
        const { usuarioId, criado } = await GoogleAuthService.encontrarOuCriarUsuario(identidade);
        const deviceInfo = deviceInfoDoLogin(req);
        const result = await UserService.loginComProvedor(usuarioId, deviceInfo);
        if (criado) {
            res.setHeader('x-conta-criada', '1');
        }
        await responderLogin(req, res, result, identidade.email, deviceInfo);
    } catch (error) {
        handleServiceError(error, res);
    }
};

/**
 * Logout current session
 * POST /auth/logout
 * Requires authentication
 */
export const logout = async (req: Request, res: Response): Promise<void> => {
    try {
        if (!req.user || !req.sessionToken) {
            res.status(401).json({ error: 'Usuário não autenticado' });
            return;
        }

        // Delete the current session
        await SecureSessionService.deleteSession(req.sessionToken);

        // Clear the session cookie
        res.clearCookie('session', {
            httpOnly: true,
            secure: process.env.NODE_ENV === 'production' || process.env.NODE_ENV === 'staging',
            sameSite: 'strict',
            path: '/'
        });

        res.status(200).json({ message: 'Logout realizado com sucesso' });
    } catch (error) {
        handleServiceError(error, res);
    }
};

/**
 * Logout from all devices
 * POST /auth/logout-all
 */
export const logoutAll = async (req: Request, res: Response): Promise<void> => {
    try {
        if (!req.user) {
            res.status(401).json({ error: 'Usuário não autenticado' });
            return;
        }

        await SecureSessionService.deleteAllUserSessions(String(req.user!.id));

        // Clear the session cookie on current device
        res.clearCookie('session', {
            httpOnly: true,
            secure: process.env.NODE_ENV === 'production' || process.env.NODE_ENV === 'staging',
            sameSite: 'strict',
            path: '/'
        });

        res.status(200).json({
            message: 'Logout realizado de todos os dispositivos com sucesso'
        });
    } catch (error) {
        handleServiceError(error, res);
    }
};

/**
 * Get current authenticated user
 * GET /auth/me
 */
export const getCurrentUser = async (req: Request, res: Response): Promise<void> => {
    try {
        if (!req.user) {
            res.status(401).json({ error: 'Usuário não autenticado' });
            return;
        }

        const { isAdmin, hasLegalAccess, hasModerationAccess, hasMensalidadesAccess } = await resolveAccessFlags(String(req.user.id));

        const consentStatus = await TermsService.getUserConsentStatus(req.user.id);
        // Avatar atual (foto "on display") — o seletor de lente mostra a pessoa, não só a inicial.
        const avatarUrl = await UserProfileService.getCurrentAvatarUrl(String(req.user.id)).catch(() => null);

        const exclusaoPendente = req.user.exclusao_solicitada_em ? ContaExclusaoService.descreverPedido(req.user.exclusao_solicitada_em) : null;

        res.status(200).json({ user: { ...req.user, avatar_url: avatarUrl }, isAdmin, hasLegalAccess, hasModerationAccess, hasMensalidadesAccess, consentStatus, exclusaoPendente });
    } catch (error) {
        handleServiceError(error, res);
    }
};

/**
 * Get user profile (requires authentication)
 * GET /auth/profile
 */
export const getUserProfile = async (req: Request, res: Response): Promise<void> => {
    try {
        if (!req.user) {
            res.status(401).json({ error: 'Usuário não autenticado' });
            return;
        }

        const profile = await UserService.getUserProfile(String(req.user!.id));

        res.status(200).json({ user: profile });
    } catch (error) {
        handleServiceError(error, res);
    }
};

/**
 * Verify email with token
 * POST /auth/verify-email { token, senha? }   (GET ?token= ainda aceito)
 *
 * Além do link, a confirmação exige prova da senha DAQUELE cadastro: o cookie
 * do navegador que cadastrou, ou a senha no corpo. Sem a prova a resposta é
 * 401 com code SENHA_NECESSARIA e a tela pede a senha.
 */
export const verifyEmail = async (req: Request, res: Response): Promise<void> => {
    try {
        const token = String(req.body?.token || req.query.token || '');
        const senha = typeof req.body?.senha === 'string' && req.body.senha ? req.body.senha : null;

        if (!token) {
            res.status(400).json({ error: 'Token é obrigatório' });
            return;
        }

        const result = verifyEmailVerifyToken(token);
        if (!result.valid || !result.userId) {
            res.status(400).json({
                error: 'Token inválido ou expirado',
                details: [result.reason]
            });
            return;
        }

        const userResponse = await UserService.confirmarEmail(result.userId, result.senhaId ?? null, {
            senha,
            mesmoNavegador: (senhaId) => marcaDoCadastroConfere(req.cookies?.cadastro, senhaId),
        });
        res.clearCookie('cadastro', { path: '/' });

        res.status(200).json({
            message: 'Email verificado com sucesso',
            user: userResponse
        });
    } catch (error) {
        handleServiceError(error, res);
    }
};

/**
 * Force change password — only allowed when the current password is a one-time password.
 * Does NOT require the current password to be sent.
 * POST /auth/force-change-password
 */
export const forceChangePassword = async (req: Request, res: Response): Promise<void> => {
    try {
        if (!req.user) {
            res.status(401).json({ error: 'Usuário não autenticado' });
            return;
        }

        const { novaSenha } = req.body;
        if (!novaSenha) {
            res.status(400).json({ error: 'Nova senha é obrigatória' });
            return;
        }

        const latest = await PasswordService.getLatestPassword(String(req.user!.id));
        if (!latest || !latest.is_one_time) {
            res.status(403).json({ error: 'Esta ação só é permitida para senhas temporárias' });
            return;
        }

        if (await PasswordService.isPasswordReused(String(req.user!.id), novaSenha)) {
            res.status(400).json({ error: 'Esta senha já foi utilizada recentemente. Por favor, escolha uma senha diferente.' });
            return;
        }

        await PasswordService.createPassword(String(req.user!.id), novaSenha);
        await encerrarOutrasSessoes(String(req.user!.id), req.sessionId);
        avisarSenhaAlterada(req, req.user.email, 'temporaria');
        // A troca revogou os aparelhos conhecidos da conta; quem trocou segue conhecida, com código novo.
        await entregarAparelhoConhecido(req, res, String(req.user!.id));
        res.status(200).json({ message: 'Senha alterada com sucesso' });
    } catch (error) {
        handleServiceError(error, res);
    }
};

/**
 * Change password (requires authentication)
 * PUT /auth/change-password
 */
export const changePassword = async (req: Request, res: Response): Promise<void> => {
    try {
        if (!req.user) {
            res.status(401).json({ error: 'Usuário não autenticado' });
            return;
        }

        const { senhaAtual, novaSenha } = req.body;

        if (!senhaAtual || !novaSenha) {
            res.status(400).json({
                error: 'Dados obrigatórios ausentes',
                details: ['Senha atual e nova senha são obrigatórias']
            });
            return;
        }

        const result = await PasswordService.changePassword(String(req.user!.id), { senhaAtual, novaSenha });
        // Quem trocou a senha porque desconfia de invasão espera que o invasor
        // caia: as outras sessões morrem; a que fez a troca continua.
        await encerrarOutrasSessoes(String(req.user!.id), req.sessionId);
        avisarSenhaAlterada(req, req.user.email, 'perfil');
        // A troca revogou os aparelhos conhecidos da conta; quem trocou segue conhecida, com código novo.
        await entregarAparelhoConhecido(req, res, String(req.user!.id));

        res.status(200).json(result);
    } catch (error) {
        handleServiceError(error, res);
    }
};

/**
 * Request password reset (public endpoint)
 * POST /auth/reset-password-request
 */
export const requestPasswordReset = async (req: Request, res: Response): Promise<void> => {
    try {
        const { email } = req.body;

        if (!email) {
            res.status(400).json({ error: 'Email é obrigatório' });
            return;
        }

        const deviceInfo = getDeviceInfoFromRequest(req);
        const result = await PasswordService.generatePasswordResetToken(email, deviceInfo);

        res.status(200).json(result);
    } catch (error) {
        handleServiceError(error, res);
    }
};

/**
 * Confere o link de redefinição SEM consumir e diz o que a tela precisa
 * pedir: só a senha nova, ou também o 2º fator (e quais métodos).
 * POST /auth/reset-password/etapa { token } (público)
 *
 * Desde 2026-10-13 a redefinição por e-mail respeita o 2FA da conta: quem
 * controla a caixa de e-mail não troca a senha sozinho se a conta tem o
 * aplicativo configurado. Os métodos são os mesmos do login
 * (metodosDeSegundoFator): com o aplicativo obrigatório, o e-mail não vale.
 */
export const resetPasswordEtapa = async (req: Request, res: Response): Promise<void> => {
    try {
        const { token } = req.body;
        const { valid, userId, reason } = await verifyPasswordResetToken(String(token ?? ''));
        if (!valid || !userId) {
            res.status(400).json({ valid: false, error: `Token inválido: ${reason || 'desconhecido'}` });
            return;
        }
        res.status(200).json({ valid: true, metodos: await getMetodosDeSegundoFator(userId) });
    } catch (error) {
        handleServiceError(error, res);
    }
};

/**
 * Envia o código por e-mail para a redefinição de senha de uma conta cujo
 * 2FA aceita e-mail. O link de redefinição é a prova de posse da etapa.
 * POST /auth/reset-password/request-email-otp { token } (público)
 */
export const resetPasswordRequestEmailOtp = async (req: Request, res: Response): Promise<void> => {
    try {
        const { token } = req.body;
        const { valid, userId } = await verifyPasswordResetToken(String(token ?? ''));
        if (!valid || !userId) {
            res.status(400).json({ error: 'Token inválido ou expirado' });
            return;
        }
        const metodos = await getMetodosDeSegundoFator(userId);
        if (!metodos.includes('email')) {
            res.status(400).json({ error: 'O código por e-mail não está disponível para esta conta.' });
            return;
        }
        const user = await prisma.usuario.findUnique({ where: { id: userId }, select: { id: true, email: true } });
        if (!user) { res.status(400).json({ error: 'Token inválido ou expirado' }); return; }
        await TwoFactorService.emitirOtpPorEmail(user);
        res.status(200).json({ message: 'Código enviado para o seu e-mail.' });
    } catch (error) {
        handleServiceError(error, res);
    }
};

/**
 * Reset password with token (public endpoint)
 * POST /auth/reset-password { token, novaSenha, metodo?, codigo? }
 */
export const resetPassword = async (req: Request, res: Response): Promise<void> => {
    try {
        const { token, novaSenha, metodo, codigo } = req.body;

        if (!token || !novaSenha) {
            res.status(400).json({ error: 'Token e nova senha são obrigatórios' });
            return;
        }

        // Confere o token SEM consumir: uma senha recusada (repetida) não pode
        // queimar o link. O consumo — atômico, uso único — acontece dentro do
        // resetPassword, depois das validações e antes de gravar a senha.
        const { valid, userId, tokenId, reason } = await verifyPasswordResetToken(token);
        if (!valid || !userId || !tokenId) {
            res.status(400).json({ error: `Token inválido: ${reason || 'desconhecido'}` });
            return;
        }

        // 2º fator (2026-10-13): o link prova posse do e-mail, não da conta.
        // Com 2FA ativo, a senha nova só entra com um código válido — e o
        // código errado conta como tentativa de login, para o mesmo bloqueio
        // por conta que protege o login (um OTP de 6 dígitos não pode ser
        // adivinhado à força).
        const metodos = await getMetodosDeSegundoFator(userId);
        if (metodos.length > 0) {
            const metodoPedido = metodo === 'email' ? 'email' : 'mobile';
            if (!codigo) {
                res.status(400).json({
                    error: 'Esta conta tem verificação em duas etapas: informe o código para redefinir a senha.',
                    code: 'TWO_FACTOR_REQUIRED',
                    metodos,
                });
                return;
            }
            if (!metodos.includes(metodoPedido)) {
                res.status(400).json({ error: 'Este método de verificação não está disponível para esta conta.', metodos });
                return;
            }
            const lockout = await LoginAttemptService.checkLockoutStatus(userId);
            if (lockout.isLocked) {
                res.status(429).json({
                    error: 'Conta temporariamente bloqueada por excesso de tentativas. Tente novamente mais tarde.',
                    code: 'TOO_MANY_ATTEMPTS',
                    retryAfter: LoginAttemptService.secondsUntil(lockout.lockoutUntil!),
                });
                return;
            }
            const { deviceDetailId } = await getDeviceDetailFromRequest(req);
            const conferido = await TwoFactorService.conferirCodigo(userId, metodoPedido, String(codigo));
            if (!conferido.ok) {
                const conta = await prisma.usuario.findUnique({ where: { id: userId }, select: { email: true } });
                await prisma.twoFactorAttempt.create({
                    data: {
                        usuario_id:       userId,
                        device_detail_id: deviceDetailId,
                        attempt_type:     'password_reset',
                        method:           metodoPedido === 'email' ? 'email' : 'app',
                        success:          false,
                        failure_reason:   'Invalid 2FA token',
                    },
                });
                await LoginAttemptService.recordLoginAttempt({
                    ip_address: getClientIP(req) ?? null,
                    porta_origem: getClientPort(req),
                    usuario_id: userId,
                    email: conta?.email ?? '',
                    success: false,
                    failure_reason: 'invalid_2fa_token',
                    device_detail_id: deviceDetailId || undefined,
                });
                const lock = await LoginAttemptService.lockIfThresholdReached(userId, deviceDetailId, {
                    ipAddress: getClientIP(req) || null,
                    endpoint: req.path,
                });
                if (lock.locked) {
                    res.status(429).json({
                        error: `Muitas tentativas. Conta temporariamente bloqueada por ${LoginAttemptService.LOCKOUT_DURATION_MINUTES} minutos.`,
                        code: 'TOO_MANY_ATTEMPTS',
                        retryAfter: LoginAttemptService.secondsUntil(lock.lockedUntil!),
                    });
                    return;
                }
                res.status(401).json({ error: 'Código de verificação inválido', code: 'INVALID_2FA_CODE' });
                return;
            }
            await prisma.twoFactorAttempt.create({
                data: {
                    usuario_id:       userId,
                    device_detail_id: deviceDetailId,
                    attempt_type:     'password_reset',
                    method:           metodoPedido === 'email' ? 'email' : 'app',
                    success:          true,
                },
            });
        }

        const deviceInfo = getDeviceInfoFromRequest(req);
        await PasswordService.resetPassword(userId, novaSenha, undefined, deviceInfo, async () => {
            if (!(await consumeToken(tokenId))) throw new ValidationError('Token inválido: já utilizado');
        });

        // Redefinir a senha é o gesto de quem perdeu o controle da conta:
        // toda sessão aberta cai (inclusive a de um invasor) e os outros links
        // de reset pendentes deixam de valer.
        await SecureSessionService.revokeAllUserSessions(userId, userId);
        await revokeAllUserPasswordResetTokens(userId, userId);

        const dona = await prisma.usuario.findUnique({ where: { id: userId }, select: { email: true } });
        if (dona?.email) avisarSenhaAlterada(req, dona.email, 'redefinicao');

        res.status(200).json({ message: 'Senha redefinida com sucesso' });
    } catch (error) {
        handleServiceError(error, res);
    }
};

/**
 * DELETE /auth/me — exige autenticação.
 * Registra o PEDIDO de exclusão (carência de 30 dias, D57): encerra as sessões,
 * tira os anúncios da vitrine e avisa por e-mail. O apagamento de verdade
 * (UserService.deleteUser, que retém dados fiscais por 6 anos e logs por
 * 2 anos) acontece na varredura diária do ContaExclusaoService.
 */
export const deleteMyAccount = async (req: Request, res: Response): Promise<void> => {
    try {
        if (!req.user) {
            res.status(401).json({ error: 'Não autenticado' });
            return;
        }
        // 2026-10-21: a senha prova que é a dona, não só alguém com a sessão
        // aberta. Conta sem senha (entrou só pelo Google) não tem o que
        // conferir — segue como antes.
        const passwordRecord = await PasswordService.getLatestPassword(String(req.user.id));
        if (passwordRecord) {
            const senha = typeof req.body?.senha === 'string' ? req.body.senha : '';
            if (!senha) {
                res.status(400).json({ error: 'Senha é obrigatória para pedir o apagamento da conta' });
                return;
            }
            if (!(await PasswordService.verifyPassword(senha, passwordRecord.senha_hash))) {
                res.status(401).json({ error: 'Senha incorreta' });
                return;
            }
        }
        const pedido = await ContaExclusaoService.solicitar(String(req.user.id), getClientIP(req) ?? null);

        const base = (process.env.FRONTEND_BASE_URL || 'http://localhost:5173').replace(/\/+$/, '');
        sendExclusaoAgendadaEmail(req.user.email, { executaEm: pedido.executa_em, loginUrl: `${base}/login` })
            .catch(() => { /* non-fatal */ });

        res.status(200).json({
            message: `Sua conta será apagada em ${pedido.executa_em.toLocaleDateString('pt-BR')}. Para desistir, entre de novo até lá.`,
            exclusao: pedido,
        });
    } catch (error) {
        handleServiceError(error, res);
    }
};

/** POST /auth/me/exclusao/cancelar — desfaz o pedido dentro da carência. */
export const cancelMyAccountDeletion = async (req: Request, res: Response): Promise<void> => {
    try {
        if (!req.user) {
            res.status(401).json({ error: 'Não autenticado' });
            return;
        }
        await ContaExclusaoService.cancelar(String(req.user.id), getClientIP(req) ?? null);
        res.status(200).json({ message: 'Pedido de exclusão cancelado. Sua conta continua.' });
    } catch (error) {
        handleServiceError(error, res);
    }
};

/**
 * Cópia dos dados pessoais do titular (LGPD art. 18 — acesso e portabilidade).
 * GET /auth/me/dados — exige autenticação. Devolve um JSON como download
 * (Content-Disposition: attachment). BigInt (tamanho de arquivo) vira string
 * porque JSON.stringify não serializa BigInt. Ver UserService.exportUserData.
 */
export const exportMyData = async (req: Request, res: Response): Promise<void> => {
    try {
        if (!req.user) {
            res.status(401).json({ error: 'Não autenticado' });
            return;
        }

        const dados = await UserService.exportUserData(String(req.user.id));
        const dia = new Date().toISOString().slice(0, 10);
        const json = JSON.stringify(dados, (_k, v) => (typeof v === 'bigint' ? v.toString() : v), 2);

        res.status(200)
            .setHeader('Content-Type', 'application/json; charset=utf-8')
            .setHeader('Content-Disposition', `attachment; filename="meus-dados-feirinha-${dia}.json"`)
            .setHeader('Cache-Control', 'no-store')
            .send(json);
    } catch (error) {
        handleServiceError(error, res);
    }
};

// ============================================================================
// TWO-FACTOR AUTHENTICATION CONTROLLERS
// ============================================================================

export const setup2FA = async (req: Request, res: Response): Promise<void> => {
    try {
        if (!req.user) {
            res.status(401).json({ error: 'Não autenticado' });
            return;
        }

        const { senha } = req.body;
        if (!senha) {
            res.status(400).json({ error: 'Senha é obrigatória para ativar o 2FA' });
            return;
        }

        const passwordRecord = await PasswordService.getLatestPassword(String(req.user!.id));
        if (!passwordRecord) {
            res.status(404).json({ error: 'Usuário não encontrado' });
            return;
        }

        const validPassword = await PasswordService.verifyPassword(senha, passwordRecord.senha_hash);
        if (!validPassword) {
            await prisma.twoFactorAttempt.create({
                data: {
                    usuario_id:   String(req.user!.id),
                    attempt_type: 'setup',
                    success:      false,
                    failure_reason: 'Invalid password',
                }
            });
            res.status(401).json({ error: 'Senha incorreta' });
            return;
        }

        // 2026-10-21: com o TOTP JÁ ativo, reconfigurar é o mesmo que desligar —
        // esta rota troca o segredo, zera os códigos de backup e grava
        // enabled=false. Só com a senha, uma sessão roubada contornava a
        // trava da desativação (senha + código). Exige o código do aparelho
        // (ou um de backup), como /auth/2fa/disable.
        if (await getMobileEnabled(String(req.user!.id))) {
            const { codigo } = req.body;
            if (!codigo) {
                res.status(400).json({ error: 'O 2FA já está ativo: informe o código do aplicativo (ou um código de backup) para reconfigurar' });
                return;
            }
            const conferido = await TwoFactorService.conferirCodigo(String(req.user!.id), 'mobile', String(codigo));
            if (!conferido.ok) {
                await prisma.twoFactorAttempt.create({
                    data: { usuario_id: String(req.user!.id), attempt_type: 'setup', success: false, failure_reason: 'Invalid 2FA token' },
                });
                res.status(401).json({ error: 'Código do aplicativo inválido' });
                return;
            }
        }

        // Get device detail for audit trail
        const { deviceDetailId } = await getDeviceDetailFromRequest(req);

        // Fetch latest name for the authenticator account label
        const nameRow = await prisma.usuarioNome.findFirst({
            where:   { usuario_id: String(req.user!.id) },
            orderBy: { timestamp: 'desc' },
            select:  { nome: true },
        });
        const displayName = nameRow?.nome || req.user.email;

        // Generate secret
        const secret = speakeasy.generateSecret({ length: 20 });
        const otpauthUrl = speakeasy.otpauthURL({
            secret: secret.base32,
            label: displayName,
            issuer: 'Feirinha',
            encoding: 'base32',
        });

        // Generate backup codes (10 codes)
        const backupCodes = [];
        for (let i = 0; i < 10; i++) {
            backupCodes.push(gerarCodigoDeBackup());
        }

        // Hash backup codes before storing
        const hashedCodes = await Promise.all(
            backupCodes.map(code => bcrypt.hash(code, 10))
        );

        // Store secret and hashed backup codes (not enabled yet); clear any previously used list.
        // Also write an explicit enabled=false history row so the legacy two_factor_secret
        // fallback in getMobileEnabled cannot incorrectly report mobile 2FA as active before
        // the user completes verifySetup2FA.
        await prisma.usuario.update({
            where: { id: req.user!.id },
            data: {
                two_factor_secret: cifrarSemente(secret.base32),
                two_factor_backup_codes: JSON.stringify(hashedCodes),
                two_factor_used_backup_codes: null,
            }
        });
        await setTwoFactorEnabled(String(req.user!.id), false, String(req.user!.id));

        // Generate QR code as Data URL
        const qrCodeDataURL = await QRCode.toDataURL(otpauthUrl);

        // Log attempt with device detail
        await prisma.twoFactorAttempt.create({
            data: {
                usuario_id: String(req.user!.id),
                device_detail_id: deviceDetailId,
                attempt_type: 'setup',
                success: true
            }
        });

        res.status(200).json({
            message: '2FA configurado com sucesso. Escaneie o código QR e verifique para ativar.',
            secret: secret.base32,
            qrCodeUrl: qrCodeDataURL,
            backupCodes: backupCodes // Return plain codes to user (only shown once)
        });
    } catch (error) {
        handleServiceError(error, res);
    }
};

export const verifySetup2FA = async (req: Request, res: Response): Promise<void> => {
    try {
        if (!req.user) {
            res.status(401).json({ error: 'Não autenticado' });
            return;
        }

        const { token } = req.body;
        if (!token) {
            res.status(400).json({ error: 'Token é obrigatório' });
            return;
        }

        // Get device detail for audit trail
        const { deviceDetailId } = await getDeviceDetailFromRequest(req);

        // Get user's secret
        const user = await prisma.usuario.findUnique({
            where: { id: req.user!.id },
            select: { two_factor_secret: true }
        });

        if (!user?.two_factor_secret) {
            res.status(400).json({ error: '2FA não foi configurado. Execute setup primeiro.' });
            return;
        }

        // Verify token
        // ±30 s de folga de relógio; o código aceito não vale de novo (A07-9).
        const verified = await conferirTotp(String(req.user!.id), user.two_factor_secret, token);

        if (!verified) {
            await prisma.twoFactorAttempt.create({
                data: {
                    usuario_id: String(req.user!.id),
                    device_detail_id: deviceDetailId,
                    attempt_type: 'verify',
                    success: false,
                    failure_reason: 'Invalid TOTP token'
                }
            });

            res.status(401).json({ error: 'Token inválido' });
            return;
        }

        // Enable 2FA (write history row)
        await setTwoFactorEnabled(String(req.user!.id), true, String(req.user!.id));

        // Log success with device detail
        await prisma.twoFactorAttempt.create({
            data: {
                usuario_id: String(req.user!.id),
                device_detail_id: deviceDetailId,
                attempt_type: 'verify',
                success: true
            }
        });

        res.status(200).json({
            message: '2FA ativado com sucesso!'
        });
    } catch (error) {
        handleServiceError(error, res);
    }
};

/**
 * Resolve a conta de uma requisição da 2ª etapa do login a partir do token de
 * etapa pendente (emitido quando a senha/provedor conferiu). É a ÚNICA forma
 * de dizer "de quem é este código": o e-mail no corpo não é aceito, porque
 * qualquer pessoa sabe o e-mail de outra.
 */
async function contaDaEtapaPendente(req: Request) {
    const pendente = TwoFactorPendingService.verificar(req.body?.twoFactorToken);
    if (!pendente.valid || !pendente.userId) return null;
    const user = await prisma.usuario.findUnique({
        where: { id: pendente.userId },
        select: {
            id: true,
            email: true,
            username_slug: true,
            banned: true,
            deleted_at: true,
            two_factor_secret: true,
            two_factor_backup_codes: true,
            two_factor_used_backup_codes: true,
        },
    });
    if (!user || user.banned || user.deleted_at) return null;
    const [mobileEnabled, mobileRequired, emailEnabled] = await Promise.all([
        getMobileEnabled(user.id),
        getMobileRequired(user.id),
        getEmailTwoFactorEnabled(user.id),
    ]);
    const metodos = metodosDeSegundoFator({ mobileEnabled, mobileRequired, emailEnabled });
    return { user, metodos, nonce: pendente.nonce!, exp: pendente.exp! };
}

const ETAPA_PENDENTE_INVALIDA = 'Sessão de verificação expirada. Faça login novamente.';

/**
 * Request a one-time 2FA code sent to the user's email.
 * POST /auth/2fa/request-email-otp { twoFactorToken }
 * Só para quem acabou de passar pela senha (token de etapa pendente) e tem o
 * 2FA por e-mail como método aceito para a conta.
 */
export const requestEmailOtp = async (req: Request, res: Response): Promise<void> => {
    try {
        const conta = await contaDaEtapaPendente(req);
        if (!conta) {
            res.status(401).json({ error: ETAPA_PENDENTE_INVALIDA, code: 'TWO_FACTOR_STEP_EXPIRED' });
            return;
        }
        const { user, metodos } = conta;
        if (!metodos.includes('email')) {
            res.status(400).json({ error: 'O código por e-mail não está disponível para esta conta.' });
            return;
        }
        if (!otpPorEmailPermitido(user.id)) {
            res.status(429).json({ error: OTP_EMAIL_LIMITE_MSG });
            return;
        }

        await TwoFactorService.emitirOtpPorEmail(user);

        res.status(200).json({ message: 'Código enviado para o seu e-mail.' });
    } catch (error) {
        handleServiceError(error, res);
    }
};

/**
 * Código por e-mail para quem JÁ ESTÁ logado e vai desativar o 2FA por
 * e-mail (2026-10-13). Só para contas com esse método ativo.
 * POST /auth/2fa/email/request-otp (autenticado)
 */
export const requestEmailOtpAutenticado = async (req: Request, res: Response): Promise<void> => {
    try {
        if (!req.user) { res.status(401).json({ error: 'Não autenticado' }); return; }
        const userId = String(req.user.id);
        if (!(await getEmailTwoFactorEnabled(userId))) {
            res.status(400).json({ error: 'O 2FA por e-mail não está ativo nesta conta.' });
            return;
        }
        if (!otpPorEmailPermitido(userId)) {
            res.status(429).json({ error: OTP_EMAIL_LIMITE_MSG });
            return;
        }
        await TwoFactorService.emitirOtpPorEmail({ id: userId, email: req.user.email });
        res.status(200).json({ message: 'Código enviado para o seu e-mail.' });
    } catch (error) {
        handleServiceError(error, res);
    }
};

export const verifyLogin2FA = async (req: Request, res: Response): Promise<void> => {
    // A07-6: uma tentativa por vez para a mesma conta (ver utils/filaPorChave).
    let sairDaFila: (() => void) | null = null;
    try {
        const { method: requestedMethod } = req.body;
        const token = typeof req.body?.token === 'string' ? req.body.token.trim() : '';

        if (!token || token.length > 64) {
            res.status(400).json({ error: 'Código é obrigatório' });
            return;
        }

        // A conta vem do token de etapa pendente, nunca do e-mail no corpo:
        // sem ele, esta rota aceitava { email, código } de quem nunca conferiu
        // a senha.
        const conta = await contaDaEtapaPendente(req);
        if (!conta || conta.metodos.length === 0) {
            res.status(401).json({ error: ETAPA_PENDENTE_INVALIDA, code: 'TWO_FACTOR_STEP_EXPIRED' });
            return;
        }
        const { user, metodos } = conta;
        sairDaFila = await entrarNaFila(`2fa:${user.id}`);
        const normalizedEmail = user.email;

        // Get device detail for audit trail
        const { deviceDetailId, deviceInfo } = await getDeviceDetailFromRequest(req);

        // Um método que a conta não aceita não é tentado (e-mail para quem só
        // tem o aplicativo, ou para quem o aplicativo é obrigatório).
        if (requestedMethod === 'email' ? !metodos.includes('email') : !metodos.includes('mobile')) {
            res.status(400).json({ error: 'Este método de verificação não está disponível para esta conta.' });
            return;
        }

        // Per-account throttling: a locked account cannot complete 2FA login.
        const lockoutStatus = await LoginAttemptService.checkLockoutStatus(user.id, lerAparelhoToken(req));
        if (lockoutStatus.isLocked) {
            res.status(429).json({
                error: 'Conta temporariamente bloqueada por excesso de tentativas. Tente novamente mais tarde.',
                code: 'TOO_MANY_ATTEMPTS',
                retryAfter: LoginAttemptService.secondsUntil(lockoutStatus.lockoutUntil!),
            });
            return;
        }

        let verified = false;
        let method: 'totp' | 'backup_code' | 'email_otp' = 'totp';

        if (requestedMethod === 'email') {
            // ── Email OTP path ──────────────────────────────────────────────
            const otpRecord = await prisma.twoFactorEmailOtp.findFirst({
                where: {
                    usuario_id: user.id,
                    used_at:    null,
                    expires_at: { gt: new Date() },
                },
                orderBy: { created_at: 'desc' },
            });

            if (otpRecord) {
                const match = await bcrypt.compare(String(token), otpRecord.code_hash);
                if (match) {
                    verified = true;
                    method = 'email_otp';
                    await prisma.twoFactorEmailOtp.update({
                        where: { id: otpRecord.id },
                        data:  { used_at: new Date() },
                    });
                }
            }
        } else {
            // ── Authenticator app / backup code path ─────────────────────────
            if (!user.two_factor_secret) {
                res.status(401).json({ error: 'Credenciais inválidas para 2FA' });
                return;
            }

            // Try TOTP first
            verified = await conferirTotp(user.id, user.two_factor_secret, token);

            // If TOTP fails, check active backup codes
            if (!verified && user.two_factor_backup_codes) {
                const storedCodes: string[] = JSON.parse(user.two_factor_backup_codes);

                for (let i = 0; i < storedCodes.length; i++) {
                    const match = await bcrypt.compare(token, storedCodes[i]);
                    if (match) {
                        verified = true;
                        method = 'backup_code';

                        storedCodes.splice(i, 1);

                        const usedHash = await bcrypt.hash(token, 10);
                        const updatedUsed = [
                            ...(user.two_factor_used_backup_codes ? JSON.parse(user.two_factor_used_backup_codes) : []),
                            usedHash,
                        ];

                        await prisma.usuario.update({
                            where: { id: user.id },
                            data: {
                                two_factor_backup_codes:      JSON.stringify(storedCodes),
                                two_factor_used_backup_codes: JSON.stringify(updatedUsed),
                            }
                        });
                        break;
                    }
                }
            }

            // Replay check for used backup codes
            if (!verified && user.two_factor_used_backup_codes) {
                const usedCodes: string[] = JSON.parse(user.two_factor_used_backup_codes);
                for (const usedHash of usedCodes) {
                    if (await bcrypt.compare(token, usedHash)) {
                        res.status(401).json({ error: 'Este código de backup já foi utilizado. Use outro código de backup ou o seu aplicativo autenticador.' });
                        return;
                    }
                }
            }
        }

        if (!verified) {
            const failedTfa = await prisma.twoFactorAttempt.create({
                data: {
                    usuario_id:      String(user.id),
                    device_detail_id: deviceDetailId,
                    attempt_type:    'login',
                    method:          requestedMethod === 'email' ? 'email' : 'app',
                    success:         false,
                    failure_reason:  'Invalid 2FA token',
                }
            });

            ActivityLogService.logActivity({
                usuarioId:     String(user.id),
                ipAddress:     getClientIP(req) || null,
                httpMethod:    req.method,
                endpoint:      req.path,
                statusCode:    401,
                touchedTables: [{ tableName: 'two_factor_attempt', rowId: failedTfa.id, operation: 'create' }],
            }).catch(() => { /* non-fatal */ });

            // A failed 2FA challenge is a failed login attempt: it feeds the same
            // per-account throttle so a 6-digit OTP cannot be brute-forced.
            await LoginAttemptService.recordLoginAttempt({
                ip_address: getClientIP(req) ?? null,
                porta_origem: getClientPort(req),
                usuario_id: user.id,
                email: normalizedEmail,
                success: false,
                failure_reason: 'invalid_2fa_token',
                device_detail_id: deviceDetailId || undefined,
                aparelho_token: lerAparelhoToken(req),
            });
            const lock = await LoginAttemptService.lockIfThresholdReached(user.id, deviceDetailId, {
                ipAddress: getClientIP(req) || null,
                endpoint: req.path,
            }, lerAparelhoToken(req));
            if (lock.locked) {
                res.status(429).json({
                    error: `Muitas tentativas. Conta temporariamente bloqueada por ${LoginAttemptService.LOCKOUT_DURATION_MINUTES} minutos.`,
                    code: 'TOO_MANY_ATTEMPTS',
                    retryAfter: LoginAttemptService.secondsUntil(lock.lockedUntil!),
                });
                return;
            }

            res.status(401).json({ error: 'Token inválido' });
            return;
        }

        // Record successful login attempt (2FA completion counts as login success)
        const loginAttempt = await LoginAttemptService.recordLoginAttempt({
            ip_address: getClientIP(req) ?? null,
            porta_origem: getClientPort(req),
            usuario_id: user.id,
            email: normalizedEmail,
            success: true,
            device_detail_id: deviceDetailId || undefined,
            aparelho_token: lerAparelhoToken(req),
        });

        // Record successful 2FA attempt with method
        const attemptType = method === 'backup_code' ? 'backup_code_login' : 'login';
        const twoFactorAttempt = await prisma.twoFactorAttempt.create({
            data: {
                usuario_id:       String(user.id),
                device_detail_id: deviceDetailId,
                attempt_type:     attemptType,
                method:           method === 'email_otp' ? 'email' : method === 'backup_code' ? 'backup_code' : 'app',
                success:          true,
            }
        });

        if (!deviceInfo?.userAgent) {
            res.status(400).json({ error: 'Informações de dispositivo são obrigatórias' });
            return;
        }

        // 2FA concluído: este token de etapa pendente não abre outra sessão.
        TwoFactorPendingService.consumir(conta.nonce, conta.exp);

        // Create session with full audit trail (login attempt + 2FA attempt)
        const { sessionToken } = await SecureSessionService.createSession(
            user.id,
            deviceInfo,
            {
                loginAttemptId: loginAttempt.id,
                twoFactorAttemptId: twoFactorAttempt.id
            }
        );

        const [latestPassword, fullUser] = await Promise.all([
            PasswordService.getLatestPassword(user.id),
            UserService.getUsuarioById(user.id),
        ]);
        const requiresPasswordChange = latestPassword?.is_one_time ?? false;

        // Resolve admin / legal / moderation status
        const { isAdmin, hasLegalAccess, hasModerationAccess, hasMensalidadesAccess } = await resolveAccessFlags(String(user.id));

        // Check if this device is already trusted
        let deviceAlreadyTrusted = false;
        if (deviceDetailId) {
            const trust = await prisma.usuarioTrustedDevice.findFirst({
                where: {
                    usuario_id: String(user.id),
                    device_detail_id: deviceDetailId,
                    untrusted_at: null,
                },
                select: { id: true },
            });
            deviceAlreadyTrusted = trust !== null;
        }

        sendLoginAlertEmail(user.email, {
            ip: getClientIP(req) ?? null,
            userAgent: deviceInfo?.userAgent || null,
            timestamp: new Date(),
        }).catch(() => { /* non-fatal */ });

        await entregarAparelhoConhecido(req, res, String(user.id), deviceDetailId);
        gravarCookieDaSessao(res, sessionToken);
        res.status(200).json({
            message: '2FA verificado com sucesso',
            requiresPasswordChange,
            requiresTwoFactor: false,
            sessionToken: tokenParaOCorpo(sessionToken),
            user: fullUser,
            isAdmin,
            hasLegalAccess,
            hasModerationAccess,
            hasMensalidadesAccess,
            deviceAlreadyTrusted,
        });
    } catch (error) {
        handleServiceError(error, res);
    } finally {
        sairDaFila?.();
    }
};

export const disable2FA = async (req: Request, res: Response): Promise<void> => {
    try {
        if (!req.user) {
            res.status(401).json({ error: 'Não autenticado' });
            return;
        }

        const { senha, codigo } = req.body;

        if (!senha) {
            res.status(400).json({ error: 'Senha é obrigatória para desativar 2FA' });
            return;
        }
        // 2026-10-13: a senha prova quem está logado; o código prova que a
        // pessoa ainda tem o aparelho. Sem os dois, uma sessão roubada com a
        // senha em mãos removia o 2FA antes de qualquer outra coisa.
        if (!codigo) {
            res.status(400).json({ error: 'O código do aplicativo (ou um código de backup) é obrigatório para desativar o 2FA' });
            return;
        }

        const usuarioId = String(req.user!.id);
        const { deviceDetailId } = await getDeviceDetailFromRequest(req);

        // Verify password before delegating to the service
        const passwordRecord = await PasswordService.getLatestPassword(usuarioId);
        if (!passwordRecord) {
            res.status(404).json({ error: 'Usuário não encontrado' });
            return;
        }

        const registrarFalha = async (motivo: string) => {
            const failedDisable = await prisma.twoFactorAttempt.create({
                data: {
                    usuario_id: usuarioId,
                    device_detail_id: deviceDetailId,
                    attempt_type: 'disable',
                    success: false,
                    failure_reason: motivo,
                }
            });
            ActivityLogService.logActivity({
                usuarioId,
                sessaoId:      req.sessionId ?? null,
                ipAddress:     getClientIP(req) || null,
                httpMethod:    req.method,
                endpoint:      req.path,
                statusCode:    401,
                touchedTables: [{ tableName: 'two_factor_attempt', rowId: failedDisable.id, operation: 'create' }],
            }).catch(() => { /* non-fatal */ });
        };

        const validPassword = await PasswordService.verifyPassword(senha, passwordRecord.senha_hash);
        if (!validPassword) {
            await registrarFalha('Invalid password');
            res.status(401).json({ error: 'Senha incorreta' });
            return;
        }

        const conferido = await TwoFactorService.conferirCodigo(usuarioId, 'mobile', String(codigo));
        if (!conferido.ok) {
            await registrarFalha('Invalid 2FA token');
            res.status(401).json({ error: 'Código do aplicativo inválido' });
            return;
        }

        await TwoFactorService.disableTwoFactor(usuarioId, deviceDetailId || undefined);

        const successDisable = await prisma.twoFactorAttempt.create({
            data: {
                usuario_id:      usuarioId,
                device_detail_id: deviceDetailId,
                attempt_type:    'disable',
                success:         true,
            }
        });

        ActivityLogService.logActivity({
            usuarioId,
            sessaoId:      req.sessionId ?? null,
            ipAddress:     getClientIP(req) || null,
            httpMethod:    req.method,
            endpoint:      req.path,
            statusCode:    200,
            touchedTables: [{ tableName: 'two_factor_attempt', rowId: successDisable.id, operation: 'create' }],
        }).catch(() => { /* non-fatal */ });

        res.status(200).json({ message: '2FA desativado com sucesso' });
    } catch (error) {
        handleServiceError(error, res);
    }
};

export const regenerateBackupCodes = async (req: Request, res: Response): Promise<void> => {
    try {
        if (!req.user) {
            res.status(401).json({ error: 'Não autenticado' });
            return;
        }

        const { senha, codigo } = req.body;
        if (!senha) {
            res.status(400).json({ error: 'Senha é obrigatória para gerar novos códigos de backup' });
            return;
        }
        // 2026-10-21: códigos novos passam o 2FA em qualquer login futuro —
        // valem tanto quanto o aparelho. Senha + código, como na desativação.
        if (!codigo) {
            res.status(400).json({ error: 'O código do aplicativo (ou um código de backup) é obrigatório para gerar novos códigos' });
            return;
        }

        const passwordRecord = await PasswordService.getLatestPassword(String(req.user!.id));
        if (!passwordRecord) {
            res.status(404).json({ error: 'Usuário não encontrado' });
            return;
        }

        const validPassword = await PasswordService.verifyPassword(senha, passwordRecord.senha_hash);
        if (!validPassword) {
            res.status(401).json({ error: 'Senha incorreta' });
            return;
        }

        const twoFactorEnabled = await getTwoFactorEnabled(String(req.user!.id));
        if (!twoFactorEnabled) {
            res.status(400).json({ error: '2FA não está ativado' });
            return;
        }

        const conferido = await TwoFactorService.conferirCodigo(String(req.user!.id), 'mobile', String(codigo));
        if (!conferido.ok) {
            await prisma.twoFactorAttempt.create({
                data: { usuario_id: String(req.user!.id), attempt_type: 'backup_regen', success: false, failure_reason: 'Invalid 2FA token' },
            });
            res.status(401).json({ error: 'Código do aplicativo inválido' });
            return;
        }

        // Generate new backup codes
        const backupCodes = [];
        for (let i = 0; i < 10; i++) {
            backupCodes.push(gerarCodigoDeBackup());
        }

        // Hash backup codes
        const hashedCodes = await Promise.all(
            backupCodes.map(code => bcrypt.hash(code, 10))
        );

        // Update user — also clear used-codes list since all codes are new
        await prisma.usuario.update({
            where: { id: req.user!.id },
            data: {
                two_factor_backup_codes: JSON.stringify(hashedCodes),
                two_factor_used_backup_codes: null,
            }
        });

        const { deviceDetailId } = await getDeviceDetailFromRequest(req);

        const successRegen = await prisma.twoFactorAttempt.create({
            data: {
                usuario_id:      String(req.user!.id),
                device_detail_id: deviceDetailId,
                attempt_type:    'regenerate_backup_codes',
                success:         true,
            }
        });

        ActivityLogService.logActivity({
            usuarioId:     String(req.user!.id),
            sessaoId:      req.sessionId ?? null,
            ipAddress:     getClientIP(req) || null,
            httpMethod:    req.method,
            endpoint:      req.path,
            statusCode:    200,
            touchedTables: [{ tableName: 'two_factor_attempt', rowId: successRegen.id, operation: 'create' }],
        }).catch(() => { /* non-fatal */ });

        res.status(200).json({
            message: 'Novos códigos de backup gerados com sucesso',
            backupCodes: backupCodes
        });
    } catch (error) {
        handleServiceError(error, res);
    }
};

export const get2FAStatus = async (req: Request, res: Response): Promise<void> => {
    try {
        if (!req.user) {
            res.status(401).json({ error: 'Não autenticado' });
            return;
        }

        const user = await prisma.usuario.findUnique({
            where: { id: req.user!.id },
            select: { two_factor_backup_codes: true }
        });

        if (!user) {
            res.status(404).json({ error: 'Usuário não encontrado' });
            return;
        }

        const status = await get2FAHistoryStatus(String(req.user!.id));
        const backupCodesCount = user.two_factor_backup_codes 
            ? JSON.parse(user.two_factor_backup_codes).length 
            : 0;

        res.status(200).json({
            enabled:          status.enabled,
            required:         status.required,
            mobile_enabled:   status.mobile_enabled,
            mobile_required:  status.mobile_required,
            email_enabled:    status.email_enabled,
            backupCodesRemaining: backupCodesCount,
            // D166: a tela mostra "Cadastrar senha" a quem entrou só pelo Google.
            tem_senha: !!(await PasswordService.getLatestPassword(String(req.user!.id))),
        });
    } catch (error) {
        handleServiceError(error, res);
    }
};

/**
 * Enable email 2FA for the authenticated user.
 * POST /auth/2fa/email/enable
 * Requires authentication + password confirmation.
 */
export const enableEmail2FA = async (req: Request, res: Response): Promise<void> => {
    try {
        if (!req.user) { res.status(401).json({ error: 'Não autenticado' }); return; }
        const userId = String(req.user.id);

        const alreadyEnabled = await getEmailTwoFactorEnabled(userId);
        if (alreadyEnabled) {
            res.status(409).json({ error: '2FA por email já está ativado' });
            return;
        }

        await setEmailTwoFactorEnabled(userId, true, userId);
        res.status(200).json({ message: '2FA por email ativado com sucesso' });
    } catch (error) {
        handleServiceError(error, res);
    }
};

/**
 * Disable email 2FA for the authenticated user.
 * POST /auth/2fa/email/disable
 * Requires authentication + password confirmation.
 */
export const disableEmail2FA = async (req: Request, res: Response): Promise<void> => {
    try {
        if (!req.user) { res.status(401).json({ error: 'Não autenticado' }); return; }
        const userId = String(req.user.id);

        // Verify current password before allowing disable
        const { senha, codigo } = req.body;
        if (!senha) { res.status(400).json({ error: 'Senha é obrigatória' }); return; }

        const passwordRecord = await PasswordService.getLatestPassword(userId);
        if (!passwordRecord) { res.status(404).json({ error: 'Usuário não encontrado' }); return; }

        const passwordValid = await PasswordService.verifyPassword(senha, passwordRecord.senha_hash);
        if (!passwordValid) { res.status(401).json({ error: 'Senha incorreta' }); return; }

        const enabled = await getEmailTwoFactorEnabled(userId);
        if (!enabled) { res.status(409).json({ error: '2FA por email já está desativado' }); return; }

        // 2026-10-13: além da senha, o código que acabou de chegar ao e-mail
        // (POST /auth/2fa/email/request-otp) — prova de que a pessoa ainda lê
        // a caixa que o 2FA protege.
        if (!codigo) { res.status(400).json({ error: 'O código enviado ao seu e-mail é obrigatório para desativar o 2FA por e-mail' }); return; }
        const conferido = await TwoFactorService.conferirCodigo(userId, 'email', String(codigo));
        if (!conferido.ok) { res.status(401).json({ error: 'Código de verificação inválido ou expirado' }); return; }

        await setEmailTwoFactorEnabled(userId, false, userId);
        res.status(200).json({ message: '2FA por email desativado com sucesso' });
    } catch (error) {
        handleServiceError(error, res);
    }
};

/**
 * ADAPTIVE IP BINDING: Mark current session as trusted device
 * POST /auth/trust-device
 * Requires authentication
 */
export const trustDevice = async (req: Request, res: Response): Promise<void> => {
    try {
        if (!req.sessionId) {
            res.status(401).json({ error: 'Não autenticado' });
            return;
        }

        // 2026-10-21: "confiar neste aparelho" é a pergunta feita logo depois
        // do login (senha + 2FA). Uma sessão roubada mais tarde não pode
        // gravar o aparelho do atacante como confiável: só vale nos
        // primeiros minutos da sessão.
        const sessao = await prisma.sessao.findUnique({ where: { id: req.sessionId }, select: { created_at: true } });
        if (!sessao || Date.now() - sessao.created_at.getTime() > TRUST_DEVICE_JANELA_MS) {
            res.status(403).json({ error: 'Só dá para confiar no aparelho logo após entrar. Saia e entre de novo.' });
            return;
        }

        await SecureSessionService.trustDevice(req.sessionId);

        res.status(200).json({
            message: 'Dispositivo marcado como confiável',
            sessionId: req.sessionId
        });
    } catch (error) {
        handleServiceError(error, res);
    }
};

/**
 * ADAPTIVE IP BINDING: Get security information for user's active sessions
 * GET /auth/security-info
 * Requires authentication
 */
export const getSecurityInfo = async (req: Request, res: Response): Promise<void> => {
    try {
        if (!req.user) {
            res.status(401).json({ error: 'Não autenticado' });
            return;
        }

        const sessions = await SecureSessionService.getSecurityInfo(String(req.user!.id));

        // Mask IP addresses for privacy (show only first 2 octets for IPv4)
        const maskedSessions = sessions.map(session => ({
            ...session,
            ip_address: session.ip_address ? maskIP(session.ip_address) : null,
            is_current: session.id === req.sessionId
        }));

        res.status(200).json({
            sessions: maskedSessions,
            total: sessions.length
        });
    } catch (error) {
        handleServiceError(error, res);
    }
};

/**
 * ADAPTIVE IP BINDING: Revoke a specific session
 * DELETE /auth/sessions/:sessionId
 * Requires authentication
 */
export const revokeSession = async (req: Request, res: Response): Promise<void> => {
    try {
        if (!req.user) {
            res.status(401).json({ error: 'Não autenticado' });
            return;
        }

        const { sessionId } = req.params;

        if (!sessionId) {
            res.status(400).json({ error: 'ID da sessão é obrigatório' });
            return;
        }

        // Don't allow revoking current session (use logout instead)
        if (sessionId === req.sessionId) {
            res.status(400).json({ 
                error: 'Use o endpoint de logout para encerrar a sessão atual',
                hint: 'POST /auth/logout'
            });
            return;
        }

        const success = await SecureSessionService.revokeSession(sessionId, String(req.user!.id));

        if (!success) {
            res.status(404).json({ error: 'Sessão não encontrada ou já expirada' });
            return;
        }

        res.status(200).json({
            message: 'Sessão revogada com sucesso',
            sessionId
        });
    } catch (error) {
        handleServiceError(error, res);
    }
};

/**
 * Helper function to mask IP addresses for privacy
 * Examples:
 *   192.168.1.1 → 192.168.*.*
 *   2001:db8::1 → 2001:db8::*
 */
function maskIP(ip: string): string {
    if (!ip) return 'Unknown';
    
    // IPv4
    if (ip.includes('.')) {
        const parts = ip.split('.');
        if (parts.length === 4) {
            return `${parts[0]}.${parts[1]}.*.*`;
        }
    }
    
    // IPv6
    if (ip.includes(':')) {
        const parts = ip.split(':');
        if (parts.length >= 2) {
            return `${parts[0]}:${parts[1]}::*`;
        }
    }
    
    return 'Unknown';
}
