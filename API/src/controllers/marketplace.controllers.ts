import { Request, Response } from 'express';
import { ConsultaDadosService } from '../services/security/consultaDadosService';
import { ProdutoVendaService } from '../services/marketplace/produtoVendaService';
import { ProducaoDoAnuncioService } from '../services/atividade/producaoDoAnuncioService';
import { CompraService } from '../services/marketplace/compraService';
import { SecureSessionService } from '../services/auth/sessionServiceSecure';
import { CarrinhoService } from '../services/marketplace/carrinhoService';
import { AvaliacaoService } from '../services/marketplace/avaliacaoService';
import { AvaliacaoVendedorService } from '../services/marketplace/avaliacaoVendedorService';
import { NotificacaoService } from '../services/marketplace/notificacaoService';
import { RealtimeBus, RealtimePayload } from '../services/marketplace/realtimeBus';
import { ImageService } from '../services/content/imageService';
import { SementesAutorizacaoService } from '../services/marketplace/sementesAutorizacaoService';
import { VendedorAutorizacaoService } from '../services/marketplace/vendedorAutorizacaoService';
import { GrupoVendedorAutorizacaoService } from '../services/marketplace/grupoVendedorAutorizacaoService';
import { TesteFechadoService } from '../services/marketplace/testeFechadoService';
import { VendedorContatoService } from '../services/marketplace/vendedorContatoService';
import { GrupoSuspensaoService } from '../services/grupo/grupoSuspensaoService';
import { CnpjConsultaService } from '../services/fiscal/cnpjConsultaService';
import { TagProdutoService, chaveDaTag, MAX_POR_ANUNCIO } from '../services/marketplace/tagProdutoService';
import { compraPorGrupoAtiva, COMPRA_POR_GRUPO_DESLIGADA, recursosDoApp } from '../services/marketplace/recursos';
import { ResourceAuthService } from '../services/auth/resourceAuthService';
import { GrupoRepasseService } from '../services/marketplace/grupoRepasseService';
import { FreteService } from '../services/marketplace/freteService';
import { DenunciaService } from '../services/social/denunciaService';
import { handleServiceError } from '../middleware/errorHandler';
import { resolveGrupoContexto, resolveGrupoContextoEntregas } from '../middleware/grupoContexto';
import '../middleware/sessionAuth';

const UUID_DADOS = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const requireAuth = (req: Request, res: Response): string | null => {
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
const parseCompradorLocal = (req: Request): { localidade: string | null; uf: string | null; ibge_code: string | null } | null => {
  const str = (v: unknown): string | null => (typeof v === 'string' && v.trim() !== '' ? v.trim() : null);
  const ibge = str(req.query.loc_ibge)?.replace(/\D/g, '').slice(0, 10) || null;
  const cidade = str(req.query.loc_cidade);
  const uf = str(req.query.loc_uf)?.toUpperCase().slice(0, 2) || null;
  if (!ibge && !(cidade && uf)) return null;
  return { localidade: cidade, uf, ibge_code: ibge };
};

// ── Produtos (listings) ─────────────────────────────────────────────────────

export const createProduto = async (req: Request, res: Response): Promise<void> => {
  try {
    const userId = requireAuth(req, res); if (!userId) return;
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
    const grupoId = await resolveGrupoContexto(req, userId, 'produtos', 'gerenciar');
    // 2026-11-27: "criar a produção desta etiqueta". Tudo o que dá para
    // recusar é recusado ANTES de criar o anúncio: a etiqueta tem de ser uma
    // das do anúncio e, no grupo, quem anuncia precisa poder gerenciar a
    // produção (é um card novo na tela de Produção do grupo).
    const etiquetaProducao = typeof b.producao_da_etiqueta === 'string' && b.producao_da_etiqueta.trim() ? b.producao_da_etiqueta.trim() : null;
    if (etiquetaProducao) {
      const doAnuncio = TagProdutoService.normalizar(b.tags, MAX_POR_ANUNCIO).map(chaveDaTag);
      if (!doAnuncio.includes(chaveDaTag(etiquetaProducao))) {
        res.status(400).json({ error: 'A produção só pode levar o nome de uma etiqueta deste anúncio' });
        return;
      }
      await resolveGrupoContexto(req, userId, 'producao', 'gerenciar');
    }
    const criado = await ProdutoVendaService.create(userId, {
      titulo: b.titulo,
      // 2026-12-20: as etiquetas, a origem animal (D80) e o "do grupo" chegavam
      // no pedido e não eram repassadas: o anúncio nascia sem etiqueta (só
      // entrava ao editar depois) e sem o registro sanitário.
      tags: Array.isArray(b.tags) ? b.tags : undefined,
      origem_animal: b.origem_animal === true,
      registro_sanitario: typeof b.registro_sanitario === 'string' ? b.registro_sanitario : null,
      ...(typeof b.do_grupo === 'boolean' ? { do_grupo: b.do_grupo } : {}),
      descricao: b.descricao ?? null,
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
    }, grupoId);
    if (!etiquetaProducao) { res.status(201).json(criado); return; }
    // O anúncio já existe: se a produção falhar, ele fica (sem produção) e a
    // tela avisa — o vínculo pode ser feito depois pelo card.
    try {
      const r = await ProducaoDoAnuncioService.criarDaEtiqueta(userId, criado.id, etiquetaProducao, grupoId);
      res.status(201).json({ ...(await ProdutoVendaService.getById(criado.id)), producao_da_etiqueta: r });
    } catch (e) {
      console.error('[createProduto] produção da etiqueta falhou:', e);
      res.status(201).json({ ...criado, producao_da_etiqueta_erro: (e as { message?: string })?.message ?? 'Não foi possível criar a produção' });
    }
  } catch (e) { handleServiceError(e, res); }
};

export const listMeusProdutos = async (req: Request, res: Response): Promise<void> => {
  try {
    const userId = requireAuth(req, res); if (!userId) return;
    // Lens: grupo context lists the grupo's shelf (requires a `produtos` grant).
    const grupoId = await resolveGrupoContexto(req, userId, 'produtos', 'visualizar');
    res.json(await ProdutoVendaService.listMine(userId, grupoId));
  } catch (e) { handleServiceError(e, res); }
};

/** D65 (2026-10-16): anúncios da lente sem produção vinculada — a tela de
 *  Produção os lista com um "+ produção" que já nasce vinculado. Mesma lente
 *  e mesmo grant de leitura da tela de Produção (`producao / visualizar`). */
export const listProdutosProducao = async (req: Request, res: Response): Promise<void> => {
  try {
    const userId = requireAuth(req, res); if (!userId) return;
    const grupoId = await resolveGrupoContexto(req, userId, 'producao', 'visualizar');
    res.json(await ProducaoDoAnuncioService.listarAnuncios(userId, grupoId));
  } catch (e) { handleServiceError(e, res); }
};

export const searchProdutos = async (req: Request, res: Response): Promise<void> => {
  try {
    const userId = requireAuth(req, res); if (!userId) return;
    const num = (v: unknown): number | null => (typeof v === 'string' && v.trim() !== '' && !Number.isNaN(Number(v)) ? Number(v) : null);
    res.json(await ProdutoVendaService.search({
      q: typeof req.query.q === 'string' ? req.query.q : null,
      unidade: typeof req.query.unidade === 'string' ? req.query.unidade : null,
      precoMin: num(req.query.preco_min),
      precoMax: num(req.query.preco_max),
      ordenar: typeof req.query.ordenar === 'string' ? req.query.ordenar : null,
      page: num(req.query.page),
      pageSize: num(req.query.page_size),
      vendedorSlug: typeof req.query.vendedor_slug === 'string' ? req.query.vendedor_slug : null,
      grupoSlug: typeof req.query.grupo_slug === 'string' ? req.query.grupo_slug : null,
      etiqueta: typeof req.query.etiqueta === 'string' ? req.query.etiqueta.slice(0, 60) : null,
      grupoId: typeof req.query.grupo_id === 'string' ? req.query.grupo_id : null,
      // Surface this viewer's own rating per item so the Mercado card can
      // pre-fill the "Sua nota" stars (upsert obviousness — see service).
      forUserId: userId,
      comprador: parseCompradorLocal(req),
      comFederados: true,
    }));
  } catch (e) { handleServiceError(e, res); }
};

// Public storefront listing (no auth) — powers the logged-out product browse on
// the login screen. Same as searchProdutos but with no viewer, so no per-user
// "minha_nota" is attached. Buying still requires logging in (the buy action
// routes through the auth flow).
export const searchProdutosPublic = async (req: Request, res: Response): Promise<void> => {
  try {
    const num = (v: unknown): number | null => (typeof v === 'string' && v.trim() !== '' && !Number.isNaN(Number(v)) ? Number(v) : null);
    res.json(await ProdutoVendaService.search({
      q: typeof req.query.q === 'string' ? req.query.q : null,
      unidade: typeof req.query.unidade === 'string' ? req.query.unidade : null,
      precoMin: num(req.query.preco_min),
      precoMax: num(req.query.preco_max),
      ordenar: typeof req.query.ordenar === 'string' ? req.query.ordenar : null,
      page: num(req.query.page),
      pageSize: num(req.query.page_size),
      vendedorSlug: typeof req.query.vendedor_slug === 'string' ? req.query.vendedor_slug : null,
      grupoSlug: typeof req.query.grupo_slug === 'string' ? req.query.grupo_slug : null,
      etiqueta: typeof req.query.etiqueta === 'string' ? req.query.etiqueta.slice(0, 60) : null,
      comFederados: true,
      forUserId: null,
      comprador: parseCompradorLocal(req),
    }));
  } catch (e) { handleServiceError(e, res); }
};

export const getProduto = async (req: Request, res: Response): Promise<void> => {
  try {
    const userId = requireAuth(req, res); if (!userId) return;
    res.json(await ProdutoVendaService.getParaVisitante(req.params.produtoId, userId, parseCompradorLocal(req)));
  } catch (e) { handleServiceError(e, res); }
};

// GET /produtos/:produtoId — página pública do anúncio (/produto/:id deslogado):
// o mesmo resumo que a listagem pública já devolve por item (toSummary sem
// usuário: sem "minha nota", sem nada da pessoa que vê), mais o status de
// disponibilidade. Quem compartilha o anúncio manda o visitante para cá.
export const getProdutoPublico = async (req: Request, res: Response): Promise<void> => {
  try {
    res.json(await ProdutoVendaService.getParaVisitante(req.params.produtoId, null, parseCompradorLocal(req)));
  } catch (e) { handleServiceError(e, res); }
};

export const updateProduto = async (req: Request, res: Response): Promise<void> => {
  try {
    const userId = requireAuth(req, res); if (!userId) return;
    res.json(await ProdutoVendaService.update(req.params.produtoId, userId, req.body ?? {}));
  } catch (e) { handleServiceError(e, res); }
};

/** Lixeira de Meus/Nossos anúncios — mesma lente e mesmo grant de leitura de `listMeusProdutos`. */
export const listProdutosExcluidos = async (req: Request, res: Response): Promise<void> => {
  try {
    const userId = requireAuth(req, res); if (!userId) return;
    const grupoId = await resolveGrupoContexto(req, userId, 'produtos', 'visualizar');
    res.json(await ProdutoVendaService.listExcluidos(userId, grupoId));
  } catch (e) { handleServiceError(e, res); }
};

export const restaurarProduto = async (req: Request, res: Response): Promise<void> => {
  try {
    const userId = requireAuth(req, res); if (!userId) return;
    res.json(await ProdutoVendaService.restaurar(req.params.produtoId, userId));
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

/** Recursos ligados neste servidor (público): o app esconde o que está desligado. */
export const getRecursos = (_req: Request, res: Response): void => {
  res.json(recursosDoApp());
};

export const createCarrinho = async (req: Request, res: Response): Promise<void> => {
  try {
    const userId = requireAuth(req, res); if (!userId) return;
    res.status(201).json(await CompraService.createFromCart(
      userId,
      req.body?.itens ?? [],
      req.body?.endereco_id ?? null,
      Array.isArray(req.body?.fretes) ? req.body.fretes : [],
      // Compra em nome do grupo: id do BODY (ato explícito) — o serviço
      // confere o grant compras/gerenciar, o CNPJ e o endereço do grupo.
      typeof req.body?.grupo_comprador_id === 'string' ? req.body.grupo_comprador_id : null,
    ));
  } catch (e) { handleServiceError(e, res); }
};

/**
 * Avaliação de entrega do carrinho: por grupo de venda, os métodos possíveis
 * (local × correios com cotação) e os itens SEM opção de entrega para o
 * endereço — o frontend abre o modal de aviso e os remove do carrinho.
 */
export const avaliarFrete = async (req: Request, res: Response): Promise<void> => {
  try {
    const userId = requireAuth(req, res); if (!userId) return;
    // Compra em nome do grupo desligada (2026-11-28): nem cotação.
    if (typeof req.body?.grupo_comprador_id === 'string' && !compraPorGrupoAtiva()) {
      res.status(403).json({ error: COMPRA_POR_GRUPO_DESLIGADA });
      return;
    }
    res.json(await FreteService.avaliar(
      userId, req.body?.itens ?? [], req.body?.endereco_id,
      typeof req.body?.grupo_comprador_id === 'string' ? req.body.grupo_comprador_id : null,
    ));
  } catch (e) { handleServiceError(e, res); }
};

/** O front usa isto para escrever o prazo do aceite automático de devoluções
 *  nas telas. `manual` fica em true para compatibilidade: o Pix manual (direto
 *  para a chave do vendedor, baixa pelo vendedor) é o único modo. */
export const getPagamentoModo = async (_req: Request, res: Response): Promise<void> => {
  const dias = Number(process.env.MARKETPLACE_DEVOLUCAO_AUTO_ACEITE_DIAS ?? 3);
  res.json({
    manual: true,
    configurado: true,
    devolucao_auto_aceite_dias: Number.isFinite(dias) && dias > 0 ? dias : null,
  });
};

// ── Arrependimento (CDC art. 49) ────────────────────────────────────────────

/** Comprador desiste dentro da janela (7 dias do recebimento; perecíveis não têm). */
export const solicitarDevolucao = async (req: Request, res: Response): Promise<void> => {
  try {
    const userId = requireAuth(req, res); if (!userId) return;
    res.json(await CompraService.solicitarDevolucao(
      req.params.compraId, userId, typeof req.body?.motivo === 'string' ? req.body.motivo : null,
      Array.isArray(req.body?.itens) ? req.body.itens : null,
    ));
  } catch (e) { handleServiceError(e, res); }
};

/** Vendedor aceita → reembolso integral (produtos + frete). */
export const aceitarDevolucao = async (req: Request, res: Response): Promise<void> => {
  try {
    const userId = requireAuth(req, res); if (!userId) return;
    // Multipart opcional: `file` = comprovante da transferência (obrigatório no modo manual).
    const imagemId = req.file ? (await ImageService.createComprovante({ file: req.file, userId })).id : null;
    res.json(await ImageService.descartarSeFalhar(imagemId, () => CompraService.aceitarDevolucao(req.params.compraId, userId, imagemId)));
  } catch (e) { handleServiceError(e, res); }
};


// ── Persistent shopping cart (distinct from `createCarrinho`, which is the
// checkout-from-cart bulk-order endpoint). These four operate on
// `carrinho_item` so the cart survives reloads / re-logins.
export const getCarrinho = async (req: Request, res: Response): Promise<void> => {
  try {
    const userId = requireAuth(req, res); if (!userId) return;
    res.json(await CarrinhoService.get(userId));
  } catch (e) { handleServiceError(e, res); }
};

export const setCarrinhoItem = async (req: Request, res: Response): Promise<void> => {
  try {
    const userId = requireAuth(req, res); if (!userId) return;
    res.json(await CarrinhoService.setItem(userId, req.params.produtoId, req.body?.quantidade));
  } catch (e) { handleServiceError(e, res); }
};

export const removeCarrinhoItem = async (req: Request, res: Response): Promise<void> => {
  try {
    const userId = requireAuth(req, res); if (!userId) return;
    res.json(await CarrinhoService.removeItem(userId, req.params.produtoId));
  } catch (e) { handleServiceError(e, res); }
};

export const clearCarrinho = async (req: Request, res: Response): Promise<void> => {
  try {
    const userId = requireAuth(req, res); if (!userId) return;
    res.json(await CarrinhoService.clear(userId));
  } catch (e) { handleServiceError(e, res); }
};

export const getCompra = async (req: Request, res: Response): Promise<void> => {
  try {
    const userId = requireAuth(req, res); if (!userId) return;
    res.json(await CompraService.getById(req.params.compraId, userId));
  } catch (e) { handleServiceError(e, res); }
};

/** `?desde=` (instante ISO) e `?incluir=` (uuid) das listas de pedidos. Valor inválido = sem recorte. */
function parseRecortePedidos(req: Request): { desde: Date; incluir: string | null } | null {
  const bruto = typeof req.query.desde === 'string' ? req.query.desde : null;
  if (!bruto) return null;
  const desde = new Date(bruto);
  if (Number.isNaN(desde.getTime())) return null;
  const inc = typeof req.query.incluir === 'string' ? req.query.incluir : '';
  const incluir = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(inc) ? inc : null;
  return { desde, incluir };
}

export const listMinhasCompras = async (req: Request, res: Response): Promise<void> => {
  try {
    const userId = requireAuth(req, res); if (!userId) return;
    // Sob a lente: "Compras do grupo" (compras em nome do grupo; exige
    // compras/visualizar). Fora dela: só as compras pessoais — nunca união.
    const grupoId = await resolveGrupoContexto(req, userId, 'compras', 'visualizar');
    // `?desde=<instante ISO>` (2026-11-13): só os pedidos do período, mais os
    // ainda em andamento e o `?incluir=<id>` de um aviso. Sem `desde`, a lista
    // inteira, como sempre foi.
    const recorte = parseRecortePedidos(req);
    res.json(recorte
      ? await CompraService.listMineRecorte(userId, grupoId, recorte.desde, recorte.incluir)
      : await CompraService.listMine(userId, grupoId));
  } catch (e) { handleServiceError(e, res); }
};

export const listMinhasVendas = async (req: Request, res: Response): Promise<void> => {
  try {
    const userId = requireAuth(req, res); if (!userId) return;
    // Lens: grupo context lists sales of the grupo's listings only.
    const grupoId = await resolveGrupoContexto(req, userId, 'produtos', 'visualizar');
    const recorte = parseRecortePedidos(req);
    res.json(recorte
      ? await CompraService.listSales(userId, grupoId, recorte)
      : await CompraService.listSales(userId, grupoId));
  } catch (e) { handleServiceError(e, res); }
};

/** GET /auth/compras/vendas/pendencias-grupos — o que a pessoa tem para colher em cada grupo (aviso de Minhas Vendas). */
export const listPendenciasColheitaGrupos = async (req: Request, res: Response): Promise<void> => {
  try {
    const userId = requireAuth(req, res); if (!userId) return;
    res.json(await CompraService.pendenciasColheitaPorGrupo(userId));
  } catch (e) { handleServiceError(e, res); }
};

/** `?metodo=` narrows both entrega lists to one frete_metodo; absent = all. */
function parseFreteMetodo(req: Request): 'local' | 'correios' | 'retirada' | null {
  const raw = typeof req.query.metodo === 'string' ? req.query.metodo : null;
  return raw === 'local' || raw === 'correios' || raw === 'retirada' ? raw : null;
}

// A fila de hand-off da aba Entregas. No contexto de grupo basta poder
// entregar QUALQUER um dos métodos (o checkout por pedido re-checa o grant do
// método daquele pedido); contexto pessoal lista as próprias vendas.
export const listEntregas = async (req: Request, res: Response): Promise<void> => {
  try {
    const userId = requireAuth(req, res); if (!userId) return;
    const grupoId = await resolveGrupoContextoEntregas(req, userId, 'entregar');
    res.json(await CompraService.listEntregas(userId, grupoId, parseFreteMetodo(req)));
  } catch (e) { handleServiceError(e, res); }
};

// Histórico de entregas (quem entregou o quê + totais por entregador) — no
// grupo exige `gerenciar` em algum dos métodos de entrega.
export const listEntregasHistorico = async (req: Request, res: Response): Promise<void> => {
  try {
    const userId = requireAuth(req, res); if (!userId) return;
    const grupoId = await resolveGrupoContextoEntregas(req, userId, 'gerenciar');
    res.json(await CompraService.historicoEntregas(userId, grupoId, parseFreteMetodo(req), parseRecortePedidos(req)?.desde ?? null));
  } catch (e) { handleServiceError(e, res); }
};

// ── Lens approval flow (grupo `produtos / aprovar`) ─────────────────────────

/**
 * READING the queue only needs `produtos / visualizar` — stamping it still
 * needs `aprovar` (see aprovarProduto below). The queue is the grupo's own
 * shelf awaiting a decision; anyone trusted to see the shelf can see what is
 * waiting on it, which is what makes "someone should approve this" visible to
 * the group at all. Separation of duties is enforced on the ACTION, not on
 * the view of it.
 */
export const listProdutosPendentesAprovacao = async (req: Request, res: Response): Promise<void> => {
  try {
    const userId = requireAuth(req, res); if (!userId) return;
    const grupoId = await resolveGrupoContexto(req, userId, 'produtos', 'visualizar');
    if (!grupoId) { res.status(400).json({ error: 'A fila de aprovação só existe no contexto de um grupo' }); return; }
    res.json(await ProdutoVendaService.listPendentesAprovacao(userId, grupoId));
  } catch (e) { handleServiceError(e, res); }
};

export const aprovarProduto = async (req: Request, res: Response): Promise<void> => {
  try {
    const userId = requireAuth(req, res); if (!userId) return;
    const grupoId = await resolveGrupoContexto(req, userId, 'produtos', 'aprovar');
    if (!grupoId) { res.status(400).json({ error: 'Aprovação só existe no contexto de um grupo' }); return; }
    res.json(await ProdutoVendaService.aprovar(userId, grupoId, req.params.produtoId));
  } catch (e) { handleServiceError(e, res); }
};

/**
 * The rejecting half of the queue. Same `produtos / aprovar` grant as approving
 * — turning an anúncio down is the same responsibility as waving it through.
 */
export const reprovarProduto = async (req: Request, res: Response): Promise<void> => {
  try {
    const userId = requireAuth(req, res); if (!userId) return;
    const grupoId = await resolveGrupoContexto(req, userId, 'produtos', 'aprovar');
    if (!grupoId) { res.status(400).json({ error: 'Reprovação só existe no contexto de um grupo' }); return; }
    const motivo = typeof req.body?.motivo === 'string' ? req.body.motivo : null;
    res.json(await ProdutoVendaService.reprovar(userId, grupoId, req.params.produtoId, motivo));
  } catch (e) { handleServiceError(e, res); }
};

/** History log of a listing: created / edited / approved, with who and when. */
export const getProdutoHistorico = async (req: Request, res: Response): Promise<void> => {
  try {
    const userId = requireAuth(req, res); if (!userId) return;
    // The lens header (when present + authorized for `produtos`) unlocks the
    // history of the grupo's listings for members; owners always pass.
    const grupoId = await resolveGrupoContexto(req, userId, 'produtos', 'visualizar');
    res.json(await ProdutoVendaService.historico(userId, req.params.produtoId, grupoId));
  } catch (e) { handleServiceError(e, res); }
};

/** D42: trilha do "de quem é" de um anúncio do grupo (pessoa, origem, quem, quando). */
export const getProdutoResponsavelHistorico = async (req: Request, res: Response): Promise<void> => {
  try {
    const userId = requireAuth(req, res); if (!userId) return;
    const grupoId = await resolveGrupoContexto(req, userId, 'produtos', 'visualizar');
    res.json(await ProdutoVendaService.responsavelHistorico(userId, req.params.produtoId, grupoId));
  } catch (e) { handleServiceError(e, res); }
};

// 2026-10-23: "De quem é" do anúncio pelo card de Produção — não volta à fila.
/** PUT /auth/produtos/:produtoId/tags — substitui as etiquetas do anúncio (quem gerencia o anúncio). */
export const setProdutoTags = async (req: Request, res: Response): Promise<void> => {
  try {
    const userId = requireAuth(req, res); if (!userId) return;
    res.json({ tags: await ProdutoVendaService.setTags(req.params.produtoId, userId, req.body?.tags) });
  } catch (e) { handleServiceError(e, res); }
};

/** PUT /auth/moderacao/produtos/:produtoId/tags — a moderação da plataforma corrige as etiquetas de qualquer anúncio (grant na rota). */
export const setProdutoTagsModeracao = async (req: Request, res: Response): Promise<void> => {
  try {
    const userId = requireAuth(req, res); if (!userId) return;
    res.json({ tags: await TagProdutoService.definirPelaModeracao(req.params.produtoId, req.body?.tags, userId) });
  } catch (e) { handleServiceError(e, res); }
};

/** POST /auth/moderacao/produtos/:produtoId/devolver — desfaz a retirada: a dona volta a poder religar o anúncio. */
export const devolverProdutoModeracao = async (req: Request, res: Response): Promise<void> => {
  try {
    const userId = requireAuth(req, res); if (!userId) return;
    res.json(await ProdutoVendaService.devolverPelaModeracao(req.params.produtoId, userId, req.body?.motivo ?? null));
  } catch (e) { handleServiceError(e, res); }
};

/** GET /auth/tags/sugestoes — as etiquetas mais usadas na feira inteira, para quem cadastra tocar e colocar. */
export const listTagSugestoes = async (req: Request, res: Response): Promise<void> => {
  try {
    const userId = requireAuth(req, res); if (!userId) return;
    res.json(await TagProdutoService.sugestoes());
  } catch (e) { handleServiceError(e, res); }
};

/** PUT /auth/produtos-artesanais/:id/tags — etiquetas do PRODUTO (card de Produção/Finanças). */
export const setProdutoArtesanalTags = async (req: Request, res: Response): Promise<void> => {
  try {
    const userId = requireAuth(req, res); if (!userId) return;
    const id = req.params.produtoArtesanalId;
    await ResourceAuthService.assertCanManage(userId, 'produto_artesanal', id);
    res.json({ tags: await TagProdutoService.definirDoProduto(id, req.body?.tags, userId) });
  } catch (e) { handleServiceError(e, res); }
};

/** GET /auth/tags — as etiquetas do dono da lente (grupo com o header; senão a pessoa), com contagem. */
export const listProdutoTags = async (req: Request, res: Response): Promise<void> => {
  try {
    const userId = requireAuth(req, res); if (!userId) return;
    const grupoId = await resolveGrupoContexto(req, userId, 'produtos', 'visualizar');
    res.json(await TagProdutoService.listar(grupoId ? { grupoId } : { usuarioId: userId }));
  } catch (e) { handleServiceError(e, res); }
};

export const setProdutoResponsavel = async (req: Request, res: Response): Promise<void> => {
  try {
    const userId = requireAuth(req, res); if (!userId) return;
    res.json(await ProdutoVendaService.setResponsavel(req.params.produtoId, userId, req.body));
  } catch (e) { handleServiceError(e, res); }
};

export const separarCompra = async (req: Request, res: Response): Promise<void> => {
  try {
    const userId = requireAuth(req, res); if (!userId) return;
    res.json(await CompraService.marcarSeparado(req.params.compraId, userId));
  } catch (e) { handleServiceError(e, res); }
};

/**
 * Comprador anexa o comprovante do Pix ao pedido (modo PAGAMENTO_MANUAL).
 * A imagem já subiu por POST /imagens; aqui só entra o vínculo. Autorização
 * (comprador, upload próprio, pedido pending) fica no service.
 */
export const anexarComprovanteCompra = async (req: Request, res: Response): Promise<void> => {
  try {
    const userId = requireAuth(req, res); if (!userId) return;
    res.json(await CompraService.anexarComprovante(req.params.compraId, userId, req.body.imagem_id, req.body.e2e_id ?? null));
  } catch (e) { handleServiceError(e, res); }
};

/** Vendedor marca um comprovante do comprador como "não confere" (D37). */
export const recusarComprovanteCompra = async (req: Request, res: Response): Promise<void> => {
  try {
    const userId = requireAuth(req, res); if (!userId) return;
    res.json(await CompraService.recusarComprovantePix(
      req.params.compraId, req.params.comprovanteId, userId, req.body.motivo, req.body?.nota ?? null,
      // D56: a recusa pode também denunciar o comprador e/ou bloqueá-lo (que
      // cancela os pedidos pendentes do par e implica a denúncia).
      { denunciar: req.body?.denunciar === true, bloquear: req.body?.bloquear === true },
    ));
  } catch (e) { handleServiceError(e, res); }
};

/**
 * Upload + vínculo do comprovante numa chamada só (multipart). Aceita imagem
 * OU PDF (uploadComprovante nas rotas); o arquivo vira uma linha de `imagem`
 * na pasta 'comprovantes' e o vínculo passa pelo mesmo anexarComprovante.
 */
export const enviarComprovanteCompra = async (req: Request, res: Response): Promise<void> => {
  try {
    const userId = requireAuth(req, res); if (!userId) return;
    if (!req.file) { res.status(400).json({ error: 'Nenhum arquivo foi enviado' }); return; }
    const imagem = await ImageService.createComprovante({ file: req.file, userId });
    res.json(await ImageService.descartarSeFalhar(imagem.id, () => CompraService.anexarComprovante(req.params.compraId, userId, imagem.id, req.body?.e2e_id ?? null)));
  } catch (e) { handleServiceError(e, res); }
};

/**
 * Serve o ARQUIVO de um comprovante (imagem ou PDF) pelo proxy autenticado —
 * o objeto no bucket é privado e não tem URL pública. Autorização (comprador
 * ou seller party) e o vínculo comprovante↔compra ficam no service; aqui é
 * só streaming com os headers certos. Cache privado: o navegador pode reusar,
 * nenhum intermediário pode guardar.
 */
export const baixarComprovanteCompra = async (req: Request, res: Response): Promise<void> => {
  try {
    const userId = requireAuth(req, res); if (!userId) return;
    const arquivo = await CompraService.getComprovanteArquivo(req.params.compraId, req.params.imagemId, userId);
    res.setHeader('Content-Type', arquivo.contentType);
    if (arquivo.contentLength) res.setHeader('Content-Length', String(arquivo.contentLength));
    res.setHeader('Content-Disposition', `${arquivo.isPdf ? 'attachment' : 'inline'}; filename="comprovante${arquivo.isPdf ? '.pdf' : ''}"`);
    res.setHeader('Cache-Control', 'private, max-age=300');
    if (arquivo.buffer) { res.end(arquivo.buffer); return; }
    arquivo.body!.on('error', (err: Error) => {
      console.error('[baixarComprovanteCompra] stream error:', err.message);
      if (!res.headersSent) res.status(502).json({ error: 'Falha ao ler o comprovante do armazenamento' });
      else res.destroy(err);
    });
    arquivo.body!.pipe(res);
  } catch (e) { handleServiceError(e, res); }
};

/**
 * PNG do QR da cobrança, arquivado no bucket privado na criação do pedido
 * (auditoria: o QR exatamente como o comprador viu). Mesma autorização do
 * comprovante (comprador ou seller party), no service. Cache privado.
 */
export const baixarQrCodeCompra = async (req: Request, res: Response): Promise<void> => {
  try {
    const userId = requireAuth(req, res); if (!userId) return;
    const arquivo = await CompraService.getQrCodeArquivo(req.params.compraId, userId);
    res.setHeader('Content-Type', arquivo.contentType);
    if (arquivo.contentLength) res.setHeader('Content-Length', String(arquivo.contentLength));
    res.setHeader('Content-Disposition', 'inline; filename="qrcode-pix.png"');
    res.setHeader('Cache-Control', 'private, max-age=300');
    arquivo.body.on('error', (err: Error) => {
      console.error('[baixarQrCodeCompra] stream error:', err.message);
      if (!res.headersSent) res.status(502).json({ error: 'Falha ao ler o QR Code do armazenamento' });
      else res.destroy(err);
    });
    arquivo.body.pipe(res);
  } catch (e) { handleServiceError(e, res); }
};

// ── Repasse grupo→produtor (rateio do Pix manual) ───────────────────────────
// Autorização inteira no service: financeiro/visualizar|gerenciar no grupo
// para o lado do admin; só o produtor favorecido confirma.

/**
 * `desde`/`ate` são epoch em MILISSEGUNDOS — os limites exatos que os
 * seletores de data da tela produzem. Mandar o instante pronto evita ter de
 * adivinhar fuso no servidor para decidir onde começa o dia.
 */
const instante = (v: unknown): Date | null => {
  const n = Number(v);
  return Number.isFinite(n) && n > 0 ? new Date(n) : null;
};

export const getGrupoRepassePendencias = async (req: Request, res: Response): Promise<void> => {
  try {
    const userId = requireAuth(req, res); if (!userId) return;
    res.json(await GrupoRepasseService.pendencias(req.params.grupoId, userId, {
      desde: instante(req.query.desde),
      ate: instante(req.query.ate),
    }));
  } catch (e) { handleServiceError(e, res); }
};

/** D42: resumo por favorecido (pessoa/conta) — vendido, quinhão, repassado, pendente. */
export const getGrupoRepassesPorPessoa = async (req: Request, res: Response): Promise<void> => {
  try {
    const userId = requireAuth(req, res); if (!userId) return;
    res.json(await GrupoRepasseService.porPessoa(req.params.grupoId, userId, {
      desde: instante(req.query.desde),
      ate: instante(req.query.ate),
    }));
  } catch (e) { handleServiceError(e, res); }
};

/** Atraso do grupo (quinhão liberado há mais de um mês sem repasse) — faixa da tela. */
export const getGrupoRepasseAtraso = async (req: Request, res: Response): Promise<void> => {
  try {
    const userId = requireAuth(req, res); if (!userId) return;
    res.json(await GrupoRepasseService.atraso(req.params.grupoId, userId));
  } catch (e) { handleServiceError(e, res); }
};

/** D53: a política de repasse do grupo (o "i" da tela) — dia, tolerância, responsáveis, avisos. */
export const getGrupoRepassePolitica = async (req: Request, res: Response): Promise<void> => {
  try {
    const userId = requireAuth(req, res); if (!userId) return;
    res.json(await GrupoRepasseService.politica(req.params.grupoId, userId));
  } catch (e) { handleServiceError(e, res); }
};

/** Moderação: grupos com repasse atrasado (grant moderacao/gerenciar na rota). */
export const listRepassesAtrasadosModeracao = async (_req: Request, res: Response): Promise<void> => {
  try {
    res.json(await GrupoRepasseService.listarAtrasos());
  } catch (e) { handleServiceError(e, res); }
};

export const listGrupoRepasses = async (req: Request, res: Response): Promise<void> => {
  try {
    const userId = requireAuth(req, res); if (!userId) return;
    res.json(await GrupoRepasseService.listar(req.params.grupoId, userId));
  } catch (e) { handleServiceError(e, res); }
};

export const pagarGrupoRepasse = async (req: Request, res: Response): Promise<void> => {
  try {
    const userId = requireAuth(req, res); if (!userId) return;
    // `papel` decide de onde sai o valor (quinhão do split × frete da entrega),
    // então qualquer coisa que não seja 'entrega' cai no produtor.
    res.json(await GrupoRepasseService.pagar(req.params.grupoId, userId, {
      ...(req.body ?? {}),
      papel: req.body?.papel === 'entrega' ? 'entrega' : 'produtor',
    }));
  } catch (e) { handleServiceError(e, res); }
};

/** Upload + anexo do comprovante do lote numa chamada só (multipart). */
export const enviarComprovanteRepasse = async (req: Request, res: Response): Promise<void> => {
  try {
    const userId = requireAuth(req, res); if (!userId) return;
    if (!req.file) { res.status(400).json({ error: 'Nenhum arquivo foi enviado' }); return; }
    const imagem = await ImageService.createComprovante({ file: req.file, userId });
    res.json(await ImageService.descartarSeFalhar(imagem.id, () => GrupoRepasseService.anexarComprovante(req.params.loteId, userId, imagem.id)));
  } catch (e) { handleServiceError(e, res); }
};

export const confirmarGrupoRepasse = async (req: Request, res: Response): Promise<void> => {
  try {
    const userId = requireAuth(req, res); if (!userId) return;
    res.json(await GrupoRepasseService.confirmar(req.params.loteId, userId));
  } catch (e) { handleServiceError(e, res); }
};

/** "Não recebi": produtor contesta um lote sem comprovante próprio (antes de confirmar). */
export const contestarGrupoRepasse = async (req: Request, res: Response): Promise<void> => {
  try {
    const userId = requireAuth(req, res); if (!userId) return;
    res.json(await GrupoRepasseService.contestar(req.params.loteId, userId, req.body?.motivo));
  } catch (e) { handleServiceError(e, res); }
};

/** Produtor marca um comprovante do lote como inválido (antes de confirmar). */
export const rejeitarComprovanteRepasse = async (req: Request, res: Response): Promise<void> => {
  try {
    const userId = requireAuth(req, res); if (!userId) return;
    res.json(await GrupoRepasseService.rejeitarComprovante(
      req.params.loteId, req.params.comprovanteId, userId, req.body?.motivo,
    ));
  } catch (e) { handleServiceError(e, res); }
};

export const meusRepasses = async (req: Request, res: Response): Promise<void> => {
  try {
    const userId = requireAuth(req, res); if (!userId) return;
    // Escopo pela lente: os lotes listados são os do grupo do contexto ativo.
    // Sem contexto (lente pessoal) o service devolve [] — repasses não
    // existem fora da lente de grupo. O header basta como escopo: a query é
    // sempre produtor_id = userId, então só se vê o que é SEU naquele grupo.
    const raw = req.headers['x-grupo-contexto'];
    const grupoId = typeof raw === 'string' && raw.trim() ? raw.trim() : null;
    res.json(await GrupoRepasseService.meus(userId, grupoId));
  } catch (e) { handleServiceError(e, res); }
};

export const baixarComprovanteRepasse = async (req: Request, res: Response): Promise<void> => {
  try {
    const userId = requireAuth(req, res); if (!userId) return;
    const arquivo = await GrupoRepasseService.comprovanteArquivo(req.params.loteId, req.params.imagemId, userId);
    res.setHeader('Content-Type', arquivo.contentType);
    if (arquivo.contentLength) res.setHeader('Content-Length', String(arquivo.contentLength));
    res.setHeader('Content-Disposition', `${arquivo.isPdf ? 'attachment' : 'inline'}; filename="comprovante${arquivo.isPdf ? '.pdf' : ''}"`);
    res.setHeader('Cache-Control', 'private, max-age=300');
    if (arquivo.buffer) { res.end(arquivo.buffer); return; }
    arquivo.body!.on('error', (err: Error) => {
      console.error('[baixarComprovanteRepasse] stream error:', err.message);
      if (!res.headersSent) res.status(502).json({ error: 'Falha ao ler o comprovante do armazenamento' });
      else res.destroy(err);
    });
    arquivo.body!.pipe(res);
  } catch (e) { handleServiceError(e, res); }
};

/** PNG do QR do lote de repasse, arquivado no ato do pagamento (auditoria).
 *  Produtor favorecido ou financeiro/visualizar no grupo — checado no service. */
export const baixarQrCodeRepasse = async (req: Request, res: Response): Promise<void> => {
  try {
    const userId = requireAuth(req, res); if (!userId) return;
    const arquivo = await GrupoRepasseService.qrCodeArquivo(req.params.loteId, userId);
    res.setHeader('Content-Type', arquivo.contentType);
    if (arquivo.contentLength) res.setHeader('Content-Length', String(arquivo.contentLength));
    res.setHeader('Content-Disposition', 'inline; filename="qrcode-repasse.png"');
    res.setHeader('Cache-Control', 'private, max-age=300');
    arquivo.body.on('error', (err: Error) => {
      console.error('[baixarQrCodeRepasse] stream error:', err.message);
      if (!res.headersSent) res.status(502).json({ error: 'Falha ao ler o QR Code do armazenamento' });
      else res.destroy(err);
    });
    arquivo.body.pipe(res);
  } catch (e) { handleServiceError(e, res); }
};

/**
 * Baixa manual do Pix (modo PAGAMENTO_MANUAL): o vendedor conferiu o
 * comprovante — anexado ao pedido ou recebido por fora (WhatsApp) — e
 * confirma o recebimento. Autorização (seller party) e gate do modo ficam
 * no service.
 */
export const confirmarPagamentoCompra = async (req: Request, res: Response): Promise<void> => {
  try {
    const userId = requireAuth(req, res); if (!userId) return;
    res.json(await CompraService.confirmarPagamento(req.params.compraId, userId));
  } catch (e) { handleServiceError(e, res); }
};

// D123: "Já paguei" — pede a conferência no banco agora (só faz algo em
// pedido cuja cobrança está no banco do grupo; nos demais devolve o pedido).
export const conferirPixCompra = async (req: Request, res: Response): Promise<void> => {
  try {
    const userId = requireAuth(req, res); if (!userId) return;
    res.json(await CompraService.conferirPixDoPedido(req.params.compraId, userId));
  } catch (e) { handleServiceError(e, res); }
};

export const conferirCompra = async (req: Request, res: Response): Promise<void> => {
  try {
    const userId = requireAuth(req, res); if (!userId) return;
    // Foto opcional da conferência (estado da mercadoria antes da entrega) —
    // formato e posse da imagem validados no service.
    const imagemId = typeof req.body?.imagem_id === 'string' ? req.body.imagem_id : null;
    res.json(await CompraService.marcarConferido(req.params.compraId, userId, imagemId));
  } catch (e) { handleServiceError(e, res); }
};

export const entregarCompra = async (req: Request, res: Response): Promise<void> => {
  try {
    const userId = requireAuth(req, res); if (!userId) return;
    // Código de rastreio e custo pago nos Correios, opcionais (método
    // correios) — validação no service.
    const rastreio = typeof req.body?.rastreio === 'string' ? req.body.rastreio : null;
    const custoFrete = typeof req.body?.frete_custo_real === 'number' ? req.body.frete_custo_real : null;
    // Venda de grupo pelos Correios: quem pagou a postagem ('membro' | 'grupo').
    const custoPagoPor = typeof req.body?.frete_custo_pago_por === 'string' ? req.body.frete_custo_pago_por : null;
    res.json(await CompraService.marcarEntregue(req.params.compraId, userId, rastreio, custoFrete, custoPagoPor));
  } catch (e) { handleServiceError(e, res); }
};

/** Quem foi entregar não conseguiu: registra a tentativa e o motivo (o pedido segue aguardando entrega). */
export const registrarEntregaNaoRealizada = async (req: Request, res: Response): Promise<void> => {
  try {
    const userId = requireAuth(req, res); if (!userId) return;
    res.json(await CompraService.registrarEntregaNaoRealizada(req.params.compraId, userId, req.body.motivo, req.body?.nota ?? null));
  } catch (e) { handleServiceError(e, res); }
};

/** Quem vende recebeu de volta o produto de uma devolução: foto, estado e observação (anotação na história do pedido). */
export const registrarDevolucaoRecebida = async (req: Request, res: Response): Promise<void> => {
  try {
    const userId = requireAuth(req, res); if (!userId) return;
    res.json(await CompraService.registrarDevolucaoRecebida(req.params.compraId, userId, req.body.imagem_id, req.body.volta_a_venda, req.body?.observacao ?? null));
  } catch (e) { handleServiceError(e, res); }
};

/**
 * Recibo da postagem nos Correios: upload + anexo numa chamada só (multipart,
 * imagem ou PDF — `uploadComprovante` nas rotas; o arquivo vai para o bucket
 * privado, pasta 'comprovantes'). Autorização (quem pode dar baixa no pedido,
 * método correios) fica no service.
 */
export const enviarComprovanteFrete = async (req: Request, res: Response): Promise<void> => {
  try {
    const userId = requireAuth(req, res); if (!userId) return;
    if (!req.file) { res.status(400).json({ error: 'Nenhum arquivo foi enviado' }); return; }
    const imagem = await ImageService.createComprovante({ file: req.file, userId });
    res.json(await ImageService.descartarSeFalhar(imagem.id, () => CompraService.anexarComprovanteFrete(req.params.compraId, userId, imagem.id)));
  } catch (e) { handleServiceError(e, res); }
};

/** Serve o recibo da postagem pelo proxy autenticado — mesmos headers do
 *  comprovante de Pix (inline para imagem, attachment para PDF, cache privado). */
export const baixarComprovanteFrete = async (req: Request, res: Response): Promise<void> => {
  try {
    const userId = requireAuth(req, res); if (!userId) return;
    const arquivo = await CompraService.getComprovanteFreteArquivo(req.params.compraId, userId);
    res.setHeader('Content-Type', arquivo.contentType);
    if (arquivo.contentLength) res.setHeader('Content-Length', String(arquivo.contentLength));
    res.setHeader('Content-Disposition', `${arquivo.isPdf ? 'attachment' : 'inline'}; filename="comprovante-correios${arquivo.isPdf ? '.pdf' : ''}"`);
    res.setHeader('Cache-Control', 'private, max-age=300');
    if (arquivo.buffer) { res.end(arquivo.buffer); return; }
    arquivo.body!.on('error', (err: Error) => {
      console.error('[baixarComprovanteFrete] stream error:', err.message);
      if (!res.headersSent) res.status(502).json({ error: 'Falha ao ler o comprovante do armazenamento' });
      else res.destroy(err);
    });
    arquivo.body!.pipe(res);
  } catch (e) { handleServiceError(e, res); }
};

export const enviarComprovanteReembolso = async (req: Request, res: Response): Promise<void> => {
  try {
    const userId = requireAuth(req, res); if (!userId) return;
    if (!req.file) { res.status(400).json({ error: 'Nenhum arquivo foi enviado' }); return; }
    const imagem = await ImageService.createComprovante({ file: req.file, userId });
    const e2e = typeof req.body?.e2e_id === 'string' ? req.body.e2e_id : null;
    res.json(await ImageService.descartarSeFalhar(imagem.id, () => CompraService.anexarComprovanteReembolso(req.params.compraId, userId, imagem.id, e2e)));
  } catch (e) { handleServiceError(e, res); }
};

/** Um comprovante do HISTÓRICO do reembolso, por imagem (comprador e vendedor). */
export const baixarComprovanteReembolsoPorImagem = async (req: Request, res: Response): Promise<void> => {
  try {
    const userId = requireAuth(req, res); if (!userId) return;
    const arquivo = await CompraService.getComprovanteReembolsoArquivoPorImagem(req.params.compraId, req.params.imagemId, userId);
    res.setHeader('Content-Type', arquivo.contentType);
    if (arquivo.contentLength) res.setHeader('Content-Length', String(arquivo.contentLength));
    res.setHeader('Content-Disposition', `${arquivo.isPdf ? 'attachment' : 'inline'}; filename="comprovante-reembolso${arquivo.isPdf ? '.pdf' : ''}"`);
    res.setHeader('Cache-Control', 'private, max-age=300');
    if (arquivo.buffer) { res.end(arquivo.buffer); return; }
    arquivo.body!.on('error', (err: Error) => {
      console.error('[baixarComprovanteReembolsoPorImagem] stream error:', err.message);
      if (!res.headersSent) res.status(502).json({ error: 'Falha ao ler o comprovante do armazenamento' });
      else res.destroy(err);
    });
    arquivo.body!.pipe(res);
  } catch (e) { handleServiceError(e, res); }
};

export const baixarComprovanteReembolso = async (req: Request, res: Response): Promise<void> => {
  try {
    const userId = requireAuth(req, res); if (!userId) return;
    const arquivo = await CompraService.getComprovanteReembolsoArquivo(req.params.compraId, userId);
    res.setHeader('Content-Type', arquivo.contentType);
    if (arquivo.contentLength) res.setHeader('Content-Length', String(arquivo.contentLength));
    res.setHeader('Content-Disposition', `${arquivo.isPdf ? 'attachment' : 'inline'}; filename="comprovante-reembolso${arquivo.isPdf ? '.pdf' : ''}"`);
    res.setHeader('Cache-Control', 'private, max-age=300');
    if (arquivo.buffer) { res.end(arquivo.buffer); return; }
    arquivo.body!.on('error', (err: Error) => {
      console.error('[baixarComprovanteReembolso] stream error:', err.message);
      if (!res.headersSent) res.status(502).json({ error: 'Falha ao ler o comprovante do armazenamento' });
      else res.destroy(err);
    });
    arquivo.body!.pipe(res);
  } catch (e) { handleServiceError(e, res); }
};

export const confirmarReembolsoCompra = async (req: Request, res: Response): Promise<void> => {
  try {
    const userId = requireAuth(req, res); if (!userId) return;
    res.json(await CompraService.confirmarReembolsoRecebido(req.params.compraId, userId));
  } catch (e) { handleServiceError(e, res); }
};

// Comprador: "Não recebi o reembolso" — flag sobre 'reembolsado', avisa o vendedor.
export const contestarReembolsoCompra = async (req: Request, res: Response): Promise<void> => {
  try {
    const userId = requireAuth(req, res); if (!userId) return;
    res.json(await CompraService.contestarReembolso(req.params.compraId, userId, req.body?.nota ?? null));
  } catch (e) { handleServiceError(e, res); }
};

export const reverterCompra = async (req: Request, res: Response): Promise<void> => {
  try {
    const userId = requireAuth(req, res); if (!userId) return;
    res.json(await CompraService.reverterStatus(req.params.compraId, userId));
  } catch (e) { handleServiceError(e, res); }
};

export const cancelarCompra = async (req: Request, res: Response): Promise<void> => {
  try {
    const userId = requireAuth(req, res); if (!userId) return;
    res.json(await CompraService.cancelar(req.params.compraId, userId, req.body?.motivo ?? null, req.body?.nota ?? null));
  } catch (e) { handleServiceError(e, res); }
};

/** Reembolso pelo vendedor. Multipart opcional: `file` = comprovante da
 *  transferência — OBRIGATÓRIO no modo manual (o serviço recusa sem ele). */
export const reembolsarCompra = async (req: Request, res: Response): Promise<void> => {
  try {
    const userId = requireAuth(req, res); if (!userId) return;
    const imagemId = req.file ? (await ImageService.createComprovante({ file: req.file, userId })).id : null;
    const e2e = typeof req.body?.e2e_id === 'string' ? req.body.e2e_id : null;
    res.json(await ImageService.descartarSeFalhar(imagemId, () => CompraService.refund(req.params.compraId, userId, imagemId, e2e)));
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

// ── Realtime SSE stream (Phase 11c) ─────────────────────────────────────────

/**
 * Authenticated SSE stream: subscribes the response to the user's slot on
 * RealtimeBus and pushes every event (notificacao / mensagem) as a labelled
 * server-sent event. A ~25s heartbeat comment keeps proxies from closing the
 * idle connection. Cleanup runs on the request `close` so each instance never
 * leaks a listener after a client disconnects.
 */
export const streamEvents = async (req: Request, res: Response): Promise<void> => {
  const userId = requireAuth(req, res); if (!userId) return;

  res.writeHead(200, {
    'Content-Type': 'text/event-stream',
    'Cache-Control': 'no-cache, no-transform',
    Connection: 'keep-alive',
    // Tell Nginx (and similar reverse proxies) not to buffer the response.
    'X-Accel-Buffering': 'no',
  });
  res.write(': connected\n\n');
  if (typeof (res as any).flushHeaders === 'function') (res as any).flushHeaders();

  const send = (payload: RealtimePayload) => {
    try {
      res.write(`event: ${payload.event}\n`);
      res.write(`data: ${JSON.stringify(payload.data)}\n\n`);
    } catch (e) {
      console.error('SSE write falhou:', e);
    }
  };
  const unsubscribe = RealtimeBus.subscribe(userId, send);
  // A sessão é conferida na abertura E de novo a cada ~50 s: sem isso o
  // stream aberto seguia recebendo os avisos da conta depois do logout, da
  // revogação da sessão ou da suspensão da usuária.
  const sessionToken = (req as any).sessionToken as string | undefined;
  let batidas = 0;
  const heartbeat = setInterval(() => {
    try { res.write(': ping\n\n'); } catch { /* connection already closed */ }
    if (++batidas % 2 === 0 && sessionToken) {
      SecureSessionService.validateStreamSession(sessionToken)
        .then((s) => { if (!s.valid) cleanup(); })
        .catch(() => { /* falha de banco não derruba o stream; a próxima batida confere */ });
    }
  }, 25_000);

  const cleanup = () => {
    clearInterval(heartbeat);
    unsubscribe();
    try { res.end(); } catch { /* already ended */ }
  };
  req.on('close', cleanup);
  req.on('aborted', cleanup);
};

// ── Pagamento (status) ────────────────────────────────────────────

export const getPagamentoStatus = async (_req: Request, res: Response): Promise<void> => {
  // O checkout consulta isto antes de habilitar "Finalizar com PIX". O Pix
  // manual (BR Code estático para a chave do vendedor/grupo) não depende de
  // configuração do servidor — sempre disponível.
  res.json({ pix_configurado: true });
};

// ── Sementes — autorização de vendedor (Lei 10.711/2003) ───────────────────

/** Submit a new seed-seller authorization request with attached documents. */
export const requestSementesAutorizacao = async (req: Request, res: Response): Promise<void> => {
  try {
    const userId = requireAuth(req, res); if (!userId) return;
    const b = req.body ?? {};
    res.status(201).json(await SementesAutorizacaoService.request(userId, {
      categoria: typeof b.categoria === 'string' ? b.categoria : '',
      documentos: Array.isArray(b.documentos) ? b.documentos : [],
      observacao: typeof b.observacao === 'string' ? b.observacao : null,
    }));
  } catch (e) { handleServiceError(e, res); }
};

/** Caller's own request history — used by the perfil page's "Minhas autorizações" panel. */
export const listMinhasSementesAutorizacoes = async (req: Request, res: Response): Promise<void> => {
  try {
    const userId = requireAuth(req, res); if (!userId) return;
    res.json(await SementesAutorizacaoService.list({ usuarioId: userId }));
  } catch (e) { handleServiceError(e, res); }
};

/** "Am I currently authorized?" check — Mercado.vue calls this to decide whether
 *  to render the "sou autorizado a vender sementes" path on the produto-create modal. */
export const getSementesAutorizacaoStatus = async (req: Request, res: Response): Promise<void> => {
  try {
    const userId = requireAuth(req, res); if (!userId) return;
    res.json({ authorized: await SementesAutorizacaoService.isAuthorized(userId) });
  } catch (e) { handleServiceError(e, res); }
};

/** Moderator queue. Filters by `status` query param. */
export const listSementesAutorizacoes = async (req: Request, res: Response): Promise<void> => {
  try {
    const userId = requireAuth(req, res); if (!userId) return;
    const status = typeof req.query.status === 'string' ? req.query.status : null;
    res.json(await SementesAutorizacaoService.list({ status }));
  } catch (e) { handleServiceError(e, res); }
};

export const approveSementesAutorizacao = async (req: Request, res: Response): Promise<void> => {
  try {
    const userId = requireAuth(req, res); if (!userId) return;
    res.json(await SementesAutorizacaoService.approve(req.params.autorizacaoId, userId));
  } catch (e) { handleServiceError(e, res); }
};

export const rejectSementesAutorizacao = async (req: Request, res: Response): Promise<void> => {
  try {
    const userId = requireAuth(req, res); if (!userId) return;
    res.json(await SementesAutorizacaoService.reject(req.params.autorizacaoId, userId, req.body?.reason ?? ''));
  } catch (e) { handleServiceError(e, res); }
};

export const revokeSementesAutorizacao = async (req: Request, res: Response): Promise<void> => {
  try {
    const userId = requireAuth(req, res); if (!userId) return;
    res.json(await SementesAutorizacaoService.revoke(req.params.autorizacaoId, userId, req.body?.reason ?? ''));
  } catch (e) { handleServiceError(e, res); }
};

/** Moderador reverte uma revogação de sementes (revogada → aprovada), com motivo. */
export const reactivateSementesAutorizacao = async (req: Request, res: Response): Promise<void> => {
  try {
    const userId = requireAuth(req, res); if (!userId) return;
    res.json(await SementesAutorizacaoService.reactivate(req.params.autorizacaoId, userId, req.body?.reason ?? ''));
  } catch (e) { handleServiceError(e, res); }
};

// ── Vendedor — fila de aprovação manual (Tier 0 do onboarding) ─────────────

/** Submete a solicitação de cadastro de vendedor com documentos anexados. */
export const requestVendedorAutorizacao = async (req: Request, res: Response): Promise<void> => {
  try {
    const userId = requireAuth(req, res); if (!userId) return;
    const b = req.body ?? {};
    res.status(201).json(await VendedorAutorizacaoService.request(userId, {
      documentos: Array.isArray(b.documentos) ? b.documentos : [],
      observacao: typeof b.observacao === 'string' ? b.observacao : null,
    }));
  } catch (e) { handleServiceError(e, res); }
};

/** Histórico de solicitações do próprio usuário. */
export const listMinhasVendedorAutorizacoes = async (req: Request, res: Response): Promise<void> => {
  try {
    const userId = requireAuth(req, res); if (!userId) return;
    res.json(await VendedorAutorizacaoService.list({ usuarioId: userId }));
  } catch (e) { handleServiceError(e, res); }
};

/** Checklist de tiers do vendedor — alimenta a tela "Quero vender". */
export const getVendedorTierStatus = async (req: Request, res: Response): Promise<void> => {
  try {
    const userId = requireAuth(req, res); if (!userId) return;
    res.json(await VendedorAutorizacaoService.tierStatus(userId));
  } catch (e) { handleServiceError(e, res); }
};

/**
 * GET /auth/vendedor/inicio — em que tela o aplicativo abre (2026-12-07).
 * `vender: true` quando a pessoa (ou o grupo da lente) tem anúncio na
 * prateleira ou venda esperando ação: o app abre em Minhas/Nossas vendas em
 * vez da vitrine. Sem acesso aos anúncios do grupo da lente: abre na vitrine.
 */
export const getVendedorInicio = async (req: Request, res: Response): Promise<void> => {
  try {
    const userId = requireAuth(req, res); if (!userId) return;
    let grupoId: string | null;
    try { grupoId = await resolveGrupoContexto(req, userId, 'produtos', 'visualizar'); }
    catch { res.json({ vender: false, anuncios: false, vendas_pendentes: false }); return; }
    const [anuncios, vendas_pendentes] = await Promise.all([
      ProdutoVendaService.temAnuncioNaPrateleira(userId, grupoId),
      CompraService.temVendaPendente(userId, grupoId),
    ]);
    res.json({ vender: anuncios || vendas_pendentes, anuncios, vendas_pendentes });
  } catch (e) { handleServiceError(e, res); }
};

/** Fila de moderação (grant moderacao/gerenciar). `?status=pendente` = a revisar. */
export const listVendedorAutorizacoes = async (req: Request, res: Response): Promise<void> => {
  try {
    const userId = requireAuth(req, res); if (!userId) return;
    const status = typeof req.query.status === 'string' ? req.query.status : null;
    // D102: a fila da moderação traz as conversas/visitas já registradas.
    // D140: a fila só leva nome e @. O resto vem de /dados, cartão por cartão.
    const fila = await VendedorAutorizacaoService.list({ status });
    res.json(fila.map((a: any) => ({ id: a.id, resumo: true, usuario: a.usuario, status: a.status, submitted_at: a.submitted_at, reviewed_at: a.reviewed_at })));
  } catch (e) { handleServiceError(e, res); }
};

/** GET /auth/vendedor/autorizacao/:autorizacaoId/dados — o cartão aberto; a consulta fica registrada (D140). */
export const dadosVendedorAutorizacao = async (req: Request, res: Response): Promise<void> => {
  try {
    const userId = requireAuth(req, res); if (!userId) return;
    if (!UUID_DADOS.test(req.params.autorizacaoId ?? '')) { res.status(404).json({ error: 'Solicitação não encontrada' }); return; }
    const a: any = await VendedorAutorizacaoService.porId(req.params.autorizacaoId);
    const [completa] = await VendedorContatoService.anexarAFila([a], 'usuario_id', (x: any) => x.usuario?.id);
    await ConsultaDadosService.registrarPessoa(userId, a.usuario?.id ?? null, 'Pedido de venda: nome, CPF, WhatsApp, cidade, dados fiscais e conversas');
    res.json(completa);
  } catch (e) { handleServiceError(e, res); }
};

/** GET /auth/grupo-vendedor/autorizacao/:autorizacaoId/dados — idem, para o pedido de um grupo. */
export const dadosGrupoVendedorAutorizacao = async (req: Request, res: Response): Promise<void> => {
  try {
    const userId = requireAuth(req, res); if (!userId) return;
    if (!UUID_DADOS.test(req.params.autorizacaoId ?? '')) { res.status(404).json({ error: 'Solicitação não encontrada' }); return; }
    const a: any = await GrupoVendedorAutorizacaoService.porId(req.params.autorizacaoId);
    const comConversas = await VendedorContatoService.anexarAFila([a], 'grupo_id', (x: any) => x.grupo?.id);
    const [completa] = await GrupoSuspensaoService.anexarAFila(comConversas, (x: any) => x.grupo?.id);
    await ConsultaDadosService.registrarPessoa(userId, a.solicitante?.id ?? null, `Pedido de venda do grupo ${a.grupo?.nome ?? 'sem nome'}: dados do grupo, de quem pediu e conversas`);
    res.json(completa);
  } catch (e) { handleServiceError(e, res); }
};

export const approveVendedorAutorizacao = async (req: Request, res: Response): Promise<void> => {
  try {
    const userId = requireAuth(req, res); if (!userId) return;
    res.json(await VendedorAutorizacaoService.approve(req.params.autorizacaoId, userId));
  } catch (e) { handleServiceError(e, res); }
};

export const rejectVendedorAutorizacao = async (req: Request, res: Response): Promise<void> => {
  try {
    const userId = requireAuth(req, res); if (!userId) return;
    res.json(await VendedorAutorizacaoService.reject(req.params.autorizacaoId, userId, req.body?.reason ?? ''));
  } catch (e) { handleServiceError(e, res); }
};

/** D95 — moderação pede um documento que faltou: { documento, mensagem }. */
export const pedirDocumentoVendedorAutorizacao = async (req: Request, res: Response): Promise<void> => {
  try {
    const userId = requireAuth(req, res); if (!userId) return;
    res.json(await VendedorAutorizacaoService.pedirDocumento(req.params.autorizacaoId, userId, String(req.body?.documento ?? ''), String(req.body?.mensagem ?? '')));
  } catch (e) { handleServiceError(e, res); }
};

export const revokeVendedorAutorizacao = async (req: Request, res: Response): Promise<void> => {
  try {
    const userId = requireAuth(req, res); if (!userId) return;
    res.json(await VendedorAutorizacaoService.revoke(req.params.autorizacaoId, userId, req.body?.reason ?? ''));
  } catch (e) { handleServiceError(e, res); }
};

/** Moderador reverte uma revogação (revogada → aprovada), com motivo. */
export const reactivateVendedorAutorizacao = async (req: Request, res: Response): Promise<void> => {
  try {
    const userId = requireAuth(req, res); if (!userId) return;
    res.json(await VendedorAutorizacaoService.reactivate(req.params.autorizacaoId, userId, req.body?.reason ?? ''));
  } catch (e) { handleServiceError(e, res); }
};

// ── Grupo vendedor — autorização de venda do GRUPO (dono solicita, admin
// aprova). Mesmo ciclo da fila pessoal acima; as duas se compõem. ───────────

/** Dono do grupo solicita a autorização de venda do grupo. */
export const requestGrupoVendedorAutorizacao = async (req: Request, res: Response): Promise<void> => {
  try {
    const userId = requireAuth(req, res); if (!userId) return;
    const observacao = typeof req.body?.observacao === 'string' ? req.body.observacao : null;
    res.status(201).json(await GrupoVendedorAutorizacaoService.request(req.params.grupoId, userId, observacao));
  } catch (e) { handleServiceError(e, res); }
};

// ── Teste fechado (D100): lista de convidados a vender — moderação ──────────
export const listConvitesTeste = async (req: Request, res: Response): Promise<void> => {
  try {
    const userId = requireAuth(req, res); if (!userId) return;
    res.json(await TesteFechadoService.listar());
  } catch (e) { handleServiceError(e, res); }
};

export const criarConviteTeste = async (req: Request, res: Response): Promise<void> => {
  try {
    const userId = requireAuth(req, res); if (!userId) return;
    const b = req.body ?? {};
    const out = b.tipo === 'grupo'
      ? await TesteFechadoService.convidarGrupo(String(b.grupo ?? ''), userId)
      : await TesteFechadoService.convidarPessoa(String(b.email ?? ''), userId);
    res.status(201).json(out);
  } catch (e) { handleServiceError(e, res); }
};

// D102 — conhecer quem vende antes de aprovar: a moderação registra a
// conversa, a chamada de vídeo ou a visita (grant moderacao/gerenciar).
export const registrarVendedorContato = async (req: Request, res: Response): Promise<void> => {
  try {
    const userId = requireAuth(req, res); if (!userId) return;
    const b = req.body ?? {};
    res.status(201).json(await VendedorContatoService.registrar(
      { usuario_id: b.usuario_id ?? null, grupo_id: b.grupo_id ?? null },
      { tipo: String(b.tipo ?? ''), feito_em: String(b.feito_em ?? ''), nota: b.nota ?? null },
      userId,
    ));
  } catch (e) { handleServiceError(e, res); }
};

/** Histórico completo de conversas de uma pessoa ou grupo, com os registros tirados. */
export const historicoVendedorContatos = async (req: Request, res: Response): Promise<void> => {
  try {
    const userId = requireAuth(req, res); if (!userId) return;
    const q = req.query ?? {};
    // Só aceita identificador no formato certo: o que não for vira "não informado".
    const uuid = (v: unknown) => (typeof v === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v) ? v : null);
    const historico = await VendedorContatoService.historico({ usuario_id: uuid(q.usuario_id), grupo_id: uuid(q.grupo_id) });
    await ConsultaDadosService.registrarPessoa(userId, uuid(q.usuario_id), uuid(q.usuario_id) ? 'Histórico de conversas e visitas' : 'Histórico de conversas e visitas de um grupo');
    res.json(historico);
  } catch (e) { handleServiceError(e, res); }
};

export const removerVendedorContato = async (req: Request, res: Response): Promise<void> => {
  try {
    const userId = requireAuth(req, res); if (!userId) return;
    res.json(await VendedorContatoService.remover(req.params.contatoId, userId));
  } catch (e) { handleServiceError(e, res); }
};

export const removerConviteTeste = async (req: Request, res: Response): Promise<void> => {
  try {
    const userId = requireAuth(req, res); if (!userId) return;
    res.json(await TesteFechadoService.remover(req.params.conviteId, userId));
  } catch (e) { handleServiceError(e, res); }
};

/** Status corrente da autorização do grupo (membros veem; dono pode solicitar). */
export const getGrupoVendedorAutorizacaoStatus = async (req: Request, res: Response): Promise<void> => {
  try {
    const userId = requireAuth(req, res); if (!userId) return;
    res.json(await GrupoVendedorAutorizacaoService.statusDoGrupo(req.params.grupoId, userId));
  } catch (e) { handleServiceError(e, res); }
};

/** Fila de moderação (grant moderacao/gerenciar). `?status=pendente` = a revisar. */
export const listGrupoVendedorAutorizacoes = async (req: Request, res: Response): Promise<void> => {
  try {
    const userId = requireAuth(req, res); if (!userId) return;
    const status = typeof req.query.status === 'string' ? req.query.status : null;
    // D140: a fila só leva o nome do grupo e o nome e @ de quem pediu. O resto vem de /dados.
    const fila = await GrupoVendedorAutorizacaoService.list({ status });
    res.json(fila.map((a: any) => ({ id: a.id, resumo: true, grupo: a.grupo, solicitante: a.solicitante, status: a.status, submitted_at: a.submitted_at, reviewed_at: a.reviewed_at })));
  } catch (e) { handleServiceError(e, res); }
};

export const approveGrupoVendedorAutorizacao = async (req: Request, res: Response): Promise<void> => {
  try {
    const userId = requireAuth(req, res); if (!userId) return;
    res.json(await GrupoVendedorAutorizacaoService.approve(req.params.autorizacaoId, userId));
  } catch (e) { handleServiceError(e, res); }
};

/** GET …/:autorizacaoId/cnpj — consulta pública do CNPJ do grupo + conferências (moderação). */
export const consultarCnpjGrupoVendedorAutorizacao = async (req: Request, res: Response): Promise<void> => {
  try {
    const userId = requireAuth(req, res); if (!userId) return;
    res.json(await CnpjConsultaService.consultarParaAutorizacao(req.params.autorizacaoId));
  } catch (e) { handleServiceError(e, res); }
};

export const rejectGrupoVendedorAutorizacao = async (req: Request, res: Response): Promise<void> => {
  try {
    const userId = requireAuth(req, res); if (!userId) return;
    res.json(await GrupoVendedorAutorizacaoService.reject(req.params.autorizacaoId, userId, req.body?.reason ?? ''));
  } catch (e) { handleServiceError(e, res); }
};

export const revokeGrupoVendedorAutorizacao = async (req: Request, res: Response): Promise<void> => {
  try {
    const userId = requireAuth(req, res); if (!userId) return;
    res.json(await GrupoVendedorAutorizacaoService.revoke(req.params.autorizacaoId, userId, req.body?.reason ?? ''));
  } catch (e) { handleServiceError(e, res); }
};

/** Admin reverte uma revogação do grupo (revogada → aprovada), com motivo. */
export const reactivateGrupoVendedorAutorizacao = async (req: Request, res: Response): Promise<void> => {
  try {
    const userId = requireAuth(req, res); if (!userId) return;
    res.json(await GrupoVendedorAutorizacaoService.reactivate(req.params.autorizacaoId, userId, req.body?.reason ?? ''));
  } catch (e) { handleServiceError(e, res); }
};

export const fileDenunciaProduto = async (req: Request, res: Response): Promise<void> => {
  try {
    const userId = requireAuth(req, res); if (!userId) return;
    const b = req.body ?? {};
    res.status(201).json(await DenunciaService.file(userId, 'produto', req.params.produtoId, {
      motivo: b.motivo,
      detalhe: typeof b.detalhe === 'string' ? b.detalhe : null,
    }));
  } catch (e) { handleServiceError(e, res); }
};

/** Moderator queue. `?status=pendente` for the open list; `?produto_id=…` per-produto. */
export const listDenuncias = async (req: Request, res: Response): Promise<void> => {
  try {
    const userId = requireAuth(req, res); if (!userId) return;
    res.json(await DenunciaService.list({
      status: typeof req.query.status === 'string' ? req.query.status : null,
      tipo: 'produto',
    }));
  } catch (e) { handleServiceError(e, res); }
};

export const reviewDenuncia = async (req: Request, res: Response): Promise<void> => {
  try {
    const userId = requireAuth(req, res); if (!userId) return;
    res.json(await DenunciaService.review(req.params.denunciaId, userId, req.body?.status, req.body?.action_taken ?? null, req.body?.nota ?? null));
  } catch (e) { handleServiceError(e, res); }
};
