"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.reviewAutoAction = exports.reviewSuspiciousActivity = exports.getUserSecurityProfile = exports.getAutoActionTypeSuggestions = exports.getSuspiciousActivityReasonSuggestions = exports.getAutoActionLogs = exports.getSuspiciousActivityLogs = exports.getActivityLogTableSuggestions = exports.getActivityLogUserSuggestions = exports.getActivityLogs = exports.getTableRecord = exports.getUserDetail = exports.getSuspiciousActivities = exports.getTwoFactorAttempts = exports.getDeviceDetail = exports.getActiveBlacklistedDevices = exports.getActiveLockouts = exports.getRecentlyRevokedSessions = exports.getSuspiciousTimeline = exports.getLoginTimeline = exports.getTopRiskUsers = exports.getSystemOverview = void 0;
const securityDashboardService_1 = require("../services/security/securityDashboardService");
const getSystemOverview = async (req, res) => {
    try {
        const days = req.query.days ? parseInt(req.query.days) : 30;
        const data = await securityDashboardService_1.SecurityDashboardService.getSystemOverview({ days });
        res.json(data);
    }
    catch (e) {
        console.error('[securityDashboard] getSystemOverview:', e);
        res.status(500).json({ error: 'Erro interno do servidor' });
    }
};
exports.getSystemOverview = getSystemOverview;
const getTopRiskUsers = async (req, res) => {
    try {
        const days = req.query.days ? parseInt(req.query.days) : 30;
        const limit = req.query.limit ? parseInt(req.query.limit) : 20;
        const data = await securityDashboardService_1.SecurityDashboardService.getTopRiskUsers({ days }, limit);
        res.json(data);
    }
    catch (e) {
        console.error('[securityDashboard] getTopRiskUsers:', e);
        res.status(500).json({ error: 'Erro interno do servidor' });
    }
};
exports.getTopRiskUsers = getTopRiskUsers;
const getLoginTimeline = async (req, res) => {
    try {
        const days = req.query.days ? parseInt(req.query.days) : 30;
        const data = await securityDashboardService_1.SecurityDashboardService.getLoginTimeline({ days });
        res.json(data);
    }
    catch (e) {
        console.error('[securityDashboard] getLoginTimeline:', e);
        res.status(500).json({ error: 'Erro interno do servidor' });
    }
};
exports.getLoginTimeline = getLoginTimeline;
const getSuspiciousTimeline = async (req, res) => {
    try {
        const days = req.query.days ? parseInt(req.query.days) : 30;
        const data = await securityDashboardService_1.SecurityDashboardService.getSuspiciousActivityTimeline({ days });
        res.json(data);
    }
    catch (e) {
        console.error('[securityDashboard] getSuspiciousTimeline:', e);
        res.status(500).json({ error: 'Erro interno do servidor' });
    }
};
exports.getSuspiciousTimeline = getSuspiciousTimeline;
const getRecentlyRevokedSessions = async (req, res) => {
    try {
        const days = req.query.days ? parseInt(req.query.days) : 30;
        const limit = req.query.limit ? parseInt(req.query.limit) : 50;
        const data = await securityDashboardService_1.SecurityDashboardService.getRecentlyRevokedSessions({ days }, limit);
        res.json(data);
    }
    catch (e) {
        console.error('[securityDashboard] getRecentlyRevokedSessions:', e);
        res.status(500).json({ error: 'Erro interno do servidor' });
    }
};
exports.getRecentlyRevokedSessions = getRecentlyRevokedSessions;
const getActiveLockouts = async (_req, res) => {
    try {
        const data = await securityDashboardService_1.SecurityDashboardService.getActiveLockouts();
        res.json(data);
    }
    catch (e) {
        console.error('[securityDashboard] getActiveLockouts:', e);
        res.status(500).json({ error: 'Erro interno do servidor' });
    }
};
exports.getActiveLockouts = getActiveLockouts;
const getActiveBlacklistedDevices = async (req, res) => {
    try {
        const limit = req.query.limit ? parseInt(req.query.limit) : 100;
        const data = await securityDashboardService_1.SecurityDashboardService.getActiveBlacklistedDevices(limit);
        res.json(data);
    }
    catch (e) {
        console.error('[securityDashboard] getActiveForbiddenDevices:', e);
        res.status(500).json({ error: 'Erro interno do servidor' });
    }
};
exports.getActiveBlacklistedDevices = getActiveBlacklistedDevices;
const getDeviceDetail = async (req, res) => {
    try {
        const { deviceId } = req.params;
        const data = await securityDashboardService_1.SecurityDashboardService.getDeviceDetail(deviceId);
        if (!data) {
            res.status(404).json({ error: 'Dispositivo não encontrado' });
            return;
        }
        res.json(data);
    }
    catch (e) {
        console.error('[securityDashboard] getDeviceDetail:', e);
        res.status(500).json({ error: 'Erro interno do servidor' });
    }
};
exports.getDeviceDetail = getDeviceDetail;
const getTwoFactorAttempts = async (req, res) => {
    try {
        const days = req.query.days ? parseInt(req.query.days) : 30;
        const limit = req.query.limit ? parseInt(req.query.limit) : 200;
        const data = await securityDashboardService_1.SecurityDashboardService.getTwoFactorAttempts({ days }, limit);
        res.json(data);
    }
    catch (e) {
        console.error('[securityDashboard] getTwoFactorAttempts:', e);
        res.status(500).json({ error: 'Erro interno do servidor' });
    }
};
exports.getTwoFactorAttempts = getTwoFactorAttempts;
const getSuspiciousActivities = async (req, res) => {
    try {
        const days = req.query.days ? parseInt(req.query.days) : 30;
        const limit = req.query.limit ? parseInt(req.query.limit) : 200;
        const data = await securityDashboardService_1.SecurityDashboardService.getSuspiciousActivities({ days }, limit);
        res.json(data);
    }
    catch (e) {
        console.error('[securityDashboard] getSuspiciousActivities:', e);
        res.status(500).json({ error: 'Erro interno do servidor' });
    }
};
exports.getSuspiciousActivities = getSuspiciousActivities;
const getUserDetail = async (req, res) => {
    try {
        const { usuarioId } = req.params;
        const data = await securityDashboardService_1.SecurityDashboardService.getUserDetail(usuarioId);
        if (!data) {
            res.status(404).json({ error: 'Usuário não encontrado' });
            return;
        }
        res.json(data);
    }
    catch (e) {
        console.error('[securityDashboard] getUserDetail:', e);
        res.status(500).json({ error: 'Erro interno do servidor' });
    }
};
exports.getUserDetail = getUserDetail;
const getTableRecord = async (req, res) => {
    try {
        const { tableName, tableId } = req.params;
        const data = await securityDashboardService_1.SecurityDashboardService.getTableRecord(tableName, tableId);
        if (!data) {
            res.status(404).json({ error: 'Registro não encontrado' });
            return;
        }
        res.json(data);
    }
    catch (e) {
        console.error('[securityDashboard] getTableRecord:', e);
        res.status(500).json({ error: 'Erro interno do servidor' });
    }
};
exports.getTableRecord = getTableRecord;
const getActivityLogs = async (req, res) => {
    try {
        const days = req.query.days ? parseInt(req.query.days) : 1;
        const limit = req.query.limit ? parseInt(req.query.limit) : 500;
        const usuarioId = req.query.usuarioId;
        const deviceDetailId = req.query.deviceDetailId;
        const ipAddress = req.query.ipAddress;
        const httpMethod = req.query.httpMethod;
        const statusCode = req.query.statusCode ? parseInt(req.query.statusCode) : undefined;
        const endpoint = req.query.endpoint;
        const tableName = req.query.tableName;
        console.log('[getActivityLogs] Fetching logs with filters:', {
            days, limit, usuarioId, deviceDetailId, ipAddress, httpMethod, statusCode, endpoint, tableName
        });
        const data = await securityDashboardService_1.SecurityDashboardService.getActivityLogs({ days }, limit, { usuarioId, deviceDetailId, ipAddress, httpMethod, statusCode, endpoint, tableName });
        console.log(`[getActivityLogs] Returning ${data.length} activity logs`);
        res.json(data);
    }
    catch (e) {
        console.error('[securityDashboard] getActivityLogs:', e);
        res.status(500).json({ error: 'Erro interno do servidor' });
    }
};
exports.getActivityLogs = getActivityLogs;
const getActivityLogUserSuggestions = async (req, res) => {
    try {
        const query = req.query.q || '';
        const limit = req.query.limit ? parseInt(req.query.limit) : 10;
        const data = await securityDashboardService_1.SecurityDashboardService.getActivityLogUserSuggestions(query, limit);
        res.json(data);
    }
    catch (e) {
        console.error('[securityDashboard] getActivityLogUserSuggestions:', e);
        res.status(500).json({ error: 'Erro interno do servidor' });
    }
};
exports.getActivityLogUserSuggestions = getActivityLogUserSuggestions;
const getActivityLogTableSuggestions = async (req, res) => {
    try {
        const query = req.query.q || '';
        const data = await securityDashboardService_1.SecurityDashboardService.getActivityLogTableSuggestions(query);
        res.json(data);
    }
    catch (e) {
        console.error('[securityDashboard] getActivityLogTableSuggestions:', e);
        res.status(500).json({ error: 'Erro interno do servidor' });
    }
};
exports.getActivityLogTableSuggestions = getActivityLogTableSuggestions;
const getSuspiciousActivityLogs = async (req, res) => {
    try {
        const days = req.query.days ? parseInt(req.query.days) : 7;
        const limit = req.query.limit ? parseInt(req.query.limit) : 500;
        const deviceDetailId = req.query.deviceDetailId;
        const ipAddress = req.query.ipAddress;
        const reason = req.query.reason;
        const autoAction = req.query.autoAction;
        const riskScore = req.query.riskScore ? parseInt(req.query.riskScore) : undefined;
        const reviewed = req.query.reviewed;
        console.log('[getSuspiciousActivityLogs] Fetching logs with filters:', {
            days, limit, deviceDetailId, ipAddress, reason, autoAction, riskScore, reviewed
        });
        const data = await securityDashboardService_1.SecurityDashboardService.getSuspiciousActivityLogs({ days }, limit, { deviceDetailId, ipAddress, reason, autoAction, riskScore, reviewed });
        console.log(`[getSuspiciousActivityLogs] Returning ${data.length} suspicious activity logs`);
        res.json(data);
    }
    catch (e) {
        console.error('[securityDashboard] getSuspiciousActivityLogs:', e);
        res.status(500).json({ error: 'Erro interno do servidor' });
    }
};
exports.getSuspiciousActivityLogs = getSuspiciousActivityLogs;
const getAutoActionLogs = async (req, res) => {
    try {
        const days = req.query.days ? parseInt(req.query.days) : 7;
        const limit = req.query.limit ? parseInt(req.query.limit) : 500;
        const actionType = req.query.actionType;
        const actionStatus = req.query.actionStatus;
        const deviceDetailId = req.query.deviceDetailId;
        const usuarioId = req.query.usuarioId;
        const riskScore = req.query.riskScore ? parseInt(req.query.riskScore) : undefined;
        const threatReason = req.query.threatReason;
        const reviewed = req.query.reviewed;
        console.log('[getAutoActionLogs] Fetching logs with filters:', {
            days, limit, actionType, actionStatus, deviceDetailId, usuarioId, riskScore, threatReason, reviewed
        });
        const data = await securityDashboardService_1.SecurityDashboardService.getAutoActionLogs({ days }, limit, { actionType, actionStatus, deviceDetailId, usuarioId, riskScore, threatReason, reviewed });
        console.log(`[getAutoActionLogs] Returning ${data.length} auto-action logs`);
        res.json(data);
    }
    catch (e) {
        console.error('[securityDashboard] getAutoActionLogs ERROR:', e);
        console.error('[securityDashboard] Error stack:', e.stack);
        console.error('[securityDashboard] Error message:', e.message);
        res.status(500).json({ error: 'Erro interno do servidor', details: e.message });
    }
};
exports.getAutoActionLogs = getAutoActionLogs;
const getSuspiciousActivityReasonSuggestions = async (req, res) => {
    try {
        const query = req.query.q || '';
        const data = await securityDashboardService_1.SecurityDashboardService.getSuspiciousActivityReasonSuggestions(query);
        res.json(data);
    }
    catch (e) {
        console.error('[securityDashboard] getSuspiciousActivityReasonSuggestions:', e);
        res.status(500).json({ error: 'Erro interno do servidor' });
    }
};
exports.getSuspiciousActivityReasonSuggestions = getSuspiciousActivityReasonSuggestions;
const getAutoActionTypeSuggestions = async (req, res) => {
    try {
        const query = req.query.q || '';
        const data = await securityDashboardService_1.SecurityDashboardService.getAutoActionTypeSuggestions(query);
        res.json(data);
    }
    catch (e) {
        console.error('[securityDashboard] getAutoActionTypeSuggestions:', e);
        res.status(500).json({ error: 'Erro interno do servidor' });
    }
};
exports.getAutoActionTypeSuggestions = getAutoActionTypeSuggestions;
const getUserSecurityProfile = async (req, res) => {
    try {
        const { usuarioId } = req.params;
        const days = req.query.days ? parseInt(req.query.days) : 30;
        const data = await securityDashboardService_1.SecurityDashboardService.getUserSecurityProfile(usuarioId, days);
        res.json(data);
    }
    catch (e) {
        if (e?.name === 'NotFoundError' || e?.code === 'P2025') {
            res.status(404).json({ error: 'Usuário não encontrado' });
            return;
        }
        console.error('[securityDashboard] getUserSecurityProfile:', e);
        res.status(500).json({ error: 'Erro interno do servidor' });
    }
};
exports.getUserSecurityProfile = getUserSecurityProfile;
const reviewSuspiciousActivity = async (req, res) => {
    try {
        const { id } = req.params;
        const { reviewNote } = req.body;
        const reviewedBy = req.user.id;
        if (!id) {
            res.status(400).json({ error: 'ID da atividade suspeita é obrigatório' });
            return;
        }
        await securityDashboardService_1.SecurityDashboardService.reviewSuspiciousActivity(id, reviewedBy, reviewNote);
        res.json({ success: true, message: 'Revisão salva com sucesso' });
    }
    catch (e) {
        if (e?.code === 'P2025') {
            res.status(404).json({ error: 'Atividade suspeita não encontrada' });
            return;
        }
        console.error('[securityDashboard] reviewSuspiciousActivity:', e);
        res.status(500).json({ error: 'Erro ao salvar revisão' });
    }
};
exports.reviewSuspiciousActivity = reviewSuspiciousActivity;
const reviewAutoAction = async (req, res) => {
    try {
        const { id } = req.params;
        const { reviewNote } = req.body;
        const reviewedBy = req.user.id;
        if (!id) {
            res.status(400).json({ error: 'ID da ação automática é obrigatório' });
            return;
        }
        await securityDashboardService_1.SecurityDashboardService.reviewAutoAction(id, reviewedBy, reviewNote);
        res.json({ success: true, message: 'Revisão salva com sucesso' });
    }
    catch (e) {
        if (e?.code === 'P2025') {
            res.status(404).json({ error: 'Ação automática não encontrada' });
            return;
        }
        console.error('[securityDashboard] reviewAutoAction:', e);
        res.status(500).json({ error: 'Erro ao salvar revisão' });
    }
};
exports.reviewAutoAction = reviewAutoAction;
//# sourceMappingURL=securityDashboard.controllers.js.map