import Joi from 'joi';
import validator from 'validator';
import { Request, Response, NextFunction } from 'express';
import { getClientIP } from '../utils/getClientIP';

// Simple HTML sanitization function (without DOMPurify for server-side simplicity)
//
// TEMPO LINEAR (revisão de 2026-12-21, A03-1). A versão anterior usava
// `/<[^>]*>/g`, `<script…</script>` e `/on\w+\s*=/gi` num laço "até
// estabilizar". Num texto só de `<` (ou de `<script`, ou de `onaona…`) cada
// uma dessas expressões anda até o fim a partir de CADA posição: dobrar o
// texto quadruplicava o tempo, e 1 MB — o limite do corpo — travava o
// servidor por minutos com UM pedido sem login. Agora:
//  - as tags saem numa passada só, com pilha (o mesmo resultado de repetir a
//    remoção de `<…>` até estabilizar, inclusive o aninhado `<scr<script>ipt>`);
//  - esquema e handler usam expressões de alcance limitado, em no máximo
//    PASSADAS_MAX voltas; se ainda sobrar algo depois disso (só acontece com
//    aninhamento fabricado), `:` e `=` saem todos — sem eles não existe
//    `javascript:` nem `on…=`.
const ESQUEMA_PERIGOSO = /(?:javascript|vbscript)\s{0,20}:/gi;
const HANDLER_INLINE = /on[a-z]{1,30}\s{0,5}=/gi;
const PASSADAS_MAX = 8;

/** Remove todo trecho `<…>` (aninhado ou não) numa única passada. */
const tirarTags = (input: string): string => {
    if (input.indexOf('<') === -1) return input;
    const partes: string[] = [];
    // Em cada `<` aberto, quantas partes havia: o `>` que o fecha descarta
    // tudo o que entrou desde então.
    const abertos: number[] = [];
    let inicio = 0;
    for (let i = 0; i < input.length; i++) {
        const c = input.charCodeAt(i);
        if (c === 60 /* < */) {
            if (i > inicio) partes.push(input.slice(inicio, i));
            abertos.push(partes.length);
            partes.push('<');
            inicio = i + 1;
        } else if (c === 62 /* > */ && abertos.length > 0) {
            partes.length = abertos.pop() as number;
            inicio = i + 1;
        }
    }
    if (inicio < input.length) partes.push(input.slice(inicio));
    return partes.join('');
};

const sanitizeHtml = (input: string): string => {
    // O conteúdo de <script>…</script> sai junto com as tags (só quando o
    // texto é curto o bastante para a expressão não pesar; num texto longo as
    // tags saem do mesmo jeito e o miolo vira texto inerte).
    let out = input.length <= 2_000
        ? input.replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, '')
        : input;
    out = tirarTags(out);
    for (let i = 0; i < PASSADAS_MAX; i++) {
        const prev = out;
        out = out.replace(ESQUEMA_PERIGOSO, '').replace(HANDLER_INLINE, '');
        if (out === prev) return out;
    }
    ESQUEMA_PERIGOSO.lastIndex = 0;
    HANDLER_INLINE.lastIndex = 0;
    if (ESQUEMA_PERIGOSO.test(out) || HANDLER_INLINE.test(out)) out = out.replace(/[:=]/g, '');
    ESQUEMA_PERIGOSO.lastIndex = 0;
    HANDLER_INLINE.lastIndex = 0;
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
const NEUTRALISE_NON_HTTP_URL = (value: string): string => {
    const m = value.match(/^\s*([a-z][a-z0-9+.\-]*):/i);
    if (m && !/^https?$/i.test(m[1])) return '';
    return value;
};

// Text type definitions for unified sanitization
export type TextType = 'general' | 'name' | 'description' | 'url' | 'identifier' | 'time';

// Character patterns for different text types (characters to REMOVE)
const TEXT_PATTERNS: Record<TextType, RegExp> = {
    // Names: only letters, spaces, apostrophes, hyphens
    name: /[^a-zA-ZÀ-ÿŀ-ſƀ-ɏ\s'-]/g,
    // General text (títulos, notas, nomes de produto/atividade/planta): letras,
    // números e a pontuação que aparece em texto de venda de verdade —
    // "Geleia 500g", "Feira 12/08, R$ 5,50", "3 un. + frete", "50% off".
    // XSS não depende desta lista: sanitizeHtml() já tirou tags, `javascript:`
    // e `on*=` antes, e o Vue escapa na saída. `<` e `>` continuam fora.
    // O `_` entra na lista (2026-11-19): vários campos de escolha fechada
    // viajam com nome de texto livre — `motivo` é texto em um endpoint e
    // lista em outro ("nao_postado", "valor_diferente", "sem_estoque"). Sem o
    // `_`, "nao_postado" chegava ao Joi como "naopostado" e a tela respondia
    // "Dados de entrada inválidos". Sublinhado não abre nada: não fecha tag
    // nem atributo.
    general: /[^a-zA-ZÀ-ÿŀ-ſƀ-ɏ0-9\s'"\-_.()&,;:!?$%/+*#@ºª°\u2013\u2014]/g,
    // Description: same set as general (longer free text).
    description: /[^a-zA-ZÀ-ÿŀ-ſƀ-ɏ0-9\s'"\-_.()&,;:!?$%/+*#@ºª°\u2013\u2014]/g,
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
export const sanitizeText = (input: string, type: TextType = 'general'): string => {
    if (typeof input !== 'string') return '';

    // Step 0 (url only): judge the scheme on the RAW value, before sanitizeHtml
    // strips "javascript:" and leaves a misleading schemeless remainder
    // ("javascript:alert(1)" → "alert(1)"). Any non-http(s) scheme ⇒ drop it.
    if (type === 'url' && NEUTRALISE_NON_HTTP_URL(input.trim()) === '') return '';

    // Step 1: Remove HTML tags and potential XSS (always applied)
    const cleaned = sanitizeHtml(input);
    
    // Step 2: Apply character whitelist based on text type
    const pattern = TEXT_PATTERNS[type] || TEXT_PATTERNS.general;
    const whitelisted = cleaned.replace(pattern, '');

    // Step 3: Trim whitespace
    const trimmed = validator.trim(whitelisted);

    // Step 4: URL fields — reject any non-http(s) scheme at the scheme level
    // (the character whitelist keeps `:`, so a scheme survives it).
    if (type === 'url') return NEUTRALISE_NON_HTTP_URL(trimmed);

    return trimmed;
};

// Legacy aliases for backward compatibility
export const sanitizeString = (input: string): string => sanitizeText(input, 'general');
export const sanitizeName = (input: string): string => sanitizeText(input, 'name');
export const sanitizePostName = (input: string): string => sanitizeText(input, 'general');

export const sanitizeSlug = (input: string): string => {
    if (typeof input !== 'string') return '';
    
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

export const sanitizePrice = (input: string): string => {
    if (typeof input !== 'string') return '';
    
    // Keep only numbers, comma, and dot
    const whitelisted = input.replace(/[^0-9,.]/g, '');
    
    // Ensure only one decimal separator
    const parts = whitelisted.split(/[,.]/);
    if (parts.length > 2) {
        return parts[0] + ',' + parts[1];
    }
    
    return whitelisted;
};

// File upload validation schemas
export const imageUploadSchema = Joi.object({
    produto_id: Joi.alternatives()
        .try(
            Joi.number().integer().positive(),
            Joi.string().pattern(/^\d+$/).custom((value) => parseInt(value))
        )
        .required()
        .messages({
            'alternatives.match': 'ID do produto deve ser um número inteiro positivo',
            'any.required': 'ID do produto é obrigatório'
        })
});

// Enhanced file validation function
export const validateImageFile = (file: any): { isValid: boolean; errors: string[] } => {
    const errors: string[] = [];
    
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

export const sanitizeEmail = (email: string): string => {
    if (typeof email !== 'string') return '';
    
    // Normalize and sanitize email
    const trimmed = validator.trim(email.toLowerCase());
    return sanitizeHtml(trimmed);
};

export const sanitizeNumeric = (input: any): string | null => {
    if (typeof input === 'number') return input.toString();
    if (typeof input === 'string') {
        // Replace comma with dot for decimal numbers
        const normalized = input.replace(/,/, '.');
        const parsed = parseFloat(normalized);
        return isNaN(parsed) ? null : parsed.toString();
    }
    return null;
};

// Phone sanitization to E.164-like format
export const PHONE_E164_REGEX = /^\+[1-9]\d{7,14}$/; // + followed by 8 to 15 digits total

export const sanitizePhoneE164 = (input: string): string => {
    if (typeof input !== 'string') return '';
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

// Character whitelists for Joi validation
const NOME_WHITELIST = /^[a-zA-ZÀ-ÿŀ-ſƀ-ɏ0-9\s'-]+$/; // Letters, numbers, spaces, apostrophes, hyphens

// Validation schemas
export const usuarioSchema = Joi.object({
    nome: Joi.string()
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
    email: Joi.string()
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
    senha: Joi.string()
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
    website: Joi.string()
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

export const usuarioUpdateSchema = Joi.object({
    nome: Joi.string()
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
    email: Joi.string()
        .email({ minDomainSegments: 2 })
        .trim()
        .lowercase()
        .max(255)
        .optional()
        .messages({
            'string.email': 'Email deve ter um formato válido',
            'string.max': 'Email deve ter no máximo 255 caracteres'
        }),
    website: Joi.string()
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
export const idSchema = Joi.object({
    id: Joi.number()
        .integer()
        .positive()
        .required()
        .messages({
            'number.base': 'ID deve ser um número',
            'number.integer': 'ID deve ser um número inteiro',
            'number.positive': 'ID deve ser positivo'
        })
});

export const uuidSchema = Joi.object({
    id: Joi.string()
        .guid({ version: ['uuidv4'] })
        .required()
        .messages({
            'string.guid': 'ID deve ser um UUID válido',
            'any.required': 'ID é obrigatório'
        })
});

export const userIdSchema = Joi.object({
    userId: Joi.string()
        .guid({ version: ['uuidv4'] })
        .required()
        .messages({
            'string.guid': 'ID do usuário deve ser um UUID válido',
            'any.required': 'ID do usuário é obrigatório'
        })
});

export const postIdSchema = Joi.object({
    postId: Joi.string()
        .uuid()
        .required()
        .messages({
            'string.guid': 'ID do post deve ser um UUID válido',
            'any.required': 'ID do post é obrigatório'
        })
});

// POST /vitrines/visita — origem da visita a uma vitrine pública. Tudo que
// o app manda é opcional menos tipo e slug; o servidor classifica.
export const vitrineVisitaBody = Joi.object({
    vitrine_tipo: Joi.string().valid('usuario', 'grupo').required(),
    vitrine_slug: Joi.string().trim().min(1).max(100).required(),
    produto_id: Joi.string().uuid().allow('', null).optional(),
    referrer: Joi.string().allow('', null).max(2000).optional(),
    host: Joi.string().allow('', null).max(255).optional(),
    utm_source: Joi.string().trim().allow('', null).max(100).optional(),
    utm_medium: Joi.string().trim().allow('', null).max(100).optional(),
    utm_campaign: Joi.string().trim().allow('', null).max(100).optional(),
    visitante_logado: Joi.boolean().optional(),
});

export const usernameSlugSchema = Joi.object({
    username_slug: Joi.string()
        .trim()
        .min(3)
        .max(100)
        .pattern(/^[a-z0-9_-]+$/)
        .invalid(
            // Blacklist existing routes to prevent conflicts
            'register', 'auth', 'usuarios', 'posts', 
            'imagens', 'cep', 'health', 'ping', '__debug', 'me', 'api',
            // Auth routes
            'login', 'logout', 'logout-all', 'profile', 'change-password',
            'verify-email', 'reset-password', 'reset-password-request',
            // 2FA routes
            '2fa', 'setup', 'verify-setup', 'verify-login', 'disable',
            'regenerate-backup-codes', 'status',
            // Reserved/admin terms
            'admin', 'root', 'system', 'moderator', 'mod', 'administrator',
            'api', 'www', 'mail', 'ftp', 'localhost', 'test', 'dev', 'staging',
            'production', 'server', 'database', 'db', 'config', 'settings'
        )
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
export const loginSchema = Joi.object({
    email: Joi.string()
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
    senha: Joi.string()
        .min(1)
        .max(128)
        .required()
        .messages({
            'string.empty': 'Senha é obrigatória',
            'string.max': 'Senha deve ter no máximo 128 caracteres'
        }),
    deviceInfo: Joi.object({
        user_agent: Joi.string().max(500).optional(),
        device_type: Joi.string().max(100).optional(),
        screen_resolution: Joi.string().max(50).optional(),
        screen_color_depth: Joi.number().integer().optional(),
        pixel_ratio: Joi.number().optional(),
        MAC_address: Joi.string().max(100).optional()
    }).optional(),
    captchaToken: Joi.string()
        .min(process.env.NODE_ENV === 'development' ? 10 : 50)
        .max(2048)
        .optional()
        .messages({
            'string.min': 'Captcha token inválido',
            'string.max': 'Captcha token inválido'
        })
});

// New validation schemas for user management
export const changePasswordSchema = Joi.object({
    senhaAtual: Joi.string()
        .min(1)
        .max(128)
        .required()
        .messages({
            'string.empty': 'Senha atual é obrigatória',
            'string.max': 'Senha deve ter no máximo 128 caracteres'
        }),
    novaSenha: Joi.string()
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

/** Primeira senha de quem entrou pelo Google: a mesma regra da nova senha. */
export const cadastrarSenhaSchema = Joi.object({
    novaSenha: changePasswordSchema.extract('novaSenha'),
});


/** Troca forçada da senha temporária: só a senha nova, com a mesma regra das outras trocas. */
export const forceChangePasswordSchema = Joi.object({
    novaSenha: Joi.string()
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

export const passwordResetRequestSchema = Joi.object({
    email: Joi.string()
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

export const passwordResetSchema = Joi.object({
    token: Joi.string().min(16).max(2048).required().messages({
        'string.empty': 'Token é obrigatório',
        'string.min': 'Token inválido',
        'string.max': 'Token muito longo'
    }),
    novaSenha: Joi.string()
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
    metodo: Joi.string().valid('mobile', 'email').optional(),
    codigo: Joi.string().trim().pattern(/^[A-Za-z0-9]{6,8}$/).optional().messages({
        'string.pattern.base': 'Código de verificação inválido'
    }),
});

/** Etapa da redefinição / pedido de código por e-mail: só o link. */
export const passwordResetTokenSchema = Joi.object({
    token: Joi.string().min(16).max(2048).required().messages({
        'string.empty': 'Token é obrigatório',
        'string.min': 'Token inválido',
        'string.max': 'Token muito longo'
    }),
});

/** Entrar com Google: só o ID token do Google Identity Services. */
export const googleLoginSchema = Joi.object({
    credential: Joi.string().trim().min(20).max(4096).required().messages({
        'string.empty': 'Credencial do Google é obrigatória',
        'any.required': 'Credencial do Google é obrigatória',
    }),
});

export const registerSchema = Joi.object({
    email: Joi.string()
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
    senha: Joi.string()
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
    // Para onde a pessoa ia quando criou a conta (cadastro de entregador ou
    // link de corrida). O controller só aproveita os dois caminhos que
    // conhece (destinoDoCadastro); aqui só se limita o tamanho.
    destino: Joi.string().max(100).optional().allow(null, '')
});

// Validation middleware factory
export const validateBody = (schema: Joi.ObjectSchema) => {
    return (req: Request, res: Response, next: NextFunction): void => {
        const { error, value } = schema.validate(req.body, {
            abortEarly: false,
            stripUnknown: true,
            convert: true
        });

        if (error) {
            const errorMessages = error.details.map((detail: any) => detail.message);
            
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

export const validateParams = (schema: Joi.ObjectSchema) => {
    return (req: Request, res: Response, next: NextFunction): void => {
        const { error, value } = schema.validate(req.params, {
            abortEarly: false,
            convert: true
        });

        if (error) {
            const errorMessages = error.details.map((detail: any) => detail.message);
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

// Field-to-text-type mapping for consistent sanitization
const FIELD_TEXT_TYPES: Record<string, TextType> = {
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
export const sanitizeBody = (req: Request, res: Response, next: NextFunction): void => {
    if (req.body) {
        Object.keys(req.body).forEach(key => {
            if (typeof req.body[key] === 'string') {
                // Special handling for email
                if (key === 'email') {
                    req.body[key] = sanitizeEmail(req.body[key]);
                }
                // Special handling for price
                else if (key === 'preco') {
                    req.body[key] = sanitizePrice(req.body[key]);
                }
                // Skip sanitization for sensitive fields (passwords, tokens, URLs) - just trim
                else if (SKIP_SANITIZATION_FIELDS.has(key)) {
                    req.body[key] = req.body[key].trim();
                }
                // Use unified sanitizeText with appropriate type
                else {
                    const textType = FIELD_TEXT_TYPES[key] || 'general';
                    req.body[key] = sanitizeText(req.body[key], textType);
                }
            }
        });
    }
    next();
};

// Rate limiting helpers (for additional security)

// Helper to check if rate limiting is disabled
// Ligado por padrão em production/staging e development; desligado em test.
//   DEV_DISABLE_RATE_LIMIT=true  → desliga, só fora de production/staging
//   TEST_ENABLE_RATE_LIMIT=true  → liga dentro dos testes
// Em production/staging o interruptor DEV_DISABLE_RATE_LIMIT não vale: um flag
// esquecido no .env do servidor tiraria todo freio de força bruta de uma vez.
export const isRateLimitingDisabled = (): boolean => {
    const forceEnable = (process.env.TEST_ENABLE_RATE_LIMIT || '').toLowerCase() === 'true';
    if (forceEnable) return false;
    if (process.env.NODE_ENV === 'test') return true;
    const isProd = process.env.NODE_ENV === 'production' || process.env.NODE_ENV === 'staging';
    return !isProd && (process.env.DEV_DISABLE_RATE_LIMIT || '').toLowerCase() === 'true';
};

/**
 * A chave de contagem de um IP (A07-4, revisão de 2026-12-21).
 *
 * IPv4: o próprio endereço. IPv6: o bloco /64 — os quatro primeiros grupos.
 * Uma conexão de casa ou um servidor alugado recebe um /64 INTEIRO (2^64
 * endereços); contando pelo endereço exato, quem trocava de endereço a cada
 * pedido nunca chegava a limite nenhum (cadastro, login, redefinição, código
 * por e-mail…).
 */
export const chaveDoIP = (ip: string | null | undefined): string => {
    const v = (ip ?? '').trim().toLowerCase();
    if (!v) return 'unknown';
    const v4 = v.startsWith('::ffff:') && v.includes('.') ? v.slice(7) : v;
    if (!v4.includes(':')) return v4;
    const [antes, depois = ''] = v4.split('::');
    const cabeca = antes ? antes.split(':') : [];
    const cauda = v4.includes('::') ? (depois ? depois.split(':') : []) : [];
    const meio = v4.includes('::') ? Array(Math.max(0, 8 - cabeca.length - cauda.length)).fill('0') : [];
    const grupos = [...cabeca, ...meio, ...cauda].map((g) => g.replace(/^0+(?=.)/, ''));
    return grupos.slice(0, 4).join(':') + '::/64';
};

/**
 * Os contadores dos limitadores. Antes cada um era um Map que só crescia: a
 * entrada vencida de um IP ficava lá até o processo reiniciar. Uma varredura
 * por minuto apaga o que venceu.
 */
type Contagem = { count: number; resetTime: number };
const mapasDeContagem: Array<Map<string, Contagem>> = [];
const novoMapaDeContagem = (): Map<string, Contagem> => {
    const m = new Map<string, Contagem>();
    mapasDeContagem.push(m);
    return m;
};
export const varrerContagensVencidas = (agora: number = Date.now()): number => {
    let apagadas = 0;
    for (const m of mapasDeContagem) {
        for (const [chave, dado] of m) {
            if (agora > dado.resetTime) { m.delete(chave); apagadas++; }
        }
    }
    return apagadas;
};
setInterval(() => varrerContagensVencidas(), 60_000).unref();

// IP-based rate limiter - for public/unauthenticated endpoints
/**
 * @param opts.countOnlyFailures — a 2xx response gives the slot back. For the
 *   login limiter: many people share one public IP (carrier CGNAT in the
 *   countryside, one router at the association's hall), so counting
 *   SUCCESSFUL logins would lock a whole group out during an in-person
 *   onboarding. Brute force is what this guards, and brute force fails.
 */
export const createIPRateLimiter = (windowMs: number, max: number, message: string, opts: { countOnlyFailures?: boolean } = {}) => {
    if (isRateLimitingDisabled()) {
        return (_req: Request, _res: Response, next: NextFunction): void => next();
    }

    const requests = novoMapaDeContagem();
    
    return (req: Request, res: Response, next: NextFunction): void => {
        const clientIP = chaveDoIP(getClientIP(req));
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
                if (res.statusCode >= 200 && res.statusCode < 300 && entry.count > 0) entry.count--;
            });
        }
        next();
    };
};

// User-based rate limiter - for authenticated endpoints
export const createUserRateLimiter = (windowMs: number, max: number, message: string) => {
    if (isRateLimitingDisabled()) {
        return (_req: Request, _res: Response, next: NextFunction): void => next();
    }

    const requests = novoMapaDeContagem();
    
    return (req: Request, res: Response, next: NextFunction): void => {
        if (!req.user) {
            res.status(401).json({ 
                error: 'Autenticação necessária',
                details: ['Este endpoint requer autenticação']
            });
            return;
        }
        
        const userKey = `user:${req.user!.id}`;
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

// Hybrid rate limiter - checks both IP and user ID limits
export const createHybridRateLimiter = (
    windowMs: number, 
    maxPerUser: number, 
    maxPerIP: number, 
    messageUser: string, 
    messageIP: string
) => {
    if (isRateLimitingDisabled()) {
        return (_req: Request, _res: Response, next: NextFunction): void => next();
    }

    const userRequests = novoMapaDeContagem();
    const ipRequests = novoMapaDeContagem();
    
    return (req: Request, res: Response, next: NextFunction): void => {
        const clientIP = chaveDoIP(getClientIP(req));
        const now = Date.now();
        
        // Check IP limit (always)
        const ipData = ipRequests.get(clientIP);
        if (!ipData || now > ipData.resetTime) {
            ipRequests.set(clientIP, { count: 1, resetTime: now + windowMs });
        } else {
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
            const userKey = `user:${req.user!.id}`;
            const userData = userRequests.get(userKey);
            
            if (!userData || now > userData.resetTime) {
                userRequests.set(userKey, { count: 1, resetTime: now + windowMs });
            } else {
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

// Legacy compatibility - defaults to IP-based rate limiting
export const createRateLimiter = createIPRateLimiter;

// Global fallback rate limiter — applied to every route.
// Generous limits so normal usage is never affected; stops scrapers and abuse.
// Per-route limiters are stricter and fire before this one reaches its ceiling.
//   IP  : 200 req / min  (covers unauthenticated clients and shared NAT)
//   User: 300 req / min  (covers heavy authenticated browsing)
export const globalRateLimiter = createHybridRateLimiter(
    60 * 1000,   // 1-minute window
    300,         // max per user
    200,         // max per IP
    'Muitas requisições. Aguarde um momento e tente novamente.',
    'Muitas requisições deste IP. Aguarde um momento e tente novamente.',
);
