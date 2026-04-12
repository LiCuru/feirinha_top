/**
 * Helpers for reading and writing 2FA enabled/required status via history tables.
 *
 * Each of the four tables (mobile_enabled, mobile_required, email_enabled, email_required)
 * is append-only. The "current" value is the most-recent row ordered by activated_at DESC
 * (falling back to id for rows with null activated_at).
 *
 * Terminology:
 *   mobile = authenticator-app (TOTP) 2FA
 *   email  = email OTP 2FA
 */

import { prisma } from '../prismaClient';

// ── Shared column shape ───────────────────────────────────────────────────────

interface EnabledRow  { enabled:  boolean }
interface RequiredRow { required: boolean }

// ── Mobile (TOTP) ─────────────────────────────────────────────────────────────

export async function getMobileEnabled(usuarioId: string): Promise<boolean> {
    const row = await prisma.usuarioTwoFactorMobileEnabled.findFirst({
        where:   { usuario_id: usuarioId },
        orderBy: { activated_at: 'desc' },
        select:  { enabled: true },
    });
    if (row !== null) return row.enabled;
    // Legacy fallback: presence of a TOTP secret means mobile 2FA was enabled.
    const user = await prisma.usuario.findUnique({
        where:  { id: usuarioId },
        select: { two_factor_secret: true },
    });
    return user?.two_factor_secret != null;
}

export async function getMobileRequired(usuarioId: string): Promise<boolean> {
    const row = await prisma.usuarioTwoFactorMobileRequired.findFirst({
        where:   { usuario_id: usuarioId },
        orderBy: { activated_at: 'desc' },
        select:  { required: true },
    });
    return row?.required ?? false;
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
    const row = await prisma.usuarioTwoFactorEmailEnabled.findFirst({
        where:   { usuario_id: usuarioId },
        orderBy: { activated_at: 'desc' },
        select:  { enabled: true },
    });
    return row?.enabled ?? false;
}

export async function getEmailTwoFactorRequired(usuarioId: string): Promise<boolean> {
    const row = await prisma.usuarioTwoFactorEmailRequired.findFirst({
        where:   { usuario_id: usuarioId },
        orderBy: { activated_at: 'desc' },
        select:  { required: true },
    });
    return row?.required ?? false;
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

export async function setEmailTwoFactorRequired(
    usuarioId:  string,
    required:   boolean,
    changedBy:  string,
): Promise<void> {
    const now = new Date();
    await prisma.usuarioTwoFactorEmailRequired.create({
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
 * Returns true if the user is required to use any 2FA method
 * (mobile OR email required flag is set).
 */
export async function getTwoFactorRequired(usuarioId: string): Promise<boolean> {
    const [mobile, email] = await Promise.all([
        getMobileRequired(usuarioId),
        getEmailTwoFactorRequired(usuarioId),
    ]);
    return mobile || email;
}

/**
 * Full status snapshot for one user.
 */
export async function getTwoFactorStatus(usuarioId: string): Promise<{
    mobile_enabled:  boolean;
    mobile_required: boolean;
    email_enabled:   boolean;
    email_required:  boolean;
    /** true when either method is enabled */
    enabled:         boolean;
    /** true when either method is required */
    required:        boolean;
}> {
    const [mobileEnabledRow, mobileRequiredRow, emailEnabledRow, emailRequiredRow, user] =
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
            prisma.usuarioTwoFactorEmailRequired.findFirst({
                where: { usuario_id: usuarioId }, orderBy: { activated_at: 'desc' }, select: { required: true },
            }),
            prisma.usuario.findUnique({ where: { id: usuarioId }, select: { two_factor_secret: true } }),
        ]);

    const mobile_enabled  = mobileEnabledRow  !== null ? mobileEnabledRow.enabled   : user?.two_factor_secret != null;
    const mobile_required = mobileRequiredRow?.required ?? false;
    const email_enabled   = emailEnabledRow?.enabled    ?? false;
    const email_required  = emailRequiredRow?.required  ?? false;

    return {
        mobile_enabled,
        mobile_required,
        email_enabled,
        email_required,
        enabled:  mobile_enabled  || email_enabled,
        required: mobile_required || email_required,
    };
}

// ── Back-compat aliases used by existing callers ──────────────────────────────
// These delegate to the mobile variants so callers that haven't been updated yet
// continue to work without changes.

/** @deprecated Use setMobileEnabled */
export const setTwoFactorEnabled = setMobileEnabled;

/** @deprecated Use setMobileRequired */
export const setTwoFactorRequired = setMobileRequired;
