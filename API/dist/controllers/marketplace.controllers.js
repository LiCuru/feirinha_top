"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.efiPixWebhook = exports.getPagamentoStatus = exports.reportarNaoEntregue = exports.avaliarVendedor = exports.getVendedorAvaliacao = exports.comentarAvaliacao = exports.avaliarProduto = exports.listAvaliacoes = exports.cancelarCompra = exports.entregarCompra = exports.conferirCompra = exports.separarCompra = exports.listMinhasVendas = exports.listMinhasCompras = exports.getCompra = exports.createCompra = exports.deleteProduto = exports.updateProduto = exports.getProduto = exports.searchProdutos = exports.listMeusProdutos = exports.createProduto = void 0;
const produtoVendaService_1 = require("../services/marketplace/produtoVendaService");
const compraService_1 = require("../services/marketplace/compraService");
const avaliacaoService_1 = require("../services/marketplace/avaliacaoService");
const avaliacaoVendedorService_1 = require("../services/marketplace/avaliacaoVendedorService");
const efiPixService_1 = require("../services/marketplace/efiPixService");
const errorHandler_1 = require("../middleware/errorHandler");
require("../middleware/sessionAuth");
const requireAuth = (req, res) => {
    if (!req.user) {
        res.status(401).json({ error: 'Usuário não autenticado' });
        return null;
    }
    return String(req.user.id);
};
// ── Produtos (listings) ─────────────────────────────────────────────────────
const createProduto = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        const b = req.body ?? {};
        res.status(201).json(await produtoVendaService_1.ProdutoVendaService.create(userId, {
            titulo: b.titulo,
            descricao: b.descricao ?? null,
            preco: b.preco,
            unidade: b.unidade ?? null,
            quantidade_disponivel: b.quantidade_disponivel ?? null,
            especie_id: b.especie_id ?? null,
            variedade_id: b.variedade_id ?? null,
            imagem_ids: Array.isArray(b.imagem_ids) ? b.imagem_ids : null,
        }));
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.createProduto = createProduto;
const listMeusProdutos = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        res.json(await produtoVendaService_1.ProdutoVendaService.listMine(userId));
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.listMeusProdutos = listMeusProdutos;
const searchProdutos = async (req, res) => {
    try {
        if (!requireAuth(req, res))
            return;
        const num = (v) => (typeof v === 'string' && v.trim() !== '' && !Number.isNaN(Number(v)) ? Number(v) : null);
        res.json(await produtoVendaService_1.ProdutoVendaService.search({
            q: typeof req.query.q === 'string' ? req.query.q : null,
            especieId: typeof req.query.especie_id === 'string' ? req.query.especie_id : null,
            unidade: typeof req.query.unidade === 'string' ? req.query.unidade : null,
            precoMin: num(req.query.preco_min),
            precoMax: num(req.query.preco_max),
            ordenar: typeof req.query.ordenar === 'string' ? req.query.ordenar : null,
            page: num(req.query.page),
            pageSize: num(req.query.page_size),
        }));
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.searchProdutos = searchProdutos;
const getProduto = async (req, res) => {
    try {
        if (!requireAuth(req, res))
            return;
        res.json(await produtoVendaService_1.ProdutoVendaService.getById(req.params.produtoId));
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.getProduto = getProduto;
const updateProduto = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        res.json(await produtoVendaService_1.ProdutoVendaService.update(req.params.produtoId, userId, req.body ?? {}));
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.updateProduto = updateProduto;
const deleteProduto = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        res.json(await produtoVendaService_1.ProdutoVendaService.remove(req.params.produtoId, userId));
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.deleteProduto = deleteProduto;
// ── Compras (orders + PIX + workflow) ───────────────────────────────────────
const createCompra = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        const b = req.body ?? {};
        res.status(201).json(await compraService_1.CompraService.create(userId, { produto_id: b.produto_id, quantidade: b.quantidade ?? null }));
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.createCompra = createCompra;
const getCompra = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        res.json(await compraService_1.CompraService.getById(req.params.compraId, userId));
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.getCompra = getCompra;
const listMinhasCompras = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        res.json(await compraService_1.CompraService.listMine(userId));
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.listMinhasCompras = listMinhasCompras;
const listMinhasVendas = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        res.json(await compraService_1.CompraService.listSales(userId));
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.listMinhasVendas = listMinhasVendas;
const separarCompra = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        res.json(await compraService_1.CompraService.marcarSeparado(req.params.compraId, userId));
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.separarCompra = separarCompra;
const conferirCompra = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        res.json(await compraService_1.CompraService.marcarConferido(req.params.compraId, userId));
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.conferirCompra = conferirCompra;
const entregarCompra = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        res.json(await compraService_1.CompraService.marcarEntregue(req.params.compraId, userId));
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.entregarCompra = entregarCompra;
const cancelarCompra = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        res.json(await compraService_1.CompraService.cancelar(req.params.compraId, userId));
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.cancelarCompra = cancelarCompra;
// ── Avaliações (reviews) ────────────────────────────────────────────────────
const listAvaliacoes = async (req, res) => {
    try {
        if (!requireAuth(req, res))
            return;
        res.json(await avaliacaoService_1.AvaliacaoService.listForProduto(req.params.produtoId));
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.listAvaliacoes = listAvaliacoes;
const avaliarProduto = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        res.json(await avaliacaoService_1.AvaliacaoService.rate(userId, { produto_id: req.params.produtoId, nota: req.body?.nota }));
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.avaliarProduto = avaliarProduto;
const comentarAvaliacao = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        res.json(await avaliacaoService_1.AvaliacaoService.comment(userId, req.params.avaliacaoId, req.body?.comentario));
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.comentarAvaliacao = comentarAvaliacao;
// ── Avaliações de vendedor (Phase 2) ────────────────────────────────────────
const getVendedorAvaliacao = async (req, res) => {
    try {
        if (!requireAuth(req, res))
            return;
        res.json(await avaliacaoVendedorService_1.AvaliacaoVendedorService.getAggregate(req.params.vendedorId));
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.getVendedorAvaliacao = getVendedorAvaliacao;
const avaliarVendedor = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        res.json(await avaliacaoVendedorService_1.AvaliacaoVendedorService.rate(userId, { vendedorId: req.params.vendedorId, nota: req.body?.nota }));
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.avaliarVendedor = avaliarVendedor;
// ── Não-entregue / disputa (Phase 8) ────────────────────────────────────────
const reportarNaoEntregue = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        res.json(await compraService_1.CompraService.reportarNaoEntregue(req.params.compraId, req.params.itemId, userId, req.body?.note ?? null));
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.reportarNaoEntregue = reportarNaoEntregue;
// ── Pagamento (status + webhook) ────────────────────────────────────────────
const getPagamentoStatus = async (_req, res) => {
    res.json({ pix_efi_configurado: efiPixService_1.EfiPixService.isConfigured() });
};
exports.getPagamentoStatus = getPagamentoStatus;
// Efí PIX webhook — no session auth (Efí calls it); always 200; payments are
// confirmed by reading each txid back from Efí inside the handler.
const efiPixWebhook = async (req, res) => {
    try {
        const result = await compraService_1.CompraService.handleWebhook(req.body);
        res.status(200).json({ ok: true, ...result });
    }
    catch (e) {
        console.error('efiPixWebhook: erro ao processar', e);
        res.status(200).json({ ok: true, confirmados: 0 });
    }
};
exports.efiPixWebhook = efiPixWebhook;
//# sourceMappingURL=marketplace.controllers.js.map