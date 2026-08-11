"use strict";
/**
 * IP Block Management Controller
 *
 * Admin endpoints for managing IP blocks
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.getIPBlocks = getIPBlocks;
exports.blockIP = blockIP;
exports.unblockIP = unblockIP;
exports.getAllIPBlockHistory = getAllIPBlockHistory;
exports.getIPBlockHistory = getIPBlockHistory;
const prismaClient_1 = require("../prismaClient");
const suspiciousActivityAutoActionService_1 = require("../services/security/suspiciousActivityAutoActionService");
const adminActionLogService_1 = require("../services/security/adminActionLogService");
const getClientIP_1 = require("../utils/getClientIP");
/**
 * GET /admin/security/ip-blocks
 * Get IP blocks with optional filters
 */
async function getIPBlocks(req, res) {
    try {
        const { ipAddress, status = 'active', riskScore, blockedBy, } = req.query;
        const now = new Date();
        const where = {};
        // Filter by IP address
        if (ipAddress) {
            where.ip_address = { contains: ipAddress };
        }
        // Filter by status
        if (status === 'active') {
            where.expires_at = { gt: now };
            where.unblocked_at = null;
        }
        else if (status === 'expired') {
            where.expires_at = { lte: now };
            where.unblocked_at = null;
        }
        else if (status === 'unblocked') {
            where.unblocked_at = { not: null };
        }
        // 'all' = no filter
        // Filter by risk score (minimum)
        if (riskScore) {
            where.risk_score = { gte: parseInt(riskScore) };
        }
        // Filter by blocked by (auto vs manual)
        if (blockedBy === 'auto') {
            where.blocked_by = null;
        }
        else if (blockedBy === 'manual') {
            where.blocked_by = { not: null };
        }
        // 'all' = no filter
        const ipBlocks = await prismaClient_1.prisma.ipBlock.findMany({
            where,
            orderBy: { blocked_at: 'desc' },
            take: 500,
            include: {
                blocked_by_user: {
                    select: {
                        email: true,
                        usuario_nomes: {
                            select: { nome: true },
                            orderBy: { timestamp: 'desc' },
                            take: 1,
                        },
                    },
                },
                unblocked_by_user: {
                    select: {
                        email: true,
                        usuario_nomes: {
                            select: { nome: true },
                            orderBy: { timestamp: 'desc' },
                            take: 1,
                        },
                    },
                },
            },
        });
        // Format response
        const formatted = ipBlocks.map((block) => ({
            id: block.id,
            ipAddress: block.ip_address,
            blockedAt: block.blocked_at.toISOString(),
            expiresAt: block.expires_at.toISOString(),
            reason: block.reason,
            riskScore: block.risk_score,
            blockedBy: block.blocked_by,
            blockedByEmail: block.blocked_by_user?.email ?? null,
            blockedByNome: block.blocked_by_user?.usuario_nomes?.[0]?.nome ?? null,
            autoActionLogId: block.auto_action_log_id,
            unblockedAt: block.unblocked_at?.toISOString() ?? null,
            unblockedBy: block.unblocked_by,
            unblockedByEmail: block.unblocked_by_user?.email ?? null,
            unblockedByNome: block.unblocked_by_user?.usuario_nomes?.[0]?.nome ?? null,
            unblockReason: block.unblock_reason,
            createdAt: block.created_at.toISOString(),
            updatedAt: block.updated_at.toISOString(),
        }));
        res.json(formatted);
    }
    catch (error) {
        console.error('[getIPBlocks] Error:', error);
        res.status(500).json({ error: 'Erro ao buscar bloqueios de IP' });
    }
}
/**
 * POST /admin/security/ip-blocks
 * Manually block an IP address
 */
async function blockIP(req, res) {
    try {
        const { ipAddress, reason, durationHours = 24 } = req.body;
        if (!ipAddress || !reason) {
            return res.status(400).json({ error: 'IP address e razão são obrigatórios' });
        }
        // Validate IP format (basic)
        const ipRegex = /^(?:[0-9]{1,3}\.){3}[0-9]{1,3}$|^([0-9a-fA-F]{0,4}:){2,7}[0-9a-fA-F]{0,4}$/;
        if (!ipRegex.test(ipAddress)) {
            return res.status(400).json({ error: 'Formato de IP inválido' });
        }
        const adminUserId = req.user?.id;
        if (!adminUserId) {
            return res.status(401).json({ error: 'Usuário não autenticado' });
        }
        const blockId = await suspiciousActivityAutoActionService_1.SuspiciousActivityAutoActionService.manuallyBlockIP(ipAddress, reason, adminUserId, parseInt(String(durationHours)));
        await adminActionLogService_1.AdminActionLogService.record({
            adminId: adminUserId,
            action: 'block_ip',
            targetType: 'ip',
            targetId: ipAddress,
            reason,
            metadata: { durationHours: parseInt(String(durationHours)) },
            ipAddress: (0, getClientIP_1.getClientIP)(req) ?? null,
        });
        res.json({ blockId, message: 'IP bloqueado com sucesso' });
    }
    catch (error) {
        console.error('[blockIP] Error:', error);
        res.status(500).json({ error: 'Erro ao bloquear IP' });
    }
}
/**
 * DELETE /admin/security/ip-blocks/:ipAddress
 * Manually unblock an IP address
 */
async function unblockIP(req, res) {
    try {
        const { ipAddress } = req.params;
        const { reason } = req.body;
        if (!reason) {
            return res.status(400).json({ error: 'Razão do desbloqueio é obrigatória' });
        }
        const adminUserId = req.user?.id;
        if (!adminUserId) {
            return res.status(401).json({ error: 'Usuário não autenticado' });
        }
        const count = await suspiciousActivityAutoActionService_1.SuspiciousActivityAutoActionService.manuallyUnblockIP(decodeURIComponent(ipAddress), adminUserId, reason);
        if (count === 0) {
            return res.status(404).json({ error: 'Nenhum bloqueio ativo encontrado para este IP' });
        }
        await adminActionLogService_1.AdminActionLogService.record({
            adminId: adminUserId,
            action: 'unblock_ip',
            targetType: 'ip',
            targetId: decodeURIComponent(ipAddress),
            reason,
            metadata: { unblockedCount: count },
            ipAddress: (0, getClientIP_1.getClientIP)(req) ?? null,
        });
        res.json({ unblockedCount: count, message: 'IP desbloqueado com sucesso' });
    }
    catch (error) {
        console.error('[unblockIP] Error:', error);
        res.status(500).json({ error: 'Erro ao desbloquear IP' });
    }
}
/**
 * GET /admin/security/ip-blocks/history
 * Get all IP block history with pagination and date filtering
 */
async function getAllIPBlockHistory(req, res) {
    try {
        const page = parseInt(req.query.page) || 1;
        const pageSize = parseInt(req.query.pageSize) || 25;
        const startDate = req.query.startDate;
        const endDate = req.query.endDate;
        const skip = (page - 1) * pageSize;
        // Build where clause
        const where = {};
        if (startDate || endDate) {
            where.created_at = {};
            if (startDate)
                where.created_at.gte = new Date(startDate);
            if (endDate)
                where.created_at.lte = new Date(endDate);
        }
        const [blocks, total] = await Promise.all([
            prismaClient_1.prisma.ipBlock.findMany({
                where,
                include: {
                    blocked_by_user: {
                        select: {
                            email: true,
                            usuario_nomes: {
                                select: { nome: true },
                                orderBy: { timestamp: 'desc' },
                                take: 1,
                            },
                        },
                    },
                    unblocked_by_user: {
                        select: {
                            email: true,
                            usuario_nomes: {
                                select: { nome: true },
                                orderBy: { timestamp: 'desc' },
                                take: 1,
                            },
                        },
                    },
                },
                orderBy: { created_at: 'desc' },
                skip,
                take: pageSize,
            }),
            prismaClient_1.prisma.ipBlock.count({ where }),
        ]);
        // Format response
        const formatted = blocks.map((block) => ({
            id: block.id,
            ipAddress: block.ip_address,
            blockedAt: block.blocked_at.toISOString(),
            expiresAt: block.expires_at.toISOString(),
            reason: block.reason,
            riskScore: block.risk_score,
            blockedBy: block.blocked_by,
            blockedByEmail: block.blocked_by_user?.email ?? null,
            blockedByNome: block.blocked_by_user?.usuario_nomes?.[0]?.nome ?? null,
            autoActionLogId: block.auto_action_log_id,
            unblockedAt: block.unblocked_at?.toISOString() ?? null,
            unblockedBy: block.unblocked_by,
            unblockedByEmail: block.unblocked_by_user?.email ?? null,
            unblockedByNome: block.unblocked_by_user?.usuario_nomes?.[0]?.nome ?? null,
            unblockReason: block.unblock_reason,
            createdAt: block.created_at.toISOString(),
            updatedAt: block.updated_at.toISOString(),
        }));
        res.json({ blocks: formatted, total });
    }
    catch (error) {
        console.error('[getAllIPBlockHistory] Error:', error);
        res.status(500).json({ error: 'Erro ao buscar histórico de bloqueios' });
    }
}
/**
 * GET /admin/security/ip-blocks/:ipAddress/history
 * Get block history for a specific IP
 */
async function getIPBlockHistory(req, res) {
    try {
        const { ipAddress } = req.params;
        const history = await suspiciousActivityAutoActionService_1.SuspiciousActivityAutoActionService.getIPBlockHistory(decodeURIComponent(ipAddress));
        res.json(history);
    }
    catch (error) {
        console.error('[getIPBlockHistory] Error:', error);
        res.status(500).json({ error: 'Erro ao buscar histórico de bloqueios' });
    }
}
//# sourceMappingURL=ipBlock.controller.js.map