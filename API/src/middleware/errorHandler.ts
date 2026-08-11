import { Response } from 'express';

/**
 * Custom application error class
 * Extends Error to include HTTP status code and optional error code
 */
export class AppError extends Error {
    constructor(
        public statusCode: number,
        public message: string,
        public code?: string,
        public details?: string[]
    ) {
        super(message);
        this.name = 'AppError';
        Error.captureStackTrace(this, this.constructor);
    }
}

/**
 * Validation error (400)
 */
export class ValidationError extends AppError {
    constructor(message: string, details?: string[]) {
        super(400, message, 'VALIDATION_ERROR', details);
        this.name = 'ValidationError';
    }
}

/**
 * Unauthorized error (401)
 */
export class UnauthorizedError extends AppError {
    constructor(message: string = 'Não autorizado') {
        super(401, message, 'UNAUTHORIZED');
        this.name = 'UnauthorizedError';
    }
}

/**
 * Forbidden error (403)
 */
export class ForbiddenError extends AppError {
    constructor(message: string = 'Acesso negado') {
        super(403, message, 'FORBIDDEN');
        this.name = 'ForbiddenError';
    }
}

/**
 * Email not verified error (403)
 */
export class EmailNotVerifiedError extends AppError {
    constructor() {
        super(403, 'Email não verificado. Verifique seu email para fazer login.', 'EMAIL_NOT_VERIFIED');
        this.name = 'EmailNotVerifiedError';
    }
}

/**
 * Too many requests error (429) - for account/device/IP throttling
 */
export class TooManyRequestsError extends AppError {
    constructor(
        message: string = 'Muitas tentativas. Tente novamente mais tarde.',
        public retryAfterSeconds?: number
    ) {
        super(429, message, 'TOO_MANY_ATTEMPTS');
        this.name = 'TooManyRequestsError';
    }
}

/**
 * Not found error (404)
 */
export class NotFoundError extends AppError {
    constructor(resource: string = 'Recurso') {
        super(404, `${resource} não encontrado.`, 'NOT_FOUND');
        this.name = 'NotFoundError';
    }
}

/**
 * Conflict error (409) - for duplicate resources
 */
export class ConflictError extends AppError {
    constructor(message: string = 'Recurso já existe') {
        super(409, message, 'CONFLICT');
        this.name = 'ConflictError';
    }
}

/**
 * Centralized error handler for controllers
 * Handles AppError instances and Prisma errors
 */
export const handleServiceError = (error: any, res: Response): void => {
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
    if (error.message && (
        error.message.includes('deve ter') ||
        error.message.includes('inválido') ||
        error.message.includes('obrigatório') ||
        error.message.includes('caracteres') ||
        error.message.includes('formato')
    )) {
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

/**
 * Helper to wrap async route handlers with error handling
 * Usage: router.get('/path', asyncHandler(async (req, res) => { ... }))
 */
export const asyncHandler = (fn: Function) => {
    return (req: any, res: any, next: any) => {
        Promise.resolve(fn(req, res, next)).catch(next);
    };
};
