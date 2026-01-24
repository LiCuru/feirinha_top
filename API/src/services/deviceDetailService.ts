import { prisma } from '../prismaClient';
import { createHash } from 'crypto';

export interface DeviceMetadata {
  ip_address?: string;
  mac_address?: string;
  user_agent?: string;
  device_type?: string;
  screen_resolution?: string;
  screen_color_depth?: number;
  pixel_ratio?: number;
  installed_fonts_hash?: string;
  webgl_renderer?: string;
}

export class DeviceDetailService {
  static hashFingerprint(fingerprintData: string): string {
    return createHash('sha256').update(fingerprintData).digest('hex');
  }

  static async createOrUpdateDevice(
    fingerprintData: string,
    metadata: DeviceMetadata
  ) {
    const fingerprintHash = this.hashFingerprint(fingerprintData);

    const existingDevice = await prisma.deviceDetail.findFirst({
      where: { fingerprint_hash: fingerprintHash }
    });

    if (existingDevice) {
      return existingDevice;
    }

    return await prisma.deviceDetail.create({
      data: {
        fingerprint_hash: fingerprintHash,
        ip_address: metadata.ip_address,
        mac_address: metadata.mac_address,
        user_agent: metadata.user_agent,
        device_type: metadata.device_type,
        screen_resolution: metadata.screen_resolution,
        screen_color_depth: metadata.screen_color_depth,
        pixel_ratio: metadata.pixel_ratio,
        installed_fonts_hash: metadata.installed_fonts_hash,
        webgl_renderer: metadata.webgl_renderer
      }
    });
  }

  static async getDeviceById(deviceId: string) {
    return await prisma.deviceDetail.findUnique({
      where: { id: deviceId }
    });
  }

  static async getDeviceByFingerprint(fingerprintData: string) {
    const fingerprintHash = this.hashFingerprint(fingerprintData);
    return await prisma.deviceDetail.findFirst({
      where: { fingerprint_hash: fingerprintHash }
    });
  }

  static async getDevicesByUser(userId: string) {
    const sessions = await prisma.sessaoDetail.findMany({
      where: { usuario_id: userId },
      include: { device_detail: true }
    });

    // Get unique devices
    const deviceMap = new Map();
    sessions.forEach(s => {
      if (s.device_detail && !deviceMap.has(s.device_detail.id)) {
        deviceMap.set(s.device_detail.id, s.device_detail);
      }
    });

    return Array.from(deviceMap.values());
  }

  static async isDeviceBlacklisted(userId: string, deviceId: string): Promise<boolean> {
    const blacklisted = await prisma.usuarioBlacklistedDevice.findFirst({
      where: {
        usuario_id: userId,
        device_detail_id: deviceId
      }
    });

    return !!blacklisted;
  }

  static async blacklistDevice(userId: string, deviceId: string) {
    return await prisma.usuarioBlacklistedDevice.create({
      data: {
        usuario_id: userId,
        device_detail_id: deviceId
      }
    });
  }

  static async removeFromBlacklist(userId: string, deviceId: string) {
    await prisma.usuarioBlacklistedDevice.deleteMany({
      where: {
        usuario_id: userId,
        device_detail_id: deviceId
      }
    });
  }
}
