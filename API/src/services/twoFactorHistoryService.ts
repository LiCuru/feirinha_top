/**
 * Helpers for reading and writing two_factor_enabled / two_factor_required
 * via their historical tables (usuario_two_factor_enabled,
 * usuario_two_factor_required), mirroring the pattern used by
 * usuario_password and usuario_nomes.
 *
 * "Current" value = the latest record ordered by modified_at DESC.
 */

import { prisma } from '../prismaClient';

// ── read helpers ────────────────────────────────────────────────────────────

export async function getTwoFactorEnabled(usuarioId: string): Promise<boolean> {
    const row = await prisma.usuarioTwoFactorEnabled.findFirst({
        where: { usuario_id: usuarioId },
        orderBy: { modified_at: 'desc' },
        select: { enabled: true },
    });
    if (row !== null) return row.enabled;
    // No history row yet — fall back to presence of the TOTP secret on the user row.
    const user = await prisma.usuario.findUnique({
        where: { id: usuarioId },
        select: { two_factor_secret: true },
    });
    return user?.two_factor_secret != null;
}

export async function getTwoFactorRequired(usuarioId: string): Promise<boolean> {
    const row = await prisma.usuarioTwoFactorRequired.findFirst({
        where: { usuario_id: usuarioId },
        orderBy: { modified_at: 'desc' },
        select: { required: true },
    });
    return row?.required ?? false;
}

/**
 * Fetch both flags in a single call (two parallel queries).
 */
export async function getTwoFactorStatus(
    usuarioId: string,
): Promise<{ enabled: boolean; required: boolean }> {
    const [enabledRow, requiredRow, user] = await Promise.all([
        prisma.usuarioTwoFactorEnabled.findFirst({
            where: { usuario_id: usuarioId },
            orderBy: { modified_at: 'desc' },
            select: { enabled: true },
        }),
        prisma.usuarioTwoFactorRequired.findFirst({
            where: { usuario_id: usuarioId },
            orderBy: { modified_at: 'desc' },
            select: { required: true },
        }),
        prisma.usuario.findUnique({
            where: { id: usuarioId },
            select: { two_factor_secret: true },
        }),
    ]);
    const enabled = enabledRow !== null
        ? enabledRow.enabled
        : user?.two_factor_secret != null;
    return {
        enabled,
        required: requiredRow?.required ?? false,
    };
}

// ── write helpers ────────────────────────────────────────────────────────────

/**
 * Insert a new history row for two_factor_enabled.
 * modifiedBy = the user (or admin) who triggered the change.
 */
export async function setTwoFactorEnabled(
    usuarioId: string,
    enabled: boolean,
    modifiedBy: string,
): Promise<void> {
    await prisma.usuarioTwoFactorEnabled.create({
        data: { usuario_id: usuarioId, enabled, modified_by: modifiedBy },
    });
}

/**
 * Insert a new history row for two_factor_required.
 * modifiedBy = the admin (or system) who triggered the change.
 */
export async function setTwoFactorRequired(
    usuarioId: string,
    required: boolean,
    modifiedBy: string,
): Promise<void> {
    await prisma.usuarioTwoFactorRequired.create({
        data: { usuario_id: usuarioId, required, modified_by: modifiedBy },
    });
}
