import { Request, Response } from 'express';
import { ProdutoVendaService } from '../services/marketplace/produtoVendaService';
import { CompraService } from '../services/marketplace/compraService';
import { AvaliacaoService } from '../services/marketplace/avaliacaoService';
import { AvaliacaoVendedorService } from '../services/marketplace/avaliacaoVendedorService';
import { NotificacaoService } from '../services/marketplace/notificacaoService';
import { EfiPixService } from '../services/marketplace/efiPixService';
import { handleServiceError } from '../middleware/errorHandler';
import '../middleware/sessionAuth';

const requireAuth = (req: Request, res: Response): string | null => {
  if (!req.user) {
    res.status(401).json({ error: 'Usuário não autenticado' });
    return null;
  }
  return String(req.user.id);
};

// ── Produtos (listings) ─────────────────────────────────────────────────────

export const createProduto = async (req: Request, res: Response): Promise<void> => {
  try {
    const userId = requireAuth(req, res); if (!userId) return;
    const b = req.body ?? {};
    res.status(201).json(await ProdutoVendaService.create(userId, {
      titulo: b.titulo,
      descricao: b.descricao ?? null,
      preco: b.preco,
      unidade: b.unidade ?? null,
      quantidade_disponivel: b.quantidade_disponivel ?? null,
      especie_id: b.especie_id ?? null,
      variedade_id: b.variedade_id ?? null,
      imagem_ids: Array.isArray(b.imagem_ids) ? b.imagem_ids : null,
    }));
  } catch (e) { handleServiceError(e, res); }
};

export const listMeusProdutos = async (req: Request, res: Response): Promise<void> => {
  try {
    const userId = requireAuth(req, res); if (!userId) return;
    res.json(await ProdutoVendaService.listMine(userId));
  } catch (e) { handleServiceError(e, res); }
};

export const searchProdutos = async (req: Request, res: Response): Promise<void> => {
  try {
    if (!requireAuth(req, res)) return;
    const num = (v: unknown): number | null => (typeof v === 'string' && v.trim() !== '' && !Number.isNaN(Number(v)) ? Number(v) : null);
    res.json(await ProdutoVendaService.search({
      q: typeof req.query.q === 'string' ? req.query.q : null,
      especieId: typeof req.query.especie_id === 'string' ? req.query.especie_id : null,
      unidade: typeof req.query.unidade === 'string' ? req.query.unidade : null,
      precoMin: num(req.query.preco_min),
      precoMax: num(req.query.preco_max),
      ordenar: typeof req.query.ordenar === 'string' ? req.query.ordenar : null,
      page: num(req.query.page),
      pageSize: num(req.query.page_size),
    }));
  } catch (e) { handleServiceError(e, res); }
};

export const getProduto = async (req: Request, res: Response): Promise<void> => {
  try {
    if (!requireAuth(req, res)) return;
    res.json(await ProdutoVendaService.getById(req.params.produtoId));
  } catch (e) { handleServiceError(e, res); }
};

export const updateProduto = async (req: Request, res: Response): Promise<void> => {
  try {
    const userId = requireAuth(req, res); if (!userId) return;
    res.json(await ProdutoVendaService.update(req.params.produtoId, userId, req.body ?? {}));
  } catch (e) { handleServiceError(e, res); }
};

export const deleteProduto = async (req: Request, res: Response): Promise<void> => {
  try {
    const userId = requireAuth(req, res); if (!userId) return;
    res.json(await ProdutoVendaService.remove(req.params.produtoId, userId));
  } catch (e) { handleServiceError(e, res); }
};

// ── Imagens do produto (Phase 4) ────────────────────────────────────────────

export const addProdutoImagem = async (req: Request, res: Response): Promise<void> => {
  try {
    const userId = requireAuth(req, res); if (!userId) return;
    res.status(201).json(await ProdutoVendaService.addImagem(req.params.produtoId, userId, req.body?.imagem_id, req.body?.principal ?? false));
  } catch (e) { handleServiceError(e, res); }
};

export const removeProdutoImagem = async (req: Request, res: Response): Promise<void> => {
  try {
    const userId = requireAuth(req, res); if (!userId) return;
    res.json(await ProdutoVendaService.removeImagem(req.params.produtoId, userId, req.params.imagemId));
  } catch (e) { handleServiceError(e, res); }
};

export const setProdutoImagemPrincipal = async (req: Request, res: Response): Promise<void> => {
  try {
    const userId = requireAuth(req, res); if (!userId) return;
    res.json(await ProdutoVendaService.setImagemPrincipal(req.params.produtoId, userId, req.params.imagemId));
  } catch (e) { handleServiceError(e, res); }
};

// ── Compras (orders + PIX + workflow) ───────────────────────────────────────

export const createCompra = async (req: Request, res: Response): Promise<void> => {
  try {
    const userId = requireAuth(req, res); if (!userId) return;
    const b = req.body ?? {};
    res.status(201).json(await CompraService.create(userId, { produto_id: b.produto_id, quantidade: b.quantidade ?? null, endereco_id: b.endereco_id ?? null }));
  } catch (e) { handleServiceError(e, res); }
};

export const createCarrinho = async (req: Request, res: Response): Promise<void> => {
  try {
    const userId = requireAuth(req, res); if (!userId) return;
    res.status(201).json(await CompraService.createFromCart(userId, req.body?.itens ?? [], req.body?.endereco_id ?? null));
  } catch (e) { handleServiceError(e, res); }
};

export const getCompra = async (req: Request, res: Response): Promise<void> => {
  try {
    const userId = requireAuth(req, res); if (!userId) return;
    res.json(await CompraService.getById(req.params.compraId, userId));
  } catch (e) { handleServiceError(e, res); }
};

export const listMinhasCompras = async (req: Request, res: Response): Promise<void> => {
  try {
    const userId = requireAuth(req, res); if (!userId) return;
    res.json(await CompraService.listMine(userId));
  } catch (e) { handleServiceError(e, res); }
};

export const listMinhasVendas = async (req: Request, res: Response): Promise<void> => {
  try {
    const userId = requireAuth(req, res); if (!userId) return;
    res.json(await CompraService.listSales(userId));
  } catch (e) { handleServiceError(e, res); }
};

export const separarCompra = async (req: Request, res: Response): Promise<void> => {
  try {
    const userId = requireAuth(req, res); if (!userId) return;
    res.json(await CompraService.marcarSeparado(req.params.compraId, userId));
  } catch (e) { handleServiceError(e, res); }
};

export const conferirCompra = async (req: Request, res: Response): Promise<void> => {
  try {
    const userId = requireAuth(req, res); if (!userId) return;
    res.json(await CompraService.marcarConferido(req.params.compraId, userId));
  } catch (e) { handleServiceError(e, res); }
};

export const entregarCompra = async (req: Request, res: Response): Promise<void> => {
  try {
    const userId = requireAuth(req, res); if (!userId) return;
    res.json(await CompraService.marcarEntregue(req.params.compraId, userId));
  } catch (e) { handleServiceError(e, res); }
};

export const cancelarCompra = async (req: Request, res: Response): Promise<void> => {
  try {
    const userId = requireAuth(req, res); if (!userId) return;
    res.json(await CompraService.cancelar(req.params.compraId, userId));
  } catch (e) { handleServiceError(e, res); }
};

export const reembolsarCompra = async (req: Request, res: Response): Promise<void> => {
  try {
    const userId = requireAuth(req, res); if (!userId) return;
    res.json(await CompraService.refund(req.params.compraId, userId));
  } catch (e) { handleServiceError(e, res); }
};

// ── Avaliações (reviews) ────────────────────────────────────────────────────

export const listAvaliacoes = async (req: Request, res: Response): Promise<void> => {
  try {
    if (!requireAuth(req, res)) return;
    res.json(await AvaliacaoService.listForProduto(req.params.produtoId));
  } catch (e) { handleServiceError(e, res); }
};

export const avaliarProduto = async (req: Request, res: Response): Promise<void> => {
  try {
    const userId = requireAuth(req, res); if (!userId) return;
    res.json(await AvaliacaoService.rate(userId, { produto_id: req.params.produtoId, nota: req.body?.nota }));
  } catch (e) { handleServiceError(e, res); }
};

export const comentarAvaliacao = async (req: Request, res: Response): Promise<void> => {
  try {
    const userId = requireAuth(req, res); if (!userId) return;
    res.json(await AvaliacaoService.comment(userId, req.params.avaliacaoId, req.body?.comentario));
  } catch (e) { handleServiceError(e, res); }
};

// ── Avaliações de vendedor (Phase 2) ────────────────────────────────────────

export const getVendedorAvaliacao = async (req: Request, res: Response): Promise<void> => {
  try {
    if (!requireAuth(req, res)) return;
    res.json(await AvaliacaoVendedorService.getAggregate(req.params.vendedorId));
  } catch (e) { handleServiceError(e, res); }
};

export const avaliarVendedor = async (req: Request, res: Response): Promise<void> => {
  try {
    const userId = requireAuth(req, res); if (!userId) return;
    res.json(await AvaliacaoVendedorService.rate(userId, { vendedorId: req.params.vendedorId, nota: req.body?.nota }));
  } catch (e) { handleServiceError(e, res); }
};

// ── Não-entregue / disputa (Phase 8) ────────────────────────────────────────

export const reportarNaoEntregue = async (req: Request, res: Response): Promise<void> => {
  try {
    const userId = requireAuth(req, res); if (!userId) return;
    res.json(await CompraService.reportarNaoEntregue(req.params.compraId, req.params.itemId, userId, req.body?.note ?? null));
  } catch (e) { handleServiceError(e, res); }
};

// ── Notificações (Phase 11a) ────────────────────────────────────────────────

export const listNotificacoes = async (req: Request, res: Response): Promise<void> => {
  try {
    const userId = requireAuth(req, res); if (!userId) return;
    const limit = typeof req.query.limit === 'string' ? Number(req.query.limit) : undefined;
    const beforeRaw = typeof req.query.before === 'string' ? new Date(req.query.before) : null;
    const before = beforeRaw && !Number.isNaN(beforeRaw.getTime()) ? beforeRaw : null;
    res.json(await NotificacaoService.list(userId, {
      onlyUnread: req.query.only_unread === 'true',
      limit: Number.isFinite(limit) ? limit : undefined,
      before,
    }));
  } catch (e) { handleServiceError(e, res); }
};

export const countNotificacoes = async (req: Request, res: Response): Promise<void> => {
  try {
    const userId = requireAuth(req, res); if (!userId) return;
    res.json({ unread: await NotificacaoService.unreadCount(userId) });
  } catch (e) { handleServiceError(e, res); }
};

export const marcarNotificacaoLida = async (req: Request, res: Response): Promise<void> => {
  try {
    const userId = requireAuth(req, res); if (!userId) return;
    res.json(await NotificacaoService.markRead(req.params.notificacaoId, userId));
  } catch (e) { handleServiceError(e, res); }
};

export const marcarTodasNotificacoesLidas = async (req: Request, res: Response): Promise<void> => {
  try {
    const userId = requireAuth(req, res); if (!userId) return;
    res.json(await NotificacaoService.markAllRead(userId));
  } catch (e) { handleServiceError(e, res); }
};

// ── Pagamento (status + webhook) ────────────────────────────────────────────

export const getPagamentoStatus = async (_req: Request, res: Response): Promise<void> => {
  res.json({ pix_efi_configurado: EfiPixService.isConfigured() });
};

// Efí PIX webhook — no session auth (Efí calls it). Inbound is authorized by an
// optional shared secret (Phase 10) carried in the registered URL; the real
// guarantee is the per-txid read-back inside handleWebhook. Returns 200 so Efí
// stops retrying once accepted; 401 only when a configured secret mismatches.
export const efiPixWebhook = async (req: Request, res: Response): Promise<void> => {
  const provided =
    (req.headers['x-webhook-secret'] as string | undefined) ??
    (typeof req.query.secret === 'string' ? req.query.secret : undefined);
  if (!EfiPixService.isWebhookAuthorized(provided ?? null)) {
    res.status(401).json({ error: 'webhook não autorizado' });
    return;
  }
  try {
    const result = await CompraService.handleWebhook(req.body);
    res.status(200).json({ ok: true, ...result });
  } catch (e) {
    console.error('efiPixWebhook: erro ao processar', e);
    res.status(200).json({ ok: true, confirmados: 0 });
  }
};
