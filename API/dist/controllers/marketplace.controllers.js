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
exports.enviarComprovanteRepasse = exports.pagarGrupoRepasse = exports.listGrupoRepasses = exports.listRepassesAtrasadosModeracao = exports.getGrupoRepassePolitica = exports.getGrupoRepasseAtraso = exports.getGrupoRepassesPorPessoa = exports.getGrupoRepassePendencias = exports.baixarQrCodeCompra = exports.baixarComprovanteCompra = exports.enviarComprovanteCompra = exports.recusarComprovanteCompra = exports.anexarComprovanteCompra = exports.separarCompra = exports.getProdutoResponsavelHistorico = exports.getProdutoHistorico = exports.reprovarProduto = exports.aprovarProduto = exports.listProdutosPendentesAprovacao = exports.listEntregasHistorico = exports.listEntregas = exports.listMinhasVendas = exports.listMinhasCompras = exports.getCompra = exports.clearCarrinho = exports.removeCarrinhoItem = exports.setCarrinhoItem = exports.getCarrinho = exports.pagarRepasse = exports.listRepasses = exports.aceitarDevolucao = exports.solicitarDevolucao = exports.getPagamentoModo = exports.simularPagamento = exports.avaliarFrete = exports.createCarrinho = exports.createCompra = exports.setProdutoImagemPrincipal = exports.removeProdutoImagem = exports.addProdutoImagem = exports.deleteProduto = exports.restaurarProduto = exports.listProdutosExcluidos = exports.updateProduto = exports.getProdutoPublico = exports.getProduto = exports.searchProdutosPublic = exports.searchProdutos = exports.listMeusProdutos = exports.createProduto = void 0;
exports.listMinhasVendedorAutorizacoes = exports.requestVendedorAutorizacao = exports.reactivateSementesAutorizacao = exports.revokeSementesAutorizacao = exports.rejectSementesAutorizacao = exports.approveSementesAutorizacao = exports.listSementesAutorizacoes = exports.getSementesAutorizacaoStatus = exports.listMinhasSementesAutorizacoes = exports.requestSementesAutorizacao = exports.efiPixWebhook = exports.getPagamentoStatus = exports.streamEvents = exports.countMensagens = exports.marcarConversaLida = exports.enviarMensagem = exports.listMensagens = exports.deletarMensagem = exports.getOrCreateConversaComVendedor = exports.listConversas = exports.getOrCreateConversa = exports.marcarTodasNotificacoesLidas = exports.marcarNotificacaoLida = exports.countNotificacoes = exports.listNotificacoes = exports.reportarNaoEntregue = exports.avaliarVendedor = exports.getVendedorAvaliacao = exports.comentarAvaliacao = exports.avaliarProduto = exports.listAvaliacoes = exports.reembolsarCompra = exports.cancelarCompra = exports.reverterCompra = exports.contestarReembolsoCompra = exports.confirmarReembolsoCompra = exports.baixarComprovanteReembolso = exports.baixarComprovanteReembolsoPorImagem = exports.enviarComprovanteReembolso = exports.baixarComprovanteFrete = exports.enviarComprovanteFrete = exports.entregarCompra = exports.conferirCompra = exports.confirmarPagamentoCompra = exports.baixarQrCodeRepasse = exports.baixarComprovanteRepasse = exports.meusRepasses = exports.rejeitarComprovanteRepasse = exports.contestarGrupoRepasse = exports.confirmarGrupoRepasse = void 0;
exports.reviewDenuncia = exports.listDenuncias = exports.fileDenunciaProduto = exports.reactivateGrupoVendedorAutorizacao = exports.revokeGrupoVendedorAutorizacao = exports.rejectGrupoVendedorAutorizacao = exports.approveGrupoVendedorAutorizacao = exports.listGrupoVendedorAutorizacoes = exports.getGrupoVendedorAutorizacaoStatus = exports.requestGrupoVendedorAutorizacao = exports.reactivateVendedorAutorizacao = exports.revokeVendedorAutorizacao = exports.rejectVendedorAutorizacao = exports.approveVendedorAutorizacao = exports.listVendedorAutorizacoes = exports.getVendedorTierStatus = void 0;
const produtoVendaService_1 = require("../services/marketplace/produtoVendaService");
const compraService_1 = require("../services/marketplace/compraService");
const sessionServiceSecure_1 = require("../services/auth/sessionServiceSecure");
const carrinhoService_1 = require("../services/marketplace/carrinhoService");
const avaliacaoService_1 = require("../services/marketplace/avaliacaoService");
const avaliacaoVendedorService_1 = require("../services/marketplace/avaliacaoVendedorService");
const notificacaoService_1 = require("../services/marketplace/notificacaoService");
const chatService_1 = require("../services/marketplace/chatService");
const realtimeBus_1 = require("../services/marketplace/realtimeBus");
const efiPixService_1 = require("../services/marketplace/efiPixService");
const pixManualService_1 = require("../services/marketplace/pixManualService");
const imageService_1 = require("../services/content/imageService");
const sementesAutorizacaoService_1 = require("../services/marketplace/sementesAutorizacaoService");
const vendedorAutorizacaoService_1 = require("../services/marketplace/vendedorAutorizacaoService");
const grupoVendedorAutorizacaoService_1 = require("../services/marketplace/grupoVendedorAutorizacaoService");
const grupoRepasseService_1 = require("../services/marketplace/grupoRepasseService");
const repasseService_1 = require("../services/marketplace/repasseService");
const freteService_1 = require("../services/marketplace/freteService");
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
/**
 * Localização pinada do comprador, vinda da query (`loc_ibge` + `loc_cidade`
 * + `loc_uf`). O frontend a obtém do device (navigator.geolocation →
 * `GET /auth/geo/municipio`), do endereço salvo ou da escolha manual no
 * seletor de município, e a repassa em toda busca da vitrine.
 *
 * É o que decide se o card mostra "entrega local" / "retirada no local": os
 * dois métodos presenciais só valem dentro da área que o vendedor atende.
 * Retorna null quando nada utilizável veio — aí o selo fica "a confirmar".
 */
const parseCompradorLocal = (req) => {
    const str = (v) => (typeof v === 'string' && v.trim() !== '' ? v.trim() : null);
    const ibge = str(req.query.loc_ibge)?.replace(/\D/g, '').slice(0, 10) || null;
    const cidade = str(req.query.loc_cidade);
    const uf = str(req.query.loc_uf)?.toUpperCase().slice(0, 2) || null;
    if (!ibge && !(cidade && uf))
        return null;
    return { localidade: cidade, uf, ibge_code: ibge };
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
            enviavel_correios: b.enviavel_correios === true,
            perecivel: typeof b.perecivel === 'boolean' ? b.perecivel : null,
            peso_gramas: b.peso_gramas ?? null,
            altura_cm: b.altura_cm ?? null,
            largura_cm: b.largura_cm ?? null,
            comprimento_cm: b.comprimento_cm ?? null,
            imagem_ids: Array.isArray(b.imagem_ids) ? b.imagem_ids : null,
            atividade_ids: Array.isArray(b.atividade_ids) ? b.atividade_ids : undefined,
            atividade_id: b.atividade_id,
            responsavel_pessoa_id: b.responsavel_pessoa_id,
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
            comprador: parseCompradorLocal(req),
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
            comprador: parseCompradorLocal(req),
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
        res.json(await produtoVendaService_1.ProdutoVendaService.getById(req.params.produtoId, userId, parseCompradorLocal(req)));
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.getProduto = getProduto;
// GET /produtos/:produtoId — página pública do anúncio (/produto/:id deslogado):
// o mesmo resumo que a listagem pública já devolve por item (toSummary sem
// usuário: sem "minha nota", sem nada da pessoa que vê), mais o status de
// disponibilidade. Quem compartilha o anúncio manda o visitante para cá.
const getProdutoPublico = async (req, res) => {
    try {
        res.json(await produtoVendaService_1.ProdutoVendaService.getById(req.params.produtoId, null, parseCompradorLocal(req)));
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.getProdutoPublico = getProdutoPublico;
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
/** Lixeira de Meus/Nossos anúncios — mesma lente e mesmo grant de leitura de `listMeusProdutos`. */
const listProdutosExcluidos = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        const grupoId = await (0, grupoContexto_1.resolveGrupoContexto)(req, userId, 'produtos', 'visualizar');
        res.json(await produtoVendaService_1.ProdutoVendaService.listExcluidos(userId, grupoId));
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.listProdutosExcluidos = listProdutosExcluidos;
const restaurarProduto = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        res.json(await produtoVendaService_1.ProdutoVendaService.restaurar(req.params.produtoId, userId));
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.restaurarProduto = restaurarProduto;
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
                frete_metodo: b.frete_metodo ?? null,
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
            frete_metodo: b.frete_metodo ?? null,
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
        res.status(201).json(await compraService_1.CompraService.createFromCart(userId, req.body?.itens ?? [], req.body?.endereco_id ?? null, Array.isArray(req.body?.fretes) ? req.body.fretes : [], 
        // Compra em nome do grupo: id do BODY (ato explícito) — o serviço
        // confere o grant compras/gerenciar, o CNPJ e o endereço do grupo.
        typeof req.body?.grupo_comprador_id === 'string' ? req.body.grupo_comprador_id : null));
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.createCarrinho = createCarrinho;
/**
 * Avaliação de entrega do carrinho: por grupo de venda, os métodos possíveis
 * (local × correios com cotação) e os itens SEM opção de entrega para o
 * endereço — o frontend abre o modal de aviso e os remove do carrinho.
 */
const avaliarFrete = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        res.json(await freteService_1.FreteService.avaliar(userId, req.body?.itens ?? [], req.body?.endereco_id, typeof req.body?.grupo_comprador_id === 'string' ? req.body.grupo_comprador_id : null));
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.avaliarFrete = avaliarFrete;
/**
 * Confirma um pagamento simulado (só com EFI_FAKE=true, nunca em produção).
 * É o "botão de pagar" do sandbox local: dispara o mesmo fluxo do webhook Efí.
 */
const simularPagamento = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        res.json(await compraService_1.CompraService.simularPagamento(req.params.txid, userId));
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.simularPagamento = simularPagamento;
/** O front usa isto para saber se mostra o botão "Simular pagamento" e para
 *  escrever o prazo do aceite automático de devoluções nas telas. */
const getPagamentoModo = async (_req, res) => {
    const dias = Number(process.env.MARKETPLACE_DEVOLUCAO_AUTO_ACEITE_DIAS ?? 3);
    res.json({
        simulado: efiPixService_1.EfiPixService.isFake(),
        // Modo manual (sem PSP): comprador paga direto na chave do vendedor e o
        // vendedor dá a baixa — o front troca as instruções do modal do Pix e
        // mostra o "Confirmar pagamento" em Vendas feitas.
        manual: pixManualService_1.PixManualService.isEnabled(),
        configurado: efiPixService_1.EfiPixService.isConfigured() || pixManualService_1.PixManualService.isEnabled(),
        devolucao_auto_aceite_dias: Number.isFinite(dias) && dias > 0 ? dias : null,
    });
};
exports.getPagamentoModo = getPagamentoModo;
// ── Arrependimento (CDC art. 49) ────────────────────────────────────────────
/** Comprador desiste dentro da janela (7 dias do recebimento; perecíveis não têm). */
const solicitarDevolucao = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        res.json(await compraService_1.CompraService.solicitarDevolucao(req.params.compraId, userId, typeof req.body?.motivo === 'string' ? req.body.motivo : null));
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.solicitarDevolucao = solicitarDevolucao;
/** Vendedor aceita → reembolso integral (produtos + frete). */
const aceitarDevolucao = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        // Multipart opcional: `file` = comprovante da transferência (obrigatório no modo manual).
        const imagemId = req.file ? (await imageService_1.ImageService.createComprovante({ file: req.file, userId })).id : null;
        res.json(await imageService_1.ImageService.descartarSeFalhar(imagemId, () => compraService_1.CompraService.aceitarDevolucao(req.params.compraId, userId, imagemId)));
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.aceitarDevolucao = aceitarDevolucao;
// ── Repasses (admin financeiro) ─────────────────────────────────────────────
/** Fila de repasses (liberados + aguardando janela) + histórico executado. */
const listRepasses = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        res.json(await repasseService_1.RepasseService.fila());
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.listRepasses = listRepasses;
/** Executa/registra um repasse: automatico=true → Envio Pix; false → manual. */
const pagarRepasse = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        const b = req.body ?? {};
        res.json(await repasseService_1.RepasseService.pagar(userId, {
            compra_id: b.compra_id,
            favorecido_tipo: b.favorecido_tipo,
            favorecido_id: typeof b.favorecido_id === 'string' ? b.favorecido_id : null,
            automatico: b.automatico === true,
            e2e_id: typeof b.e2e_id === 'string' && b.e2e_id.trim() ? b.e2e_id.trim() : null,
            observacao: typeof b.observacao === 'string' ? b.observacao : null,
        }));
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.pagarRepasse = pagarRepasse;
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
        // Sob a lente: "Compras do grupo" (compras em nome do grupo; exige
        // compras/visualizar). Fora dela: só as compras pessoais — nunca união.
        const grupoId = await (0, grupoContexto_1.resolveGrupoContexto)(req, userId, 'compras', 'visualizar');
        res.json(await compraService_1.CompraService.listMine(userId, grupoId));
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
/** `?metodo=` narrows both entrega lists to one frete_metodo; absent = all. */
function parseFreteMetodo(req) {
    const raw = typeof req.query.metodo === 'string' ? req.query.metodo : null;
    return raw === 'local' || raw === 'correios' || raw === 'retirada' ? raw : null;
}
// A fila de hand-off da aba Entregas. No contexto de grupo basta poder
// entregar QUALQUER um dos métodos (o checkout por pedido re-checa o grant do
// método daquele pedido); contexto pessoal lista as próprias vendas.
const listEntregas = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        const grupoId = await (0, grupoContexto_1.resolveGrupoContextoEntregas)(req, userId, 'entregar');
        res.json(await compraService_1.CompraService.listEntregas(userId, grupoId, parseFreteMetodo(req)));
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.listEntregas = listEntregas;
// Histórico de entregas (quem entregou o quê + totais por entregador) — no
// grupo exige `gerenciar` em algum dos métodos de entrega.
const listEntregasHistorico = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        const grupoId = await (0, grupoContexto_1.resolveGrupoContextoEntregas)(req, userId, 'gerenciar');
        res.json(await compraService_1.CompraService.historicoEntregas(userId, grupoId, parseFreteMetodo(req)));
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.listEntregasHistorico = listEntregasHistorico;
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
/** D42: trilha do "de quem é" de um anúncio do grupo (pessoa, origem, quem, quando). */
const getProdutoResponsavelHistorico = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        const grupoId = await (0, grupoContexto_1.resolveGrupoContexto)(req, userId, 'produtos', 'visualizar');
        res.json(await produtoVendaService_1.ProdutoVendaService.responsavelHistorico(userId, req.params.produtoId, grupoId));
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.getProdutoResponsavelHistorico = getProdutoResponsavelHistorico;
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
/**
 * Comprador anexa o comprovante do Pix ao pedido (modo PAGAMENTO_MANUAL).
 * A imagem já subiu por POST /imagens; aqui só entra o vínculo. Autorização
 * (comprador, upload próprio, pedido pending) fica no service.
 */
const anexarComprovanteCompra = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        res.json(await compraService_1.CompraService.anexarComprovante(req.params.compraId, userId, req.body.imagem_id, req.body.e2e_id ?? null));
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.anexarComprovanteCompra = anexarComprovanteCompra;
/** Vendedor marca um comprovante do comprador como "não confere" (D37). */
const recusarComprovanteCompra = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        res.json(await compraService_1.CompraService.recusarComprovantePix(req.params.compraId, req.params.comprovanteId, userId, req.body.motivo, req.body?.nota ?? null, 
        // D56: a recusa pode também denunciar o comprador e/ou bloqueá-lo (que
        // cancela os pedidos pendentes do par e implica a denúncia).
        { denunciar: req.body?.denunciar === true, bloquear: req.body?.bloquear === true }));
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.recusarComprovanteCompra = recusarComprovanteCompra;
/**
 * Upload + vínculo do comprovante numa chamada só (multipart). Aceita imagem
 * OU PDF (uploadComprovante nas rotas); o arquivo vira uma linha de `imagem`
 * na pasta 'comprovantes' e o vínculo passa pelo mesmo anexarComprovante.
 */
const enviarComprovanteCompra = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        if (!req.file) {
            res.status(400).json({ error: 'Nenhum arquivo foi enviado' });
            return;
        }
        const imagem = await imageService_1.ImageService.createComprovante({ file: req.file, userId });
        res.json(await imageService_1.ImageService.descartarSeFalhar(imagem.id, () => compraService_1.CompraService.anexarComprovante(req.params.compraId, userId, imagem.id, req.body?.e2e_id ?? null)));
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.enviarComprovanteCompra = enviarComprovanteCompra;
/**
 * Serve o ARQUIVO de um comprovante (imagem ou PDF) pelo proxy autenticado —
 * o objeto no bucket é privado e não tem URL pública. Autorização (comprador
 * ou seller party) e o vínculo comprovante↔compra ficam no service; aqui é
 * só streaming com os headers certos. Cache privado: o navegador pode reusar,
 * nenhum intermediário pode guardar.
 */
const baixarComprovanteCompra = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        const arquivo = await compraService_1.CompraService.getComprovanteArquivo(req.params.compraId, req.params.imagemId, userId);
        res.setHeader('Content-Type', arquivo.contentType);
        if (arquivo.contentLength)
            res.setHeader('Content-Length', String(arquivo.contentLength));
        res.setHeader('Content-Disposition', `${arquivo.isPdf ? 'attachment' : 'inline'}; filename="comprovante${arquivo.isPdf ? '.pdf' : ''}"`);
        res.setHeader('Cache-Control', 'private, max-age=300');
        if (arquivo.buffer) {
            res.end(arquivo.buffer);
            return;
        }
        arquivo.body.on('error', (err) => {
            console.error('[baixarComprovanteCompra] stream error:', err.message);
            if (!res.headersSent)
                res.status(502).json({ error: 'Falha ao ler o comprovante do armazenamento' });
            else
                res.destroy(err);
        });
        arquivo.body.pipe(res);
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.baixarComprovanteCompra = baixarComprovanteCompra;
/**
 * PNG do QR da cobrança, arquivado no bucket privado na criação do pedido
 * (auditoria: o QR exatamente como o comprador viu). Mesma autorização do
 * comprovante (comprador ou seller party), no service. Cache privado.
 */
const baixarQrCodeCompra = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        const arquivo = await compraService_1.CompraService.getQrCodeArquivo(req.params.compraId, userId);
        res.setHeader('Content-Type', arquivo.contentType);
        if (arquivo.contentLength)
            res.setHeader('Content-Length', String(arquivo.contentLength));
        res.setHeader('Content-Disposition', 'inline; filename="qrcode-pix.png"');
        res.setHeader('Cache-Control', 'private, max-age=300');
        arquivo.body.on('error', (err) => {
            console.error('[baixarQrCodeCompra] stream error:', err.message);
            if (!res.headersSent)
                res.status(502).json({ error: 'Falha ao ler o QR Code do armazenamento' });
            else
                res.destroy(err);
        });
        arquivo.body.pipe(res);
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.baixarQrCodeCompra = baixarQrCodeCompra;
// ── Repasse grupo→produtor (rateio do Pix manual) ───────────────────────────
// Autorização inteira no service: financeiro/visualizar|gerenciar no grupo
// para o lado do admin; só o produtor favorecido confirma.
/**
 * `desde`/`ate` são epoch em MILISSEGUNDOS — os limites exatos que os
 * seletores de data da tela produzem. Mandar o instante pronto evita ter de
 * adivinhar fuso no servidor para decidir onde começa o dia.
 */
const instante = (v) => {
    const n = Number(v);
    return Number.isFinite(n) && n > 0 ? new Date(n) : null;
};
const getGrupoRepassePendencias = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        res.json(await grupoRepasseService_1.GrupoRepasseService.pendencias(req.params.grupoId, userId, {
            desde: instante(req.query.desde),
            ate: instante(req.query.ate),
        }));
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.getGrupoRepassePendencias = getGrupoRepassePendencias;
/** D42: resumo por favorecido (pessoa/conta) — vendido, quinhão, repassado, pendente. */
const getGrupoRepassesPorPessoa = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        res.json(await grupoRepasseService_1.GrupoRepasseService.porPessoa(req.params.grupoId, userId, {
            desde: instante(req.query.desde),
            ate: instante(req.query.ate),
        }));
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.getGrupoRepassesPorPessoa = getGrupoRepassesPorPessoa;
/** Atraso do grupo (quinhão liberado há mais de um mês sem repasse) — faixa da tela. */
const getGrupoRepasseAtraso = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        res.json(await grupoRepasseService_1.GrupoRepasseService.atraso(req.params.grupoId, userId));
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.getGrupoRepasseAtraso = getGrupoRepasseAtraso;
/** D53: a política de repasse do grupo (o "i" da tela) — dia, tolerância, responsáveis, avisos. */
const getGrupoRepassePolitica = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        res.json(await grupoRepasseService_1.GrupoRepasseService.politica(req.params.grupoId, userId));
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.getGrupoRepassePolitica = getGrupoRepassePolitica;
/** Moderação: grupos com repasse atrasado (grant moderacao/gerenciar na rota). */
const listRepassesAtrasadosModeracao = async (_req, res) => {
    try {
        res.json(await grupoRepasseService_1.GrupoRepasseService.listarAtrasos());
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.listRepassesAtrasadosModeracao = listRepassesAtrasadosModeracao;
const listGrupoRepasses = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        res.json(await grupoRepasseService_1.GrupoRepasseService.listar(req.params.grupoId, userId));
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.listGrupoRepasses = listGrupoRepasses;
const pagarGrupoRepasse = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        // `papel` decide de onde sai o valor (quinhão do split × frete da entrega),
        // então qualquer coisa que não seja 'entrega' cai no produtor.
        res.json(await grupoRepasseService_1.GrupoRepasseService.pagar(req.params.grupoId, userId, {
            ...(req.body ?? {}),
            papel: req.body?.papel === 'entrega' ? 'entrega' : 'produtor',
        }));
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.pagarGrupoRepasse = pagarGrupoRepasse;
/** Upload + anexo do comprovante do lote numa chamada só (multipart). */
const enviarComprovanteRepasse = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        if (!req.file) {
            res.status(400).json({ error: 'Nenhum arquivo foi enviado' });
            return;
        }
        const imagem = await imageService_1.ImageService.createComprovante({ file: req.file, userId });
        res.json(await imageService_1.ImageService.descartarSeFalhar(imagem.id, () => grupoRepasseService_1.GrupoRepasseService.anexarComprovante(req.params.loteId, userId, imagem.id)));
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.enviarComprovanteRepasse = enviarComprovanteRepasse;
const confirmarGrupoRepasse = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        res.json(await grupoRepasseService_1.GrupoRepasseService.confirmar(req.params.loteId, userId));
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.confirmarGrupoRepasse = confirmarGrupoRepasse;
/** "Não recebi": produtor contesta um lote sem comprovante próprio (antes de confirmar). */
const contestarGrupoRepasse = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        res.json(await grupoRepasseService_1.GrupoRepasseService.contestar(req.params.loteId, userId, req.body?.motivo));
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.contestarGrupoRepasse = contestarGrupoRepasse;
/** Produtor marca um comprovante do lote como inválido (antes de confirmar). */
const rejeitarComprovanteRepasse = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        res.json(await grupoRepasseService_1.GrupoRepasseService.rejeitarComprovante(req.params.loteId, req.params.comprovanteId, userId, req.body?.motivo));
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.rejeitarComprovanteRepasse = rejeitarComprovanteRepasse;
const meusRepasses = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        // Escopo pela lente: os lotes listados são os do grupo do contexto ativo.
        // Sem contexto (lente pessoal) o service devolve [] — repasses não
        // existem fora da lente de grupo. O header basta como escopo: a query é
        // sempre produtor_id = userId, então só se vê o que é SEU naquele grupo.
        const raw = req.headers['x-grupo-contexto'];
        const grupoId = typeof raw === 'string' && raw.trim() ? raw.trim() : null;
        res.json(await grupoRepasseService_1.GrupoRepasseService.meus(userId, grupoId));
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.meusRepasses = meusRepasses;
const baixarComprovanteRepasse = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        const arquivo = await grupoRepasseService_1.GrupoRepasseService.comprovanteArquivo(req.params.loteId, req.params.imagemId, userId);
        res.setHeader('Content-Type', arquivo.contentType);
        if (arquivo.contentLength)
            res.setHeader('Content-Length', String(arquivo.contentLength));
        res.setHeader('Content-Disposition', `${arquivo.isPdf ? 'attachment' : 'inline'}; filename="comprovante${arquivo.isPdf ? '.pdf' : ''}"`);
        res.setHeader('Cache-Control', 'private, max-age=300');
        if (arquivo.buffer) {
            res.end(arquivo.buffer);
            return;
        }
        arquivo.body.on('error', (err) => {
            console.error('[baixarComprovanteRepasse] stream error:', err.message);
            if (!res.headersSent)
                res.status(502).json({ error: 'Falha ao ler o comprovante do armazenamento' });
            else
                res.destroy(err);
        });
        arquivo.body.pipe(res);
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.baixarComprovanteRepasse = baixarComprovanteRepasse;
/** PNG do QR do lote de repasse, arquivado no ato do pagamento (auditoria).
 *  Produtor favorecido ou financeiro/visualizar no grupo — checado no service. */
const baixarQrCodeRepasse = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        const arquivo = await grupoRepasseService_1.GrupoRepasseService.qrCodeArquivo(req.params.loteId, userId);
        res.setHeader('Content-Type', arquivo.contentType);
        if (arquivo.contentLength)
            res.setHeader('Content-Length', String(arquivo.contentLength));
        res.setHeader('Content-Disposition', 'inline; filename="qrcode-repasse.png"');
        res.setHeader('Cache-Control', 'private, max-age=300');
        arquivo.body.on('error', (err) => {
            console.error('[baixarQrCodeRepasse] stream error:', err.message);
            if (!res.headersSent)
                res.status(502).json({ error: 'Falha ao ler o QR Code do armazenamento' });
            else
                res.destroy(err);
        });
        arquivo.body.pipe(res);
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.baixarQrCodeRepasse = baixarQrCodeRepasse;
/**
 * Baixa manual do Pix (modo PAGAMENTO_MANUAL): o vendedor conferiu o
 * comprovante — anexado ao pedido ou recebido por fora (WhatsApp) — e
 * confirma o recebimento. Autorização (seller party) e gate do modo ficam
 * no service.
 */
const confirmarPagamentoCompra = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        res.json(await compraService_1.CompraService.confirmarPagamento(req.params.compraId, userId));
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.confirmarPagamentoCompra = confirmarPagamentoCompra;
const conferirCompra = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        // Foto opcional da conferência (estado da mercadoria antes da entrega) —
        // formato e posse da imagem validados no service.
        const imagemId = typeof req.body?.imagem_id === 'string' ? req.body.imagem_id : null;
        res.json(await compraService_1.CompraService.marcarConferido(req.params.compraId, userId, imagemId));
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
        // Código de rastreio e custo pago nos Correios, opcionais (método
        // correios) — validação no service.
        const rastreio = typeof req.body?.rastreio === 'string' ? req.body.rastreio : null;
        const custoFrete = typeof req.body?.frete_custo_real === 'number' ? req.body.frete_custo_real : null;
        res.json(await compraService_1.CompraService.marcarEntregue(req.params.compraId, userId, rastreio, custoFrete));
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.entregarCompra = entregarCompra;
/**
 * Recibo da postagem nos Correios: upload + anexo numa chamada só (multipart,
 * imagem ou PDF — `uploadComprovante` nas rotas; o arquivo vai para o bucket
 * privado, pasta 'comprovantes'). Autorização (quem pode dar baixa no pedido,
 * método correios) fica no service.
 */
const enviarComprovanteFrete = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        if (!req.file) {
            res.status(400).json({ error: 'Nenhum arquivo foi enviado' });
            return;
        }
        const imagem = await imageService_1.ImageService.createComprovante({ file: req.file, userId });
        res.json(await imageService_1.ImageService.descartarSeFalhar(imagem.id, () => compraService_1.CompraService.anexarComprovanteFrete(req.params.compraId, userId, imagem.id)));
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.enviarComprovanteFrete = enviarComprovanteFrete;
/** Serve o recibo da postagem pelo proxy autenticado — mesmos headers do
 *  comprovante de Pix (inline para imagem, attachment para PDF, cache privado). */
const baixarComprovanteFrete = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        const arquivo = await compraService_1.CompraService.getComprovanteFreteArquivo(req.params.compraId, userId);
        res.setHeader('Content-Type', arquivo.contentType);
        if (arquivo.contentLength)
            res.setHeader('Content-Length', String(arquivo.contentLength));
        res.setHeader('Content-Disposition', `${arquivo.isPdf ? 'attachment' : 'inline'}; filename="comprovante-correios${arquivo.isPdf ? '.pdf' : ''}"`);
        res.setHeader('Cache-Control', 'private, max-age=300');
        if (arquivo.buffer) {
            res.end(arquivo.buffer);
            return;
        }
        arquivo.body.on('error', (err) => {
            console.error('[baixarComprovanteFrete] stream error:', err.message);
            if (!res.headersSent)
                res.status(502).json({ error: 'Falha ao ler o comprovante do armazenamento' });
            else
                res.destroy(err);
        });
        arquivo.body.pipe(res);
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.baixarComprovanteFrete = baixarComprovanteFrete;
const enviarComprovanteReembolso = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        if (!req.file) {
            res.status(400).json({ error: 'Nenhum arquivo foi enviado' });
            return;
        }
        const imagem = await imageService_1.ImageService.createComprovante({ file: req.file, userId });
        const e2e = typeof req.body?.e2e_id === 'string' ? req.body.e2e_id : null;
        res.json(await imageService_1.ImageService.descartarSeFalhar(imagem.id, () => compraService_1.CompraService.anexarComprovanteReembolso(req.params.compraId, userId, imagem.id, e2e)));
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.enviarComprovanteReembolso = enviarComprovanteReembolso;
/** Um comprovante do HISTÓRICO do reembolso, por imagem (comprador e vendedor). */
const baixarComprovanteReembolsoPorImagem = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        const arquivo = await compraService_1.CompraService.getComprovanteReembolsoArquivoPorImagem(req.params.compraId, req.params.imagemId, userId);
        res.setHeader('Content-Type', arquivo.contentType);
        if (arquivo.contentLength)
            res.setHeader('Content-Length', String(arquivo.contentLength));
        res.setHeader('Content-Disposition', `${arquivo.isPdf ? 'attachment' : 'inline'}; filename="comprovante-reembolso${arquivo.isPdf ? '.pdf' : ''}"`);
        res.setHeader('Cache-Control', 'private, max-age=300');
        if (arquivo.buffer) {
            res.end(arquivo.buffer);
            return;
        }
        arquivo.body.on('error', (err) => {
            console.error('[baixarComprovanteReembolsoPorImagem] stream error:', err.message);
            if (!res.headersSent)
                res.status(502).json({ error: 'Falha ao ler o comprovante do armazenamento' });
            else
                res.destroy(err);
        });
        arquivo.body.pipe(res);
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.baixarComprovanteReembolsoPorImagem = baixarComprovanteReembolsoPorImagem;
const baixarComprovanteReembolso = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        const arquivo = await compraService_1.CompraService.getComprovanteReembolsoArquivo(req.params.compraId, userId);
        res.setHeader('Content-Type', arquivo.contentType);
        if (arquivo.contentLength)
            res.setHeader('Content-Length', String(arquivo.contentLength));
        res.setHeader('Content-Disposition', `${arquivo.isPdf ? 'attachment' : 'inline'}; filename="comprovante-reembolso${arquivo.isPdf ? '.pdf' : ''}"`);
        res.setHeader('Cache-Control', 'private, max-age=300');
        if (arquivo.buffer) {
            res.end(arquivo.buffer);
            return;
        }
        arquivo.body.on('error', (err) => {
            console.error('[baixarComprovanteReembolso] stream error:', err.message);
            if (!res.headersSent)
                res.status(502).json({ error: 'Falha ao ler o comprovante do armazenamento' });
            else
                res.destroy(err);
        });
        arquivo.body.pipe(res);
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.baixarComprovanteReembolso = baixarComprovanteReembolso;
const confirmarReembolsoCompra = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        res.json(await compraService_1.CompraService.confirmarReembolsoRecebido(req.params.compraId, userId));
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.confirmarReembolsoCompra = confirmarReembolsoCompra;
// Comprador: "Não recebi o reembolso" — flag sobre 'reembolsado', avisa o vendedor.
const contestarReembolsoCompra = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        res.json(await compraService_1.CompraService.contestarReembolso(req.params.compraId, userId, req.body?.nota ?? null));
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.contestarReembolsoCompra = contestarReembolsoCompra;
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
        res.json(await compraService_1.CompraService.cancelar(req.params.compraId, userId, req.body?.motivo ?? null, req.body?.nota ?? null));
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.cancelarCompra = cancelarCompra;
/** Reembolso pelo vendedor. Multipart opcional: `file` = comprovante da
 *  transferência — OBRIGATÓRIO no modo manual (o serviço recusa sem ele). */
const reembolsarCompra = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        const imagemId = req.file ? (await imageService_1.ImageService.createComprovante({ file: req.file, userId })).id : null;
        const e2e = typeof req.body?.e2e_id === 'string' ? req.body.e2e_id : null;
        res.json(await imageService_1.ImageService.descartarSeFalhar(imagemId, () => compraService_1.CompraService.refund(req.params.compraId, userId, imagemId, e2e)));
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
    // A sessão é conferida na abertura E de novo a cada ~50 s: sem isso o
    // stream aberto seguia recebendo os avisos da conta depois do logout, da
    // revogação da sessão ou da suspensão da usuária.
    const sessionToken = req.sessionToken;
    let batidas = 0;
    const heartbeat = setInterval(() => {
        try {
            res.write(': ping\n\n');
        }
        catch { /* connection already closed */ }
        if (++batidas % 2 === 0 && sessionToken) {
            sessionServiceSecure_1.SecureSessionService.validateStreamSession(sessionToken)
                .then((s) => { if (!s.valid)
                cleanup(); })
                .catch(() => { });
        }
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
    // `pix_configurado` é o que o checkout consulta: pagamento disponível via
    // Efí OU via modo manual (piloto) — no manual a cobrança é um BR Code
    // estático direto para a chave do vendedor/grupo, sem PSP, então a Efí não
    // é requisito. `pix_efi_configurado` segue reportando só a Efí.
    res.json({
        pix_configurado: pixManualService_1.PixManualService.isEnabled() || efiPixService_1.EfiPixService.isConfigured(),
        pix_efi_configurado: efiPixService_1.EfiPixService.isConfigured(),
    });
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
/** Moderador reverte uma revogação de sementes (revogada → aprovada), com motivo. */
const reactivateSementesAutorizacao = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        res.json(await sementesAutorizacaoService_1.SementesAutorizacaoService.reactivate(req.params.autorizacaoId, userId, req.body?.reason ?? ''));
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.reactivateSementesAutorizacao = reactivateSementesAutorizacao;
// ── Vendedor — fila de aprovação manual (Tier 0 do onboarding) ─────────────
/** Submete a solicitação de cadastro de vendedor com documentos anexados. */
const requestVendedorAutorizacao = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        const b = req.body ?? {};
        res.status(201).json(await vendedorAutorizacaoService_1.VendedorAutorizacaoService.request(userId, {
            documentos: Array.isArray(b.documentos) ? b.documentos : [],
            observacao: typeof b.observacao === 'string' ? b.observacao : null,
        }));
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.requestVendedorAutorizacao = requestVendedorAutorizacao;
/** Histórico de solicitações do próprio usuário. */
const listMinhasVendedorAutorizacoes = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        res.json(await vendedorAutorizacaoService_1.VendedorAutorizacaoService.list({ usuarioId: userId }));
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.listMinhasVendedorAutorizacoes = listMinhasVendedorAutorizacoes;
/** Checklist de tiers do vendedor — alimenta a tela "Quero vender". */
const getVendedorTierStatus = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        res.json(await vendedorAutorizacaoService_1.VendedorAutorizacaoService.tierStatus(userId));
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.getVendedorTierStatus = getVendedorTierStatus;
/** Fila de moderação (grant moderacao/gerenciar). `?status=pendente` = a revisar. */
const listVendedorAutorizacoes = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        const status = typeof req.query.status === 'string' ? req.query.status : null;
        res.json(await vendedorAutorizacaoService_1.VendedorAutorizacaoService.list({ status }));
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.listVendedorAutorizacoes = listVendedorAutorizacoes;
const approveVendedorAutorizacao = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        res.json(await vendedorAutorizacaoService_1.VendedorAutorizacaoService.approve(req.params.autorizacaoId, userId));
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.approveVendedorAutorizacao = approveVendedorAutorizacao;
const rejectVendedorAutorizacao = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        res.json(await vendedorAutorizacaoService_1.VendedorAutorizacaoService.reject(req.params.autorizacaoId, userId, req.body?.reason ?? ''));
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.rejectVendedorAutorizacao = rejectVendedorAutorizacao;
const revokeVendedorAutorizacao = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        res.json(await vendedorAutorizacaoService_1.VendedorAutorizacaoService.revoke(req.params.autorizacaoId, userId, req.body?.reason ?? ''));
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.revokeVendedorAutorizacao = revokeVendedorAutorizacao;
/** Moderador reverte uma revogação (revogada → aprovada), com motivo. */
const reactivateVendedorAutorizacao = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        res.json(await vendedorAutorizacaoService_1.VendedorAutorizacaoService.reactivate(req.params.autorizacaoId, userId, req.body?.reason ?? ''));
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.reactivateVendedorAutorizacao = reactivateVendedorAutorizacao;
// ── Grupo vendedor — autorização de venda do GRUPO (dono solicita, admin
// aprova). Mesmo ciclo da fila pessoal acima; as duas se compõem. ───────────
/** Dono do grupo solicita a autorização de venda do grupo. */
const requestGrupoVendedorAutorizacao = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        const observacao = typeof req.body?.observacao === 'string' ? req.body.observacao : null;
        res.status(201).json(await grupoVendedorAutorizacaoService_1.GrupoVendedorAutorizacaoService.request(req.params.grupoId, userId, observacao));
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.requestGrupoVendedorAutorizacao = requestGrupoVendedorAutorizacao;
/** Status corrente da autorização do grupo (membros veem; dono pode solicitar). */
const getGrupoVendedorAutorizacaoStatus = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        res.json(await grupoVendedorAutorizacaoService_1.GrupoVendedorAutorizacaoService.statusDoGrupo(req.params.grupoId, userId));
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.getGrupoVendedorAutorizacaoStatus = getGrupoVendedorAutorizacaoStatus;
/** Fila de moderação (grant moderacao/gerenciar). `?status=pendente` = a revisar. */
const listGrupoVendedorAutorizacoes = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        const status = typeof req.query.status === 'string' ? req.query.status : null;
        res.json(await grupoVendedorAutorizacaoService_1.GrupoVendedorAutorizacaoService.list({ status }));
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.listGrupoVendedorAutorizacoes = listGrupoVendedorAutorizacoes;
const approveGrupoVendedorAutorizacao = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        res.json(await grupoVendedorAutorizacaoService_1.GrupoVendedorAutorizacaoService.approve(req.params.autorizacaoId, userId));
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.approveGrupoVendedorAutorizacao = approveGrupoVendedorAutorizacao;
const rejectGrupoVendedorAutorizacao = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        res.json(await grupoVendedorAutorizacaoService_1.GrupoVendedorAutorizacaoService.reject(req.params.autorizacaoId, userId, req.body?.reason ?? ''));
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.rejectGrupoVendedorAutorizacao = rejectGrupoVendedorAutorizacao;
const revokeGrupoVendedorAutorizacao = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        res.json(await grupoVendedorAutorizacaoService_1.GrupoVendedorAutorizacaoService.revoke(req.params.autorizacaoId, userId, req.body?.reason ?? ''));
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.revokeGrupoVendedorAutorizacao = revokeGrupoVendedorAutorizacao;
/** Admin reverte uma revogação do grupo (revogada → aprovada), com motivo. */
const reactivateGrupoVendedorAutorizacao = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        res.json(await grupoVendedorAutorizacaoService_1.GrupoVendedorAutorizacaoService.reactivate(req.params.autorizacaoId, userId, req.body?.reason ?? ''));
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.reactivateGrupoVendedorAutorizacao = reactivateGrupoVendedorAutorizacao;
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
        res.json(await denunciaService_1.DenunciaService.review(req.params.denunciaId, userId, req.body?.status, req.body?.action_taken ?? null, req.body?.nota ?? null));
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.reviewDenuncia = reviewDenuncia;
//# sourceMappingURL=marketplace.controllers.js.map