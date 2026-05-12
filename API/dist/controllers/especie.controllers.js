"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.createVariedade = exports.listVariedadesForEspecie = exports.createEspecie = exports.searchEspecies = void 0;
const especieService_1 = require("../services/especie/especieService");
const variedadeService_1 = require("../services/especie/variedadeService");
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
//# sourceMappingURL=especie.controllers.js.map