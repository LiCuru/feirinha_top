"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.AdminActionLogService = void 0;
const prismaClient_1 = require("../../prismaClient");
/**
 * Dedicated audit trail for privileged operator actions (BE-04 / BE-14).
 *
 * The generic user_activity_log records only endpoint + method + touched table.
 * Destructive admin actions (lock account, blacklist device, issue one-time
 * password, disable 2FA, unblock IP) need the actor, the target, a mandatory
 * reason, and structured context. This service is the single write path.
 *
 * Logging is best-effort and must never block the action it records — callers
 * await it, but a failure here is swallowed and logged, not propagated.
 */
class AdminActionLogService {
    static async record(entry) {
        try {
            await prismaClient_1.prisma.adminActionLog.create({
                data: {
                    admin_id: entry.adminId,
                    action: entry.action,
                    target_type: entry.targetType ?? null,
                    target_id: entry.targetId ?? null,
                    reason: entry.reason ?? null,
                    metadata: (entry.metadata ?? undefined),
                    ip_address: entry.ipAddress ?? null,
                },
            });
        }
        catch (err) {
            console.error('[AdminActionLog] failed to record action:', err?.message);
        }
    }
    static async list(opts = {}) {
        const limit = Math.min(Math.max(opts.limit ?? 100, 1), 200);
        return prismaClient_1.prisma.adminActionLog.findMany({
            where: {
                ...(opts.adminId ? { admin_id: opts.adminId } : {}),
                ...(opts.targetId ? { target_id: opts.targetId } : {}),
            },
            orderBy: { created_at: 'desc' },
            take: limit,
        });
    }
}
exports.AdminActionLogService = AdminActionLogService;
//# sourceMappingURL=adminActionLogService.js.map