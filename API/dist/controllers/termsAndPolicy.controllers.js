"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.getCurrentTermos = getCurrentTermos;
exports.getCurrentPolitica = getCurrentPolitica;
exports.getConsentStatus = getConsentStatus;
exports.getUserSignedDocs = getUserSignedDocs;
exports.signDocumentos = signDocumentos;
exports.getTermosHistory = getTermosHistory;
exports.getPoliticaHistory = getPoliticaHistory;
exports.publishTermos = publishTermos;
exports.publishPolitica = publishPolitica;
const termsService_1 = require("../services/user/termsService");
const activityLogService_1 = require("../services/security/activityLogService");
const getClientIP_1 = require("../utils/getClientIP");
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
// ── Sign action ───────────────────────────────────────────────────────────────
/**
 * Um clique aceita Termos de Uso e Política de Privacidade (ou só o que estiver
 * pendente). A evidência (IP, navegador, hash do texto) vai para cada linha.
 */
async function signDocumentos(req, res) {
    try {
        const { termosId, politicaId } = req.body;
        if (!termosId && !politicaId) {
            res.status(400).json({ error: 'Informe termosId e/ou politicaId' });
            return;
        }
        let result;
        try {
            result = await termsService_1.TermsService.signDocumentos(req.user.id, { termosId, politicaId }, { ip: (0, getClientIP_1.getClientIP)(req) ?? null, userAgent: req.get('user-agent') ?? null });
        }
        catch (e) {
            if (/não encontrad/.test(String(e?.message))) {
                res.status(404).json({ error: e.message });
                return;
            }
            throw e;
        }
        const touchedTables = [];
        if (result.termos)
            touchedTables.push({ tableName: 'usuario_termos_de_uso', rowId: result.termos.id, operation: 'create' });
        if (result.politica)
            touchedTables.push({ tableName: 'usuario_politica_de_privacidade', rowId: result.politica.id, operation: 'create' });
        await activityLogService_1.ActivityLogService.logActivity({
            usuarioId: req.user.id,
            deviceDetailId: req.deviceDetailId,
            ipAddress: (0, getClientIP_1.getClientIP)(req),
            httpMethod: req.method,
            endpoint: req.originalUrl,
            statusCode: 200,
            touchedTables,
        });
        res.json({ ok: true, termos: result.termos, politica: result.politica });
    }
    catch (error) {
        console.error('Erro ao aceitar documentos:', error);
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