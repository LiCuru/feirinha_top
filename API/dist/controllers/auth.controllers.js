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
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.revokeSession = exports.getSecurityInfo = exports.trustDevice = exports.disableEmail2FA = exports.enableEmail2FA = exports.get2FAStatus = exports.regenerateBackupCodes = exports.disable2FA = exports.verifyLogin2FA = exports.requestEmailOtpAutenticado = exports.requestEmailOtp = exports.verifySetup2FA = exports.setup2FA = exports.exportMyData = exports.cancelMyAccountDeletion = exports.deleteMyAccount = exports.resetPassword = exports.resetPasswordRequestEmailOtp = exports.resetPasswordEtapa = exports.requestPasswordReset = exports.changePassword = exports.forceChangePassword = exports.verifyEmail = exports.getUserProfile = exports.getCurrentUser = exports.logoutAll = exports.logout = exports.googleLogin = exports.login = exports.resendVerification = exports.register = void 0;
const afiliacaoService_1 = require("../services/marketplace/afiliacaoService");
const userProfileService_1 = require("../services/user/userProfileService");
const userService_1 = require("../services/user/userService");
const googleAuthService_1 = require("../services/auth/googleAuthService");
const passwordService_1 = require("../services/auth/passwordService");
const sessionServiceSecure_1 = require("../services/auth/sessionServiceSecure");
const deviceDetailService_1 = require("../services/security/deviceDetailService");
const loginAttemptService_1 = require("../services/auth/loginAttemptService");
const errorHandler_1 = require("../middleware/errorHandler");
const emailVerificationService_1 = require("../services/auth/emailVerificationService");
const passwordResetService_1 = require("../services/auth/passwordResetService");
const emailService_1 = require("../services/infra/emailService");
const prismaClient_1 = require("../prismaClient");
const twoFactorService_1 = require("../services/auth/twoFactorService");
const activityLogService_1 = require("../services/security/activityLogService");
const termsService_1 = require("../services/user/termsService");
const contaExclusaoService_1 = require("../services/user/contaExclusaoService");
const getClientIP_1 = require("../utils/getClientIP");
const twoFactorHistoryService_1 = require("../services/auth/twoFactorHistoryService");
const twoFactorPendingService_1 = require("../services/auth/twoFactorPendingService");
const validation_1 = require("../middleware/validation");
const crypto_1 = __importDefault(require("crypto"));
const activityLogger_1 = require("../middleware/activityLogger");
// Import 2FA libraries
const speakeasy_1 = __importDefault(require("speakeasy"));
const qrcode_1 = __importDefault(require("qrcode"));
const bcrypt_1 = __importDefault(require("bcrypt"));
// Import to ensure Request type extension is available
require("../middleware/sessionAuth");
/**
 * Resolve the platform-level access flags for a user, used to drive which
 * admin tabs the frontend shows. Each flag is a `<funcionalidade>/gerenciar`
 * grant: seguranca → admin, compliance → legal, planta_admin → species catalog.
 */
async function resolveAccessFlags(userId) {
    const [segurancaFunc, complianceFunc, plantaAdminFunc, moderacaoFunc, financeiroFunc, gerenciarAcesso] = await Promise.all([
        prismaClient_1.prisma.funcionalidade.findUnique({ where: { funcionalidade: 'seguranca' } }),
        prismaClient_1.prisma.funcionalidade.findUnique({ where: { funcionalidade: 'compliance' } }),
        prismaClient_1.prisma.funcionalidade.findUnique({ where: { funcionalidade: 'planta_admin' } }),
        prismaClient_1.prisma.funcionalidade.findUnique({ where: { funcionalidade: 'moderacao' } }),
        prismaClient_1.prisma.funcionalidade.findUnique({ where: { funcionalidade: 'financeiro' } }),
        prismaClient_1.prisma.acesso.findUnique({ where: { acesso: 'gerenciar' } }),
    ]);
    const hasGrant = async (func) => {
        if (!func || !gerenciarAcesso)
            return false;
        const grant = await prismaClient_1.prisma.usuarioFuncionalidadeAcesso.findFirst({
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
    const [isAdmin, hasLegalAccess, hasPlantaAdminAccess, hasModerationAccess, hasFinanceiroAccess] = await Promise.all([
        hasGrant(segurancaFunc),
        hasGrant(complianceFunc),
        hasGrant(plantaAdminFunc),
        hasGrant(moderacaoFunc),
        hasGrant(financeiroFunc),
    ]);
    return { isAdmin, hasLegalAccess, hasPlantaAdminAccess, hasModerationAccess, hasFinanceiroAccess };
}
/**
 * Parse raw device info out of a request without touching the database.
 * Returns a DeviceInfo object (plus ip) or null when no device data is present.
 */
function getDeviceInfoFromRequest(req) {
    const ip = (0, getClientIP_1.getClientIP)(req);
    const rawUA = req.headers['user-agent'];
    const headerRaw = req.headers['x-device-info'];
    let parsed = null;
    if (headerRaw) {
        try {
            parsed = JSON.parse(headerRaw);
        }
        catch { /* ignore */ }
    }
    if (!parsed && req.body?.deviceInfo) {
        parsed = req.body.deviceInfo;
    }
    if (parsed) {
        return {
            ip,
            userAgent: parsed.user_agent || rawUA || null,
            deviceType: parsed.device_type || null,
            screenResolution: parsed.screen_resolution || null,
            screenColorDepth: parsed.screen_color_depth ?? null,
            pixelRatio: parsed.pixel_ratio ?? null,
            macAddress: (parsed.mac_address || parsed.MAC_address) || null,
        };
    }
    if (rawUA)
        return { ip, userAgent: rawUA };
    return null;
}
/**
 * Helper to extract device info from request and get/create device_detail record
 */
async function getDeviceDetailFromRequest(req) {
    const deviceInfoHeader = req.headers['x-device-info'];
    let fingerprint = null;
    let deviceInfo = null;
    if (deviceInfoHeader) {
        try {
            const parsed = JSON.parse(deviceInfoHeader);
            fingerprint = parsed.fingerprint || parsed.fingerprint_hash || null;
            deviceInfo = {
                userAgent: parsed.user_agent || req.headers['user-agent'] || null,
                deviceType: parsed.device_type || null,
                screenResolution: parsed.screen_resolution || null,
                screenColorDepth: parsed.screen_color_depth ?? null,
                pixelRatio: parsed.pixel_ratio ?? null,
                macAddress: parsed.mac_address || parsed.MAC_address || null,
            };
        }
        catch (e) {
            // Failed to parse header
        }
    }
    if (!deviceInfo && req.body?.deviceInfo) {
        const b = req.body.deviceInfo;
        fingerprint = b.fingerprint || b.fingerprint_hash || null;
        deviceInfo = {
            userAgent: b.user_agent || req.headers['user-agent'] || null,
            deviceType: b.device_type || null,
            screenResolution: b.screen_resolution || null,
            screenColorDepth: b.screen_color_depth ?? null,
            pixelRatio: b.pixel_ratio ?? null,
            macAddress: b.mac_address || b.MAC_address || null,
        };
    }
    let deviceDetailId = null;
    if (deviceInfo?.userAgent) {
        // Always compute the server-side fingerprint so findOrCreate resolves the same
        // device_detail row that was created during login — the client hash (djb2) differs
        // from the server hash (SHA-256) so we never use the client-supplied value.
        const serverFingerprint = (0, sessionServiceSecure_1.computeDeviceFingerprint)(deviceInfo) ?? fingerprint ?? 'unknown';
        const deviceDetail = await deviceDetailService_1.DeviceDetailService.findOrCreate(serverFingerprint, deviceInfo);
        deviceDetailId = deviceDetail.id;
    }
    return { deviceDetailId, deviceInfo };
}
/**
 * Register a new user (public endpoint)
 * POST /register
 */
const register = async (req, res) => {
    try {
        const { email, senha } = req.body;
        if (!email || !senha) {
            res.status(400).json({
                error: 'Dados obrigatórios ausentes',
                details: ['Email e senha são obrigatórios']
            });
            return;
        }
        const user = await userService_1.UserService.createUser({ email, senha });
        const senhaId = user.senha_id;
        // Afiliação (2026-10-23): quem indicou pelo link (?v=@slug) — só na conta nova; best-effort.
        if (!user.recadastro && req.body?.indicacao_slug) {
            await afiliacaoService_1.AfiliacaoService.registrarIndicacaoUsuario(user.id, req.body.indicacao_slug).catch(() => null);
        }
        // Generate verification token (amarrado à senha deste cadastro) and send email
        await enviarVerificacao(user.id, user.email, senhaId ?? null);
        // Marca o navegador que fez o cadastro: abrir o link de verificação
        // aqui mesmo não pede a senha de novo (ver UserService.confirmarEmail).
        if (senhaId) {
            res.cookie('cadastro', (0, emailVerificationService_1.marcaDoCadastro)(senhaId), {
                httpOnly: true,
                secure: process.env.NODE_ENV === 'production' || process.env.NODE_ENV === 'staging',
                sameSite: 'strict',
                maxAge: 24 * 60 * 60 * 1000,
                path: '/',
            });
        }
        res.status(201).json({
            message: user.recadastro
                ? 'Esse e-mail já tinha um cadastro sem verificação. Enviamos um link novo — confira a caixa de entrada (e o spam).'
                : 'Usuário registrado com sucesso. Verifique seu email para ativar sua conta.',
        });
    }
    catch (error) {
        (0, errorHandler_1.handleServiceError)(error, res);
    }
};
exports.register = register;
/** Gera o token (24 h) e manda o e-mail de verificação. */
async function enviarVerificacao(userId, email, senhaId) {
    const token = (0, emailVerificationService_1.createEmailVerifyToken)(userId, 60 * 60 * 24, senhaId);
    // Sem padrão: um domínio "de reserva" mandaria o token de verificação
    // para um site que pode nem ser nosso.
    const frontendBase = (process.env.FRONTEND_BASE_URL || '').trim().replace(/\/+$/, '');
    if (!frontendBase)
        throw new Error('FRONTEND_BASE_URL não está configurado');
    const verifyUrl = `${frontendBase}/verify-email?token=${encodeURIComponent(token)}`;
    await (0, emailService_1.sendVerificationEmail)(email, verifyUrl);
}
/**
 * Reenvio do e-mail de verificação — a saída para quem perdeu o link de 24 h.
 * POST /auth/resend-verification { email }
 * Resposta sempre igual (200, mesma frase), exista ou não o e-mail, esteja ou
 * não verificado: não revela cadastro. Só envia de fato quando há conta não
 * verificada. Limitado por IP (3/h) e por e-mail (1 a cada 2 min).
 */
const ultimoReenvio = new Map();
const resendVerification = async (req, res) => {
    try {
        const email = String(req.body?.email ?? '').trim().toLowerCase();
        const resposta = { message: 'Se esse e-mail tiver um cadastro aguardando verificação, enviamos um link novo. Confira a caixa de entrada e o spam.' };
        if (!email || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) {
            res.status(200).json(resposta);
            return;
        }
        const agora = Date.now();
        if ((ultimoReenvio.get(email) ?? 0) > agora - 2 * 60000) {
            res.status(200).json(resposta);
            return;
        }
        const user = await userService_1.UserService.findUnverifiedByEmail(email);
        if (user) {
            ultimoReenvio.set(email, agora);
            await enviarVerificacao(user.id, user.email, await userService_1.UserService.senhaAtualId(user.id));
            console.log(`[Auth] Verificação de e-mail reenviada: ${user.id}`);
        }
        res.status(200).json(resposta);
    }
    catch (error) {
        (0, errorHandler_1.handleServiceError)(error, res);
    }
};
exports.resendVerification = resendVerification;
/** Troca de senha: encerra as demais sessões da conta, preservando a atual. */
async function encerrarOutrasSessoes(userId, sessaoAtualId) {
    await sessionServiceSecure_1.SecureSessionService.revokeAllUserSessions(userId, userId, sessaoAtualId);
    await (0, passwordResetService_1.revokeAllUserPasswordResetTokens)(userId, userId);
}
/**
 * Aviso por e-mail de que a senha mudou (2026-10-13) — em toda troca, por
 * qualquer caminho. Nunca derruba a resposta: a senha já foi gravada.
 */
function avisarSenhaAlterada(req, email, origem) {
    const base = (process.env.FRONTEND_BASE_URL || 'http://localhost:5173').replace(/\/+$/, '');
    (0, emailService_1.sendPasswordChangedEmail)(email, {
        ip: (0, getClientIP_1.getClientIP)(req) || null,
        userAgent: req.headers['user-agent'] || null,
        timestamp: new Date(),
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
function gerarCodigoDeBackup() {
    let code = '';
    for (let i = 0; i < 8; i++)
        code += ALFABETO_BACKUP[crypto_1.default.randomInt(ALFABETO_BACKUP.length)];
    return code;
}
/**
 * Teto de envio do código 2FA por e-mail, POR CONTA (2026-10-21): 1 envio a
 * cada 60 s e no máximo 3 a cada 10 min. O limitador por IP não bastava —
 * cada envio invalida o código anterior, então quem tem a senha e martela
 * a rota derruba o código que a dona acabou de receber (ela não entra) e
 * dispara um e-mail por chamada. Em memória, como os outros limitadores.
 */
const OTP_EMAIL_INTERVALO_MS = 60000;
const OTP_EMAIL_JANELA_MS = 10 * 60000;
const OTP_EMAIL_MAX_NA_JANELA = 3;
const OTP_EMAIL_LIMITE_MSG = 'Já enviamos um código há pouco. Aguarde um minuto antes de pedir outro.';
const otpEmailEnvios = new Map();
function otpPorEmailPermitido(usuarioId) {
    if ((0, validation_1.isRateLimitingDisabled)())
        return true;
    const agora = Date.now();
    const envios = (otpEmailEnvios.get(usuarioId) ?? []).filter((t) => agora - t < OTP_EMAIL_JANELA_MS);
    const ultimo = envios[envios.length - 1];
    if ((ultimo !== undefined && agora - ultimo < OTP_EMAIL_INTERVALO_MS) || envios.length >= OTP_EMAIL_MAX_NA_JANELA) {
        otpEmailEnvios.set(usuarioId, envios);
        return false;
    }
    envios.push(agora);
    otpEmailEnvios.set(usuarioId, envios);
    if (otpEmailEnvios.size > 10000) {
        for (const [k, v] of otpEmailEnvios)
            if (!v.some((t) => agora - t < OTP_EMAIL_JANELA_MS))
                otpEmailEnvios.delete(k);
    }
    return true;
}
/** Janela em que "confiar neste aparelho" é aceito depois de a sessão nascer. */
const TRUST_DEVICE_JANELA_MS = 15 * 60000;
/** Device info do login: body.deviceInfo, senão o header x-device-info, senão só o UA. */
function deviceInfoDoLogin(req) {
    // Extract device info — prefer body.deviceInfo, then x-device-info header, then UA-only fallback.
    let clientDeviceInfo = req.body.deviceInfo || {};
    if (!req.body.deviceInfo) {
        const headerRaw = req.headers['x-device-info'];
        if (headerRaw) {
            try {
                clientDeviceInfo = JSON.parse(headerRaw);
            }
            catch { /* ignore */ }
        }
    }
    // user_agent do cliente: só string e no máximo 512 chars (2026-10-21) —
    // vai parar no device_detail e nos e-mails de alerta.
    const uaCliente = typeof clientDeviceInfo.user_agent === 'string' ? clientDeviceInfo.user_agent.slice(0, 512) : undefined;
    const deviceInfo = {
        ip: (0, getClientIP_1.getClientIP)(req),
        userAgent: uaCliente || req.headers['user-agent'],
        deviceType: clientDeviceInfo.device_type,
        screenResolution: clientDeviceInfo.screen_resolution,
        screenColorDepth: clientDeviceInfo.screen_color_depth,
        pixelRatio: clientDeviceInfo.pixel_ratio,
        macAddress: (clientDeviceInfo.MAC_address || clientDeviceInfo.mac_address),
    };
    return deviceInfo;
}
/**
 * Resposta do login (senha ou Google): cookie de sessão, flags de acesso,
 * alerta de login, status de consentimento — ou o pedido de 2FA.
 */
async function responderLogin(req, res, result, email, deviceInfo) {
    if (result.requiresTwoFactor) {
        res.status(200).json({
            message: 'Login requer verificação em duas etapas',
            requiresTwoFactor: true,
            email: result.email,
            twoFactorMethods: result.twoFactorMethods ?? ['mobile'],
            // Devolvido a /auth/2fa/verify-login e /auth/2fa/request-email-otp:
            // é o que prova que a senha desta conta foi conferida.
            twoFactorToken: result.twoFactorToken,
        });
        return;
    }
    // Check if result has sessionToken (login successful)
    if ('sessionToken' in result && result.sessionToken) {
        // Set secure HTTP-only cookie with session token
        const isProduction = process.env.NODE_ENV === 'production' || process.env.NODE_ENV === 'staging';
        res.cookie('session', result.sessionToken, {
            httpOnly: true, // Prevents JavaScript access (XSS protection)
            secure: isProduction, // HTTPS only in production
            sameSite: 'strict', // CSRF protection
            maxAge: 24 * 60 * 60 * 1000, // 24 hours
            path: '/'
        });
        // Resolve admin/legal/planta-admin/moderation status so the frontend can show tabs immediately.
        let isAdmin = false;
        let hasLegalAccess = false;
        let hasPlantaAdminAccess = false;
        let hasModerationAccess = false;
        let hasFinanceiroAccess = false;
        if (result.user?.id) {
            ({ isAdmin, hasLegalAccess, hasPlantaAdminAccess, hasModerationAccess, hasFinanceiroAccess } = await resolveAccessFlags(String(result.user.id)));
        }
        (0, activityLogger_1.logAuthenticatedAction)(String(result.user.id), req, 200, { deviceDetailId: result.deviceDetailId ?? null }).catch(() => { });
        (0, emailService_1.sendLoginAlertEmail)(email, {
            ip: (0, getClientIP_1.getClientIP)(req) ?? null,
            userAgent: deviceInfo.userAgent || null,
            timestamp: new Date(),
        }).catch(() => { });
        const consentStatus = await termsService_1.TermsService.getUserConsentStatus(String(result.user.id));
        const exclusaoPendente = await contaExclusaoService_1.ContaExclusaoService.status(String(result.user.id));
        res.status(200).json({
            message: 'Login realizado com sucesso',
            requiresTwoFactor: false,
            requiresPasswordChange: result.requiresPasswordChange ?? false,
            requiresTwoFactorSetup: result.requiresTwoFactorSetup ?? false,
            sessionToken: result.sessionToken,
            user: { ...result.user, avatar_url: await userProfileService_1.UserProfileService.getCurrentAvatarUrl(String(result.user.id)).catch(() => null) },
            isAdmin,
            hasLegalAccess,
            hasPlantaAdminAccess,
            hasModerationAccess,
            hasFinanceiroAccess,
            consentStatus,
            exclusaoPendente,
        });
    }
    else {
        // 2FA required
        res.status(200).json(result);
    }
}
/**
 * User login
 * POST /auth/login
 */
const login = async (req, res) => {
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
        const { validateCaptcha } = await Promise.resolve().then(() => __importStar(require('../services/infra/captchaService')));
        const captchaResult = await validateCaptcha(captchaToken, (0, getClientIP_1.getClientIP)(req));
        if (!captchaResult.valid) {
            res.status(400).json({
                error: captchaResult.error || 'Verificação de segurança falhou'
            });
            return;
        }
        const deviceInfo = deviceInfoDoLogin(req);
        const result = await userService_1.UserService.login(email, senha, deviceInfo);
        await responderLogin(req, res, result, email, deviceInfo);
    }
    catch (error) {
        (0, errorHandler_1.handleServiceError)(error, res);
    }
};
exports.login = login;
/**
 * Entrar com Google — POST /auth/google { credential }
 * Verifica o ID token, resolve/cria a conta pelo e-mail verificado e segue o
 * MESMO caminho do login por senha (sessão, aparelho, 2FA, consentimento).
 */
const googleLogin = async (req, res) => {
    try {
        const identidade = await googleAuthService_1.GoogleAuthService.verificar(req.body?.credential);
        const { usuarioId, criado } = await googleAuthService_1.GoogleAuthService.encontrarOuCriarUsuario(identidade);
        const deviceInfo = deviceInfoDoLogin(req);
        const result = await userService_1.UserService.loginComProvedor(usuarioId, deviceInfo);
        if (criado) {
            res.setHeader('x-conta-criada', '1');
            // Afiliação (2026-10-23): conta nova pelo Google também guarda quem indicou.
            if (req.body?.indicacao_slug)
                await afiliacaoService_1.AfiliacaoService.registrarIndicacaoUsuario(usuarioId, req.body.indicacao_slug).catch(() => null);
        }
        await responderLogin(req, res, result, identidade.email, deviceInfo);
    }
    catch (error) {
        (0, errorHandler_1.handleServiceError)(error, res);
    }
};
exports.googleLogin = googleLogin;
/**
 * Logout current session
 * POST /auth/logout
 * Requires authentication
 */
const logout = async (req, res) => {
    try {
        if (!req.user || !req.sessionToken) {
            res.status(401).json({ error: 'Usuário não autenticado' });
            return;
        }
        // Delete the current session
        await sessionServiceSecure_1.SecureSessionService.deleteSession(req.sessionToken);
        // Clear the session cookie
        res.clearCookie('session', {
            httpOnly: true,
            secure: process.env.NODE_ENV === 'production' || process.env.NODE_ENV === 'staging',
            sameSite: 'strict',
            path: '/'
        });
        res.status(200).json({ message: 'Logout realizado com sucesso' });
    }
    catch (error) {
        (0, errorHandler_1.handleServiceError)(error, res);
    }
};
exports.logout = logout;
/**
 * Logout from all devices
 * POST /auth/logout-all
 */
const logoutAll = async (req, res) => {
    try {
        if (!req.user) {
            res.status(401).json({ error: 'Usuário não autenticado' });
            return;
        }
        await sessionServiceSecure_1.SecureSessionService.deleteAllUserSessions(String(req.user.id));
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
    }
    catch (error) {
        (0, errorHandler_1.handleServiceError)(error, res);
    }
};
exports.logoutAll = logoutAll;
/**
 * Get current authenticated user
 * GET /auth/me
 */
const getCurrentUser = async (req, res) => {
    try {
        if (!req.user) {
            res.status(401).json({ error: 'Usuário não autenticado' });
            return;
        }
        const { isAdmin, hasLegalAccess, hasPlantaAdminAccess, hasModerationAccess, hasFinanceiroAccess } = await resolveAccessFlags(String(req.user.id));
        const consentStatus = await termsService_1.TermsService.getUserConsentStatus(req.user.id);
        // Avatar atual (foto "on display") — o seletor de lente mostra a pessoa, não só a inicial.
        const avatarUrl = await userProfileService_1.UserProfileService.getCurrentAvatarUrl(String(req.user.id)).catch(() => null);
        const exclusaoPendente = req.user.exclusao_solicitada_em ? contaExclusaoService_1.ContaExclusaoService.descreverPedido(req.user.exclusao_solicitada_em) : null;
        res.status(200).json({ user: { ...req.user, avatar_url: avatarUrl }, isAdmin, hasLegalAccess, hasPlantaAdminAccess, hasModerationAccess, hasFinanceiroAccess, consentStatus, exclusaoPendente });
    }
    catch (error) {
        (0, errorHandler_1.handleServiceError)(error, res);
    }
};
exports.getCurrentUser = getCurrentUser;
/**
 * Get user profile (requires authentication)
 * GET /auth/profile
 */
const getUserProfile = async (req, res) => {
    try {
        if (!req.user) {
            res.status(401).json({ error: 'Usuário não autenticado' });
            return;
        }
        const profile = await userService_1.UserService.getUserProfile(String(req.user.id));
        res.status(200).json({ user: profile });
    }
    catch (error) {
        (0, errorHandler_1.handleServiceError)(error, res);
    }
};
exports.getUserProfile = getUserProfile;
/**
 * Verify email with token
 * POST /auth/verify-email { token, senha? }   (GET ?token= ainda aceito)
 *
 * Além do link, a confirmação exige prova da senha DAQUELE cadastro: o cookie
 * do navegador que cadastrou, ou a senha no corpo. Sem a prova a resposta é
 * 401 com code SENHA_NECESSARIA e a tela pede a senha.
 */
const verifyEmail = async (req, res) => {
    try {
        const token = String(req.body?.token || req.query.token || '');
        const senha = typeof req.body?.senha === 'string' && req.body.senha ? req.body.senha : null;
        if (!token) {
            res.status(400).json({ error: 'Token é obrigatório' });
            return;
        }
        const result = (0, emailVerificationService_1.verifyEmailVerifyToken)(token);
        if (!result.valid || !result.userId) {
            res.status(400).json({
                error: 'Token inválido ou expirado',
                details: [result.reason]
            });
            return;
        }
        const userResponse = await userService_1.UserService.confirmarEmail(result.userId, result.senhaId ?? null, {
            senha,
            mesmoNavegador: (senhaId) => (0, emailVerificationService_1.marcaDoCadastroConfere)(req.cookies?.cadastro, senhaId),
        });
        res.clearCookie('cadastro', { path: '/' });
        res.status(200).json({
            message: 'Email verificado com sucesso',
            user: userResponse
        });
    }
    catch (error) {
        (0, errorHandler_1.handleServiceError)(error, res);
    }
};
exports.verifyEmail = verifyEmail;
/**
 * Force change password — only allowed when the current password is a one-time password.
 * Does NOT require the current password to be sent.
 * POST /auth/force-change-password
 */
const forceChangePassword = async (req, res) => {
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
        const latest = await passwordService_1.PasswordService.getLatestPassword(String(req.user.id));
        if (!latest || !latest.is_one_time) {
            res.status(403).json({ error: 'Esta ação só é permitida para senhas temporárias' });
            return;
        }
        if (await passwordService_1.PasswordService.isPasswordReused(String(req.user.id), novaSenha)) {
            res.status(400).json({ error: 'Esta senha já foi utilizada recentemente. Por favor, escolha uma senha diferente.' });
            return;
        }
        await passwordService_1.PasswordService.createPassword(String(req.user.id), novaSenha);
        await encerrarOutrasSessoes(String(req.user.id), req.sessionId);
        avisarSenhaAlterada(req, req.user.email, 'temporaria');
        res.status(200).json({ message: 'Senha alterada com sucesso' });
    }
    catch (error) {
        (0, errorHandler_1.handleServiceError)(error, res);
    }
};
exports.forceChangePassword = forceChangePassword;
/**
 * Change password (requires authentication)
 * PUT /auth/change-password
 */
const changePassword = async (req, res) => {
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
        const result = await passwordService_1.PasswordService.changePassword(String(req.user.id), { senhaAtual, novaSenha });
        // Quem trocou a senha porque desconfia de invasão espera que o invasor
        // caia: as outras sessões morrem; a que fez a troca continua.
        await encerrarOutrasSessoes(String(req.user.id), req.sessionId);
        avisarSenhaAlterada(req, req.user.email, 'perfil');
        res.status(200).json(result);
    }
    catch (error) {
        (0, errorHandler_1.handleServiceError)(error, res);
    }
};
exports.changePassword = changePassword;
/**
 * Request password reset (public endpoint)
 * POST /auth/reset-password-request
 */
const requestPasswordReset = async (req, res) => {
    try {
        const { email } = req.body;
        if (!email) {
            res.status(400).json({ error: 'Email é obrigatório' });
            return;
        }
        const deviceInfo = getDeviceInfoFromRequest(req);
        const result = await passwordService_1.PasswordService.generatePasswordResetToken(email, deviceInfo);
        res.status(200).json(result);
    }
    catch (error) {
        (0, errorHandler_1.handleServiceError)(error, res);
    }
};
exports.requestPasswordReset = requestPasswordReset;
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
const resetPasswordEtapa = async (req, res) => {
    try {
        const { token } = req.body;
        const { valid, userId, reason } = await (0, passwordResetService_1.verifyPasswordResetToken)(String(token ?? ''));
        if (!valid || !userId) {
            res.status(400).json({ valid: false, error: `Token inválido: ${reason || 'desconhecido'}` });
            return;
        }
        res.status(200).json({ valid: true, metodos: await (0, twoFactorHistoryService_1.getMetodosDeSegundoFator)(userId) });
    }
    catch (error) {
        (0, errorHandler_1.handleServiceError)(error, res);
    }
};
exports.resetPasswordEtapa = resetPasswordEtapa;
/**
 * Envia o código por e-mail para a redefinição de senha de uma conta cujo
 * 2FA aceita e-mail. O link de redefinição é a prova de posse da etapa.
 * POST /auth/reset-password/request-email-otp { token } (público)
 */
const resetPasswordRequestEmailOtp = async (req, res) => {
    try {
        const { token } = req.body;
        const { valid, userId } = await (0, passwordResetService_1.verifyPasswordResetToken)(String(token ?? ''));
        if (!valid || !userId) {
            res.status(400).json({ error: 'Token inválido ou expirado' });
            return;
        }
        const metodos = await (0, twoFactorHistoryService_1.getMetodosDeSegundoFator)(userId);
        if (!metodos.includes('email')) {
            res.status(400).json({ error: 'O código por e-mail não está disponível para esta conta.' });
            return;
        }
        const user = await prismaClient_1.prisma.usuario.findUnique({ where: { id: userId }, select: { id: true, email: true } });
        if (!user) {
            res.status(400).json({ error: 'Token inválido ou expirado' });
            return;
        }
        await twoFactorService_1.TwoFactorService.emitirOtpPorEmail(user);
        res.status(200).json({ message: 'Código enviado para o seu e-mail.' });
    }
    catch (error) {
        (0, errorHandler_1.handleServiceError)(error, res);
    }
};
exports.resetPasswordRequestEmailOtp = resetPasswordRequestEmailOtp;
/**
 * Reset password with token (public endpoint)
 * POST /auth/reset-password { token, novaSenha, metodo?, codigo? }
 */
const resetPassword = async (req, res) => {
    try {
        const { token, novaSenha, metodo, codigo } = req.body;
        if (!token || !novaSenha) {
            res.status(400).json({ error: 'Token e nova senha são obrigatórios' });
            return;
        }
        // Confere o token SEM consumir: uma senha recusada (repetida) não pode
        // queimar o link. O consumo — atômico, uso único — acontece dentro do
        // resetPassword, depois das validações e antes de gravar a senha.
        const { valid, userId, tokenId, reason } = await (0, passwordResetService_1.verifyPasswordResetToken)(token);
        if (!valid || !userId || !tokenId) {
            res.status(400).json({ error: `Token inválido: ${reason || 'desconhecido'}` });
            return;
        }
        // 2º fator (2026-10-13): o link prova posse do e-mail, não da conta.
        // Com 2FA ativo, a senha nova só entra com um código válido — e o
        // código errado conta como tentativa de login, para o mesmo bloqueio
        // por conta que protege o login (um OTP de 6 dígitos não pode ser
        // adivinhado à força).
        const metodos = await (0, twoFactorHistoryService_1.getMetodosDeSegundoFator)(userId);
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
            const lockout = await loginAttemptService_1.LoginAttemptService.checkLockoutStatus(userId);
            if (lockout.isLocked) {
                res.status(429).json({
                    error: 'Conta temporariamente bloqueada por excesso de tentativas. Tente novamente mais tarde.',
                    code: 'TOO_MANY_ATTEMPTS',
                    retryAfter: loginAttemptService_1.LoginAttemptService.secondsUntil(lockout.lockoutUntil),
                });
                return;
            }
            const { deviceDetailId } = await getDeviceDetailFromRequest(req);
            const conferido = await twoFactorService_1.TwoFactorService.conferirCodigo(userId, metodoPedido, String(codigo));
            if (!conferido.ok) {
                const conta = await prismaClient_1.prisma.usuario.findUnique({ where: { id: userId }, select: { email: true } });
                await prismaClient_1.prisma.twoFactorAttempt.create({
                    data: {
                        usuario_id: userId,
                        device_detail_id: deviceDetailId,
                        attempt_type: 'password_reset',
                        method: metodoPedido === 'email' ? 'email' : 'app',
                        success: false,
                        failure_reason: 'Invalid 2FA token',
                    },
                });
                await loginAttemptService_1.LoginAttemptService.recordLoginAttempt({
                    usuario_id: userId,
                    email: conta?.email ?? '',
                    success: false,
                    failure_reason: 'invalid_2fa_token',
                    device_detail_id: deviceDetailId || undefined,
                });
                const lock = await loginAttemptService_1.LoginAttemptService.lockIfThresholdReached(userId, deviceDetailId, {
                    ipAddress: (0, getClientIP_1.getClientIP)(req) || null,
                    endpoint: req.path,
                });
                if (lock.locked) {
                    res.status(429).json({
                        error: `Muitas tentativas. Conta temporariamente bloqueada por ${loginAttemptService_1.LoginAttemptService.LOCKOUT_DURATION_MINUTES} minutos.`,
                        code: 'TOO_MANY_ATTEMPTS',
                        retryAfter: loginAttemptService_1.LoginAttemptService.secondsUntil(lock.lockedUntil),
                    });
                    return;
                }
                res.status(401).json({ error: 'Código de verificação inválido', code: 'INVALID_2FA_CODE' });
                return;
            }
            await prismaClient_1.prisma.twoFactorAttempt.create({
                data: {
                    usuario_id: userId,
                    device_detail_id: deviceDetailId,
                    attempt_type: 'password_reset',
                    method: metodoPedido === 'email' ? 'email' : 'app',
                    success: true,
                },
            });
        }
        const deviceInfo = getDeviceInfoFromRequest(req);
        await passwordService_1.PasswordService.resetPassword(userId, novaSenha, undefined, deviceInfo, async () => {
            if (!(await (0, passwordResetService_1.consumeToken)(tokenId)))
                throw new errorHandler_1.ValidationError('Token inválido: já utilizado');
        });
        // Redefinir a senha é o gesto de quem perdeu o controle da conta:
        // toda sessão aberta cai (inclusive a de um invasor) e os outros links
        // de reset pendentes deixam de valer.
        await sessionServiceSecure_1.SecureSessionService.revokeAllUserSessions(userId, userId);
        await (0, passwordResetService_1.revokeAllUserPasswordResetTokens)(userId, userId);
        const dona = await prismaClient_1.prisma.usuario.findUnique({ where: { id: userId }, select: { email: true } });
        if (dona?.email)
            avisarSenhaAlterada(req, dona.email, 'redefinicao');
        res.status(200).json({ message: 'Senha redefinida com sucesso' });
    }
    catch (error) {
        (0, errorHandler_1.handleServiceError)(error, res);
    }
};
exports.resetPassword = resetPassword;
/**
 * DELETE /auth/me — exige autenticação.
 * Registra o PEDIDO de exclusão (carência de 30 dias, D57): encerra as sessões,
 * tira os anúncios da vitrine e avisa por e-mail. O apagamento de verdade
 * (UserService.deleteUser, que retém dados fiscais por 6 anos e logs por
 * 2 anos) acontece na varredura diária do ContaExclusaoService.
 */
const deleteMyAccount = async (req, res) => {
    try {
        if (!req.user) {
            res.status(401).json({ error: 'Não autenticado' });
            return;
        }
        // 2026-10-21: a senha prova que é a dona, não só alguém com a sessão
        // aberta. Conta sem senha (entrou só pelo Google) não tem o que
        // conferir — segue como antes.
        const passwordRecord = await passwordService_1.PasswordService.getLatestPassword(String(req.user.id));
        if (passwordRecord) {
            const senha = typeof req.body?.senha === 'string' ? req.body.senha : '';
            if (!senha) {
                res.status(400).json({ error: 'Senha é obrigatória para pedir o apagamento da conta' });
                return;
            }
            if (!(await passwordService_1.PasswordService.verifyPassword(senha, passwordRecord.senha_hash))) {
                res.status(401).json({ error: 'Senha incorreta' });
                return;
            }
        }
        const pedido = await contaExclusaoService_1.ContaExclusaoService.solicitar(String(req.user.id), (0, getClientIP_1.getClientIP)(req) ?? null);
        const base = (process.env.FRONTEND_BASE_URL || 'http://localhost:5173').replace(/\/+$/, '');
        (0, emailService_1.sendExclusaoAgendadaEmail)(req.user.email, { executaEm: pedido.executa_em, loginUrl: `${base}/login` })
            .catch(() => { });
        res.status(200).json({
            message: `Sua conta será apagada em ${pedido.executa_em.toLocaleDateString('pt-BR')}. Para desistir, entre de novo até lá.`,
            exclusao: pedido,
        });
    }
    catch (error) {
        (0, errorHandler_1.handleServiceError)(error, res);
    }
};
exports.deleteMyAccount = deleteMyAccount;
/** POST /auth/me/exclusao/cancelar — desfaz o pedido dentro da carência. */
const cancelMyAccountDeletion = async (req, res) => {
    try {
        if (!req.user) {
            res.status(401).json({ error: 'Não autenticado' });
            return;
        }
        await contaExclusaoService_1.ContaExclusaoService.cancelar(String(req.user.id), (0, getClientIP_1.getClientIP)(req) ?? null);
        res.status(200).json({ message: 'Pedido de exclusão cancelado. Sua conta continua.' });
    }
    catch (error) {
        (0, errorHandler_1.handleServiceError)(error, res);
    }
};
exports.cancelMyAccountDeletion = cancelMyAccountDeletion;
/**
 * Cópia dos dados pessoais do titular (LGPD art. 18 — acesso e portabilidade).
 * GET /auth/me/dados — exige autenticação. Devolve um JSON como download
 * (Content-Disposition: attachment). BigInt (tamanho de arquivo) vira string
 * porque JSON.stringify não serializa BigInt. Ver UserService.exportUserData.
 */
const exportMyData = async (req, res) => {
    try {
        if (!req.user) {
            res.status(401).json({ error: 'Não autenticado' });
            return;
        }
        const dados = await userService_1.UserService.exportUserData(String(req.user.id));
        const dia = new Date().toISOString().slice(0, 10);
        const json = JSON.stringify(dados, (_k, v) => (typeof v === 'bigint' ? v.toString() : v), 2);
        res.status(200)
            .setHeader('Content-Type', 'application/json; charset=utf-8')
            .setHeader('Content-Disposition', `attachment; filename="meus-dados-feirinha-${dia}.json"`)
            .setHeader('Cache-Control', 'no-store')
            .send(json);
    }
    catch (error) {
        (0, errorHandler_1.handleServiceError)(error, res);
    }
};
exports.exportMyData = exportMyData;
// ============================================================================
// TWO-FACTOR AUTHENTICATION CONTROLLERS
// ============================================================================
const setup2FA = async (req, res) => {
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
        const passwordRecord = await passwordService_1.PasswordService.getLatestPassword(String(req.user.id));
        if (!passwordRecord) {
            res.status(404).json({ error: 'Usuário não encontrado' });
            return;
        }
        const validPassword = await passwordService_1.PasswordService.verifyPassword(senha, passwordRecord.senha_hash);
        if (!validPassword) {
            await prismaClient_1.prisma.twoFactorAttempt.create({
                data: {
                    usuario_id: String(req.user.id),
                    attempt_type: 'setup',
                    success: false,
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
        if (await (0, twoFactorHistoryService_1.getMobileEnabled)(String(req.user.id))) {
            const { codigo } = req.body;
            if (!codigo) {
                res.status(400).json({ error: 'O 2FA já está ativo: informe o código do aplicativo (ou um código de backup) para reconfigurar' });
                return;
            }
            const conferido = await twoFactorService_1.TwoFactorService.conferirCodigo(String(req.user.id), 'mobile', String(codigo));
            if (!conferido.ok) {
                await prismaClient_1.prisma.twoFactorAttempt.create({
                    data: { usuario_id: String(req.user.id), attempt_type: 'setup', success: false, failure_reason: 'Invalid 2FA token' },
                });
                res.status(401).json({ error: 'Código do aplicativo inválido' });
                return;
            }
        }
        // Get device detail for audit trail
        const { deviceDetailId } = await getDeviceDetailFromRequest(req);
        // Fetch latest name for the authenticator account label
        const nameRow = await prismaClient_1.prisma.usuarioNome.findFirst({
            where: { usuario_id: String(req.user.id) },
            orderBy: { timestamp: 'desc' },
            select: { nome: true },
        });
        const displayName = nameRow?.nome || req.user.email;
        // Generate secret
        const secret = speakeasy_1.default.generateSecret({ length: 20 });
        const otpauthUrl = speakeasy_1.default.otpauthURL({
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
        const hashedCodes = await Promise.all(backupCodes.map(code => bcrypt_1.default.hash(code, 10)));
        // Store secret and hashed backup codes (not enabled yet); clear any previously used list.
        // Also write an explicit enabled=false history row so the legacy two_factor_secret
        // fallback in getMobileEnabled cannot incorrectly report mobile 2FA as active before
        // the user completes verifySetup2FA.
        await prismaClient_1.prisma.usuario.update({
            where: { id: req.user.id },
            data: {
                two_factor_secret: secret.base32,
                two_factor_backup_codes: JSON.stringify(hashedCodes),
                two_factor_used_backup_codes: null,
            }
        });
        await (0, twoFactorHistoryService_1.setTwoFactorEnabled)(String(req.user.id), false, String(req.user.id));
        // Generate QR code as Data URL
        const qrCodeDataURL = await qrcode_1.default.toDataURL(otpauthUrl);
        // Log attempt with device detail
        await prismaClient_1.prisma.twoFactorAttempt.create({
            data: {
                usuario_id: String(req.user.id),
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
    }
    catch (error) {
        (0, errorHandler_1.handleServiceError)(error, res);
    }
};
exports.setup2FA = setup2FA;
const verifySetup2FA = async (req, res) => {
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
        const user = await prismaClient_1.prisma.usuario.findUnique({
            where: { id: req.user.id },
            select: { two_factor_secret: true }
        });
        if (!user?.two_factor_secret) {
            res.status(400).json({ error: '2FA não foi configurado. Execute setup primeiro.' });
            return;
        }
        // Verify token
        const verified = speakeasy_1.default.totp.verify({
            secret: user.two_factor_secret,
            encoding: 'base32',
            token: token,
            window: 2 // Allow 2 time steps before/after
        });
        if (!verified) {
            await prismaClient_1.prisma.twoFactorAttempt.create({
                data: {
                    usuario_id: String(req.user.id),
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
        await (0, twoFactorHistoryService_1.setTwoFactorEnabled)(String(req.user.id), true, String(req.user.id));
        // Log success with device detail
        await prismaClient_1.prisma.twoFactorAttempt.create({
            data: {
                usuario_id: String(req.user.id),
                device_detail_id: deviceDetailId,
                attempt_type: 'verify',
                success: true
            }
        });
        res.status(200).json({
            message: '2FA ativado com sucesso!'
        });
    }
    catch (error) {
        (0, errorHandler_1.handleServiceError)(error, res);
    }
};
exports.verifySetup2FA = verifySetup2FA;
/**
 * Resolve a conta de uma requisição da 2ª etapa do login a partir do token de
 * etapa pendente (emitido quando a senha/provedor conferiu). É a ÚNICA forma
 * de dizer "de quem é este código": o e-mail no corpo não é aceito, porque
 * qualquer pessoa sabe o e-mail de outra.
 */
async function contaDaEtapaPendente(req) {
    const pendente = twoFactorPendingService_1.TwoFactorPendingService.verificar(req.body?.twoFactorToken);
    if (!pendente.valid || !pendente.userId)
        return null;
    const user = await prismaClient_1.prisma.usuario.findUnique({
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
    if (!user || user.banned || user.deleted_at)
        return null;
    const [mobileEnabled, mobileRequired, emailEnabled] = await Promise.all([
        (0, twoFactorHistoryService_1.getMobileEnabled)(user.id),
        (0, twoFactorHistoryService_1.getMobileRequired)(user.id),
        (0, twoFactorHistoryService_1.getEmailTwoFactorEnabled)(user.id),
    ]);
    const metodos = (0, twoFactorHistoryService_1.metodosDeSegundoFator)({ mobileEnabled, mobileRequired, emailEnabled });
    return { user, metodos, nonce: pendente.nonce, exp: pendente.exp };
}
const ETAPA_PENDENTE_INVALIDA = 'Sessão de verificação expirada. Faça login novamente.';
/**
 * Request a one-time 2FA code sent to the user's email.
 * POST /auth/2fa/request-email-otp { twoFactorToken }
 * Só para quem acabou de passar pela senha (token de etapa pendente) e tem o
 * 2FA por e-mail como método aceito para a conta.
 */
const requestEmailOtp = async (req, res) => {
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
        await twoFactorService_1.TwoFactorService.emitirOtpPorEmail(user);
        res.status(200).json({ message: 'Código enviado para o seu e-mail.' });
    }
    catch (error) {
        (0, errorHandler_1.handleServiceError)(error, res);
    }
};
exports.requestEmailOtp = requestEmailOtp;
/**
 * Código por e-mail para quem JÁ ESTÁ logado e vai desativar o 2FA por
 * e-mail (2026-10-13). Só para contas com esse método ativo.
 * POST /auth/2fa/email/request-otp (autenticado)
 */
const requestEmailOtpAutenticado = async (req, res) => {
    try {
        if (!req.user) {
            res.status(401).json({ error: 'Não autenticado' });
            return;
        }
        const userId = String(req.user.id);
        if (!(await (0, twoFactorHistoryService_1.getEmailTwoFactorEnabled)(userId))) {
            res.status(400).json({ error: 'O 2FA por e-mail não está ativo nesta conta.' });
            return;
        }
        if (!otpPorEmailPermitido(userId)) {
            res.status(429).json({ error: OTP_EMAIL_LIMITE_MSG });
            return;
        }
        await twoFactorService_1.TwoFactorService.emitirOtpPorEmail({ id: userId, email: req.user.email });
        res.status(200).json({ message: 'Código enviado para o seu e-mail.' });
    }
    catch (error) {
        (0, errorHandler_1.handleServiceError)(error, res);
    }
};
exports.requestEmailOtpAutenticado = requestEmailOtpAutenticado;
const verifyLogin2FA = async (req, res) => {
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
        const lockoutStatus = await loginAttemptService_1.LoginAttemptService.checkLockoutStatus(user.id);
        if (lockoutStatus.isLocked) {
            res.status(429).json({
                error: 'Conta temporariamente bloqueada por excesso de tentativas. Tente novamente mais tarde.',
                code: 'TOO_MANY_ATTEMPTS',
                retryAfter: loginAttemptService_1.LoginAttemptService.secondsUntil(lockoutStatus.lockoutUntil),
            });
            return;
        }
        let verified = false;
        let method = 'totp';
        if (requestedMethod === 'email') {
            // ── Email OTP path ──────────────────────────────────────────────
            const otpRecord = await prismaClient_1.prisma.twoFactorEmailOtp.findFirst({
                where: {
                    usuario_id: user.id,
                    used_at: null,
                    expires_at: { gt: new Date() },
                },
                orderBy: { created_at: 'desc' },
            });
            if (otpRecord) {
                const match = await bcrypt_1.default.compare(String(token), otpRecord.code_hash);
                if (match) {
                    verified = true;
                    method = 'email_otp';
                    await prismaClient_1.prisma.twoFactorEmailOtp.update({
                        where: { id: otpRecord.id },
                        data: { used_at: new Date() },
                    });
                }
            }
        }
        else {
            // ── Authenticator app / backup code path ─────────────────────────
            if (!user.two_factor_secret) {
                res.status(401).json({ error: 'Credenciais inválidas para 2FA' });
                return;
            }
            // Try TOTP first
            verified = speakeasy_1.default.totp.verify({
                secret: user.two_factor_secret,
                encoding: 'base32',
                token: token,
                window: 2,
            });
            // If TOTP fails, check active backup codes
            if (!verified && user.two_factor_backup_codes) {
                const storedCodes = JSON.parse(user.two_factor_backup_codes);
                for (let i = 0; i < storedCodes.length; i++) {
                    const match = await bcrypt_1.default.compare(token, storedCodes[i]);
                    if (match) {
                        verified = true;
                        method = 'backup_code';
                        storedCodes.splice(i, 1);
                        const usedHash = await bcrypt_1.default.hash(token, 10);
                        const updatedUsed = [
                            ...(user.two_factor_used_backup_codes ? JSON.parse(user.two_factor_used_backup_codes) : []),
                            usedHash,
                        ];
                        await prismaClient_1.prisma.usuario.update({
                            where: { id: user.id },
                            data: {
                                two_factor_backup_codes: JSON.stringify(storedCodes),
                                two_factor_used_backup_codes: JSON.stringify(updatedUsed),
                            }
                        });
                        break;
                    }
                }
            }
            // Replay check for used backup codes
            if (!verified && user.two_factor_used_backup_codes) {
                const usedCodes = JSON.parse(user.two_factor_used_backup_codes);
                for (const usedHash of usedCodes) {
                    if (await bcrypt_1.default.compare(token, usedHash)) {
                        res.status(401).json({ error: 'Este código de backup já foi utilizado. Use outro código de backup ou o seu aplicativo autenticador.' });
                        return;
                    }
                }
            }
        }
        if (!verified) {
            const failedTfa = await prismaClient_1.prisma.twoFactorAttempt.create({
                data: {
                    usuario_id: String(user.id),
                    device_detail_id: deviceDetailId,
                    attempt_type: 'login',
                    method: requestedMethod === 'email' ? 'email' : 'app',
                    success: false,
                    failure_reason: 'Invalid 2FA token',
                }
            });
            activityLogService_1.ActivityLogService.logActivity({
                usuarioId: String(user.id),
                ipAddress: (0, getClientIP_1.getClientIP)(req) || null,
                httpMethod: req.method,
                endpoint: req.path,
                statusCode: 401,
                touchedTables: [{ tableName: 'two_factor_attempt', rowId: failedTfa.id, operation: 'create' }],
            }).catch(() => { });
            // A failed 2FA challenge is a failed login attempt: it feeds the same
            // per-account throttle so a 6-digit OTP cannot be brute-forced.
            await loginAttemptService_1.LoginAttemptService.recordLoginAttempt({
                usuario_id: user.id,
                email: normalizedEmail,
                success: false,
                failure_reason: 'invalid_2fa_token',
                device_detail_id: deviceDetailId || undefined,
            });
            const lock = await loginAttemptService_1.LoginAttemptService.lockIfThresholdReached(user.id, deviceDetailId, {
                ipAddress: (0, getClientIP_1.getClientIP)(req) || null,
                endpoint: req.path,
            });
            if (lock.locked) {
                res.status(429).json({
                    error: `Muitas tentativas. Conta temporariamente bloqueada por ${loginAttemptService_1.LoginAttemptService.LOCKOUT_DURATION_MINUTES} minutos.`,
                    code: 'TOO_MANY_ATTEMPTS',
                    retryAfter: loginAttemptService_1.LoginAttemptService.secondsUntil(lock.lockedUntil),
                });
                return;
            }
            res.status(401).json({ error: 'Token inválido' });
            return;
        }
        // Record successful login attempt (2FA completion counts as login success)
        const loginAttempt = await loginAttemptService_1.LoginAttemptService.recordLoginAttempt({
            usuario_id: user.id,
            email: normalizedEmail,
            success: true,
            device_detail_id: deviceDetailId || undefined
        });
        // Record successful 2FA attempt with method
        const attemptType = method === 'backup_code' ? 'backup_code_login' : 'login';
        const twoFactorAttempt = await prismaClient_1.prisma.twoFactorAttempt.create({
            data: {
                usuario_id: String(user.id),
                device_detail_id: deviceDetailId,
                attempt_type: attemptType,
                method: method === 'email_otp' ? 'email' : method === 'backup_code' ? 'backup_code' : 'app',
                success: true,
            }
        });
        if (!deviceInfo?.userAgent) {
            res.status(400).json({ error: 'Informações de dispositivo são obrigatórias' });
            return;
        }
        // 2FA concluído: este token de etapa pendente não abre outra sessão.
        twoFactorPendingService_1.TwoFactorPendingService.consumir(conta.nonce, conta.exp);
        // Create session with full audit trail (login attempt + 2FA attempt)
        const { sessionToken } = await sessionServiceSecure_1.SecureSessionService.createSession(user.id, deviceInfo, {
            loginAttemptId: loginAttempt.id,
            twoFactorAttemptId: twoFactorAttempt.id
        });
        const [latestPassword, fullUser] = await Promise.all([
            passwordService_1.PasswordService.getLatestPassword(user.id),
            userService_1.UserService.getUsuarioById(user.id),
        ]);
        const requiresPasswordChange = latestPassword?.is_one_time ?? false;
        // Resolve admin / legal / planta-admin / moderation status
        const { isAdmin, hasLegalAccess, hasPlantaAdminAccess, hasModerationAccess } = await resolveAccessFlags(String(user.id));
        // Check if this device is already trusted
        let deviceAlreadyTrusted = false;
        if (deviceDetailId) {
            const trust = await prismaClient_1.prisma.usuarioTrustedDevice.findFirst({
                where: {
                    usuario_id: String(user.id),
                    device_detail_id: deviceDetailId,
                    untrusted_at: null,
                },
                select: { id: true },
            });
            deviceAlreadyTrusted = trust !== null;
        }
        (0, emailService_1.sendLoginAlertEmail)(user.email, {
            ip: (0, getClientIP_1.getClientIP)(req) ?? null,
            userAgent: deviceInfo?.userAgent || null,
            timestamp: new Date(),
        }).catch(() => { });
        res.status(200).json({
            message: '2FA verificado com sucesso',
            requiresPasswordChange,
            requiresTwoFactor: false,
            sessionToken,
            user: fullUser,
            isAdmin,
            hasLegalAccess,
            hasPlantaAdminAccess,
            hasModerationAccess,
            deviceAlreadyTrusted,
        });
    }
    catch (error) {
        (0, errorHandler_1.handleServiceError)(error, res);
    }
};
exports.verifyLogin2FA = verifyLogin2FA;
const disable2FA = async (req, res) => {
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
        const usuarioId = String(req.user.id);
        const { deviceDetailId } = await getDeviceDetailFromRequest(req);
        // Verify password before delegating to the service
        const passwordRecord = await passwordService_1.PasswordService.getLatestPassword(usuarioId);
        if (!passwordRecord) {
            res.status(404).json({ error: 'Usuário não encontrado' });
            return;
        }
        const registrarFalha = async (motivo) => {
            const failedDisable = await prismaClient_1.prisma.twoFactorAttempt.create({
                data: {
                    usuario_id: usuarioId,
                    device_detail_id: deviceDetailId,
                    attempt_type: 'disable',
                    success: false,
                    failure_reason: motivo,
                }
            });
            activityLogService_1.ActivityLogService.logActivity({
                usuarioId,
                ipAddress: (0, getClientIP_1.getClientIP)(req) || null,
                httpMethod: req.method,
                endpoint: req.path,
                statusCode: 401,
                touchedTables: [{ tableName: 'two_factor_attempt', rowId: failedDisable.id, operation: 'create' }],
            }).catch(() => { });
        };
        const validPassword = await passwordService_1.PasswordService.verifyPassword(senha, passwordRecord.senha_hash);
        if (!validPassword) {
            await registrarFalha('Invalid password');
            res.status(401).json({ error: 'Senha incorreta' });
            return;
        }
        const conferido = await twoFactorService_1.TwoFactorService.conferirCodigo(usuarioId, 'mobile', String(codigo));
        if (!conferido.ok) {
            await registrarFalha('Invalid 2FA token');
            res.status(401).json({ error: 'Código do aplicativo inválido' });
            return;
        }
        await twoFactorService_1.TwoFactorService.disableTwoFactor(usuarioId, deviceDetailId || undefined);
        const successDisable = await prismaClient_1.prisma.twoFactorAttempt.create({
            data: {
                usuario_id: usuarioId,
                device_detail_id: deviceDetailId,
                attempt_type: 'disable',
                success: true,
            }
        });
        activityLogService_1.ActivityLogService.logActivity({
            usuarioId,
            ipAddress: (0, getClientIP_1.getClientIP)(req) || null,
            httpMethod: req.method,
            endpoint: req.path,
            statusCode: 200,
            touchedTables: [{ tableName: 'two_factor_attempt', rowId: successDisable.id, operation: 'create' }],
        }).catch(() => { });
        res.status(200).json({ message: '2FA desativado com sucesso' });
    }
    catch (error) {
        (0, errorHandler_1.handleServiceError)(error, res);
    }
};
exports.disable2FA = disable2FA;
const regenerateBackupCodes = async (req, res) => {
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
        const passwordRecord = await passwordService_1.PasswordService.getLatestPassword(String(req.user.id));
        if (!passwordRecord) {
            res.status(404).json({ error: 'Usuário não encontrado' });
            return;
        }
        const validPassword = await passwordService_1.PasswordService.verifyPassword(senha, passwordRecord.senha_hash);
        if (!validPassword) {
            res.status(401).json({ error: 'Senha incorreta' });
            return;
        }
        const twoFactorEnabled = await (0, twoFactorHistoryService_1.getTwoFactorEnabled)(String(req.user.id));
        if (!twoFactorEnabled) {
            res.status(400).json({ error: '2FA não está ativado' });
            return;
        }
        const conferido = await twoFactorService_1.TwoFactorService.conferirCodigo(String(req.user.id), 'mobile', String(codigo));
        if (!conferido.ok) {
            await prismaClient_1.prisma.twoFactorAttempt.create({
                data: { usuario_id: String(req.user.id), attempt_type: 'backup_regen', success: false, failure_reason: 'Invalid 2FA token' },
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
        const hashedCodes = await Promise.all(backupCodes.map(code => bcrypt_1.default.hash(code, 10)));
        // Update user — also clear used-codes list since all codes are new
        await prismaClient_1.prisma.usuario.update({
            where: { id: req.user.id },
            data: {
                two_factor_backup_codes: JSON.stringify(hashedCodes),
                two_factor_used_backup_codes: null,
            }
        });
        const { deviceDetailId } = await getDeviceDetailFromRequest(req);
        const successRegen = await prismaClient_1.prisma.twoFactorAttempt.create({
            data: {
                usuario_id: String(req.user.id),
                device_detail_id: deviceDetailId,
                attempt_type: 'regenerate_backup_codes',
                success: true,
            }
        });
        activityLogService_1.ActivityLogService.logActivity({
            usuarioId: String(req.user.id),
            ipAddress: (0, getClientIP_1.getClientIP)(req) || null,
            httpMethod: req.method,
            endpoint: req.path,
            statusCode: 200,
            touchedTables: [{ tableName: 'two_factor_attempt', rowId: successRegen.id, operation: 'create' }],
        }).catch(() => { });
        res.status(200).json({
            message: 'Novos códigos de backup gerados com sucesso',
            backupCodes: backupCodes
        });
    }
    catch (error) {
        (0, errorHandler_1.handleServiceError)(error, res);
    }
};
exports.regenerateBackupCodes = regenerateBackupCodes;
const get2FAStatus = async (req, res) => {
    try {
        if (!req.user) {
            res.status(401).json({ error: 'Não autenticado' });
            return;
        }
        const user = await prismaClient_1.prisma.usuario.findUnique({
            where: { id: req.user.id },
            select: { two_factor_backup_codes: true }
        });
        if (!user) {
            res.status(404).json({ error: 'Usuário não encontrado' });
            return;
        }
        const status = await (0, twoFactorHistoryService_1.getTwoFactorStatus)(String(req.user.id));
        const backupCodesCount = user.two_factor_backup_codes
            ? JSON.parse(user.two_factor_backup_codes).length
            : 0;
        res.status(200).json({
            enabled: status.enabled,
            required: status.required,
            mobile_enabled: status.mobile_enabled,
            mobile_required: status.mobile_required,
            email_enabled: status.email_enabled,
            backupCodesRemaining: backupCodesCount,
        });
    }
    catch (error) {
        (0, errorHandler_1.handleServiceError)(error, res);
    }
};
exports.get2FAStatus = get2FAStatus;
/**
 * Enable email 2FA for the authenticated user.
 * POST /auth/2fa/email/enable
 * Requires authentication + password confirmation.
 */
const enableEmail2FA = async (req, res) => {
    try {
        if (!req.user) {
            res.status(401).json({ error: 'Não autenticado' });
            return;
        }
        const userId = String(req.user.id);
        const alreadyEnabled = await (0, twoFactorHistoryService_1.getEmailTwoFactorEnabled)(userId);
        if (alreadyEnabled) {
            res.status(409).json({ error: '2FA por email já está ativado' });
            return;
        }
        await (0, twoFactorHistoryService_1.setEmailTwoFactorEnabled)(userId, true, userId);
        res.status(200).json({ message: '2FA por email ativado com sucesso' });
    }
    catch (error) {
        (0, errorHandler_1.handleServiceError)(error, res);
    }
};
exports.enableEmail2FA = enableEmail2FA;
/**
 * Disable email 2FA for the authenticated user.
 * POST /auth/2fa/email/disable
 * Requires authentication + password confirmation.
 */
const disableEmail2FA = async (req, res) => {
    try {
        if (!req.user) {
            res.status(401).json({ error: 'Não autenticado' });
            return;
        }
        const userId = String(req.user.id);
        // Verify current password before allowing disable
        const { senha, codigo } = req.body;
        if (!senha) {
            res.status(400).json({ error: 'Senha é obrigatória' });
            return;
        }
        const passwordRecord = await passwordService_1.PasswordService.getLatestPassword(userId);
        if (!passwordRecord) {
            res.status(404).json({ error: 'Usuário não encontrado' });
            return;
        }
        const passwordValid = await passwordService_1.PasswordService.verifyPassword(senha, passwordRecord.senha_hash);
        if (!passwordValid) {
            res.status(401).json({ error: 'Senha incorreta' });
            return;
        }
        const enabled = await (0, twoFactorHistoryService_1.getEmailTwoFactorEnabled)(userId);
        if (!enabled) {
            res.status(409).json({ error: '2FA por email já está desativado' });
            return;
        }
        // 2026-10-13: além da senha, o código que acabou de chegar ao e-mail
        // (POST /auth/2fa/email/request-otp) — prova de que a pessoa ainda lê
        // a caixa que o 2FA protege.
        if (!codigo) {
            res.status(400).json({ error: 'O código enviado ao seu e-mail é obrigatório para desativar o 2FA por e-mail' });
            return;
        }
        const conferido = await twoFactorService_1.TwoFactorService.conferirCodigo(userId, 'email', String(codigo));
        if (!conferido.ok) {
            res.status(401).json({ error: 'Código de verificação inválido ou expirado' });
            return;
        }
        await (0, twoFactorHistoryService_1.setEmailTwoFactorEnabled)(userId, false, userId);
        res.status(200).json({ message: '2FA por email desativado com sucesso' });
    }
    catch (error) {
        (0, errorHandler_1.handleServiceError)(error, res);
    }
};
exports.disableEmail2FA = disableEmail2FA;
/**
 * ADAPTIVE IP BINDING: Mark current session as trusted device
 * POST /auth/trust-device
 * Requires authentication
 */
const trustDevice = async (req, res) => {
    try {
        if (!req.sessionId) {
            res.status(401).json({ error: 'Não autenticado' });
            return;
        }
        // 2026-10-21: "confiar neste aparelho" é a pergunta feita logo depois
        // do login (senha + 2FA). Uma sessão roubada mais tarde não pode
        // gravar o aparelho do atacante como confiável: só vale nos
        // primeiros minutos da sessão.
        const sessao = await prismaClient_1.prisma.sessao.findUnique({ where: { id: req.sessionId }, select: { created_at: true } });
        if (!sessao || Date.now() - sessao.created_at.getTime() > TRUST_DEVICE_JANELA_MS) {
            res.status(403).json({ error: 'Só dá para confiar no aparelho logo após entrar. Saia e entre de novo.' });
            return;
        }
        await sessionServiceSecure_1.SecureSessionService.trustDevice(req.sessionId);
        res.status(200).json({
            message: 'Dispositivo marcado como confiável',
            sessionId: req.sessionId
        });
    }
    catch (error) {
        (0, errorHandler_1.handleServiceError)(error, res);
    }
};
exports.trustDevice = trustDevice;
/**
 * ADAPTIVE IP BINDING: Get security information for user's active sessions
 * GET /auth/security-info
 * Requires authentication
 */
const getSecurityInfo = async (req, res) => {
    try {
        if (!req.user) {
            res.status(401).json({ error: 'Não autenticado' });
            return;
        }
        const sessions = await sessionServiceSecure_1.SecureSessionService.getSecurityInfo(String(req.user.id));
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
    }
    catch (error) {
        (0, errorHandler_1.handleServiceError)(error, res);
    }
};
exports.getSecurityInfo = getSecurityInfo;
/**
 * ADAPTIVE IP BINDING: Revoke a specific session
 * DELETE /auth/sessions/:sessionId
 * Requires authentication
 */
const revokeSession = async (req, res) => {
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
        const success = await sessionServiceSecure_1.SecureSessionService.revokeSession(sessionId, String(req.user.id));
        if (!success) {
            res.status(404).json({ error: 'Sessão não encontrada ou já expirada' });
            return;
        }
        res.status(200).json({
            message: 'Sessão revogada com sucesso',
            sessionId
        });
    }
    catch (error) {
        (0, errorHandler_1.handleServiceError)(error, res);
    }
};
exports.revokeSession = revokeSession;
/**
 * Helper function to mask IP addresses for privacy
 * Examples:
 *   192.168.1.1 → 192.168.*.*
 *   2001:db8::1 → 2001:db8::*
 */
function maskIP(ip) {
    if (!ip)
        return 'Unknown';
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
//# sourceMappingURL=auth.controllers.js.map