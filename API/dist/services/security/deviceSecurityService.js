"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
Object.defineProperty(exports, "__esModule", { value: true });
exports.DeviceSecurityService = void 0;
const prismaClient_1 = require("../../prismaClient");
class DeviceSecurityService {
    // ─── Forbidden devices ──────────────────────────────────────────────────────
    /**
     * Forbid a device for a specific user.
     * Always creates a new record — duplicates are allowed to preserve the full
     * history alongside soft-deleted entries.
     */
    static async forbidDevice(input) {
        return await prismaClient_1.prisma.usuarioForbiddenDevice.create({
            data: {
                usuario_id: input.usuarioId,
                device_detail_id: input.deviceDetailId,
                forbidden_by: input.forbiddenBy ?? null,
            },
        });
    }
    /**
     * Globally forbid a device (affects ALL users).
     * Creates a new history record in forbidden_device.
     */
    static async globalForbidDevice(input) {
        return await prismaClient_1.prisma.forbiddenDevice.create({
            data: {
                device_detail_id: input.deviceDetailId,
                forbidden_by: input.forbiddenBy ?? null,
            },
        });
    }
    /**
     * Soft-unforbid a globally forbidden device.
     * Marks all active global forbidden records as unforbidden.
     */
    static async globalUnforbidDevice(input) {
        const result = await prismaClient_1.prisma.forbiddenDevice.updateMany({
            where: { device_detail_id: input.deviceDetailId, unforbidden: false },
            data: {
                unforbidden: true,
                unforbidden_at: new Date(),
                unforbidden_by: input.unforbiddenBy,
            },
        });
        return result.count;
    }
    /**
     * Check whether a device is globally forbidden (has any active forbidden_device record).
     */
    static async isDeviceGloballyForbidden(deviceDetailId) {
        const record = await prismaClient_1.prisma.forbiddenDevice.findFirst({
            where: { device_detail_id: deviceDetailId, unforbidden: false },
        });
        return record !== null;
    }
    /**
     * Soft-delete a forbidden-device entry: marks it as unforbidden and records who did it.
     * No-op if the device is not actively forbidden for this user.
     */
    static async unforbidDevice(input) {
        await prismaClient_1.prisma.usuarioForbiddenDevice.updateMany({
            where: {
                usuario_id: input.usuarioId,
                device_detail_id: input.deviceDetailId,
                unforbidden: false,
            },
            data: {
                unforbidden: true,
                unforbidden_by: input.unforbiddenBy,
            },
        });
    }
    /**
     * Check whether a device is actively forbidden for a specific user
     * (ignores soft-deleted entries).
     */
    static async isDeviceForbidden(usuarioId, deviceDetailId) {
        const record = await prismaClient_1.prisma.usuarioForbiddenDevice.findFirst({
            where: {
                usuario_id: usuarioId,
                device_detail_id: deviceDetailId,
                unforbidden: false,
            },
        });
        return record !== null;
    }
    /**
     * Get all actively forbidden devices for a user, including device details.
     */
    static async getForbiddenDevicesByUser(usuarioId) {
        return await prismaClient_1.prisma.usuarioForbiddenDevice.findMany({
            where: { usuario_id: usuarioId, unforbidden: false },
            include: { device_detail: true },
            orderBy: { timestamp: 'desc' },
        });
    }
    /**
     * Get all users who have actively forbidden a given device.
     */
    static async getUsersWhoForbiddenDevice(deviceDetailId) {
        return await prismaClient_1.prisma.usuarioForbiddenDevice.findMany({
            where: { device_detail_id: deviceDetailId, unforbidden: false },
            include: {
                usuario: {
                    select: {
                        id: true,
                        email: true,
                        usuario_nomes: {
                            orderBy: { timestamp: 'desc' },
                            take: 1,
                            select: { nome: true },
                        },
                    },
                },
            },
            orderBy: { timestamp: 'desc' },
        });
    }
    /**
     * Soft-delete all active forbidden-device entries for a device across all users.
     * Returns the number of updated records.
     */
    static async unforbidDeviceForAllUsers(deviceDetailId, unforbiddenBy) {
        const result = await prismaClient_1.prisma.usuarioForbiddenDevice.updateMany({
            where: { device_detail_id: deviceDetailId, unforbidden: false },
            data: { unforbidden: true, unforbidden_by: unforbiddenBy },
        });
        return result.count;
    }
    // ─── Suspicious Device Activity ─────────────────────────────────────────────
    /**
     * Record a suspicious device activity event linked to one or more security
     * event FKs (session, login attempt, 2FA attempt, password reset attempt,
     * or a forbidden activity log entry).
     *
     * If autoActionTaken is specified and executeAction is true, the action will
     * be executed immediately and logged to user_activity_log.
     */
    static async recordSuspiciousActivity(input, options = {}) {
        const hasAtLeastOneLink = input.sessaoId ||
            input.loginAttemptId ||
            input.twoFactorAttemptId ||
            input.passwordResetAttemptId ||
            input.forbiddenUserActivityLogId;
        if (!hasAtLeastOneLink) {
            throw new Error('At least one of sessaoId, loginAttemptId, twoFactorAttemptId, ' +
                'passwordResetAttemptId, or forbiddenUserActivityLogId must be provided');
        }
        const activity = await prismaClient_1.prisma.suspiciousActivityLog.create({
            data: {
                device_detail_id: input.deviceDetailId,
                sessao_id: input.sessaoId ?? null,
                login_attempt_id: input.loginAttemptId ?? null,
                two_factor_attempt_id: input.twoFactorAttemptId ?? null,
                password_reset_attempt_id: input.passwordResetAttemptId ?? null,
                forbidden_user_activity_log_id: input.forbiddenUserActivityLogId ?? null,
                risk_score: input.riskScore ?? null,
                reason: input.reason ?? null,
                auto_action_taken: input.autoActionTaken ?? null,
                details: (input.details ?? undefined),
                reviewed_by: input.reviewedBy ?? null,
                reviewed_at: input.reviewedAt ?? null,
            },
        });
        // Execute auto-action if requested and action is specified
        if (options.executeAction && input.autoActionTaken && input.autoActionTaken !== 'none') {
            try {
                const { SuspiciousActivityAutoActionService } = await Promise.resolve().then(() => __importStar(require('./suspiciousActivityAutoActionService')));
                await SuspiciousActivityAutoActionService.executeAutoAction({
                    suspiciousActivityId: activity.id,
                    deviceDetailId: input.deviceDetailId,
                    usuarioId: options.usuarioId || null,
                    ipAddress: options.ipAddress || null,
                    riskScore: input.riskScore || 0,
                    reason: input.reason || 'unknown',
                    action: input.autoActionTaken,
                    sessaoId: input.sessaoId,
                    loginAttemptId: input.loginAttemptId,
                    twoFactorAttemptId: input.twoFactorAttemptId,
                    passwordResetAttemptId: input.passwordResetAttemptId,
                });
            }
            catch (error) {
                console.error('[DeviceSecurityService] Failed to execute auto-action:', error.message);
                // Don't throw - recording the activity is more important than executing the action
            }
        }
        return activity;
    }
    /**
     * Get all suspicious activity records for a device, newest first.
     * Includes the linked security event rows (session, login attempt, 2FA attempt,
     * password reset attempt, and forbidden activity log) so callers get full context
     * without extra queries.
     */
    static async getSuspiciousActivitiesByDevice(deviceDetailId, limit = 50, offset = 0) {
        return await prismaClient_1.prisma.suspiciousActivityLog.findMany({
            where: { device_detail_id: deviceDetailId },
            orderBy: { created_at: 'desc' },
            take: limit,
            skip: offset,
            include: {
                device_detail: true,
                sessao: {
                    select: {
                        id: true,
                        usuario_id: true,
                        ip_address: true,
                        device_type: true,
                        revoked: true,
                        revoked_reason: true,
                        revoked_at: true,
                        created_at: true,
                    },
                },
                login_attempt: {
                    select: {
                        id: true,
                        usuario_id: true,
                        email: true,
                        success: true,
                        failure_reason: true,
                        attempt_time: true,
                    },
                },
                two_factor_attempt: {
                    select: {
                        id: true,
                        usuario_id: true,
                        attempt_type: true,
                        success: true,
                        failure_reason: true,
                        created_at: true,
                    },
                },
                password_reset_attempt: {
                    select: {
                        id: true,
                        usuario_id: true,
                        email: true,
                        success: true,
                        failure_reason: true,
                        attempted_at: true,
                    },
                },
                forbidden_activity_log: {
                    select: {
                        id: true,
                        usuario_id: true,
                        http_method: true,
                        endpoint: true,
                        status_code: true,
                        ip_address: true,
                        timestamp: true,
                    },
                },
            },
        });
    }
    /**
     * Get suspicious activity records linked to a specific session.
     */
    static async getSuspiciousActivitiesBySessao(sessaoId) {
        return await prismaClient_1.prisma.suspiciousActivityLog.findMany({
            where: { sessao_id: sessaoId },
            orderBy: { created_at: 'desc' },
            include: { device_detail: true },
        });
    }
    /**
     * Get suspicious activity records linked to a specific login attempt.
     */
    static async getSuspiciousActivitiesByLoginAttempt(loginAttemptId) {
        return await prismaClient_1.prisma.suspiciousActivityLog.findMany({
            where: { login_attempt_id: loginAttemptId },
            orderBy: { created_at: 'desc' },
            include: { device_detail: true },
        });
    }
    /**
     * Get the total count of suspicious events flagged for a device.
     */
    static async getDeviceSuspiciousEventCount(deviceDetailId) {
        return await prismaClient_1.prisma.suspiciousActivityLog.count({
            where: { device_detail_id: deviceDetailId },
        });
    }
    /**
     * Delete suspicious activity records older than a given number of days.
     * Returns the count of deleted records.
     */
    static async cleanupOldSuspiciousActivity(daysToKeep = 90) {
        const cutoff = new Date(Date.now() - daysToKeep * 24 * 60 * 60 * 1000);
        const result = await prismaClient_1.prisma.suspiciousActivityLog.deleteMany({
            where: { created_at: { lt: cutoff } },
        });
        return result.count;
    }
}
exports.DeviceSecurityService = DeviceSecurityService;
exports.default = DeviceSecurityService;
//# sourceMappingURL=deviceSecurityService.js.map