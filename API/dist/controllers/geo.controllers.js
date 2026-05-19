"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.getPrevisaoTempo = exports.getLocalizacao = exports.createLocalizacao = exports.classifyClima = exports.getClimaByCode = exports.listClimas = void 0;
const climaService_1 = require("../services/geo/climaService");
const observacaoLocalizacaoService_1 = require("../services/geo/observacaoLocalizacaoService");
const climaPrevisaoService_1 = require("../services/geo/climaPrevisaoService");
const errorHandler_1 = require("../middleware/errorHandler");
require("../middleware/sessionAuth");
const requireAuth = (req, res) => {
    if (!req.user) {
        res.status(401).json({ error: 'Usuário não autenticado' });
        return null;
    }
    return String(req.user.id);
};
// Coerce a query-string value to a number; NaN when absent or invalid. The
// services' parseCoords does the real range validation and throws ValidationError.
const toNum = (v) => (typeof v === 'string' && v.trim() !== '' ? Number(v) : NaN);
// ── Clima (Köppen reference + classification) ───────────────────────────────
const listClimas = async (req, res) => {
    try {
        if (!requireAuth(req, res))
            return;
        res.json(await climaService_1.ClimaService.listAll());
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.listClimas = listClimas;
const getClimaByCode = async (req, res) => {
    try {
        if (!requireAuth(req, res))
            return;
        res.json(await climaService_1.ClimaService.getByCode(req.params.koppenCode));
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.getClimaByCode = getClimaByCode;
const classifyClima = async (req, res) => {
    try {
        if (!requireAuth(req, res))
            return;
        res.json(await climaService_1.ClimaService.classify(toNum(req.query.lat), toNum(req.query.lon)));
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.classifyClima = classifyClima;
// ── Localização (geographic context for observations) ───────────────────────
const createLocalizacao = async (req, res) => {
    try {
        if (!requireAuth(req, res))
            return;
        const { city, state, country, latitude, longitude, solo_id, solo_source, koppen_code } = req.body ?? {};
        const created = await observacaoLocalizacaoService_1.ObservacaoLocalizacaoService.create({
            city, state, country, latitude, longitude, solo_id, solo_source, koppen_code,
        });
        res.status(201).json(created);
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.createLocalizacao = createLocalizacao;
const getLocalizacao = async (req, res) => {
    try {
        if (!requireAuth(req, res))
            return;
        res.json(await observacaoLocalizacaoService_1.ObservacaoLocalizacaoService.getById(req.params.localizacaoId));
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.getLocalizacao = getLocalizacao;
// ── Previsão do tempo (short-range ClimAPI forecast) ────────────────────────
const getPrevisaoTempo = async (req, res) => {
    try {
        if (!requireAuth(req, res))
            return;
        const forecast = await climaPrevisaoService_1.ClimaPrevisaoService.getForecast(toNum(req.query.lat), toNum(req.query.lon));
        if (!forecast) {
            res.status(503).json({ error: 'Previsão do tempo indisponível no momento' });
            return;
        }
        res.json(forecast);
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.getPrevisaoTempo = getPrevisaoTempo;
//# sourceMappingURL=geo.controllers.js.map