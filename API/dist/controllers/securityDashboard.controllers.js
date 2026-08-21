"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.reviewAutoAction = exports.reviewSuspiciousActivity = exports.getUserSecurityProfile = exports.getAutoActionTypeSuggestions = exports.getSuspiciousActivityReasonSuggestions = exports.getAutoActionLogs = exports.getSuspiciousActivityLogs = exports.getActivityLogTableSuggestions = exports.getActivityLogUserSuggestions = exports.getActivityLogs = exports.getTableRecord = exports.getUserDetail = exports.getSuspiciousActivities = exports.getTwoFactorAttempts = exports.getDeviceDetail = exports.getActiveBlacklistedDevices = exports.getComprovantesRecusados = exports.getReembolsosContestados = exports.getActiveLockouts = exports.getRecentlyRevokedSessions = exports.getSuspiciousTimeline = exports.getLoginTimeline = exports.getTopRiskUsers = exports.getSystemOverview = void 0;
const securityDashboardService_1 = require("../services/security/securityDashboardService");
// ─── Query-param sanitisers (BE-10) ───────────────────────────────────────────
// Cap and validate numeric query params so `?limit=1000000` can't exhaust memory
// and `?days=abc` can't produce an Invalid Date that 500s downstream.
const MAX_LIMIT = 500;
const MAX_DAYS = 366;
/** Positive integer within [1, max], falling back to `def` on missing/invalid input. */
function clampInt(raw, def, max, min = 1) {
    if (raw === undefined || raw === null || raw === '')
        return def;
    const n = parseInt(String(raw), 10);
    if (!Number.isFinite(n))
        return def;
    return Math.min(Math.max(n, min), max);
}
const parseDays = (raw, def) => clampInt(raw, def, MAX_DAYS);
const parseLimit = (raw, def) => clampInt(raw, def, MAX_LIMIT);
/** Optional integer query param → number or undefined (never NaN). */
function optionalInt(raw) {
    if (raw === undefined || raw === null || raw === '')
        return undefined;
    const n = parseInt(String(raw), 10);
    return Number.isFinite(n) ? n : undefined;
}
const getSystemOverview = async (req, res) => {
    try {
        const days = parseDays(req.query.days, 30);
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
        const days = parseDays(req.query.days, 30);
        const limit = parseLimit(req.query.limit, 20);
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
        const days = parseDays(req.query.days, 30);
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
        const days = parseDays(req.query.days, 30);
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
        const days = parseDays(req.query.days, 30);
        const limit = parseLimit(req.query.limit, 50);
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
// Reembolsos por fora contestados pelo comprador — só listagem (operador
// olha padrões; nenhuma ação automática). Ver docs/REEMBOLSO_CONTESTACAO.md.
const getReembolsosContestados = async (req, res) => {
    try {
        const dias = Math.min(365, Math.max(1, Number(req.query.days) || 90));
        const limit = Math.min(500, Math.max(1, Number(req.query.limit) || 200));
        res.json(await securityDashboardService_1.SecurityDashboardService.getReembolsosContestados(dias, limit));
    }
    catch (e) {
        console.error('[securityDashboard] getReembolsosContestados:', e);
        res.status(500).json({ error: 'Erro interno do servidor' });
    }
};
exports.getReembolsosContestados = getReembolsosContestados;
// Comprovantes de Pix recusados pelo vendedor ("não confere", D37) — só
// listagem; o padrão é o sinal. Ver docs/COMPROVANTE_PIX_RECUSA.md.
const getComprovantesRecusados = async (req, res) => {
    try {
        const dias = Math.min(365, Math.max(1, Number(req.query.days) || 90));
        const limit = Math.min(500, Math.max(1, Number(req.query.limit) || 200));
        res.json(await securityDashboardService_1.SecurityDashboardService.getComprovantesRecusados(dias, limit));
    }
    catch (e) {
        console.error('[securityDashboard] getComprovantesRecusados:', e);
        res.status(500).json({ error: 'Erro interno do servidor' });
    }
};
exports.getComprovantesRecusados = getComprovantesRecusados;
const getActiveBlacklistedDevices = async (req, res) => {
    try {
        const limit = parseLimit(req.query.limit, 100);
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
        const days = parseDays(req.query.days, 30);
        const limit = parseLimit(req.query.limit, 200);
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
        const days = parseDays(req.query.days, 30);
        const limit = parseLimit(req.query.limit, 200);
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
        const days = parseDays(req.query.days, 1);
        const limit = parseLimit(req.query.limit, 500);
        const usuarioId = req.query.usuarioId;
        const deviceDetailId = req.query.deviceDetailId;
        const ipAddress = req.query.ipAddress;
        const httpMethod = req.query.httpMethod;
        const statusCode = optionalInt(req.query.statusCode);
        const endpoint = req.query.endpoint;
        const tableName = req.query.tableName;
        const data = await securityDashboardService_1.SecurityDashboardService.getActivityLogs({ days }, limit, { usuarioId, deviceDetailId, ipAddress, httpMethod, statusCode, endpoint, tableName });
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
        const limit = parseLimit(req.query.limit, 10);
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
        const days = parseDays(req.query.days, 7);
        const limit = parseLimit(req.query.limit, 500);
        const deviceDetailId = req.query.deviceDetailId;
        const ipAddress = req.query.ipAddress;
        const reason = req.query.reason;
        const autoAction = req.query.autoAction;
        const riskScore = optionalInt(req.query.riskScore);
        const reviewed = req.query.reviewed;
        const data = await securityDashboardService_1.SecurityDashboardService.getSuspiciousActivityLogs({ days }, limit, { deviceDetailId, ipAddress, reason, autoAction, riskScore, reviewed });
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
        const days = parseDays(req.query.days, 7);
        const limit = parseLimit(req.query.limit, 500);
        const actionType = req.query.actionType;
        const actionStatus = req.query.actionStatus;
        const deviceDetailId = req.query.deviceDetailId;
        const usuarioId = req.query.usuarioId;
        const riskScore = optionalInt(req.query.riskScore);
        const threatReason = req.query.threatReason;
        const reviewed = req.query.reviewed;
        const data = await securityDashboardService_1.SecurityDashboardService.getAutoActionLogs({ days }, limit, { actionType, actionStatus, deviceDetailId, usuarioId, riskScore, threatReason, reviewed });
        res.json(data);
    }
    catch (e) {
        console.error('[securityDashboard] getAutoActionLogs:', e?.message);
        res.status(500).json({ error: 'Erro interno do servidor' });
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
        const days = parseDays(req.query.days, 30);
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