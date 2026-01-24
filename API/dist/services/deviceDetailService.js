"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.DeviceDetailService = void 0;
const prismaClient_1 = require("../prismaClient");
const crypto_1 = require("crypto");
class DeviceDetailService {
    static hashFingerprint(fingerprintData) {
        return (0, crypto_1.createHash)('sha256').update(fingerprintData).digest('hex');
    }
    static async createOrUpdateDevice(fingerprintData, metadata) {
        const fingerprintHash = this.hashFingerprint(fingerprintData);
        const existingDevice = await prismaClient_1.prisma.deviceDetail.findFirst({
            where: { device_fingerprint: fingerprintHash }
        });
        if (existingDevice) {
            return existingDevice;
        }
        return await prismaClient_1.prisma.deviceDetail.create({
            data: {
                device_fingerprint: fingerprintHash,
                ip_address: metadata.ip_address,
                MAC_address: metadata.MAC_address,
                user_agent: metadata.user_agent,
                device_type: metadata.device_type,
                screen_resolution: metadata.screen_resolution,
                screen_color_depth: metadata.screen_color_depth,
                pixel_ratio: metadata.pixel_ratio ? Number(metadata.pixel_ratio) : null,
                installed_fonts_hash: metadata.installed_fonts_hash,
                webgl_renderer: metadata.webgl_renderer
            }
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
            where: { device_fingerprint: fingerprintHash }
        });
    }
    static async getDevicesByUser(userId) {
        const sessions = await prismaClient_1.prisma.sessaoDetail.findMany({
            where: { usuario_id: userId },
            include: { device_detail: true },
            distinct: ['device_detail_id']
        });
        return sessions
            .map(s => s.device_detail)
            .filter((device) => device !== null);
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