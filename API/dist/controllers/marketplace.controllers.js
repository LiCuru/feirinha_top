"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.efiPixWebhook = exports.getPagamentoStatus = exports.marcarTodasNotificacoesLidas = exports.marcarNotificacaoLida = exports.countNotificacoes = exports.listNotificacoes = exports.reportarNaoEntregue = exports.avaliarVendedor = exports.getVendedorAvaliacao = exports.comentarAvaliacao = exports.avaliarProduto = exports.listAvaliacoes = exports.reembolsarCompra = exports.cancelarCompra = exports.entregarCompra = exports.conferirCompra = exports.separarCompra = exports.listMinhasVendas = exports.listMinhasCompras = exports.getCompra = exports.createCarrinho = exports.createCompra = exports.setProdutoImagemPrincipal = exports.removeProdutoImagem = exports.addProdutoImagem = exports.deleteProduto = exports.updateProduto = exports.getProduto = exports.searchProdutos = exports.listMeusProdutos = exports.createProduto = void 0;
const produtoVendaService_1 = require("../services/marketplace/produtoVendaService");
const compraService_1 = require("../services/marketplace/compraService");
const avaliacaoService_1 = require("../services/marketplace/avaliacaoService");
const avaliacaoVendedorService_1 = require("../services/marketplace/avaliacaoVendedorService");
const notificacaoService_1 = require("../services/marketplace/notificacaoService");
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
// ── Imagens do produto (Phase 4) ────────────────────────────────────────────
const addProdutoImagem = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        res.status(201).json(await produtoVendaService_1.ProdutoVendaService.addImagem(req.params.produtoId, userId, req.body?.imagem_id, req.body?.principal ?? false));
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.addProdutoImagem = addProdutoImagem;
const removeProdutoImagem = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        res.json(await produtoVendaService_1.ProdutoVendaService.removeImagem(req.params.produtoId, userId, req.params.imagemId));
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.removeProdutoImagem = removeProdutoImagem;
const setProdutoImagemPrincipal = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        res.json(await produtoVendaService_1.ProdutoVendaService.setImagemPrincipal(req.params.produtoId, userId, req.params.imagemId));
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.setProdutoImagemPrincipal = setProdutoImagemPrincipal;
// ── Compras (orders + PIX + workflow) ───────────────────────────────────────
const createCompra = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        const b = req.body ?? {};
        res.status(201).json(await compraService_1.CompraService.create(userId, { produto_id: b.produto_id, quantidade: b.quantidade ?? null, endereco_id: b.endereco_id ?? null }));
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.createCompra = createCompra;
const createCarrinho = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        res.status(201).json(await compraService_1.CompraService.createFromCart(userId, req.body?.itens ?? [], req.body?.endereco_id ?? null));
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.createCarrinho = createCarrinho;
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
const reembolsarCompra = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        res.json(await compraService_1.CompraService.refund(req.params.compraId, userId));
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.reembolsarCompra = reembolsarCompra;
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
// ── Notificações (Phase 11a) ────────────────────────────────────────────────
const listNotificacoes = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        const limit = typeof req.query.limit === 'string' ? Number(req.query.limit) : undefined;
        const beforeRaw = typeof req.query.before === 'string' ? new Date(req.query.before) : null;
        const before = beforeRaw && !Number.isNaN(beforeRaw.getTime()) ? beforeRaw : null;
        res.json(await notificacaoService_1.NotificacaoService.list(userId, {
            onlyUnread: req.query.only_unread === 'true',
            limit: Number.isFinite(limit) ? limit : undefined,
            before,
        }));
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.listNotificacoes = listNotificacoes;
const countNotificacoes = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        res.json({ unread: await notificacaoService_1.NotificacaoService.unreadCount(userId) });
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.countNotificacoes = countNotificacoes;
const marcarNotificacaoLida = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        res.json(await notificacaoService_1.NotificacaoService.markRead(req.params.notificacaoId, userId));
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.marcarNotificacaoLida = marcarNotificacaoLida;
const marcarTodasNotificacoesLidas = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        res.json(await notificacaoService_1.NotificacaoService.markAllRead(userId));
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.marcarTodasNotificacoesLidas = marcarTodasNotificacoesLidas;
// ── Pagamento (status + webhook) ────────────────────────────────────────────
const getPagamentoStatus = async (_req, res) => {
    res.json({ pix_efi_configurado: efiPixService_1.EfiPixService.isConfigured() });
};
exports.getPagamentoStatus = getPagamentoStatus;
// Efí PIX webhook — no session auth (Efí calls it). Inbound is authorized by an
// optional shared secret (Phase 10) carried in the registered URL; the real
// guarantee is the per-txid read-back inside handleWebhook. Returns 200 so Efí
// stops retrying once accepted; 401 only when a configured secret mismatches.
const efiPixWebhook = async (req, res) => {
    const provided = req.headers['x-webhook-secret'] ??
        (typeof req.query.secret === 'string' ? req.query.secret : undefined);
    if (!efiPixService_1.EfiPixService.isWebhookAuthorized(provided ?? null)) {
        res.status(401).json({ error: 'webhook não autorizado' });
        return;
    }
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