// Os formatos de dados que o Mercado troca com a API e entre suas partes.

import { type ItemFederado } from '../../components/CartaoFederado.vue'
import { type NotaFiscalDto } from '../../components/NotaFiscalBloco.vue'
import { type FreteComprovante } from '../../components/FreteComprovanteBotao.vue'
import { type MotoboyChamada } from '../../utils/motoboy'


export interface UserRef { id: string; username_slug: string | null; nome: string | null; avatar_url: string | null }
export interface ProdutoImg { id: string; imagem_url: string | null; principal: boolean }
// Phase A multi-variant marketplace: each listing can offer multiple variants
// (kg pack, 200 g pack, cesto, etc.) — each is one ProdutoVariante row. The
// listing carries `preco_min` / `quantidade_disponivel_total` aggregates so
// the existing single-price UI keeps working as a "from R$ X" display; the
// `variantes` array drives the per-variant picker.
export interface ProdutoVariante {
  id: string;                    // produto_unidade_tipo id
  unidade: string | null;
  quantidade_por_unidade: number | null;
  rotulo: string | null;
  preco: number | null;          // per pack
  disponivel: number;
  ativo: boolean;
}
export interface Produto {
  id: string; titulo: string | null; descricao: string | null;
  /** Federação (D116): presente só nos anúncios de outra feirinha (CartaoFederado). */
  federado?: ItemFederado['federado'];
  /** D80: origem animal + registro da inspeção sanitária. */
  origem_animal?: boolean | null; registro_sanitario?: string | null;
  /** D42: de quem é o anúncio (pessoa do grupo). */
  responsavel?: { id: string; nome: string; sem_conta: boolean } | null;
  responsavel_pessoa_id?: string | null;
  /** Etiquetas (2026-10-26). */
  tags?: { id: string; nome: string }[];
  /** 2026-10-20: anúncio do grupo — sem produtor, a venda não gera repasse. */
  do_grupo?: boolean;
  variantes: ProdutoVariante[];
  preco_min: number | null;      // cheapest variant price (drives card display)
  preco_max: number | null;
  quantidade_disponivel_total: number;
  // Compat fallbacks: snapshot of the first variant. Mostly so existing
  // template code referencing produto.preco / .unidade / .quantidade_disponivel
  // keeps working without a sweep — the API also populates them.
  preco: number | null;
  unidade: string | null;
  quantidade_disponivel: number;
  ativo: boolean;
  // O que a fila de aprovação precisa conferir além de título/preço: os
  // dados que decidem CDC (perecível) e frete (Correios + peso/embalagem).
  perecivel?: boolean | null;
  enviavel_correios?: boolean | null;
  peso_gramas?: number | null;
  altura_cm?: number | null;
  largura_cm?: number | null;
  comprimento_cm?: number | null;
  vendedor: UserRef | null; imagens: ProdutoImg[]; avaliacao_media: number | null; avaliacao_count: number;
  vendedor_avaliacao_media: number | null; vendedor_avaliacao_count: number;
  // Viewer's own rating, if any. Backend attaches this per request (server
  // side: `ProdutoVendaService.attachMinhaNota`). Null = not rated yet.
  minha_nota: number | null;
  // Provenance (N:N, 2026-09-06): the seller's atividades (plantio, colheita,
  // fabricação) this product came from — more than one at once.
  atividade_ids: string[];
  atividades: AtividadeRef[];
}
// Lightweight provenance record surfaced on a listing.
export interface AtividadeRef {
  id: string; tipo: AtividadeTipo; subtipo?: string | null; data?: string | null;
  imagem_url?: string | null;
  taxa_germinacao?: number | string | null; lote?: string | null
}
export type AtividadeTipo = 'producao'
// One provenance "slide" appended to a product card's gallery (kind = tipo da atividade).
export interface ProvSlide { kind: AtividadeTipo; id: string; imagem_url: string | null; label: string }
// One selectable record in the link picker (from GET /auth/atividades).
export interface ProvenanciaOpcao {
  id: string; tipo: AtividadeTipo; subtipo: string | null
  /** Nome do produto (o que a pessoa reconhece). */
  nome: string | null
  data: string | null; visibility: string
  /** Grupo dono da produção (null = pessoal) — o seletor só oferece as da lente atual. */
  grupo_id?: string | null
  /** 2026-11-29: produção sem foto não pode ser vinculada (não aparece na vitrine). */
  tem_foto?: boolean
}
export interface PixInfo {
  status: string; copia_cola: string | null; qr_code_base64: string | null; txid: string | null; valor: number | null
  // Modo manual (PAGAMENTO_MANUAL no servidor): o comprador paga direto na
  // chave do vendedor/grupo e anexa o comprovante (ou manda no WhatsApp).
  chave?: string | null
  // D123: a cobrança está no banco do grupo e o sistema confere o pagamento
  // sozinho (só o grupo ligado por quem fez o deploy). `confirmado_pelo_banco`
  // = a baixa veio do banco, não de quem vende.
  confirmacao_automatica?: boolean
  confirmado_pelo_banco?: boolean
  contato_whatsapp?: string | null
  comprovante?: ComprovantePix | null
  // Histórico append-only (mais recente primeiro); `conferido` marca o que já
  // existia na hora da baixa — ver ComprovantesPix.vue.
  comprovantes?: ComprovantePix[]
}
// Recusa pelo vendedor (D37) = `rejeitado_em` + motivo; E2E opcional do comprador.
export interface ComprovantePix {
  id?: string | null; imagem_url: string | null; enviado_em: string; is_pdf?: boolean; conferido?: boolean
  rejeitado_em?: string | null; motivo?: string | null; nota?: string | null; e2e_id?: string | null
}
export interface CompraItem {
  id: string; titulo: string | null; unidade: string | null; quantidade: number; preco_unitario: number | null
  // Anúncio de origem — cada item da lista vira um link para a página do
  // produto (que mostra o status se o anúncio saiu do ar).
  post_id: string | null
  // Produtor do item (via o anúncio) — discrimina quem vende o quê numa
  // compra de grupo com vários produtores.
  vendedor: UserRef | null
  // De quem é o item numa venda de GRUPO, congelado no split da compra —
  // inclui pessoa sem conta e "do grupo". Só no lado vendedor; alimenta a
  // lista "Para colher e separar" (ListaColheita). Null em venda pessoal.
  produtora?: { chave: string; usuario_id: string | null; nome: string | null; do_grupo: boolean } | null
  // Variante vendida: rótulo e tamanho do pacote na unidade (ex.: 0,2 kg).
  rotulo?: string | null
  quantidade_por_unidade?: number | null
  // Phase 8 — buyer reported non-delivery. Hides the buyer's "Não recebi"
  // button after the report (already done — visible on the seller side as a
  // red tag next to the status).
  nao_entregue: boolean; nao_entregue_at: string | null; nao_entregue_note: string | null
  // Devolução por item (2026-11-24): perecível não volta; `pode_devolver` é
  // quantas unidades ainda podem entrar num pedido de devolução.
  perecivel?: boolean; devolvido?: number; devolucao_pendente?: number; pode_devolver?: number
}
export interface EnderecoResumo { id: string; resumo: string; cep: string; nome: string | null }
// `imagem_url`: foto tirada na etapa (hoje só a conferência) — ver
// migracao_conferido_foto.sql.
export interface WorkflowStep { at: string | null; por: UserRef | null; imagem_url?: string | null }
export interface CompraWorkflow {
  criado: WorkflowStep; pago: WorkflowStep; separado: WorkflowStep;
  conferido: WorkflowStep; entregue: WorkflowStep; cancelado: WorkflowStep;
}
// One row of the append-only status history (compra_status_evento). `acao`
// includes 'reverter' for undos; `por` is null for system/webhook events (pago).
export interface CompraEvento {
  acao: string; de_status: string | null; para_status: string;
  por: UserRef | null; at: string; nota: string | null;
  imagem_url?: string | null;
}
export interface Compra {
  id: string; status: string; total: number | null; criado_em: string;
  comprador: UserRef | null; vendedor: UserRef | null; itens: CompraItem[]; pix: PixInfo | null;
  // Compra EM NOME de grupo (CNPJ): destinatário da nota — razão social,
  // CNPJ formatado, endereço completo e quem clicou. Null em compra pessoal.
  // CPF de quem comprou, por extenso, como ficou gravado no pedido. Null em
  // compra de grupo e em pedido anterior a 2026-11-22.
  comprador_cpf?: string | null;
  comprador_grupo?: { tipo: 'grupo'; grupo_id: string; nome: string | null; razao_social: string | null; cnpj: string | null; endereco_completo: string | null; por: string | null } | null;
  // Grupo dono da venda (anúncio grupo-branded). Numa compra de grupo com
  // vários produtores `vendedor` é null e este é o nome exibido.
  grupo_vendedor: { id: string; nome: string | null; username_slug: string | null } | null;
  // WhatsApp de cada lado do pedido (o chat interno saiu em 2026-10-11):
  // o do vendedor (número público do grupo, ou o número de quem vende) e o
  // do comprador (exigido no checkout). Null em pedido antigo / sem número.
  contato_whatsapp_vendedor?: string | null;
  contato_whatsapp_comprador?: string | null;
  // Documento de quem vendeu (CNPJ inteiro ou CPF mascarado). Fica no pedido,
  // não na vitrine (2026-10-31).
  vendedor_documento_exibicao?: string | null;
  endereco: EnderecoResumo | null;
  // Combinado de entrega da compra: local (taxa fixa), correios ou retirada
  // (o comprador busca — valor 0). Null em compras antigas / sem endereço.
  frete: { metodo: string; valor: number | null; servico: string | null; prazo_dias: number | null; rastreio: string | null; custo_real?: number | null; comprovante_postagem?: boolean; comprovante?: FreteComprovante | null; coleta?: boolean | null; seguro?: boolean | null; seguro_fora_da_cotacao?: boolean; etiqueta?: { status: string | null; em: string | null } | null; balcao?: boolean; distancia_km?: number | null; motoboy?: { nome: string } | null } | null;
  // Per-step summary (latest event per status); the full ordered timeline,
  // including reverts, is `eventos`. Both feed the seller's audit modal.
  workflow: CompraWorkflow;
  eventos: CompraEvento[];
  // D179: pode dizer "Não recebi"? Já disse e a moderação está vendo?
  nao_recebi?: { pode: boolean; avisado: boolean } | null;
  // Reembolso por fora (modo manual): comprovante anexado pelo vendedor e a
  // confirmação do comprador. Vem em 'reembolsado' e em 'cancelado' que pode
  // dever dinheiro (comprovante de pagamento sem recusa, ou devolução anexada).
  reembolso?: ReembolsoInfo | null;
  // Arrependimento: `parcial` = o pedido em análise é de parte do pedido;
  // `valor_pendente` = quanto quem vende reembolsa agora; `devolvido_valor` =
  // o que já voltou em devoluções de parte do pedido.
  devolucao?: { elegivel: boolean; ate: string | null; solicitada: boolean; parcial?: boolean; valor_pendente?: number | null; devolvido_valor?: number | null } | null;
  // Nota fiscal do pedido (exigida? motivo? anexada?) — ver NotaFiscalBloco.
  nota_fiscal?: NotaFiscalDto | null;
}
// Reembolso por fora: contestação ("não recebi") é flag sobre 'reembolsado';
// `e2e_id` é o identificador Pix para o comprador conferir no extrato;
// `encerrado_auto` = confirmado pela varredura (sem contestação no prazo).
export interface ReembolsoInfo {
  /** O vigente (mais recente). */
  comprovante: FreteComprovante | null;
  /** Histórico append-only, mais recente primeiro — reenvio por erro não apaga o anterior. */
  comprovantes?: FreteComprovante[];
  confirmado_em: string | null;
  contestado_em?: string | null;
  contestado_nota?: string | null;
  e2e_id?: string | null;
  encerrado_auto?: boolean;
}


// PIX modal ("Ver PIX" de um pedido pendente em Minhas Compras). Back fecha o
// modal em vez de sair do Mercado.
// "Pagar com PIX" de Minhas compras reabre o MESMO modal do checkout
// (showCheckoutModal) com um pedido só — a tela de pagamento é uma.

// Delivery address (Phase 7)
export interface Endereco { id: string; cep: string; logradouro: string | null; complemento?: string | null; bairro: string | null; localidade: string | null; uf: string | null }
// WhatsApp do comprador (2026-10-11): obrigatório para comprar — sem chat
// interno, é por ele que o vendedor combina a entrega. Só a contagem importa
// aqui; o número vai para o vendedor dentro do pedido.
export interface WhatsappItem { id: string; whatsapp_number: string; publico: boolean }

/**
 * Cart sliced by seller for per-vendor checkout. Each entry carries the
 * vendor (for the header), the items belonging to them, and a subtotal so
 * the button label can show `Pagar com PIX · R$ X` without an extra
 * pass. Grupo-sellers (no individual vendedor.id) collapse into one bucket
 * keyed by '__grupo__'.
 */
// CartLine type — what a single cart row looks like after grouping. The
// "produto" half is just the listing snapshot the cart stores; the variant
// half drives everything price/stock/checkout-related.
export interface CartLine {
  produto: { id: string; titulo: string | null; vendedor: UserRef | null }
  variante: {
    id: string
    unidade: string | null
    quantidade_por_unidade: number | null
    rotulo: string | null
    preco: number | null
    disponivel: number
  }
  quantidade: number
}
export interface CartGrupo {
  vendedorKey: string
  vendedor: UserRef | null
  // Grupo dono (anúncios grupo-branded) — o bloco é do GRUPO: itens de
  // produtores diferentes do mesmo grupo fecham num Pix só (uma entrega).
  grupoVendedor: { id: string; nome: string | null; username_slug: string | null; logo_url?: string | null } | null
  items: CartLine[]
  total: number
}

// ── Frete no checkout ───────────────────────────────────────────────────────
// Antes de fechar o pedido, o carrinho é avaliado em POST /auth/compras/frete:
//   1. itens SEM opção de entrega (perecível + vendedor sem entrega local na
//      região do comprador) → modal de AVISO que os remove do carrinho;
//   2. métodos disponíveis por grupo de venda (local × correios com cotação)
//      → modal de ESCOLHA; a escolha vai no POST do checkout e o backend
//      recalcula o valor (nunca confia no cliente).
// Sem endereço selecionado o fluxo antigo segue direto (retirada combinada).
export type FreteMetodo = 'local' | 'correios' | 'retirada'
export interface FreteOpcao {
  metodo: FreteMetodo; valor: number; prazo_dias?: number | null; servico?: string; estimado?: boolean
  /** Só no despacho: o serviço cotado busca o pacote no endereço de quem vende? */
  coleta?: boolean | null
  /** Só em 'local' com valor por km: os km de rota e o R$ por km. */
  distancia_km?: number | null; por_km?: number | null
  /** Só em 'retirada': onde o comprador busca. */
  endereco?: string | null
}
export interface GrupoFrete {
  usuario_vendedor_id: string | null
  grupo_vendedor_id: string | null
  opcoes: FreteOpcao[]
  itens_sem_entrega: { produto_unidade_tipo_id: string; titulo: string | null; motivo: string }[]
  itens_so_correios: string[]
}
export type CheckoutItens = { produto_unidade_tipo_id: string; quantidade: number }[]
// Phase A multi-variant create form. A listing has 1..N variants — the form
// state mirrors that as an array. The "+ adicionar variante" button pushes a
// fresh row; the trash button on a row pops it (disabled when only one row
// remains so we never end up with a zero-variant submission).
export interface NovaVariante {
  unidade: string
  quantidade_por_unidade: number | null
  rotulo: string
  preco: number | null
  quantidade_inicial: number | null
}

// ── Devolução recebida (2026-11-19) ─────────────────────────────────────────
// Arrependimento com o produto já entregue: quem vende registra que ele
// voltou (foi buscar, ou quem comprou trouxe/postou). Anotação na história do
// pedido, com foto obrigatória; não mexe no status nem no reembolso.
export type DevolucaoRecebida = { at: string | null; por: UserRef | null; nota: string | null; imagem_url: string | null }

// ── Resumo do ano para a declaração (2026-11-22) ────────────────────────────
// Somas por mês e do ano, pela data do PAGAMENTO (regime de caixa): a
// atividade rural e o carnê-leão pedem mês a mês; o MEI, o total do ano. Sob
// a lente são as vendas do grupo. Os anos oferecidos cobrem o prazo fiscal.
export interface ResumoMes { vendas: number; produtos: number; frete: number; recebido: number; devolvidas: number; devolvido: number; liquido: number }
export interface ResumoAno { ano: number; de_grupo: boolean; meses: (ResumoMes & { mes: number })[]; total: ResumoMes }

// ── Aba Entregas — fila de hand-off + histórico ─────────────────────────────
// A fila lista as compras pagas ainda não entregues (retirada / correios /
// entrega na cidade); dar baixa chama o mesmo POST /entregar do workflow de
// Vendas feitas, só que autorizado também pelo grant `entrega_* / entregar`
// do método daquele pedido. O histórico (quem entregou o quê + total a
// receber por entregador) fica atrás do sub-menu inferior, restrito a quem
// tem `gerenciar` em algum método.
export interface EntregaPendente {
  id: string; status: string; criado_em: string
  /** Quando o pedido entrou no estado em que está; é a ordem da fila. */
  estado_em?: string
  comprador: UserRef | null
  endereco: EnderecoResumo | null
  frete_metodo: string | null; frete_valor: number | null; itens_count: number
  /** Total do pedido e WhatsApp de quem comprou — "Conversar com o cliente". */
  total?: number | null
  contato_whatsapp_comprador?: string | null
  /** Reembolsar pela fila: o servidor diz quem pode, quanto foi pago e o modo do Pix. */
  pode_reembolsar?: boolean
  valor_pago?: number | null
  pagamento_modo?: string | null
  /** Correios: o recibo da postagem já está no pedido (a baixa exige). */
  comprovante_postagem?: boolean
  /** Melhor Envio: conta de quem vende conectada; etiqueta já comprada;
   *  transportadora cotada e se ela busca no endereço de quem vende. */
  melhor_envio?: boolean
  etiqueta?: boolean
  /** D117: a postagem digitada ainda vale para este pedido (antigo, ou compra de grupo). */
  balcao?: boolean
  frete_servico?: string | null
  frete_coleta?: boolean | null
  frete_rastreio?: string | null
  /** Nota anexada num pedido cotado sem seguro: a etiqueta vai custar mais que o frete. */
  seguro_fora_da_cotacao?: boolean
  frete_seguro?: boolean | null
  /** Delivery: km de rota medidos e a chamada do motoboy (null = ninguém chamado). */
  frete_distancia_km?: number | null
  motoboy?: MotoboyChamada | null
  /** Nota fiscal: quando exigida e ausente, a baixa é recusada pelo servidor. */
  nota_fiscal?: NotaFiscalDto | null
  /** Tentativas de entrega que não deram certo (mais recente primeiro). */
  tentativas?: Array<{ em: string | null; motivo: string | null; por: UserRef | null }>
  /** O que vai na sacola: nome e quantidade, sem preço. */
  itens?: Array<{ id: string; post_id?: string | null; titulo: string | null; quantidade: number; unidade: string | null; quantidade_por_unidade?: number | null; rotulo?: string | null }>
  /** Foto do pedido na conferência (só com o pedido conferido). */
  conferencia_foto?: { imagem_url: string; em: string | null; por: UserRef | null } | null
}
export interface EntregaPasso { em: string | null; por: UserRef | null }
export interface EntregaFeita {
  id: string; comprador: UserRef | null; endereco: EnderecoResumo | null
  frete_metodo: string | null; frete_valor: number | null
  frete_rastreio: string | null
  /** Filtro "Com/Sem nota fiscal" (`nota_fiscal` só vem quando há a chave). */
  nota_exigida?: boolean
  nota_anexada?: boolean
  /** Postado com etiqueta do Melhor Envio: o código se acompanha no Melhor Rastreio. */
  etiqueta?: boolean
  /** Nota fiscal anexada ao pedido: a chave de 44 dígitos e quem a anexou. */
  nota_fiscal?: { chave: string; modelo: string | null; anexada_em: string | null; por: UserRef | null } | null
  /** Correios: o que foi pago no balcão ao postar, e o recibo anexado. */
  frete_custo_real: number | null
  /** Venda de grupo: quem pagou a postagem ('membro' = do bolso, 'grupo' = caixa do grupo). */
  frete_custo_pago_por?: 'membro' | 'grupo' | null
  /** Nome do motoboy que aceitou a corrida (chamado pelo WhatsApp). */
  motoboy?: string | null
  frete_comprovante: FreteComprovante | null
  itens: { id: string; titulo: string | null; quantidade: number; unidade: string | null; quantidade_por_unidade?: number | null; rotulo?: string | null }[]
  entregue_em: string | null; entregador: UserRef | null
  workflow: { separado: EntregaPasso | null; conferido: EntregaPasso | null; entregue: EntregaPasso | null } | null
}
export interface EntregadorResumo {
  chave: string; entregador: UserRef | null; total: number
  por_metodo: Record<string, number>; a_receber: number
}
// ── Entrega não realizada ───────────────────────────────────────────────────
// Quem foi entregar não conseguiu: escolhe o motivo (e, se quiser, escreve um
// detalhe). O servidor grava a tentativa na história do pedido e avisa quem
// comprou; o pedido continua na fila.
export type MotivoNaoEntregue = 'ausente' | 'endereco_nao_encontrado' | 'recusou' | 'remarcar' | 'nao_retirou' | 'nao_postado' | 'outro'

// ── Histórico do anúncio (info icon em Meus/Nossos Anúncios) ────────────────
export interface HistoricoEvento { tipo: string; detalhe: string | null; em: string; usuario: { nome?: string | null; username_slug?: string | null } | null }

// ── Anúncios excluídos (lixeira de Meus/Nossos anúncios) ────────────────────
// GET /auth/produtos/excluidos segue a mesma lente de /meus; POST
// …/:id/restaurar exige `produtos / gerenciar` (o mesmo de excluir).
export interface AnuncioExcluido extends Produto {
  /** Por que está na lixeira (2026-10-20): carimbo de exclusão, reprovação do grupo ou estoque zerado. */
  motivo_lixeira: 'excluido' | 'reprovado' | 'esgotado'
  lixeira_em: string
  excluido_em: string | null
  excluido_motivo: string | null
  excluido_por: { id: string; nome: string | null; username_slug: string | null } | null
  reprovado_em: string | null
  reprovado_motivo: string | null
  reprovado_por: { id: string; nome: string | null; username_slug: string | null } | null
}

// ── Editar produto ──────────────────────────────────────────────────────────
// Mirrors the Anunciar-produto modal, but prefilled and saving via
// PUT /auth/produtos/:id. Existing variants carry their `id` (edited in place,
// price changes write a new price-history row, "adicionar estoque" mints units);
// new rows have a null id and are created. Removed existing variants are sent as
// `{ id, ativo: false }`. Photos are managed live against the existing listing.
export interface EditVariante {
  id: string | null
  unidade: string
  quantidade_por_unidade: number | null
  rotulo: string
  preco: number | null
  // Current available stock, editable to an absolute value (existing variants
  // reconcile to it server-side; new variants mint it).
  estoque: number | null
}

// D42: trilha do "de quem é" (GET /auth/produtos/:id/responsavel-historico),
// mostrada no modal de edição sob a lente. Falha em silêncio: é leitura extra.
export interface ResponsavelHistoricoLinha {
  id: string
  origem: 'criacao' | 'herdado' | 'edicao'
  registrado_em: string
  pessoa_nome: string | null
  responsavel: { id: string; nome: string } | null
  registrado_por: { nome?: string | null; username_slug?: string | null } | null
}

// ── Browser-back traverses the nested tabs + bottom-menu mode ────────────────
// Each user-initiated tab/mode switch (the teleported sub-tabs, the bottom
// Compra/Venda buttons, and the swipe gesture that routes through them) pushes a
// no-URL history entry tagged with the resulting snapshot — the same technique
// the modals use via useBackButtonClose. The popstate handler restores the
// snapshot the user backed into, so Back walks the tab trail before leaving
// Mercado instead of jumping straight off the page.
export interface MercadoTab { modo: 'comprar' | 'vender'; comprarView: 'produtos' | 'compras'; venderView: 'anuncios' | 'vendas' | 'aprovar' | 'entregas' | 'entregas-historico' }

/**
 * Bell → mercado deep-links land here. `?conversa=<compraId>` opens the chat
 * for that order; `?compra=<id>` is a placeholder for a future "open this
 * order" landing — for now we just switch into the "compras" view;
 * `?produto=<id>` lands from a seller's profile (UserProfile.vue) and opens
 * the product modal so the buy flow is one tap away.
 */
// ── Modal "o que aconteceu com meu pedido" ─────────────────────────────
// Aberto pelo deep-link das notificações de status (`?compra=&evento=`).
// Texto por tipo de evento; o pedido em si (itens, total, status atual) é
// lido da lista de compras já carregada.
export interface EventoPedidoInfo { icone: string; titulo: string; explicacao: string }
