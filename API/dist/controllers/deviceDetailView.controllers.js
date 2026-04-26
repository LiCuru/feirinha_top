"use strict";
/**
 * Device Detail View Controller
 *
 * Provides comprehensive view of all data related to a specific device_detail_id
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.getDeviceDetailView = void 0;
const prismaClient_1 = require("../prismaClient");
/**
 * Get all data related to a specific device_detail_id
 */
const getDeviceDetailView = async (req, res) => {
    try {
        const { id } = req.params;
        const days = parseInt(req.query.days) || 7;
        if (!id) {
            res.status(400).json({ error: 'device_detail_id é obrigatório' });
            return;
        }
        // Calculate date threshold
        const dateThreshold = new Date();
        dateThreshold.setDate(dateThreshold.getDate() - days);
        // Verify device exists
        const device = await prismaClient_1.prisma.deviceDetail.findUnique({
            where: { id },
            select: {
                id: true,
                fingerprint_hash: true,
                user_agent: true,
                device_type: true,
                screen_resolution: true,
                screen_color_depth: true,
                pixel_ratio: true,
                mac_address: true,
                created_at: true,
            },
        });
        if (!device) {
            res.status(404).json({ error: 'Dispositivo não encontrado' });
            return;
        }
        // Fetch all related data in parallel
        const [sessions, sessionDetails, suspiciousActivities, autoActions, userActivities, loginAttempts, lockouts, forbiddenDevices, trustedDevices, userForbiddenDevices, twoFactorAttempts, passwordResetAsking, passwordResetConfirmation, passwords,] = await Promise.all([
            // Sessions
            prismaClient_1.prisma.sessao.findMany({
                where: {
                    device_detail_id: id,
                    created_at: { gte: dateThreshold }
                },
                select: {
                    id: true,
                    usuario_id: true,
                    ip_address: true,
                    device_type: true,
                    revoked: true,
                    revoked_at: true,
                    revoked_reason: true,
                    expires_at: true,
                    created_at: true,
                    last_used_at: true,
                    usuario: { select: { email: true } },
                },
                orderBy: { created_at: 'desc' },
                take: 100,
            }),
            // Session Details
            prismaClient_1.prisma.sessaoDetail.findMany({
                where: {
                    device_detail_id: id,
                    created_at: { gte: dateThreshold }
                },
                select: {
                    id: true,
                    sessao_id: true,
                    revoked: true,
                    revoked_at: true,
                    revoked_reason: true,
                    revoked_by: true,
                    created_at: true,
                    logout_time: true,
                },
                orderBy: { created_at: 'desc' },
                take: 100,
            }),
            // Suspicious Activities
            prismaClient_1.prisma.suspiciousActivityLog.findMany({
                where: {
                    device_detail_id: id,
                    created_at: { gte: dateThreshold }
                },
                select: {
                    id: true,
                    risk_score: true,
                    reason: true,
                    auto_action_taken: true,
                    reviewed_by: true,
                    reviewed_at: true,
                    review_note: true,
                    created_at: true,
                },
                orderBy: { created_at: 'desc' },
                take: 100,
            }),
            // Auto Actions
            prismaClient_1.prisma.autoActionLog.findMany({
                where: {
                    device_detail_id: id,
                    executed_at: { gte: dateThreshold }
                },
                select: {
                    id: true,
                    action_type: true,
                    action_status: true,
                    risk_score: true,
                    threat_reason: true,
                    action_result: true,
                    executed_at: true,
                    error_message: true,
                },
                orderBy: { executed_at: 'desc' },
                take: 100,
            }),
            // User Activity Logs
            prismaClient_1.prisma.userActivityLog.findMany({
                where: {
                    device_detail_id: id,
                    timestamp: { gte: dateThreshold }
                },
                select: {
                    id: true,
                    usuario_id: true,
                    ip_address: true,
                    http_method: true,
                    endpoint: true,
                    status_code: true,
                    timestamp: true,
                    usuario: { select: { email: true } },
                },
                orderBy: { timestamp: 'desc' },
                take: 100,
            }),
            // Login Attempts
            prismaClient_1.prisma.loginAttempt.findMany({
                where: {
                    device_detail_id: id,
                    attempt_time: { gte: dateThreshold }
                },
                select: {
                    id: true,
                    usuario_id: true,
                    email: true,
                    success: true,
                    failure_reason: true,
                    attempt_time: true,
                    usuario: { select: { email: true } },
                },
                orderBy: { attempt_time: 'desc' },
                take: 100,
            }),
            // Usuario Lockouts
            prismaClient_1.prisma.usuarioLockout.findMany({
                where: {
                    device_detail_id: id,
                    locked_at: { gte: dateThreshold }
                },
                select: {
                    id: true,
                    usuario_id: true,
                    locked_at: true,
                    unlocked_at: true,
                    reason: true,
                    usuario: { select: { email: true } },
                },
                orderBy: { locked_at: 'desc' },
                take: 50,
            }),
            // Forbidden Devices (global)
            prismaClient_1.prisma.forbiddenDevice.findMany({
                where: {
                    device_detail_id: id,
                    timestamp: { gte: dateThreshold }
                },
                select: {
                    id: true,
                    timestamp: true,
                    forbidden_by: true,
                    unforbidden: true,
                    unforbidden_at: true,
                    unforbidden_by: true,
                },
                orderBy: { timestamp: 'desc' },
                take: 50,
            }),
            // Trusted Devices
            prismaClient_1.prisma.usuarioTrustedDevice.findMany({
                where: {
                    device_detail_id: id,
                    timestamp: { gte: dateThreshold }
                },
                select: {
                    id: true,
                    usuario_id: true,
                    timestamp: true,
                    untrusted_at: true,
                    usuario: { select: { email: true } },
                },
                orderBy: { timestamp: 'desc' },
                take: 50,
            }),
            // User-Specific Forbidden Devices
            prismaClient_1.prisma.usuarioForbiddenDevice.findMany({
                where: {
                    device_detail_id: id,
                    timestamp: { gte: dateThreshold }
                },
                select: {
                    id: true,
                    usuario_id: true,
                    timestamp: true,
                    unforbidden_at: true,
                    usuario: { select: { email: true } },
                },
                orderBy: { timestamp: 'desc' },
                take: 50,
            }),
            // Two-Factor Attempts
            prismaClient_1.prisma.twoFactorAttempt.findMany({
                where: {
                    device_detail_id: id,
                    created_at: { gte: dateThreshold }
                },
                select: {
                    id: true,
                    usuario_id: true,
                    attempt_type: true,
                    method: true,
                    success: true,
                    failure_reason: true,
                    created_at: true,
                    usuario: { select: { email: true } },
                },
                orderBy: { created_at: 'desc' },
                take: 100,
            }),
            // Password Reset Attempts (as asking device)
            prismaClient_1.prisma.passwordResetAttempt.findMany({
                where: {
                    device_detail_asking_id: id,
                    attempted_at: { gte: dateThreshold }
                },
                select: {
                    id: true,
                    usuario_id: true,
                    email: true,
                    success: true,
                    failure_reason: true,
                    attempted_at: true,
                    usuario: { select: { email: true } },
                },
                orderBy: { attempted_at: 'desc' },
                take: 50,
            }),
            // Password Reset Attempts (as confirmation device)
            prismaClient_1.prisma.passwordResetAttempt.findMany({
                where: {
                    device_detail_confirmation_id: id,
                    attempted_at: { gte: dateThreshold }
                },
                select: {
                    id: true,
                    usuario_id: true,
                    email: true,
                    success: true,
                    failure_reason: true,
                    attempted_at: true,
                    usuario: { select: { email: true } },
                },
                orderBy: { attempted_at: 'desc' },
                take: 50,
            }),
            // Password Changes
            prismaClient_1.prisma.usuarioPassword.findMany({
                where: {
                    device_detail_id: id,
                    created_at: { gte: dateThreshold }
                },
                select: {
                    id: true,
                    usuario_id: true,
                    is_one_time: true,
                    created_at: true,
                    created_by: true,
                    usuario: { select: { email: true } },
                },
                orderBy: { created_at: 'desc' },
                take: 50,
            }),
        ]);
        // Calculate summary statistics
        const summary = {
            totalSessions: sessions.length,
            totalLoginAttempts: loginAttempts.length,
            successfulLogins: loginAttempts.filter(l => l.success).length,
            failedLogins: loginAttempts.filter(l => !l.success).length,
            suspiciousActivities: suspiciousActivities.length,
            highRiskActivities: suspiciousActivities.filter(s => (s.risk_score ?? 0) >= 7).length,
            autoActions: autoActions.length,
            isForbidden: forbiddenDevices.some(fd => !fd.unforbidden),
            isTrusted: trustedDevices.some(td => !td.untrusted_at),
            deviceCreatedAt: device.created_at,
        };
        res.json({
            device,
            summary,
            data: {
                sessions,
                sessionDetails,
                suspiciousActivities,
                autoActions,
                userActivities,
                loginAttempts,
                lockouts,
                forbiddenDevices,
                trustedDevices,
                userForbiddenDevices,
                twoFactorAttempts,
                passwordResetAsking,
                passwordResetConfirmation,
                passwords,
            },
        });
    }
    catch (error) {
        console.error('[DeviceDetailView] Error:', error);
        res.status(500).json({
            error: 'Erro ao buscar dados do dispositivo',
            details: error.message,
        });
    }
};
exports.getDeviceDetailView = getDeviceDetailView;
//# sourceMappingURL=deviceDetailView.controllers.js.map