"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.removeProdutoArtesanalImagem = exports.setProdutoArtesanalImagemPrincipal = exports.addProdutoArtesanalImagem = exports.listProdutoArtesanalImagens = exports.updateProdutoArtesanalDescricao = exports.updateProdutoArtesanalNome = exports.setProdutoArtesanalResponsavel = exports.restoreProdutoArtesanal = exports.removeProdutoArtesanal = exports.setProdutoArtesanalVisibility = exports.setProdutoArtesanalPublic = exports.getProdutoArtesanal = exports.listDeletedProdutosArtesanais = exports.listPublicProdutosArtesanais = exports.devolverProdutoArtesanalDoGrupo = exports.compartilharProdutoArtesanalComGrupo = exports.listMyProdutosArtesanais = exports.createProdutoArtesanal = void 0;
const produtoArtesanalService_1 = require("../services/produtoArtesanal/produtoArtesanalService");
const produtoArtesanalNomeService_1 = require("../services/produtoArtesanal/produtoArtesanalNomeService");
const produtoArtesanalDescricaoService_1 = require("../services/produtoArtesanal/produtoArtesanalDescricaoService");
const produtoArtesanalImagemService_1 = require("../services/produtoArtesanal/produtoArtesanalImagemService");
const errorHandler_1 = require("../middleware/errorHandler");
const grupoContexto_1 = require("../middleware/grupoContexto");
const grupoPessoaService_1 = require("../services/grupo/grupoPessoaService");
const producaoGrupoService_1 = require("../services/producao/producaoGrupoService");
require("../middleware/sessionAuth");
const requireAuth = (req, res) => {
    if (!req.user) {
        res.status(401).json({ error: 'Usuário não autenticado' });
        return null;
    }
    return String(req.user.id);
};
// ── Produto artesanal CRUD ───────────────────────────────────────────────────
const createProdutoArtesanal = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        const { nome, descricao, imagem_id, imagem_ids } = req.body ?? {};
        // Lente: sob o grupo o produto nasce do grupo (grant producao/gerenciar);
        // o pertencimento vem SÓ do header autorizado, nunca do body.
        const contextoGrupoId = await (0, grupoContexto_1.resolveGrupoContexto)(req, userId, 'producao', 'gerenciar');
        const produto = await produtoArtesanalService_1.ProdutoArtesanalService.create(userId, {
            grupo_id: contextoGrupoId,
            responsavel_pessoa_id: await grupoPessoaService_1.GrupoPessoaService.resolverResponsavel(contextoGrupoId, req.body?.responsavel_pessoa_id),
            nome,
            descricao: typeof descricao === 'string' ? descricao : null,
            imagem_id: typeof imagem_id === 'string' ? imagem_id : undefined,
            imagem_ids: Array.isArray(imagem_ids) ? imagem_ids : undefined,
        });
        res.status(201).json({ message: 'Produto artesanal criado com sucesso', produto });
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.createProdutoArtesanal = createProdutoArtesanal;
// Lente: com x-grupo-contexto lista os produtos do grupo (grant `producao`);
// sem, só os pessoais — partição estrita, igual às plantas.
const listMyProdutosArtesanais = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        const grupoId = await (0, grupoContexto_1.resolveGrupoContexto)(req, userId, 'producao', 'visualizar');
        res.json(grupoId ? await produtoArtesanalService_1.ProdutoArtesanalService.listForGrupo(grupoId) : await produtoArtesanalService_1.ProdutoArtesanalService.listMine(userId));
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.listMyProdutosArtesanais = listMyProdutosArtesanais;
const compartilharProdutoArtesanalComGrupo = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        const grupoId = await (0, grupoContexto_1.resolveGrupoContexto)(req, userId, 'producao', 'gerenciar');
        if (!grupoId) {
            res.status(400).json({ error: 'Escolha o grupo com que compartilhar' });
            return;
        }
        res.json(await producaoGrupoService_1.ProducaoGrupoService.compartilhar('produto_artesanal', req.params.produtoArtesanalId, userId, grupoId));
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.compartilharProdutoArtesanalComGrupo = compartilharProdutoArtesanalComGrupo;
const devolverProdutoArtesanalDoGrupo = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        res.json(await producaoGrupoService_1.ProducaoGrupoService.devolver('produto_artesanal', req.params.produtoArtesanalId, userId));
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.devolverProdutoArtesanalDoGrupo = devolverProdutoArtesanalDoGrupo;
const listPublicProdutosArtesanais = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        res.json(await produtoArtesanalService_1.ProdutoArtesanalService.listPublic(userId));
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.listPublicProdutosArtesanais = listPublicProdutosArtesanais;
const listDeletedProdutosArtesanais = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        const grupoId = await (0, grupoContexto_1.resolveGrupoContexto)(req, userId, 'producao', 'gerenciar');
        res.json(await produtoArtesanalService_1.ProdutoArtesanalService.listDeleted(userId, grupoId));
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.listDeletedProdutosArtesanais = listDeletedProdutosArtesanais;
const getProdutoArtesanal = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        res.json(await produtoArtesanalService_1.ProdutoArtesanalService.getById(req.params.produtoArtesanalId, userId));
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.getProdutoArtesanal = getProdutoArtesanal;
const setProdutoArtesanalPublic = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        res.json(await produtoArtesanalService_1.ProdutoArtesanalService.setPublic(req.params.produtoArtesanalId, userId, !!req.body?.public));
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.setProdutoArtesanalPublic = setProdutoArtesanalPublic;
const setProdutoArtesanalVisibility = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        res.json(await produtoArtesanalService_1.ProdutoArtesanalService.setVisibility(req.params.produtoArtesanalId, userId, req.body?.visibility));
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.setProdutoArtesanalVisibility = setProdutoArtesanalVisibility;
const removeProdutoArtesanal = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        await produtoArtesanalService_1.ProdutoArtesanalService.remove(req.params.produtoArtesanalId, userId);
        res.status(204).end();
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.removeProdutoArtesanal = removeProdutoArtesanal;
const restoreProdutoArtesanal = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        await produtoArtesanalService_1.ProdutoArtesanalService.restore(req.params.produtoArtesanalId, userId);
        res.status(204).end();
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.restoreProdutoArtesanal = restoreProdutoArtesanal;
// ── Sub-resources ────────────────────────────────────────────────────────────
/** D42: PUT /produtos-artesanais/:id/responsavel — troca "de quem é" (lente do grupo dono). */
const setProdutoArtesanalResponsavel = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        const grupoLente = await (0, grupoContexto_1.resolveGrupoContexto)(req, userId, 'producao', 'gerenciar');
        res.json(await produtoArtesanalService_1.ProdutoArtesanalService.setResponsavel(req.params.produtoArtesanalId, userId, grupoLente, req.body?.responsavel_pessoa_id ?? null));
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.setProdutoArtesanalResponsavel = setProdutoArtesanalResponsavel;
const updateProdutoArtesanalNome = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        res.json(await produtoArtesanalNomeService_1.ProdutoArtesanalNomeService.update(req.params.produtoArtesanalId, userId, req.body?.nome ?? ''));
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.updateProdutoArtesanalNome = updateProdutoArtesanalNome;
const updateProdutoArtesanalDescricao = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        res.json(await produtoArtesanalDescricaoService_1.ProdutoArtesanalDescricaoService.update(req.params.produtoArtesanalId, userId, req.body?.descricao ?? ''));
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.updateProdutoArtesanalDescricao = updateProdutoArtesanalDescricao;
const listProdutoArtesanalImagens = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        res.json(await produtoArtesanalImagemService_1.ProdutoArtesanalImagemService.list(userId, req.params.produtoArtesanalId));
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.listProdutoArtesanalImagens = listProdutoArtesanalImagens;
const addProdutoArtesanalImagem = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        const { imagem_id, principal } = req.body ?? {};
        const img = await produtoArtesanalImagemService_1.ProdutoArtesanalImagemService.add(userId, req.params.produtoArtesanalId, imagem_id, !!principal);
        res.status(201).json(img);
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.addProdutoArtesanalImagem = addProdutoArtesanalImagem;
const setProdutoArtesanalImagemPrincipal = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        await produtoArtesanalImagemService_1.ProdutoArtesanalImagemService.setPrincipal(userId, req.params.produtoArtesanalId, req.params.produtoArtesanalImagemId);
        res.status(204).end();
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.setProdutoArtesanalImagemPrincipal = setProdutoArtesanalImagemPrincipal;
const removeProdutoArtesanalImagem = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        await produtoArtesanalImagemService_1.ProdutoArtesanalImagemService.remove(userId, req.params.produtoArtesanalId, req.params.produtoArtesanalImagemId);
        res.status(204).end();
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.removeProdutoArtesanalImagem = removeProdutoArtesanalImagem;
//# sourceMappingURL=produtoArtesanal.controllers.js.map