"use strict";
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
Object.defineProperty(exports, "__esModule", { value: true });
exports.setTwoFactorRequired = exports.setTwoFactorEnabled = void 0;
exports.getMobileEnabled = getMobileEnabled;
exports.getMobileRequired = getMobileRequired;
exports.setMobileEnabled = setMobileEnabled;
exports.setMobileRequired = setMobileRequired;
exports.getEmailTwoFactorEnabled = getEmailTwoFactorEnabled;
exports.setEmailTwoFactorEnabled = setEmailTwoFactorEnabled;
exports.getTwoFactorEnabled = getTwoFactorEnabled;
exports.getTwoFactorRequired = getTwoFactorRequired;
exports.getTwoFactorStatus = getTwoFactorStatus;
const prismaClient_1 = require("../prismaClient");
// ── Mobile (TOTP) ─────────────────────────────────────────────────────────────
async function getMobileEnabled(usuarioId) {
    const rows = await prismaClient_1.prisma.$queryRaw `
        SELECT enabled FROM usuario_two_factor_mobile_enabled
        WHERE usuario_id = ${usuarioId}::uuid
        ORDER BY COALESCE(activated_at, cancelled_at) DESC NULLS LAST
        LIMIT 1
    `;
    if (rows.length > 0)
        return rows[0].enabled;
    // Legacy fallback: presence of a TOTP secret means mobile 2FA was enabled.
    const user = await prismaClient_1.prisma.usuario.findUnique({
        where: { id: usuarioId },
        select: { two_factor_secret: true },
    });
    return user?.two_factor_secret != null;
}
async function getMobileRequired(usuarioId) {
    const rows = await prismaClient_1.prisma.$queryRaw `
        SELECT required FROM usuario_two_factor_mobile_required
        WHERE usuario_id = ${usuarioId}::uuid
        ORDER BY COALESCE(activated_at, cancelled_at) DESC NULLS LAST
        LIMIT 1
    `;
    return rows[0]?.required ?? false;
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
    const rows = await prismaClient_1.prisma.$queryRaw `
        SELECT enabled FROM usuario_two_factor_email_enabled
        WHERE usuario_id = ${usuarioId}::uuid
        ORDER BY COALESCE(activated_at, cancelled_at) DESC NULLS LAST
        LIMIT 1
    `;
    return rows[0]?.enabled ?? false;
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
 * Returns true if the user is required to use mobile 2FA.
 * Email 2FA has no "required" policy — users activate it themselves.
 */
async function getTwoFactorRequired(usuarioId) {
    return getMobileRequired(usuarioId);
}
/**
 * Full status snapshot for one user.
 */
async function getTwoFactorStatus(usuarioId) {
    const [mobileEnabledRow, mobileRequiredRow, emailEnabledRow, user] = await Promise.all([
        prismaClient_1.prisma.usuarioTwoFactorMobileEnabled.findFirst({
            where: { usuario_id: usuarioId }, orderBy: { activated_at: 'desc' }, select: { enabled: true },
        }),
        prismaClient_1.prisma.usuarioTwoFactorMobileRequired.findFirst({
            where: { usuario_id: usuarioId }, orderBy: { activated_at: 'desc' }, select: { required: true },
        }),
        prismaClient_1.prisma.usuarioTwoFactorEmailEnabled.findFirst({
            where: { usuario_id: usuarioId }, orderBy: { activated_at: 'desc' }, select: { enabled: true },
        }),
        prismaClient_1.prisma.usuario.findUnique({ where: { id: usuarioId }, select: { two_factor_secret: true } }),
    ]);
    const mobile_enabled = mobileEnabledRow !== null ? mobileEnabledRow.enabled : user?.two_factor_secret != null;
    const mobile_required = mobileRequiredRow?.required ?? false;
    const email_enabled = emailEnabledRow?.enabled ?? false;
    return {
        mobile_enabled,
        mobile_required,
        email_enabled,
        enabled: mobile_enabled || email_enabled,
        required: mobile_required,
    };
}
// ── Back-compat aliases used by existing callers ──────────────────────────────
/** @deprecated Use setMobileEnabled */
exports.setTwoFactorEnabled = setMobileEnabled;
/** @deprecated Use setMobileRequired */
exports.setTwoFactorRequired = setMobileRequired;
//# sourceMappingURL=twoFactorHistoryService.js.map