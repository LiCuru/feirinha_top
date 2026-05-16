import { prisma } from '../prismaClient';
import { ValidationError, ConflictError } from '../middleware/errorHandler';
import { isReservedSlug } from './reservedSlugs';

const SLUG_REGEX = /^[a-z0-9-]+$/;

export interface SlugOwner {
    excludeUserId?: string;
    excludeGroupId?: string;
}

/**
 * Validate a slug and assert it is globally available — a slug is shared across
 * the usuario and grupo namespaces, so no user or group may reuse another's.
 * Throws ValidationError (malformed) or ConflictError (reserved / taken).
 * Returns the normalized (trimmed, lowercased) slug.
 */
export async function assertSlugAvailable(rawSlug: string, owner: SlugOwner = {}): Promise<string> {
    const normalized = (rawSlug ?? '').trim().toLowerCase();

    if (normalized.length < 2) {
        throw new ValidationError('Slug deve ter ao menos 2 caracteres');
    }
    if (normalized.length > 100) {
        throw new ValidationError('Slug muito longo (máximo 100 caracteres)');
    }
    if (!SLUG_REGEX.test(normalized)) {
        throw new ValidationError('Slug deve conter apenas letras minúsculas, números e hifens');
    }
    if (isReservedSlug(normalized)) {
        throw new ConflictError('Este slug é reservado pelo sistema e não pode ser usado');
    }

    const userWithSlug = await prisma.usuario.findUnique({
        where: { username_slug: normalized },
        select: { id: true },
    });
    if (userWithSlug && userWithSlug.id !== owner.excludeUserId) {
        throw new ConflictError('Este slug já está em uso');
    }

    const groupWithSlug = await prisma.grupo.findUnique({
        where: { username_slug: normalized },
        select: { id: true },
    });
    if (groupWithSlug && groupWithSlug.id !== owner.excludeGroupId) {
        throw new ConflictError('Este slug já está em uso');
    }

    return normalized;
}
