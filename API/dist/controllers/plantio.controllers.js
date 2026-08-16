"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.listPlantioComentariosPublic = exports.listPlantioImagensPublic = exports.getPlantioPublic = exports.removePlantioComentario = exports.addPlantioComentario = exports.listPlantioComentarios = exports.removePlantioImagem = exports.setPlantioImagemPrincipal = exports.addPlantioImagem = exports.listPlantioImagens = exports.listDeletedPlantiosByPlanta = exports.restorePlantio = exports.removePlantio = exports.setPlantioVisibility = exports.setPlantioPublic = exports.getPlantio = exports.listPlantiosByPlanta = exports.listPublicPlantios = exports.listMyPlantios = exports.createPlantio = void 0;
const plantioService_1 = require("../services/plantio/plantioService");
const grupoContexto_1 = require("../middleware/grupoContexto");
const plantioImagemService_1 = require("../services/plantio/plantioImagemService");
const plantioComentarioService_1 = require("../services/plantio/plantioComentarioService");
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
        const { planta_ou_semente_id, especie_id, especie_nome_cientifico, grupo_id, localizacao_id, data_plantio, descricao, imagem_id, imagem_ids, } = req.body ?? {};
        const plantio = await plantioService_1.PlantioService.create(userId, {
            planta_ou_semente_id: typeof planta_ou_semente_id === 'string' ? planta_ou_semente_id : undefined,
            especie_id: typeof especie_id === 'string' ? especie_id : undefined,
            especie_nome_cientifico: typeof especie_nome_cientifico === 'string' ? especie_nome_cientifico : undefined,
            grupo_id: grupo_id ?? null,
            localizacao_id: typeof localizacao_id === 'string' ? localizacao_id : null,
            data_plantio: typeof data_plantio === 'string' ? data_plantio : null,
            descricao: typeof descricao === 'string' ? descricao : null,
            imagem_id: typeof imagem_id === 'string' ? imagem_id : undefined,
            imagem_ids: Array.isArray(imagem_ids) ? imagem_ids : undefined,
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
        // Lente: pessoal = só plantios fora de grupo; com x-grupo-contexto
        // (grant `plantas`) = os do grupo + os pessoais do usuário (a ponte
        // da vinculação de produção nos anúncios do grupo).
        const grupoId = await (0, grupoContexto_1.resolveGrupoContexto)(req, userId, 'producao', 'visualizar');
        res.json(await plantioService_1.PlantioService.listMine(userId, grupoId));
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
const setPlantioVisibility = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        res.json(await plantioService_1.PlantioService.setVisibility(req.params.plantioId, userId, req.body?.visibility));
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.setPlantioVisibility = setPlantioVisibility;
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
const restorePlantio = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        await plantioService_1.PlantioService.restore(req.params.plantioId, userId);
        res.status(204).end();
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.restorePlantio = restorePlantio;
const listDeletedPlantiosByPlanta = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        res.json(await plantioService_1.PlantioService.listDeletedByPlanta(userId, req.params.plantaId));
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.listDeletedPlantiosByPlanta = listDeletedPlantiosByPlanta;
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
        const { imagem_id, principal, data_da_imagem } = req.body ?? {};
        const img = await plantioImagemService_1.PlantioImagemService.add(userId, req.params.plantioId, imagem_id, {
            makePrincipal: !!principal,
            dataDaImagem: typeof data_da_imagem === 'string' ? data_da_imagem : null,
        });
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
// ── Plantio comentários ─────────────────────────────────────────────────────
const listPlantioComentarios = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        res.json(await plantioComentarioService_1.PlantioComentarioService.list(userId, req.params.plantioId));
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.listPlantioComentarios = listPlantioComentarios;
const addPlantioComentario = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        const { comentario, data_do_comentario } = req.body ?? {};
        const created = await plantioComentarioService_1.PlantioComentarioService.add(userId, req.params.plantioId, comentario ?? '', typeof data_do_comentario === 'string' ? data_do_comentario : null);
        res.status(201).json(created);
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.addPlantioComentario = addPlantioComentario;
const removePlantioComentario = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        await plantioComentarioService_1.PlantioComentarioService.remove(userId, req.params.plantioId, req.params.plantioComentarioId);
        res.status(204).end();
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.removePlantioComentario = removePlantioComentario;
// ── Vitrine deslogada ────────────────────────────────────────────────────────
// Leitura SEM autenticação dos registros de proveniência linkados em anúncios
// (promovidos a super_public ao vincular). viewer null → o ResourceAuthService
// só abre o degrau super_public; privado/public/denunciado seguem 403.
const getPlantioPublic = async (req, res) => {
    try {
        res.json(await plantioService_1.PlantioService.getById(req.params.plantioId, null));
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.getPlantioPublic = getPlantioPublic;
const listPlantioImagensPublic = async (req, res) => {
    try {
        res.json(await plantioImagemService_1.PlantioImagemService.list(null, req.params.plantioId));
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.listPlantioImagensPublic = listPlantioImagensPublic;
const listPlantioComentariosPublic = async (req, res) => {
    try {
        res.json(await plantioComentarioService_1.PlantioComentarioService.list(null, req.params.plantioId));
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.listPlantioComentariosPublic = listPlantioComentariosPublic;
//# sourceMappingURL=plantio.controllers.js.map