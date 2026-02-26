import { prisma } from '../prismaClient';
import { createHash } from 'crypto';

/**
 * Canonical device info shape (camelCase) used by all callers.
 * This is the single authoritative definition — session creation, login,
 * 2FA completion, and any other flow all pass this object, so there is no
 * per-call-site camelCase → snake_case mapping to get wrong.
 */
export interface DeviceInfo {
  userAgent?: string | null;
  deviceType?: string | null;
  screenResolution?: string | null;
  screenColorDepth?: number | null;
  pixelRatio?: number | null;
  macAddress?: string | null;       // stored separately, not part of the hash
  installedFontsHash?: string | null;
  webglRenderer?: string | null;
}

/** @internal snake_case shape used only inside DeviceDetailService for Prisma calls */
interface DeviceMetadata {
  mac_address?: string | null;
  user_agent?: string | null;
  device_type?: string | null;
  screen_resolution?: string | null;
  screen_color_depth?: number | null;
  pixel_ratio?: number | null;
  installed_fonts_hash?: string | null;
  webgl_renderer?: string | null;
}

function toMetadata(info: DeviceInfo): DeviceMetadata {
  return {
    user_agent:           info.userAgent          ?? undefined,
    device_type:          info.deviceType         ?? undefined,
    screen_resolution:    info.screenResolution   ?? undefined,
    screen_color_depth:   info.screenColorDepth   ?? undefined,
    pixel_ratio:          info.pixelRatio         ?? undefined,
    mac_address:          info.macAddress         ?? undefined,
    installed_fonts_hash: info.installedFontsHash ?? undefined,
    webgl_renderer:       info.webglRenderer      ?? undefined,
  };
}

export class DeviceDetailService {
  static hashFingerprint(fingerprintData: string): string {
    return createHash('sha256').update(fingerprintData).digest('hex');
  }

  /**
   * Find or create a device_detail record from a pre-computed fingerprint hash
   * and a DeviceInfo object.  This is the single entry point used by all callers
   * (session creation, login, 2FA) — the camelCase → snake_case mapping lives
   * here and nowhere else.
   */
  static async findOrCreate(
    fingerprintHash: string,
    info: DeviceInfo
  ) {
    const existing = await prisma.deviceDetail.findFirst({
      where: { fingerprint_hash: fingerprintHash }
    });

    if (existing) return existing;

    const meta = toMetadata(info);
    return await prisma.deviceDetail.create({
      data: {
        fingerprint_hash:     fingerprintHash,
        mac_address:          meta.mac_address,
        user_agent:           meta.user_agent,
        device_type:          meta.device_type,
        screen_resolution:    meta.screen_resolution,
        screen_color_depth:   meta.screen_color_depth,
        pixel_ratio:          meta.pixel_ratio,
        installed_fonts_hash: meta.installed_fonts_hash,
        webgl_renderer:       meta.webgl_renderer,
      }
    });
  }

  /**
   * @deprecated Use findOrCreate(fingerprintHash, DeviceInfo) instead.
   * Kept for backwards compatibility with callers that still pass raw snake_case metadata.
   */
  static async findOrCreateByHash(
    fingerprintHash: string,
    metadata: DeviceMetadata
  ) {
    const existing = await prisma.deviceDetail.findFirst({
      where: { fingerprint_hash: fingerprintHash }
    });

    if (existing) return existing;

    return await prisma.deviceDetail.create({
      data: {
        fingerprint_hash:     fingerprintHash,
        mac_address:          metadata.mac_address,
        user_agent:           metadata.user_agent,
        device_type:          metadata.device_type,
        screen_resolution:    metadata.screen_resolution,
        screen_color_depth:   metadata.screen_color_depth,
        pixel_ratio:          metadata.pixel_ratio,
        installed_fonts_hash: metadata.installed_fonts_hash,
        webgl_renderer:       metadata.webgl_renderer,
      }
    });
  }

  /**
   * Find or create device using raw fingerprint data (will be hashed)
   */
  static async createOrUpdateDevice(
    fingerprintData: string,
    metadata: DeviceMetadata
  ) {
    const fingerprintHash = this.hashFingerprint(fingerprintData);
    return this.findOrCreateByHash(fingerprintHash, metadata);
  }

  /**
   * Find device by pre-computed hash (returns null if not found)
   */
  static async findByHash(fingerprintHash: string) {
    return await prisma.deviceDetail.findFirst({
      where: { fingerprint_hash: fingerprintHash }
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
