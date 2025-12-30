// tests/test-app.ts
// Simplified app setup for testing without starting servers or background processes
import express from 'express';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import helmet from 'helmet';
import Joi from 'joi';

// Import user management controllers
import {
    createUsuario,
    getUsuarios,
    getUsuarioById,
    addCep,
    getCep,
    getMyCeps,
    followUsuario,
    unfollowUsuario,
    blockUsuario,
    unblockUsuario,
    muteUsuario,
    unmuteUsuario
} from '../src/controllers/usuarios.controllers';

// Import authentication controllers
import { 
    register, login, logout, logoutAll, getCurrentUser, getUserProfile,
    verifyEmail, changePassword, requestPasswordReset, resetPassword, deleteMyAccount,
    setup2FA, verifySetup2FA, verifyLogin2FA, disable2FA, regenerateBackupCodes, get2FAStatus,
    trustDevice, getSecurityInfo, revokeSession
} from '../src/controllers/auth.controllers';

// Import post controllers
import { 
    createPost, getPosts, getMyPosts, getPostById, updatePost, deletePost, getPostApprovalStatus 
} from '../src/controllers/posts.controllers';

// Import post temporal controllers
import {
    addPostNome,
    addPostDescricao,
    addPostPreco,
    addPostImagem,
    removePostImagem,
    getPostImagens
} from '../src/controllers/postTemporal.controllers';

// Import image controllers
import { 
    createImagem, deleteImagem, upload, getImagensByUserId 
} from '../src/controllers/imagens.controllers';

// Import cooperativa controllers
import {
    createCooperativa,
    getCooperativaById,
    updateCooperativa
} from '../src/controllers/cooperativa.controllers';

// Import validation middleware
import { 
    validateBody, validateParams, sanitizeBody,
    usuarioSchema, usuarioUpdateSchema, loginSchema, registerSchema,
    changePasswordSchema, passwordResetRequestSchema, passwordResetSchema,
    postSchema, postUpdateSchema, idSchema, postIdSchema, userIdSchema,
    cooperativaSchema,
    cooperativaUpdateSchema,
    createIPRateLimiter,
    createUserRateLimiter
} from '../src/middleware/validation';
import { authenticateSession, optionalAuth } from '../src/middleware/sessionAuth';
import { requireAdmin } from '../src/middleware/adminAuth';
// import { requireProductOwnership, listMyProdutosHandler, requireProductOwnershipFromBody } from '../src/middleware/ownership';

// Create Express app for testing
export const app = express();

// Security headers middleware
app.use(helmet({
    contentSecurityPolicy: {
        directives: {
            defaultSrc: ["'self'"],
            frameAncestors: ["'none'"]
        }
    },
    hsts: process.env.NODE_ENV === 'production' ? {
        maxAge: 31536000,
        includeSubDomains: true,
        preload: true
    } : false
}));

// Additional security headers
app.use((req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('X-XSS-Protection', '1; mode=block');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
});

// Basic middleware
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(cookieParser());

// Simple CORS for tests
app.use(cors({
    origin: '*',
    credentials: true
}));

// Create rate limiters for testing (matching production limits)
// IP-based limiters for public/unauthenticated endpoints
const registerLimiter = createIPRateLimiter(15 * 60 * 1000, 5, 'Máximo 5 registros por IP a cada 15 minutos');
const loginLimiter = createIPRateLimiter(15 * 60 * 1000, 10, 'Máximo 10 tentativas de login por IP a cada 15 minutos');
const passwordResetRequestLimiter = createIPRateLimiter(60 * 60 * 1000, 3, 'Máximo 3 solicitações de reset por IP a cada hora');
const cepLimiter = createIPRateLimiter(60 * 1000, 20, 'Máximo 20 consultas de CEP por minuto');

// User-based limiters for authenticated endpoints
const createPostLimiter = createUserRateLimiter(60 * 1000, 10, 'Máximo 10 posts criados por minuto');
const followLimiter = createUserRateLimiter(60 * 1000, 20, 'Máximo 20 ações de follow por minuto');
const createCooperativaLimiter = createUserRateLimiter(60 * 60 * 1000, 5, 'Máximo 5 cooperativas criadas por hora');

// User routes
app.post('/register', registerLimiter, validateBody(registerSchema), sanitizeBody, register);
app.post('/usuarios', validateBody(usuarioSchema), sanitizeBody, createUsuario);
app.get('/usuarios', getUsuarios);
app.get('/usuarios/:id', validateParams(idSchema), getUsuarioById);
app.post('/usuarios/:id/follow', authenticateSession, followLimiter, validateParams(idSchema), followUsuario);
app.delete('/usuarios/:id/follow', authenticateSession, followLimiter, validateParams(idSchema), unfollowUsuario);
app.post('/usuarios/:id/block', authenticateSession, validateParams(idSchema), blockUsuario);
app.delete('/usuarios/:id/block', authenticateSession, validateParams(idSchema), unblockUsuario);
app.post('/usuarios/:id/mute', authenticateSession, validateParams(idSchema), muteUsuario);
app.delete('/usuarios/:id/mute', authenticateSession, validateParams(idSchema), unmuteUsuario);
// NOTE: PUT /usuarios/:id and DELETE /usuarios/:id removed - use /auth/me endpoints instead

// Auth routes
app.post('/auth/login', loginLimiter, validateBody(loginSchema), sanitizeBody, login);
app.post('/auth/logout', authenticateSession, logout);
// Email verification (public)
app.get('/auth/verify-email', verifyEmail);
app.post('/auth/logout-all', authenticateSession, logoutAll);
app.get('/auth/me', authenticateSession, getCurrentUser);
app.get('/auth/profile', authenticateSession, getUserProfile);
app.put('/auth/change-password', authenticateSession, validateBody(changePasswordSchema), sanitizeBody, changePassword);
app.post('/auth/reset-password-request', passwordResetRequestLimiter, validateBody(passwordResetRequestSchema), sanitizeBody, requestPasswordReset);
app.post('/auth/reset-password', validateBody(passwordResetSchema), sanitizeBody, resetPassword);
app.delete('/auth/me', authenticateSession, deleteMyAccount);

// Two-Factor Authentication routes
app.post('/auth/2fa/setup', authenticateSession, setup2FA);
app.post('/auth/2fa/verify-setup', authenticateSession, verifySetup2FA);
app.post('/auth/2fa/verify-login', verifyLogin2FA);
app.post('/auth/2fa/disable', authenticateSession, disable2FA);
app.post('/auth/2fa/regenerate-backup-codes', authenticateSession, regenerateBackupCodes);
app.get('/auth/2fa/status', authenticateSession, get2FAStatus);

// Adaptive IP Binding routes
app.post('/auth/trust-device', authenticateSession, trustDevice);
app.get('/auth/security-info', authenticateSession, getSecurityInfo);
app.delete('/auth/sessions/:sessionId', authenticateSession, revokeSession);

// Post routes (replaces product routes)
app.post('/posts', authenticateSession, createPostLimiter, validateBody(postSchema), sanitizeBody, createPost);
app.get('/posts', getPosts); // Public marketplace - all posts
app.get('/me/posts', authenticateSession, getMyPosts); // User's own posts
app.get('/posts/:postId', validateParams(postIdSchema), getPostById);
app.put('/posts/:postId', authenticateSession, validateParams(postIdSchema), validateBody(postUpdateSchema), sanitizeBody, updatePost);
app.delete('/posts/:postId', authenticateSession, validateParams(postIdSchema), deletePost);

// Post approval status route
app.get('/posts/:postId/approval-status', authenticateSession, validateParams(postIdSchema), getPostApprovalStatus);

// Post temporal attribute routes
app.post('/posts/:postId/nome', authenticateSession, validateParams(postIdSchema), addPostNome);
app.post('/posts/:postId/descricao', authenticateSession, validateParams(postIdSchema), addPostDescricao);
app.post('/posts/:postId/preco', authenticateSession, validateParams(postIdSchema), addPostPreco);
app.post('/posts/:postId/imagem', authenticateSession, validateParams(postIdSchema), addPostImagem);
app.delete('/posts/:postId/imagem/:imagemId', authenticateSession, removePostImagem);
app.get('/posts/:postId/imagens', validateParams(postIdSchema), getPostImagens);

// Image routes (secured for ownership tests)
// Authentication required but no product ownership check (images are now user-based)
app.post('/imagens', authenticateSession, upload.single('imagem'), createImagem);
app.get('/imagens/user/:userId', validateParams(userIdSchema), getImagensByUserId);
app.delete('/imagens/:id', validateParams(idSchema), deleteImagem);

// CEP routes
const cepBodySchema = Joi.object({
    cep: Joi.string()
        .length(8)
        .pattern(/^[0-9]{8}$/)
        .required()
        .messages({
            'string.length': 'CEP deve conter exatamente 8 dígitos',
            'string.pattern.base': 'CEP deve conter apenas números',
            'any.required': 'CEP é obrigatório'
        })
});

const cepParamSchema = Joi.object({
    cep: Joi.string()
        .length(8)
        .pattern(/^[0-9]{8}$/)
        .required()
        .messages({
            'string.length': 'CEP deve conter exatamente 8 dígitos',
            'string.pattern.base': 'CEP deve conter apenas números',
            'any.required': 'CEP é obrigatório'
        })
});

app.post('/cep', authenticateSession, cepLimiter, validateBody(cepBodySchema), addCep);
app.get('/cep/:cep', validateParams(cepParamSchema), getCep);
app.get('/me/ceps', authenticateSession, getMyCeps);

// Cooperativa routes
app.post('/cooperativas', 
    authenticateSession, 
    requireAdmin, 
    createCooperativaLimiter, 
    upload.single('cooperativa_imagem'),
    validateBody(cooperativaSchema), 
    createCooperativa
);
app.get('/cooperativas/:id', validateParams(idSchema), getCooperativaById);
app.put('/cooperativas/:id',
    authenticateSession,
    validateParams(idSchema),
    upload.single('cooperativa_imagem'),
    validateBody(cooperativaUpdateSchema),
    updateCooperativa
);

// Error handling middleware
app.use((err: any, req: express.Request, res: express.Response, next: express.NextFunction) => {
    console.error('Test app error:', err);
    res.status(500).json({ error: 'Internal server error during testing' });
});

// 404 handler
app.use((req: express.Request, res: express.Response) => {
    res.status(404).json({ error: 'Endpoint not found' });
});

export default app;
