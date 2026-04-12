"use strict";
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
Object.defineProperty(exports, "__esModule", { value: true });
exports.setTwoFactorRequired = exports.setTwoFactorEnabled = void 0;
exports.getMobileEnabled = getMobileEnabled;
exports.getMobileRequired = getMobileRequired;
exports.setMobileEnabled = setMobileEnabled;
exports.setMobileRequired = setMobileRequired;
exports.getEmailTwoFactorEnabled = getEmailTwoFactorEnabled;
exports.getEmailTwoFactorRequired = getEmailTwoFactorRequired;
exports.setEmailTwoFactorEnabled = setEmailTwoFactorEnabled;
exports.setEmailTwoFactorRequired = setEmailTwoFactorRequired;
exports.getTwoFactorEnabled = getTwoFactorEnabled;
exports.getTwoFactorRequired = getTwoFactorRequired;
exports.getTwoFactorStatus = getTwoFactorStatus;
const prismaClient_1 = require("../prismaClient");
// ── Mobile (TOTP) ─────────────────────────────────────────────────────────────
async function getMobileEnabled(usuarioId) {
    const row = await prismaClient_1.prisma.usuarioTwoFactorMobileEnabled.findFirst({
        where: { usuario_id: usuarioId },
        orderBy: { activated_at: 'desc' },
        select: { enabled: true },
    });
    if (row !== null)
        return row.enabled;
    // Legacy fallback: presence of a TOTP secret means mobile 2FA was enabled.
    const user = await prismaClient_1.prisma.usuario.findUnique({
        where: { id: usuarioId },
        select: { two_factor_secret: true },
    });
    return user?.two_factor_secret != null;
}
async function getMobileRequired(usuarioId) {
    const row = await prismaClient_1.prisma.usuarioTwoFactorMobileRequired.findFirst({
        where: { usuario_id: usuarioId },
        orderBy: { activated_at: 'desc' },
        select: { required: true },
    });
    return row?.required ?? false;
}
async function setMobileEnabled(usuarioId, enabled, changedBy) {
    const now = new Date();
    await prismaClient_1.prisma.usuarioTwoFactorMobileEnabled.create({
        data: {
            usuario_id: usuarioId,
            enabled,
            activated_by: enabled ? changedBy : null,
            activated_at: enabled ? now : null,
            cancelled_by: !enabled ? changedBy : null,
            cancelled_at: !enabled ? now : null,
        },
    });
}
async function setMobileRequired(usuarioId, required, changedBy) {
    const now = new Date();
    await prismaClient_1.prisma.usuarioTwoFactorMobileRequired.create({
        data: {
            usuario_id: usuarioId,
            required,
            activated_by: required ? changedBy : null,
            activated_at: required ? now : null,
            cancelled_by: !required ? changedBy : null,
            cancelled_at: !required ? now : null,
        },
    });
}
// ── Email OTP ─────────────────────────────────────────────────────────────────
async function getEmailTwoFactorEnabled(usuarioId) {
    const row = await prismaClient_1.prisma.usuarioTwoFactorEmailEnabled.findFirst({
        where: { usuario_id: usuarioId },
        orderBy: { activated_at: 'desc' },
        select: { enabled: true },
    });
    return row?.enabled ?? false;
}
async function getEmailTwoFactorRequired(usuarioId) {
    const row = await prismaClient_1.prisma.usuarioTwoFactorEmailRequired.findFirst({
        where: { usuario_id: usuarioId },
        orderBy: { activated_at: 'desc' },
        select: { required: true },
    });
    return row?.required ?? false;
}
async function setEmailTwoFactorEnabled(usuarioId, enabled, changedBy) {
    const now = new Date();
    await prismaClient_1.prisma.usuarioTwoFactorEmailEnabled.create({
        data: {
            usuario_id: usuarioId,
            enabled,
            activated_by: enabled ? changedBy : null,
            activated_at: enabled ? now : null,
            cancelled_by: !enabled ? changedBy : null,
            cancelled_at: !enabled ? now : null,
        },
    });
}
async function setEmailTwoFactorRequired(usuarioId, required, changedBy) {
    const now = new Date();
    await prismaClient_1.prisma.usuarioTwoFactorEmailRequired.create({
        data: {
            usuario_id: usuarioId,
            required,
            activated_by: required ? changedBy : null,
            activated_at: required ? now : null,
            cancelled_by: !required ? changedBy : null,
            cancelled_at: !required ? now : null,
        },
    });
}
// ── Combined read helpers ─────────────────────────────────────────────────────
/**
 * Returns true if the user has *any* 2FA method currently enabled
 * (mobile TOTP OR email OTP).
 */
async function getTwoFactorEnabled(usuarioId) {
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
async function getTwoFactorRequired(usuarioId) {
    const [mobile, email] = await Promise.all([
        getMobileRequired(usuarioId),
        getEmailTwoFactorRequired(usuarioId),
    ]);
    return mobile || email;
}
/**
 * Full status snapshot for one user.
 */
async function getTwoFactorStatus(usuarioId) {
    const [mobileEnabledRow, mobileRequiredRow, emailEnabledRow, emailRequiredRow, user] = await Promise.all([
        prismaClient_1.prisma.usuarioTwoFactorMobileEnabled.findFirst({
            where: { usuario_id: usuarioId }, orderBy: { activated_at: 'desc' }, select: { enabled: true },
        }),
        prismaClient_1.prisma.usuarioTwoFactorMobileRequired.findFirst({
            where: { usuario_id: usuarioId }, orderBy: { activated_at: 'desc' }, select: { required: true },
        }),
        prismaClient_1.prisma.usuarioTwoFactorEmailEnabled.findFirst({
            where: { usuario_id: usuarioId }, orderBy: { activated_at: 'desc' }, select: { enabled: true },
        }),
        prismaClient_1.prisma.usuarioTwoFactorEmailRequired.findFirst({
            where: { usuario_id: usuarioId }, orderBy: { activated_at: 'desc' }, select: { required: true },
        }),
        prismaClient_1.prisma.usuario.findUnique({ where: { id: usuarioId }, select: { two_factor_secret: true } }),
    ]);
    const mobile_enabled = mobileEnabledRow !== null ? mobileEnabledRow.enabled : user?.two_factor_secret != null;
    const mobile_required = mobileRequiredRow?.required ?? false;
    const email_enabled = emailEnabledRow?.enabled ?? false;
    const email_required = emailRequiredRow?.required ?? false;
    return {
        mobile_enabled,
        mobile_required,
        email_enabled,
        email_required,
        enabled: mobile_enabled || email_enabled,
        required: mobile_required || email_required,
    };
}
// ── Back-compat aliases used by existing callers ──────────────────────────────
// These delegate to the mobile variants so callers that haven't been updated yet
// continue to work without changes.
/** @deprecated Use setMobileEnabled */
exports.setTwoFactorEnabled = setMobileEnabled;
/** @deprecated Use setMobileRequired */
exports.setTwoFactorRequired = setMobileRequired;
//# sourceMappingURL=twoFactorHistoryService.js.map