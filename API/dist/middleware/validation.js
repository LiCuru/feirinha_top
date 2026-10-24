"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.globalRateLimiter = exports.createRateLimiter = exports.createHybridRateLimiter = exports.createUserRateLimiter = exports.createIPRateLimiter = exports.isRateLimitingDisabled = exports.sanitizeBody = exports.validateParams = exports.validateBody = exports.registerSchema = exports.googleLoginSchema = exports.passwordResetTokenSchema = exports.passwordResetSchema = exports.passwordResetRequestSchema = exports.forceChangePasswordSchema = exports.changePasswordSchema = exports.loginSchema = exports.usernameSlugSchema = exports.vitrineVisitaBody = exports.postIdSchema = exports.userIdSchema = exports.uuidSchema = exports.idSchema = exports.usuarioUpdateSchema = exports.usuarioSchema = exports.sanitizePhoneE164 = exports.PHONE_E164_REGEX = exports.sanitizeNumeric = exports.sanitizeEmail = exports.validateImageFile = exports.imageUploadSchema = exports.sanitizePrice = exports.sanitizeSlug = exports.sanitizePostName = exports.sanitizeName = exports.sanitizeString = exports.sanitizeText = void 0;
const joi_1 = __importDefault(require("joi"));
const validator_1 = __importDefault(require("validator"));
const getClientIP_1 = require("../utils/getClientIP");
// Simple HTML sanitization function (without DOMPurify for server-side simplicity)
const sanitizeHtml = (input) => {
    // Loop until stable: a single pass is defeatable by NESTING, e.g.
    // "javascriptjavascript::" → after removing the inner "javascript:" a fresh
    // "javascript:" is left behind. Repeating until nothing else is removed
    // closes that bypass (also for nested tags like "<scr<script>ipt>").
    let out = input;
    let prev;
    do {
        prev = out;
        out = out
            .replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, '') // <script>…</script>
            .replace(/<[^>]*>/g, '') // any remaining HTML tag
            .replace(/(?:javascript|vbscript)\s*:/gi, '') // dangerous URL schemes (js/vbs)
            .replace(/on\w+\s*=/gi, ''); // inline event handlers (onerror=, onclick=)
    } while (out !== prev);
    return out;
};
/**
 * URL fields (website, social_profile, video_url) keep `:` in their whitelist,
 * so they can still carry a scheme. Only http/https are safe to later render as
 * an href. Anything else with a scheme (javascript:, data:, vbscript:, file:,
 * mailto: typed by mistake…) is neutralised to '' — these are optional fields.
 * A value with NO scheme (a bare handle "@fulano" or bare domain "site.com/x")
 * is left intact: linkSocial() adds https:// to domains and shows handles as
 * plain text. This is the scheme-level check the character whitelist can't do.
 */
const NEUTRALISE_NON_HTTP_URL = (value) => {
    const m = value.match(/^\s*([a-z][a-z0-9+.\-]*):/i);
    if (m && !/^https?$/i.test(m[1]))
        return '';
    return value;
};
// Character patterns for different text types (characters to REMOVE)
const TEXT_PATTERNS = {
    // Names: only letters, spaces, apostrophes, hyphens
    name: /[^a-zA-ZÀ-ÿŀ-ſƀ-ɏ\s'-]/g,
    // General text (títulos, notas, nomes de produto/atividade/planta): letras,
    // números e a pontuação que aparece em texto de venda de verdade —
    // "Geleia 500g", "Feira 12/08, R$ 5,50", "3 un. + frete", "50% off".
    // XSS não depende desta lista: sanitizeHtml() já tirou tags, `javascript:`
    // e `on*=` antes, e o Vue escapa na saída. `<` e `>` continuam fora.
    general: /[^a-zA-ZÀ-ÿŀ-ſƀ-ɏ0-9\s'"\-.()&,;:!?$%/+*#@ºª°\u2013\u2014]/g,
    // Description: same set as general (longer free text).
    description: /[^a-zA-ZÀ-ÿŀ-ſƀ-ɏ0-9\s'"\-.()&,;:!?$%/+*#@ºª°\u2013\u2014]/g,
    // URLs: keep the RFC-3986 URL character set so links survive intact (the
    // 'general' whitelist would strip `:/?=&` and corrupt every URL). Still safe
    // because sanitizeHtml() above already removes tags, `javascript:` and
    // `on*=` handlers before this whitelist runs.
    url: /[^A-Za-z0-9\-._~:/?#[\]@!$&'()*+,;=%]/g,
    // Closed-vocabulary / enum values (visibility, vote, tipo_conhecimento…):
    // letters, digits, underscore and hyphen. Preserves the `_` in values like
    // `super_public` / `experiencia_pessoal` that 'general' would corrupt, while
    // still stripping anything unexpected so Joi.valid() does the final check.
    identifier: /[^A-Za-z0-9_-]/g,
    // Clock times ('HH:MM'): digits and the colon separator only. The 'general'
    // whitelist drops `:` (it falls outside the `'-.` range), turning '08:00'
    // into '0800' and failing the HH:MM Joi pattern downstream.
    time: /[^0-9:]/g
};
/**
 * Unified text sanitization function
 * - Removes HTML/XSS attacks
 * - Applies character whitelist based on text type
 * - Trims whitespace
 *
 * @param input - The string to sanitize
 * @param type - The type of text ('general' | 'name' | 'description')
 * @returns Sanitized string
 */
const sanitizeText = (input, type = 'general') => {
    if (typeof input !== 'string')
        return '';
    // Step 0 (url only): judge the scheme on the RAW value, before sanitizeHtml
    // strips "javascript:" and leaves a misleading schemeless remainder
    // ("javascript:alert(1)" → "alert(1)"). Any non-http(s) scheme ⇒ drop it.
    if (type === 'url' && NEUTRALISE_NON_HTTP_URL(input.trim()) === '')
        return '';
    // Step 1: Remove HTML tags and potential XSS (always applied)
    const cleaned = sanitizeHtml(input);
    // Step 2: Apply character whitelist based on text type
    const pattern = TEXT_PATTERNS[type] || TEXT_PATTERNS.general;
    const whitelisted = cleaned.replace(pattern, '');
    // Step 3: Trim whitespace
    const trimmed = validator_1.default.trim(whitelisted);
    // Step 4: URL fields — reject any non-http(s) scheme at the scheme level
    // (the character whitelist keeps `:`, so a scheme survives it).
    if (type === 'url')
        return NEUTRALISE_NON_HTTP_URL(trimmed);
    return trimmed;
};
exports.sanitizeText = sanitizeText;
// Legacy aliases for backward compatibility
const sanitizeString = (input) => (0, exports.sanitizeText)(input, 'general');
exports.sanitizeString = sanitizeString;
const sanitizeName = (input) => (0, exports.sanitizeText)(input, 'name');
exports.sanitizeName = sanitizeName;
const sanitizePostName = (input) => (0, exports.sanitizeText)(input, 'general');
exports.sanitizePostName = sanitizePostName;
const sanitizeSlug = (input) => {
    if (typeof input !== 'string')
        return '';
    // Convert to lowercase
    let slug = input.toLowerCase();
    // Remove accents and special characters
    slug = slug
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, ''); // Remove diacritics
    // Replace spaces and underscores with hyphens
    slug = slug.replace(/[\s_]+/g, '-');
    // Keep only URL-safe characters: a-z, 0-9, and hyphens
    slug = slug.replace(/[^a-z0-9-]/g, '');
    // Remove consecutive hyphens
    slug = slug.replace(/-+/g, '-');
    // Remove leading/trailing hyphens
    slug = slug.replace(/^-+|-+$/g, '');
    return slug;
};
exports.sanitizeSlug = sanitizeSlug;
const sanitizePrice = (input) => {
    if (typeof input !== 'string')
        return '';
    // Keep only numbers, comma, and dot
    const whitelisted = input.replace(/[^0-9,.]/g, '');
    // Ensure only one decimal separator
    const parts = whitelisted.split(/[,.]/);
    if (parts.length > 2) {
        return parts[0] + ',' + parts[1];
    }
    return whitelisted;
};
exports.sanitizePrice = sanitizePrice;
// File upload validation schemas
exports.imageUploadSchema = joi_1.default.object({
    produto_id: joi_1.default.alternatives()
        .try(joi_1.default.number().integer().positive(), joi_1.default.string().pattern(/^\d+$/).custom((value) => parseInt(value)))
        .required()
        .messages({
        'alternatives.match': 'ID do produto deve ser um número inteiro positivo',
        'any.required': 'ID do produto é obrigatório'
    })
});
// Enhanced file validation function
const validateImageFile = (file) => {
    const errors = [];
    if (!file) {
        errors.push('Nenhum arquivo foi enviado');
        return { isValid: false, errors };
    }
    // Validate file size
    if (file.size > 10 * 1024 * 1024) {
        errors.push('Arquivo muito grande. Tamanho máximo: 10MB');
    }
    if (file.size < 100) {
        errors.push('Arquivo muito pequeno ou corrompido');
    }
    // Validate MIME type
    const allowedMimeTypes = ['image/jpeg', 'image/jpg', 'image/png', 'image/gif', 'image/webp'];
    if (!allowedMimeTypes.includes(file.mimetype?.toLowerCase())) {
        errors.push('Tipo de arquivo inválido. Use apenas: JPEG, PNG, GIF, WebP');
    }
    // Validate filename
    if (!file.originalname || file.originalname.length > 255) {
        errors.push('Nome de arquivo inválido');
    }
    // Check for dangerous file extensions in filename
    const dangerousExtensions = ['.php', '.asp', '.jsp', '.js', '.html', '.htm', '.exe', '.bat', '.cmd', '.svg'];
    const filename = (file.originalname || '').toLowerCase();
    if (dangerousExtensions.some(ext => filename.includes(ext))) {
        errors.push('Tipo de arquivo não permitido por motivos de segurança');
    }
    return { isValid: errors.length === 0, errors };
};
exports.validateImageFile = validateImageFile;
const sanitizeEmail = (email) => {
    if (typeof email !== 'string')
        return '';
    // Normalize and sanitize email
    const trimmed = validator_1.default.trim(email.toLowerCase());
    return sanitizeHtml(trimmed);
};
exports.sanitizeEmail = sanitizeEmail;
const sanitizeNumeric = (input) => {
    if (typeof input === 'number')
        return input.toString();
    if (typeof input === 'string') {
        // Replace comma with dot for decimal numbers
        const normalized = input.replace(/,/, '.');
        const parsed = parseFloat(normalized);
        return isNaN(parsed) ? null : parsed.toString();
    }
    return null;
};
exports.sanitizeNumeric = sanitizeNumeric;
// Phone sanitization to E.164-like format
exports.PHONE_E164_REGEX = /^\+[1-9]\d{7,14}$/; // + followed by 8 to 15 digits total
const sanitizePhoneE164 = (input) => {
    if (typeof input !== 'string')
        return '';
    let s = input.trim();
    // Convert leading 00 to +
    s = s.replace(/^00+/, '+');
    // Remove all characters except digits and plus
    s = s.replace(/[^\d+]/g, '');
    // Ensure only a single leading plus
    s = s.replace(/^(\++)/, '+');
    // If it doesn't start with + but has digits, try to infer no country code (invalid) -> keep as digits
    if (!s.startsWith('+') && /^\d+$/.test(s)) {
        // Without explicit country code, we can't ensure E.164 validity; return as-is digits
        // Caller will validate against PHONE_E164_REGEX
        s = s;
    }
    // Collapse multiple pluses if any remained
    s = s.replace(/\++/g, (m, offset) => (offset === 0 ? '+' : ''));
    return s;
};
exports.sanitizePhoneE164 = sanitizePhoneE164;
// Character whitelists for Joi validation
const NOME_WHITELIST = /^[a-zA-ZÀ-ÿŀ-ſƀ-ɏ0-9\s'-]+$/; // Letters, numbers, spaces, apostrophes, hyphens
// Validation schemas
exports.usuarioSchema = joi_1.default.object({
    nome: joi_1.default.string()
        .trim()
        .min(2)
        .max(100)
        .pattern(NOME_WHITELIST)
        .required()
        .messages({
        'string.empty': 'Nome é obrigatório',
        'string.min': 'Nome deve ter pelo menos 2 caracteres',
        'string.max': 'Nome deve ter no máximo 100 caracteres',
        'string.pattern.base': 'Nome deve conter apenas letras, números, espaços, hífens e apostrofes'
    }),
    email: joi_1.default.string()
        .email({ minDomainSegments: 2 })
        .trim()
        .lowercase()
        .max(255)
        .required()
        .messages({
        'string.empty': 'Email é obrigatório',
        'string.email': 'Email deve ter um formato válido',
        'string.max': 'Email deve ter no máximo 255 caracteres'
    }),
    senha: joi_1.default.string()
        .min(8)
        .max(128)
        .pattern(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[@$!%*?&])[A-Za-z\d@$!%*?&]+$/)
        .required()
        .messages({
        'string.empty': 'Senha é obrigatória',
        'string.min': 'Senha deve ter pelo menos 8 caracteres',
        'string.max': 'Senha deve ter no máximo 128 caracteres',
        'string.pattern.base': 'Senha deve conter pelo menos: 1 minúscula, 1 maiúscula, 1 número e 1 caractere especial'
    }),
    website: joi_1.default.string()
        .trim()
        .max(255)
        .uri()
        .optional()
        .allow('')
        .messages({
        'string.max': 'Website deve ter no máximo 255 caracteres',
        'string.uri': 'Website deve ser uma URL válida'
    }),
});
exports.usuarioUpdateSchema = joi_1.default.object({
    nome: joi_1.default.string()
        .trim()
        .min(2)
        .max(100)
        .pattern(NOME_WHITELIST)
        .optional()
        .messages({
        'string.min': 'Nome deve ter pelo menos 2 caracteres',
        'string.max': 'Nome deve ter no máximo 100 caracteres',
        'string.pattern.base': 'Nome deve conter apenas letras, números, espaços, hífens e apostrofes'
    }),
    email: joi_1.default.string()
        .email({ minDomainSegments: 2 })
        .trim()
        .lowercase()
        .max(255)
        .optional()
        .messages({
        'string.email': 'Email deve ter um formato válido',
        'string.max': 'Email deve ter no máximo 255 caracteres'
    }),
    website: joi_1.default.string()
        .trim()
        .max(255)
        .uri()
        .optional()
        .allow('')
        .messages({
        'string.max': 'Website deve ter no máximo 255 caracteres',
        'string.uri': 'Website deve ser uma URL válida'
    }),
});
// ID validation schema
exports.idSchema = joi_1.default.object({
    id: joi_1.default.number()
        .integer()
        .positive()
        .required()
        .messages({
        'number.base': 'ID deve ser um número',
        'number.integer': 'ID deve ser um número inteiro',
        'number.positive': 'ID deve ser positivo'
    })
});
exports.uuidSchema = joi_1.default.object({
    id: joi_1.default.string()
        .guid({ version: ['uuidv4'] })
        .required()
        .messages({
        'string.guid': 'ID deve ser um UUID válido',
        'any.required': 'ID é obrigatório'
    })
});
exports.userIdSchema = joi_1.default.object({
    userId: joi_1.default.string()
        .guid({ version: ['uuidv4'] })
        .required()
        .messages({
        'string.guid': 'ID do usuário deve ser um UUID válido',
        'any.required': 'ID do usuário é obrigatório'
    })
});
exports.postIdSchema = joi_1.default.object({
    postId: joi_1.default.string()
        .uuid()
        .required()
        .messages({
        'string.guid': 'ID do post deve ser um UUID válido',
        'any.required': 'ID do post é obrigatório'
    })
});
// POST /vitrines/visita — origem da visita a uma vitrine pública. Tudo que
// o app manda é opcional menos tipo e slug; o servidor classifica.
exports.vitrineVisitaBody = joi_1.default.object({
    vitrine_tipo: joi_1.default.string().valid('usuario', 'grupo').required(),
    vitrine_slug: joi_1.default.string().trim().min(1).max(100).required(),
    produto_id: joi_1.default.string().uuid().allow('', null).optional(),
    referrer: joi_1.default.string().allow('', null).max(2000).optional(),
    host: joi_1.default.string().allow('', null).max(255).optional(),
    utm_source: joi_1.default.string().trim().allow('', null).max(100).optional(),
    utm_medium: joi_1.default.string().trim().allow('', null).max(100).optional(),
    utm_campaign: joi_1.default.string().trim().allow('', null).max(100).optional(),
    visitante_logado: joi_1.default.boolean().optional(),
});
exports.usernameSlugSchema = joi_1.default.object({
    username_slug: joi_1.default.string()
        .trim()
        .min(3)
        .max(100)
        .pattern(/^[a-z0-9_-]+$/)
        .invalid(
    // Blacklist existing routes to prevent conflicts
    'register', 'auth', 'usuarios', 'posts', 'imagens', 'cep', 'health', 'ping', '__debug', 'me', 'api', 
    // Auth routes
    'login', 'logout', 'logout-all', 'profile', 'change-password', 'verify-email', 'reset-password', 'reset-password-request', 
    // 2FA routes
    '2fa', 'setup', 'verify-setup', 'verify-login', 'disable', 'regenerate-backup-codes', 'status', 
    // Reserved/admin terms
    'admin', 'root', 'system', 'moderator', 'mod', 'administrator', 'api', 'www', 'mail', 'ftp', 'localhost', 'test', 'dev', 'staging', 'production', 'server', 'database', 'db', 'config', 'settings')
        .required()
        .messages({
        'string.empty': 'Username slug é obrigatório',
        'string.min': 'Username slug deve ter pelo menos 3 caracteres',
        'string.max': 'Username slug deve ter no máximo 100 caracteres',
        'string.pattern.base': 'Username slug deve conter apenas letras minúsculas, números, hífens e underscores',
        'any.invalid': 'Este username slug está reservado e não pode ser usado'
    })
});
// Login validation schema
exports.loginSchema = joi_1.default.object({
    email: joi_1.default.string()
        .email({ minDomainSegments: 2 })
        .trim()
        .lowercase()
        .max(255)
        .required()
        .messages({
        'string.empty': 'Email é obrigatório',
        'string.email': 'Email deve ter um formato válido',
        'string.max': 'Email deve ter no máximo 255 caracteres'
    }),
    senha: joi_1.default.string()
        .min(1)
        .max(128)
        .required()
        .messages({
        'string.empty': 'Senha é obrigatória',
        'string.max': 'Senha deve ter no máximo 128 caracteres'
    }),
    deviceInfo: joi_1.default.object({
        user_agent: joi_1.default.string().max(500).optional(),
        device_type: joi_1.default.string().max(100).optional(),
        screen_resolution: joi_1.default.string().max(50).optional(),
        screen_color_depth: joi_1.default.number().integer().optional(),
        pixel_ratio: joi_1.default.number().optional(),
        MAC_address: joi_1.default.string().max(100).optional()
    }).optional(),
    captchaToken: joi_1.default.string()
        .min(process.env.NODE_ENV === 'development' ? 10 : 50)
        .max(2048)
        .optional()
        .messages({
        'string.min': 'Captcha token inválido',
        'string.max': 'Captcha token inválido'
    })
});
// New validation schemas for user management
exports.changePasswordSchema = joi_1.default.object({
    senhaAtual: joi_1.default.string()
        .min(1)
        .max(128)
        .required()
        .messages({
        'string.empty': 'Senha atual é obrigatória',
        'string.max': 'Senha deve ter no máximo 128 caracteres'
    }),
    novaSenha: joi_1.default.string()
        .min(8)
        .max(128)
        .pattern(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[@$!%*?&])[A-Za-z\d@$!%*?&]+$/)
        .required()
        .messages({
        'string.empty': 'Nova senha é obrigatória',
        'string.min': 'Nova senha deve ter pelo menos 8 caracteres',
        'string.max': 'Nova senha deve ter no máximo 128 caracteres',
        'string.pattern.base': 'Nova senha deve conter pelo menos: 1 minúscula, 1 maiúscula, 1 número e 1 caractere especial'
    })
});
/** Troca forçada da senha temporária: só a senha nova, com a mesma regra das outras trocas. */
exports.forceChangePasswordSchema = joi_1.default.object({
    novaSenha: joi_1.default.string()
        .min(8)
        .max(128)
        .pattern(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[@$!%*?&])[A-Za-z\d@$!%*?&]+$/)
        .required()
        .messages({
        'string.empty': 'Nova senha é obrigatória',
        'string.min': 'Nova senha deve ter pelo menos 8 caracteres',
        'string.max': 'Nova senha deve ter no máximo 128 caracteres',
        'string.pattern.base': 'Nova senha deve conter pelo menos: 1 minúscula, 1 maiúscula, 1 número e 1 caractere especial'
    })
});
exports.passwordResetRequestSchema = joi_1.default.object({
    email: joi_1.default.string()
        .email({ minDomainSegments: 2 })
        .trim()
        .lowercase()
        .max(255)
        .required()
        .messages({
        'string.empty': 'Email é obrigatório',
        'string.email': 'Email deve ter um formato válido',
        'string.max': 'Email deve ter no máximo 255 caracteres'
    })
});
exports.passwordResetSchema = joi_1.default.object({
    token: joi_1.default.string().min(16).max(2048).required().messages({
        'string.empty': 'Token é obrigatório',
        'string.min': 'Token inválido',
        'string.max': 'Token muito longo'
    }),
    novaSenha: joi_1.default.string()
        .min(8)
        .max(128)
        .pattern(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[@$!%*?&])[A-Za-z\d@$!%*?&]+$/)
        .required()
        .messages({
        'string.empty': 'Nova senha é obrigatória',
        'string.min': 'Nova senha deve ter pelo menos 8 caracteres',
        'string.max': 'Nova senha deve ter no máximo 128 caracteres',
        'string.pattern.base': 'Nova senha deve conter pelo menos: 1 minúscula, 1 maiúscula, 1 número e 1 caractere especial'
    }),
    // 2º fator da redefinição (2026-10-13): só para contas com 2FA; o
    // controller decide se são obrigatórios. 6 dígitos (app ou e-mail) ou
    // 8 caracteres (código de backup).
    metodo: joi_1.default.string().valid('mobile', 'email').optional(),
    codigo: joi_1.default.string().trim().pattern(/^[A-Za-z0-9]{6,8}$/).optional().messages({
        'string.pattern.base': 'Código de verificação inválido'
    }),
});
/** Etapa da redefinição / pedido de código por e-mail: só o link. */
exports.passwordResetTokenSchema = joi_1.default.object({
    token: joi_1.default.string().min(16).max(2048).required().messages({
        'string.empty': 'Token é obrigatório',
        'string.min': 'Token inválido',
        'string.max': 'Token muito longo'
    }),
});
/** Entrar com Google: só o ID token do Google Identity Services. */
exports.googleLoginSchema = joi_1.default.object({
    credential: joi_1.default.string().trim().min(20).max(4096).required().messages({
        'string.empty': 'Credencial do Google é obrigatória',
        'any.required': 'Credencial do Google é obrigatória',
    }),
    // Afiliação (2026-10-23): @ de quem indicou pelo link (?v=@slug). Opcional; ignorado se não existir.
    indicacao_slug: joi_1.default.string().trim().max(101).allow('', null).optional(),
});
exports.registerSchema = joi_1.default.object({
    email: joi_1.default.string()
        .email({ minDomainSegments: 2 })
        .trim()
        .lowercase()
        .max(255)
        .required()
        .messages({
        'string.empty': 'Email é obrigatório',
        'string.email': 'Email deve ter um formato válido',
        'string.max': 'Email deve ter no máximo 255 caracteres'
    }),
    senha: joi_1.default.string()
        .min(8)
        .max(128)
        .pattern(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[@$!%*?&])[A-Za-z\d@$!%*?&]+$/)
        .required()
        .messages({
        'string.empty': 'Senha é obrigatória',
        'string.min': 'Senha deve ter pelo menos 8 caracteres',
        'string.max': 'Senha deve ter no máximo 128 caracteres',
        'string.pattern.base': 'Senha deve conter pelo menos: 1 minúscula, 1 maiúscula, 1 número e 1 caractere especial'
    }),
    // Afiliação (2026-10-23): @ de quem indicou pelo link (?v=@slug). Opcional; ignorado se não existir.
    indicacao_slug: joi_1.default.string().trim().max(101).allow('', null).optional(),
});
// Validation middleware factory
const validateBody = (schema) => {
    return (req, res, next) => {
        const { error, value } = schema.validate(req.body, {
            abortEarly: false,
            stripUnknown: true,
            convert: true
        });
        if (error) {
            const errorMessages = error.details.map((detail) => detail.message);
            // Log validation errors in development for debugging
            if (process.env.NODE_ENV === 'development') {
                console.log('🔴 [VALIDATION ERROR]', req.path);
                console.log('🔴 [VALIDATION] Errors:', errorMessages);
                console.log('🔴 [VALIDATION] Body keys:', Object.keys(req.body));
            }
            res.status(400).json({
                error: 'Dados de entrada inválidos',
                details: errorMessages
            });
            return;
        }
        // Replace request body with sanitized and validated data
        req.body = value;
        next();
    };
};
exports.validateBody = validateBody;
const validateParams = (schema) => {
    return (req, res, next) => {
        const { error, value } = schema.validate(req.params, {
            abortEarly: false,
            convert: true
        });
        if (error) {
            const errorMessages = error.details.map((detail) => detail.message);
            res.status(400).json({
                error: 'Parâmetros inválidos',
                details: errorMessages
            });
            return;
        }
        // Replace request params with validated data
        req.params = value;
        next();
    };
};
exports.validateParams = validateParams;
// Field-to-text-type mapping for consistent sanitization
const FIELD_TEXT_TYPES = {
    // `nome` NÃO usa 'name': no app quase todo `nome` é produto, planta,
    // atividade ou grupo ("Geleia 500g", "Feira 12/08", "Lote 2 - R$ 5,50"),
    // e o whitelist 'name' (só letras) engolia números e vírgulas em silêncio —
    // o campo parecia "não aceitar número". Cai no 'general' como o resto.
    // Description fields use 'description' type (allows more punctuation)
    descricao: 'description',
    // URL fields use the URL-safe whitelist so links (e.g. YouTube video_url)
    // survive sanitization instead of being mangled by the 'general' whitelist.
    video_url: 'url',
    website: 'url',
    social_profile: 'url',
    // Closed-vocabulary / enum fields use the identifier whitelist, which keeps
    // the underscore in values like `super_public` / `experiencia_pessoal` so
    // they still pass Joi.valid() (the 'general' whitelist would strip the `_`).
    visibility: 'identifier',
    proposed_visibility: 'identifier',
    vote: 'identifier',
    tipo_conhecimento: 'identifier',
    // Assinatura (D35): enums com underscore ('grupo_ate_10') e o E2E do Pix.
    plano: 'identifier',
    pix_e2e: 'identifier',
    // Working-hour windows are 'HH:MM' strings; the time whitelist keeps the
    // colon that 'general' would strip (validationPerfil.ts requires HH:MM).
    horario_pedidos_inicio: 'time',
    horario_pedidos_fim: 'time',
    horario_entregas_inicio: 'time',
    horario_entregas_fim: 'time',
    // All other text fields use 'general' type
};
// Fields that should NOT be sanitized at all (only trimmed). These are opaque
// secrets whose exact bytes must reach the auth code unchanged — sanitizing a
// password or token would silently corrupt it and break login/verification.
// Everything else (URLs, enums, free text) IS sanitized, with a whitelist
// tailored to the field via FIELD_TEXT_TYPES above.
// `twoFactorToken` (etapa pendente do login com 2FA) e `credential` (ID token
// do Google) são base64url assinados: a lista 'general' tira o `_`, a
// assinatura deixa de conferir e o login falha para quase todo token.
const SKIP_SANITIZATION_FIELDS = new Set([
    'senha', 'senhaAtual', 'novaSenha', 'token', 'captchaToken',
    'twoFactorToken', 'credential',
]);
// Additional sanitization middleware
const sanitizeBody = (req, res, next) => {
    if (req.body) {
        Object.keys(req.body).forEach(key => {
            if (typeof req.body[key] === 'string') {
                // Special handling for email
                if (key === 'email') {
                    req.body[key] = (0, exports.sanitizeEmail)(req.body[key]);
                }
                // Special handling for price
                else if (key === 'preco') {
                    req.body[key] = (0, exports.sanitizePrice)(req.body[key]);
                }
                // Skip sanitization for sensitive fields (passwords, tokens, URLs) - just trim
                else if (SKIP_SANITIZATION_FIELDS.has(key)) {
                    req.body[key] = req.body[key].trim();
                }
                // Use unified sanitizeText with appropriate type
                else {
                    const textType = FIELD_TEXT_TYPES[key] || 'general';
                    req.body[key] = (0, exports.sanitizeText)(req.body[key], textType);
                }
            }
        });
    }
    next();
};
exports.sanitizeBody = sanitizeBody;
// Rate limiting helpers (for additional security)
// Helper to check if rate limiting is disabled
// Em production/staging o interruptor DISABLE_RATE_LIMIT não vale: um flag
// esquecido no .env do servidor tiraria todo freio de força bruta de uma vez.
const isRateLimitingDisabled = () => {
    const forceEnable = (process.env.ENABLE_RATE_LIMIT || '').toLowerCase() === 'true';
    if (forceEnable)
        return false;
    if (process.env.NODE_ENV === 'test')
        return true;
    const isProd = process.env.NODE_ENV === 'production' || process.env.NODE_ENV === 'staging';
    return !isProd && (process.env.DISABLE_RATE_LIMIT || '').toLowerCase() === 'true';
};
exports.isRateLimitingDisabled = isRateLimitingDisabled;
// IP-based rate limiter - for public/unauthenticated endpoints
/**
 * @param opts.countOnlyFailures — a 2xx response gives the slot back. For the
 *   login limiter: many people share one public IP (carrier CGNAT in the
 *   countryside, one router at the association's hall), so counting
 *   SUCCESSFUL logins would lock a whole group out during an in-person
 *   onboarding. Brute force is what this guards, and brute force fails.
 */
const createIPRateLimiter = (windowMs, max, message, opts = {}) => {
    if ((0, exports.isRateLimitingDisabled)()) {
        return (_req, _res, next) => next();
    }
    const requests = new Map();
    return (req, res, next) => {
        const clientIP = (0, getClientIP_1.getClientIP)(req) || 'unknown';
        const now = Date.now();
        let clientData = requests.get(clientIP);
        if (!clientData || now > clientData.resetTime) {
            clientData = { count: 0, resetTime: now + windowMs };
            requests.set(clientIP, clientData);
        }
        if (clientData.count >= max) {
            res.status(429).json({
                error: 'Muitas tentativas. Tente novamente mais tarde.',
                details: [message]
            });
            return;
        }
        clientData.count++;
        if (opts.countOnlyFailures) {
            const entry = clientData;
            res.once('finish', () => {
                if (res.statusCode >= 200 && res.statusCode < 300 && entry.count > 0)
                    entry.count--;
            });
        }
        next();
    };
};
exports.createIPRateLimiter = createIPRateLimiter;
// User-based rate limiter - for authenticated endpoints
const createUserRateLimiter = (windowMs, max, message) => {
    if ((0, exports.isRateLimitingDisabled)()) {
        return (_req, _res, next) => next();
    }
    const requests = new Map();
    return (req, res, next) => {
        if (!req.user) {
            res.status(401).json({
                error: 'Autenticação necessária',
                details: ['Este endpoint requer autenticação']
            });
            return;
        }
        const userKey = `user:${req.user.id}`;
        const now = Date.now();
        const userData = requests.get(userKey);
        if (!userData || now > userData.resetTime) {
            requests.set(userKey, { count: 1, resetTime: now + windowMs });
            next();
            return;
        }
        if (userData.count >= max) {
            res.status(429).json({
                error: 'Muitas tentativas. Tente novamente mais tarde.',
                details: [message]
            });
            return;
        }
        userData.count++;
        next();
    };
};
exports.createUserRateLimiter = createUserRateLimiter;
// Hybrid rate limiter - checks both IP and user ID limits
const createHybridRateLimiter = (windowMs, maxPerUser, maxPerIP, messageUser, messageIP) => {
    if ((0, exports.isRateLimitingDisabled)()) {
        return (_req, _res, next) => next();
    }
    const userRequests = new Map();
    const ipRequests = new Map();
    return (req, res, next) => {
        const clientIP = (0, getClientIP_1.getClientIP)(req) || 'unknown';
        const now = Date.now();
        // Check IP limit (always)
        const ipData = ipRequests.get(clientIP);
        if (!ipData || now > ipData.resetTime) {
            ipRequests.set(clientIP, { count: 1, resetTime: now + windowMs });
        }
        else {
            if (ipData.count >= maxPerIP) {
                res.status(429).json({
                    error: 'Muitas tentativas. Tente novamente mais tarde.',
                    details: [messageIP]
                });
                return;
            }
            ipData.count++;
        }
        // Check user limit (if authenticated)
        if (req.user) {
            const userKey = `user:${req.user.id}`;
            const userData = userRequests.get(userKey);
            if (!userData || now > userData.resetTime) {
                userRequests.set(userKey, { count: 1, resetTime: now + windowMs });
            }
            else {
                if (userData.count >= maxPerUser) {
                    res.status(429).json({
                        error: 'Muitas tentativas. Tente novamente mais tarde.',
                        details: [messageUser]
                    });
                    return;
                }
                userData.count++;
            }
        }
        next();
    };
};
exports.createHybridRateLimiter = createHybridRateLimiter;
// Legacy compatibility - defaults to IP-based rate limiting
exports.createRateLimiter = exports.createIPRateLimiter;
// Global fallback rate limiter — applied to every route.
// Generous limits so normal usage is never affected; stops scrapers and abuse.
// Per-route limiters are stricter and fire before this one reaches its ceiling.
//   IP  : 200 req / min  (covers unauthenticated clients and shared NAT)
//   User: 300 req / min  (covers heavy authenticated browsing)
exports.globalRateLimiter = (0, exports.createHybridRateLimiter)(60 * 1000, // 1-minute window
300, // max per user
200, // max per IP
'Muitas requisições. Aguarde um momento e tente novamente.', 'Muitas requisições deste IP. Aguarde um momento e tente novamente.');
//# sourceMappingURL=validation.js.map