import { prisma } from '../prismaClient';
import { createHash, randomBytes } from 'crypto';

export interface SessionData {
  userId: string;
  deviceDetailId?: string;
  ip_address?: string;
  device_type?: string;
  device_fingerprint?: string;
  trusted_device?: boolean;
  expiresInHours?: number;
}

export class SessionService {
  static generateToken(): string {
    return randomBytes(32).toString('hex');
  }

  static hashToken(token: string): string {
    return createHash('sha256').update(token).digest('hex');
  }

  static async createSession(data: SessionData) {
    const token = this.generateToken();
    const expiresAt = new Date(
      Date.now() + (data.expiresInHours || 24) * 60 * 60 * 1000
    );

    const session = await prisma.sessao.create({
      data: {
        usuario_id: data.userId,
        token: this.hashToken(token),
        expires_at: expiresAt,
        ip_address: data.ip_address,
        device_type: data.device_type,
        device_fingerprint: data.device_fingerprint,
        trusted_device: data.trusted_device || false,
        last_used_at: new Date()
      }
    });

    if (data.deviceDetailId) {
      await prisma.sessaoDetail.create({
        data: {
          usuario_id: data.userId,
          sessao_id: session.id,
          device_detail_id: data.deviceDetailId
        }
      });
    }

    return {
      session,
      token
    };
  }

  static async validateSession(token: string) {
    const tokenHash = this.hashToken(token);

    const session = await prisma.sessao.findFirst({
      where: {
        token: tokenHash,
        revoked: false,
        expires_at: {
          gt: new Date()
        }
      },
      include: {
        usuario: {
          select: {
            id: true,
            email: true,
            email_validado: true,
            banned: true,
            deleted_at: true
          }
        }
      }
    });

    if (!session) {
      return null;
    }

    if (session.usuario.banned || session.usuario.deleted_at) {
      return null;
    }

    await this.updateSessionActivity(session.id);

    return session;
  }

  static async updateSessionActivity(
    sessionId: string,
    newIpAddress?: string
  ) {
    const updateData: any = {
      last_used_at: new Date()
    };

    if (newIpAddress) {
      const session = await prisma.sessao.findUnique({
        where: { id: sessionId },
        select: { ip_address: true, ip_change_count: true }
      });

      if (session && session.ip_address !== newIpAddress) {
        updateData.ip_change_count = (session.ip_change_count || 0) + 1;
      }
    }

    return await prisma.sessao.update({
      where: { id: sessionId },
      data: updateData
    });
  }

  static async revokeSession(sessionId: string) {
    return await prisma.sessao.update({
      where: { id: sessionId },
      data: { revoked: true }
    });
  }

  static async revokeSessionByToken(token: string) {
    const tokenHash = this.hashToken(token);

    return await prisma.sessao.updateMany({
      where: { token: tokenHash },
      data: { revoked: true }
    });
  }

  static async revokeAllUserSessions(userId: string) {
    return await prisma.sessao.updateMany({
      where: {
        usuario_id: userId,
        revoked: false
      },
      data: { revoked: true }
    });
  }

  static async getActiveSessions(userId: string) {
    return await prisma.sessao.findMany({
      where: {
        usuario_id: userId,
        revoked: false,
        expires_at: {
          gt: new Date()
        }
      },
      orderBy: { last_used_at: 'desc' }
    });
  }

  static async cleanupExpiredSessions() {
    const result = await prisma.sessao.deleteMany({
      where: {
        OR: [
          { expires_at: { lt: new Date() } },
          { revoked: true }
        ]
      }
    });

    return result.count;
  }

  static async logoutSession(sessionId: string) {
    await prisma.sessaoDetail.updateMany({
      where: { sessao_id: sessionId },
      data: { logout_time: new Date() }
    });

    return await this.revokeSession(sessionId);
  }

  static async extendSession(sessionId: string, hoursToAdd: number = 24) {
    const session = await prisma.sessao.findUnique({
      where: { id: sessionId }
    });

    if (!session || session.revoked) {
      return null;
    }

    const newExpiresAt = new Date(Date.now() + hoursToAdd * 60 * 60 * 1000);

    return await prisma.sessao.update({
      where: { id: sessionId },
      data: { expires_at: newExpiresAt }
    });
  }
}
