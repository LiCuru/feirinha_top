"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.deleteEspecieProfileEntry = exports.addEspecieProfileEntry = exports.getEspecieProfileFotos = exports.listEspecieProfileOpcoes = exports.getEspecieProfile = exports.desfazerUnificacao = exports.listEspecieUnificacoes = exports.mergeEspecies = exports.createVariedade = exports.listVariedadesForEspecie = exports.createEspecie = exports.searchEspecies = void 0;
const especieService_1 = require("../services/especie/especieService");
const variedadeService_1 = require("../services/especie/variedadeService");
const especieUnificacaoService_1 = require("../services/especie/especieUnificacaoService");
const especieProfileService_1 = require("../services/especie/especieProfileService");
const errorHandler_1 = require("../middleware/errorHandler");
require("../middleware/sessionAuth");
const requireAuth = (req, res) => {
    if (!req.user) {
        res.status(401).json({ error: 'Usuário não autenticado' });
        return null;
    }
    return String(req.user.id);
};
// ── Espécie ─────────────────────────────────────────────────────────────────
const searchEspecies = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        const q = typeof req.query.q === 'string' ? req.query.q : '';
        res.json(await especieService_1.EspecieService.search(q));
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.searchEspecies = searchEspecies;
const createEspecie = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        const { nome_cientifico, nome_popular, familia, genero } = req.body ?? {};
        const created = await especieService_1.EspecieService.create(userId, {
            nome_cientifico,
            nome_popular,
            familia: typeof familia === 'string' ? familia : null,
            genero: typeof genero === 'string' ? genero : null,
        });
        res.status(201).json(created);
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.createEspecie = createEspecie;
// ── Variedade ───────────────────────────────────────────────────────────────
const listVariedadesForEspecie = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        const q = typeof req.query.q === 'string' ? req.query.q : undefined;
        res.json(await variedadeService_1.VariedadeService.listForEspecie(req.params.especieId, q));
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.listVariedadesForEspecie = listVariedadesForEspecie;
const createVariedade = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        const { nome, is_crioula } = req.body ?? {};
        const created = await variedadeService_1.VariedadeService.create(userId, {
            especie_id: req.params.especieId,
            nome,
            is_crioula: !!is_crioula,
        });
        res.status(201).json(created);
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.createVariedade = createVariedade;
// ── Planta admin: species deduplication ─────────────────────────────────────
const mergeEspecies = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        const { especie_duplicada_id, especie_canonica_id, motivo } = req.body ?? {};
        const result = await especieUnificacaoService_1.EspecieUnificacaoService.merge(userId, typeof especie_duplicada_id === 'string' ? especie_duplicada_id : '', typeof especie_canonica_id === 'string' ? especie_canonica_id : '', typeof motivo === 'string' ? motivo : null);
        res.status(201).json({ message: 'Espécies unificadas com sucesso', unificacao: result });
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.mergeEspecies = mergeEspecies;
const listEspecieUnificacoes = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        res.json(await especieUnificacaoService_1.EspecieUnificacaoService.listHistory());
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.listEspecieUnificacoes = listEspecieUnificacoes;
const desfazerUnificacao = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        const result = await especieUnificacaoService_1.EspecieUnificacaoService.unmerge(userId, req.params.unificacaoId);
        res.json({ message: 'Unificação desfeita com sucesso', unificacao: result });
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.desfazerUnificacao = desfazerUnificacao;
// ── Espécie profile: crowdsourced botanical data ────────────────────────────
const getEspecieProfile = async (req, res) => {
    try {
        if (!requireAuth(req, res))
            return;
        res.json(await especieProfileService_1.EspecieProfileService.getProfile(req.params.especieId, typeof req.query.variedade_id === 'string' ? req.query.variedade_id : undefined));
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.getEspecieProfile = getEspecieProfile;
const listEspecieProfileOpcoes = async (req, res) => {
    try {
        if (!requireAuth(req, res))
            return;
        res.json(await especieProfileService_1.EspecieProfileService.getOpcoes(req.params.categoria));
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.listEspecieProfileOpcoes = listEspecieProfileOpcoes;
const getEspecieProfileFotos = async (req, res) => {
    try {
        if (!requireAuth(req, res))
            return;
        res.json(await especieProfileService_1.EspecieProfileService.getFotos(req.params.especieId));
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.getEspecieProfileFotos = getEspecieProfileFotos;
const addEspecieProfileEntry = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        const created = await especieProfileService_1.EspecieProfileService.addEntry(req.params.categoria, req.params.especieId, userId, req.body ?? {});
        res.status(201).json(created);
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.addEspecieProfileEntry = addEspecieProfileEntry;
const deleteEspecieProfileEntry = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        const result = await especieProfileService_1.EspecieProfileService.deleteEntry(req.params.categoria, req.params.especieId, req.params.entryId, userId);
        res.json(result);
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.deleteEspecieProfileEntry = deleteEspecieProfileEntry;
//# sourceMappingURL=especie.controllers.js.map