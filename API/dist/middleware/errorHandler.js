"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.asyncHandler = exports.handleServiceError = exports.ConflictError = exports.NotFoundError = exports.TooManyRequestsError = exports.EmailNotVerifiedError = exports.ForbiddenError = exports.UnauthorizedError = exports.ValidationError = exports.AppError = void 0;
/**
 * Custom application error class
 * Extends Error to include HTTP status code and optional error code
 */
class AppError extends Error {
    constructor(statusCode, message, code, details) {
        super(message);
        this.statusCode = statusCode;
        this.message = message;
        this.code = code;
        this.details = details;
        this.name = 'AppError';
        Error.captureStackTrace(this, this.constructor);
    }
}
exports.AppError = AppError;
/**
 * Validation error (400)
 */
class ValidationError extends AppError {
    constructor(message, details) {
        super(400, message, 'VALIDATION_ERROR', details);
        this.name = 'ValidationError';
    }
}
exports.ValidationError = ValidationError;
/**
 * Unauthorized error (401)
 */
class UnauthorizedError extends AppError {
    constructor(message = 'Não autorizado') {
        super(401, message, 'UNAUTHORIZED');
        this.name = 'UnauthorizedError';
    }
}
exports.UnauthorizedError = UnauthorizedError;
/**
 * Forbidden error (403)
 */
class ForbiddenError extends AppError {
    constructor(message = 'Acesso negado') {
        super(403, message, 'FORBIDDEN');
        this.name = 'ForbiddenError';
    }
}
exports.ForbiddenError = ForbiddenError;
/**
 * Email not verified error (403)
 */
class EmailNotVerifiedError extends AppError {
    constructor() {
        super(403, 'Email não verificado. Verifique seu email para fazer login.', 'EMAIL_NOT_VERIFIED');
        this.name = 'EmailNotVerifiedError';
    }
}
exports.EmailNotVerifiedError = EmailNotVerifiedError;
/**
 * Too many requests error (429) - for account/device/IP throttling
 */
class TooManyRequestsError extends AppError {
    constructor(message = 'Muitas tentativas. Tente novamente mais tarde.', retryAfterSeconds) {
        super(429, message, 'TOO_MANY_ATTEMPTS');
        this.retryAfterSeconds = retryAfterSeconds;
        this.name = 'TooManyRequestsError';
    }
}
exports.TooManyRequestsError = TooManyRequestsError;
/**
 * Not found error (404)
 */
class NotFoundError extends AppError {
    constructor(resource = 'Recurso') {
        super(404, `${resource} não encontrado.`, 'NOT_FOUND');
        this.name = 'NotFoundError';
    }
}
exports.NotFoundError = NotFoundError;
/**
 * Conflict error (409) - for duplicate resources
 */
class ConflictError extends AppError {
    constructor(message = 'Recurso já existe') {
        super(409, message, 'CONFLICT');
        this.name = 'ConflictError';
    }
}
exports.ConflictError = ConflictError;
/**
 * Centralized error handler for controllers
 * Handles AppError instances and Prisma errors
 */
const handleServiceError = (error, res) => {
    console.error('Service error:', error);
    // Handle custom AppError instances
    if (error instanceof AppError) {
        res.status(error.statusCode).json({
            error: error.message,
            code: error.code,
            details: error.details,
            ...(error instanceof TooManyRequestsError && error.retryAfterSeconds != null
                ? { retryAfter: error.retryAfterSeconds }
                : {})
        });
        return;
    }
    // Handle Prisma specific errors
    if (error.code === 'P2002') {
        // Unique constraint violation
        const field = error.meta?.target?.[0] || 'campo';
        res.status(409).json({
            error: `${field === 'email' ? 'Email' : 'Valor'} já está em uso.`,
            code: 'DUPLICATE_ENTRY'
        });
        return;
    }
    if (error.code === 'P2025') {
        // Record not found
        res.status(404).json({
            error: 'Recurso não encontrado.',
            code: 'NOT_FOUND'
        });
        return;
    }
    if (error.code === 'P2003') {
        // Foreign key constraint failed
        res.status(400).json({
            error: 'Operação inválida: referência a recurso inexistente.',
            code: 'INVALID_REFERENCE'
        });
        return;
    }
    // Handle validation errors from services (plain Error with message)
    if (error.message && (error.message.includes('deve ter') ||
        error.message.includes('inválido') ||
        error.message.includes('obrigatório') ||
        error.message.includes('caracteres') ||
        error.message.includes('formato'))) {
        res.status(400).json({
            error: 'Dados inválidos',
            details: [error.message],
            code: 'VALIDATION_ERROR'
        });
        return;
    }
    // Handle "not found" errors (404)
    if (error.message && error.message.includes('não encontrada')) {
        res.status(404).json({
            error: error.message,
            code: 'NOT_FOUND'
        });
        return;
    }
    // Handle "already exists" errors (400)
    if (error.message && error.message.includes('Já existe')) {
        res.status(400).json({
            error: error.message,
            code: 'ALREADY_EXISTS'
        });
        return;
    }
    // Default internal server error
    res.status(500).json({
        error: 'Erro interno do servidor.',
        code: 'INTERNAL_ERROR'
    });
};
exports.handleServiceError = handleServiceError;
/**
 * Helper to wrap async route handlers with error handling
 * Usage: router.get('/path', asyncHandler(async (req, res) => { ... }))
 */
const asyncHandler = (fn) => {
    return (req, res, next) => {
        Promise.resolve(fn(req, res, next)).catch(next);
    };
};
exports.asyncHandler = asyncHandler;
//# sourceMappingURL=errorHandler.js.map