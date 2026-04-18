/**
 * Helpers for reading and writing 2FA enabled/required status via history tables.
 *
 * Each of the three tables (mobile_enabled, mobile_required, email_enabled)
 * tracks the history of changes. When enabling/enforcing, a new row is created
 * with activated_at set. When disabling/cancelling, the existing active row is
 * updated with cancelled_at set. This prevents duplicate rows for cancel operations.
 *
 * The "current" value is the most-recent row, ordered by
 * COALESCE(activated_at, cancelled_at) DESC.
 *
 * Terminology:
 *   mobile = authenticator-app (TOTP) 2FA
 *   email  = email OTP 2FA (no "required" policy — users self-activate)
 */

import { prisma } from '../prismaClient';

// ── Mobile (TOTP) ─────────────────────────────────────────────────────────────

export async function getMobileEnabled(usuarioId: string): Promise<boolean> {
    const rows = await prisma.$queryRaw<{ enabled: boolean }[]>`
        SELECT enabled FROM usuario_two_factor_mobile_enabled
        WHERE usuario_id = ${usuarioId}::uuid
        ORDER BY COALESCE(activated_at, cancelled_at) DESC NULLS LAST
        LIMIT 1
    `;
    if (rows.length > 0) return rows[0].enabled;
    // Legacy fallback: presence of a TOTP secret means mobile 2FA was enabled.
    const user = await prisma.usuario.findUnique({
        where:  { id: usuarioId },
        select: { two_factor_secret: true },
    });
    return user?.two_factor_secret != null;
}

export async function getMobileRequired(usuarioId: string): Promise<boolean> {
    const rows = await prisma.$queryRaw<{ required: boolean }[]>`
        SELECT required FROM usuario_two_factor_mobile_required
        WHERE usuario_id = ${usuarioId}::uuid
        ORDER BY COALESCE(activated_at, cancelled_at) DESC NULLS LAST
        LIMIT 1
    `;
    return rows[0]?.required ?? false;
}

export async function setMobileEnabled(
    usuarioId:   string,
    enabled:     boolean,
    changedBy:   string,
): Promise<void> {
    const now = new Date();
    
    if (enabled) {
        // Enabling: create a new row
        await prisma.usuarioTwoFactorMobileEnabled.create({
            data: {
                usuario_id:   usuarioId,
                enabled:      true,
                activated_by: changedBy,
                activated_at: now,
                cancelled_by: null,
                cancelled_at: null,
            },
        });
    } else {
        // Disabling: update the existing active row
        const activeRows = await prisma.$queryRaw<{ id: string }[]>`
            SELECT id FROM usuario_two_factor_mobile_enabled
            WHERE usuario_id = ${usuarioId}::uuid
              AND enabled = true
              AND cancelled_at IS NULL
            ORDER BY activated_at DESC NULLS LAST
            LIMIT 1
        `;
        
        if (activeRows.length > 0) {
            await prisma.usuarioTwoFactorMobileEnabled.update({
                where: { id: activeRows[0].id },
                data: {
                    cancelled_by: changedBy,
                    cancelled_at: now,
                },
            });
        }
        // If no active row exists, do nothing (already disabled or never enabled)
    }
}

export async function setMobileRequired(
    usuarioId:  string,
    required:   boolean,
    changedBy:  string,
): Promise<void> {
    const now = new Date();
    
    if (required) {
        // Enforcing requirement: create a new row
        await prisma.usuarioTwoFactorMobileRequired.create({
            data: {
                usuario_id:   usuarioId,
                required:     true,
                activated_by: changedBy,
                activated_at: now,
                cancelled_by: null,
                cancelled_at: null,
            },
        });
    } else {
        // Cancelling requirement: update the existing active row
        const activeRows = await prisma.$queryRaw<{ id: string }[]>`
            SELECT id FROM usuario_two_factor_mobile_required
            WHERE usuario_id = ${usuarioId}::uuid
              AND required = true
              AND cancelled_at IS NULL
            ORDER BY activated_at DESC NULLS LAST
            LIMIT 1
        `;
        
        if (activeRows.length > 0) {
            await prisma.usuarioTwoFactorMobileRequired.update({
                where: { id: activeRows[0].id },
                data: {
                    cancelled_by: changedBy,
                    cancelled_at: now,
                },
            });
        }
        // If no active row exists, do nothing (already cancelled or never required)
    }
}

// ── Email OTP ─────────────────────────────────────────────────────────────────

export async function getEmailTwoFactorEnabled(usuarioId: string): Promise<boolean> {
    const rows = await prisma.$queryRaw<{ enabled: boolean }[]>`
        SELECT enabled FROM usuario_two_factor_email_enabled
        WHERE usuario_id = ${usuarioId}::uuid
        ORDER BY COALESCE(activated_at, cancelled_at) DESC NULLS LAST
        LIMIT 1
    `;
    return rows[0]?.enabled ?? false;
}

export async function setEmailTwoFactorEnabled(
    usuarioId:  string,
    enabled:    boolean,
    changedBy:  string,
): Promise<void> {
    const now = new Date();
    
    if (enabled) {
        // Enabling: create a new row
        await prisma.usuarioTwoFactorEmailEnabled.create({
            data: {
                usuario_id:   usuarioId,
                enabled:      true,
                activated_by: changedBy,
                activated_at: now,
                cancelled_by: null,
                cancelled_at: null,
            },
        });
    } else {
        // Disabling: update the existing active row
        const activeRows = await prisma.$queryRaw<{ id: string }[]>`
            SELECT id FROM usuario_two_factor_email_enabled
            WHERE usuario_id = ${usuarioId}::uuid
              AND enabled = true
              AND cancelled_at IS NULL
            ORDER BY activated_at DESC NULLS LAST
            LIMIT 1
        `;
        
        if (activeRows.length > 0) {
            await prisma.usuarioTwoFactorEmailEnabled.update({
                where: { id: activeRows[0].id },
                data: {
                    cancelled_by: changedBy,
                    cancelled_at: now,
                },
            });
        }
        // If no active row exists, do nothing (already disabled or never enabled)
    }
}

// ── Combined read helpers ─────────────────────────────────────────────────────

/**
 * Returns true if the user has *any* 2FA method currently enabled
 * (mobile TOTP OR email OTP).
 */
export async function getTwoFactorEnabled(usuarioId: string): Promise<boolean> {
    const [mobile, email] = await Promise.all([
        getMobileEnabled(usuarioId),
        getEmailTwoFactorEnabled(usuarioId),
    ]);
    return mobile || email;
}

/**
 * Returns true if the user is required to use mobile 2FA.
 * Email 2FA has no "required" policy — users activate it themselves.
 */
export async function getTwoFactorRequired(usuarioId: string): Promise<boolean> {
    return getMobileRequired(usuarioId);
}

/**
 * Full status snapshot for one user.
 */
export async function getTwoFactorStatus(usuarioId: string): Promise<{
    mobile_enabled:  boolean;
    mobile_required: boolean;
    email_enabled:   boolean;
    /** true when either method is enabled */
    enabled:         boolean;
    /** true when mobile 2FA is required */
    required:        boolean;
}> {
    const [mobile_enabled, mobile_required, email_enabled] = await Promise.all([
        getMobileEnabled(usuarioId),
        getMobileRequired(usuarioId),
        getEmailTwoFactorEnabled(usuarioId),
    ]);

    return {
        mobile_enabled,
        mobile_required,
        email_enabled,
        enabled:  mobile_enabled || email_enabled,
        required: mobile_required,
    };
}

// ── Back-compat aliases used by existing callers ──────────────────────────────

/** @deprecated Use setMobileEnabled */
export const setTwoFactorEnabled = setMobileEnabled;

/** @deprecated Use setMobileRequired */
export const setTwoFactorRequired = setMobileRequired;
