"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.getCurrentTermos = getCurrentTermos;
exports.getCurrentPolitica = getCurrentPolitica;
exports.getConsentStatus = getConsentStatus;
exports.getUserSignedDocs = getUserSignedDocs;
exports.signTermos = signTermos;
exports.signPolitica = signPolitica;
exports.revokeTermos = revokeTermos;
exports.revokePolitica = revokePolitica;
exports.getTermosHistory = getTermosHistory;
exports.getPoliticaHistory = getPoliticaHistory;
exports.publishTermos = publishTermos;
exports.publishPolitica = publishPolitica;
const termsService_1 = require("../services/user/termsService");
const activityLogService_1 = require("../services/security/activityLogService");
const getClientIP_1 = require("../utils/getClientIP");
const sessionServiceSecure_1 = require("../services/auth/sessionServiceSecure");
// ── Public / authenticated reads ──────────────────────────────────────────────
async function getCurrentTermos(req, res) {
    try {
        const termos = await termsService_1.TermsService.getLatestTermos();
        if (!termos) {
            res.status(404).json({ error: 'Nenhum Termos de Uso publicado' });
            return;
        }
        res.json(termos);
    }
    catch (error) {
        console.error('Erro ao buscar Termos de Uso:', error);
        res.status(500).json({ error: 'Erro interno do servidor' });
    }
}
async function getCurrentPolitica(req, res) {
    try {
        const politica = await termsService_1.TermsService.getLatestPolitica();
        if (!politica) {
            res.status(404).json({ error: 'Nenhuma Política de Privacidade publicada' });
            return;
        }
        res.json(politica);
    }
    catch (error) {
        console.error('Erro ao buscar Política de Privacidade:', error);
        res.status(500).json({ error: 'Erro interno do servidor' });
    }
}
async function getConsentStatus(req, res) {
    try {
        const status = await termsService_1.TermsService.getUserConsentStatus(req.user.id);
        res.json(status);
    }
    catch (error) {
        console.error('Erro ao verificar status de consentimento:', error);
        res.status(500).json({ error: 'Erro interno do servidor' });
    }
}
async function getUserSignedDocs(req, res) {
    try {
        const docs = await termsService_1.TermsService.getUserSignedDocs(req.user.id);
        res.json(docs);
    }
    catch (error) {
        console.error('Erro ao buscar documentos assinados:', error);
        res.status(500).json({ error: 'Erro interno do servidor' });
    }
}
// ── Sign actions ──────────────────────────────────────────────────────────────
async function signTermos(req, res) {
    try {
        const { termosId } = req.body;
        if (!termosId) {
            res.status(400).json({ error: 'termosId é obrigatório' });
            return;
        }
        const record = await termsService_1.TermsService.signTermos(req.user.id, termosId, { ip: (0, getClientIP_1.getClientIP)(req) ?? null, userAgent: req.get('user-agent') ?? null });
        await activityLogService_1.ActivityLogService.logActivity({
            usuarioId: req.user.id,
            deviceDetailId: req.deviceDetailId,
            ipAddress: (0, getClientIP_1.getClientIP)(req),
            httpMethod: req.method,
            endpoint: req.originalUrl,
            statusCode: 200,
            touchedTables: [{ tableName: 'usuario_termos_de_uso', rowId: record.id, operation: 'create' }],
        });
        res.json({ ok: true, record });
    }
    catch (error) {
        console.error('Erro ao assinar Termos de Uso:', error);
        res.status(500).json({ error: 'Erro interno do servidor' });
    }
}
async function signPolitica(req, res) {
    try {
        const { politicaId } = req.body;
        if (!politicaId) {
            res.status(400).json({ error: 'politicaId é obrigatório' });
            return;
        }
        const record = await termsService_1.TermsService.signPolitica(req.user.id, politicaId, { ip: (0, getClientIP_1.getClientIP)(req) ?? null, userAgent: req.get('user-agent') ?? null });
        await activityLogService_1.ActivityLogService.logActivity({
            usuarioId: req.user.id,
            deviceDetailId: req.deviceDetailId,
            ipAddress: (0, getClientIP_1.getClientIP)(req),
            httpMethod: req.method,
            endpoint: req.originalUrl,
            statusCode: 200,
            touchedTables: [{ tableName: 'usuario_politica_de_privacidade', rowId: record.id, operation: 'create' }],
        });
        res.json({ ok: true, record });
    }
    catch (error) {
        console.error('Erro ao assinar Política de Privacidade:', error);
        res.status(500).json({ error: 'Erro interno do servidor' });
    }
}
// ── Revoke actions ────────────────────────────────────────────────────────────
async function revokeTermos(req, res) {
    try {
        const { termosId } = req.body;
        if (!termosId) {
            res.status(400).json({ error: 'termosId é obrigatório' });
            return;
        }
        const record = await termsService_1.TermsService.revokeTermos(req.user.id, termosId);
        await activityLogService_1.ActivityLogService.logActivity({
            usuarioId: req.user.id,
            deviceDetailId: req.deviceDetailId,
            ipAddress: (0, getClientIP_1.getClientIP)(req),
            httpMethod: req.method,
            endpoint: req.originalUrl,
            statusCode: 200,
            touchedTables: [{ tableName: 'usuario_termos_de_uso', rowId: record.id, operation: 'create' }],
        });
        await sessionServiceSecure_1.SecureSessionService.revokeAllUserSessions(req.user.id, req.user.id);
        res.json({ ok: true, message: 'Consentimento revogado. Todas as sessões foram encerradas.' });
    }
    catch (error) {
        console.error('Erro ao revogar Termos de Uso:', error);
        res.status(500).json({ error: 'Erro interno do servidor' });
    }
}
async function revokePolitica(req, res) {
    try {
        const { politicaId } = req.body;
        if (!politicaId) {
            res.status(400).json({ error: 'politicaId é obrigatório' });
            return;
        }
        const record = await termsService_1.TermsService.revokePolitica(req.user.id, politicaId);
        await activityLogService_1.ActivityLogService.logActivity({
            usuarioId: req.user.id,
            deviceDetailId: req.deviceDetailId,
            ipAddress: (0, getClientIP_1.getClientIP)(req),
            httpMethod: req.method,
            endpoint: req.originalUrl,
            statusCode: 200,
            touchedTables: [{ tableName: 'usuario_politica_de_privacidade', rowId: record.id, operation: 'create' }],
        });
        await sessionServiceSecure_1.SecureSessionService.revokeAllUserSessions(req.user.id, req.user.id);
        res.json({ ok: true, message: 'Consentimento revogado. Todas as sessões foram encerradas.' });
    }
    catch (error) {
        console.error('Erro ao revogar Política de Privacidade:', error);
        res.status(500).json({ error: 'Erro interno do servidor' });
    }
}
// ── Admin / Legal: publication history ────────────────────────────────────────
async function getTermosHistory(req, res) {
    try {
        const history = await termsService_1.TermsService.getTermosHistory();
        res.json(history);
    }
    catch (error) {
        console.error('Erro ao buscar histórico de Termos de Uso:', error);
        res.status(500).json({ error: 'Erro interno do servidor' });
    }
}
async function getPoliticaHistory(req, res) {
    try {
        const history = await termsService_1.TermsService.getPoliticaHistory();
        res.json(history);
    }
    catch (error) {
        console.error('Erro ao buscar histórico de Política de Privacidade:', error);
        res.status(500).json({ error: 'Erro interno do servidor' });
    }
}
// ── Admin: publish new versions ───────────────────────────────────────────────
async function publishTermos(req, res) {
    try {
        const { text } = req.body;
        if (!text || text.trim().length === 0) {
            res.status(400).json({ error: 'text é obrigatório' });
            return;
        }
        if (text.trim().length < termsService_1.DOC_MIN_CHARS) {
            res.status(400).json({ error: `Texto muito curto (mínimo ${termsService_1.DOC_MIN_CHARS} caracteres)` });
            return;
        }
        const termos = await termsService_1.TermsService.publishTermos(text.trim(), req.user.id);
        await activityLogService_1.ActivityLogService.logActivity({
            usuarioId: req.user.id,
            deviceDetailId: req.deviceDetailId,
            ipAddress: (0, getClientIP_1.getClientIP)(req),
            httpMethod: req.method,
            endpoint: req.originalUrl,
            statusCode: 201,
            touchedTables: [{ tableName: 'termos_de_uso', rowId: termos.id, operation: 'create' }],
        });
        res.status(201).json(termos);
    }
    catch (error) {
        console.error('Erro ao publicar Termos de Uso:', error);
        res.status(500).json({ error: 'Erro interno do servidor' });
    }
}
async function publishPolitica(req, res) {
    try {
        const { text } = req.body;
        if (!text || text.trim().length === 0) {
            res.status(400).json({ error: 'text é obrigatório' });
            return;
        }
        if (text.trim().length < termsService_1.DOC_MIN_CHARS) {
            res.status(400).json({ error: `Texto muito curto (mínimo ${termsService_1.DOC_MIN_CHARS} caracteres)` });
            return;
        }
        const politica = await termsService_1.TermsService.publishPolitica(text.trim(), req.user.id);
        await activityLogService_1.ActivityLogService.logActivity({
            usuarioId: req.user.id,
            deviceDetailId: req.deviceDetailId,
            ipAddress: (0, getClientIP_1.getClientIP)(req),
            httpMethod: req.method,
            endpoint: req.originalUrl,
            statusCode: 201,
            touchedTables: [{ tableName: 'politica_de_privacidade', rowId: politica.id, operation: 'create' }],
        });
        res.status(201).json(politica);
    }
    catch (error) {
        console.error('Erro ao publicar Política de Privacidade:', error);
        res.status(500).json({ error: 'Erro interno do servidor' });
    }
}
//# sourceMappingURL=termsAndPolicy.controllers.js.map