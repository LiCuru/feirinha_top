import { prisma } from '../../prismaClient';

export interface AdminActionEntry {
  adminId: string;
  action: string;
  targetType?: string | null;
  targetId?: string | null;
  reason?: string | null;
  metadata?: Record<string, unknown> | null;
  ipAddress?: string | null;
}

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
export class AdminActionLogService {
  static async record(entry: AdminActionEntry): Promise<void> {
    try {
      await prisma.adminActionLog.create({
        data: {
          admin_id:    entry.adminId,
          action:      entry.action,
          target_type: entry.targetType ?? null,
          target_id:   entry.targetId ?? null,
          reason:      entry.reason ?? null,
          metadata:    (entry.metadata ?? undefined) as any,
          ip_address:  entry.ipAddress ?? null,
        },
      });
    } catch (err: any) {
      console.error('[AdminActionLog] failed to record action:', err?.message);
    }
  }

  static async list(opts: { limit?: number; adminId?: string; targetId?: string } = {}) {
    const limit = Math.min(Math.max(opts.limit ?? 100, 1), 200);
    return prisma.adminActionLog.findMany({
      where: {
        ...(opts.adminId ? { admin_id: opts.adminId } : {}),
        ...(opts.targetId ? { target_id: opts.targetId } : {}),
      },
      orderBy: { created_at: 'desc' },
      take: limit,
    });
  }
}
