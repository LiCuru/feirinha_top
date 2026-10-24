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
exports.app = void 0;
// Prepend ISO timestamp to every console output so logs are interpretable without a log aggregator
['log', 'warn', 'error', 'info', 'debug'].forEach(method => {
    const original = console[method].bind(console);
    console[method] = (...args) => original(`[${new Date().toISOString()}]`, ...args);
});
// Import necessary modules and types
const express_1 = __importStar(require("express"));
const prismaClient_1 = require("./prismaClient");
const cors_1 = __importDefault(require("cors")); // Import the cors package
const multer_1 = __importDefault(require("multer")); // Import multer for error handling
const cookie_parser_1 = __importDefault(require("cookie-parser")); // Import cookie parser
// Import user management controllers
const usuarios_controllers_1 = require("./controllers/usuarios.controllers");
// Import authentication controllers
const auth_controllers_1 = require("./controllers/auth.controllers");
const userProfile_controllers_1 = require("./controllers/userProfile.controllers");
const userEndereco_controllers_1 = require("./controllers/userEndereco.controllers");
const userSocialProfile_controllers_1 = require("./controllers/userSocialProfile.controllers");
const userWhatsapp_controllers_1 = require("./controllers/userWhatsapp.controllers");
const assinatura_controllers_1 = require("./controllers/assinatura.controllers");
const fiscal_controllers_1 = require("./controllers/fiscal.controllers");
const grupo_controllers_1 = require("./controllers/grupo.controllers");
const grupoSubresources_controllers_1 = require("./controllers/grupoSubresources.controllers");
const validationPerfil_1 = require("./middleware/validationPerfil");
const planta_controllers_1 = require("./controllers/planta.controllers");
const migracaoGrupo_controllers_1 = require("./controllers/migracaoGrupo.controllers");
const afiliacao_controllers_1 = require("./controllers/afiliacao.controllers");
const produtoArtesanal_controllers_1 = require("./controllers/produtoArtesanal.controllers");
const especie_controllers_1 = require("./controllers/especie.controllers");
const geo_controllers_1 = require("./controllers/geo.controllers");
const marketplace_controllers_1 = require("./controllers/marketplace.controllers");
const previaLink_controllers_1 = require("./controllers/previaLink.controllers");
const plantaVisibilityProposal_controllers_1 = require("./controllers/plantaVisibilityProposal.controllers");
const atividade_controllers_1 = require("./controllers/atividade.controllers");
const social_controllers_1 = require("./controllers/social.controllers");
const gasto_controllers_1 = require("./controllers/gasto.controllers");
const cardHistorico_controllers_1 = require("./controllers/cardHistorico.controllers");
const grupoMember_controllers_1 = require("./controllers/grupoMember.controllers");
// D53: histórico de gestoras, política de repasse e e-mail de avisos.
const grupoMember_controllers_2 = require("./controllers/grupoMember.controllers");
const marketplace_controllers_2 = require("./controllers/marketplace.controllers");
const avisos_controllers_1 = require("./controllers/avisos.controllers");
const grupoPessoa_controllers_1 = require("./controllers/grupoPessoa.controllers");
// Import 2FA specific controllers
const twoFactor_controllers_1 = require("./controllers/twoFactor.controllers");
// Import image controllers
const imagens_controllers_1 = require("./controllers/imagens.controllers");
// Import security dashboard controllers
const securityDashboard_controllers_1 = require("./controllers/securityDashboard.controllers");
// Import device detail view controller
const deviceDetailView_controllers_1 = require("./controllers/deviceDetailView.controllers");
// Import access grant controllers
const accessGrant_controllers_1 = require("./controllers/accessGrant.controllers");
// IP Block Management
const ipBlock_controller_1 = require("./controllers/ipBlock.controller");
// Terms & Privacy Policy
const termsAndPolicy_controllers_1 = require("./controllers/termsAndPolicy.controllers");
// Security Alerts
const securityAlert_controller_1 = require("./controllers/securityAlert.controller");
// Import validation middleware
const validation_1 = require("./middleware/validation");
// Import session authentication middleware
const sessionAuth_1 = require("./middleware/sessionAuth");
// Import device verification middleware
// Import admin authorization middleware
const adminAuth_1 = require("./middleware/adminAuth");
// Import activity logging middleware
const activityLogger_1 = require("./middleware/activityLogger");
// Import security check middleware
const securityCheck_1 = require("./middleware/securityCheck");
// Import threat detection middleware
const threatDetection_1 = require("./middleware/threatDetection");
const vitrineVisita_controllers_1 = require("./controllers/vitrineVisita.controllers");
// Import IP spoofing detection middleware
const ipSpoofingDetection_1 = require("./middleware/ipSpoofingDetection");
// Import session cleanup service
const sessionCleanupService_1 = require("./services/infra/sessionCleanupService");
const passwordResetTokenCleanupService_1 = require("./services/infra/passwordResetTokenCleanupService");
const devolucaoAutoAceiteService_1 = require("./services/marketplace/devolucaoAutoAceiteService");
const reembolsoEncerramentoService_1 = require("./services/marketplace/reembolsoEncerramentoService");
const comprovanteRecusadoService_1 = require("./services/marketplace/comprovanteRecusadoService");
const openFinance_controllers_1 = require("./controllers/openFinance.controllers");
const contaBancariaApi_controllers_1 = require("./controllers/contaBancariaApi.controllers");
const pixBancoVarreduraService_1 = require("./services/marketplace/pixBanco/pixBancoVarreduraService");
const pixSimulador_controllers_1 = require("./controllers/pixSimulador.controllers");
const identidade_controllers_1 = require("./controllers/identidade.controllers");
const moderacaoUsuario_controllers_1 = require("./controllers/moderacaoUsuario.controllers");
const compraBloqueio_controllers_1 = require("./controllers/compraBloqueio.controllers");
const validationPerfil_2 = require("./middleware/validationPerfil");
const baixaLembreteService_1 = require("./services/marketplace/baixaLembreteService");
const repasseLembreteService_1 = require("./services/marketplace/repasseLembreteService");
const securityLogCleanupService_1 = require("./services/infra/securityLogCleanupService");
const contaExclusaoService_1 = require("./services/user/contaExclusaoService");
const securityAlertHistoricoService_1 = require("./services/infra/securityAlertHistoricoService");
const push_controllers_1 = require("./controllers/push.controllers");
const configGuard_1 = require("./utils/configGuard");
const reservaExpiracaoService_1 = require("./services/marketplace/reservaExpiracaoService");
require('dotenv').config({ path: __dirname + '/./../../.env' });
// Create an Express application
exports.app = (0, express_1.default)();
// Sem "X-Powered-By: Express" em resposta nenhuma — inclusive no preflight
// OPTIONS, que o cors() responde antes do middleware de cabeçalhos abaixo.
exports.app.disable('x-powered-by');
// Trust proxy configuration
// SECURITY: the client IP is ONLY ever derived by Express from this list
// (req.ip) — never from a header the client can write (see utils/getClientIP).
// Trusted hops: Cloudflare's edge, plus the private hop right in front of the
// API (Caddy on the VPS compose network, the ingress on k8s, the Docker
// gateway/cloudflared on the dev machine). The reverse proxy in front must
// itself only accept X-Forwarded-For from Cloudflare (deploy/vps/Caddyfile:
// `trusted_proxies`), and the origin must not be reachable from anywhere else
// (docs/DEPLOY_VPS.md: firewall restrito às faixas do Cloudflare).
// Cloudflare IP ranges (update periodically from https://www.cloudflare.com/ips/)
const cloudflareIPRanges = [
    // IPv4
    '173.245.48.0/20', '103.21.244.0/22', '103.22.200.0/22', '103.31.4.0/22',
    '141.101.64.0/18', '108.162.192.0/18', '190.93.240.0/20', '188.114.96.0/20',
    '197.234.240.0/22', '198.41.128.0/17', '162.158.0.0/15', '104.16.0.0/13',
    '104.24.0.0/14', '172.64.0.0/13', '131.0.72.0/22',
    // IPv6
    '2400:cb00::/32', '2606:4700::/32', '2803:f800::/32', '2405:b500::/32',
    '2405:8100::/32', '2a06:98c0::/29', '2c0f:f248::/32'
];
exports.app.set('trust proxy', ['loopback', 'uniquelocal', ...cloudflareIPRanges]);
// Custom CORS configuration with support for private network development access.
// Problem: Mobile devices on the same LAN often access the frontend via a different 192.168.x.x host
// or the host machine changes IP. Hard-coding a single LAN IP breaks connectivity producing a fetch error
// that the frontend maps to "Erro de conexão com o servidor".
// Solution: Allow common private network ranges in development while keeping production strict.
// Track recent CORS decisions for debugging
const recentCorsDecisions = [];
function recordCors(origin, allowed, reason) {
    recentCorsDecisions.unshift({ origin, allowed, reason, time: new Date().toISOString() });
    if (recentCorsDecisions.length > 50)
        recentCorsDecisions.pop();
}
const corsOptions = {
    origin: function (origin, callback) {
        const isProd = process.env.NODE_ENV === 'production' || process.env.NODE_ENV === 'staging';
        const permissive = !isProd && ((process.env.PERMISSIVE_DEV_CORS || '').toLowerCase() === 'true' || (process.env.DEBUG_FORCE_PERMISSIVE || '').toLowerCase() === 'true');
        if (permissive) {
            recordCors(origin, true, 'PERMISSIVE_DEV_CORS');
            return callback(null, true);
        }
        // Allow requests with no origin (native apps, curl, some security proxies)
        // CrowdStrike and similar enterprise security tools may strip the Origin header
        if (!origin) {
            recordCors(origin, true, 'no-origin-enterprise-proxy');
            return callback(null, true);
        }
        // Domínio definitivo (2026-08-23): feirinhatop.com.
        // + a origem de FRONTEND_BASE_URL (o endereço que o próprio servidor
        //   põe nos links de e-mail — é configuração de confiança) e as de
        //   CORS_EXTRA_ORIGINS (lista separada por vírgula). É o que deixa uma
        //   instância publicada por túnel rodar com NODE_ENV=production e a
        //   allowlist fechada, em vez de PERMISSIVE_DEV_CORS=true.
        const origemDe = (u) => { try {
            return new URL(u).origin;
        }
        catch {
            return null;
        } };
        const PROD_ORIGINS = [
            'https://feirinhatop.com',
            'https://www.feirinhatop.com',
            'https://staging.feirinhatop.com',
            ...[process.env.FRONTEND_BASE_URL || '', ...(process.env.CORS_EXTRA_ORIGINS || '').split(',')]
                .map((s) => origemDe(s.trim()))
                .filter((o) => !!o),
        ];
        const extraDev = (process.env.DEV_CORS_ALLOW_ORIGINS || '')
            .split(',')
            .map(s => s.trim())
            .filter(Boolean);
        const DEV_EXPLICIT = [
            'http://localhost:5173',
            'https://localhost:5173',
            'http://localhost:3000',
            'https://localhost:3000',
            'http://192.168.2.15:5173',
            ...extraDev
        ];
        // Allow any private LAN host with typical dev ports (3000/5173) or any port if ALLOW_LAN=any_ports
        const privateAnyPort = (process.env.LAN_PORT_FLEX || '').toLowerCase() === 'true';
        const PRIVATE_NET_REGEX = privateAnyPort
            ? /^https?:\/\/(?:localhost|127\.0\.0\.1|192\.168|10\.|172\.(1[6-9]|2[0-9]|3[0-1]))\.(?:\d{1,3})\.(?:\d{1,3})(?::\d{2,5})?$/
            : /^https?:\/\/(?:192\.168|10\.|172\.(1[6-9]|2[0-9]|3[0-1]))\.(?:\d{1,3})\.(?:\d{1,3}):(?:3000|5173)$/;
        if (isProd) {
            if (PROD_ORIGINS.includes(origin)) {
                recordCors(origin, true, 'prod-allowlist');
                return callback(null, true);
            }
            recordCors(origin, false, 'prod-block');
            console.warn('[CORS:PROD] Blocked origin:', origin);
            return callback(new Error('Not allowed by CORS'));
        }
        const allowLan = (process.env.ALLOW_LAN || 'true').toLowerCase() !== 'false';
        if (DEV_EXPLICIT.includes(origin)) {
            recordCors(origin, true, 'dev-explicit');
            return callback(null, true);
        }
        if (allowLan && PRIVATE_NET_REGEX.test(origin)) {
            recordCors(origin, true, 'dev-private-net');
            return callback(null, true);
        }
        recordCors(origin, false, 'dev-block');
        console.warn('[CORS:DEV] Blocked origin:', origin);
        console.info('Explicit dev origins:', DEV_EXPLICIT, 'LAN enabled:', allowLan, 'flex ports:', privateAnyPort);
        return callback(new Error('Not allowed by CORS'));
    },
    methods: 'GET,POST,DELETE,PUT,PATCH,OPTIONS',
    // Include headers commonly added by enterprise security tools
    allowedHeaders: [
        'Content-Type',
        'Authorization',
        'X-Requested-With',
        'Accept',
        'x-device-info',
        // Lens: acting-as-grupo context (see middleware/grupoContexto.ts).
        // Without this entry the browser preflight rejects every in-context
        // request and fetch throws "Erro de conexão" across the whole app.
        'x-grupo-contexto',
        // CrowdStrike and similar tools
        'X-Forwarded-For',
        'X-Forwarded-Host',
        'X-Forwarded-Proto',
        'X-Real-IP',
        // Additional security headers
        'X-Client-IP',
        'X-ProxyUser-IP',
        'CF-Connecting-IP',
        'True-Client-IP',
        // Cache control for security scanning
        'Cache-Control',
        'Pragma',
    ].join(','),
    credentials: true,
    // Handle preflight caching to reduce OPTIONS requests through security proxies
    maxAge: 86400, // 24 hours
};
// Create a Router instance for handling task-related routes
const taskRouter = (0, express_1.Router)();
// Use the custom CORS options
exports.app.use((0, cors_1.default)(corsOptions));
// Optional HTTP debug logging (enable with DEBUG_HTTP=true)
if ((process.env.DEBUG_HTTP || '').toLowerCase() === 'true') {
    exports.app.use((req, res, next) => {
        const start = Date.now();
        const origin = req.headers.origin;
        console.log(`[HTTP-REQ] ${req.method} ${req.originalUrl} origin=${origin}`);
        res.on('finish', () => {
            console.log(`[HTTP-RES] ${req.method} ${req.originalUrl} status=${res.statusCode} dur=${Date.now() - start}ms origin=${origin}`);
        });
        next();
    });
}
// Security headers middleware
exports.app.use((req, res, next) => {
    // Remove server information
    res.removeHeader('X-Powered-By');
    // Security headers
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'DENY');
    // "0" desliga o filtro legado de XSS dos navegadores antigos: o modo
    // "1; mode=block" abria brechas próprias e os navegadores atuais o
    // ignoram; a proteção real é a CSP abaixo.
    res.setHeader('X-XSS-Protection', '0');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    // geolocation=(self): mesma política do documento do frontend
    // (deploy/vps/Caddyfile) — o Mercado usa navigator.geolocation para pinar
    // a cidade do comprador. Esta cópia só vale se a API servir HTML.
    res.setHeader('Permissions-Policy', 'geolocation=(self), microphone=(), camera=()');
    // Strict-Transport-Security (HSTS) - Force HTTPS in production
    const isProd = process.env.NODE_ENV === 'production' || process.env.NODE_ENV === 'staging';
    if (isProd) {
        res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains; preload');
    }
    // Content Security Policy (adjust as needed for your frontend)
    // Allow broader connect-src in development so that a mobile device accessing the frontend via a LAN IP
    // can still reach the API (which may be the same host:3000). In production keep it strict (self + primary domains).
    const connectSrc = isProd
        ? "'self' https://feirinhatop.com https://www.feirinhatop.com"
        : "*"; // In development allow any connect target to simplify LAN/mobile testing
    res.setHeader('Content-Security-Policy', `default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: https:; connect-src ${connectSrc}; frame-ancestors 'none';`);
    next();
});
// In development, disable HTTP caching to avoid 304/empty bodies during iteration
if ((process.env.NODE_ENV || '').toLowerCase() !== 'production' && ((process.env.DISABLE_HTTP_CACHE || 'true').toLowerCase() === 'true')) {
    // Disable ETag generation
    exports.app.set('etag', false);
    // Prevent browsers/proxies from caching API responses
    exports.app.use((req, res, next) => {
        res.setHeader('Cache-Control', 'no-store');
        next();
    });
}
// Configure middleware for parsing JSON and URL-encoded data
// Request bodies are NEVER logged: a login body carries the password in clear.
// 1 MB is ample for every JSON route (files go through multer as multipart,
// with their own limits); the old 10 MB ceiling was a cheap memory-DoS lever.
exports.app.use(express_1.default.json({
    limit: '1mb',
    verify: (req, res, buf) => {
        // Skip verification for preflight or empty bodies
        if (req.method === 'OPTIONS' || !buf || buf.length === 0)
            return;
        // Corpo cru para webhooks assinados (Open Finance): o HMAC é sobre os
        // bytes recebidos, não sobre o JSON re-serializado.
        req.rawBody = buf.toString('utf8');
        try {
            JSON.parse(buf.toString());
        }
        catch (e) {
            throw new Error('Invalid JSON');
        }
    }
}));
exports.app.use(express_1.default.urlencoded({
    extended: false,
    limit: '1mb',
    parameterLimit: 100 // Limit number of parameters
}));
// body-parser ≥ 1.20.6 (2026-10-21) deixa req.body indefinido quando o
// Content-Type não é dos que ele entende (text/plain etc.); antes era {}.
// Os controllers desestruturam req.body — sem isto, um POST com tipo errado
// vira 500 em vez de 400.
exports.app.use((req, _res, next) => { if (req.body === undefined)
    req.body = {}; next(); });
exports.app.use(express_1.default.static('public'));
// Add cookie parser middleware
exports.app.use((0, cookie_parser_1.default)());
// Apply global sanitization middleware
exports.app.use(validation_1.sanitizeBody);
// Global rate limiter — safety net for every route.
// Per-route limiters are tighter and fire before this ceiling is reached.
exports.app.use(validation_1.globalRateLimiter);
// Start a per-request AsyncLocalStorage context for auto-detecting touched DB tables.
exports.app.use(activityLogger_1.initRequestContext);
// Device verification middleware is applied per-route after authenticateSession
// This middleware checks if the device characteristics match the session's stored device
// Per-route rate limiters (tighter limits for sensitive endpoints)
// IP-based limiters for public/unauthenticated endpoints (prevent brute force, account enumeration)
const registerLimiter = (0, validation_1.createIPRateLimiter)(15 * 60 * 1000, 5, 'Máximo 5 registros por IP a cada 15 minutos');
// Leituras públicas (2026-10-21): limitadores próprios abaixo do global de
// 200/min. A busca da feirinha (/produtos) carrega até 500 anúncios com
// perfis e contagens por chamada; perfis/vitrines/prévias carregam grupos e
// contatos. Sem teto próprio um IP sozinho vira pressão no Postgres sem
// tocar em login. A feirinha tem teto mais alto: a tela busca a cada filtro.
const catalogoPublicoLimiter = (0, validation_1.createIPRateLimiter)(60 * 1000, 120, 'Muitas buscas deste IP; tente em um minuto');
const leituraPublicaLimiter = (0, validation_1.createIPRateLimiter)(60 * 1000, 60, 'Muitas consultas deste IP; tente em um minuto');
// Failures only: a group onboarding from one shared IP (CGNAT / one hall
// router) must not lock itself out with successful logins.
const loginLimiter = (0, validation_1.createIPRateLimiter)(15 * 60 * 1000, 10, 'Máximo 10 tentativas de login por IP a cada 15 minutos', { countOnlyFailures: true });
const passwordResetRequestLimiter = (0, validation_1.createIPRateLimiter)(60 * 60 * 1000, 3, 'Máximo 3 solicitações de reset por IP a cada hora');
const cepLimiter = (0, validation_1.createIPRateLimiter)(60 * 1000, 20, 'Máximo 20 consultas de CEP por IP por minuto');
// Consumir um token de reset: a tentativa em si custa um hash, então o teto é
// baixo; quem erra o link dez vezes numa hora não é a dona da conta.
const passwordResetConfirmLimiter = (0, validation_1.createIPRateLimiter)(60 * 60 * 1000, 10, 'Máximo 10 tentativas de redefinição de senha por IP a cada hora');
// Webhook/simulador do Open Finance: público, mas nunca sem teto.
const openFinanceWebhookLimiter = (0, validation_1.createIPRateLimiter)(60 * 1000, 120, 'Muitas chamadas deste IP; tente em um minuto');
// User-based limiters for authenticated endpoints (fair per-user limits)
const uploadImageLimiter = (0, validation_1.createUserRateLimiter)(60 * 1000, 20, 'Máximo 20 uploads de imagem por minuto');
const passwordChangeLimiter = (0, validation_1.createUserRateLimiter)(60 * 60 * 1000, 3, 'Máximo 3 mudanças de senha por hora');
// Content management limiters
const deleteImageLimiter = (0, validation_1.createUserRateLimiter)(60 * 1000, 20, 'Máximo 20 exclusões de imagens por minuto');
// Account management limiters
const logoutLimiter = (0, validation_1.createUserRateLimiter)(60 * 1000, 10, 'Máximo 10 logouts por minuto');
const logoutAllLimiter = (0, validation_1.createUserRateLimiter)(5 * 60 * 1000, 3, 'Máximo 3 logouts de todas as sessões a cada 5 minutos');
const revokeSessionLimiter = (0, validation_1.createUserRateLimiter)(60 * 1000, 10, 'Máximo 10 revogações de sessão por minuto');
// Hybrid limiters for sensitive operations (both IP and user limits)
const deleteAccountLimiter = (0, validation_1.createHybridRateLimiter)(60 * 60 * 1000, 2, 5, 'Máximo 2 tentativas de exclusão de conta por usuário a cada hora', 'Máximo 5 tentativas de exclusão de conta por IP a cada hora');
const exportDataLimiter = (0, validation_1.createHybridRateLimiter)(60 * 60 * 1000, 3, 10, 'Máximo 3 cópias dos seus dados por hora', 'Máximo 10 cópias de dados por IP a cada hora');
const setup2FALimiter = (0, validation_1.createHybridRateLimiter)(60 * 60 * 1000, 5, 10, 'Máximo 5 configurações de 2FA por usuário a cada hora', 'Máximo 10 configurações de 2FA por IP a cada hora');
const verify2FASetupLimiter = (0, validation_1.createHybridRateLimiter)(60 * 60 * 1000, 10, 20, 'Máximo 10 verificações de 2FA por usuário a cada hora', 'Máximo 20 verificações de 2FA por IP a cada hora');
const disable2FALimiter = (0, validation_1.createHybridRateLimiter)(60 * 60 * 1000, 3, 10, 'Máximo 3 desativações de 2FA por usuário a cada hora', 'Máximo 10 desativações de 2FA por IP a cada hora');
const regenerateBackupCodesLimiter = (0, validation_1.createHybridRateLimiter)(60 * 60 * 1000, 3, 10, 'Máximo 3 regenerações de códigos de backup por usuário a cada hora', 'Máximo 10 regenerações por IP a cada hora');
const trustDeviceLimiter = (0, validation_1.createHybridRateLimiter)(60 * 60 * 1000, 5, 15, 'Máximo 5 dispositivos confiáveis por usuário a cada hora', 'Máximo 15 dispositivos confiáveis por IP a cada hora');
const request2FARecoveryLimiter = (0, validation_1.createIPRateLimiter)(60 * 60 * 1000, 3, 'Máximo 3 solicitações de recuperação 2FA por IP a cada hora');
const verify2FARecoveryLimiter = (0, validation_1.createIPRateLimiter)(60 * 60 * 1000, 5, 'Máximo 5 tentativas de verificação de recuperação 2FA por IP a cada hora');
// Detect and log IP spoofing attempts (before other security middleware)
// This is non-blocking - only logs suspicious activity
taskRouter.use(ipSpoofingDetection_1.detectAndLogIPSpoofing);
// Log authenticated requests automatically (skips when req.user is absent).
taskRouter.use(activityLogger_1.activityLogger);
// User registration (public endpoint)
taskRouter.post('/register', securityCheck_1.checkSecurityRestrictions, threatDetection_1.detectThreats, registerLimiter, (0, validation_1.validateBody)(validation_1.registerSchema), auth_controllers_1.register);
// Authentication routes (no authentication required)
taskRouter.post('/auth/login', securityCheck_1.checkSecurityRestrictions, loginLimiter, (0, validation_1.validateBody)(validation_1.loginSchema), auth_controllers_1.login);
// Entrar com Google — mesmo limitador e mesmas restrições do login por senha.
taskRouter.post('/auth/google', securityCheck_1.checkSecurityRestrictions, loginLimiter, (0, validation_1.validateBody)(validation_1.googleLoginSchema), auth_controllers_1.googleLogin);
// Email verification. A confirmação pode levar a senha do cadastro no corpo
// (POST); o limitador conta só falhas — é um ponto onde dá para tentar senha.
const verifyEmailLimiter = (0, validation_1.createIPRateLimiter)(15 * 60 * 1000, 10, 'Máximo 10 tentativas de verificação de e-mail por IP a cada 15 minutos', { countOnlyFailures: true });
taskRouter.post('/auth/verify-email', verifyEmailLimiter, auth_controllers_1.verifyEmail);
taskRouter.get('/auth/verify-email', verifyEmailLimiter, auth_controllers_1.verifyEmail);
// Reenvio do link de verificação (24 h) — saída para quem perdeu o prazo.
taskRouter.post('/auth/resend-verification', passwordResetRequestLimiter, auth_controllers_1.resendVerification);
// Password reset (public endpoint)
taskRouter.post('/auth/reset-password-request', securityCheck_1.checkSecurityRestrictions, threatDetection_1.detectThreats, passwordResetRequestLimiter, (0, validation_1.validateBody)(validation_1.passwordResetRequestSchema), auth_controllers_1.requestPasswordReset);
taskRouter.post('/auth/reset-password', securityCheck_1.checkSecurityRestrictions, threatDetection_1.detectThreats, passwordResetConfirmLimiter, (0, validation_1.validateBody)(validation_1.passwordResetSchema), auth_controllers_1.resetPassword);
// 2FA na redefinição (2026-10-13): a tela pergunta o que o link exige
// (senha nova só, ou também o código e por quais métodos) e, para contas com
// 2FA por e-mail, pede o código. Mesmo teto por IP do consumo do link.
taskRouter.post('/auth/reset-password/etapa', securityCheck_1.checkSecurityRestrictions, threatDetection_1.detectThreats, passwordResetConfirmLimiter, (0, validation_1.validateBody)(validation_1.passwordResetTokenSchema), auth_controllers_1.resetPasswordEtapa);
taskRouter.post('/auth/reset-password/request-email-otp', securityCheck_1.checkSecurityRestrictions, threatDetection_1.detectThreats, passwordResetRequestLimiter, (0, validation_1.validateBody)(validation_1.passwordResetTokenSchema), auth_controllers_1.resetPasswordRequestEmailOtp);
// Protected authentication routes (authentication required)
taskRouter.post('/auth/logout', sessionAuth_1.authenticateSession, threatDetection_1.monitorThreats, logoutLimiter, auth_controllers_1.logout);
taskRouter.post('/auth/logout-all', sessionAuth_1.authenticateSession, threatDetection_1.detectThreats, logoutAllLimiter, auth_controllers_1.logoutAll);
taskRouter.get('/auth/me', sessionAuth_1.authenticateSession, threatDetection_1.monitorThreats, auth_controllers_1.getCurrentUser);
taskRouter.get('/auth/profile', sessionAuth_1.authenticateSession, threatDetection_1.monitorThreats, auth_controllers_1.getUserProfile);
// ── User profile routes ────────────────────────────────────────────────────
const A = [sessionAuth_1.authenticateSession, threatDetection_1.monitorThreats];
taskRouter.get('/auth/profile/full', ...A, userProfile_controllers_1.getFullProfile);
taskRouter.put('/auth/profile/nome', ...A, (0, validation_1.validateBody)(validationPerfil_1.updateNomeBody), userProfile_controllers_1.updateNome);
taskRouter.put('/auth/profile/bio', ...A, userProfile_controllers_1.updateBio);
taskRouter.put('/auth/profile/slug', ...A, (0, validation_1.validateBody)(validationPerfil_1.updateSlugBody), userProfile_controllers_1.updateSlug);
// Horário dos pedidos (gates the user's listings in the feirinha) + entregas.
taskRouter.put('/auth/profile/horarios', ...A, (0, validation_1.validateBody)(validationPerfil_1.updateHorariosBody), userProfile_controllers_1.updateHorarios);
// Dados de recebimento do vendedor (CPF + chave Pix).
taskRouter.put('/auth/profile/recebimento', ...A, (0, validation_1.validateBody)(validationPerfil_1.updateRecebimentoBody), userProfile_controllers_1.updateRecebimento);
// Configuração de entrega do vendedor (taxa local fixa + opt-in Correios).
taskRouter.put('/auth/profile/entrega', ...A, (0, validation_1.validateBody)(validationPerfil_1.updateEntregaBody), userProfile_controllers_1.updateEntrega);
taskRouter.put('/auth/profile/avatar', ...A, (0, validation_1.validateBody)(validationPerfil_1.setAvatarBody), userProfile_controllers_1.setAvatar);
// Cadastro fiscal do vendedor ("qual destes você tem?") — deriva perfil_fiscal
// e grava histórico append-only. Gate para anunciar / Pix / Correios.
taskRouter.get('/auth/perfil/cadastro-fiscal', ...A, fiscal_controllers_1.getMeuCadastroFiscal);
taskRouter.put('/auth/perfil/cadastro-fiscal', ...A, (0, validation_1.validateBody)(validationPerfil_1.cadastroFiscalBody), fiscal_controllers_1.putMeuCadastroFiscal);
taskRouter.post('/auth/profile/enderecos/preview', ...A, (0, validation_1.validateBody)(validationPerfil_1.cepPreviewBody), userEndereco_controllers_1.previewCep);
taskRouter.get('/auth/profile/enderecos', ...A, userEndereco_controllers_1.listEnderecos);
taskRouter.post('/auth/profile/enderecos', ...A, (0, validation_1.validateBody)(validationPerfil_1.addEnderecoBody), userEndereco_controllers_1.addEndereco);
taskRouter.delete('/auth/profile/enderecos/:enderecoId', ...A, (0, validation_1.validateParams)(validationPerfil_1.enderecoIdParams), userEndereco_controllers_1.removeEndereco);
taskRouter.get('/auth/profile/social-profiles', ...A, userSocialProfile_controllers_1.listSocialProfiles);
taskRouter.post('/auth/profile/social-profiles', ...A, (0, validation_1.validateBody)(validationPerfil_1.socialProfileBody), userSocialProfile_controllers_1.addSocialProfile);
taskRouter.delete('/auth/profile/social-profiles/:socialProfileId', ...A, (0, validation_1.validateParams)(validationPerfil_1.socialProfileIdParams), userSocialProfile_controllers_1.removeSocialProfile);
taskRouter.get('/auth/profile/whatsapp', ...A, userWhatsapp_controllers_1.listWhatsapp);
taskRouter.post('/auth/profile/whatsapp', ...A, (0, validation_1.validateBody)(validationPerfil_1.whatsappBody), userWhatsapp_controllers_1.addWhatsapp);
taskRouter.delete('/auth/profile/whatsapp/:whatsappId', ...A, (0, validation_1.validateParams)(validationPerfil_1.whatsappIdParams), userWhatsapp_controllers_1.removeWhatsapp);
// ── Grupo CRUD ─────────────────────────────────────────────────────────────
taskRouter.post('/auth/grupos', ...A, (0, validation_1.validateBody)(validationPerfil_1.createGrupoBody), grupo_controllers_1.createGrupo);
taskRouter.get('/auth/grupos', ...A, grupo_controllers_1.listMyGrupos);
// Invitations — registered before /:grupoId so "convites" isn't captured as an id.
taskRouter.get('/auth/grupos/convites', ...A, grupoMember_controllers_1.listMyGrupoConvites);
// Grant catalogue (funcionalidade × valid acessos) — also before /:grupoId.
taskRouter.get('/auth/grupos/permissoes-catalogo', ...A, grupoMember_controllers_1.getGrupoPermissoesCatalogo);
taskRouter.get('/auth/grupos/:grupoId', ...A, (0, validation_1.validateParams)(validationPerfil_1.grupoIdParams), grupo_controllers_1.getGrupo);
// Cadastro fiscal do grupo (o veículo de CNPJ): perfil/gerenciar grava; membro lê mascarado.
taskRouter.get('/auth/grupos/:grupoId/cadastro-fiscal', ...A, (0, validation_1.validateParams)(validationPerfil_1.grupoIdParams), fiscal_controllers_1.getCadastroFiscalGrupo);
taskRouter.put('/auth/grupos/:grupoId/cadastro-fiscal', ...A, (0, validation_1.validateParams)(validationPerfil_1.grupoIdParams), (0, validation_1.validateBody)(validationPerfil_1.cadastroFiscalBody), fiscal_controllers_1.putCadastroFiscalGrupo);
// Must be registered before nothing in particular — distinct path segment, but
// kept next to getGrupo since it is the same resource read from the caller's
// own-access angle.
taskRouter.get('/auth/grupos/:grupoId/minhas-permissoes', ...A, (0, validation_1.validateParams)(validationPerfil_1.grupoIdParams), grupo_controllers_1.getMinhasPermissoesGrupo);
// Afiliação (2026-10-23): "Vender a Feirinha" — só existe no grupo da plataforma (GRUPO_PLATAFORMA_ID).
taskRouter.get('/auth/grupos/:grupoId/afiliacao', ...A, (0, validation_1.validateParams)(validationPerfil_1.grupoIdParams), afiliacao_controllers_1.getAfiliacao);
taskRouter.post('/auth/grupos/:grupoId/afiliacao/aceite', ...A, (0, validation_1.validateParams)(validationPerfil_1.grupoIdParams), afiliacao_controllers_1.aceitarAfiliacao);
// D71 (2026-10-24): aba "Indicações", cupom na assinatura e operação dos cupons.
taskRouter.get('/auth/afiliacao/vendedora', ...A, afiliacao_controllers_1.getSouVendedora);
taskRouter.get('/auth/afiliacao/painel', ...A, afiliacao_controllers_1.getPainelAfiliacao);
taskRouter.post('/auth/assinatura/cupom', ...A, (0, validation_1.validateBody)(validationPerfil_1.aplicarCupomBody), afiliacao_controllers_1.aplicarCupomAssinatura);
taskRouter.get('/auth/afiliacao/cupons', ...A, afiliacao_controllers_1.listCuponsAfiliacao);
taskRouter.put('/auth/afiliacao/cupons/:cupomId/ativo', ...A, (0, validation_1.validateParams)(validationPerfil_1.cupomIdParams), (0, validation_1.validateBody)(validationPerfil_1.cupomAtivoBody), afiliacao_controllers_1.setCupomAtivo);
taskRouter.put('/auth/grupos/:grupoId', ...A, (0, validation_1.validateParams)(validationPerfil_1.grupoIdParams), (0, validation_1.validateBody)(validationPerfil_1.updateGrupoBody), grupo_controllers_1.updateGrupo);
// ── Grupo sub-resources ────────────────────────────────────────────────────
taskRouter.put('/auth/grupos/:grupoId/nome', ...A, (0, validation_1.validateParams)(validationPerfil_1.grupoIdParams), (0, validation_1.validateBody)(validationPerfil_1.updateNomeBody), grupoSubresources_controllers_1.updateGrupoNome);
taskRouter.put('/auth/grupos/:grupoId/bio', ...A, (0, validation_1.validateParams)(validationPerfil_1.grupoIdParams), (0, validation_1.validateBody)(validationPerfil_1.updateGrupoBioBody), grupo_controllers_1.updateGrupoBio);
// Horário dos pedidos (gates the grupo's listings in the feirinha) + entregas.
taskRouter.put('/auth/grupos/:grupoId/horarios', ...A, (0, validation_1.validateParams)(validationPerfil_1.grupoIdParams), (0, validation_1.validateBody)(validationPerfil_1.updateHorariosBody), grupo_controllers_1.updateGrupoHorarios);
// Split de pagamento do grupo — % de cada venda grupo-branded que fica com o
// grupo (o restante vai ao produtor). Leitura: qualquer membro; escrita: quem
// gerencia o perfil (validado no service).
taskRouter.get('/auth/grupos/:grupoId/comissao', ...A, (0, validation_1.validateParams)(validationPerfil_1.grupoIdParams), grupo_controllers_1.getGrupoComissao);
taskRouter.put('/auth/grupos/:grupoId/comissao', ...A, (0, validation_1.validateParams)(validationPerfil_1.grupoIdParams), (0, validation_1.validateBody)(validationPerfil_1.setGrupoComissaoBody), grupo_controllers_1.setGrupoComissao);
taskRouter.post('/auth/grupos/:grupoId/enderecos/preview', ...A, (0, validation_1.validateParams)(validationPerfil_1.grupoIdParams), (0, validation_1.validateBody)(validationPerfil_1.cepPreviewBody), grupoSubresources_controllers_1.previewGrupoCep);
taskRouter.get('/auth/grupos/:grupoId/enderecos', ...A, (0, validation_1.validateParams)(validationPerfil_1.grupoIdParams), grupoSubresources_controllers_1.listGrupoEnderecos);
taskRouter.post('/auth/grupos/:grupoId/enderecos', ...A, (0, validation_1.validateParams)(validationPerfil_1.grupoIdParams), (0, validation_1.validateBody)(validationPerfil_1.addEnderecoBody), grupoSubresources_controllers_1.addGrupoEndereco);
taskRouter.delete('/auth/grupos/:grupoId/enderecos/:enderecoId', ...A, (0, validation_1.validateParams)(validationPerfil_1.grupoEnderecoParams), grupoSubresources_controllers_1.removeGrupoEndereco);
// Which address the identity header displays (one per grupo).
taskRouter.put('/auth/grupos/:grupoId/enderecos/:enderecoId/principal', ...A, (0, validation_1.validateParams)(validationPerfil_1.grupoEnderecoParams), grupoSubresources_controllers_1.setGrupoEnderecoPrincipal);
taskRouter.get('/auth/grupos/:grupoId/social-profiles', ...A, (0, validation_1.validateParams)(validationPerfil_1.grupoIdParams), grupoSubresources_controllers_1.listGrupoSocials);
taskRouter.post('/auth/grupos/:grupoId/social-profiles', ...A, (0, validation_1.validateParams)(validationPerfil_1.grupoIdParams), (0, validation_1.validateBody)(validationPerfil_1.socialProfileBody), grupoSubresources_controllers_1.addGrupoSocial);
taskRouter.delete('/auth/grupos/:grupoId/social-profiles/:socialProfileId', ...A, (0, validation_1.validateParams)(validationPerfil_1.grupoSocialParams), grupoSubresources_controllers_1.removeGrupoSocial);
taskRouter.get('/auth/grupos/:grupoId/whatsapp', ...A, (0, validation_1.validateParams)(validationPerfil_1.grupoIdParams), grupoSubresources_controllers_1.listGrupoWhatsapps);
taskRouter.post('/auth/grupos/:grupoId/whatsapp', ...A, (0, validation_1.validateParams)(validationPerfil_1.grupoIdParams), (0, validation_1.validateBody)(validationPerfil_1.whatsappBody), grupoSubresources_controllers_1.addGrupoWhatsapp);
taskRouter.delete('/auth/grupos/:grupoId/whatsapp/:whatsappId', ...A, (0, validation_1.validateParams)(validationPerfil_1.grupoWhatsappParams), grupoSubresources_controllers_1.removeGrupoWhatsapp);
taskRouter.get('/auth/grupos/:grupoId/logo', ...A, (0, validation_1.validateParams)(validationPerfil_1.grupoIdParams), grupoSubresources_controllers_1.getGrupoLogo);
taskRouter.put('/auth/grupos/:grupoId/logo', ...A, (0, validation_1.validateParams)(validationPerfil_1.grupoIdParams), (0, validation_1.validateBody)(validationPerfil_1.setAvatarBody), grupoSubresources_controllers_1.setGrupoLogo);
taskRouter.delete('/auth/grupos/:grupoId/logo', ...A, (0, validation_1.validateParams)(validationPerfil_1.grupoIdParams), grupoSubresources_controllers_1.clearGrupoLogo);
// ── Grupo member access ────────────────────────────────────────────────────
taskRouter.get('/auth/access/funcionalidades', ...A, grupoMember_controllers_1.listFuncionalidadesAuth);
taskRouter.get('/auth/access/acessos', ...A, grupoMember_controllers_1.listAcessosAuth);
taskRouter.post('/auth/grupos/:grupoId/convites/aceitar', ...A, (0, validation_1.validateParams)(validationPerfil_1.grupoIdParams), grupoMember_controllers_1.acceptGrupoConvite);
taskRouter.post('/auth/grupos/:grupoId/convites/recusar', ...A, (0, validation_1.validateParams)(validationPerfil_1.grupoIdParams), grupoMember_controllers_1.declineGrupoConvite);
taskRouter.post('/auth/grupos/:grupoId/sair', ...A, (0, validation_1.validateParams)(validationPerfil_1.grupoIdParams), grupoMember_controllers_1.leaveGrupo);
// "Knock": a member asks the managers for a permission (notifies them once per window).
taskRouter.post('/auth/grupos/:grupoId/pedir-acesso', ...A, (0, validation_1.validateParams)(validationPerfil_1.grupoIdParams), grupoMember_controllers_1.pedirAcessoGrupo);
taskRouter.get('/auth/grupos/:grupoId/pedidos-acesso', ...A, (0, validation_1.validateParams)(validationPerfil_1.grupoIdParams), grupoMember_controllers_1.listPedidosAcessoGrupo);
taskRouter.get('/auth/grupos/:grupoId/members', ...A, (0, validation_1.validateParams)(validationPerfil_1.grupoIdParams), grupoMember_controllers_1.listGrupoMembers);
// Busca de pessoas para convidar: teto por usuária (o serviço já não procura
// e-mail por pedaço; isto fecha a enumeração de nomes por força bruta).
taskRouter.get('/auth/grupos/:grupoId/members/search', ...A, (0, validation_1.validateParams)(validationPerfil_1.grupoIdParams), (0, validation_1.createUserRateLimiter)(60 * 1000, 30, 'Máximo 30 buscas de pessoas por minuto'), grupoMember_controllers_1.searchGrupoUserCandidates);
// Histórico de acessos de um membro (o "i") e quem já saiu do grupo (2026-10-22).
taskRouter.get('/auth/grupos/:grupoId/members/antigos', ...A, (0, validation_1.validateParams)(validationPerfil_1.grupoIdParams), grupoMember_controllers_2.listGrupoExMembros);
taskRouter.get('/auth/grupos/:grupoId/members/:usuarioId/historico', ...A, (0, validation_1.validateParams)(validationPerfil_1.grupoMembroParams), grupoMember_controllers_2.getGrupoMembroHistorico);
taskRouter.post('/auth/grupos/:grupoId/grants', ...A, (0, validation_1.validateParams)(validationPerfil_1.grupoIdParams), (0, validation_1.validateBody)(validationPerfil_1.grantAccessBody), grupoMember_controllers_1.grantGrupoMemberAccess);
taskRouter.delete('/auth/grupos/:grupoId/grants/:grantId', ...A, (0, validation_1.validateParams)(validationPerfil_1.grupoGrantParams), grupoMember_controllers_1.revokeGrupoMemberAccess);
// Pessoas do grupo (D42): quem produz/vende pelo grupo, com ou sem conta.
// Listar = qualquer membro; gerir = canManage (quadro de membros).
taskRouter.get('/auth/grupos/:grupoId/pessoas', ...A, (0, validation_1.validateParams)(validationPerfil_1.grupoIdParams), grupoPessoa_controllers_1.listGrupoPessoas);
taskRouter.post('/auth/grupos/:grupoId/pessoas', ...A, (0, validation_1.validateParams)(validationPerfil_1.grupoIdParams), (0, validation_1.validateBody)(validationPerfil_1.grupoPessoaBody), grupoPessoa_controllers_1.createGrupoPessoa);
taskRouter.put('/auth/grupos/:grupoId/pessoas/:pessoaId', ...A, (0, validation_1.validateParams)(validationPerfil_1.grupoPessoaParams), (0, validation_1.validateBody)(validationPerfil_1.grupoPessoaUpdateBody), grupoPessoa_controllers_1.updateGrupoPessoa);
taskRouter.delete('/auth/grupos/:grupoId/pessoas/:pessoaId', ...A, (0, validation_1.validateParams)(validationPerfil_1.grupoPessoaParams), grupoPessoa_controllers_1.deleteGrupoPessoa);
taskRouter.post('/auth/grupos/:grupoId/pessoas/:pessoaId/vincular', ...A, (0, validation_1.validateParams)(validationPerfil_1.grupoPessoaParams), (0, validation_1.validateBody)(validationPerfil_1.grupoPessoaVincularBody), grupoPessoa_controllers_1.vincularGrupoPessoa);
taskRouter.post('/auth/grupos/:grupoId/pessoas/:pessoaId/desvincular', ...A, (0, validation_1.validateParams)(validationPerfil_1.grupoPessoaParams), grupoPessoa_controllers_1.desvincularGrupoPessoa);
// Auditoria (2026-09-06): histórico da chave Pix (gerência ou financeiro/visualizar)
// e anúncios excluídos do grupo (gerência) — os que caíram com uma pessoa removida.
taskRouter.get('/auth/grupos/:grupoId/pessoas/:pessoaId/pix-historico', ...A, (0, validation_1.validateParams)(validationPerfil_1.grupoPessoaParams), grupoPessoa_controllers_1.listGrupoPessoaPixHistorico);
taskRouter.get('/auth/grupos/:grupoId/anuncios-excluidos', ...A, (0, validation_1.validateParams)(validationPerfil_1.grupoIdParams), grupoPessoa_controllers_1.listGrupoAnunciosExcluidos);
// ── Plantas (Stage 1) ────────────────────────────────────────────────────────
// LGPD-aligned: plants default to private; only owner sees them until they
// explicitly opt in via PUT /:plantaId/public.
taskRouter.post('/auth/plantas', ...A, (0, validation_1.validateBody)(validationPerfil_1.createPlantaBody), planta_controllers_1.createPlanta);
taskRouter.get('/auth/plantas', ...A, planta_controllers_1.listMyPlantas);
taskRouter.get('/auth/plantas/public', ...A, planta_controllers_1.listPublicPlantas);
taskRouter.get('/auth/plantas/deleted', ...A, planta_controllers_1.listDeletedPlantas);
taskRouter.get('/auth/plantas/:plantaId', ...A, (0, validation_1.validateParams)(validationPerfil_1.plantaIdParams), planta_controllers_1.getPlanta);
taskRouter.put('/auth/plantas/:plantaId/public', ...A, (0, validation_1.validateParams)(validationPerfil_1.plantaIdParams), (0, validation_1.validateBody)(validationPerfil_1.setPlantaPublicBody), planta_controllers_1.setPlantaPublic);
taskRouter.put('/auth/plantas/:plantaId/visibility', ...A, (0, validation_1.validateParams)(validationPerfil_1.plantaIdParams), (0, validation_1.validateBody)(validationPerfil_1.setPlantaVisibilityBody), planta_controllers_1.setPlantaVisibility);
// D42: "de quem é" a planta (pessoa do grupo) — lente do grupo dono, producao/gerenciar.
taskRouter.put('/auth/plantas/:plantaId/responsavel', ...A, (0, validation_1.validateParams)(validationPerfil_1.plantaIdParams), (0, validation_1.validateBody)(validationPerfil_1.responsavelBody), planta_controllers_1.setPlantaResponsavel);
taskRouter.get('/auth/plantas/:plantaId/visibility-proposal', ...A, (0, validation_1.validateParams)(validationPerfil_1.plantaIdParams), plantaVisibilityProposal_controllers_1.getPlantaVisibilityProposal);
taskRouter.post('/auth/plantas/:plantaId/visibility-proposal', ...A, (0, validation_1.validateParams)(validationPerfil_1.plantaIdParams), (0, validation_1.validateBody)(validationPerfil_1.proposePlantaVisibilityBody), plantaVisibilityProposal_controllers_1.proposePlantaVisibility);
taskRouter.post('/auth/plantas/:plantaId/visibility-proposal/:proposalId/vote', ...A, (0, validation_1.validateParams)(validationPerfil_1.plantaVisibilityProposalParams), (0, validation_1.validateBody)(validationPerfil_1.plantaVisibilityVoteBody), plantaVisibilityProposal_controllers_1.votePlantaVisibility);
taskRouter.delete('/auth/plantas/:plantaId/visibility-proposal/:proposalId', ...A, (0, validation_1.validateParams)(validationPerfil_1.plantaVisibilityProposalParams), plantaVisibilityProposal_controllers_1.cancelPlantaVisibilityProposal);
taskRouter.delete('/auth/plantas/:plantaId', ...A, (0, validation_1.validateParams)(validationPerfil_1.plantaIdParams), planta_controllers_1.removePlanta);
taskRouter.post('/auth/plantas/:plantaId/restaurar', ...A, (0, validation_1.validateParams)(validationPerfil_1.plantaIdParams), planta_controllers_1.restorePlanta);
// Compartilhar com o grupo (header x-grupo-contexto = grupo alvo, grant
// producao/gerenciar) / devolver para a conta pessoal. Só quem cadastrou.
taskRouter.put('/auth/plantas/:plantaId/grupo', ...A, (0, validation_1.validateParams)(validationPerfil_1.plantaIdParams), planta_controllers_1.compartilharPlantaComGrupo);
taskRouter.delete('/auth/plantas/:plantaId/grupo', ...A, (0, validation_1.validateParams)(validationPerfil_1.plantaIdParams), planta_controllers_1.devolverPlantaDoGrupo);
// Migrar produção/anúncios pessoais para o grupo (2026-10-23; header
// x-grupo-contexto = grupo alvo). `plano` só mostra o conjunto que iria.
taskRouter.post('/auth/grupo/migracao/plano', ...A, (0, validation_1.validateBody)(validationPerfil_1.migracaoGrupoBody), migracaoGrupo_controllers_1.planejarMigracaoGrupo);
taskRouter.post('/auth/grupo/migracao', ...A, (0, validation_1.validateBody)(validationPerfil_1.migracaoGrupoBody), migracaoGrupo_controllers_1.migrarParaGrupo);
taskRouter.put('/auth/plantas/:plantaId/nome', ...A, (0, validation_1.validateParams)(validationPerfil_1.plantaIdParams), (0, validation_1.validateBody)(validationPerfil_1.updatePlantaNomeBody), planta_controllers_1.updatePlantaNome);
taskRouter.put('/auth/plantas/:plantaId/descricao', ...A, (0, validation_1.validateParams)(validationPerfil_1.plantaIdParams), (0, validation_1.validateBody)(validationPerfil_1.updatePlantaDescricaoBody), planta_controllers_1.updatePlantaDescricao);
taskRouter.put('/auth/plantas/:plantaId/especie', ...A, (0, validation_1.validateParams)(validationPerfil_1.plantaIdParams), (0, validation_1.validateBody)(validationPerfil_1.updatePlantaEspecieBody), planta_controllers_1.updatePlantaEspecie);
taskRouter.put('/auth/plantas/:plantaId/variedade', ...A, (0, validation_1.validateParams)(validationPerfil_1.plantaIdParams), (0, validation_1.validateBody)(validationPerfil_1.updatePlantaVariedadeBody), planta_controllers_1.updatePlantaVariedade);
taskRouter.get('/auth/plantas/:plantaId/imagens', ...A, (0, validation_1.validateParams)(validationPerfil_1.plantaIdParams), planta_controllers_1.listPlantaImagens);
taskRouter.post('/auth/plantas/:plantaId/imagens', ...A, (0, validation_1.validateParams)(validationPerfil_1.plantaIdParams), (0, validation_1.validateBody)(validationPerfil_1.addPlantaImagemBody), planta_controllers_1.addPlantaImagem);
taskRouter.put('/auth/plantas/:plantaId/imagens/:plantaImagemId/principal', ...A, (0, validation_1.validateParams)(validationPerfil_1.plantaImagemParams), planta_controllers_1.setPlantaImagemPrincipal);
taskRouter.delete('/auth/plantas/:plantaId/imagens/:plantaImagemId', ...A, (0, validation_1.validateParams)(validationPerfil_1.plantaImagemParams), planta_controllers_1.removePlantaImagem);
// Atividades (produção) de uma planta — ?tipo= filtra.
taskRouter.get('/auth/plantas/:plantaId/atividades', ...A, (0, validation_1.validateParams)(validationPerfil_1.plantaIdParams), atividade_controllers_1.listAtividadesByPlanta);
taskRouter.get('/auth/plantas/:plantaId/atividades/deleted', ...A, (0, validation_1.validateParams)(validationPerfil_1.plantaIdParams), atividade_controllers_1.listDeletedAtividadesByPlanta);
// ── Produtos artesanais (handmade products; no species, only fabricações) ──
// Same privacy model as plantas: created private; owner opts in via visibility.
taskRouter.post('/auth/produtos-artesanais', ...A, (0, validation_1.validateBody)(validationPerfil_1.createProdutoArtesanalBody), produtoArtesanal_controllers_1.createProdutoArtesanal);
taskRouter.get('/auth/produtos-artesanais', ...A, produtoArtesanal_controllers_1.listMyProdutosArtesanais);
taskRouter.get('/auth/produtos-artesanais/public', ...A, produtoArtesanal_controllers_1.listPublicProdutosArtesanais);
taskRouter.get('/auth/produtos-artesanais/deleted', ...A, produtoArtesanal_controllers_1.listDeletedProdutosArtesanais);
taskRouter.get('/auth/produtos-artesanais/:produtoArtesanalId', ...A, (0, validation_1.validateParams)(validationPerfil_1.produtoArtesanalIdParams), produtoArtesanal_controllers_1.getProdutoArtesanal);
taskRouter.put('/auth/produtos-artesanais/:produtoArtesanalId/public', ...A, (0, validation_1.validateParams)(validationPerfil_1.produtoArtesanalIdParams), (0, validation_1.validateBody)(validationPerfil_1.setProdutoArtesanalPublicBody), produtoArtesanal_controllers_1.setProdutoArtesanalPublic);
taskRouter.put('/auth/produtos-artesanais/:produtoArtesanalId/visibility', ...A, (0, validation_1.validateParams)(validationPerfil_1.produtoArtesanalIdParams), (0, validation_1.validateBody)(validationPerfil_1.setProdutoArtesanalVisibilityBody), produtoArtesanal_controllers_1.setProdutoArtesanalVisibility);
taskRouter.put('/auth/produtos-artesanais/:produtoArtesanalId/responsavel', ...A, (0, validation_1.validateParams)(validationPerfil_1.produtoArtesanalIdParams), (0, validation_1.validateBody)(validationPerfil_1.responsavelBody), produtoArtesanal_controllers_1.setProdutoArtesanalResponsavel);
taskRouter.delete('/auth/produtos-artesanais/:produtoArtesanalId', ...A, (0, validation_1.validateParams)(validationPerfil_1.produtoArtesanalIdParams), produtoArtesanal_controllers_1.removeProdutoArtesanal);
taskRouter.post('/auth/produtos-artesanais/:produtoArtesanalId/restaurar', ...A, (0, validation_1.validateParams)(validationPerfil_1.produtoArtesanalIdParams), produtoArtesanal_controllers_1.restoreProdutoArtesanal);
taskRouter.put('/auth/produtos-artesanais/:produtoArtesanalId/grupo', ...A, (0, validation_1.validateParams)(validationPerfil_1.produtoArtesanalIdParams), produtoArtesanal_controllers_1.compartilharProdutoArtesanalComGrupo);
taskRouter.delete('/auth/produtos-artesanais/:produtoArtesanalId/grupo', ...A, (0, validation_1.validateParams)(validationPerfil_1.produtoArtesanalIdParams), produtoArtesanal_controllers_1.devolverProdutoArtesanalDoGrupo);
taskRouter.put('/auth/produtos-artesanais/:produtoArtesanalId/nome', ...A, (0, validation_1.validateParams)(validationPerfil_1.produtoArtesanalIdParams), (0, validation_1.validateBody)(validationPerfil_1.updateProdutoArtesanalNomeBody), produtoArtesanal_controllers_1.updateProdutoArtesanalNome);
taskRouter.put('/auth/produtos-artesanais/:produtoArtesanalId/descricao', ...A, (0, validation_1.validateParams)(validationPerfil_1.produtoArtesanalIdParams), (0, validation_1.validateBody)(validationPerfil_1.updateProdutoArtesanalDescricaoBody), produtoArtesanal_controllers_1.updateProdutoArtesanalDescricao);
taskRouter.get('/auth/produtos-artesanais/:produtoArtesanalId/imagens', ...A, (0, validation_1.validateParams)(validationPerfil_1.produtoArtesanalIdParams), produtoArtesanal_controllers_1.listProdutoArtesanalImagens);
taskRouter.post('/auth/produtos-artesanais/:produtoArtesanalId/imagens', ...A, (0, validation_1.validateParams)(validationPerfil_1.produtoArtesanalIdParams), (0, validation_1.validateBody)(validationPerfil_1.addProdutoArtesanalImagemBody), produtoArtesanal_controllers_1.addProdutoArtesanalImagem);
taskRouter.put('/auth/produtos-artesanais/:produtoArtesanalId/imagens/:produtoArtesanalImagemId/principal', ...A, (0, validation_1.validateParams)(validationPerfil_1.produtoArtesanalImagemParams), produtoArtesanal_controllers_1.setProdutoArtesanalImagemPrincipal);
taskRouter.delete('/auth/produtos-artesanais/:produtoArtesanalId/imagens/:produtoArtesanalImagemId', ...A, (0, validation_1.validateParams)(validationPerfil_1.produtoArtesanalImagemParams), produtoArtesanal_controllers_1.removeProdutoArtesanalImagem);
// Atividades (fabricações) de um produto artesanal.
taskRouter.get('/auth/produtos-artesanais/:produtoArtesanalId/atividades', ...A, (0, validation_1.validateParams)(validationPerfil_1.produtoArtesanalIdParams), atividade_controllers_1.listAtividadesByProdutoArtesanal);
taskRouter.get('/auth/produtos-artesanais/:produtoArtesanalId/atividades/deleted', ...A, (0, validation_1.validateParams)(validationPerfil_1.produtoArtesanalIdParams), atividade_controllers_1.listDeletedAtividadesByProdutoArtesanal);
// ── Espécie / Variedade (shared botanical catalog) ──────────────────────────
// Read-write to the community-contributed Especie + Variedade tables. Used by
// the planta create flow to explicitly link a plant to its species & variety
// (instead of accepting free-text scientific names that would silently create
// duplicate especie rows).
taskRouter.get('/auth/especies/search', ...A, especie_controllers_1.searchEspecies);
taskRouter.post('/auth/especies', ...A, (0, validation_1.validateBody)(validationPerfil_1.createEspecieBody), especie_controllers_1.createEspecie);
taskRouter.get('/auth/especies/:especieId/variedades', ...A, (0, validation_1.validateParams)(validationPerfil_1.especieIdParams), especie_controllers_1.listVariedadesForEspecie);
taskRouter.post('/auth/especies/:especieId/variedades', ...A, (0, validation_1.validateParams)(validationPerfil_1.especieIdParams), (0, validation_1.validateBody)(validationPerfil_1.createVariedadeBody), especie_controllers_1.createVariedade);
// Planta-admin: species deduplication. Gated by the planta_admin/gerenciar grant.
taskRouter.get('/admin/especies/unificacoes', sessionAuth_1.authenticateSession, (0, adminAuth_1.requireGrant)('planta_admin', 'gerenciar'), especie_controllers_1.listEspecieUnificacoes);
taskRouter.post('/admin/especies/unificar', sessionAuth_1.authenticateSession, (0, adminAuth_1.requireGrant)('planta_admin', 'gerenciar'), (0, validation_1.validateBody)(validationPerfil_1.mergeEspeciesBody), especie_controllers_1.mergeEspecies);
taskRouter.post('/admin/especies/unificacoes/:unificacaoId/desfazer', sessionAuth_1.authenticateSession, (0, adminAuth_1.requireGrant)('planta_admin', 'gerenciar'), (0, validation_1.validateParams)(validationPerfil_1.unificacaoIdParams), especie_controllers_1.desfazerUnificacao);
// ── Contexto geográfico (clima / solo / localização) ────────────────────────
// Geographic context for especie_* observations: a Köppen climate reference,
// coordinate classification, observation-location records, and short-range
// weather forecasts. clima/lat,lon classification feeds the planta create flow.
taskRouter.get('/auth/clima', ...A, geo_controllers_1.listClimas);
taskRouter.get('/auth/clima/classificar', ...A, geo_controllers_1.classifyClima);
taskRouter.get('/auth/clima/codigo/:koppenCode', ...A, (0, validation_1.validateParams)(validationPerfil_1.koppenCodeParams), geo_controllers_1.getClimaByCode);
taskRouter.post('/auth/localizacoes', ...A, (0, validation_1.validateBody)(validationPerfil_1.createLocalizacaoBody), geo_controllers_1.createLocalizacao);
taskRouter.get('/auth/localizacoes/:localizacaoId', ...A, (0, validation_1.validateParams)(validationPerfil_1.localizacaoIdParams), geo_controllers_1.getLocalizacao);
taskRouter.get('/auth/previsao-tempo', ...A, geo_controllers_1.getPrevisaoTempo);
// ZARC planting-risk zoning: assess a planting date against the official
// low-climate-risk window, list every window for a coordinate's município, or
// ask "what can I plant here now?" (o-que-plantar).
taskRouter.get('/auth/zarc/avaliar', ...A, geo_controllers_1.assessZarc);
taskRouter.get('/auth/zarc/recomendacoes', ...A, geo_controllers_1.listZarcRecomendacoes);
taskRouter.get('/auth/zarc/o-que-plantar', ...A, geo_controllers_1.recommendZarcCrops);
taskRouter.get('/auth/zarc/municipios', ...A, geo_controllers_1.searchZarcMunicipios);
// Coordenada do device → município: o "pin" de localização do comprador no
// Mercado, que decide quais vendedores entregam/atendem retirada para ele.
taskRouter.get('/auth/geo/municipio', ...A, geo_controllers_1.getMunicipioPorCoordenada);
// Sem GPS (navegador embutido do Instagram etc.): sugestão pela rede.
taskRouter.get('/auth/geo/municipio/sugerido', ...A, geo_controllers_1.getMunicipioSugerido);
// Versões públicas dos três acima, para a feirinha deslogada escolher a cidade
// (ver o bloco "Município do comprador" em geo.controllers.ts). Sem dado de
// usuário; o risco é abuso de serviço externo, daí os limitadores por IP: a
// reversão de coordenada é a cara (LocationIQ) e leva o limite mais apertado.
const geoMunicipiosPublicoLimiter = (0, validation_1.createIPRateLimiter)(60 * 1000, 30, 'Muitas buscas de município deste IP; tente em um minuto');
const geoCoordenadaPublicoLimiter = (0, validation_1.createIPRateLimiter)(60 * 1000, 10, 'Muitas consultas de localização deste IP; tente em um minuto');
const geoSugeridoPublicoLimiter = (0, validation_1.createIPRateLimiter)(60 * 1000, 20, 'Muitas consultas de localização deste IP; tente em um minuto');
taskRouter.get('/geo/municipios', geoMunicipiosPublicoLimiter, threatDetection_1.monitorThreats, geo_controllers_1.searchMunicipiosPublico);
taskRouter.get('/geo/municipio', geoCoordenadaPublicoLimiter, threatDetection_1.monitorThreats, geo_controllers_1.getMunicipioPorCoordenadaPublico);
taskRouter.get('/geo/municipio/sugerido', geoSugeridoPublicoLimiter, threatDetection_1.monitorThreats, geo_controllers_1.getMunicipioSugeridoPublico);
taskRouter.get('/auth/zarc/culturas', ...A, geo_controllers_1.searchZarcCulturas);
taskRouter.get('/auth/zarc/risco-anual', ...A, geo_controllers_1.getZarcRiscoAnual);
// ── Marketplace (produto_venda + compra + Pix manual + avaliações) ─
// Public storefront — no auth, so logged-out visitors can browse on the login
// screen. Buying still requires login (the client routes the buy through auth).
taskRouter.get('/produtos', catalogoPublicoLimiter, marketplace_controllers_1.searchProdutosPublic);
// Página pública do anúncio (card deslogado com "Entrar para comprar").
taskRouter.get('/produtos/:produtoId', catalogoPublicoLimiter, (0, validation_1.validateParams)(validationPerfil_1.produtoIdParams), marketplace_controllers_1.getProdutoPublico);
// Proveniência dos anúncios na vitrine deslogada — leitura sem auth dos
// registros public (promovidos ao serem vinculados a um anúncio). O
// ResourceAuthService trata viewer null: privado/denunciado seguem 403.
taskRouter.get('/atividades/:atividadeId', (0, validation_1.validateParams)(validationPerfil_1.atividadeIdParams), atividade_controllers_1.getAtividadePublic);
taskRouter.get('/atividades/:atividadeId/imagens', (0, validation_1.validateParams)(validationPerfil_1.atividadeIdParams), atividade_controllers_1.listAtividadeImagensPublic);
taskRouter.get('/atividades/:atividadeId/comentarios', (0, validation_1.validateParams)(validationPerfil_1.atividadeIdParams), atividade_controllers_1.listAtividadeComentariosPublic);
taskRouter.get('/auth/produtos', ...A, marketplace_controllers_1.searchProdutos);
taskRouter.get('/auth/produtos/meus', ...A, marketplace_controllers_1.listMeusProdutos);
// D67 (2026-10-16): os cards da tela de Produção — todo anúncio da lente com as produções vinculadas.
taskRouter.get('/auth/produtos/producao', ...A, marketplace_controllers_1.listProdutosProducao);
// Lixeira de Meus/Nossos anúncios (excluídos, recuperáveis) — antes de /:produtoId.
taskRouter.get('/auth/produtos/excluidos', ...A, marketplace_controllers_1.listProdutosExcluidos);
taskRouter.post('/auth/produtos/:produtoId/restaurar', ...A, (0, validation_1.validateParams)(validationPerfil_1.produtoIdParams), marketplace_controllers_1.restaurarProduto);
// Lens approval flow — fila de aprovação + stamp (grupo `produtos/aprovar`).
taskRouter.get('/auth/produtos/aprovacao', ...A, marketplace_controllers_1.listProdutosPendentesAprovacao);
taskRouter.post('/auth/produtos/:produtoId/aprovar', ...A, (0, validation_1.validateParams)(validationPerfil_1.produtoIdParams), marketplace_controllers_1.aprovarProduto);
// The same queue's other outcome. Same grant (`produtos / aprovar`), checked in
// the controller; the optional `motivo` becomes the submitter's notificacao.
taskRouter.post('/auth/produtos/:produtoId/reprovar', ...A, (0, validation_1.validateParams)(validationPerfil_1.produtoIdParams), (0, validation_1.validateBody)(validationPerfil_1.reprovarProdutoBody), marketplace_controllers_1.reprovarProduto);
taskRouter.get('/auth/produtos/:produtoId/historico', ...A, (0, validation_1.validateParams)(validationPerfil_1.produtoIdParams), marketplace_controllers_1.getProdutoHistorico);
taskRouter.get('/auth/produtos/:produtoId/responsavel-historico', ...A, (0, validation_1.validateParams)(validationPerfil_1.produtoIdParams), marketplace_controllers_1.getProdutoResponsavelHistorico);
// 2026-10-23: trocar o "de quem é" sem voltar à fila de aprovação (produtos/gerenciar no grupo do anúncio).
taskRouter.put('/auth/produtos/:produtoId/responsavel', ...A, (0, validation_1.validateParams)(validationPerfil_1.produtoIdParams), (0, validation_1.validateBody)(validationPerfil_1.produtoResponsavelBody), marketplace_controllers_1.setProdutoResponsavel);
taskRouter.post('/auth/produtos', ...A, (0, validation_1.validateBody)(validationPerfil_1.createProdutoBody), marketplace_controllers_1.createProduto);
taskRouter.get('/auth/produtos/:produtoId', ...A, (0, validation_1.validateParams)(validationPerfil_1.produtoIdParams), marketplace_controllers_1.getProduto);
taskRouter.put('/auth/produtos/:produtoId', ...A, (0, validation_1.validateParams)(validationPerfil_1.produtoIdParams), (0, validation_1.validateBody)(validationPerfil_1.updateProdutoBody), marketplace_controllers_1.updateProduto);
taskRouter.delete('/auth/produtos/:produtoId', ...A, (0, validation_1.validateParams)(validationPerfil_1.produtoIdParams), marketplace_controllers_1.deleteProduto);
taskRouter.get('/auth/produtos/:produtoId/avaliacoes', ...A, (0, validation_1.validateParams)(validationPerfil_1.produtoIdParams), marketplace_controllers_1.listAvaliacoes);
taskRouter.post('/auth/produtos/:produtoId/avaliacoes', ...A, (0, validation_1.validateParams)(validationPerfil_1.produtoIdParams), (0, validation_1.validateBody)(validationPerfil_1.avaliarProdutoBody), marketplace_controllers_1.avaliarProduto);
taskRouter.post('/auth/avaliacoes/:avaliacaoId/comentarios', ...A, (0, validation_1.validateParams)(validationPerfil_1.avaliacaoIdParams), (0, validation_1.validateBody)(validationPerfil_1.comentarAvaliacaoBody), marketplace_controllers_1.comentarAvaliacao);
taskRouter.post('/auth/produtos/:produtoId/imagens', ...A, (0, validation_1.validateParams)(validationPerfil_1.produtoIdParams), (0, validation_1.validateBody)(validationPerfil_1.addProdutoImagemBody), marketplace_controllers_1.addProdutoImagem);
taskRouter.delete('/auth/produtos/:produtoId/imagens/:imagemId', ...A, (0, validation_1.validateParams)(validationPerfil_1.produtoImagemParams), marketplace_controllers_1.removeProdutoImagem);
taskRouter.put('/auth/produtos/:produtoId/imagens/:imagemId/principal', ...A, (0, validation_1.validateParams)(validationPerfil_1.produtoImagemParams), marketplace_controllers_1.setProdutoImagemPrincipal);
// Denúncia (one per produto per user). The detailed queue lives behind the
// moderation routes further down; this is the buyer-facing "Denunciar" action.
taskRouter.post('/auth/produtos/:produtoId/denuncias', ...A, (0, validation_1.validateParams)(validationPerfil_1.produtoIdParams), marketplace_controllers_1.fileDenunciaProduto);
// Sementes — autorização de vendedor (Lei 10.711/2003 + Lei 11.326/2006).
// User-facing endpoints: any signed-in user can submit a request or check
// their own status.
taskRouter.post('/auth/sementes/autorizacao', ...A, marketplace_controllers_1.requestSementesAutorizacao);
taskRouter.get('/auth/sementes/autorizacao/minhas', ...A, marketplace_controllers_1.listMinhasSementesAutorizacoes);
taskRouter.get('/auth/sementes/autorizacao/status', ...A, marketplace_controllers_1.getSementesAutorizacaoStatus);
// Moderation queue — gated by the `moderacao / gerenciar` grant (same
// `requireGrant(funcionalidade, acesso)` middleware the security dashboard
// uses for `seguranca / gerenciar`). Only users with this grant see /moderacao
// in the frontend's TopMenu and can call these endpoints.
taskRouter.get('/auth/sementes/autorizacao', ...A, (0, adminAuth_1.requireGrant)('moderacao', 'gerenciar'), marketplace_controllers_1.listSementesAutorizacoes);
taskRouter.post('/auth/sementes/autorizacao/:autorizacaoId/aprovar', ...A, (0, adminAuth_1.requireGrant)('moderacao', 'gerenciar'), marketplace_controllers_1.approveSementesAutorizacao);
taskRouter.post('/auth/sementes/autorizacao/:autorizacaoId/rejeitar', ...A, (0, adminAuth_1.requireGrant)('moderacao', 'gerenciar'), marketplace_controllers_1.rejectSementesAutorizacao);
taskRouter.post('/auth/sementes/autorizacao/:autorizacaoId/revogar', ...A, (0, adminAuth_1.requireGrant)('moderacao', 'gerenciar'), marketplace_controllers_1.revokeSementesAutorizacao);
taskRouter.post('/auth/sementes/autorizacao/:autorizacaoId/reativar', ...A, (0, adminAuth_1.requireGrant)('moderacao', 'gerenciar'), marketplace_controllers_1.reactivateSementesAutorizacao);
// Vendedor — fila de aprovação manual (Tier 0 do onboarding do marketplace).
// Mesmo desenho da fila de sementes: o usuário solicita com documentos, um
// moderador aprova/rejeita/revoga. GET /auth/vendedor/tier devolve o
// checklist completo de tiers (anunciar / receber / categorias restritas)
// que a tela "Quero vender" renderiza.
taskRouter.post('/auth/vendedor/autorizacao', ...A, marketplace_controllers_1.requestVendedorAutorizacao);
taskRouter.get('/auth/vendedor/autorizacao/minhas', ...A, marketplace_controllers_1.listMinhasVendedorAutorizacoes);
taskRouter.get('/auth/vendedor/tier', ...A, marketplace_controllers_1.getVendedorTierStatus);
taskRouter.get('/auth/vendedor/autorizacao', ...A, (0, adminAuth_1.requireGrant)('moderacao', 'gerenciar'), marketplace_controllers_1.listVendedorAutorizacoes);
taskRouter.post('/auth/vendedor/autorizacao/:autorizacaoId/aprovar', ...A, (0, adminAuth_1.requireGrant)('moderacao', 'gerenciar'), marketplace_controllers_1.approveVendedorAutorizacao);
taskRouter.post('/auth/vendedor/autorizacao/:autorizacaoId/rejeitar', ...A, (0, adminAuth_1.requireGrant)('moderacao', 'gerenciar'), marketplace_controllers_1.rejectVendedorAutorizacao);
taskRouter.post('/auth/vendedor/autorizacao/:autorizacaoId/revogar', ...A, (0, adminAuth_1.requireGrant)('moderacao', 'gerenciar'), marketplace_controllers_1.revokeVendedorAutorizacao);
taskRouter.post('/auth/vendedor/autorizacao/:autorizacaoId/reativar', ...A, (0, adminAuth_1.requireGrant)('moderacao', 'gerenciar'), marketplace_controllers_1.reactivateVendedorAutorizacao);
// Documentos da solicitação são RETIDOS após a decisão (registro de quem
// vende — ver vendedorAutorizacaoService); só saem pelo proxy autenticado.
// Grupo vendedor — autorização de venda do GRUPO: o dono solicita, um admin
// da plataforma (grant moderacao/gerenciar) aprova/rejeita/revoga na aba
// Grupos do /moderacao. Anúncio grupo-branded exige o grupo aprovado ALÉM da
// aprovação pessoal de quem anuncia.
// ── Identidade do usuário (documento no bucket privado) ─────────────────────
// Exigida para agir sob a lente de grupo (gate em resolveGrupoContexto*);
// aprovada por quem modera a entrada de vendedores. O upload do documento da
// SOLICITAÇÃO de vendedor também vive aqui (mesmo pipeline privado).
taskRouter.post('/auth/identidade/documento', ...A, uploadImageLimiter, imagens_controllers_1.uploadComprovante.single('file'), identidade_controllers_1.enviarDocumentoIdentidade);
taskRouter.get('/auth/identidade', ...A, identidade_controllers_1.getIdentidade);
taskRouter.get('/auth/moderacao/identidades', ...A, (0, adminAuth_1.requireGrant)('moderacao', 'gerenciar'), identidade_controllers_1.listIdentidades);
taskRouter.post('/auth/moderacao/identidades/:id/aprovar', ...A, (0, adminAuth_1.requireGrant)('moderacao', 'gerenciar'), identidade_controllers_1.aprovarIdentidade);
taskRouter.post('/auth/moderacao/identidades/:id/rejeitar', ...A, (0, adminAuth_1.requireGrant)('moderacao', 'gerenciar'), identidade_controllers_1.rejeitarIdentidade);
// D57: recuperar o histórico de uma conta apagada com o mesmo CPF/CNPJ — só após identidade aprovada.
taskRouter.post('/auth/moderacao/identidades/:id/vincular-conta-anterior', ...A, (0, adminAuth_1.requireGrant)('moderacao', 'gerenciar'), identidade_controllers_1.vincularContaAnterior);
taskRouter.get('/auth/perfil/conta-anterior', ...A, identidade_controllers_1.getMinhaContaAnterior);
taskRouter.get('/auth/moderacao/usuarios/:usuarioId/historico-exclusao', ...A, (0, adminAuth_1.requireGrant)('moderacao', 'gerenciar'), (0, validation_1.validateParams)(validationPerfil_1.usuarioIdParams), identidade_controllers_1.getHistoricoExclusaoUsuario);
taskRouter.get('/auth/moderacao/identidades/:id/arquivo', ...A, identidade_controllers_1.baixarIdentidadeArquivo);
taskRouter.post('/auth/vendedor/autorizacao/documento', ...A, uploadImageLimiter, imagens_controllers_1.uploadComprovante.single('file'), identidade_controllers_1.enviarDocumentoVendedor);
taskRouter.get('/auth/vendedor/autorizacao/:id/documentos/:docId/arquivo', ...A, (0, adminAuth_1.requireGrant)('moderacao', 'gerenciar'), identidade_controllers_1.baixarDocumentoVendedor);
taskRouter.post('/auth/grupos/:grupoId/vendedor-autorizacao', ...A, marketplace_controllers_1.requestGrupoVendedorAutorizacao);
taskRouter.get('/auth/grupos/:grupoId/vendedor-autorizacao/status', ...A, marketplace_controllers_1.getGrupoVendedorAutorizacaoStatus);
// Rateio grupo→produtor (Pix manual): pendências derivadas dos splits
// congelados; lote pago pelo admin financeiro; comprovante privado (proxy);
// confirmação exclusiva do produtor. Grants checados no service.
taskRouter.get('/auth/grupos/:grupoId/repasses/pendencias', ...A, marketplace_controllers_1.getGrupoRepassePendencias);
// D42: "Repasses por pessoa" — por favorecido (pessoa do grupo, com ou sem conta).
taskRouter.get('/auth/grupos/:grupoId/repasses/por-pessoa', ...A, marketplace_controllers_1.getGrupoRepassesPorPessoa);
taskRouter.get('/auth/grupos/:grupoId/repasses/atraso', ...A, marketplace_controllers_1.getGrupoRepasseAtraso);
// D53: o "i" da tela de repasses (financeiro/visualizar) e o histórico de quem teve a funcionalidade.
taskRouter.get('/auth/grupos/:grupoId/repasses/politica', ...A, marketplace_controllers_2.getGrupoRepassePolitica);
taskRouter.get('/auth/grupos/:grupoId/grants/historico', ...A, (0, validation_1.validateParams)(validationPerfil_1.grupoIdParams), grupoMember_controllers_2.listGrupoGrantsHistorico);
// D53: e-mail de avisos — descadastro pelo link do e-mail (público, token assinado) e estado/ajuste pela conta.
taskRouter.post('/avisos/email/descadastrar', avisos_controllers_1.descadastrarEmailAviso);
taskRouter.get('/auth/avisos/email', ...A, avisos_controllers_1.getEmailAvisos);
taskRouter.put('/auth/avisos/email/:categoria', ...A, avisos_controllers_1.setEmailAviso);
// Moderação: grupos há mais de um mês sem repassar o quinhão (aba Repasses).
taskRouter.get('/auth/moderacao/repasses-atrasados', ...A, (0, adminAuth_1.requireGrant)('moderacao', 'gerenciar'), marketplace_controllers_1.listRepassesAtrasadosModeracao);
taskRouter.get('/auth/grupos/:grupoId/repasses', ...A, marketplace_controllers_1.listGrupoRepasses);
taskRouter.post('/auth/grupos/:grupoId/repasses', ...A, marketplace_controllers_1.pagarGrupoRepasse);
taskRouter.post('/auth/repasses-lote/:loteId/comprovante/arquivo', ...A, uploadImageLimiter, imagens_controllers_1.uploadComprovante.single('file'), marketplace_controllers_1.enviarComprovanteRepasse);
taskRouter.post('/auth/repasses-lote/:loteId/confirmar', ...A, marketplace_controllers_1.confirmarGrupoRepasse);
taskRouter.post('/auth/repasses-lote/:loteId/contestar', ...A, marketplace_controllers_1.contestarGrupoRepasse);
taskRouter.post('/auth/repasses-lote/:loteId/comprovante/:comprovanteId/rejeitar', ...A, marketplace_controllers_1.rejeitarComprovanteRepasse);
taskRouter.get('/auth/repasses-lote/meus', ...A, marketplace_controllers_1.meusRepasses);
taskRouter.get('/auth/repasses-lote/:loteId/comprovantes/:imagemId/arquivo', ...A, marketplace_controllers_1.baixarComprovanteRepasse);
// QR do lote arquivado no ato do pagamento (auditoria) — produtor favorecido
// ou financeiro/visualizar no grupo.
taskRouter.get('/auth/repasses-lote/:loteId/qrcode/arquivo', ...A, marketplace_controllers_1.baixarQrCodeRepasse);
taskRouter.get('/auth/grupo-vendedor/autorizacao', ...A, (0, adminAuth_1.requireGrant)('moderacao', 'gerenciar'), marketplace_controllers_1.listGrupoVendedorAutorizacoes);
taskRouter.post('/auth/grupo-vendedor/autorizacao/:autorizacaoId/aprovar', ...A, (0, adminAuth_1.requireGrant)('moderacao', 'gerenciar'), marketplace_controllers_1.approveGrupoVendedorAutorizacao);
taskRouter.post('/auth/grupo-vendedor/autorizacao/:autorizacaoId/rejeitar', ...A, (0, adminAuth_1.requireGrant)('moderacao', 'gerenciar'), marketplace_controllers_1.rejectGrupoVendedorAutorizacao);
taskRouter.post('/auth/grupo-vendedor/autorizacao/:autorizacaoId/revogar', ...A, (0, adminAuth_1.requireGrant)('moderacao', 'gerenciar'), marketplace_controllers_1.revokeGrupoVendedorAutorizacao);
taskRouter.post('/auth/grupo-vendedor/autorizacao/:autorizacaoId/reativar', ...A, (0, adminAuth_1.requireGrant)('moderacao', 'gerenciar'), marketplace_controllers_1.reactivateGrupoVendedorAutorizacao);
// Denúncias — moderation queue + review action (same grant gate).
taskRouter.get('/auth/denuncias', ...A, (0, adminAuth_1.requireGrant)('moderacao', 'gerenciar'), marketplace_controllers_1.listDenuncias);
taskRouter.post('/auth/denuncias/:denunciaId/review', ...A, (0, adminAuth_1.requireGrant)('moderacao', 'gerenciar'), marketplace_controllers_1.reviewDenuncia);
taskRouter.get('/auth/compras/minhas', ...A, marketplace_controllers_1.listMinhasCompras);
taskRouter.get('/auth/compras/vendas', ...A, marketplace_controllers_1.listMinhasVendas);
// CSV das próprias vendas por período (lente: vendas do grupo) — grava user_activity_log.
taskRouter.get('/auth/compras/vendas.csv', ...A, fiscal_controllers_1.baixarCsvVendas);
// Aba Entregas — fila de hand-off (pedidos pagos aguardando retirada/postagem/
// entrega) e histórico com totais por entregador. Registradas antes de
// /auth/compras/:compraId para "entregas" não ser capturado como compraId.
taskRouter.get('/auth/compras/entregas', ...A, marketplace_controllers_1.listEntregas);
taskRouter.get('/auth/compras/entregas/historico', ...A, marketplace_controllers_1.listEntregasHistorico);
taskRouter.post('/auth/compras', ...A, (0, validation_1.validateBody)(validationPerfil_1.createCompraBody), marketplace_controllers_1.createCompra);
taskRouter.post('/auth/compras/carrinho', ...A, (0, validation_1.validateBody)(validationPerfil_1.createCarrinhoBody), marketplace_controllers_1.createCarrinho);
// Avaliação de entrega do carrinho — métodos por vendedor (local × correios
// com cotação) + itens sem opção de entrega para o endereço do comprador.
taskRouter.post('/auth/compras/frete', ...A, (0, validation_1.validateBody)(validationPerfil_1.avaliarFreteBody), marketplace_controllers_1.avaliarFrete);
// Assinaturas (D35/D40): a receita da plataforma é a MENSALIDADE de quem vende,
// não comissão por venda. A pessoa vê a própria; o admin financeiro registra
// Pix/cortesia. (As rotas GET/PUT /auth/financeiro/comissao foram removidas.)
taskRouter.get('/auth/assinatura/minha', ...A, assinatura_controllers_1.getMinhaAssinatura);
taskRouter.get('/auth/financeiro/assinaturas', ...A, (0, adminAuth_1.requireGrant)('financeiro', 'gerenciar'), assinatura_controllers_1.listAssinaturas);
taskRouter.get('/auth/financeiro/assinaturas/historico', ...A, (0, adminAuth_1.requireGrant)('financeiro', 'gerenciar'), assinatura_controllers_1.getAssinaturaHistorico);
taskRouter.post('/auth/financeiro/assinaturas', ...A, (0, adminAuth_1.requireGrant)('financeiro', 'gerenciar'), (0, validation_1.validateBody)(validationPerfil_1.registrarAssinaturaBody), assinatura_controllers_1.registrarAssinatura);
// Cobrança Pix da mensalidade (2026-10-22): QR dinâmico no banco da plataforma,
// confirmado pelo banco — o mesmo caminho do pagamento de um pedido.
taskRouter.post('/auth/assinatura/cobranca', ...A, uploadImageLimiter, assinatura_controllers_1.criarCobrancaAssinatura);
taskRouter.get('/auth/assinatura/cobrancas', ...A, assinatura_controllers_1.listCobrancasAssinatura);
taskRouter.get('/auth/assinatura/cobrancas/:id/situacao', ...A, (0, validation_1.validateParams)(validationPerfil_1.comprovanteAssinaturaIdParams), assinatura_controllers_1.situacaoCobrancaAssinatura);
taskRouter.post('/auth/assinatura/cobrancas/:id/cancelar', ...A, (0, validation_1.validateParams)(validationPerfil_1.comprovanteAssinaturaIdParams), assinatura_controllers_1.cancelarCobrancaAssinatura);
// Comprovante do Pix da mensalidade: quem vende anexa (perfil / dados do grupo,
// bucket privado); o admin financeiro confere o extrato e confirma (gera a
// linha em assinatura) ou recusa com motivo.
taskRouter.post('/auth/assinatura/comprovante/arquivo', ...A, uploadImageLimiter, imagens_controllers_1.uploadComprovante.single('file'), assinatura_controllers_1.enviarComprovanteAssinatura);
taskRouter.get('/auth/assinatura/comprovantes', ...A, assinatura_controllers_1.listMeusComprovantesAssinatura);
taskRouter.get('/auth/assinatura/comprovantes/:id/arquivo', ...A, (0, validation_1.validateParams)(validationPerfil_1.comprovanteAssinaturaIdParams), assinatura_controllers_1.baixarComprovanteAssinatura);
taskRouter.get('/auth/financeiro/assinaturas/comprovantes', ...A, (0, adminAuth_1.requireGrant)('financeiro', 'gerenciar'), assinatura_controllers_1.listComprovantesAssinatura);
taskRouter.get('/auth/financeiro/assinaturas/comprovantes/:id/arquivo', ...A, (0, adminAuth_1.requireGrant)('financeiro', 'gerenciar'), (0, validation_1.validateParams)(validationPerfil_1.comprovanteAssinaturaIdParams), assinatura_controllers_1.baixarComprovanteAssinaturaFinanceiro);
taskRouter.post('/auth/financeiro/assinaturas/comprovantes/:id/confirmar', ...A, (0, adminAuth_1.requireGrant)('financeiro', 'gerenciar'), (0, validation_1.validateParams)(validationPerfil_1.comprovanteAssinaturaIdParams), (0, validation_1.validateBody)(validationPerfil_1.confirmarComprovanteAssinaturaBody), assinatura_controllers_1.confirmarComprovanteAssinatura);
taskRouter.post('/auth/financeiro/assinaturas/comprovantes/:id/recusar', ...A, (0, adminAuth_1.requireGrant)('financeiro', 'gerenciar'), (0, validation_1.validateParams)(validationPerfil_1.comprovanteAssinaturaIdParams), (0, validation_1.validateBody)(validationPerfil_1.recusarComprovanteAssinaturaBody), assinatura_controllers_1.recusarComprovanteAssinatura);
// Persistent shopping cart (frontend `CartStore` write-through). Distinct
// from `/auth/compras/carrinho` above, which is the *checkout* endpoint that
// turns a cart payload into compras + PIX charges.
taskRouter.get('/auth/carrinho', ...A, marketplace_controllers_1.getCarrinho);
taskRouter.delete('/auth/carrinho', ...A, marketplace_controllers_1.clearCarrinho);
taskRouter.put('/auth/carrinho/itens/:produtoId', ...A, (0, validation_1.validateParams)(validationPerfil_1.produtoIdParams), (0, validation_1.validateBody)(validationPerfil_1.setCarrinhoItemBody), marketplace_controllers_1.setCarrinhoItem);
taskRouter.delete('/auth/carrinho/itens/:produtoId', ...A, (0, validation_1.validateParams)(validationPerfil_1.produtoIdParams), marketplace_controllers_1.removeCarrinhoItem);
taskRouter.get('/auth/compras/:compraId', ...A, (0, validation_1.validateParams)(validationPerfil_1.compraIdParams), marketplace_controllers_1.getCompra);
// Modo PAGAMENTO_MANUAL: o comprador anexa o comprovante do Pix ao pedido
// (imagem já enviada via POST /imagens) e o vendedor dá a baixa depois de
// conferir; 403 nos outros modos.
taskRouter.post('/auth/compras/:compraId/comprovante', ...A, (0, validation_1.validateParams)(validationPerfil_1.compraIdParams), (0, validation_1.validateBody)(validationPerfil_1.comprovantePixBody), marketplace_controllers_1.anexarComprovanteCompra);
taskRouter.post('/auth/compras/:compraId/comprovante/:comprovanteId/recusar', ...A, (0, validation_1.validateParams)(validationPerfil_1.comprovantePixParams), (0, validation_1.validateBody)(validationPerfil_1.recusarComprovanteBody), marketplace_controllers_1.recusarComprovanteCompra);
// Upload + vínculo numa chamada só (multipart, aceita imagem ou PDF).
taskRouter.post('/auth/compras/:compraId/comprovante/arquivo', ...A, uploadImageLimiter, (0, validation_1.validateParams)(validationPerfil_1.compraIdParams), imagens_controllers_1.uploadComprovante.single('file'), marketplace_controllers_1.enviarComprovanteCompra);
// Leitura do comprovante: proxy autenticado (o objeto no bucket é privado e
// não tem URL pública). Comprador ou seller party; streaming de imagem/PDF.
taskRouter.get('/auth/compras/:compraId/comprovantes/:imagemId/arquivo', ...A, (0, validation_1.validateParams)(validationPerfil_1.comprovanteArquivoParams), marketplace_controllers_1.baixarComprovanteCompra);
// QR da cobrança arquivado no bucket privado na criação do pedido (auditoria):
// o PNG exatamente como o comprador viu. Comprador ou seller party.
taskRouter.get('/auth/compras/:compraId/qrcode/arquivo', ...A, (0, validation_1.validateParams)(validationPerfil_1.compraIdParams), marketplace_controllers_1.baixarQrCodeCompra);
// Web push (avisos no celular): assinatura por navegador. A chave pública
// VAPID é dado público; assinar/remover exige sessão.
taskRouter.get('/auth/push/vapid-key', ...A, push_controllers_1.getVapidKey);
taskRouter.post('/auth/push/subscribe', ...A, push_controllers_1.subscribePush);
taskRouter.delete('/auth/push/subscribe', ...A, push_controllers_1.unsubscribePush);
taskRouter.post('/auth/compras/:compraId/confirmar-pagamento', ...A, (0, validation_1.validateParams)(validationPerfil_1.compraIdParams), marketplace_controllers_1.confirmarPagamentoCompra);
// Pix pelo Open Finance (2026-10-13) — opção padrão de pagamento do pedido.
// A plataforma não recebe o dinheiro: um iniciador licenciado dispara o Pix
// do comprador direto para a chave do vendedor/grupo e avisa o resultado.
taskRouter.get('/auth/pagamento/config', ...A, openFinance_controllers_1.configPagamento);
taskRouter.post('/auth/compras/:compraId/pagamento/open-finance', ...A, (0, validation_1.validateParams)(validationPerfil_1.compraIdParams), openFinance_controllers_1.iniciarOpenFinance);
taskRouter.get('/auth/compras/:compraId/pagamento/open-finance', ...A, (0, validation_1.validateParams)(validationPerfil_1.compraIdParams), openFinance_controllers_1.consultarOpenFinance);
// Webhook do iniciador (público; assinatura HMAC no header X-Assinatura).
taskRouter.post('/webhooks/open-finance', securityCheck_1.checkSecurityRestrictions, openFinanceWebhookLimiter, openFinance_controllers_1.webhookOpenFinance);
// Conta bancária com API Pix (2026-10-21): confirmação automática pelo banco
// de quem vende. A pessoa em /auth/conta-bancaria; o grupo em
// /auth/grupos/:grupoId/conta-bancaria (quem gerencia o grupo). Salvar,
// ativar e remover exigem a senha. O webhook é público: o token da URL
// identifica a conta e o aviso é só gatilho (reconsulta no banco antes da
// baixa). A Efí chama `<url>/pix`; outras só `<url>` — as duas rotas valem.
taskRouter.get('/auth/conta-bancaria', ...A, contaBancariaApi_controllers_1.situacaoContaBancaria);
taskRouter.put('/auth/conta-bancaria', ...A, uploadImageLimiter, contaBancariaApi_controllers_1.uploadCertificadoBanco.single('certificado'), contaBancariaApi_controllers_1.salvarContaBancaria);
taskRouter.post('/auth/conta-bancaria/ativar', ...A, uploadImageLimiter, contaBancariaApi_controllers_1.ativarContaBancaria);
taskRouter.delete('/auth/conta-bancaria', ...A, contaBancariaApi_controllers_1.removerContaBancaria);
taskRouter.get('/auth/grupos/:grupoId/conta-bancaria', ...A, (0, validation_1.validateParams)(validationPerfil_1.grupoIdParams), contaBancariaApi_controllers_1.situacaoContaBancaria);
taskRouter.put('/auth/grupos/:grupoId/conta-bancaria', ...A, (0, validation_1.validateParams)(validationPerfil_1.grupoIdParams), uploadImageLimiter, contaBancariaApi_controllers_1.uploadCertificadoBanco.single('certificado'), contaBancariaApi_controllers_1.salvarContaBancaria);
taskRouter.post('/auth/grupos/:grupoId/conta-bancaria/ativar', ...A, (0, validation_1.validateParams)(validationPerfil_1.grupoIdParams), uploadImageLimiter, contaBancariaApi_controllers_1.ativarContaBancaria);
taskRouter.delete('/auth/grupos/:grupoId/conta-bancaria', ...A, (0, validation_1.validateParams)(validationPerfil_1.grupoIdParams), contaBancariaApi_controllers_1.removerContaBancaria);
taskRouter.get('/auth/compras/:compraId/pagamento/situacao', ...A, (0, validation_1.validateParams)(validationPerfil_1.compraIdParams), contaBancariaApi_controllers_1.situacaoPagamentoCompra);
// Conta da PLATAFORMA (2026-10-22): recebe a mensalidade de quem vende pela
// mesma API Pix; só quem tem o grant financeiro/gerenciar mexe (e a senha).
taskRouter.get('/auth/financeiro/conta-bancaria', ...A, (0, adminAuth_1.requireGrant)('financeiro', 'gerenciar'), contaBancariaApi_controllers_1.situacaoContaBancaria);
taskRouter.put('/auth/financeiro/conta-bancaria', ...A, (0, adminAuth_1.requireGrant)('financeiro', 'gerenciar'), uploadImageLimiter, contaBancariaApi_controllers_1.uploadCertificadoBanco.single('certificado'), contaBancariaApi_controllers_1.salvarContaBancaria);
taskRouter.post('/auth/financeiro/conta-bancaria/ativar', ...A, (0, adminAuth_1.requireGrant)('financeiro', 'gerenciar'), uploadImageLimiter, contaBancariaApi_controllers_1.ativarContaBancaria);
taskRouter.delete('/auth/financeiro/conta-bancaria', ...A, (0, adminAuth_1.requireGrant)('financeiro', 'gerenciar'), contaBancariaApi_controllers_1.removerContaBancaria);
taskRouter.post('/webhooks/pix/:token', securityCheck_1.checkSecurityRestrictions, openFinanceWebhookLimiter, contaBancariaApi_controllers_1.webhookPixBanco);
taskRouter.post('/webhooks/pix/:token/pix', securityCheck_1.checkSecurityRestrictions, openFinanceWebhookLimiter, contaBancariaApi_controllers_1.webhookPixBanco);
// Banco de Mentira da API Pix (só PIX_BANCO_ATIVO fora de produção): a página
// onde o comprador "paga" a cobrança criada pelo simulador — o QR do pedido
// aponta para cá. Ao pagar, o simulador avisa o webhook e o pedido fecha.
taskRouter.get('/pix-simulador/pagar/:txid', openFinanceWebhookLimiter, pixSimulador_controllers_1.paginaPixSimulador);
taskRouter.post('/pix-simulador/pagar/:txid', openFinanceWebhookLimiter, pixSimulador_controllers_1.pagarPixSimulador);
// Banco de mentira (só OPEN_FINANCE_PROVEDOR=fake fora de produção): a tela
// onde o comprador "autoriza" e volta para a feirinha.
taskRouter.get('/open-finance/simulador/:iniciacaoId', openFinanceWebhookLimiter, (0, validation_1.validateParams)(validationPerfil_1.iniciacaoIdParams), openFinance_controllers_1.simuladorOpenFinance);
taskRouter.post('/open-finance/simulador/:iniciacaoId/decidir', openFinanceWebhookLimiter, (0, validation_1.validateParams)(validationPerfil_1.iniciacaoIdParams), openFinance_controllers_1.decidirSimuladorOpenFinance);
taskRouter.post('/auth/compras/:compraId/separar', ...A, (0, validation_1.validateParams)(validationPerfil_1.compraIdParams), marketplace_controllers_1.separarCompra);
taskRouter.post('/auth/compras/:compraId/conferir', ...A, (0, validation_1.validateParams)(validationPerfil_1.compraIdParams), marketplace_controllers_1.conferirCompra);
taskRouter.post('/auth/compras/:compraId/entregar', ...A, (0, validation_1.validateParams)(validationPerfil_1.compraIdParams), marketplace_controllers_1.entregarCompra);
// Recibo da postagem nos Correios (método correios): anexo pelo entregador —
// junto com o valor pago no balcão ou depois, pelo Histórico — e leitura pelo
// proxy autenticado (bucket privado, sem URL pública). Um por pedido.
taskRouter.post('/auth/compras/:compraId/frete-comprovante/arquivo', ...A, uploadImageLimiter, (0, validation_1.validateParams)(validationPerfil_1.compraIdParams), imagens_controllers_1.uploadComprovante.single('file'), marketplace_controllers_1.enviarComprovanteFrete);
taskRouter.get('/auth/compras/:compraId/frete-comprovante/arquivo', ...A, (0, validation_1.validateParams)(validationPerfil_1.compraIdParams), marketplace_controllers_1.baixarComprovanteFrete);
// Nota fiscal do pedido: o vendedor anexa chave (44 dígitos) e/ou arquivo
// (bucket privado, proxy); o comprador pode PEDIR nota (MEI/produtor
// dispensado). A trava de entregue/postado está em marcarEntregue.
taskRouter.post('/auth/compras/:compraId/nota-fiscal', ...A, uploadImageLimiter, (0, validation_1.validateParams)(validationPerfil_1.compraIdParams), imagens_controllers_1.uploadComprovante.single('file'), (0, validation_1.validateBody)(validationPerfil_1.notaFiscalBody), fiscal_controllers_1.anexarNotaFiscalCompra);
taskRouter.get('/auth/compras/:compraId/nota-fiscal/arquivo', ...A, (0, validation_1.validateParams)(validationPerfil_1.compraIdParams), fiscal_controllers_1.baixarNotaFiscalCompra);
taskRouter.post('/auth/compras/:compraId/solicitar-nota', ...A, (0, validation_1.validateParams)(validationPerfil_1.compraIdParams), fiscal_controllers_1.solicitarNotaFiscalCompra);
// Exportação fiscal por período (operador) — grava admin_action_log.
taskRouter.get('/auth/admin/fiscal/operacoes.csv', ...A, (0, adminAuth_1.requireGrant)('moderacao', 'gerenciar'), fiscal_controllers_1.baixarCsvFiscal);
taskRouter.post('/auth/compras/:compraId/reverter', ...A, (0, validation_1.validateParams)(validationPerfil_1.compraIdParams), marketplace_controllers_1.reverterCompra);
taskRouter.post('/auth/compras/:compraId/cancelar', ...A, (0, validation_1.validateParams)(validationPerfil_1.compraIdParams), (0, validation_1.validateBody)(validationPerfil_1.cancelarCompraBody), marketplace_controllers_1.cancelarCompra);
// Reembolsar aceita multipart com `file` (comprovante da transferência) — no
// modo manual o serviço só fecha o pedido com ele. Sem arquivo o JSON vazio
// continua válido (PSP real devolve sozinho).
taskRouter.post('/auth/compras/:compraId/reembolsar', ...A, uploadImageLimiter, (0, validation_1.validateParams)(validationPerfil_1.compraIdParams), imagens_controllers_1.uploadComprovante.single('file'), marketplace_controllers_1.reembolsarCompra);
// Reembolso por fora (modo manual): comprovante do vendedor + confirmação do comprador.
taskRouter.post('/auth/compras/:compraId/reembolso-comprovante/arquivo', ...A, uploadImageLimiter, (0, validation_1.validateParams)(validationPerfil_1.compraIdParams), imagens_controllers_1.uploadComprovante.single('file'), marketplace_controllers_1.enviarComprovanteReembolso);
taskRouter.get('/auth/compras/:compraId/reembolso-comprovante/arquivo', ...A, (0, validation_1.validateParams)(validationPerfil_1.compraIdParams), marketplace_controllers_1.baixarComprovanteReembolso);
// Histórico do reembolso: um arquivo por imagem (o anterior continua visível
// depois de um reenvio).
taskRouter.get('/auth/compras/:compraId/reembolso-comprovantes/:imagemId/arquivo', ...A, (0, validation_1.validateParams)(validationPerfil_1.comprovanteArquivoParams), marketplace_controllers_1.baixarComprovanteReembolsoPorImagem);
taskRouter.post('/auth/compras/:compraId/reembolso-confirmar', ...A, (0, validation_1.validateParams)(validationPerfil_1.compraIdParams), marketplace_controllers_1.confirmarReembolsoCompra);
// "Não recebi o reembolso": flag sobre 'reembolsado' (sem status novo, sem
// arbitragem) — avisa o vendedor e trava o encerramento automático. Ver
// docs/REEMBOLSO_CONTESTACAO.md.
taskRouter.post('/auth/compras/:compraId/reembolso-contestar', ...A, (0, validation_1.validateParams)(validationPerfil_1.compraIdParams), (0, validation_1.validateBody)(validationPerfil_1.contestarReembolsoBody), marketplace_controllers_1.contestarReembolsoCompra);
taskRouter.post('/auth/compras/:compraId/itens/:itemId/nao-entregue', ...A, (0, validation_1.validateParams)(validationPerfil_1.compraItemParams), (0, validation_1.validateBody)(validationPerfil_1.naoEntregueBody), marketplace_controllers_1.reportarNaoEntregue);
// Arrependimento (CDC art. 49): comprador desiste do pedido entregue dentro
// da janela (o mesmo relógio que segura o repasse); o vendedor aceita e o
// reembolso é integral. NÃO há rota de recusa — o direito é potestativo;
// abuso vira denúncia de usuário (POST /auth/usuarios/:id/denuncias).
taskRouter.post('/auth/compras/:compraId/devolucao', ...A, (0, validation_1.validateParams)(validationPerfil_1.compraIdParams), (0, validation_1.validateBody)(validationPerfil_1.solicitarDevolucaoBody), marketplace_controllers_1.solicitarDevolucao);
taskRouter.post('/auth/compras/:compraId/devolucao/aceitar', ...A, uploadImageLimiter, (0, validation_1.validateParams)(validationPerfil_1.compraIdParams), imagens_controllers_1.uploadComprovante.single('file'), marketplace_controllers_1.aceitarDevolucao);
taskRouter.get('/auth/vendedores/:vendedorId/avaliacoes', ...A, (0, validation_1.validateParams)(validationPerfil_1.vendedorIdParams), marketplace_controllers_1.getVendedorAvaliacao);
taskRouter.post('/auth/vendedores/:vendedorId/avaliacoes', ...A, (0, validation_1.validateParams)(validationPerfil_1.vendedorIdParams), (0, validation_1.validateBody)(validationPerfil_1.avaliarProdutoBody), marketplace_controllers_1.avaliarVendedor);
// ── Bloqueio e denúncia de usuária ──────────────────────────────────────────
// Estas rotas saíram do arquivo num refactor (2026-08-30) e ficaram só os
// imports: o frontend (Mercado, Moderação) recebia 404, o bloqueio
// conferido no ResourceAuthService nunca podia valer e a "denúncia de
// usuário" citada acima como remédio para abuso não existia. Seguir/deixar de
// seguir continua desmontado — nenhuma tela usa.
const denunciaUsuarioLimiter = (0, validation_1.createUserRateLimiter)(60 * 60 * 1000, 10, 'Máximo 10 denúncias por hora');
taskRouter.get('/auth/block', ...A, social_controllers_1.listBlocked);
taskRouter.post('/auth/block/:targetUserId', ...A, (0, validation_1.validateParams)(validationPerfil_1.targetUserIdParams), (0, validation_1.validateBody)(validationPerfil_1.blockUserBody), social_controllers_1.blockUser);
taskRouter.delete('/auth/block/:targetUserId', ...A, (0, validation_1.validateParams)(validationPerfil_1.targetUserIdParams), social_controllers_1.unblockUser);
taskRouter.post('/auth/usuarios/:targetUserId/denuncias', ...A, denunciaUsuarioLimiter, (0, validation_1.validateParams)(validationPerfil_1.targetUserIdParams), (0, validation_1.validateBody)(validationPerfil_1.reportUserBody), social_controllers_1.reportUser);
taskRouter.get('/auth/denuncias-usuarios', ...A, (0, adminAuth_1.requireGrant)('moderacao', 'gerenciar'), social_controllers_1.listDenunciasUsuario);
taskRouter.post('/auth/denuncias-usuarios/:denunciaId/review', ...A, (0, adminAuth_1.requireGrant)('moderacao', 'gerenciar'), (0, validation_1.validateParams)(validationPerfil_1.denunciaUsuarioIdParams), (0, validation_1.validateBody)(validationPerfil_1.reviewDenunciaUsuarioBody), social_controllers_1.reviewDenunciaUsuario);
// Suspensão de usuária pela moderação (a fila acima aplica; aqui lista/reverte).
// "suspensos" antes de /:usuarioId para não ser capturado como id.
// D56: quarentena de compra (lista/coloca/libera) — antes de /:usuarioId.
taskRouter.get('/auth/moderacao/usuarios/quarentena', ...A, (0, adminAuth_1.requireGrant)('moderacao', 'gerenciar'), moderacaoUsuario_controllers_1.listUsuariosQuarentena);
taskRouter.post('/auth/moderacao/usuarios/:usuarioId/quarentena', ...A, (0, adminAuth_1.requireGrant)('moderacao', 'gerenciar'), (0, validation_1.validateParams)(validationPerfil_1.usuarioIdParams), (0, validation_1.validateBody)(validationPerfil_1.moderacaoMotivoBody), moderacaoUsuario_controllers_1.quarentenarUsuario);
taskRouter.post('/auth/moderacao/usuarios/:usuarioId/quarentena/liberar', ...A, (0, adminAuth_1.requireGrant)('moderacao', 'gerenciar'), (0, validation_1.validateParams)(validationPerfil_1.usuarioIdParams), (0, validation_1.validateBody)(validationPerfil_1.moderacaoMotivoBody), moderacaoUsuario_controllers_1.liberarQuarentenaUsuario);
// D56: compradores bloqueados pelo vendedor/grupo (o bloqueio nasce na recusa de comprovante).
taskRouter.get('/auth/vendedor/bloqueios', ...A, compraBloqueio_controllers_1.listBloqueiosComprador);
taskRouter.delete('/auth/vendedor/bloqueios/:bloqueioId', ...A, (0, validation_1.validateParams)(validationPerfil_2.bloqueioIdParams), compraBloqueio_controllers_1.desbloquearComprador);
taskRouter.get('/auth/moderacao/usuarios/suspensos', ...A, (0, adminAuth_1.requireGrant)('moderacao', 'gerenciar'), moderacaoUsuario_controllers_1.listUsuariosSuspensos);
taskRouter.get('/auth/moderacao/usuarios/:usuarioId/suspensao', ...A, (0, adminAuth_1.requireGrant)('moderacao', 'gerenciar'), (0, validation_1.validateParams)(validationPerfil_1.usuarioIdParams), moderacaoUsuario_controllers_1.getSuspensaoUsuario);
taskRouter.post('/auth/moderacao/usuarios/:usuarioId/suspender', ...A, (0, adminAuth_1.requireGrant)('moderacao', 'gerenciar'), (0, validation_1.validateParams)(validationPerfil_1.usuarioIdParams), (0, validation_1.validateBody)(validationPerfil_1.moderacaoMotivoBody), moderacaoUsuario_controllers_1.suspenderUsuario);
taskRouter.post('/auth/moderacao/usuarios/:usuarioId/reativar', ...A, (0, adminAuth_1.requireGrant)('moderacao', 'gerenciar'), (0, validation_1.validateParams)(validationPerfil_1.usuarioIdParams), (0, validation_1.validateBody)(validationPerfil_1.moderacaoMotivoBody), moderacaoUsuario_controllers_1.reativarUsuario);
// Notificações (Phase 11a)
taskRouter.get('/auth/notificacoes', ...A, marketplace_controllers_1.listNotificacoes);
taskRouter.get('/auth/notificacoes/count', ...A, marketplace_controllers_1.countNotificacoes);
taskRouter.post('/auth/notificacoes/ler-todas', ...A, marketplace_controllers_1.marcarTodasNotificacoesLidas);
taskRouter.post('/auth/notificacoes/:notificacaoId/lida', ...A, (0, validation_1.validateParams)(validationPerfil_1.notificacaoIdParams), marketplace_controllers_1.marcarNotificacaoLida);
// Chat interno removido (2026-10-11): a conversa do pedido vai pelo WhatsApp
// (número do comprador exigido no checkout; número do vendedor no pedido).
// Realtime SSE (Phase 11c) — uses authenticateStream (token via ?token=) because
// EventSource can't set custom auth headers.
taskRouter.get('/auth/stream', sessionAuth_1.authenticateStream, marketplace_controllers_1.streamEvents);
taskRouter.get('/auth/pagamento/status', ...A, marketplace_controllers_1.getPagamentoStatus);
// Prazo do aceite automático de devoluções (o front escreve nas telas).
taskRouter.get('/auth/pagamento/modo', ...A, marketplace_controllers_1.getPagamentoModo);
// ── Atividades (produção) ─────────────────────────────
// LGPD private-by-default + 3-tier visibility + soft-delete. ?tipo= filtra as listas.
taskRouter.post('/auth/atividades', ...A, (0, validation_1.validateBody)(validationPerfil_1.createAtividadeBody), atividade_controllers_1.createAtividade);
taskRouter.get('/auth/atividades', ...A, atividade_controllers_1.listMyAtividades);
taskRouter.get('/auth/atividades/public', ...A, atividade_controllers_1.listPublicAtividades);
taskRouter.get('/auth/unidades', ...A, atividade_controllers_1.listUnidades);
taskRouter.get('/auth/atividades/:atividadeId', ...A, (0, validation_1.validateParams)(validationPerfil_1.atividadeIdParams), atividade_controllers_1.getAtividade);
taskRouter.put('/auth/atividades/:atividadeId', ...A, (0, validation_1.validateParams)(validationPerfil_1.atividadeIdParams), (0, validation_1.validateBody)(validationPerfil_1.updateAtividadeBody), atividade_controllers_1.updateAtividade);
// D42 (2026-10-14): "de quem é" a produção — lente do grupo dono, producao/gerenciar.
taskRouter.put('/auth/atividades/:atividadeId/responsavel', ...A, (0, validation_1.validateParams)(validationPerfil_1.atividadeIdParams), (0, validation_1.validateBody)(validationPerfil_1.responsavelBody), atividade_controllers_1.setAtividadeResponsavel);
taskRouter.put('/auth/atividades/:atividadeId/public', ...A, (0, validation_1.validateParams)(validationPerfil_1.atividadeIdParams), (0, validation_1.validateBody)(validationPerfil_1.setAtividadePublicBody), atividade_controllers_1.setAtividadePublic);
taskRouter.put('/auth/atividades/:atividadeId/visibility', ...A, (0, validation_1.validateParams)(validationPerfil_1.atividadeIdParams), (0, validation_1.validateBody)(validationPerfil_1.setAtividadeVisibilityBody), atividade_controllers_1.setAtividadeVisibility);
taskRouter.put('/auth/atividades/:atividadeId/produto-artesanal', ...A, (0, validation_1.validateParams)(validationPerfil_1.atividadeIdParams), (0, validation_1.validateBody)(validationPerfil_1.linkAtividadeProdutoArtesanalBody), atividade_controllers_1.linkAtividadeProdutoArtesanal);
taskRouter.delete('/auth/atividades/:atividadeId/produto-artesanal', ...A, (0, validation_1.validateParams)(validationPerfil_1.atividadeIdParams), atividade_controllers_1.unlinkAtividadeProdutoArtesanal);
taskRouter.delete('/auth/atividades/:atividadeId', ...A, (0, validation_1.validateParams)(validationPerfil_1.atividadeIdParams), atividade_controllers_1.removeAtividade);
taskRouter.put('/auth/atividades/:atividadeId/restore', ...A, (0, validation_1.validateParams)(validationPerfil_1.atividadeIdParams), atividade_controllers_1.restoreAtividade);
// Imagens da atividade
taskRouter.get('/auth/atividades/:atividadeId/imagens', ...A, (0, validation_1.validateParams)(validationPerfil_1.atividadeIdParams), atividade_controllers_1.listAtividadeImagens);
taskRouter.post('/auth/atividades/:atividadeId/imagens', ...A, (0, validation_1.validateParams)(validationPerfil_1.atividadeIdParams), (0, validation_1.validateBody)(validationPerfil_1.addAtividadeImagemBody), atividade_controllers_1.addAtividadeImagem);
taskRouter.put('/auth/atividades/:atividadeId/imagens/:atividadeImagemId/principal', ...A, (0, validation_1.validateParams)(validationPerfil_1.atividadeImagemParams), atividade_controllers_1.setAtividadeImagemPrincipal);
taskRouter.delete('/auth/atividades/:atividadeId/imagens/:atividadeImagemId', ...A, (0, validation_1.validateParams)(validationPerfil_1.atividadeImagemParams), atividade_controllers_1.removeAtividadeImagem);
// Comentários da atividade
taskRouter.get('/auth/atividades/:atividadeId/comentarios', ...A, (0, validation_1.validateParams)(validationPerfil_1.atividadeIdParams), atividade_controllers_1.listAtividadeComentarios);
taskRouter.post('/auth/atividades/:atividadeId/comentarios', ...A, (0, validation_1.validateParams)(validationPerfil_1.atividadeIdParams), (0, validation_1.validateBody)(validationPerfil_1.addAtividadeComentarioBody), atividade_controllers_1.addAtividadeComentario);
taskRouter.delete('/auth/atividades/:atividadeId/comentarios/:atividadeComentarioId', ...A, (0, validation_1.validateParams)(validationPerfil_1.atividadeComentarioParams), atividade_controllers_1.removeAtividadeComentario);
// Horas trabalhadas na atividade (fonte única: trabalho_registro; edição em /auth/gastos/horas/:registroId)
taskRouter.get('/auth/atividades/:atividadeId/horas', ...A, (0, validation_1.validateParams)(validationPerfil_1.atividadeIdParams), atividade_controllers_1.listAtividadeHoras);
taskRouter.post('/auth/atividades/:atividadeId/horas', ...A, (0, validation_1.validateParams)(validationPerfil_1.atividadeIdParams), (0, validation_1.validateBody)(validationPerfil_1.addAtividadeHorasBody), atividade_controllers_1.addAtividadeHoras);
// ── Gastos (expenses) — owner-only, attached to an atividade/planta ──────────
// Histórico do card ("i" nos cards de produção e de Finanças, 2026-10-23).
taskRouter.get('/auth/cards/:tipo/:id/historico', ...A, (0, validation_1.validateParams)(validationPerfil_1.cardHistoricoParams), cardHistorico_controllers_1.getCardHistorico);
taskRouter.get('/auth/gastos/resumo', ...A, gasto_controllers_1.getGastosResumo);
// A parte do próprio membro na lente de grupo — autorização por associação
// (canView) no service; dados derivados só do token (dono-só por construção).
taskRouter.get('/auth/gastos/resumo-minha-parte', ...A, gasto_controllers_1.getGastosResumoMinhaParte);
taskRouter.get('/auth/gastos/resumo-comissao', ...A, gasto_controllers_1.getGastosResumoComissao);
// Soft-deleted gastos + atividades (recovery modal) and restore by id.
taskRouter.get('/auth/gastos/excluidos', ...A, gasto_controllers_1.listGastosExcluidos);
// Alvos a lançamento can attach to (atividades of a species or produto
// artesanal) + inline creation of a bare atividade.
taskRouter.get('/auth/gastos/alvos', ...A, gasto_controllers_1.listGastoAlvos);
taskRouter.post('/auth/gastos/alvos/atividades', ...A, (0, validation_1.validateBody)(validationPerfil_1.gastoAlvoAtividadeBody), gasto_controllers_1.createGastoAlvoAtividade);
taskRouter.post('/auth/gastos/:gastoId/restore', ...A, (0, validation_1.validateParams)(validationPerfil_1.gastoRestoreParams), gasto_controllers_1.restoreGasto);
// Atividade avulsa (categoria do ledger): nasce no "+ atividade econômica",
// renomeia num UPDATE só, exclui junto com os lançamentos dela.
taskRouter.post('/auth/gastos/atividades-avulsas', ...A, (0, validation_1.validateBody)(validationPerfil_1.atividadeAvulsaBody), gasto_controllers_1.createAtividadeAvulsa);
taskRouter.put('/auth/gastos/atividades-avulsas/:avulsaId', ...A, (0, validation_1.validateParams)(validationPerfil_1.atividadeAvulsaParams), (0, validation_1.validateBody)(validationPerfil_1.atividadeAvulsaRenameBody), gasto_controllers_1.renameAtividadeAvulsa);
// D42 (2026-10-14): "de quem é" a atividade avulsa — lente do grupo dono, financeiro/gerenciar.
taskRouter.put('/auth/gastos/atividades-avulsas/:avulsaId/responsavel', ...A, (0, validation_1.validateParams)(validationPerfil_1.atividadeAvulsaParams), (0, validation_1.validateBody)(validationPerfil_1.atividadeAvulsaResponsavelBody), gasto_controllers_1.setAtividadeAvulsaResponsavel);
taskRouter.delete('/auth/gastos/atividades-avulsas/:avulsaId', ...A, (0, validation_1.validateParams)(validationPerfil_1.atividadeAvulsaParams), gasto_controllers_1.removeAtividadeAvulsa);
taskRouter.post('/auth/gastos/atividades-avulsas/:avulsaId/imagens', ...A, (0, validation_1.validateParams)(validationPerfil_1.atividadeAvulsaParams), gasto_controllers_1.addImagemAtividadeAvulsa);
taskRouter.delete('/auth/gastos/atividades-avulsas/:avulsaId/imagens/:imagemLinkId', ...A, (0, validation_1.validateParams)(validationPerfil_1.atividadeAvulsaParams), gasto_controllers_1.removeImagemAtividadeAvulsa);
// Manual finance entries ("+ Atividade" on Minhas finanças): standalone gasto/ganho rows.
taskRouter.post('/auth/gastos/atividades', ...A, (0, validation_1.validateBody)(validationPerfil_1.addAtividadeFinanceiraBody), gasto_controllers_1.addAtividadeFinanceira);
// Mover despesas marcadas num card para outro card (2026-10-23).
taskRouter.post('/auth/gastos/mover', ...A, (0, validation_1.validateBody)(validationPerfil_1.moverGastosBody), gasto_controllers_1.moverGastos);
taskRouter.put('/auth/gastos/atividades/:atividadeId', ...A, (0, validation_1.validateParams)(validationPerfil_1.atividadeFinanceiraParams), (0, validation_1.validateBody)(validationPerfil_1.updateAtividadeFinanceiraBody), gasto_controllers_1.updateAtividadeFinanceira);
// Photos on a lançamento — managed from the edit modal in Minhas Finanças.
taskRouter.post('/auth/gastos/atividades/:atividadeId/imagens', ...A, (0, validation_1.validateParams)(validationPerfil_1.atividadeFinanceiraParams), gasto_controllers_1.addImagemAtividadeFinanceira);
taskRouter.delete('/auth/gastos/atividades/:atividadeId/imagens/:imagemLinkId', ...A, gasto_controllers_1.removeImagemAtividadeFinanceira);
taskRouter.post('/auth/gastos/atividades/:atividadeId/restore', ...A, (0, validation_1.validateParams)(validationPerfil_1.atividadeFinanceiraParams), gasto_controllers_1.restoreAtividadeFinanceira);
taskRouter.delete('/auth/gastos/atividades/:atividadeId', ...A, (0, validation_1.validateParams)(validationPerfil_1.atividadeFinanceiraParams), gasto_controllers_1.removeAtividadeFinanceira);
// Horas trabalhadas num produto ("+ hr trabalhada"): só tempo; o resumo deriva R$/h.
taskRouter.post('/auth/gastos/horas', ...A, (0, validation_1.validateBody)(validationPerfil_1.addHorasTrabalhadasBody), gasto_controllers_1.addHorasTrabalhadas);
taskRouter.get('/auth/gastos/horas/periodo', ...A, gasto_controllers_1.listHorasPeriodo);
taskRouter.put('/auth/gastos/horas/:registroId', ...A, (0, validation_1.validateParams)(validationPerfil_1.horasTrabalhadasParams), (0, validation_1.validateBody)(validationPerfil_1.updateHorasTrabalhadasBody), gasto_controllers_1.updateHorasTrabalhadas);
taskRouter.delete('/auth/gastos/horas/:registroId', ...A, (0, validation_1.validateParams)(validationPerfil_1.horasTrabalhadasParams), gasto_controllers_1.removeHorasTrabalhadas);
taskRouter.get('/auth/atividades/:atividadeId/gastos', ...A, (0, validation_1.validateParams)(validationPerfil_1.atividadeIdParams), gasto_controllers_1.listAtividadeGastos);
taskRouter.post('/auth/atividades/:atividadeId/gastos', ...A, (0, validation_1.validateParams)(validationPerfil_1.atividadeIdParams), (0, validation_1.validateBody)(validationPerfil_1.addGastoBody), gasto_controllers_1.addAtividadeGasto);
taskRouter.put('/auth/atividades/:atividadeId/gastos/:gastoId', ...A, (0, validation_1.validateParams)(validationPerfil_1.atividadeGastoParams), (0, validation_1.validateBody)(validationPerfil_1.updateGastoBody), gasto_controllers_1.updateAtividadeGasto);
taskRouter.delete('/auth/atividades/:atividadeId/gastos/:gastoId', ...A, (0, validation_1.validateParams)(validationPerfil_1.atividadeGastoParams), gasto_controllers_1.removeAtividadeGasto);
// Comprovante do gasto de produção (2026-10-13): foto opcional, anexada depois do upload em /imagens.
taskRouter.post('/auth/atividades/:atividadeId/gastos/:gastoId/imagens', ...A, (0, validation_1.validateParams)(validationPerfil_1.atividadeGastoParams), gasto_controllers_1.addAtividadeGastoImagem);
taskRouter.delete('/auth/atividades/:atividadeId/gastos/:gastoId/imagens/:imagemLinkId', ...A, (0, validation_1.validateParams)(validationPerfil_1.atividadeGastoParams), gasto_controllers_1.removeAtividadeGastoImagem);
taskRouter.get('/auth/plantas/:plantaId/gastos', ...A, (0, validation_1.validateParams)(validationPerfil_1.plantaIdParams), gasto_controllers_1.listPlantaGastos);
taskRouter.post('/auth/plantas/:plantaId/gastos', ...A, (0, validation_1.validateParams)(validationPerfil_1.plantaIdParams), (0, validation_1.validateBody)(validationPerfil_1.addGastoBody), gasto_controllers_1.addPlantaGasto);
taskRouter.put('/auth/plantas/:plantaId/gastos/:gastoId', ...A, (0, validation_1.validateParams)(validationPerfil_1.plantaGastoParams), (0, validation_1.validateBody)(validationPerfil_1.updateGastoBody), gasto_controllers_1.updatePlantaGasto);
taskRouter.delete('/auth/plantas/:plantaId/gastos/:gastoId', ...A, (0, validation_1.validateParams)(validationPerfil_1.plantaGastoParams), gasto_controllers_1.removePlantaGasto);
taskRouter.post('/auth/plantas/:plantaId/gastos/:gastoId/imagens', ...A, (0, validation_1.validateParams)(validationPerfil_1.plantaGastoParams), gasto_controllers_1.addPlantaGastoImagem);
taskRouter.delete('/auth/plantas/:plantaId/gastos/:gastoId/imagens/:imagemLinkId', ...A, (0, validation_1.validateParams)(validationPerfil_1.plantaGastoParams), gasto_controllers_1.removePlantaGastoImagem);
taskRouter.put('/auth/change-password', sessionAuth_1.authenticateSession, threatDetection_1.detectThreats, passwordChangeLimiter, (0, validation_1.validateBody)(validation_1.changePasswordSchema), auth_controllers_1.changePassword);
taskRouter.post('/auth/force-change-password', sessionAuth_1.authenticateSession, threatDetection_1.detectThreats, passwordChangeLimiter, (0, validation_1.validateBody)(validation_1.forceChangePasswordSchema), auth_controllers_1.forceChangePassword);
// Pedido de exclusão com carência de 30 dias (D57); cancelar dentro do prazo.
taskRouter.delete('/auth/me', sessionAuth_1.authenticateSession, threatDetection_1.detectThreats, deleteAccountLimiter, auth_controllers_1.deleteMyAccount);
taskRouter.post('/auth/me/exclusao/cancelar', sessionAuth_1.authenticateSession, threatDetection_1.detectThreats, auth_controllers_1.cancelMyAccountDeletion);
// Cópia dos dados pessoais (LGPD art. 18 — acesso/portabilidade). Mesma guarda
// do apagamento: sessão + limite, porque a resposta concentra tudo que sabemos
// sobre a pessoa.
taskRouter.get('/auth/me/dados', sessionAuth_1.authenticateSession, threatDetection_1.detectThreats, exportDataLimiter, auth_controllers_1.exportMyData);
// Two-Factor Authentication routes
// Setup 2FA (requires authentication)
taskRouter.post('/auth/2fa/setup', sessionAuth_1.authenticateSession, threatDetection_1.detectThreats, setup2FALimiter, auth_controllers_1.setup2FA);
// Verify setup token and enable 2FA (requires authentication)
taskRouter.post('/auth/2fa/verify-setup', sessionAuth_1.authenticateSession, threatDetection_1.detectThreats, verify2FASetupLimiter, auth_controllers_1.verifySetup2FA);
// Request an email OTP code for 2FA (public — called during login flow).
// 2026-10-21: limitador próprio que conta TODA chamada (o do login só conta
// falhas, e aqui cada 200 é um e-mail enviado); por conta há ainda o teto
// de 1/min e 3/10 min no controller.
const emailOtpLimiter = (0, validation_1.createIPRateLimiter)(15 * 60 * 1000, 6, 'Muitos pedidos de código por e-mail deste IP; tente em 15 minutos');
taskRouter.post('/auth/2fa/request-email-otp', securityCheck_1.checkSecurityRestrictions, threatDetection_1.monitorThreats, emailOtpLimiter, auth_controllers_1.requestEmailOtp);
// Verify 2FA during login (no authentication required - called after password verification)
taskRouter.post('/auth/2fa/verify-login', securityCheck_1.checkSecurityRestrictions, threatDetection_1.monitorThreats, loginLimiter, auth_controllers_1.verifyLogin2FA);
// Disable 2FA (requires authentication and password)
taskRouter.post('/auth/2fa/disable', sessionAuth_1.authenticateSession, threatDetection_1.detectThreats, disable2FALimiter, auth_controllers_1.disable2FA);
// Regenerate backup codes (requires authentication)
taskRouter.post('/auth/2fa/regenerate-backup-codes', sessionAuth_1.authenticateSession, threatDetection_1.detectThreats, regenerateBackupCodesLimiter, auth_controllers_1.regenerateBackupCodes);
// Enable email 2FA (requires authentication)
taskRouter.post('/auth/2fa/email/enable', sessionAuth_1.authenticateSession, threatDetection_1.detectThreats, auth_controllers_1.enableEmail2FA);
// Code by e-mail for the logged-in person about to disable email 2FA
// (2026-10-13). Same ceiling as the disable itself.
taskRouter.post('/auth/2fa/email/request-otp', sessionAuth_1.authenticateSession, threatDetection_1.detectThreats, disable2FALimiter, auth_controllers_1.requestEmailOtpAutenticado);
// Disable email 2FA (requires authentication + password + e-mailed code)
taskRouter.post('/auth/2fa/email/disable', sessionAuth_1.authenticateSession, threatDetection_1.detectThreats, disable2FALimiter, auth_controllers_1.disableEmail2FA);
// Get 2FA status (requires authentication)
taskRouter.get('/auth/2fa/status', sessionAuth_1.authenticateSession, threatDetection_1.monitorThreats, auth_controllers_1.get2FAStatus);
// Request 2FA account recovery (no authentication - user is locked out)
taskRouter.post('/auth/2fa/request-recovery', securityCheck_1.checkSecurityRestrictions, threatDetection_1.detectThreats, request2FARecoveryLimiter, twoFactor_controllers_1.request2FARecovery);
// Verify 2FA recovery token and disable 2FA (no authentication - user is locked out)
taskRouter.post('/auth/2fa/verify-recovery', securityCheck_1.checkSecurityRestrictions, threatDetection_1.detectThreats, verify2FARecoveryLimiter, twoFactor_controllers_1.verify2FARecovery);
// Get 2FA recovery status (requires authentication)
taskRouter.get('/auth/2fa/recovery-status', sessionAuth_1.authenticateSession, threatDetection_1.monitorThreats, twoFactor_controllers_1.get2FARecoveryStatus);
// ADAPTIVE IP BINDING: Trust current device (requires authentication)
taskRouter.post('/auth/trust-device', sessionAuth_1.authenticateSession, threatDetection_1.detectThreats, trustDeviceLimiter, auth_controllers_1.trustDevice);
// ADAPTIVE IP BINDING: Get security info for user's sessions (requires authentication)
taskRouter.get('/auth/security-info', sessionAuth_1.authenticateSession, threatDetection_1.monitorThreats, auth_controllers_1.getSecurityInfo);
// ADAPTIVE IP BINDING: Revoke a specific session (requires authentication)
taskRouter.delete('/auth/sessions/:sessionId', sessionAuth_1.authenticateSession, threatDetection_1.detectThreats, revokeSessionLimiter, auth_controllers_1.revokeSession);
// User routes
// Contas só nascem por POST /register (limitador por IP, verificação de
// e-mail, aceite dos termos). A antiga POST /usuarios criava conta sem nada
// disso e só não estava aberta porque o limitador "por usuária" respondia 401.
taskRouter.get('/usuarios', leituraPublicaLimiter, threatDetection_1.monitorThreats, usuarios_controllers_1.getUsuarios);
// Public directory of opted-in public profiles (logged-out "Usuários" tab).
// Registered before /usuarios/:id so "publicos" isn't captured as an :id.
taskRouter.get('/usuarios/publicos', leituraPublicaLimiter, threatDetection_1.monitorThreats, usuarios_controllers_1.getUsuariosPublicos);
taskRouter.get('/usuarios/:id', leituraPublicaLimiter, (0, validation_1.validateParams)(validation_1.uuidSchema), threatDetection_1.monitorThreats, usuarios_controllers_1.getUsuarioById);
taskRouter.get('/usuarios/username/:username_slug', leituraPublicaLimiter, (0, validation_1.validateParams)(validation_1.usernameSlugSchema), threatDetection_1.monitorThreats, usuarios_controllers_1.getUsuarioByUsernameSlug);
// Public grupo profile — the counterpart of the route above. Unauthenticated on
// purpose: product cards credit the grupo that listed them, and those cards are
// visible to logged-out visitors on a seller's storefront. Serves only the
// public subset (see GrupoService.getPublicBySlug).
taskRouter.get('/grupos/username/:username_slug', leituraPublicaLimiter, (0, validation_1.validateParams)(validation_1.usernameSlugSchema), threatDetection_1.monitorThreats, grupo_controllers_1.getGrupoPublicoBySlug);
// Origem da visita às vitrines públicas (/u, /g): o app manda um POST por
// carregamento; o servidor classifica (instagram, whatsapp, …) e grava. Sem
// login — é o visitante do link que se quer medir. Limite por IP porque é
// aberto. Resumo só para admin.
const visitaVitrineLimiter = (0, validation_1.createIPRateLimiter)(60 * 1000, 60, 'Muitas visitas registradas deste IP; tente em um minuto');
taskRouter.post('/vitrines/visita', visitaVitrineLimiter, threatDetection_1.monitorThreats, (0, validation_1.validateBody)(validation_1.vitrineVisitaBody), vitrineVisita_controllers_1.registrarVisitaVitrine);
taskRouter.get('/admin/vitrines/visitas', sessionAuth_1.authenticateSession, adminAuth_1.requireAdmin, vitrineVisita_controllers_1.getResumoVisitasVitrine);
// A dona (ou quem gere o grupo) vê a própria linha de visitas na vitrine.
taskRouter.get('/auth/vitrines/:tipo/:slug/visitas', ...A, vitrineVisita_controllers_1.getVisitasDaMinhaVitrine);
// Ao tocar na linha: série por dia e por origem na janela escolhida (gráfico + tabelas).
taskRouter.get('/auth/vitrines/:tipo/:slug/visitas/serie', ...A, vitrineVisita_controllers_1.getSerieVisitasDaMinhaVitrine);
// Owner-only: toggle whether your own profile/storefront is public.
taskRouter.patch('/usuarios/me/perfil-publico', ...A, usuarios_controllers_1.setMeuPerfilPublico);
// Prévia de link (Open Graph) para robôs do WhatsApp/Telegram/Facebook. O
// proxy na frente do app (plugin do Vite na dev, Caddy no VPS) reescreve
// /produto/X, /u/X e /g/X para cá quando o User-Agent é de robô. Mesmo
// portão público das páginas: nada além do que um visitante deslogado vê.
// Ver previaLink.controllers.ts e docs/EXPLICADOR_GERAL_DO_SISTEMA.md.
taskRouter.get('/previa/produto/:produtoId', leituraPublicaLimiter, (0, validation_1.validateParams)(validationPerfil_1.produtoIdParams), threatDetection_1.monitorThreats, previaLink_controllers_1.previaProduto);
taskRouter.get('/previa/u/:username_slug', leituraPublicaLimiter, (0, validation_1.validateParams)(validation_1.usernameSlugSchema), threatDetection_1.monitorThreats, previaLink_controllers_1.previaUsuario);
taskRouter.get('/previa/g/:username_slug', leituraPublicaLimiter, (0, validation_1.validateParams)(validation_1.usernameSlugSchema), threatDetection_1.monitorThreats, previaLink_controllers_1.previaGrupo);
// A foto da prévia com a logo no canto (og:image). Qualquer User-Agent: é o
// WhatsApp baixando a imagem, não o robô lendo HTML.
const previaImagemLimiter = (0, validation_1.createIPRateLimiter)(60 * 1000, 60, 'Muitas prévias pedidas deste IP; tente em um minuto');
taskRouter.get('/previa/imagem/:tipo/:chave', previaImagemLimiter, threatDetection_1.monitorThreats, previaLink_controllers_1.previaImagem);
// ─── Security dashboard routes (admin only) ───────────────────────────────────
// (FE-09: a aba de visão geral saiu; overview/risk-users/timelines/revoked-sessions
//  e afins foram removidos junto — sem consumidor, sem rota.)
taskRouter.get('/admin/security/lockouts', sessionAuth_1.authenticateSession, adminAuth_1.requireSecurityRead, threatDetection_1.monitorThreats, securityDashboard_controllers_1.getActiveLockouts);
taskRouter.get('/admin/security/reembolsos-contestados', sessionAuth_1.authenticateSession, adminAuth_1.requireSecurityRead, threatDetection_1.monitorThreats, securityDashboard_controllers_1.getReembolsosContestados);
taskRouter.get('/admin/security/comprovantes-recusados', sessionAuth_1.authenticateSession, adminAuth_1.requireSecurityRead, threatDetection_1.monitorThreats, securityDashboard_controllers_1.getComprovantesRecusados);
taskRouter.get('/admin/security/blacklisted-devices', sessionAuth_1.authenticateSession, adminAuth_1.requireSecurityRead, threatDetection_1.monitorThreats, securityDashboard_controllers_1.getActiveBlacklistedDevices);
taskRouter.get('/admin/security/device-swaps', sessionAuth_1.authenticateSession, adminAuth_1.requireSecurityRead, threatDetection_1.monitorThreats, securityDashboard_controllers_1.getDeviceSwaps);
taskRouter.get('/admin/security/device/:deviceId', sessionAuth_1.authenticateSession, adminAuth_1.requireSecurityRead, threatDetection_1.monitorThreats, securityDashboard_controllers_1.getDeviceDetail);
taskRouter.get('/admin/security/device-detail-view/:id', sessionAuth_1.authenticateSession, adminAuth_1.requireSecurityRead, threatDetection_1.monitorThreats, deviceDetailView_controllers_1.getDeviceDetailView);
taskRouter.get('/admin/security/two-factor-attempts', sessionAuth_1.authenticateSession, adminAuth_1.requireSecurityRead, threatDetection_1.monitorThreats, securityDashboard_controllers_1.getTwoFactorAttempts);
taskRouter.get('/admin/security/suspicious-activities', sessionAuth_1.authenticateSession, adminAuth_1.requireSecurityRead, threatDetection_1.monitorThreats, securityDashboard_controllers_1.getSuspiciousActivities);
taskRouter.get('/admin/security/activity-logs', sessionAuth_1.authenticateSession, adminAuth_1.requireSecurityRead, threatDetection_1.monitorThreats, securityDashboard_controllers_1.getActivityLogs);
taskRouter.get('/admin/security/activity-logs/user-suggestions', sessionAuth_1.authenticateSession, adminAuth_1.requireSecurityRead, threatDetection_1.monitorThreats, securityDashboard_controllers_1.getActivityLogUserSuggestions);
taskRouter.get('/admin/security/activity-logs/table-suggestions', sessionAuth_1.authenticateSession, adminAuth_1.requireSecurityRead, threatDetection_1.monitorThreats, securityDashboard_controllers_1.getActivityLogTableSuggestions);
taskRouter.get('/admin/security/suspicious-activity-logs', sessionAuth_1.authenticateSession, adminAuth_1.requireSecurityRead, threatDetection_1.monitorThreats, securityDashboard_controllers_1.getSuspiciousActivityLogs);
taskRouter.get('/admin/security/suspicious-activity-logs/reason-suggestions', sessionAuth_1.authenticateSession, adminAuth_1.requireSecurityRead, threatDetection_1.monitorThreats, securityDashboard_controllers_1.getSuspiciousActivityReasonSuggestions);
taskRouter.put('/admin/security/suspicious-activity/:id/review', sessionAuth_1.authenticateSession, adminAuth_1.requireAdmin, threatDetection_1.detectThreats, securityDashboard_controllers_1.reviewSuspiciousActivity);
taskRouter.get('/admin/security/auto-action-logs', sessionAuth_1.authenticateSession, adminAuth_1.requireSecurityRead, threatDetection_1.monitorThreats, securityDashboard_controllers_1.getAutoActionLogs);
taskRouter.get('/admin/security/auto-action-logs/type-suggestions', sessionAuth_1.authenticateSession, adminAuth_1.requireSecurityRead, threatDetection_1.monitorThreats, securityDashboard_controllers_1.getAutoActionTypeSuggestions);
taskRouter.put('/admin/security/auto-action/:id/review', sessionAuth_1.authenticateSession, adminAuth_1.requireAdmin, threatDetection_1.detectThreats, securityDashboard_controllers_1.reviewAutoAction);
taskRouter.get('/admin/security/usuario/:usuarioId', sessionAuth_1.authenticateSession, adminAuth_1.requireSecurityRead, threatDetection_1.monitorThreats, securityDashboard_controllers_1.getUserDetail);
// Auditoria do @username: quem já usou um @ e quando (histórico append-only).
taskRouter.get('/admin/security/slugs', sessionAuth_1.authenticateSession, adminAuth_1.requireSecurityRead, threatDetection_1.monitorThreats, securityDashboard_controllers_1.findUsersBySlug);
taskRouter.get('/admin/security/grupo/:grupoId/slugs', sessionAuth_1.authenticateSession, adminAuth_1.requireSecurityRead, threatDetection_1.monitorThreats, securityDashboard_controllers_1.getGrupoSlugHistorico);
taskRouter.get('/admin/security/record/:tableName/:tableId', sessionAuth_1.authenticateSession, adminAuth_1.requireSecurityRead, threatDetection_1.monitorThreats, securityDashboard_controllers_1.getTableRecord);
// ─── Security alerts routes (admin only) ──────────────────────────────────────
taskRouter.get('/admin/security/alerts', sessionAuth_1.authenticateSession, adminAuth_1.requireSecurityRead, threatDetection_1.monitorThreats, securityAlert_controller_1.getSecurityAlerts);
taskRouter.get('/admin/security/alerts/historico', sessionAuth_1.authenticateSession, adminAuth_1.requireSecurityRead, threatDetection_1.monitorThreats, securityAlert_controller_1.getSecurityAlertHistorico);
taskRouter.get('/admin/security/alerts/historico/:id/ocorrencias', sessionAuth_1.authenticateSession, adminAuth_1.requireSecurityRead, threatDetection_1.monitorThreats, securityAlert_controller_1.getSecurityAlertOcorrencias);
taskRouter.post('/admin/security/alerts/:activityId/review', sessionAuth_1.authenticateSession, adminAuth_1.requireAdmin, threatDetection_1.detectThreats, securityAlert_controller_1.markAsReviewed);
taskRouter.post('/admin/security/alerts/ip-blocks/:blockId/extend', sessionAuth_1.authenticateSession, adminAuth_1.requireAdmin, threatDetection_1.detectThreats, securityAlert_controller_1.extendIPBlock);
// ─── Access grant routes (admin only) ─────────────────────────────────────────
taskRouter.get('/admin/access/funcionalidades', sessionAuth_1.authenticateSession, adminAuth_1.requireSecurityRead, threatDetection_1.monitorThreats, accessGrant_controllers_1.listFuncionalidades);
taskRouter.get('/admin/access/acessos', sessionAuth_1.authenticateSession, adminAuth_1.requireSecurityRead, threatDetection_1.monitorThreats, accessGrant_controllers_1.listAcessos);
taskRouter.get('/admin/access/usuarios', sessionAuth_1.authenticateSession, adminAuth_1.requireSecurityRead, threatDetection_1.monitorThreats, accessGrant_controllers_1.listUsuarios);
taskRouter.get('/admin/access/grants', sessionAuth_1.authenticateSession, adminAuth_1.requireSecurityRead, threatDetection_1.monitorThreats, accessGrant_controllers_1.getAllActiveGrants);
taskRouter.post('/admin/access/grant', sessionAuth_1.authenticateSession, adminAuth_1.requireAdmin, threatDetection_1.detectThreats, accessGrant_controllers_1.grantUserAccess);
taskRouter.post('/admin/access/revoke', sessionAuth_1.authenticateSession, adminAuth_1.requireAdmin, threatDetection_1.detectThreats, accessGrant_controllers_1.revokeUserAccess);
taskRouter.post('/admin/access/set-one-time-password', sessionAuth_1.authenticateSession, adminAuth_1.requireAdmin, threatDetection_1.detectThreats, accessGrant_controllers_1.setOneTimePassword);
taskRouter.get('/admin/access/sessions', sessionAuth_1.authenticateSession, adminAuth_1.requireSecurityRead, threatDetection_1.monitorThreats, accessGrant_controllers_1.listActiveSessions);
taskRouter.delete('/admin/access/sessions/:sessionId', sessionAuth_1.authenticateSession, adminAuth_1.requireAdmin, threatDetection_1.detectThreats, accessGrant_controllers_1.adminRevokeSession);
taskRouter.get('/admin/access/devices', sessionAuth_1.authenticateSession, adminAuth_1.requireSecurityRead, threatDetection_1.monitorThreats, accessGrant_controllers_1.listDevicesForBlacklist);
taskRouter.post('/admin/access/blacklist-device', sessionAuth_1.authenticateSession, adminAuth_1.requireAdmin, threatDetection_1.detectThreats, accessGrant_controllers_1.blacklistDevice);
taskRouter.delete('/admin/access/blacklist-device/:entryId', sessionAuth_1.authenticateSession, adminAuth_1.requireAdmin, threatDetection_1.detectThreats, accessGrant_controllers_1.unblacklistDevice);
taskRouter.get('/admin/access/all-devices', sessionAuth_1.authenticateSession, adminAuth_1.requireSecurityRead, threatDetection_1.monitorThreats, accessGrant_controllers_1.listAllDevices);
taskRouter.post('/admin/access/global-blacklist-device', sessionAuth_1.authenticateSession, adminAuth_1.requireAdmin, threatDetection_1.detectThreats, accessGrant_controllers_1.globalBlacklistDevice);
taskRouter.delete('/admin/access/global-blacklist-device/:deviceDetailId', sessionAuth_1.authenticateSession, adminAuth_1.requireAdmin, threatDetection_1.detectThreats, accessGrant_controllers_1.globalUnblacklistDevice);
taskRouter.get('/admin/access/lockouts', sessionAuth_1.authenticateSession, adminAuth_1.requireSecurityRead, threatDetection_1.monitorThreats, accessGrant_controllers_1.listActiveLockoutsAdmin);
taskRouter.post('/admin/access/lockouts', sessionAuth_1.authenticateSession, adminAuth_1.requireAdmin, threatDetection_1.detectThreats, accessGrant_controllers_1.lockUser);
taskRouter.delete('/admin/access/lockouts/:usuarioId', sessionAuth_1.authenticateSession, adminAuth_1.requireAdmin, threatDetection_1.detectThreats, accessGrant_controllers_1.unlockUser);
taskRouter.get('/admin/access/lockout-history', sessionAuth_1.authenticateSession, adminAuth_1.requireSecurityRead, threatDetection_1.monitorThreats, accessGrant_controllers_1.listLockoutHistory);
taskRouter.get('/admin/access/revoked-sessions', sessionAuth_1.authenticateSession, adminAuth_1.requireSecurityRead, threatDetection_1.monitorThreats, accessGrant_controllers_1.listRevokedSessions);
taskRouter.get('/admin/access/blacklisted-devices-history', sessionAuth_1.authenticateSession, adminAuth_1.requireSecurityRead, threatDetection_1.monitorThreats, accessGrant_controllers_1.listBlacklistedDevicesHistory);
taskRouter.get('/admin/access/globally-blacklisted-devices', sessionAuth_1.authenticateSession, adminAuth_1.requireSecurityRead, threatDetection_1.monitorThreats, accessGrant_controllers_1.listGloballyBlacklistedDevices);
taskRouter.get('/admin/access/forbidden-device-history', sessionAuth_1.authenticateSession, adminAuth_1.requireSecurityRead, threatDetection_1.monitorThreats, accessGrant_controllers_1.listForbiddenDeviceHistory);
taskRouter.get('/admin/access/revoked-grants', sessionAuth_1.authenticateSession, adminAuth_1.requireSecurityRead, threatDetection_1.monitorThreats, accessGrant_controllers_1.listRevokedGrants);
taskRouter.get('/admin/access/two-factor-status', sessionAuth_1.authenticateSession, adminAuth_1.requireSecurityRead, threatDetection_1.monitorThreats, accessGrant_controllers_1.listUsuariosTwoFactorStatus);
taskRouter.get('/admin/access/two-factor-history', sessionAuth_1.authenticateSession, adminAuth_1.requireSecurityRead, threatDetection_1.monitorThreats, accessGrant_controllers_1.getTwoFactorHistory);
taskRouter.post('/admin/access/two-factor-required', sessionAuth_1.authenticateSession, adminAuth_1.requireAdmin, threatDetection_1.detectThreats, accessGrant_controllers_1.setTwoFactorRequired);
taskRouter.delete('/admin/access/two-factor/:usuarioId', sessionAuth_1.authenticateSession, adminAuth_1.requireAdmin, threatDetection_1.detectThreats, accessGrant_controllers_1.adminDisable2FA);
taskRouter.patch('/admin/access/two-factor/email/:usuarioId', sessionAuth_1.authenticateSession, adminAuth_1.requireAdmin, threatDetection_1.detectThreats, accessGrant_controllers_1.adminSetEmailTwoFactorEnabled);
// ── Terms of Use & Privacy Policy routes ──────────────────────────────────────
// Public document reads (no auth required so login flow can fetch them)
taskRouter.get('/terms/termos', termsAndPolicy_controllers_1.getCurrentTermos);
taskRouter.get('/terms/politica', termsAndPolicy_controllers_1.getCurrentPolitica);
// Authenticated: consent status & signed doc history
taskRouter.get('/terms/consent-status', sessionAuth_1.authenticateSession, termsAndPolicy_controllers_1.getConsentStatus);
taskRouter.get('/terms/my-docs', sessionAuth_1.authenticateSession, termsAndPolicy_controllers_1.getUserSignedDocs);
// Authenticated: aceite — um clique cobre Termos e Política (body: termosId e/ou politicaId).
// Não há "revogar": quem não quer mais os termos para de usar ou apaga a conta
// (DELETE /auth/me/dados); o histórico append-only continua em /terms/my-docs.
taskRouter.post('/terms/sign', sessionAuth_1.authenticateSession, termsAndPolicy_controllers_1.signDocumentos);
// Compliance: list publication history of both documents
taskRouter.get('/admin/terms/termos/history', sessionAuth_1.authenticateSession, (0, adminAuth_1.requireGrant)('compliance', 'gerenciar'), termsAndPolicy_controllers_1.getTermosHistory);
taskRouter.get('/admin/terms/politica/history', sessionAuth_1.authenticateSession, (0, adminAuth_1.requireGrant)('compliance', 'gerenciar'), termsAndPolicy_controllers_1.getPoliticaHistory);
// Compliance: publish new document versions
taskRouter.post('/admin/terms/termos', sessionAuth_1.authenticateSession, (0, adminAuth_1.requireGrant)('compliance', 'gerenciar'), termsAndPolicy_controllers_1.publishTermos);
taskRouter.post('/admin/terms/politica', sessionAuth_1.authenticateSession, (0, adminAuth_1.requireGrant)('compliance', 'gerenciar'), termsAndPolicy_controllers_1.publishPolitica);
// Debug routes: development AND an explicit ENABLE_DEBUG_ROUTES=true. The dev
// instance is sometimes published through a tunnel, so NODE_ENV alone is not a
// safe gate (see docs/CORRECOES_SEGURANCA_2026-10-06.md, URG-1).
const debugRoutesEnabled = process.env.NODE_ENV === 'development' &&
    (process.env.ENABLE_DEBUG_ROUTES || '').toLowerCase() === 'true';
if (debugRoutesEnabled) {
    const { debugFingerprintCheck, debugDeploymentInfo } = require('./controllers/debug.controllers');
    taskRouter.get('/debug/fingerprint-check', sessionAuth_1.authenticateSession, debugFingerprintCheck);
    taskRouter.get('/debug/deployment-info', debugDeploymentInfo);
}
// Image routes
taskRouter.post('/imagens', sessionAuth_1.authenticateSession, threatDetection_1.monitorThreats, uploadImageLimiter, imagens_controllers_1.upload.single('file'), imagens_controllers_1.createImagem);
// Create an image row from a YouTube link (no file upload). Returns the same
// { imagem } shape so callers reuse the existing attach-by-imagem_id flow.
taskRouter.post('/imagens/video', sessionAuth_1.authenticateSession, threatDetection_1.monitorThreats, uploadImageLimiter, imagens_controllers_1.createVideoImagem);
// Só o próprio dono lista as próprias imagens: o controller compara o :userId
// com o do token. Sem authenticateSession esta rota devolvia, sem login, as
// keys de bucket privado (comprovantes de Pix, documentos de identidade) de
// qualquer usuário — ver docs/SCAN_SEGURANCA_PRE_GRUPO.md (A2).
taskRouter.get('/imagens/user/:userId', sessionAuth_1.authenticateSession, (0, validation_1.validateParams)(validation_1.userIdSchema), threatDetection_1.monitorThreats, imagens_controllers_1.getImagensByUserId);
taskRouter.delete('/imagens/:id', sessionAuth_1.authenticateSession, threatDetection_1.monitorThreats, deleteImageLimiter, (0, validation_1.validateParams)(validation_1.uuidSchema), imagens_controllers_1.deleteImagem);
/* DISABLED - CEP routes need to be refactored for new Endereco schema
// CEP became 'endereco' in database with new structure:
// - Endereco table stores address data (includes cep field)
// - UsuarioEndereco links users to addresses
// - GrupoEndereco links groups to addresses
// Need to implement: addEndereco, getEndereco, getMyEnderecos

// CEP routes
taskRouter.post('/cep',
    cepLimiter,
    authenticateSession,
    validateBody(Joi.object({
        cep: Joi.string()
            .length(8)
            .pattern(/^[0-9]{8}$/)
            .required()
            .messages({
                'string.length': 'CEP deve conter exatamente 8 dígitos',
                'string.pattern.base': 'CEP deve conter apenas números',
                'any.required': 'CEP é obrigatório'
            })
    })),
    addCep
);

taskRouter.get('/cep/:cep',
    validateParams(Joi.object({
        cep: Joi.string()
            .length(8)
            .pattern(/^[0-9]{8}$/)
            .required()
            .messages({
                'string.length': 'CEP deve conter exatamente 8 dígitos',
                'string.pattern.base': 'CEP deve conter apenas números',
                'any.required': 'CEP é obrigatório'
            })
    })),
    getCep
);

taskRouter.get('/me/ceps',
    authenticateSession,
    getMyCeps
);
*/
// ═══════════════════════════════════════════════════════════════════════════
// IP BLOCK MANAGEMENT ROUTES (Admin)
// ═══════════════════════════════════════════════════════════════════════════
taskRouter.get('/admin/security/ip-blocks', sessionAuth_1.authenticateSession, adminAuth_1.requireAdmin, threatDetection_1.monitorThreats, ipBlock_controller_1.getIPBlocks);
taskRouter.post('/admin/security/ip-blocks', sessionAuth_1.authenticateSession, adminAuth_1.requireAdmin, threatDetection_1.detectThreats, ipBlock_controller_1.blockIP);
taskRouter.delete('/admin/security/ip-blocks/:ipAddress', sessionAuth_1.authenticateSession, adminAuth_1.requireAdmin, threatDetection_1.detectThreats, ipBlock_controller_1.unblockIP);
taskRouter.get('/admin/security/ip-blocks/history', sessionAuth_1.authenticateSession, adminAuth_1.requireAdmin, threatDetection_1.monitorThreats, ipBlock_controller_1.getAllIPBlockHistory);
// Use the taskRouter for paths starting with '/api'
exports.app.use(taskRouter);
// Error handling middleware for multer. Precisa vir DEPOIS de app.use(taskRouter):
// o Express só entrega o erro a handlers registrados após a rota que o lançou —
// registrado antes, este bloco nunca rodava, e "arquivo muito grande" / "tipo
// inválido" caíam no handler final como 500 "Erro interno do servidor", sem
// campo `error` (2026-09-06: era isso que o front mostrava como "Falha ao
// enviar imagem" ao anexar foto de celular acima do limite).
exports.app.use((error, req, res, next) => {
    if (error instanceof multer_1.default.MulterError) {
        if (error.code === 'LIMIT_FILE_SIZE') {
            return res.status(400).json({
                code: 400,
                message: 'Arquivo muito grande! Tamanho máximo permitido: 10MB',
                error: 'Arquivo muito grande! Tamanho máximo: 10MB'
            });
        }
        if (error.code === 'LIMIT_FILE_COUNT') {
            return res.status(400).json({
                code: 400,
                message: 'Muitos arquivos! Máximo permitido: 1 arquivo por vez',
                error: 'Muitos arquivos! Máximo: 1 arquivo por vez'
            });
        }
        return res.status(400).json({
            code: 400,
            message: 'Erro no upload do arquivo',
            error: 'Erro no upload: ' + error.message
        });
    }
    if (error.message === 'Apenas arquivos de imagem são permitidos!') {
        return res.status(400).json({
            code: 400,
            message: 'Apenas arquivos de imagem são permitidos!',
            error: 'Apenas arquivos de imagem são permitidos!'
        });
    }
    next(error);
});
// Health & CORS debug endpoints
exports.app.get('/health', async (req, res) => {
    // BE-05: don't leak environment/CORS posture to unauthenticated callers in prod.
    const isProd = process.env.NODE_ENV === 'production' || process.env.NODE_ENV === 'staging';
    // Toca o banco de propósito: assim o tempo de resposta medido pelo monitor
    // externo (UptimeRobot) sobe quando o Postgres engasga, não só quando cai
    // (docs/DEPLOY_VPS.md §9). Banco fora → 503, que é o alerta certo.
    const t0 = Date.now();
    let dbOk = true;
    try {
        await prismaClient_1.prisma.$queryRaw `SELECT 1`;
    }
    catch {
        dbOk = false;
    }
    res.status(dbOk ? 200 : 503).json({
        status: dbOk ? 'ok' : 'degraded',
        db: dbOk ? 'ok' : 'erro',
        dbMs: Date.now() - t0,
        time: new Date().toISOString(),
        ...(isProd ? {} : {
            nodeEnv: process.env.NODE_ENV,
            permissive: (process.env.PERMISSIVE_DEV_CORS || '').toLowerCase() === 'true',
        }),
    });
});
// Simple connectivity ping (text/plain) to distinguish network vs JSON routing issues
exports.app.get('/ping', (req, res) => {
    res.setHeader('Content-Type', 'text/plain');
    res.status(200).send('pong');
});
// Proxy/CORS diagnostic page — enabled via CORS_DEBUG=true env var.
// Navigate to /proxy-debug in the browser address bar (no dev tools needed).
// Shows exactly what the proxy is sending so the CORS issue can be diagnosed.
// BE-05: this reflects the full request header set (incl. Cookie/Authorization)
// into an HTML page, so it must never be reachable in production — the env flag
// alone is not a sufficient gate.
const proxyDebugEnabled = (process.env.CORS_DEBUG || '').toLowerCase() === 'true' &&
    process.env.NODE_ENV !== 'production' &&
    process.env.NODE_ENV !== 'staging';
if (proxyDebugEnabled) {
    exports.app.get('/proxy-debug', (req, res) => {
        const h = req.headers;
        const origin = h['origin'] || '(not sent)';
        const isProd = process.env.NODE_ENV === 'production' || process.env.NODE_ENV === 'staging';
        // Would this origin pass CORS?
        const PROD_ORIGINS = [
            'https://feirinhatop.com', 'https://www.feirinhatop.com',
            'https://staging.feirinhatop.com',
        ];
        const extraDev = (process.env.DEV_CORS_ALLOW_ORIGINS || '').split(',').map(s => s.trim()).filter(Boolean);
        const DEV_EXPLICIT = ['http://localhost:5173', 'https://localhost:5173', 'http://localhost:3000', ...extraDev];
        const PRIVATE_NET_REGEX = /^https?:\/\/(?:192\.168|10\.|172\.(1[6-9]|2[0-9]|3[0-1]))\.(?:\d{1,3})\.(?:\d{1,3}):(?:3000|5173)$/;
        let corsVerdict = '⚠️ No origin header — proxy stripped it (browser may still block response)';
        if (h['origin']) {
            if (!isProd && DEV_EXPLICIT.includes(h['origin']))
                corsVerdict = '✅ Allowed (dev explicit)';
            else if (!isProd && PRIVATE_NET_REGEX.test(h['origin']))
                corsVerdict = '✅ Allowed (dev LAN)';
            else if (isProd && PROD_ORIGINS.includes(h['origin']))
                corsVerdict = '✅ Allowed (prod allowlist)';
            else
                corsVerdict = '❌ BLOCKED — this origin is not in the allowlist';
        }
        const row = (label, value) => `<tr><td style="padding:6px 12px;font-weight:600;white-space:nowrap;color:#555">${label}</td><td style="padding:6px 12px;font-family:monospace;word-break:break-all">${value || '<em style="color:#aaa">not present</em>'}</td></tr>`;
        const allHeaders = Object.entries(h)
            .sort(([a], [b]) => a.localeCompare(b))
            .map(([k, v]) => row(k, Array.isArray(v) ? v.join(', ') : (v ?? '')))
            .join('');
        res.setHeader('Content-Type', 'text/html; charset=utf-8');
        res.setHeader('Cache-Control', 'no-store');
        res.status(200).send(`<!DOCTYPE html>
<html lang="en">
<head><meta charset="utf-8"><title>Proxy / CORS Diagnostic</title>
<meta name="viewport" content="width=device-width,initial-scale=1">
<style>
  body{font-family:system-ui,sans-serif;max-width:900px;margin:2rem auto;padding:0 1rem;color:#222}
  h1{font-size:1.4rem;margin-bottom:0.25rem}
  h2{font-size:1rem;margin:1.5rem 0 0.5rem;color:#444;border-bottom:1px solid #ddd;padding-bottom:4px}
  table{width:100%;border-collapse:collapse;font-size:0.9rem}
  tr:nth-child(even){background:#f8f8f8}
  .verdict{padding:10px 14px;border-radius:6px;font-size:1rem;margin:0.5rem 0 1rem}
  .ok{background:#d4edda;color:#155724} .warn{background:#fff3cd;color:#856404} .fail{background:#f8d7da;color:#721c24}
  .recent{font-size:0.85rem}
  .recent-entry{padding:6px 10px;margin:4px 0;border-radius:4px;font-family:monospace}
  .recent-ok{background:#d4edda} .recent-fail{background:#f8d7da}
</style></head>
<body>
<h1>🔍 Proxy / CORS Diagnostic</h1>
<p style="color:#666;font-size:0.9rem">Generated at ${new Date().toISOString()} · server env: <strong>${process.env.NODE_ENV || 'unknown'}</strong></p>

<h2>Origin header</h2>
<p style="font-family:monospace;font-size:1.05rem">${origin}</p>

<h2>CORS verdict for this origin</h2>
<div class="verdict ${corsVerdict.startsWith('✅') ? 'ok' : corsVerdict.startsWith('❌') ? 'fail' : 'warn'}">${corsVerdict}</div>

<h2>Key proxy / forwarding headers</h2>
<table>
${row('x-forwarded-for', Array.isArray(h['x-forwarded-for']) ? h['x-forwarded-for'].join(', ') : (h['x-forwarded-for'] ?? ''))}
${row('x-forwarded-host', h['x-forwarded-host'] ?? '')}
${row('x-forwarded-proto', h['x-forwarded-proto'] ?? '')}
${row('x-real-ip', h['x-real-ip'] ?? '')}
${row('cf-connecting-ip', h['cf-connecting-ip'] ?? '')}
${row('cf-ray', h['cf-ray'] ?? '')}
${row('cf-ipcountry', h['cf-ipcountry'] ?? '')}
${row('via', h['via'] ?? '')}
${row('host', h['host'] ?? '')}
${row('socket IP (req.socket)', req.socket?.remoteAddress ?? '')}
${row('req.ip (express)', req.ip ?? '')}
</table>

<h2>Recent CORS decisions (last 10)</h2>
<div class="recent">
${recentCorsDecisions.slice(0, 10).map(d => `<div class="recent-entry ${d.allowed ? 'recent-ok' : 'recent-fail'}">
      ${d.allowed ? '✅' : '❌'} <strong>${d.origin || '(no origin)'}</strong> — ${d.reason} <span style="color:#888">${d.time}</span>
    </div>`).join('') || '<p style="color:#aaa">No decisions recorded yet.</p>'}
</div>

<h2>All request headers</h2>
<table>${allHeaders}</table>
</body></html>`);
    });
}
// Debug endpoints - development + ENABLE_DEBUG_ROUTES=true only
if (debugRoutesEnabled) {
    exports.app.get('/__debug/cors', (req, res) => {
        res.status(200).json({
            recent: recentCorsDecisions,
            env: {
                NODE_ENV: process.env.NODE_ENV,
                ALLOW_LAN: process.env.ALLOW_LAN,
                PERMISSIVE_DEV_CORS: process.env.PERMISSIVE_DEV_CORS,
                DEV_CORS_ALLOW_ORIGINS: process.env.DEV_CORS_ALLOW_ORIGINS,
                LAN_PORT_FLEX: process.env.LAN_PORT_FLEX
            }
        });
    });
    // Echo endpoint to inspect what the mobile device sends (origin, headers, method, body)
    exports.app.all('/__debug/echo', (req, res) => {
        res.status(200).json({
            method: req.method,
            url: req.originalUrl,
            time: new Date().toISOString(),
            originHeader: req.headers.origin,
            hostHeader: req.headers.host,
            ip: req.ip,
            ips: req.ips,
            headers: req.headers,
            body: req.body,
            query: req.query
        });
    });
}
// JSON 404 fallback
// Generic error handler (after routes, before 404) to ensure CORS headers are still applied upstream
// eslint-disable-next-line @typescript-eslint/no-unused-vars
exports.app.use((err, req, res, next) => {
    if (res.headersSent)
        return next(err);
    // CORS headers are NOT added here. For an allowed origin the cors()
    // middleware already set them before the route ran; for a refused origin
    // (this handler also receives cors()'s own "Not allowed by CORS") echoing
    // the Origin back with credentials would hand the response to exactly the
    // site the allowlist rejected.
    const status = err.status && Number.isInteger(err.status) ? err.status : 500;
    const payload = { code: status, message: status === 500 ? 'Erro interno do servidor' : err.message };
    if (status !== 500)
        payload.error = err.message;
    res.status(status).json(payload);
});
exports.app.use((req, res) => {
    res.status(404).json({ code: 404, message: 'Rota não encontrada', path: req.originalUrl });
});
// Set up the Express application to listen on configured port (only in non-test environment)
if (process.env.NODE_ENV !== 'test') {
    // Em production/staging, configuração insegura não sobe (captcha sem chave,
    // bucket privado ausente, pagamento simulado ligado…).
    (0, configGuard_1.exigirConfiguracaoSegura)();
    const PORT = process.env.PORT ? parseInt(process.env.PORT) : 3000;
    exports.app.listen(PORT, '0.0.0.0', () => {
        console.log(`Server is running on port ${PORT}`);
        // Start session cleanup service (cleanup expired sessions every hour)
        const cleanupInterval = parseInt(process.env.SESSION_CLEANUP_INTERVAL_MS || '3600000', 10);
        sessionCleanupService_1.sessionCleanupService.startCleanup(cleanupInterval);
        // Start password reset token cleanup service (cleanup expired tokens every hour)
        passwordResetTokenCleanupService_1.passwordResetTokenCleanupService.start(); // Default: 1 hour
        // Aceite automático de devoluções silenciosas (CDC art. 49) — a cada hora.
        devolucaoAutoAceiteService_1.devolucaoAutoAceiteService.start();
        reembolsoEncerramentoService_1.reembolsoEncerramentoService.start();
        comprovanteRecusadoService_1.comprovanteRecusadoService.start();
        // Pedidos que nunca foram pagos devolvem o estoque reservado.
        reservaExpiracaoService_1.reservaExpiracaoService.start();
        pixBancoVarreduraService_1.pixBancoVarreduraService.start();
        // Lembrete matinal de baixas pendentes do Pix manual (08:00 Brasília).
        baixaLembreteService_1.baixaLembreteService.start();
        // Lembrete semanal de repasses a fazer, para quem cuida do dinheiro do
        // grupo (sexta, 08:00 Brasília).
        repasseLembreteService_1.repasseLembreteService.start();
        // Retention/pruning for security log tables (daily).
        securityLogCleanupService_1.securityLogCleanupService.start();
        // Exclusão de conta após a carência de 30 dias + purga fiscal de 6 anos (D57) — diário.
        contaExclusaoService_1.contaExclusaoService.start();
        // Recalcula os alertas de segurança periodicamente para alimentar o
        // histórico (auditoria) mesmo sem ninguém abrir o painel.
        securityAlertHistoricoService_1.securityAlertHistoricoService.start();
    });
}
// Graceful shutdown
process.on('SIGTERM', () => {
    console.log('SIGTERM received, shutting down gracefully...');
    sessionCleanupService_1.sessionCleanupService.stopCleanup();
    passwordResetTokenCleanupService_1.passwordResetTokenCleanupService.stop();
    devolucaoAutoAceiteService_1.devolucaoAutoAceiteService.stop();
    reembolsoEncerramentoService_1.reembolsoEncerramentoService.stop();
    comprovanteRecusadoService_1.comprovanteRecusadoService.stop();
    reservaExpiracaoService_1.reservaExpiracaoService.stop();
    pixBancoVarreduraService_1.pixBancoVarreduraService.stop();
    baixaLembreteService_1.baixaLembreteService.stop();
    repasseLembreteService_1.repasseLembreteService.stop();
    securityLogCleanupService_1.securityLogCleanupService.stop();
    securityAlertHistoricoService_1.securityAlertHistoricoService.stop();
    process.exit(0);
});
process.on('SIGINT', () => {
    console.log('SIGINT received, shutting down gracefully...');
    sessionCleanupService_1.sessionCleanupService.stopCleanup();
    passwordResetTokenCleanupService_1.passwordResetTokenCleanupService.stop();
    devolucaoAutoAceiteService_1.devolucaoAutoAceiteService.stop();
    reembolsoEncerramentoService_1.reembolsoEncerramentoService.stop();
    comprovanteRecusadoService_1.comprovanteRecusadoService.stop();
    reservaExpiracaoService_1.reservaExpiracaoService.stop();
    pixBancoVarreduraService_1.pixBancoVarreduraService.stop();
    baixaLembreteService_1.baixaLembreteService.stop();
    repasseLembreteService_1.repasseLembreteService.stop();
    securityLogCleanupService_1.securityLogCleanupService.stop();
    securityAlertHistoricoService_1.securityAlertHistoricoService.stop();
    process.exit(0);
});
//# sourceMappingURL=index.js.map