"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.removePlantioImagem = exports.setPlantioImagemPrincipal = exports.addPlantioImagem = exports.listPlantioImagens = exports.removePlantio = exports.setPlantioPublic = exports.getPlantio = exports.listPlantiosByPlanta = exports.listPublicPlantios = exports.listMyPlantios = exports.createPlantio = void 0;
const plantioService_1 = require("../services/plantio/plantioService");
const plantioImagemService_1 = require("../services/plantio/plantioImagemService");
const errorHandler_1 = require("../middleware/errorHandler");
require("../middleware/sessionAuth");
const requireAuth = (req, res) => {
    if (!req.user) {
        res.status(401).json({ error: 'Usuário não autenticado' });
        return null;
    }
    return String(req.user.id);
};
const createPlantio = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        const { planta_ou_semente_id, especie_id, especie_nome_cientifico, grupo_id, data_plantio, imagem_id, } = req.body ?? {};
        const plantio = await plantioService_1.PlantioService.create(userId, {
            planta_ou_semente_id: typeof planta_ou_semente_id === 'string' ? planta_ou_semente_id : undefined,
            especie_id: typeof especie_id === 'string' ? especie_id : undefined,
            especie_nome_cientifico: typeof especie_nome_cientifico === 'string' ? especie_nome_cientifico : undefined,
            grupo_id: grupo_id ?? null,
            data_plantio: typeof data_plantio === 'string' ? data_plantio : null,
            imagem_id: typeof imagem_id === 'string' ? imagem_id : undefined,
        });
        res.status(201).json({ message: 'Plantio criado com sucesso', plantio });
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.createPlantio = createPlantio;
const listMyPlantios = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        res.json(await plantioService_1.PlantioService.listMine(userId));
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.listMyPlantios = listMyPlantios;
const listPublicPlantios = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        res.json(await plantioService_1.PlantioService.listPublic(userId));
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.listPublicPlantios = listPublicPlantios;
const listPlantiosByPlanta = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        res.json(await plantioService_1.PlantioService.listByPlanta(userId, req.params.plantaId));
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.listPlantiosByPlanta = listPlantiosByPlanta;
const getPlantio = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        res.json(await plantioService_1.PlantioService.getById(req.params.plantioId, userId));
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.getPlantio = getPlantio;
const setPlantioPublic = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        const isPublic = !!req.body?.public;
        res.json(await plantioService_1.PlantioService.setPublic(req.params.plantioId, userId, isPublic));
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.setPlantioPublic = setPlantioPublic;
const removePlantio = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        await plantioService_1.PlantioService.remove(req.params.plantioId, userId);
        res.status(204).end();
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.removePlantio = removePlantio;
const listPlantioImagens = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        res.json(await plantioImagemService_1.PlantioImagemService.list(userId, req.params.plantioId));
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.listPlantioImagens = listPlantioImagens;
const addPlantioImagem = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        const { imagem_id, principal } = req.body ?? {};
        const img = await plantioImagemService_1.PlantioImagemService.add(userId, req.params.plantioId, imagem_id, !!principal);
        res.status(201).json(img);
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.addPlantioImagem = addPlantioImagem;
const setPlantioImagemPrincipal = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        await plantioImagemService_1.PlantioImagemService.setPrincipal(userId, req.params.plantioId, req.params.plantioImagemId);
        res.status(204).end();
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.setPlantioImagemPrincipal = setPlantioImagemPrincipal;
const removePlantioImagem = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        await plantioImagemService_1.PlantioImagemService.remove(userId, req.params.plantioId, req.params.plantioImagemId);
        res.status(204).end();
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.removePlantioImagem = removePlantioImagem;
//# sourceMappingURL=plantio.controllers.js.map