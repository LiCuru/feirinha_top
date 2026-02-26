"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.DeviceDetailService = void 0;
const prismaClient_1 = require("../prismaClient");
const crypto_1 = require("crypto");
function toMetadata(info) {
    return {
        user_agent: info.userAgent ?? undefined,
        device_type: info.deviceType ?? undefined,
        screen_resolution: info.screenResolution ?? undefined,
        screen_color_depth: info.screenColorDepth ?? undefined,
        pixel_ratio: info.pixelRatio ?? undefined,
        mac_address: info.macAddress ?? undefined,
        installed_fonts_hash: info.installedFontsHash ?? undefined,
        webgl_renderer: info.webglRenderer ?? undefined,
    };
}
class DeviceDetailService {
    static hashFingerprint(fingerprintData) {
        return (0, crypto_1.createHash)('sha256').update(fingerprintData).digest('hex');
    }
    /**
     * Find or create a device_detail record from a pre-computed fingerprint hash
     * and a DeviceInfo object.  This is the single entry point used by all callers
     * (session creation, login, 2FA) — the camelCase → snake_case mapping lives
     * here and nowhere else.
     */
    static async findOrCreate(fingerprintHash, info) {
        const existing = await prismaClient_1.prisma.deviceDetail.findFirst({
            where: { fingerprint_hash: fingerprintHash }
        });
        if (existing)
            return existing;
        const meta = toMetadata(info);
        return await prismaClient_1.prisma.deviceDetail.create({
            data: {
                fingerprint_hash: fingerprintHash,
                mac_address: meta.mac_address,
                user_agent: meta.user_agent,
                device_type: meta.device_type,
                screen_resolution: meta.screen_resolution,
                screen_color_depth: meta.screen_color_depth,
                pixel_ratio: meta.pixel_ratio,
                installed_fonts_hash: meta.installed_fonts_hash,
                webgl_renderer: meta.webgl_renderer,
            }
        });
    }
    /**
     * @deprecated Use findOrCreate(fingerprintHash, DeviceInfo) instead.
     * Kept for backwards compatibility with callers that still pass raw snake_case metadata.
     */
    static async findOrCreateByHash(fingerprintHash, metadata) {
        const existing = await prismaClient_1.prisma.deviceDetail.findFirst({
            where: { fingerprint_hash: fingerprintHash }
        });
        if (existing)
            return existing;
        return await prismaClient_1.prisma.deviceDetail.create({
            data: {
                fingerprint_hash: fingerprintHash,
                mac_address: metadata.mac_address,
                user_agent: metadata.user_agent,
                device_type: metadata.device_type,
                screen_resolution: metadata.screen_resolution,
                screen_color_depth: metadata.screen_color_depth,
                pixel_ratio: metadata.pixel_ratio,
                installed_fonts_hash: metadata.installed_fonts_hash,
                webgl_renderer: metadata.webgl_renderer,
            }
        });
    }
    /**
     * Find or create device using raw fingerprint data (will be hashed)
     */
    static async createOrUpdateDevice(fingerprintData, metadata) {
        const fingerprintHash = this.hashFingerprint(fingerprintData);
        return this.findOrCreateByHash(fingerprintHash, metadata);
    }
    /**
     * Find device by pre-computed hash (returns null if not found)
     */
    static async findByHash(fingerprintHash) {
        return await prismaClient_1.prisma.deviceDetail.findFirst({
            where: { fingerprint_hash: fingerprintHash }
        });
    }
    static async getDeviceById(deviceId) {
        return await prismaClient_1.prisma.deviceDetail.findUnique({
            where: { id: deviceId }
        });
    }
    static async getDeviceByFingerprint(fingerprintData) {
        const fingerprintHash = this.hashFingerprint(fingerprintData);
        return await prismaClient_1.prisma.deviceDetail.findFirst({
            where: { fingerprint_hash: fingerprintHash }
        });
    }
    static async getDevicesByUser(userId) {
        const sessions = await prismaClient_1.prisma.sessaoDetail.findMany({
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
    static async isDeviceBlacklisted(userId, deviceId) {
        const blacklisted = await prismaClient_1.prisma.usuarioBlacklistedDevice.findFirst({
            where: {
                usuario_id: userId,
                device_detail_id: deviceId
            }
        });
        return !!blacklisted;
    }
    static async blacklistDevice(userId, deviceId) {
        return await prismaClient_1.prisma.usuarioBlacklistedDevice.create({
            data: {
                usuario_id: userId,
                device_detail_id: deviceId
            }
        });
    }
    static async removeFromBlacklist(userId, deviceId) {
        await prismaClient_1.prisma.usuarioBlacklistedDevice.deleteMany({
            where: {
                usuario_id: userId,
                device_detail_id: deviceId
            }
        });
    }
}
exports.DeviceDetailService = DeviceDetailService;
//# sourceMappingURL=deviceDetailService.js.map