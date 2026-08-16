"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.listProcessamentosByColheitaPublic = exports.listProcessamentoComentariosPublic = exports.listProcessamentoImagensPublic = exports.getProcessamentoPublic = exports.removeProcessamentoComentario = exports.addProcessamentoComentario = exports.listProcessamentoComentarios = exports.removeProcessamentoImagem = exports.setProcessamentoImagemPrincipal = exports.addProcessamentoImagem = exports.listProcessamentoImagens = exports.listDeletedProcessamentosByProdutoArtesanal = exports.listProcessamentosByProdutoArtesanal = exports.unlinkProcessamentoProdutoArtesanal = exports.linkProcessamentoProdutoArtesanal = exports.unlinkProcessamentoColheita = exports.linkProcessamentoColheita = exports.restoreProcessamento = exports.removeProcessamento = exports.setProcessamentoLote = exports.setProcessamentoTaxa = exports.setProcessamentoVisibility = exports.setProcessamentoPublic = exports.getProcessamento = exports.listDeletedProcessamentosByPlanta = exports.listProcessamentosByPlanta = exports.listDeletedProcessamentosByColheita = exports.listProcessamentosByColheita = exports.listPublicProcessamentos = exports.listMyProcessamentos = exports.createProcessamento = void 0;
const processamentoService_1 = require("../services/processamento/processamentoService");
const grupoContexto_1 = require("../middleware/grupoContexto");
const processamentoImagemService_1 = require("../services/processamento/processamentoImagemService");
const processamentoComentarioService_1 = require("../services/processamento/processamentoComentarioService");
const errorHandler_1 = require("../middleware/errorHandler");
require("../middleware/sessionAuth");
const requireAuth = (req, res) => {
    if (!req.user) {
        res.status(401).json({ error: 'Usuário não autenticado' });
        return null;
    }
    return String(req.user.id);
};
const createProcessamento = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        const { colheita_id, produto_artesanal_id, especie_id, especie_nome_cientifico, grupo_id, tipo, data_processamento, taxa_germinacao, lote, descricao, imagem_id, imagem_ids, } = req.body ?? {};
        const processamento = await processamentoService_1.ProcessamentoService.create(userId, {
            colheita_id: typeof colheita_id === 'string' ? colheita_id : undefined,
            produto_artesanal_id: typeof produto_artesanal_id === 'string' ? produto_artesanal_id : undefined,
            especie_id: typeof especie_id === 'string' ? especie_id : undefined,
            especie_nome_cientifico: typeof especie_nome_cientifico === 'string' ? especie_nome_cientifico : undefined,
            grupo_id: grupo_id ?? null,
            tipo: typeof tipo === 'string' ? tipo : null,
            data_processamento: typeof data_processamento === 'string' ? data_processamento : null,
            taxa_germinacao: taxa_germinacao ?? null,
            lote: typeof lote === 'string' ? lote : null,
            descricao: typeof descricao === 'string' ? descricao : null,
            imagem_id: typeof imagem_id === 'string' ? imagem_id : undefined,
            imagem_ids: Array.isArray(imagem_ids) ? imagem_ids : undefined,
        });
        res.status(201).json({ message: 'Processamento criado com sucesso', processamento });
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.createProcessamento = createProcessamento;
const listMyProcessamentos = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        // Lente: pessoal = só processamentos fora de grupo; grupo = os do
        // grupo + os pessoais do usuário (ponte da vinculação de produção).
        const grupoId = await (0, grupoContexto_1.resolveGrupoContexto)(req, userId, 'producao', 'visualizar');
        res.json(await processamentoService_1.ProcessamentoService.listMine(userId, grupoId));
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.listMyProcessamentos = listMyProcessamentos;
const listPublicProcessamentos = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        res.json(await processamentoService_1.ProcessamentoService.listPublic(userId));
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.listPublicProcessamentos = listPublicProcessamentos;
const listProcessamentosByColheita = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        res.json(await processamentoService_1.ProcessamentoService.listByColheita(userId, req.params.colheitaId));
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.listProcessamentosByColheita = listProcessamentosByColheita;
const listDeletedProcessamentosByColheita = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        res.json(await processamentoService_1.ProcessamentoService.listDeletedByColheita(userId, req.params.colheitaId));
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.listDeletedProcessamentosByColheita = listDeletedProcessamentosByColheita;
const listProcessamentosByPlanta = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        res.json(await processamentoService_1.ProcessamentoService.listByPlanta(userId, req.params.plantaId));
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.listProcessamentosByPlanta = listProcessamentosByPlanta;
const listDeletedProcessamentosByPlanta = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        res.json(await processamentoService_1.ProcessamentoService.listDeletedByPlanta(userId, req.params.plantaId));
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.listDeletedProcessamentosByPlanta = listDeletedProcessamentosByPlanta;
const getProcessamento = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        res.json(await processamentoService_1.ProcessamentoService.getById(req.params.processamentoId, userId));
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.getProcessamento = getProcessamento;
const setProcessamentoPublic = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        res.json(await processamentoService_1.ProcessamentoService.setPublic(req.params.processamentoId, userId, !!req.body?.public));
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.setProcessamentoPublic = setProcessamentoPublic;
const setProcessamentoVisibility = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        res.json(await processamentoService_1.ProcessamentoService.setVisibility(req.params.processamentoId, userId, req.body?.visibility));
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.setProcessamentoVisibility = setProcessamentoVisibility;
const setProcessamentoTaxa = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        res.json(await processamentoService_1.ProcessamentoService.setTaxaGerminacao(req.params.processamentoId, userId, req.body?.taxa_germinacao));
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.setProcessamentoTaxa = setProcessamentoTaxa;
const setProcessamentoLote = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        res.json(await processamentoService_1.ProcessamentoService.setLote(req.params.processamentoId, userId, req.body?.lote));
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.setProcessamentoLote = setProcessamentoLote;
const removeProcessamento = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        await processamentoService_1.ProcessamentoService.remove(req.params.processamentoId, userId);
        res.status(204).end();
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.removeProcessamento = removeProcessamento;
const restoreProcessamento = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        await processamentoService_1.ProcessamentoService.restore(req.params.processamentoId, userId);
        res.status(204).end();
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.restoreProcessamento = restoreProcessamento;
const linkProcessamentoColheita = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        await processamentoService_1.ProcessamentoService.linkColheita(req.params.processamentoId, userId, req.body?.colheita_id);
        res.status(204).end();
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.linkProcessamentoColheita = linkProcessamentoColheita;
const unlinkProcessamentoColheita = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        await processamentoService_1.ProcessamentoService.unlinkColheita(req.params.processamentoId, userId);
        res.status(204).end();
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.unlinkProcessamentoColheita = unlinkProcessamentoColheita;
const linkProcessamentoProdutoArtesanal = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        await processamentoService_1.ProcessamentoService.linkProdutoArtesanal(req.params.processamentoId, userId, req.body?.produto_artesanal_id);
        res.status(204).end();
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.linkProcessamentoProdutoArtesanal = linkProcessamentoProdutoArtesanal;
const unlinkProcessamentoProdutoArtesanal = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        await processamentoService_1.ProcessamentoService.unlinkProdutoArtesanal(req.params.processamentoId, userId);
        res.status(204).end();
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.unlinkProcessamentoProdutoArtesanal = unlinkProcessamentoProdutoArtesanal;
// Produto-artesanal-scoped processamento listings.
const listProcessamentosByProdutoArtesanal = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        res.json(await processamentoService_1.ProcessamentoService.listByProdutoArtesanal(userId, req.params.produtoArtesanalId));
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.listProcessamentosByProdutoArtesanal = listProcessamentosByProdutoArtesanal;
const listDeletedProcessamentosByProdutoArtesanal = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        res.json(await processamentoService_1.ProcessamentoService.listDeletedByProdutoArtesanal(userId, req.params.produtoArtesanalId));
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.listDeletedProcessamentosByProdutoArtesanal = listDeletedProcessamentosByProdutoArtesanal;
// ── Imagens ────────────────────────────────────────────────────────────────
const listProcessamentoImagens = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        res.json(await processamentoImagemService_1.ProcessamentoImagemService.list(userId, req.params.processamentoId));
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.listProcessamentoImagens = listProcessamentoImagens;
const addProcessamentoImagem = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        const { imagem_id, principal, data_da_imagem } = req.body ?? {};
        const img = await processamentoImagemService_1.ProcessamentoImagemService.add(userId, req.params.processamentoId, imagem_id, {
            makePrincipal: !!principal,
            dataDaImagem: typeof data_da_imagem === 'string' ? data_da_imagem : null,
        });
        res.status(201).json(img);
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.addProcessamentoImagem = addProcessamentoImagem;
const setProcessamentoImagemPrincipal = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        await processamentoImagemService_1.ProcessamentoImagemService.setPrincipal(userId, req.params.processamentoId, req.params.processamentoImagemId);
        res.status(204).end();
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.setProcessamentoImagemPrincipal = setProcessamentoImagemPrincipal;
const removeProcessamentoImagem = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        await processamentoImagemService_1.ProcessamentoImagemService.remove(userId, req.params.processamentoId, req.params.processamentoImagemId);
        res.status(204).end();
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.removeProcessamentoImagem = removeProcessamentoImagem;
// ── Comentários ────────────────────────────────────────────────────────────
const listProcessamentoComentarios = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        res.json(await processamentoComentarioService_1.ProcessamentoComentarioService.list(userId, req.params.processamentoId));
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.listProcessamentoComentarios = listProcessamentoComentarios;
const addProcessamentoComentario = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        const { comentario, data_do_comentario } = req.body ?? {};
        const created = await processamentoComentarioService_1.ProcessamentoComentarioService.add(userId, req.params.processamentoId, comentario ?? '', typeof data_do_comentario === 'string' ? data_do_comentario : null);
        res.status(201).json(created);
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.addProcessamentoComentario = addProcessamentoComentario;
const removeProcessamentoComentario = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        await processamentoComentarioService_1.ProcessamentoComentarioService.remove(userId, req.params.processamentoId, req.params.processamentoComentarioId);
        res.status(204).end();
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.removeProcessamentoComentario = removeProcessamentoComentario;
// ── Vitrine deslogada ────────────────────────────────────────────────────────
// Mesma regra do plantio: leitura sem login, só do que é super_public.
const getProcessamentoPublic = async (req, res) => {
    try {
        res.json(await processamentoService_1.ProcessamentoService.getById(req.params.processamentoId, null));
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.getProcessamentoPublic = getProcessamentoPublic;
const listProcessamentoImagensPublic = async (req, res) => {
    try {
        res.json(await processamentoImagemService_1.ProcessamentoImagemService.list(null, req.params.processamentoId));
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.listProcessamentoImagensPublic = listProcessamentoImagensPublic;
const listProcessamentoComentariosPublic = async (req, res) => {
    try {
        res.json(await processamentoComentarioService_1.ProcessamentoComentarioService.list(null, req.params.processamentoId));
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.listProcessamentoComentariosPublic = listProcessamentoComentariosPublic;
const listProcessamentosByColheitaPublic = async (req, res) => {
    try {
        res.json(await processamentoService_1.ProcessamentoService.listByColheita(null, req.params.colheitaId));
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.listProcessamentosByColheitaPublic = listProcessamentosByColheitaPublic;
//# sourceMappingURL=processamento.controllers.js.map