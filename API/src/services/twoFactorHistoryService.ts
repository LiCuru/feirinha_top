/**
 * Helpers for reading and writing 2FA enabled/required status via history tables.
 *
 * Each of the three tables (mobile_enabled, mobile_required, email_enabled)
 * is append-only. The "current" value is the most-recent row, ordered by
 * COALESCE(activated_at, cancelled_at) DESC so that disable rows (which only
 * have cancelled_at set) sort correctly alongside enable rows.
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
    await prisma.usuarioTwoFactorMobileEnabled.create({
        data: {
            usuario_id:   usuarioId,
            enabled,
            activated_by: enabled  ? changedBy : null,
            activated_at: enabled  ? now       : null,
            cancelled_by: !enabled ? changedBy : null,
            cancelled_at: !enabled ? now       : null,
        },
    });
}

export async function setMobileRequired(
    usuarioId:  string,
    required:   boolean,
    changedBy:  string,
): Promise<void> {
    const now = new Date();
    await prisma.usuarioTwoFactorMobileRequired.create({
        data: {
            usuario_id:   usuarioId,
            required,
            activated_by: required  ? changedBy : null,
            activated_at: required  ? now       : null,
            cancelled_by: !required ? changedBy : null,
            cancelled_at: !required ? now       : null,
        },
    });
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
    await prisma.usuarioTwoFactorEmailEnabled.create({
        data: {
            usuario_id:   usuarioId,
            enabled,
            activated_by: enabled  ? changedBy : null,
            activated_at: enabled  ? now       : null,
            cancelled_by: !enabled ? changedBy : null,
            cancelled_at: !enabled ? now       : null,
        },
    });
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
    const [mobileEnabledRow, mobileRequiredRow, emailEnabledRow, user] =
        await Promise.all([
            prisma.usuarioTwoFactorMobileEnabled.findFirst({
                where: { usuario_id: usuarioId }, orderBy: { activated_at: 'desc' }, select: { enabled: true },
            }),
            prisma.usuarioTwoFactorMobileRequired.findFirst({
                where: { usuario_id: usuarioId }, orderBy: { activated_at: 'desc' }, select: { required: true },
            }),
            prisma.usuarioTwoFactorEmailEnabled.findFirst({
                where: { usuario_id: usuarioId }, orderBy: { activated_at: 'desc' }, select: { enabled: true },
            }),
            prisma.usuario.findUnique({ where: { id: usuarioId }, select: { two_factor_secret: true } }),
        ]);

    const mobile_enabled  = mobileEnabledRow  !== null ? mobileEnabledRow.enabled  : user?.two_factor_secret != null;
    const mobile_required = mobileRequiredRow?.required ?? false;
    const email_enabled   = emailEnabledRow?.enabled    ?? false;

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
