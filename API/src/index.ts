// Import necessary modules and types
import express, { Router } from 'express';
import cors from 'cors'; // Import the cors package
import multer from 'multer'; // Import multer for error handling
import cookieParser from 'cookie-parser'; // Import cookie parser

// Import user management controllers
import {
    createUsuario,
    getUsuarios,
    getUsuarioById,
    getUsuarioByUsernameSlug,
    // CEP functions not yet implemented - commented out
    // addCep,
    // getCep,
    // getMyCeps,
    followUsuario,
    unfollowUsuario,
    blockUsuario,
    unblockUsuario,
    muteUsuario,
    unmuteUsuario
} from './controllers/usuarios.controllers';

// Import authentication controllers
import { register, login, logout, logoutAll, getCurrentUser, getUserProfile, verifyEmail, changePassword, requestPasswordReset, resetPassword, deleteMyAccount, setup2FA, verifySetup2FA, verifyLogin2FA, disable2FA, regenerateBackupCodes, get2FAStatus, trustDevice, getSecurityInfo, revokeSession } from './controllers/auth.controllers';

// Import post controllers
import { createPost, getPosts, getPostById, updatePost, deletePost, getPostApprovalStatus } from './controllers/posts.controllers';

// Import post temporal controllers
import { 
    addPostNome, 
    addPostDescricao, 
    addPostPreco, 
    addPostImagem, 
    removePostImagem,
    getPostImagens 
} from './controllers/postTemporal.controllers';

// Import image controllers
import { createImagem, deleteImagem, upload, getImagensByUserId } from './controllers/imagens.controllers';

// Import cooperativa controllers - DISABLED (table removed)
// import { createCooperativa, getCooperativaById, updateCooperativa } from './controllers/cooperativa.controllers';

// Import validation middleware
import Joi from 'joi';
import { 
    validateBody, 
    validateParams, 
    sanitizeBody,
    usuarioSchema,
    usuarioUpdateSchema,
    loginSchema,
    registerSchema,
    changePasswordSchema,
    passwordResetRequestSchema,
    passwordResetSchema,
    postSchema,
    postUpdateSchema,
    // cooperativaSchema, // DISABLED - table removed
    // cooperativaUpdateSchema, // DISABLED - table removed
    idSchema,
    postIdSchema,
    usernameSlugSchema,
    createIPRateLimiter,
    createUserRateLimiter,
    createHybridRateLimiter
} from './middleware/validation';
// Import session authentication middleware
import { authenticateSession, optionalAuth } from './middleware/sessionAuth';

// Import admin authorization middleware
import { requireAdmin } from './middleware/adminAuth';


// Import session cleanup service
import { sessionCleanupService } from './services/sessionCleanupService';
import { passwordResetTokenCleanupService } from './services/passwordResetTokenCleanupService';
require('dotenv').config({path:__dirname+'/./../../.env'})

// Create an Express application
export const app = express();

// Custom CORS configuration with support for private network development access.
// Problem: Mobile devices on the same LAN often access the frontend via a different 192.168.x.x host
// or the host machine changes IP. Hard-coding a single LAN IP breaks connectivity producing a fetch error
// that the frontend maps to "Erro de conexão com o servidor".
// Solution: Allow common private network ranges in development while keeping production strict.
// Track recent CORS decisions for debugging
const recentCorsDecisions: Array<{ origin: string | undefined; allowed: boolean; reason: string; time: string; }> = [];
function recordCors(origin: string | undefined, allowed: boolean, reason: string) {
    recentCorsDecisions.unshift({ origin, allowed, reason, time: new Date().toISOString() });
    if (recentCorsDecisions.length > 50) recentCorsDecisions.pop();
}

const corsOptions = {
    origin: function (origin: string | undefined, callback: (err: Error | null, allow?: boolean) => void) {
        const isProd = process.env.NODE_ENV === 'production';
    const permissive = !isProd && ((process.env.PERMISSIVE_DEV_CORS || '').toLowerCase() === 'true' || (process.env.DEBUG_FORCE_PERMISSIVE || '').toLowerCase() === 'true');

        if (permissive) {
            recordCors(origin, true, 'PERMISSIVE_DEV_CORS');
            return callback(null, true);
        }

        // Allow requests with no origin (native apps, curl)
        if (!origin) {
            recordCors(origin, true, 'no-origin');
            return callback(null, true);
        }

        const PROD_ORIGINS = [
            'https://esquerdacompra.com',
            'https://www.esquerdacompra.com',
            'https://esquerdacompra.com.br',
            'https://www.esquerdacompra.com.br'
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
    methods: 'GET,POST,DELETE,PUT,OPTIONS',
    allowedHeaders: 'Content-Type,Authorization,X-Requested-With,Accept',
    credentials: true
};

console.log("Configurações do CORS:")
console.log(corsOptions)

console.log("process.env")
console.log(process.env)


// Create a Router instance for handling task-related routes
const taskRouter = Router();

// Use the custom CORS options
app.use(cors(corsOptions));

// Optional HTTP debug logging (enable with DEBUG_HTTP=true)
if ((process.env.DEBUG_HTTP || '').toLowerCase() === 'true') {
    app.use((req, res, next) => {
        const start = Date.now();
        const origin = req.headers.origin;
        console.log(`[HTTP-REQ] ${req.method} ${req.originalUrl} origin=${origin}`);
        res.on('finish', () => {
            console.log(`[HTTP-RES] ${req.method} ${req.originalUrl} status=${res.statusCode} dur=${Date.now()-start}ms origin=${origin}`);
        });
        next();
    });
}

// Security headers middleware
app.use((req, res, next) => {
    // Remove server information
    res.removeHeader('X-Powered-By');
    
    // Security headers
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('X-XSS-Protection', '1; mode=block');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'geolocation=(), microphone=(), camera=()');
    
    // Strict-Transport-Security (HSTS) - Force HTTPS in production
    const isProd = process.env.NODE_ENV === 'production';
    if (isProd) {
        res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains; preload');
    }
    
    // Content Security Policy (adjust as needed for your frontend)
    // Allow broader connect-src in development so that a mobile device accessing the frontend via a LAN IP
    // can still reach the API (which may be the same host:3000). In production keep it strict (self + primary domains).
    const connectSrc = isProd
        ? "'self' https://feirinhadaesquina.com.br https://www.feirinhadaesquina.com.br"
        : "*"; // In development allow any connect target to simplify LAN/mobile testing
    res.setHeader('Content-Security-Policy', `default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: https:; connect-src ${connectSrc}; frame-ancestors 'none';`);
    
    next();
});

// In development, disable HTTP caching to avoid 304/empty bodies during iteration
if ((process.env.NODE_ENV || '').toLowerCase() !== 'production' && ((process.env.DISABLE_HTTP_CACHE || 'true').toLowerCase() === 'true')) {
    // Disable ETag generation
    app.set('etag', false);
    // Prevent browsers/proxies from caching API responses
    app.use((req, res, next) => {
        res.setHeader('Cache-Control', 'no-store');
        next();
    });
}

// Configure middleware for parsing JSON and URL-encoded data
app.use(express.json({ 
    limit: '10mb',
    verify: (req, res, buf) => {
        // Skip verification for preflight or empty bodies
        if (req.method === 'OPTIONS' || !buf || buf.length === 0) return;
        try {
            JSON.parse(buf.toString());
        } catch (e) {
            throw new Error('Invalid JSON');
        }
    }
}));
app.use(express.urlencoded({ 
    extended: false, 
    limit: '10mb',
    parameterLimit: 100 // Limit number of parameters
}));
app.use(express.static('public'))

// Add cookie parser middleware
app.use(cookieParser());

// Create rate limiters for different endpoints
// Apply global sanitization middleware
app.use(sanitizeBody);

// Create rate limiters for different endpoints
// IP-based limiters for public/unauthenticated endpoints (prevent brute force, account enumeration)
const registerLimiter = createIPRateLimiter(15 * 60 * 1000, 5, 'Máximo 5 registros por IP a cada 15 minutos');
const loginLimiter = createIPRateLimiter(15 * 60 * 1000, 10, 'Máximo 10 tentativas de login por IP a cada 15 minutos');
const passwordResetRequestLimiter = createIPRateLimiter(60 * 60 * 1000, 3, 'Máximo 3 solicitações de reset por IP a cada hora');
const cepLimiter = createIPRateLimiter(60 * 1000, 20, 'Máximo 20 consultas de CEP por IP por minuto');

// User-based limiters for authenticated endpoints (fair per-user limits)
const createUserLimiter = createUserRateLimiter(15 * 60 * 1000, 5, 'Máximo 5 usuários criados por conta a cada 15 minutos');
const createPostLimiter = createUserRateLimiter(60 * 1000, 10, 'Máximo 10 posts criados por minuto');
// DISABLED - Cooperativa table removed
// const createCooperativaLimiter = createUserRateLimiter(60 * 60 * 1000, 5, 'Máximo 5 cooperativas criadas por hora');
const uploadImageLimiter = createUserRateLimiter(60 * 1000, 20, 'Máximo 20 uploads de imagem por minuto');
const passwordChangeLimiter = createUserRateLimiter(60 * 60 * 1000, 3, 'Máximo 3 mudanças de senha por hora');

// Social interaction limiters (prevent spam and harassment)
const followLimiter = createUserRateLimiter(60 * 1000, 20, 'Máximo 20 ações de follow por minuto');
const blockLimiter = createUserRateLimiter(60 * 1000, 10, 'Máximo 10 ações de bloqueio por minuto');
const muteLimiter = createUserRateLimiter(60 * 1000, 10, 'Máximo 10 ações de mute por minuto');

// Content management limiters
const updatePostLimiter = createUserRateLimiter(60 * 1000, 15, 'Máximo 15 atualizações de posts por minuto');
const deletePostLimiter = createUserRateLimiter(60 * 1000, 10, 'Máximo 10 exclusões de posts por minuto');
const deleteImageLimiter = createUserRateLimiter(60 * 1000, 20, 'Máximo 20 exclusões de imagens por minuto');

// Post temporal attribute limiters
const addPostNomeLimiter = createUserRateLimiter(60 * 1000, 15, 'Máximo 15 atualizações de nome por minuto');
const addPostDescricaoLimiter = createUserRateLimiter(60 * 1000, 15, 'Máximo 15 atualizações de descrição por minuto');
const addPostPrecoLimiter = createUserRateLimiter(60 * 1000, 15, 'Máximo 15 atualizações de preço por minuto');
const addPostImagemLimiter = createUserRateLimiter(60 * 1000, 20, 'Máximo 20 vínculos de imagem por minuto');
const removePostImagemLimiter = createUserRateLimiter(60 * 1000, 15, 'Máximo 15 remoções de imagem por minuto');

// Account management limiters
const logoutLimiter = createUserRateLimiter(60 * 1000, 10, 'Máximo 10 logouts por minuto');
const logoutAllLimiter = createUserRateLimiter(5 * 60 * 1000, 3, 'Máximo 3 logouts de todas as sessões a cada 5 minutos');
const revokeSessionLimiter = createUserRateLimiter(60 * 1000, 10, 'Máximo 10 revogações de sessão por minuto');

// Hybrid limiters for sensitive operations (both IP and user limits)
const deleteAccountLimiter = createHybridRateLimiter(60 * 60 * 1000, 2, 5, 'Máximo 2 tentativas de exclusão de conta por usuário a cada hora', 'Máximo 5 tentativas de exclusão de conta por IP a cada hora');
const setup2FALimiter = createHybridRateLimiter(60 * 60 * 1000, 5, 10, 'Máximo 5 configurações de 2FA por usuário a cada hora', 'Máximo 10 configurações de 2FA por IP a cada hora');
const verify2FASetupLimiter = createHybridRateLimiter(60 * 60 * 1000, 10, 20, 'Máximo 10 verificações de 2FA por usuário a cada hora', 'Máximo 20 verificações de 2FA por IP a cada hora');
const disable2FALimiter = createHybridRateLimiter(60 * 60 * 1000, 3, 10, 'Máximo 3 desativações de 2FA por usuário a cada hora', 'Máximo 10 desativações de 2FA por IP a cada hora');
const regenerateBackupCodesLimiter = createHybridRateLimiter(60 * 60 * 1000, 3, 10, 'Máximo 3 regenerações de códigos de backup por usuário a cada hora', 'Máximo 10 regenerações por IP a cada hora');
const trustDeviceLimiter = createHybridRateLimiter(60 * 60 * 1000, 5, 15, 'Máximo 5 dispositivos confiáveis por usuário a cada hora', 'Máximo 15 dispositivos confiáveis por IP a cada hora');

// User registration (public endpoint)
taskRouter.post('/register', 
    registerLimiter,
    validateBody(registerSchema),
    register
);

// Authentication routes (no authentication required)
taskRouter.post('/auth/login', 
    loginLimiter,
    validateBody(loginSchema),
    login
);
// Email verification
taskRouter.get('/auth/verify-email', verifyEmail);

// Password reset (public endpoint)
taskRouter.post('/auth/reset-password-request',
    passwordResetRequestLimiter,
    validateBody(passwordResetRequestSchema),
    requestPasswordReset
);
taskRouter.post('/auth/reset-password',
    validateBody(passwordResetSchema),
    resetPassword
);

// Protected authentication routes (authentication required)
taskRouter.post('/auth/logout', 
    authenticateSession,
    logoutLimiter,
    logout
);
taskRouter.post('/auth/logout-all', 
    authenticateSession,
    logoutAllLimiter,
    logoutAll
);
taskRouter.get('/auth/me', 
    authenticateSession,
    getCurrentUser
);
taskRouter.get('/auth/profile',
    authenticateSession,
    getUserProfile
);
taskRouter.put('/auth/change-password',
    authenticateSession,
    passwordChangeLimiter,
    validateBody(changePasswordSchema),
    changePassword
);
taskRouter.delete('/auth/me',
    authenticateSession,
    deleteAccountLimiter,
    deleteMyAccount
);

// Two-Factor Authentication routes

// Setup 2FA (requires authentication)
taskRouter.post('/auth/2fa/setup',
    authenticateSession,
    setup2FALimiter,
    setup2FA
);

// Verify setup token and enable 2FA (requires authentication)
taskRouter.post('/auth/2fa/verify-setup',
    authenticateSession,
    verify2FASetupLimiter,
    verifySetup2FA
);

// Verify 2FA during login (no authentication required - called after password verification)
taskRouter.post('/auth/2fa/verify-login',
    loginLimiter,
    verifyLogin2FA
);

// Disable 2FA (requires authentication and password)
taskRouter.post('/auth/2fa/disable',
    authenticateSession,
    disable2FALimiter,
    disable2FA
);

// Regenerate backup codes (requires authentication)
taskRouter.post('/auth/2fa/regenerate-backup-codes',
    authenticateSession,
    regenerateBackupCodesLimiter,
    regenerateBackupCodes
);

// Get 2FA status (requires authentication)
taskRouter.get('/auth/2fa/status',
    authenticateSession,
    get2FAStatus
);

// ADAPTIVE IP BINDING: Trust current device (requires authentication)
taskRouter.post('/auth/trust-device',
    authenticateSession,
    trustDeviceLimiter,
    trustDevice
);

// ADAPTIVE IP BINDING: Get security info for user's sessions (requires authentication)
taskRouter.get('/auth/security-info',
    authenticateSession,
    getSecurityInfo
);

// ADAPTIVE IP BINDING: Revoke a specific session (requires authentication)
taskRouter.delete('/auth/sessions/:sessionId',
    authenticateSession,
    revokeSessionLimiter,
    revokeSession
);

// User routes

// Define routes for task operations using the taskRouter with validation
taskRouter.post('/usuarios', 
    createUserLimiter,
    validateBody(usuarioSchema), 
    createUsuario
);
taskRouter.get('/usuarios', 
    authenticateSession,
    getUsuarios
);
taskRouter.post('/usuarios/:id/follow',
    authenticateSession,
    followLimiter,
    validateParams(idSchema),
    followUsuario
);
taskRouter.delete('/usuarios/:id/follow',
    authenticateSession,
    followLimiter,
    validateParams(idSchema),
    unfollowUsuario
);
taskRouter.post('/usuarios/:id/block',
    authenticateSession,
    blockLimiter,
    validateParams(idSchema),
    blockUsuario
);
taskRouter.delete('/usuarios/:id/block',
    authenticateSession,
    blockLimiter,
    validateParams(idSchema),
    unblockUsuario
);
taskRouter.post('/usuarios/:id/mute',
    authenticateSession,
    muteLimiter,
    validateParams(idSchema),
    muteUsuario
);
taskRouter.delete('/usuarios/:id/mute',
    authenticateSession,
    muteLimiter,
    validateParams(idSchema),
    unmuteUsuario
);

// Post routes
taskRouter.post('/posts',
    authenticateSession,
    createPostLimiter,
    validateBody(postSchema),
    createPost
);
taskRouter.get('/posts', getPosts);
taskRouter.get('/posts/:postId',
    validateParams(postIdSchema),
    getPostById
);
taskRouter.put('/posts/:postId',
    authenticateSession,
    updatePostLimiter,
    validateParams(postIdSchema),
    validateBody(postUpdateSchema),
    updatePost
);

taskRouter.delete('/posts/:postId',
    authenticateSession,
    deletePostLimiter,
    validateParams(postIdSchema),
    deletePost
);

// Post approval status route (requires authentication)
taskRouter.get('/posts/:postId/approval-status',
    authenticateSession,
    validateParams(postIdSchema),
    getPostApprovalStatus
);

// Post temporal attribute routes
taskRouter.post('/posts/:postId/nome',
    authenticateSession,
    addPostNomeLimiter,
    validateParams(postIdSchema),
    addPostNome
);

taskRouter.post('/posts/:postId/descricao',
    authenticateSession,
    addPostDescricaoLimiter,
    validateParams(postIdSchema),
    addPostDescricao
);

taskRouter.post('/posts/:postId/preco',
    authenticateSession,
    addPostPrecoLimiter,
    validateParams(postIdSchema),
    addPostPreco
);

taskRouter.post('/posts/:postId/imagem',
    authenticateSession,
    addPostImagemLimiter,
    validateParams(postIdSchema),
    addPostImagem
);

taskRouter.delete('/posts/:postId/imagem/:imagemId',
    authenticateSession,
    removePostImagemLimiter,
    removePostImagem
);

taskRouter.get('/posts/:postId/imagens',
    validateParams(postIdSchema),
    getPostImagens
);

// Legacy route retained but now requires auth and same-user check

taskRouter.post('/imagens', 
    authenticateSession,
    uploadImageLimiter,
    upload.single('file'), 
    createImagem
);
taskRouter.get('/imagens/user/:userId',
    validateParams(idSchema),
    getImagensByUserId
);
taskRouter.delete('/imagens/:id',
    authenticateSession,
    deleteImageLimiter,
    validateParams(idSchema),
    deleteImagem
);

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

/* DISABLED - Cooperativa table removed
// Cooperativa routes
taskRouter.post('/cooperativas',
    authenticateSession,
    requireAdmin,
    createCooperativaLimiter,
    upload.single('cooperativa_imagem'),
    validateBody(cooperativaSchema),
    createCooperativa
);

taskRouter.get('/cooperativas/:id',
    validateParams(idSchema),
    getCooperativaById
);

taskRouter.put('/cooperativas/:id',
    authenticateSession,
    validateParams(idSchema),
    upload.single('cooperativa_imagem'),
    validateBody(cooperativaUpdateSchema),
    updateCooperativa
);
*/

// Error handling middleware for multer
app.use((error: any, req: any, res: any, next: any) => {
    if (error instanceof multer.MulterError) {
        if (error.code === 'LIMIT_FILE_SIZE') {
            return res.status(400).json({
                code: 400,
                message: 'Arquivo muito grande! Tamanho máximo permitido: 3MB',
                error: 'Arquivo muito grande! Tamanho máximo: 3MB'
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

// Use the taskRouter for paths starting with '/api'
app.use(taskRouter);

// Explicit manual preflight handler (some 500s were occurring before CORS could answer)
app.options('*', (req, res) => {
    res.status(204)
        .set({
            'Access-Control-Allow-Origin': req.headers.origin || '*',
            'Access-Control-Allow-Credentials': 'true',
            'Access-Control-Allow-Methods': 'GET,POST,DELETE,PUT,OPTIONS',
            'Access-Control-Allow-Headers': 'Content-Type,Authorization,X-Requested-With,Accept'
        })
        .end();
});

// Health & CORS debug endpoints
app.get('/health', (req, res) => {
    res.status(200).json({
        status: 'ok',
        time: new Date().toISOString(),
        nodeEnv: process.env.NODE_ENV,
        permissive: (process.env.PERMISSIVE_DEV_CORS || '').toLowerCase() === 'true'
    });
});

// Simple connectivity ping (text/plain) to distinguish network vs JSON routing issues
app.get('/ping', (req, res) => {
    res.setHeader('Content-Type', 'text/plain');
    res.status(200).send('pong');
});

// Debug endpoints - ONLY available in development
if (process.env.NODE_ENV !== 'production') {
    app.get('/__debug/cors', (req, res) => {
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
    app.all('/__debug/echo', (req, res) => {
        res.status(200).json({
            method: req.method,
            url: req.originalUrl,
            time: new Date().toISOString(),
            originHeader: req.headers.origin,
            hostHeader: req.headers.host,
            ip: req.ip,
            ips: (req as any).ips,
            headers: req.headers,
            body: req.body,
            query: req.query
        });
    });
}

// JSON 404 fallback
// Generic error handler (after routes, before 404) to ensure CORS headers are still applied upstream
// eslint-disable-next-line @typescript-eslint/no-unused-vars
app.use((err: any, req: express.Request, res: express.Response, next: express.NextFunction) => {
    if (res.headersSent) return next(err);
    // Ensure CORS headers present on errors so browser doesn't treat as network failure
    const origin = req.headers.origin;
    if (origin && !res.get('Access-Control-Allow-Origin')) {
        res.set('Access-Control-Allow-Origin', origin);
        res.set('Vary', 'Origin');
    }
    if (!res.get('Access-Control-Allow-Credentials')) {
        res.set('Access-Control-Allow-Credentials', 'true');
    }
    if (!res.get('Access-Control-Allow-Headers')) {
        res.set('Access-Control-Allow-Headers', 'Content-Type,Authorization,X-Requested-With,Accept');
    }
    if (!res.get('Access-Control-Allow-Methods')) {
        res.set('Access-Control-Allow-Methods', 'GET,POST,DELETE,PUT,OPTIONS');
    }
    const status = err.status && Number.isInteger(err.status) ? err.status : 500;
    const payload: any = { code: status, message: status === 500 ? 'Erro interno do servidor' : err.message };
    if (status !== 500) payload.error = err.message;
    res.status(status).json(payload);
});

app.use((req, res) => {
    res.status(404).json({ code: 404, message: 'Rota não encontrada', path: req.originalUrl });
});

// Set up the Express application to listen on configured port (only in non-test environment)
if (process.env.NODE_ENV !== 'test') {
  const PORT = process.env.PORT ? parseInt(process.env.PORT) : 3000;
  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server is running on port ${PORT}`);
    
    // Start session cleanup service (cleanup expired sessions every hour)
    const cleanupInterval = parseInt(process.env.SESSION_CLEANUP_INTERVAL_MS || '3600000', 10);
    sessionCleanupService.startCleanup(cleanupInterval);
    
    // Start password reset token cleanup service (cleanup expired tokens every hour)
    passwordResetTokenCleanupService.start(); // Default: 1 hour
  });
}

// Graceful shutdown
process.on('SIGTERM', () => {
  console.log('SIGTERM received, shutting down gracefully...');
  sessionCleanupService.stopCleanup();
  passwordResetTokenCleanupService.stop();
  process.exit(0);
});

process.on('SIGINT', () => {
  console.log('SIGINT received, shutting down gracefully...');
  sessionCleanupService.stopCleanup();
  passwordResetTokenCleanupService.stop();
  process.exit(0);
});