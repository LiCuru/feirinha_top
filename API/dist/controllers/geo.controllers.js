"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.getZarcRiscoAnual = exports.searchZarcCulturas = exports.searchZarcMunicipios = exports.listZarcRecomendacoes = exports.recommendZarcCrops = exports.assessZarc = exports.getPrevisaoTempo = exports.getLocalizacao = exports.createLocalizacao = exports.classifyClima = exports.getClimaByCode = exports.listClimas = void 0;
const climaService_1 = require("../services/geo/climaService");
const observacaoLocalizacaoService_1 = require("../services/geo/observacaoLocalizacaoService");
const climaPrevisaoService_1 = require("../services/geo/climaPrevisaoService");
const zarcService_1 = require("../services/geo/zarcService");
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
// ── ZARC (zoneamento agrícola de risco climático) ───────────────────────────
// Parse an optional ISO date query param; throws nothing — returns null when
// absent, and the caller rejects an unparseable value.
const toDate = (v) => {
    if (typeof v !== 'string' || v.trim() === '')
        return null;
    const d = new Date(v.trim());
    return Number.isNaN(d.getTime()) ? new Date(NaN) : d;
};
const assessZarc = async (req, res) => {
    try {
        if (!requireAuth(req, res))
            return;
        const especieId = typeof req.query.especie_id === 'string' ? req.query.especie_id.trim() : '';
        if (!especieId) {
            res.status(400).json({ error: 'especie_id é obrigatório', code: 'VALIDATION_ERROR' });
            return;
        }
        const dataPlantio = toDate(req.query.data);
        if (dataPlantio && Number.isNaN(dataPlantio.getTime())) {
            res.status(400).json({ error: 'data inválida (use YYYY-MM-DD)', code: 'VALIDATION_ERROR' });
            return;
        }
        const soloTipo = toNum(req.query.solo_tipo);
        res.json(await zarcService_1.ZarcService.assessByEspecie({
            especieId,
            latitude: toNum(req.query.lat),
            longitude: toNum(req.query.lon),
            soloTextural: Number.isFinite(soloTipo) ? soloTipo : null,
            dataPlantio,
            cicloGrupo: typeof req.query.ciclo_grupo === 'string' ? req.query.ciclo_grupo : null,
            manejo: typeof req.query.manejo === 'string' ? req.query.manejo : null,
            safra: typeof req.query.safra === 'string' ? req.query.safra : null,
        }));
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.assessZarc = assessZarc;
// "What to plant" — given a place (coords or município code) and a date, the
// crops whose ZARC window is open now. The inverse of assessZarc.
const recommendZarcCrops = async (req, res) => {
    try {
        if (!requireAuth(req, res))
            return;
        const dataPlantio = toDate(req.query.data);
        if (!dataPlantio || Number.isNaN(dataPlantio.getTime())) {
            res.status(400).json({ error: 'data é obrigatória (use YYYY-MM-DD)', code: 'VALIDATION_ERROR' });
            return;
        }
        const lat = toNum(req.query.lat);
        const lon = toNum(req.query.lon);
        const soloTipo = toNum(req.query.solo_tipo);
        res.json(await zarcService_1.ZarcService.recommendCrops({
            latitude: Number.isFinite(lat) ? lat : undefined,
            longitude: Number.isFinite(lon) ? lon : undefined,
            municipioIbge: typeof req.query.municipio === 'string' ? req.query.municipio : null,
            dataPlantio,
            soloTextural: Number.isFinite(soloTipo) ? soloTipo : null,
            manejo: typeof req.query.manejo === 'string' ? req.query.manejo : null,
            safra: typeof req.query.safra === 'string' ? req.query.safra : null,
        }));
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.recommendZarcCrops = recommendZarcCrops;
const listZarcRecomendacoes = async (req, res) => {
    try {
        if (!requireAuth(req, res))
            return;
        res.json(await zarcService_1.ZarcService.listRecomendacoes({
            latitude: toNum(req.query.lat),
            longitude: toNum(req.query.lon),
            zarcCropCode: typeof req.query.crop === 'string' ? req.query.crop : null,
            safra: typeof req.query.safra === 'string' ? req.query.safra : null,
        }));
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.listZarcRecomendacoes = listZarcRecomendacoes;
// Município reference search — powers the município picker in the
// "risco ZARC ao longo do ano" graph.
const searchZarcMunicipios = async (req, res) => {
    try {
        if (!requireAuth(req, res))
            return;
        const q = typeof req.query.q === 'string' ? req.query.q : '';
        res.json(await zarcService_1.ZarcService.searchMunicipios(q));
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.searchZarcMunicipios = searchZarcMunicipios;
// Culture (ZARC `cultura_nome`) search — powers the culture picker in the
// "risco ZARC ao longo do ano" graph. Returns distinct
// `{ zarc_crop_code, cultura_nome }` pairs from the imported ZARC data, so
// the dropdown can pass `zarc_crop_code` straight to `risco-anual` without
// going through the `especie` table.
const searchZarcCulturas = async (req, res) => {
    try {
        if (!requireAuth(req, res))
            return;
        const q = typeof req.query.q === 'string' ? req.query.q : '';
        res.json(await zarcService_1.ZarcService.searchCulturas(q));
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.searchZarcCulturas = searchZarcCulturas;
// Risk-over-the-year curve(s) for one espécie (or crop code) — one line per
// soil×management combo. Location is either an explicit município IBGE code or a
// coordinate (the "use my location" path, reverse-geocoded to a município).
const getZarcRiscoAnual = async (req, res) => {
    try {
        if (!requireAuth(req, res))
            return;
        const municipio = typeof req.query.municipio === 'string' ? req.query.municipio.trim() : '';
        const lat = toNum(req.query.lat);
        const lon = toNum(req.query.lon);
        const hasCoords = Number.isFinite(lat) && Number.isFinite(lon);
        if (!municipio && !hasCoords) {
            res.status(400).json({ error: 'informe municipio ou lat/lon', code: 'VALIDATION_ERROR' });
            return;
        }
        const especieId = typeof req.query.especie_id === 'string' ? req.query.especie_id.trim() : '';
        res.json(await zarcService_1.ZarcService.riskOverYear({
            especieId: especieId || null,
            zarcCropCode: typeof req.query.crop === 'string' ? req.query.crop : null,
            municipioIbge: municipio || null,
            latitude: hasCoords ? lat : null,
            longitude: hasCoords ? lon : null,
            safra: typeof req.query.safra === 'string' ? req.query.safra : null,
        }));
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.getZarcRiscoAnual = getZarcRiscoAnual;
//# sourceMappingURL=geo.controllers.js.map