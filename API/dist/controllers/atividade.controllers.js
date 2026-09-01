"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.listAtividadeDerivadasPublic = exports.listAtividadeComentariosPublic = exports.listAtividadeImagensPublic = exports.getAtividadePublic = exports.addAtividadeHoras = exports.listAtividadeHoras = exports.removeAtividadeComentario = exports.addAtividadeComentario = exports.listAtividadeComentarios = exports.removeAtividadeImagem = exports.setAtividadeImagemPrincipal = exports.addAtividadeImagem = exports.listAtividadeImagens = exports.listDeletedAtividadeDerivadas = exports.listAtividadeDerivadas = exports.listDeletedAtividadesByProdutoArtesanal = exports.listAtividadesByProdutoArtesanal = exports.listDeletedAtividadesByPlanta = exports.listAtividadesByPlanta = exports.listUnidades = exports.restoreAtividade = exports.removeAtividade = exports.unlinkAtividadeProdutoArtesanal = exports.linkAtividadeProdutoArtesanal = exports.unlinkAtividadeOrigem = exports.linkAtividadeOrigem = exports.setAtividadeVisibility = exports.setAtividadePublic = exports.updateAtividade = exports.getAtividade = exports.listPublicAtividades = exports.listMyAtividades = exports.createAtividade = void 0;
const atividadeService_1 = require("../services/atividade/atividadeService");
const atividadeImagemService_1 = require("../services/atividade/atividadeImagemService");
const atividadeComentarioService_1 = require("../services/atividade/atividadeComentarioService");
const unidadeService_1 = require("../services/colheita/unidadeService");
const grupoContexto_1 = require("../middleware/grupoContexto");
const errorHandler_1 = require("../middleware/errorHandler");
require("../middleware/sessionAuth");
const requireAuth = (req, res) => {
    if (!req.user) {
        res.status(401).json({ error: 'Usuário não autenticado' });
        return null;
    }
    return String(req.user.id);
};
const str = (v) => (typeof v === 'string' ? v : undefined);
const strOrNull = (v) => (typeof v === 'string' ? v : null);
const tipoQuery = (req) => ((0, atividadeService_1.isAtividadeTipo)(req.query.tipo) ? req.query.tipo : null);
// ── CRUD ─────────────────────────────────────────────────────────────────────
const createAtividade = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        // Lente: o pertencimento (grupo_id) vem SÓ do header x-grupo-contexto,
        // autorizado aqui — nunca do body, que deixava qualquer um carimbar um
        // grupo alheio. O serviço confere que o pai está na mesma lente.
        const grupoId = await (0, grupoContexto_1.resolveGrupoContexto)(req, userId, 'producao', 'gerenciar');
        const b = req.body ?? {};
        const atividade = await atividadeService_1.AtividadeService.create(userId, {
            tipo: b.tipo,
            subtipo: strOrNull(b.subtipo),
            planta_ou_semente_id: str(b.planta_ou_semente_id) ?? null,
            produto_artesanal_id: str(b.produto_artesanal_id) ?? null,
            origem_id: str(b.origem_id) ?? null,
            especie_id: str(b.especie_id) ?? null,
            especie_nome_cientifico: str(b.especie_nome_cientifico) ?? null,
            localizacao_id: str(b.localizacao_id) ?? null,
            data: strOrNull(b.data),
            quantidade: b.quantidade ?? null,
            unidade_id: str(b.unidade_id) ?? null,
            lote: strOrNull(b.lote),
            taxa_germinacao: b.taxa_germinacao ?? null,
            descricao: strOrNull(b.descricao),
            imagem_id: str(b.imagem_id),
            imagem_ids: Array.isArray(b.imagem_ids) ? b.imagem_ids : undefined,
            horas: b.horas ?? null,
        }, grupoId);
        res.status(201).json({ message: 'Atividade criada com sucesso', atividade });
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.createAtividade = createAtividade;
const listMyAtividades = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        // Lente: pessoal = só fora de grupo; com x-grupo-contexto (grant
        // producao) = só as do grupo — partição estrita, como nas finanças.
        const grupoId = await (0, grupoContexto_1.resolveGrupoContexto)(req, userId, 'producao', 'visualizar');
        res.json(await atividadeService_1.AtividadeService.listMine(userId, grupoId, tipoQuery(req)));
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.listMyAtividades = listMyAtividades;
const listPublicAtividades = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        res.json(await atividadeService_1.AtividadeService.listPublic(userId, 50, tipoQuery(req)));
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.listPublicAtividades = listPublicAtividades;
const getAtividade = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        res.json(await atividadeService_1.AtividadeService.getById(req.params.atividadeId, userId));
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.getAtividade = getAtividade;
const updateAtividade = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        const b = req.body ?? {};
        const patch = {};
        for (const k of ['subtipo', 'data', 'quantidade', 'unidade_id', 'lote', 'taxa_germinacao', 'descricao', 'localizacao_id']) {
            if (b[k] !== undefined)
                patch[k] = b[k];
        }
        res.json(await atividadeService_1.AtividadeService.update(req.params.atividadeId, userId, patch));
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.updateAtividade = updateAtividade;
const setAtividadePublic = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        res.json(await atividadeService_1.AtividadeService.setPublic(req.params.atividadeId, userId, !!req.body?.public));
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.setAtividadePublic = setAtividadePublic;
const setAtividadeVisibility = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        res.json(await atividadeService_1.AtividadeService.setVisibility(req.params.atividadeId, userId, req.body?.visibility));
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.setAtividadeVisibility = setAtividadeVisibility;
const linkAtividadeOrigem = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        await atividadeService_1.AtividadeService.setOrigem(req.params.atividadeId, userId, req.body?.origem_id);
        res.status(204).end();
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.linkAtividadeOrigem = linkAtividadeOrigem;
const unlinkAtividadeOrigem = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        await atividadeService_1.AtividadeService.unlinkOrigem(req.params.atividadeId, userId);
        res.status(204).end();
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.unlinkAtividadeOrigem = unlinkAtividadeOrigem;
const linkAtividadeProdutoArtesanal = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        await atividadeService_1.AtividadeService.setProdutoArtesanal(req.params.atividadeId, userId, req.body?.produto_artesanal_id);
        res.status(204).end();
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.linkAtividadeProdutoArtesanal = linkAtividadeProdutoArtesanal;
const unlinkAtividadeProdutoArtesanal = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        await atividadeService_1.AtividadeService.unlinkProdutoArtesanal(req.params.atividadeId, userId);
        res.status(204).end();
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.unlinkAtividadeProdutoArtesanal = unlinkAtividadeProdutoArtesanal;
const removeAtividade = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        await atividadeService_1.AtividadeService.remove(req.params.atividadeId, userId);
        res.status(204).end();
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.removeAtividade = removeAtividade;
const restoreAtividade = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        await atividadeService_1.AtividadeService.restore(req.params.atividadeId, userId);
        res.status(204).end();
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.restoreAtividade = restoreAtividade;
/** Catálogo de unidades (kg, maço, …) para a quantidade da colheita. */
const listUnidades = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        res.json(await unidadeService_1.UnidadeService.list());
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.listUnidades = listUnidades;
// ── Listas escopadas ─────────────────────────────────────────────────────────
const listAtividadesByPlanta = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        res.json(await atividadeService_1.AtividadeService.listByPlanta(userId, req.params.plantaId, tipoQuery(req)));
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.listAtividadesByPlanta = listAtividadesByPlanta;
const listDeletedAtividadesByPlanta = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        res.json(await atividadeService_1.AtividadeService.listDeletedByPlanta(userId, req.params.plantaId, tipoQuery(req)));
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.listDeletedAtividadesByPlanta = listDeletedAtividadesByPlanta;
const listAtividadesByProdutoArtesanal = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        res.json(await atividadeService_1.AtividadeService.listByProdutoArtesanal(userId, req.params.produtoArtesanalId));
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.listAtividadesByProdutoArtesanal = listAtividadesByProdutoArtesanal;
const listDeletedAtividadesByProdutoArtesanal = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        res.json(await atividadeService_1.AtividadeService.listDeletedByProdutoArtesanal(userId, req.params.produtoArtesanalId));
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.listDeletedAtividadesByProdutoArtesanal = listDeletedAtividadesByProdutoArtesanal;
const listAtividadeDerivadas = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        res.json(await atividadeService_1.AtividadeService.listDerivadas(userId, req.params.atividadeId));
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.listAtividadeDerivadas = listAtividadeDerivadas;
const listDeletedAtividadeDerivadas = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        res.json(await atividadeService_1.AtividadeService.listDeletedDerivadas(userId, req.params.atividadeId));
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.listDeletedAtividadeDerivadas = listDeletedAtividadeDerivadas;
// ── Imagens ──────────────────────────────────────────────────────────────────
const listAtividadeImagens = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        res.json(await atividadeImagemService_1.AtividadeImagemService.list(userId, req.params.atividadeId));
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.listAtividadeImagens = listAtividadeImagens;
const addAtividadeImagem = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        const { imagem_id, principal, data_da_imagem } = req.body ?? {};
        const img = await atividadeImagemService_1.AtividadeImagemService.add(userId, req.params.atividadeId, imagem_id, {
            makePrincipal: !!principal,
            dataDaImagem: strOrNull(data_da_imagem),
        });
        res.status(201).json(img);
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.addAtividadeImagem = addAtividadeImagem;
const setAtividadeImagemPrincipal = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        await atividadeImagemService_1.AtividadeImagemService.setPrincipal(userId, req.params.atividadeId, req.params.atividadeImagemId);
        res.status(204).end();
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.setAtividadeImagemPrincipal = setAtividadeImagemPrincipal;
const removeAtividadeImagem = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        await atividadeImagemService_1.AtividadeImagemService.remove(userId, req.params.atividadeId, req.params.atividadeImagemId);
        res.status(204).end();
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.removeAtividadeImagem = removeAtividadeImagem;
// ── Comentários ──────────────────────────────────────────────────────────────
const listAtividadeComentarios = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        res.json(await atividadeComentarioService_1.AtividadeComentarioService.list(userId, req.params.atividadeId));
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.listAtividadeComentarios = listAtividadeComentarios;
const addAtividadeComentario = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        const { comentario, data_do_comentario } = req.body ?? {};
        res.status(201).json(await atividadeComentarioService_1.AtividadeComentarioService.add(userId, req.params.atividadeId, comentario ?? '', strOrNull(data_do_comentario)));
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.addAtividadeComentario = addAtividadeComentario;
const removeAtividadeComentario = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        await atividadeComentarioService_1.AtividadeComentarioService.remove(userId, req.params.atividadeId, req.params.atividadeComentarioId);
        res.status(204).end();
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.removeAtividadeComentario = removeAtividadeComentario;
// ── Horas trabalhadas ────────────────────────────────────────────────────────
const listAtividadeHoras = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        res.json(await atividadeService_1.AtividadeService.listHoras(userId, req.params.atividadeId));
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.listAtividadeHoras = listAtividadeHoras;
const addAtividadeHoras = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        const { horas, nota, data_trabalho } = req.body ?? {};
        res.status(201).json(await atividadeService_1.AtividadeService.addHoras(userId, req.params.atividadeId, {
            horas, nota: strOrNull(nota), data_trabalho: strOrNull(data_trabalho),
        }));
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.addAtividadeHoras = addAtividadeHoras;
// ── Vitrine deslogada ────────────────────────────────────────────────────────
// Leitura SEM autenticação dos registros de proveniência linkados em anúncios
// (promovidos a public ao vincular). viewer null → só o degrau public.
const getAtividadePublic = async (req, res) => {
    try {
        res.json(await atividadeService_1.AtividadeService.getById(req.params.atividadeId, null));
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.getAtividadePublic = getAtividadePublic;
const listAtividadeImagensPublic = async (req, res) => {
    try {
        res.json(await atividadeImagemService_1.AtividadeImagemService.list(null, req.params.atividadeId));
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.listAtividadeImagensPublic = listAtividadeImagensPublic;
const listAtividadeComentariosPublic = async (req, res) => {
    try {
        res.json(await atividadeComentarioService_1.AtividadeComentarioService.list(null, req.params.atividadeId));
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.listAtividadeComentariosPublic = listAtividadeComentariosPublic;
const listAtividadeDerivadasPublic = async (req, res) => {
    try {
        res.json(await atividadeService_1.AtividadeService.listDerivadas(null, req.params.atividadeId));
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.listAtividadeDerivadasPublic = listAtividadeDerivadasPublic;
//# sourceMappingURL=atividade.controllers.js.map