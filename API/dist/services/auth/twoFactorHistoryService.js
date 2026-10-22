"use strict";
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
Object.defineProperty(exports, "__esModule", { value: true });
exports.setTwoFactorRequired = exports.setTwoFactorEnabled = void 0;
exports.getMobileEnabled = getMobileEnabled;
exports.getMobileRequired = getMobileRequired;
exports.setMobileEnabled = setMobileEnabled;
exports.setMobileRequired = setMobileRequired;
exports.metodosDeSegundoFator = metodosDeSegundoFator;
exports.getMetodosDeSegundoFator = getMetodosDeSegundoFator;
exports.getEmailTwoFactorEnabled = getEmailTwoFactorEnabled;
exports.setEmailTwoFactorEnabled = setEmailTwoFactorEnabled;
exports.getTwoFactorEnabled = getTwoFactorEnabled;
exports.getTwoFactorRequired = getTwoFactorRequired;
exports.getTwoFactorStatus = getTwoFactorStatus;
const prismaClient_1 = require("../../prismaClient");
// The "current" value is the most-recent history row, ordered by
// COALESCE(activated_at, cancelled_at) DESC NULLS LAST. Prisma's `orderBy`
// can't express COALESCE across two columns, so we read the (small, per-user)
// history with findMany and pick the latest in JS.
function latestByCoalesce(rows) {
    let best;
    let bestTs = -Infinity;
    for (const r of rows) {
        const d = r.activated_at ?? r.cancelled_at; // COALESCE
        const ts = d ? d.getTime() : -Infinity; // NULLS LAST
        if (best === undefined || ts >= bestTs) {
            best = r;
            bestTs = ts;
        }
    }
    return best;
}
// ── Mobile (TOTP) ─────────────────────────────────────────────────────────────
async function getMobileEnabled(usuarioId) {
    const rows = await prismaClient_1.prisma.usuarioTwoFactorMobileEnabled.findMany({
        where: { usuario_id: usuarioId },
        select: { enabled: true, activated_at: true, cancelled_at: true },
    });
    const latest = latestByCoalesce(rows);
    if (latest)
        return latest.enabled;
    // Legacy fallback: presence of a TOTP secret means mobile 2FA was enabled.
    const user = await prismaClient_1.prisma.usuario.findUnique({
        where: { id: usuarioId },
        select: { two_factor_secret: true },
    });
    return user?.two_factor_secret != null;
}
async function getMobileRequired(usuarioId) {
    const rows = await prismaClient_1.prisma.usuarioTwoFactorMobileRequired.findMany({
        where: { usuario_id: usuarioId },
        select: { required: true, activated_at: true, cancelled_at: true },
    });
    return latestByCoalesce(rows)?.required ?? false;
}
async function setMobileEnabled(usuarioId, enabled, changedBy) {
    const now = new Date();
    if (enabled) {
        // Enabling: create a new row
        await prismaClient_1.prisma.usuarioTwoFactorMobileEnabled.create({
            data: {
                usuario_id: usuarioId,
                enabled: true,
                activated_by: changedBy,
                activated_at: now,
                cancelled_by: null,
                cancelled_at: null,
            },
        });
    }
    else {
        // Disabling: create a new row with enabled: false
        await prismaClient_1.prisma.usuarioTwoFactorMobileEnabled.create({
            data: {
                usuario_id: usuarioId,
                enabled: false,
                cancelled_by: changedBy,
                cancelled_at: now,
                activated_by: null,
                activated_at: null,
            },
        });
    }
}
async function setMobileRequired(usuarioId, required, changedBy) {
    const now = new Date();
    if (required) {
        // Enforcing requirement: create a new row
        await prismaClient_1.prisma.usuarioTwoFactorMobileRequired.create({
            data: {
                usuario_id: usuarioId,
                required: true,
                activated_by: changedBy,
                activated_at: now,
                cancelled_by: null,
                cancelled_at: null,
            },
        });
    }
    else {
        // Cancelling requirement: create a new row with required: false
        await prismaClient_1.prisma.usuarioTwoFactorMobileRequired.create({
            data: {
                usuario_id: usuarioId,
                required: false,
                cancelled_by: changedBy,
                cancelled_at: now,
                activated_by: null,
                activated_at: null,
            },
        });
    }
}
/**
 * Métodos de 2º fator que o login OFERECE e ACEITA para uma conta. O código
 * por e-mail só vale para quem o ativou e não está sob a exigência do
 * aplicativo (`mobileRequired`): do contrário o 2FA do app — obrigatório para
 * contas administrativas — seria rebaixado a "quem lê o e-mail entra".
 */
function metodosDeSegundoFator(f) {
    const metodos = [];
    if (f.mobileEnabled)
        metodos.push('mobile');
    if (f.emailEnabled && !f.mobileRequired)
        metodos.push('email');
    return metodos;
}
/** Os métodos de 2º fator que a conta aceita hoje (ver metodosDeSegundoFator). */
async function getMetodosDeSegundoFator(usuarioId) {
    const [mobileEnabled, mobileRequired, emailEnabled] = await Promise.all([
        getMobileEnabled(usuarioId),
        getMobileRequired(usuarioId),
        getEmailTwoFactorEnabled(usuarioId),
    ]);
    return metodosDeSegundoFator({ mobileEnabled, mobileRequired, emailEnabled });
}
// ── Email OTP ─────────────────────────────────────────────────────────────────
async function getEmailTwoFactorEnabled(usuarioId) {
    const rows = await prismaClient_1.prisma.usuarioTwoFactorEmailEnabled.findMany({
        where: { usuario_id: usuarioId },
        select: { enabled: true, activated_at: true, cancelled_at: true },
    });
    return latestByCoalesce(rows)?.enabled ?? false;
}
async function setEmailTwoFactorEnabled(usuarioId, enabled, changedBy) {
    const now = new Date();
    if (enabled) {
        // Enabling: create a new row
        await prismaClient_1.prisma.usuarioTwoFactorEmailEnabled.create({
            data: {
                usuario_id: usuarioId,
                enabled: true,
                activated_by: changedBy,
                activated_at: now,
                cancelled_by: null,
                cancelled_at: null,
            },
        });
    }
    else {
        // Disabling: create a new row with enabled: false
        await prismaClient_1.prisma.usuarioTwoFactorEmailEnabled.create({
            data: {
                usuario_id: usuarioId,
                enabled: false,
                cancelled_by: changedBy,
                cancelled_at: now,
                activated_by: null,
                activated_at: null,
            },
        });
    }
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
    const [mobile_enabled, mobile_required, email_enabled] = await Promise.all([
        getMobileEnabled(usuarioId),
        getMobileRequired(usuarioId),
        getEmailTwoFactorEnabled(usuarioId),
    ]);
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