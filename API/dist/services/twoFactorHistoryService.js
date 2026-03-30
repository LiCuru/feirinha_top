"use strict";
/**
 * Helpers for reading and writing two_factor_enabled / two_factor_required
 * via their historical tables (usuario_two_factor_enabled,
 * usuario_two_factor_required), mirroring the pattern used by
 * usuario_password and usuario_nomes.
 *
 * "Current" value = the latest record ordered by modified_at DESC.
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.getTwoFactorEnabled = getTwoFactorEnabled;
exports.getTwoFactorRequired = getTwoFactorRequired;
exports.getTwoFactorStatus = getTwoFactorStatus;
exports.setTwoFactorEnabled = setTwoFactorEnabled;
exports.setTwoFactorRequired = setTwoFactorRequired;
const prismaClient_1 = require("../prismaClient");
// ── read helpers ────────────────────────────────────────────────────────────
async function getTwoFactorEnabled(usuarioId) {
    const row = await prismaClient_1.prisma.usuarioTwoFactorEnabled.findFirst({
        where: { usuario_id: usuarioId },
        orderBy: { modified_at: 'desc' },
        select: { enabled: true },
    });
    if (row !== null)
        return row.enabled;
    // No history row yet — fall back to presence of the TOTP secret on the user row.
    const user = await prismaClient_1.prisma.usuario.findUnique({
        where: { id: usuarioId },
        select: { two_factor_secret: true },
    });
    return user?.two_factor_secret != null;
}
async function getTwoFactorRequired(usuarioId) {
    const row = await prismaClient_1.prisma.usuarioTwoFactorRequired.findFirst({
        where: { usuario_id: usuarioId },
        orderBy: { modified_at: 'desc' },
        select: { required: true },
    });
    return row?.required ?? false;
}
/**
 * Fetch both flags in a single call (two parallel queries).
 */
async function getTwoFactorStatus(usuarioId) {
    const [enabledRow, requiredRow, user] = await Promise.all([
        prismaClient_1.prisma.usuarioTwoFactorEnabled.findFirst({
            where: { usuario_id: usuarioId },
            orderBy: { modified_at: 'desc' },
            select: { enabled: true },
        }),
        prismaClient_1.prisma.usuarioTwoFactorRequired.findFirst({
            where: { usuario_id: usuarioId },
            orderBy: { modified_at: 'desc' },
            select: { required: true },
        }),
        prismaClient_1.prisma.usuario.findUnique({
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
async function setTwoFactorEnabled(usuarioId, enabled, modifiedBy) {
    await prismaClient_1.prisma.usuarioTwoFactorEnabled.create({
        data: { usuario_id: usuarioId, enabled, modified_by: modifiedBy },
    });
}
/**
 * Insert a new history row for two_factor_required.
 * modifiedBy = the admin (or system) who triggered the change.
 */
async function setTwoFactorRequired(usuarioId, required, modifiedBy) {
    await prismaClient_1.prisma.usuarioTwoFactorRequired.create({
        data: { usuario_id: usuarioId, required, modified_by: modifiedBy },
    });
}
//# sourceMappingURL=twoFactorHistoryService.js.map