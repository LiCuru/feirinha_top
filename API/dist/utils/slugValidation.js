"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.assertSlugAvailable = assertSlugAvailable;
const prismaClient_1 = require("../prismaClient");
const errorHandler_1 = require("../middleware/errorHandler");
const reservedSlugs_1 = require("./reservedSlugs");
const SLUG_REGEX = /^[a-z0-9-]+$/;
/**
 * Validate a slug and assert it is globally available — a slug is shared across
 * the usuario and grupo namespaces, so no user or group may reuse another's.
 * Throws ValidationError (malformed) or ConflictError (reserved / taken).
 * Returns the normalized (trimmed, lowercased) slug.
 */
async function assertSlugAvailable(rawSlug, owner = {}) {
    const normalized = (rawSlug ?? '').trim().toLowerCase();
    if (normalized.length < 2) {
        throw new errorHandler_1.ValidationError('Slug deve ter ao menos 2 caracteres');
    }
    if (normalized.length > 100) {
        throw new errorHandler_1.ValidationError('Slug muito longo (máximo 100 caracteres)');
    }
    if (!SLUG_REGEX.test(normalized)) {
        throw new errorHandler_1.ValidationError('Slug deve conter apenas letras minúsculas, números e hifens');
    }
    if ((0, reservedSlugs_1.isReservedSlug)(normalized)) {
        throw new errorHandler_1.ConflictError('Este slug é reservado pelo sistema e não pode ser usado');
    }
    const userWithSlug = await prismaClient_1.prisma.usuario.findUnique({
        where: { username_slug: normalized },
        select: { id: true },
    });
    if (userWithSlug && userWithSlug.id !== owner.excludeUserId) {
        throw new errorHandler_1.ConflictError('Este slug já está em uso');
    }
    const groupWithSlug = await prismaClient_1.prisma.grupo.findUnique({
        where: { username_slug: normalized },
        select: { id: true },
    });
    if (groupWithSlug && groupWithSlug.id !== owner.excludeGroupId) {
        throw new errorHandler_1.ConflictError('Este slug já está em uso');
    }
    return normalized;
}
//# sourceMappingURL=slugValidation.js.map