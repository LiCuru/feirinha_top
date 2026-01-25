"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.createRateLimiter = exports.createHybridRateLimiter = exports.createUserRateLimiter = exports.createIPRateLimiter = exports.sanitizeBody = exports.validateParams = exports.validateBody = exports.registerSchema = exports.passwordResetSchema = exports.passwordResetRequestSchema = exports.changePasswordSchema = exports.loginSchema = exports.usernameSlugSchema = exports.postIdSchema = exports.userIdSchema = exports.uuidSchema = exports.idSchema = exports.cooperativaUpdateSchema = exports.cooperativaSchema = exports.postUpdateSchema = exports.postSchema = exports.usuarioUpdateSchema = exports.usuarioSchema = exports.sanitizePhoneE164 = exports.PHONE_E164_REGEX = exports.sanitizeNumeric = exports.sanitizeEmail = exports.validateImageFile = exports.imageUploadSchema = exports.sanitizePrice = exports.sanitizePostName = exports.sanitizeSlug = exports.sanitizeName = exports.sanitizeString = void 0;
const joi_1 = __importDefault(require("joi"));
const validator_1 = __importDefault(require("validator"));
// Simple HTML sanitization function (without DOMPurify for server-side simplicity)
const sanitizeHtml = (input) => {
    return input
        .replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, '') // Remove script tags
        .replace(/<[^>]*>/g, '') // Remove HTML tags
        .replace(/javascript:/gi, '') // Remove javascript: protocol
        .replace(/on\w+\s*=/gi, ''); // Remove event handlers
};
// Sanitization functions
const sanitizeString = (input) => {
    if (typeof input !== 'string')
        return '';
    // Remove HTML tags and potential XSS
    const cleaned = sanitizeHtml(input);
    // Remove characters that are not in our basic whitelist (letters, numbers, spaces, basic punctuation)
    const whitelisted = cleaned.replace(/[^a-zA-ZÀ-ÿŀ-ſƀ-ɏ0-9\s'-.()&]/g, '');
    // Trim whitespace
    return validator_1.default.trim(whitelisted);
};
exports.sanitizeString = sanitizeString;
const sanitizeName = (input) => {
    if (typeof input !== 'string')
        return '';
    // Remove HTML tags and potential XSS
    const cleaned = sanitizeHtml(input);
    // Keep only characters allowed for names
    const whitelisted = cleaned.replace(/[^a-zA-ZÀ-ÿŀ-ſƀ-ɏ\s'-]/g, '');
    // Trim whitespace
    return validator_1.default.trim(whitelisted);
};
exports.sanitizeName = sanitizeName;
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
const sanitizePostName = (input) => {
    if (typeof input !== 'string')
        return '';
    // Remove HTML tags and potential XSS
    const cleaned = sanitizeHtml(input);
    // Keep only characters allowed for post names
    const whitelisted = cleaned.replace(/[^a-zA-ZÀ-ÿŀ-ſƀ-ɏ0-9\s'-.()&]/g, '');
    // Trim whitespace
    return validator_1.default.trim(whitelisted);
};
exports.sanitizePostName = sanitizePostName;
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
    if (file.size > 3 * 1024 * 1024) {
        errors.push('Arquivo muito grande. Tamanho máximo: 3MB');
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
// Character whitelists
const NOME_WHITELIST = /^[a-zA-ZÀ-ÿŀ-ſƀ-ɏ\s'-]+$/; // Letters, spaces, apostrophes, hyphens
const USERNAME_SLUG_WHITELIST = /^[a-z0-9-]+$/; // URL-safe: lowercase letters, numbers, hyphens only
const PRODUTO_NOME_WHITELIST = /^[a-zA-ZÀ-ÿŀ-ſƀ-ɏ0-9\s'-.()&]+$/; // Letters, numbers, spaces, common punctuation
const PRECO_WHITELIST = /^[0-9]+([,.][0-9]{1,2})?$/; // Numbers with optional decimal (comma or dot)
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
        'string.pattern.base': 'Nome deve conter apenas letras, espaços, hífens e apostrofes'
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
    whatsapp: joi_1.default.string()
        .trim()
        .max(20)
        .pattern(/^[0-9\s\-\+\(\)]+$/)
        .optional()
        .allow('')
        .messages({
        'string.max': 'WhatsApp deve ter no máximo 20 caracteres',
        'string.pattern.base': 'WhatsApp deve conter apenas números, espaços e caracteres: + - ( )'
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
    social_profile_1: joi_1.default.string()
        .trim()
        .max(255)
        .optional()
        .allow('')
        .messages({
        'string.max': 'Social profile 1 deve ter no máximo 255 caracteres'
    }),
    social_profile_2: joi_1.default.string()
        .trim()
        .max(255)
        .optional()
        .allow('')
        .messages({
        'string.max': 'Social profile 2 deve ter no máximo 255 caracteres'
    }),
    social_profile_3: joi_1.default.string()
        .trim()
        .max(255)
        .optional()
        .allow('')
        .messages({
        'string.max': 'Social profile 3 deve ter no máximo 255 caracteres'
    }),
    social_profile_4: joi_1.default.string()
        .trim()
        .max(255)
        .optional()
        .allow('')
        .messages({
        'string.max': 'Social profile 4 deve ter no máximo 255 caracteres'
    })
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
        'string.pattern.base': 'Nome deve conter apenas letras, espaços, hífens e apostrofes'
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
    whatsapp: joi_1.default.string()
        .trim()
        .max(20)
        .pattern(/^[0-9\s\-\+\(\)]+$/)
        .optional()
        .allow('')
        .messages({
        'string.max': 'WhatsApp deve ter no máximo 20 caracteres',
        'string.pattern.base': 'WhatsApp deve conter apenas números, espaços e caracteres: + - ( )'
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
    social_profile_1: joi_1.default.string()
        .trim()
        .max(255)
        .optional()
        .allow('')
        .messages({
        'string.max': 'Social profile 1 deve ter no máximo 255 caracteres'
    }),
    social_profile_2: joi_1.default.string()
        .trim()
        .max(255)
        .optional()
        .allow('')
        .messages({
        'string.max': 'Social profile 2 deve ter no máximo 255 caracteres'
    }),
    social_profile_3: joi_1.default.string()
        .trim()
        .max(255)
        .optional()
        .allow('')
        .messages({
        'string.max': 'Social profile 3 deve ter no máximo 255 caracteres'
    }),
    social_profile_4: joi_1.default.string()
        .trim()
        .max(255)
        .optional()
        .allow('')
        .messages({
        'string.max': 'Social profile 4 deve ter no máximo 255 caracteres'
    })
});
// Post schemas
exports.postSchema = joi_1.default.object({
    nome: joi_1.default.string()
        .trim()
        .min(2)
        .max(200)
        .pattern(PRODUTO_NOME_WHITELIST)
        .required()
        .messages({
        'string.empty': 'Nome do post é obrigatório',
        'string.min': 'Nome do post deve ter pelo menos 2 caracteres',
        'string.max': 'Nome do post deve ter no máximo 200 caracteres',
        'string.pattern.base': 'Nome do post deve conter apenas letras, números, espaços e caracteres: \'-().&'
    }),
    preco: joi_1.default.alternatives()
        .try(joi_1.default.number().positive().precision(2).max(999999.99), joi_1.default.string().pattern(PRECO_WHITELIST))
        .optional()
        .messages({
        'alternatives.match': 'Preço deve ser um número positivo com até 2 casas decimais (ex: 123,45 ou 123.45)',
        'number.positive': 'Preço deve ser um valor positivo',
        'number.max': 'Preço deve ser menor que 1.000.000,00',
        'string.pattern.base': 'Preço deve conter apenas números e vírgula ou ponto para decimais (ex: 123,45)'
    }),
    descricao: joi_1.default.string()
        .trim()
        .max(1000)
        .optional()
        .messages({
        'string.max': 'Descrição deve ter no máximo 1000 caracteres'
    }),
    tipo: joi_1.default.string()
        .trim()
        .min(2)
        .max(100)
        .required()
        .messages({
        'string.empty': 'Tipo do post é obrigatório',
        'string.min': 'Tipo deve ter pelo menos 2 caracteres',
        'string.max': 'Tipo deve ter no máximo 100 caracteres'
    }),
    cooperativa_id: joi_1.default.number()
        .integer()
        .positive()
        .optional()
        .messages({
        'number.base': 'ID da cooperativa deve ser um número',
        'number.integer': 'ID da cooperativa deve ser um número inteiro',
        'number.positive': 'ID da cooperativa deve ser positivo'
    }),
    grupo_id: joi_1.default.number()
        .integer()
        .positive()
        .optional()
        .messages({
        'number.base': 'ID do grupo deve ser um número',
        'number.integer': 'ID do grupo deve ser um número inteiro',
        'number.positive': 'ID do grupo deve ser positivo'
    })
});
exports.postUpdateSchema = joi_1.default.object({
    nome: joi_1.default.string()
        .trim()
        .min(2)
        .max(200)
        .pattern(PRODUTO_NOME_WHITELIST)
        .optional()
        .messages({
        'string.min': 'Nome do post deve ter pelo menos 2 caracteres',
        'string.max': 'Nome do post deve ter no máximo 200 caracteres',
        'string.pattern.base': 'Nome do post deve conter apenas letras, números, espaços e caracteres: \'-().&'
    }),
    preco: joi_1.default.alternatives()
        .try(joi_1.default.number().positive().precision(2).max(999999.99), joi_1.default.string().pattern(PRECO_WHITELIST))
        .optional()
        .messages({
        'alternatives.match': 'Preço deve ser um número positivo com até 2 casas decimais (ex: 123,45 ou 123.45)',
        'number.positive': 'Preço deve ser um valor positivo',
        'number.max': 'Preço deve ser menor que 1.000.000,00',
        'string.pattern.base': 'Preço deve conter apenas números e vírgula ou ponto para decimais (ex: 123,45)'
    }),
    descricao: joi_1.default.string()
        .trim()
        .max(1000)
        .optional()
        .messages({
        'string.max': 'Descrição deve ter no máximo 1000 caracteres'
    })
});
// Cooperativa validation schema
exports.cooperativaSchema = joi_1.default.object({
    cooperativa_nome: joi_1.default.string()
        .trim()
        .min(2)
        .max(200)
        .pattern(PRODUTO_NOME_WHITELIST)
        .required()
        .messages({
        'string.empty': 'Nome da cooperativa é obrigatório',
        'string.min': 'Nome da cooperativa deve ter pelo menos 2 caracteres',
        'string.max': 'Nome da cooperativa deve ter no máximo 200 caracteres',
        'string.pattern.base': 'Nome da cooperativa deve conter apenas letras, números, espaços e caracteres: \'-().&'
    }),
    cooperativa_descricao: joi_1.default.string()
        .trim()
        .max(1000)
        .optional()
        .allow('')
        .messages({
        'string.max': 'Descrição da cooperativa deve ter no máximo 1000 caracteres'
    })
});
exports.cooperativaUpdateSchema = joi_1.default.object({
    cooperativa_nome: joi_1.default.string()
        .trim()
        .min(2)
        .max(200)
        .pattern(PRODUTO_NOME_WHITELIST)
        .optional()
        .messages({
        'string.min': 'Nome da cooperativa deve ter pelo menos 2 caracteres',
        'string.max': 'Nome da cooperativa deve ter no máximo 200 caracteres',
        'string.pattern.base': 'Nome da cooperativa deve conter apenas letras, números, espaços e caracteres: \'-().&'
    }),
    cooperativa_descricao: joi_1.default.string()
        .trim()
        .max(1000)
        .allow('')
        .optional()
        .messages({
        'string.max': 'Descrição da cooperativa deve ter no máximo 1000 caracteres'
    }),
    cooperativa_imagem: joi_1.default.any().optional()
}).min(1).messages({
    'object.min': 'Pelo menos um campo deve ser fornecido para atualização'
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
    userId: joi_1.default.number()
        .integer()
        .positive()
        .required()
        .messages({
        'number.base': 'ID do usuário deve ser um número',
        'number.integer': 'ID do usuário deve ser um número inteiro',
        'number.positive': 'ID do usuário deve ser positivo'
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
        MAC_address: joi_1.default.string().max(100).optional(),
        installed_fonts_hash: joi_1.default.string().max(128).optional(),
        webgl_renderer: joi_1.default.string().max(255).optional()
    }).optional()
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
    })
});
exports.registerSchema = joi_1.default.object({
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
        'string.pattern.base': 'Nome deve conter apenas letras, espaços, hífens e apostrofes'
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
    })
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
// Additional sanitization middleware
const sanitizeBody = (req, res, next) => {
    if (req.body) {
        // Sanitize string fields with specific functions
        Object.keys(req.body).forEach(key => {
            if (typeof req.body[key] === 'string') {
                if (key === 'email') {
                    req.body[key] = (0, exports.sanitizeEmail)(req.body[key]);
                }
                else if (key === 'nome' && req.url.includes('usuarios')) {
                    req.body[key] = (0, exports.sanitizeName)(req.body[key]);
                }
                else if (key === 'nome' && req.url.includes('posts')) {
                    req.body[key] = (0, exports.sanitizePostName)(req.body[key]);
                }
                else if (key === 'preco') {
                    req.body[key] = (0, exports.sanitizePrice)(req.body[key]);
                }
                else if (key === 'senha' || key === 'senhaAtual' || key === 'novaSenha' || key === 'token') {
                    // Don't sanitize password fields - they will be validated and hashed
                    req.body[key] = req.body[key].trim();
                }
                else if (key === 'website') {
                    // Only trim website URLs, don't strip characters
                    req.body[key] = req.body[key].trim();
                }
                else {
                    req.body[key] = (0, exports.sanitizeString)(req.body[key]);
                }
            }
        });
    }
    next();
};
exports.sanitizeBody = sanitizeBody;
// Rate limiting helpers (for additional security)
// Helper to check if rate limiting is disabled
const isRateLimitingDisabled = () => {
    const forceEnable = (process.env.ENABLE_RATE_LIMIT || '').toLowerCase() === 'true';
    return !forceEnable && (process.env.NODE_ENV === 'test' || (process.env.DISABLE_RATE_LIMIT || '').toLowerCase() === 'true');
};
// IP-based rate limiter - for public/unauthenticated endpoints
const createIPRateLimiter = (windowMs, max, message) => {
    if (isRateLimitingDisabled()) {
        return (_req, _res, next) => next();
    }
    const requests = new Map();
    return (req, res, next) => {
        const clientIP = req.ip || req.connection.remoteAddress || 'unknown';
        const now = Date.now();
        const clientData = requests.get(clientIP);
        if (!clientData || now > clientData.resetTime) {
            requests.set(clientIP, { count: 1, resetTime: now + windowMs });
            next();
            return;
        }
        if (clientData.count >= max) {
            res.status(429).json({
                error: 'Muitas tentativas. Tente novamente mais tarde.',
                details: [message]
            });
            return;
        }
        clientData.count++;
        next();
    };
};
exports.createIPRateLimiter = createIPRateLimiter;
// User-based rate limiter - for authenticated endpoints
const createUserRateLimiter = (windowMs, max, message) => {
    if (isRateLimitingDisabled()) {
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
    if (isRateLimitingDisabled()) {
        return (_req, _res, next) => next();
    }
    const userRequests = new Map();
    const ipRequests = new Map();
    return (req, res, next) => {
        const clientIP = req.ip || req.connection.remoteAddress || 'unknown';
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
//# sourceMappingURL=validation.js.map