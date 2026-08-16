"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.listColheitasByPlantioPublic = exports.listColheitaComentariosPublic = exports.listColheitaImagensPublic = exports.getColheitaPublic = exports.removeColheitaComentario = exports.addColheitaComentario = exports.listColheitaComentarios = exports.removeColheitaImagem = exports.setColheitaImagemPrincipal = exports.addColheitaImagem = exports.listColheitaImagens = exports.restoreColheita = exports.unlinkColheitaPlantio = exports.linkColheitaPlantio = exports.removeColheita = exports.setColheitaVisibility = exports.setColheitaQuantidade = exports.setColheitaPublic = exports.getColheita = exports.listDeletedColheitasByPlantio = exports.listDeletedColheitasByPlanta = exports.listColheitasByPlanta = exports.listColheitasByPlantio = exports.listPublicColheitas = exports.listMyColheitas = exports.setColheitaUnidade = exports.listUnidades = exports.createColheita = void 0;
const colheitaService_1 = require("../services/colheita/colheitaService");
const grupoContexto_1 = require("../middleware/grupoContexto");
const colheitaImagemService_1 = require("../services/colheita/colheitaImagemService");
const colheitaComentarioService_1 = require("../services/colheita/colheitaComentarioService");
const unidadeService_1 = require("../services/colheita/unidadeService");
const errorHandler_1 = require("../middleware/errorHandler");
require("../middleware/sessionAuth");
const requireAuth = (req, res) => {
    if (!req.user) {
        res.status(401).json({ error: 'Usuário não autenticado' });
        return null;
    }
    return String(req.user.id);
};
const createColheita = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        const { plantio_id, especie_id, especie_nome_cientifico, grupo_id, data_colheita, quantidade_colhida, unidade_id, descricao, imagem_id, imagem_ids, } = req.body ?? {};
        const colheita = await colheitaService_1.ColheitaService.create(userId, {
            plantio_id: typeof plantio_id === 'string' ? plantio_id : undefined,
            especie_id: typeof especie_id === 'string' ? especie_id : undefined,
            especie_nome_cientifico: typeof especie_nome_cientifico === 'string' ? especie_nome_cientifico : undefined,
            grupo_id: grupo_id ?? null,
            data_colheita: typeof data_colheita === 'string' ? data_colheita : null,
            quantidade_colhida: quantidade_colhida ?? null,
            unidade_id: typeof unidade_id === 'string' ? unidade_id : null,
            descricao: typeof descricao === 'string' ? descricao : null,
            imagem_id: typeof imagem_id === 'string' ? imagem_id : undefined,
            imagem_ids: Array.isArray(imagem_ids) ? imagem_ids : undefined,
        });
        res.status(201).json({ message: 'Colheita criada com sucesso', colheita });
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.createColheita = createColheita;
const listUnidades = async (_req, res) => {
    try {
        res.json(await unidadeService_1.UnidadeService.list());
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.listUnidades = listUnidades;
const setColheitaUnidade = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        res.json(await colheitaService_1.ColheitaService.setUnidade(req.params.colheitaId, userId, req.body?.unidade_id));
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.setColheitaUnidade = setColheitaUnidade;
const listMyColheitas = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        // Lente: pessoal = só colheitas fora de grupo; grupo = as do grupo +
        // as pessoais do usuário (ponte da vinculação de produção).
        const grupoId = await (0, grupoContexto_1.resolveGrupoContexto)(req, userId, 'producao', 'visualizar');
        res.json(await colheitaService_1.ColheitaService.listMine(userId, grupoId));
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.listMyColheitas = listMyColheitas;
const listPublicColheitas = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        res.json(await colheitaService_1.ColheitaService.listPublic(userId));
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.listPublicColheitas = listPublicColheitas;
const listColheitasByPlantio = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        res.json(await colheitaService_1.ColheitaService.listByPlantio(userId, req.params.plantioId));
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.listColheitasByPlantio = listColheitasByPlantio;
const listColheitasByPlanta = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        res.json(await colheitaService_1.ColheitaService.listByPlanta(userId, req.params.plantaId));
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.listColheitasByPlanta = listColheitasByPlanta;
const listDeletedColheitasByPlanta = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        res.json(await colheitaService_1.ColheitaService.listDeletedByPlanta(userId, req.params.plantaId));
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.listDeletedColheitasByPlanta = listDeletedColheitasByPlanta;
const listDeletedColheitasByPlantio = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        res.json(await colheitaService_1.ColheitaService.listDeletedByPlantio(userId, req.params.plantioId));
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.listDeletedColheitasByPlantio = listDeletedColheitasByPlantio;
const getColheita = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        res.json(await colheitaService_1.ColheitaService.getById(req.params.colheitaId, userId));
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.getColheita = getColheita;
const setColheitaPublic = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        res.json(await colheitaService_1.ColheitaService.setPublic(req.params.colheitaId, userId, !!req.body?.public));
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.setColheitaPublic = setColheitaPublic;
const setColheitaQuantidade = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        res.json(await colheitaService_1.ColheitaService.setQuantidade(req.params.colheitaId, userId, req.body?.quantidade_colhida));
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.setColheitaQuantidade = setColheitaQuantidade;
const setColheitaVisibility = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        res.json(await colheitaService_1.ColheitaService.setVisibility(req.params.colheitaId, userId, req.body?.visibility));
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.setColheitaVisibility = setColheitaVisibility;
const removeColheita = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        await colheitaService_1.ColheitaService.remove(req.params.colheitaId, userId);
        res.status(204).end();
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.removeColheita = removeColheita;
const linkColheitaPlantio = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        await colheitaService_1.ColheitaService.linkPlantio(req.params.colheitaId, userId, req.body?.plantio_id);
        res.status(204).end();
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.linkColheitaPlantio = linkColheitaPlantio;
const unlinkColheitaPlantio = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        await colheitaService_1.ColheitaService.unlinkPlantio(req.params.colheitaId, userId);
        res.status(204).end();
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.unlinkColheitaPlantio = unlinkColheitaPlantio;
const restoreColheita = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        await colheitaService_1.ColheitaService.restore(req.params.colheitaId, userId);
        res.status(204).end();
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.restoreColheita = restoreColheita;
// ── Imagens ────────────────────────────────────────────────────────────────
const listColheitaImagens = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        res.json(await colheitaImagemService_1.ColheitaImagemService.list(userId, req.params.colheitaId));
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.listColheitaImagens = listColheitaImagens;
const addColheitaImagem = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        const { imagem_id, principal, data_da_imagem } = req.body ?? {};
        const img = await colheitaImagemService_1.ColheitaImagemService.add(userId, req.params.colheitaId, imagem_id, {
            makePrincipal: !!principal,
            dataDaImagem: typeof data_da_imagem === 'string' ? data_da_imagem : null,
        });
        res.status(201).json(img);
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.addColheitaImagem = addColheitaImagem;
const setColheitaImagemPrincipal = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        await colheitaImagemService_1.ColheitaImagemService.setPrincipal(userId, req.params.colheitaId, req.params.colheitaImagemId);
        res.status(204).end();
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.setColheitaImagemPrincipal = setColheitaImagemPrincipal;
const removeColheitaImagem = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        await colheitaImagemService_1.ColheitaImagemService.remove(userId, req.params.colheitaId, req.params.colheitaImagemId);
        res.status(204).end();
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.removeColheitaImagem = removeColheitaImagem;
// ── Comentários ────────────────────────────────────────────────────────────
const listColheitaComentarios = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        res.json(await colheitaComentarioService_1.ColheitaComentarioService.list(userId, req.params.colheitaId));
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.listColheitaComentarios = listColheitaComentarios;
const addColheitaComentario = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        const { comentario, data_do_comentario } = req.body ?? {};
        const created = await colheitaComentarioService_1.ColheitaComentarioService.add(userId, req.params.colheitaId, comentario ?? '', typeof data_do_comentario === 'string' ? data_do_comentario : null);
        res.status(201).json(created);
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.addColheitaComentario = addColheitaComentario;
const removeColheitaComentario = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        await colheitaComentarioService_1.ColheitaComentarioService.remove(userId, req.params.colheitaId, req.params.colheitaComentarioId);
        res.status(204).end();
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.removeColheitaComentario = removeColheitaComentario;
// ── Vitrine deslogada ────────────────────────────────────────────────────────
// Mesma regra do plantio: leitura sem login, só do que é super_public.
const getColheitaPublic = async (req, res) => {
    try {
        res.json(await colheitaService_1.ColheitaService.getById(req.params.colheitaId, null));
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.getColheitaPublic = getColheitaPublic;
const listColheitaImagensPublic = async (req, res) => {
    try {
        res.json(await colheitaImagemService_1.ColheitaImagemService.list(null, req.params.colheitaId));
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.listColheitaImagensPublic = listColheitaImagensPublic;
const listColheitaComentariosPublic = async (req, res) => {
    try {
        res.json(await colheitaComentarioService_1.ColheitaComentarioService.list(null, req.params.colheitaId));
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.listColheitaComentariosPublic = listColheitaComentariosPublic;
const listColheitasByPlantioPublic = async (req, res) => {
    try {
        res.json(await colheitaService_1.ColheitaService.listByPlantio(null, req.params.plantioId));
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.listColheitasByPlantioPublic = listColheitasByPlantioPublic;
//# sourceMappingURL=colheita.controllers.js.map