import { prisma } from '../prismaClient';

export interface LoginAttemptData {
  usuario_id: string;
  device_detail_id?: string;
  success: boolean;
  failure_reason?: string;
}

export class LoginAttemptService {
  static async recordLoginAttempt(data: LoginAttemptData) {
    return await prisma.loginAttempt.create({
      data: {
        usuario_id: data.usuario_id,
        device_detail_id: data.device_detail_id,
        success: data.success,
        failure_reason: data.failure_reason
      }
    });
  }

  static async getFailedAttemptCount(
    userId: string,
    timeWindowMinutes: number = 15
  ): Promise<number> {
    const cutoffTime = new Date(Date.now() - timeWindowMinutes * 60 * 1000);

    const count = await prisma.loginAttempt.count({
      where: {
        usuario_id: userId,
        success: false,
        attempt_time: {
          gte: cutoffTime
        }
      }
    });

    return count;
  }

  static async getRecentAttempts(userId: string, limit: number = 10) {
    return await prisma.loginAttempt.findMany({
      where: { usuario_id: userId },
      orderBy: { attempt_time: 'desc' },
      take: limit,
      include: {
        device_detail: true
      }
    });
  }

  static async checkLockoutStatus(userId: string) {
    const activeLockout = await prisma.usuarioLockout.findFirst({
      where: {
        usuario_id: userId,
        lockout_until: {
          gt: new Date()
        }
      },
      orderBy: { locked_at: 'desc' }
    });

    if (activeLockout) {
      return {
        isLocked: true,
        lockoutUntil: activeLockout.lockout_until,
        failedAttempts: activeLockout.failed_attempts_count
      };
    }

    return { isLocked: false };
  }

  static async lockAccount(
    userId: string,
    durationMinutes: number,
    failedAttempts: number,
    deviceId?: string
  ) {
    const lockoutUntil = new Date(Date.now() + durationMinutes * 60 * 1000);

    return await prisma.usuarioLockout.create({
      data: {
        usuario_id: userId,
        lockout_until: lockoutUntil,
        failed_attempts_count: failedAttempts,
        device_detail_id: deviceId
      }
    });
  }

  static async unlockAccount(userId: string) {
    await prisma.usuarioLockout.updateMany({
      where: {
        usuario_id: userId,
        lockout_until: {
          gt: new Date()
        }
      },
      data: {
        lockout_until: new Date()
      }
    });
  }

  static async shouldLockAccount(
    userId: string,
    threshold: number = 5,
    timeWindowMinutes: number = 15
  ): Promise<{ shouldLock: boolean; failedAttempts: number }> {
    const lockoutStatus = await this.checkLockoutStatus(userId);
    
    if (lockoutStatus.isLocked) {
      return { shouldLock: false, failedAttempts: 0 };
    }

    const failedAttempts = await this.getFailedAttemptCount(userId, timeWindowMinutes);

    return {
      shouldLock: failedAttempts >= threshold,
      failedAttempts
    };
  }

  static async cleanupOldAttempts(daysToKeep: number = 90) {
    const cutoffDate = new Date(Date.now() - daysToKeep * 24 * 60 * 60 * 1000);

    const result = await prisma.loginAttempt.deleteMany({
      where: {
        attempt_time: {
          lt: cutoffDate
        }
      }
    });

    return result.count;
  }
}
