import { prisma } from '../../prismaClient';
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
  macAddress?: string | null;
}

/** @internal snake_case shape used only inside DeviceDetailService for Prisma calls */
interface DeviceMetadata {
  mac_address?: string | null;
  user_agent?: string | null;
  device_type?: string | null;
  screen_resolution?: string | null;
  screen_color_depth?: number | null;
  pixel_ratio?: number | null;
}

function toMetadata(info: DeviceInfo): DeviceMetadata {
  return {
    user_agent:         info.userAgent        ?? undefined,
    device_type:        info.deviceType       ?? undefined,
    screen_resolution:  info.screenResolution ?? undefined,
    screen_color_depth: info.screenColorDepth ?? undefined,
    pixel_ratio:        info.pixelRatio       ?? undefined,
    mac_address:        info.macAddress       ?? undefined,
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

    const meta = toMetadata(info);
    if (existing) {
      // O identificador não muda quando o navegador atualiza ou o celular é
      // virado (2026-11-28); a linha guarda o que o aparelho informou POR
      // ÚLTIMO, para o painel não mostrar uma versão de navegador antiga.
      const mudou =
        (meta.user_agent && meta.user_agent !== existing.user_agent) ||
        (meta.screen_resolution && meta.screen_resolution !== existing.screen_resolution);
      if (!mudou) return existing;
      return await prisma.deviceDetail.update({
        where: { id: existing.id },
        data: {
          user_agent:        meta.user_agent ?? existing.user_agent,
          screen_resolution: meta.screen_resolution ?? existing.screen_resolution,
        },
      });
    }

    return await prisma.deviceDetail.create({
      data: {
        fingerprint_hash:   fingerprintHash,
        mac_address:        meta.mac_address,
        user_agent:         meta.user_agent,
        device_type:        meta.device_type,
        screen_resolution:  meta.screen_resolution,
        screen_color_depth: meta.screen_color_depth,
        pixel_ratio:        meta.pixel_ratio,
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
        fingerprint_hash:   fingerprintHash,
        mac_address:        metadata.mac_address,
        user_agent:         metadata.user_agent,
        device_type:        metadata.device_type,
        screen_resolution:  metadata.screen_resolution,
        screen_color_depth: metadata.screen_color_depth,
        pixel_ratio:        metadata.pixel_ratio,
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

  static async isDeviceForbidden(userId: string, deviceId: string): Promise<boolean> {
    const forbidden = await prisma.usuarioForbiddenDevice.findFirst({
      where: {
        usuario_id: userId,
        device_detail_id: deviceId
      }
    });

    return !!forbidden;
  }

  static async forbidDevice(userId: string, deviceId: string, motivo?: string) {
    // D110: nunca em branco — sem texto, fica dito que ninguém informou o motivo.
    const descricao = motivo?.trim() ? `Aparelho proibido nesta conta: ${motivo.trim()}` : 'Aparelho proibido nesta conta, sem motivo informado por quem chamou';
    return await prisma.usuarioForbiddenDevice.create({
      data: {
        usuario_id: userId,
        device_detail_id: deviceId,
        reason: descricao.slice(0, 255),
        detalhes: { regra: 'decisao_manual', descricao, decidido_por: 'sistema', numeros: {}, provas: {} },
      }
    });
  }

  static async unforbidDevice(userId: string, deviceId: string) {
    await prisma.usuarioForbiddenDevice.deleteMany({
      where: {
        usuario_id: userId,
        device_detail_id: deviceId
      }
    });
  }
}
