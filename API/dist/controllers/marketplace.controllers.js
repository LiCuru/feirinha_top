"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
Object.defineProperty(exports, "__esModule", { value: true });
exports.efiPixWebhook = exports.getPagamentoStatus = exports.streamEvents = exports.countMensagens = exports.marcarConversaLida = exports.enviarMensagem = exports.listMensagens = exports.deletarMensagem = exports.getOrCreateConversaComVendedor = exports.listConversas = exports.getOrCreateConversa = exports.marcarTodasNotificacoesLidas = exports.marcarNotificacaoLida = exports.countNotificacoes = exports.listNotificacoes = exports.reportarNaoEntregue = exports.avaliarVendedor = exports.getVendedorAvaliacao = exports.comentarAvaliacao = exports.avaliarProduto = exports.listAvaliacoes = exports.reembolsarCompra = exports.cancelarCompra = exports.reverterCompra = exports.entregarCompra = exports.conferirCompra = exports.separarCompra = exports.getProdutoHistorico = exports.reprovarProduto = exports.aprovarProduto = exports.listProdutosPendentesAprovacao = exports.listMinhasVendas = exports.listMinhasCompras = exports.getCompra = exports.clearCarrinho = exports.removeCarrinhoItem = exports.setCarrinhoItem = exports.getCarrinho = exports.createCarrinho = exports.createCompra = exports.setProdutoImagemPrincipal = exports.removeProdutoImagem = exports.addProdutoImagem = exports.deleteProduto = exports.updateProduto = exports.getProduto = exports.searchProdutosPublic = exports.searchProdutos = exports.listMeusProdutos = exports.createProduto = void 0;
exports.reviewDenuncia = exports.listDenuncias = exports.fileDenunciaProduto = exports.revokeSementesAutorizacao = exports.rejectSementesAutorizacao = exports.approveSementesAutorizacao = exports.listSementesAutorizacoes = exports.getSementesAutorizacaoStatus = exports.listMinhasSementesAutorizacoes = exports.requestSementesAutorizacao = void 0;
const produtoVendaService_1 = require("../services/marketplace/produtoVendaService");
const compraService_1 = require("../services/marketplace/compraService");
const carrinhoService_1 = require("../services/marketplace/carrinhoService");
const avaliacaoService_1 = require("../services/marketplace/avaliacaoService");
const avaliacaoVendedorService_1 = require("../services/marketplace/avaliacaoVendedorService");
const notificacaoService_1 = require("../services/marketplace/notificacaoService");
const chatService_1 = require("../services/marketplace/chatService");
const realtimeBus_1 = require("../services/marketplace/realtimeBus");
const efiPixService_1 = require("../services/marketplace/efiPixService");
const sementesAutorizacaoService_1 = require("../services/marketplace/sementesAutorizacaoService");
const denunciaService_1 = require("../services/social/denunciaService");
const errorHandler_1 = require("../middleware/errorHandler");
const grupoContexto_1 = require("../middleware/grupoContexto");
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
        // Multi-variant body shape: `unidades_tipo: [{ unidade, quantidade_por_unidade,
        // rotulo?, preco, quantidade_inicial }]`. For backward compat the controller
        // also accepts the legacy single-variant shape (`preco` + `unidade` +
        // `quantidade_disponivel` at the top level) and auto-converts to one
        // default variant.
        const unidades_tipo = Array.isArray(b.unidades_tipo) && b.unidades_tipo.length > 0
            ? b.unidades_tipo
            : [{
                    unidade: b.unidade,
                    quantidade_por_unidade: b.quantidade_por_unidade ?? 1,
                    rotulo: b.rotulo ?? null,
                    preco: b.preco,
                    quantidade_inicial: b.quantidade_disponivel ?? 1,
                }];
        // Lens: listing while in grupo context brands the produto as the grupo's
        // (requires a `produtos / gerenciar` grant).
        const grupoId = await (0, grupoContexto_1.resolveGrupoContexto)(req, userId, 'produtos', 'gerenciar');
        res.status(201).json(await produtoVendaService_1.ProdutoVendaService.create(userId, {
            titulo: b.titulo,
            descricao: b.descricao ?? null,
            especie_id: b.especie_id ?? null,
            variedade_id: b.variedade_id ?? null,
            semente_crioula: b.semente_crioula === true,
            is_doacao: b.is_doacao === true,
            compliance_attested: b.compliance_attested === true,
            imagem_ids: Array.isArray(b.imagem_ids) ? b.imagem_ids : null,
            plantio_id: b.plantio_id ?? null,
            colheita_id: b.colheita_id ?? null,
            processamento_id: b.processamento_id ?? null,
            unidades_tipo,
        }, grupoId));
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
        // Lens: grupo context lists the grupo's shelf (requires a `produtos` grant).
        const grupoId = await (0, grupoContexto_1.resolveGrupoContexto)(req, userId, 'produtos', 'visualizar');
        res.json(await produtoVendaService_1.ProdutoVendaService.listMine(userId, grupoId));
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.listMeusProdutos = listMeusProdutos;
const searchProdutos = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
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
            vendedorSlug: typeof req.query.vendedor_slug === 'string' ? req.query.vendedor_slug : null,
            grupoSlug: typeof req.query.grupo_slug === 'string' ? req.query.grupo_slug : null,
            // Surface this viewer's own rating per item so the Mercado card can
            // pre-fill the "Sua nota" stars (upsert obviousness — see service).
            forUserId: userId,
        }));
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.searchProdutos = searchProdutos;
// Public storefront listing (no auth) — powers the logged-out product browse on
// the login screen. Same as searchProdutos but with no viewer, so no per-user
// "minha_nota" is attached. Buying still requires logging in (the buy action
// routes through the auth flow).
const searchProdutosPublic = async (req, res) => {
    try {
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
            vendedorSlug: typeof req.query.vendedor_slug === 'string' ? req.query.vendedor_slug : null,
            grupoSlug: typeof req.query.grupo_slug === 'string' ? req.query.grupo_slug : null,
            forUserId: null,
        }));
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.searchProdutosPublic = searchProdutosPublic;
const getProduto = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        res.json(await produtoVendaService_1.ProdutoVendaService.getById(req.params.produtoId, userId));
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
        // Accept either the new tipo-based shape or the legacy produto_id shape
        // (the buyer is buying the listing's default variant).
        const tipoId = b.produto_unidade_tipo_id ?? null;
        if (tipoId) {
            res.status(201).json(await compraService_1.CompraService.create(userId, {
                produto_unidade_tipo_id: tipoId,
                quantidade: b.quantidade ?? null,
                endereco_id: b.endereco_id ?? null,
            }));
            return;
        }
        // Legacy: pick the listing's first active variant.
        const fallback = await Promise.resolve().then(() => __importStar(require('../prismaClient'))).then(({ prisma }) => prisma.produtoUnidadeTipo.findFirst({
            where: { produto_id: b.produto_id, deleted_at: null, ativo: true },
            orderBy: { created_at: 'asc' }, select: { id: true },
        }));
        if (!fallback) {
            res.status(404).json({ error: 'Variante não encontrada para este produto' });
            return;
        }
        res.status(201).json(await compraService_1.CompraService.create(userId, {
            produto_unidade_tipo_id: fallback.id,
            quantidade: b.quantidade ?? null,
            endereco_id: b.endereco_id ?? null,
        }));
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
// ── Persistent shopping cart (distinct from `createCarrinho`, which is the
// checkout-from-cart bulk-order endpoint). These four operate on
// `carrinho_item` so the cart survives reloads / re-logins.
const getCarrinho = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        res.json(await carrinhoService_1.CarrinhoService.get(userId));
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.getCarrinho = getCarrinho;
const setCarrinhoItem = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        res.json(await carrinhoService_1.CarrinhoService.setItem(userId, req.params.produtoId, req.body?.quantidade));
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.setCarrinhoItem = setCarrinhoItem;
const removeCarrinhoItem = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        res.json(await carrinhoService_1.CarrinhoService.removeItem(userId, req.params.produtoId));
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.removeCarrinhoItem = removeCarrinhoItem;
const clearCarrinho = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        res.json(await carrinhoService_1.CarrinhoService.clear(userId));
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.clearCarrinho = clearCarrinho;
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
        // Lens: grupo context lists sales of the grupo's listings only.
        const grupoId = await (0, grupoContexto_1.resolveGrupoContexto)(req, userId, 'produtos', 'visualizar');
        res.json(await compraService_1.CompraService.listSales(userId, grupoId));
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.listMinhasVendas = listMinhasVendas;
// ── Lens approval flow (grupo `produtos / aprovar`) ─────────────────────────
/**
 * READING the queue only needs `produtos / visualizar` — stamping it still
 * needs `aprovar` (see aprovarProduto below). The queue is the grupo's own
 * shelf awaiting a decision; anyone trusted to see the shelf can see what is
 * waiting on it, which is what makes "someone should approve this" visible to
 * the group at all. Separation of duties is enforced on the ACTION, not on
 * the view of it.
 */
const listProdutosPendentesAprovacao = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        const grupoId = await (0, grupoContexto_1.resolveGrupoContexto)(req, userId, 'produtos', 'visualizar');
        if (!grupoId) {
            res.status(400).json({ error: 'A fila de aprovação só existe no contexto de um grupo' });
            return;
        }
        res.json(await produtoVendaService_1.ProdutoVendaService.listPendentesAprovacao(userId, grupoId));
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.listProdutosPendentesAprovacao = listProdutosPendentesAprovacao;
const aprovarProduto = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        const grupoId = await (0, grupoContexto_1.resolveGrupoContexto)(req, userId, 'produtos', 'aprovar');
        if (!grupoId) {
            res.status(400).json({ error: 'Aprovação só existe no contexto de um grupo' });
            return;
        }
        res.json(await produtoVendaService_1.ProdutoVendaService.aprovar(userId, grupoId, req.params.produtoId));
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.aprovarProduto = aprovarProduto;
/**
 * The rejecting half of the queue. Same `produtos / aprovar` grant as approving
 * — turning an anúncio down is the same responsibility as waving it through.
 */
const reprovarProduto = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        const grupoId = await (0, grupoContexto_1.resolveGrupoContexto)(req, userId, 'produtos', 'aprovar');
        if (!grupoId) {
            res.status(400).json({ error: 'Reprovação só existe no contexto de um grupo' });
            return;
        }
        const motivo = typeof req.body?.motivo === 'string' ? req.body.motivo : null;
        res.json(await produtoVendaService_1.ProdutoVendaService.reprovar(userId, grupoId, req.params.produtoId, motivo));
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.reprovarProduto = reprovarProduto;
/** History log of a listing: created / edited / approved, with who and when. */
const getProdutoHistorico = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        // The lens header (when present + authorized for `produtos`) unlocks the
        // history of the grupo's listings for members; owners always pass.
        const grupoId = await (0, grupoContexto_1.resolveGrupoContexto)(req, userId, 'produtos', 'visualizar');
        res.json(await produtoVendaService_1.ProdutoVendaService.historico(userId, req.params.produtoId, grupoId));
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.getProdutoHistorico = getProdutoHistorico;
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
const reverterCompra = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        res.json(await compraService_1.CompraService.reverterStatus(req.params.compraId, userId));
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.reverterCompra = reverterCompra;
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
// ── Chat (Phase 11b) ────────────────────────────────────────────────────────
const getOrCreateConversa = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        res.json(await chatService_1.ChatService.getOrCreateConversa(req.params.compraId, userId));
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.getOrCreateConversa = getOrCreateConversa;
const listConversas = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        res.json(await chatService_1.ChatService.listConversas(userId));
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.listConversas = listConversas;
// "Falar com o vendedor" from a product card — opens (or reuses) a direct,
// orderless thread between the buyer and the seller.
const getOrCreateConversaComVendedor = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        res.json(await chatService_1.ChatService.getOrCreateDirectConversa(userId, req.params.vendedorId));
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.getOrCreateConversaComVendedor = getOrCreateConversaComVendedor;
const deletarMensagem = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        res.json(await chatService_1.ChatService.deleteMessage(req.params.conversaId, req.params.mensagemId, userId));
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.deletarMensagem = deletarMensagem;
const listMensagens = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        const limit = typeof req.query.limit === 'string' ? Number(req.query.limit) : undefined;
        const beforeRaw = typeof req.query.before === 'string' ? new Date(req.query.before) : null;
        const before = beforeRaw && !Number.isNaN(beforeRaw.getTime()) ? beforeRaw : null;
        res.json(await chatService_1.ChatService.listMensagens(req.params.conversaId, userId, {
            limit: Number.isFinite(limit) ? limit : undefined,
            before,
        }));
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.listMensagens = listMensagens;
const enviarMensagem = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        res.status(201).json(await chatService_1.ChatService.send(req.params.conversaId, userId, req.body?.corpo));
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.enviarMensagem = enviarMensagem;
const marcarConversaLida = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        res.json(await chatService_1.ChatService.markThreadRead(req.params.conversaId, userId));
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.marcarConversaLida = marcarConversaLida;
const countMensagens = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        res.json({ unread: await chatService_1.ChatService.unreadTotal(userId) });
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.countMensagens = countMensagens;
// ── Realtime SSE stream (Phase 11c) ─────────────────────────────────────────
/**
 * Authenticated SSE stream: subscribes the response to the user's slot on
 * RealtimeBus and pushes every event (notificacao / mensagem) as a labelled
 * server-sent event. A ~25s heartbeat comment keeps proxies from closing the
 * idle connection. Cleanup runs on the request `close` so each instance never
 * leaks a listener after a client disconnects.
 */
const streamEvents = async (req, res) => {
    const userId = requireAuth(req, res);
    if (!userId)
        return;
    res.writeHead(200, {
        'Content-Type': 'text/event-stream',
        'Cache-Control': 'no-cache, no-transform',
        Connection: 'keep-alive',
        // Tell Nginx (and similar reverse proxies) not to buffer the response.
        'X-Accel-Buffering': 'no',
    });
    res.write(': connected\n\n');
    if (typeof res.flushHeaders === 'function')
        res.flushHeaders();
    const send = (payload) => {
        try {
            res.write(`event: ${payload.event}\n`);
            res.write(`data: ${JSON.stringify(payload.data)}\n\n`);
        }
        catch (e) {
            console.error('SSE write falhou:', e);
        }
    };
    const unsubscribe = realtimeBus_1.RealtimeBus.subscribe(userId, send);
    const heartbeat = setInterval(() => {
        try {
            res.write(': ping\n\n');
        }
        catch { /* connection already closed */ }
    }, 25000);
    const cleanup = () => {
        clearInterval(heartbeat);
        unsubscribe();
        try {
            res.end();
        }
        catch { /* already ended */ }
    };
    req.on('close', cleanup);
    req.on('aborted', cleanup);
};
exports.streamEvents = streamEvents;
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
// ── Sementes — autorização de vendedor (Lei 10.711/2003) ───────────────────
/** Submit a new seed-seller authorization request with attached documents. */
const requestSementesAutorizacao = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        const b = req.body ?? {};
        res.status(201).json(await sementesAutorizacaoService_1.SementesAutorizacaoService.request(userId, {
            categoria: typeof b.categoria === 'string' ? b.categoria : '',
            documentos: Array.isArray(b.documentos) ? b.documentos : [],
            observacao: typeof b.observacao === 'string' ? b.observacao : null,
        }));
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.requestSementesAutorizacao = requestSementesAutorizacao;
/** Caller's own request history — used by the perfil page's "Minhas autorizações" panel. */
const listMinhasSementesAutorizacoes = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        res.json(await sementesAutorizacaoService_1.SementesAutorizacaoService.list({ usuarioId: userId }));
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.listMinhasSementesAutorizacoes = listMinhasSementesAutorizacoes;
/** "Am I currently authorized?" check — Mercado.vue calls this to decide whether
 *  to render the "sou autorizado a vender sementes" path on the produto-create modal. */
const getSementesAutorizacaoStatus = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        res.json({ authorized: await sementesAutorizacaoService_1.SementesAutorizacaoService.isAuthorized(userId) });
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.getSementesAutorizacaoStatus = getSementesAutorizacaoStatus;
/** Moderator queue. Filters by `status` query param. */
const listSementesAutorizacoes = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        const status = typeof req.query.status === 'string' ? req.query.status : null;
        res.json(await sementesAutorizacaoService_1.SementesAutorizacaoService.list({ status }));
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.listSementesAutorizacoes = listSementesAutorizacoes;
const approveSementesAutorizacao = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        res.json(await sementesAutorizacaoService_1.SementesAutorizacaoService.approve(req.params.autorizacaoId, userId));
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.approveSementesAutorizacao = approveSementesAutorizacao;
const rejectSementesAutorizacao = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        res.json(await sementesAutorizacaoService_1.SementesAutorizacaoService.reject(req.params.autorizacaoId, userId, req.body?.reason ?? ''));
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.rejectSementesAutorizacao = rejectSementesAutorizacao;
const revokeSementesAutorizacao = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        res.json(await sementesAutorizacaoService_1.SementesAutorizacaoService.revoke(req.params.autorizacaoId, userId, req.body?.reason ?? ''));
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.revokeSementesAutorizacao = revokeSementesAutorizacao;
// ── Denúncias de produto ───────────────────────────────────────────────────
/** Anyone signed in can file a denúncia (one per produto). */
const fileDenunciaProduto = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        const b = req.body ?? {};
        res.status(201).json(await denunciaService_1.DenunciaService.file(userId, 'produto', req.params.produtoId, {
            motivo: b.motivo,
            detalhe: typeof b.detalhe === 'string' ? b.detalhe : null,
        }));
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.fileDenunciaProduto = fileDenunciaProduto;
/** Moderator queue. `?status=pendente` for the open list; `?produto_id=…` per-produto. */
const listDenuncias = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        res.json(await denunciaService_1.DenunciaService.list({
            status: typeof req.query.status === 'string' ? req.query.status : null,
            tipo: 'produto',
        }));
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.listDenuncias = listDenuncias;
const reviewDenuncia = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        res.json(await denunciaService_1.DenunciaService.review(req.params.denunciaId, userId, req.body?.status, req.body?.action_taken ?? null));
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.reviewDenuncia = reviewDenuncia;
//# sourceMappingURL=marketplace.controllers.js.map