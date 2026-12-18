<script setup lang="ts">
import { fraseDoSeloDeEntrega } from '../utils/seloDeEntrega'
import { NOME_DA_FEIRINHA } from '../utils/nomeDaFeirinha'
// Shared marketplace product card. Single source of truth for the card visual
// used by Mercado (the storefront grid), UserProfile (a seller's listings), and
// ProdutoDetalhe (the dedicated product page). Self-contained for the card's own
// affordances — cart stepper, inline reviews accordion, the denúncia modal and
// the "avaliar" modal — so a parent only needs to drop it in and wire the few
// navigation emits (+ "Falar no WhatsApp", which opens the seller's WhatsApp the
// parent already owns).
import { ref, computed, watch, onMounted, nextTick } from 'vue'
import { useMessage, useThemeVars } from 'naive-ui'
import { useRouter, useRoute } from 'vue-router'
import type { CarouselInst } from 'naive-ui'
import { api } from '../utils/api'
import { miniaturaDe, aoFalharMiniatura } from '../utils/miniatura'
import { useBackButtonClose } from '../utils/backButtonClose'
import { selectOnFocus } from '../utils/selectOnFocus'
import { vStepperButtonsNoFocus } from '../utils/stepperButtonsNoFocus'
import { useCartStore } from '../stores/CartStore'
import { useAuthStore } from '../stores/AuthStore'
import BotaoCompartilhar from './BotaoCompartilhar.vue'
import IconeAba from './IconeAba.vue'
import StepperCarrinho from './StepperCarrinho.vue'
import { compartilharLink } from '../utils/compartilhar'
import { linkWhatsapp } from '../utils/contatoFormat'
import { rolandoAgora, inicioDoToque, toqueValido } from '../utils/toqueSemRolagem'

interface UserRef { id: string; username_slug: string | null; nome: string | null; avatar_url: string | null }
interface ProdutoImg { id: string; imagem_url: string | null; principal: boolean }
interface ProdutoVariante {
  id: string; unidade: string | null; quantidade_por_unidade: number | null;
  rotulo: string | null; preco: number | null; disponivel: number; ativo: boolean;
}
/** Atividade (produção) de que o produto veio — a cadeia
 *  (colheita ← plantio) aparece pela `origem` na página da atividade. */
interface AtividadeRef {
  id: string; tipo: 'producao'; subtipo?: string | null; data?: string | null;
  imagem_url?: string | null; lote?: string | null; taxa_germinacao?: number | string | null
}
/** Public identity of the grupo a listing was published under. */
interface GrupoRef { id: string; nome: string | null; username_slug: string | null; logo_url?: string | null }
interface Produto {
  id: string; titulo: string | null; descricao: string | null;
  variantes?: ProdutoVariante[];
  preco_min?: number | null; preco: number | null; unidade: string | null;
  quantidade_disponivel: number;
  vendedor?: UserRef | null; grupo_vendedor?: GrupoRef | null; imagens: ProdutoImg[];
  /** D42: num anúncio de grupo, a produtora responsável (o repasse segue ela). */
  responsavel?: { id: string; nome: string; sem_conta: boolean; usuario: UserRef | null; removida?: boolean } | null;
  /** Anúncio DO GRUPO (sem produtora): a venda fica inteira com o grupo. */
  do_grupo?: boolean;
  /** Etiquetas (2026-10-26). */
  tags?: { id: string; nome: string }[];
  /** Identidade fiscal pública do dono da venda: CNPJ de empresa + município.
   *  CPF e CNPJ de MEI nunca — ficam no pedido (2026-10-31). */
  vendedor_fiscal?: { perfil_fiscal: string; documento_exibicao: string | null; razao_social: string | null; municipio: string | null } | null;
  avaliacao_media: number | null; avaliacao_count: number;
  /** Entrega: true = não perecível, pode ir pelos Correios; false/ausente =
   *  perecível, só entrega local do vendedor. */
  // Pré-venda pelo WhatsApp: número público de quem vende (grupo antes da
  // pessoa), já filtrado pelo backend; null → sem botão de falar.
  contato_whatsapp?: string | null;
  enviavel_correios?: boolean | null;
  /** Perecível (CDC art. 49): sem janela de arrependimento. */
  perecivel?: boolean | null;
  /** D80: origem animal + registro da inspeção sanitária declarado (público). */
  origem_animal?: boolean | null;
  registro_sanitario?: string | null;
  /** Disponibilidade REAL de entrega (produto × opt-in do dono da venda),
   *  calculada no backend. Ausente em respostas antigas → fallback no flag
   *  do produto. */
  entrega_correios_disponivel?: boolean | null;
  entrega_local_disponivel?: boolean | null;
  entrega_retirada_disponivel?: boolean | null;
  /** O comprador tinha localização pinada quando a vitrine foi montada? Se
   *  não, os dois métodos presenciais não puderam ser conferidos contra a
   *  área atendida e o selo diz "a confirmar". */
  entrega_local_confirmada?: boolean | null;
  /** Proveniência N:N (2026-09-06): várias atividades por anúncio. */
  atividade_ids?: string[];
  atividades?: AtividadeRef[];
}
/** `kind` = tipo da atividade; a navegação vai sempre para /atividades/:id. */
interface ProvSlide { kind: 'producao'; id: string; imagem_url: string | null; label: string }
interface AvalComentario { id: string; comentario: string; autor: UserRef | null }
interface AvalItem { id: string; nota: number; autor: UserRef | null; comentarios: AvalComentario[] }
interface Avaliacoes { media: number | null; total: number; avaliacoes: AvalItem[] }

const props = withDefaults(defineProps<{
  produto: Produto
  // Buyer/seller gating for the inline "Sua nota" rating widget. Defaults match
  // a logged-in non-buyer viewing someone else's listing.
  comprou?: boolean
  isOwn?: boolean
  minhaNota?: number
  // Feature toggles so the detail page can keep its own buy flow / read-only
  // reviews while still using the same card shell.
  showSeller?: boolean
  /** "Nossos anúncios" (2026-10-26): mostra o lápis das etiquetas e emite `editar-tags`. */
  tagsEditaveis?: boolean
  /** Feed com filtro por etiqueta (2026-11-28): tocar na etiqueta pergunta se
   *  quer ver só os anúncios dela e, no sim, emite `filtrar-etiqueta`. */
  etiquetasFiltram?: boolean
  showDenounce?: boolean
  showFalar?: boolean
  showAvaliar?: boolean
  showReviews?: boolean
  showStepper?: boolean
  // Botão azul "Compartilhar" (o mesmo das vitrines) no cabeçalho do card:
  // manda o link da VITRINE do dono da venda (grupo, se o anúncio é do
  // grupo; senão a pessoa) com `?produto=<id>` — quem abre cai na vitrine já
  // rolada até este anúncio. Ligado só na feirinha; some quando o dono não
  // tem endereço público (sem slug).
  showCompartilhar?: boolean
  // Compartilhar manda o link da PÁGINA do anúncio (/produto/:id) em vez do
  // da vitrine com `?produto=`. É o que a área deslogada usa: a página do
  // anúncio é pública e é a "casa" dele para quem ainda não tem conta.
  compartilharPagina?: boolean
  // Vitrine de grupo em que o card está (slug, GrupoPublico). Quando o grupo
  // do card é o dono da própria página, o nome dele fica BRANCO em vez do
  // azul de link — tocar nele só levaria à mesma tela — e o azul passa para
  // o nome da produtora, que ali é o único toque que leva a outro perfil.
  grupoDaPagina?: string | null
  // Linha "N disponíveis / esgotado" logo abaixo do preço. Ligada por padrão
  // (feirinha, vitrines públicas, detalhe); desligada onde o card já traz o
  // estoque de outro jeito (Nossos anúncios, fila de aprovação).
  showEstoque?: boolean
  // When false the title + carousel stop emitting `ver-produto` (e.g. on the
  // detail page itself, where there's nowhere further to navigate).
  clickable?: boolean
  // Slide the carousel opens on (0-based, photos first, then provenance
  // slides). Used by the storefront's return-to-card restore so coming back
  // from an atividade (produção) shows the slide that was tapped.
  initialSlide?: number
  // D120: o card pede a MINIATURA das fotos (o feed). Na página do anúncio,
  // onde a foto é o assunto, liga-se isto para vir a foto inteira.
  fotoInteira?: boolean
}>(), {
  comprou: false,
  isOwn: false,
  minhaNota: 0,
  showSeller: true,
  tagsEditaveis: false,
  etiquetasFiltram: false,
  showDenounce: true,
  showFalar: true,
  showAvaliar: true,
  showReviews: true,
  showStepper: true,
  showCompartilhar: false,
  showEstoque: true,
  clickable: true,
  initialSlide: 0,
  grupoDaPagina: null,
  compartilharPagina: false,
})

const emit = defineEmits<{
  (e: 'editar-tags', produto: Produto): void
  (e: 'filtrar-etiqueta', nome: string): void
  (e: 'ver-produto', id: string): void
  (e: 'ver-provenancia', payload: { kind: ProvSlide['kind']; id: string }): void
  (e: 'go-vendedor', vendedor: UserRef | null): void
  (e: 'go-grupo', grupo: GrupoRef | null): void
  // Fired after a successful rating so the parent can re-seed any list it holds.
  (e: 'avaliado', payload: { id: string; media: number | null; total: number; nota: number }): void
}>()

const cartStore = useCartStore()
const authStore = useAuthStore()

// Link da vitrine do dono da venda com o anúncio marcado. Grupo antes da
// pessoa: quando o anúncio foi publicado em nome do grupo, a vitrine do grupo
// é a "casa" dele (e é o que as duas vitrines já entendem em `?produto=`).
const linkCompartilhar = computed<string | null>(() => {
  if (props.compartilharPagina) return `${window.location.origin}/produto/${encodeURIComponent(props.produto.id)}`
  const g = props.produto.grupo_vendedor?.username_slug
  const u = props.produto.vendedor?.username_slug
  const base = g ? `/g/${encodeURIComponent(g)}` : u ? `/u/${encodeURIComponent(u)}` : null
  if (!base) return null
  return `${window.location.origin}${base}?produto=${encodeURIComponent(props.produto.id)}`
})

async function compartilharProduto() {
  const url = linkCompartilhar.value
  if (!url) return
  const quem = props.produto.grupo_vendedor?.nome ?? nomeUser(props.produto.vendedor ?? null)
  const titulo = props.produto.titulo ?? 'Anúncio'
  const r = await compartilharLink({ titulo, texto: `${titulo}, de ${quem} na ${NOME_DA_FEIRINHA}:`, url })
  if (r === 'copiado') message.success('Link copiado! É só colar no WhatsApp.')
  else if (r === 'falhou') message.info(url, { duration: 10000 })
}
const message = useMessage()
const router = useRouter()
const route = useRoute()

// "Ir para o carrinho" (logado, abaixo do stepper) — o mesmo botão da página
// do anúncio e o mesmo gesto do CartIcon do top menu: marca a intenção ANTES
// de navegar (o modal mora em Mercado.vue e abre assim que a view monta).
function irParaCarrinho() {
  // Deslogado: a prévia do carrinho de visitante (CarrinhoVisitante.vue).
  if (!authStore.isAuthenticated) { cartStore.showPrevia = true; return }
  cartStore.showModal = true
  if (route.name !== 'mercado') void router.push({ name: 'mercado' })
}

// Cart steppers accept both the +/- buttons and direct typing; `inputmode:
// 'numeric'` pops the number pad on mobile so a quantity can be entered straight
// from the keypad instead of tapping + many times. The pad only comes up when
// the number itself is tapped: `v-stepper-buttons-no-focus` keeps + and − from
// focusing the field.
const numericKeypadInput = { inputmode: 'numeric' } as const

function formatBRL(v: number | null | undefined): string {
  return v == null ? '—' : v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
}
/**
 * Linha sob o nome: CNPJ de empresa + município (ambos opcionais). Sem rótulo
 * de perfil fiscal (2026-10-31): "MEI"/"produtor rural" expunham a situação
 * de uma pessoa física, e "emite nota fiscal" soava como promessa — se a venda
 * tem nota, quem diz é o bloco "Nota fiscal" do pedido, venda a venda.
 */
const linhaFiscal = computed(() => {
  const f = props.produto.vendedor_fiscal
  if (!f) return null
  return [f.documento_exibicao, f.municipio].filter(Boolean).join(' · ') || null
})

/** Produtora responsável num anúncio de grupo; o grupo quando "do grupo"; senão quem publicou. */
const pessoaDoCard = computed<UserRef | null>(() => {
  const p = props.produto
  if (p.grupo_vendedor) {
    if (p.do_grupo) return { id: p.grupo_vendedor.id, nome: p.grupo_vendedor.nome, username_slug: null, avatar_url: p.grupo_vendedor.logo_url ?? null }
    if (p.responsavel) return p.responsavel.usuario ?? { id: p.responsavel.id, nome: p.responsavel.nome, username_slug: null, avatar_url: null }
  }
  return p.vendedor ?? null
})
function nomeUser(u: UserRef | null | undefined): string {
  return u?.nome ?? u?.username_slug ?? 'usuário'
}
function initialsFromUser(u: UserRef | null | undefined): string {
  const name = u?.nome ?? u?.username_slug ?? ''
  if (!name) return '?'
  const parts = name.trim().split(/\s+/).filter(Boolean)
  const first = parts[0]?.[0] ?? ''
  const second = parts[1]?.[0] ?? ''
  return ((first + second) || first || '?').toUpperCase()
}

// Posiciona o carrossel no slide pedido (restauração "voltar para o card").
// Imperativo via to(), não default-index: o n-carousel calcula o índice
// inicial no PRÓPRIO setup, antes de qualquer slide se registrar (totalView
// ainda é 0), então um default-index > 0 não sobrevive à inicialização.
const carouselRef = ref<CarouselInst | null>(null)
onMounted(() => {
  if (props.initialSlide > 0) {
    void nextTick(() => carouselRef.value?.to(props.initialSlide))
  }
})

// Provenance entries rendered as extra carousel slides (each previews the linked
// record's first photo under a shaded overlay).
const ROTULO_ATIVIDADE: Record<ProvSlide['kind'], string> = { producao: 'Clique para ver a produção' }
const provSlides = computed<ProvSlide[]>(() =>
  // 2026-11-29: produção sem foto não vira slide (o servidor já não deixa
  // vincular; isto cobre vínculos antigos).
  (props.produto.atividades ?? []).filter((a) => !!a.imagem_url).map((a) => ({ kind: a.tipo, id: a.id, imagem_url: a.imagem_url ?? null, label: ROTULO_ATIVIDADE[a.tipo] ?? 'Ver atividade' })),
)

const podeFalar = computed(() =>
  // vendedor.id is a uuid string while authStore.user.id is numeric, so compare
  // their string forms to decide "is this the viewer's own listing".
  props.showFalar && !!props.produto.vendedor?.id
  && String(props.produto.vendedor.id) !== String(authStore.user?.id),
)
const variantesCount = computed(() => props.produto.variantes?.length ?? 0)

// ── Pré-venda: só WhatsApp (o chat interno saiu em 2026-10-11) ─────────────
// É onde as pessoas estão, e a conversa de antes da venda ("tem amanhã?")
// não precisa de registro. Sem número público, o card não mostra o botão.
const whatsappVendedor = computed(() => props.produto.contato_whatsapp?.trim() || null)
function falarComVendedor() {
  const numero = whatsappVendedor.value
  if (!numero) return
  const titulo = props.produto.titulo ?? 'seu anúncio'
  const link = `${window.location.origin}/produto/${encodeURIComponent(props.produto.id)}`
  const texto = `Oi! Vi "${titulo}" na ${NOME_DA_FEIRINHA} e queria saber mais: ${link}`
  window.open(`${linkWhatsapp(numero)}?text=${encodeURIComponent(texto)}`, '_blank', 'noopener')
}

/**
 * What one unit of a price actually is — "0,2 kg", "1 maço", "500 g".
 *
 * The unit alone was ambiguous for any variant that isn't exactly 1 of it: a
 * 500 g pack rendered as "R$ 5,00 / g", reading as a per-gram price when it is
 * the price of the pack. `quantidade_por_unidade` is what disambiguates it.
 *
 * pt-BR formatting with trailing zeros trimmed, so 1 stays "1" rather than
 * "1,000" and 0.2 reads "0,2".
 */
function packLabel(v: ProdutoVariante | null | undefined): string {
  const unidade = v?.unidade ?? props.produto.unidade ?? 'un'
  const qtd = v?.quantidade_por_unidade
  if (qtd == null || !Number.isFinite(Number(qtd))) return unidade
  return `${Number(qtd).toLocaleString('pt-BR', { maximumFractionDigits: 3 })} ${unidade}`
}

/** Single-variant card: the only pack there is. */
const unidadeLabel = computed(() => packLabel(props.produto.variantes?.[0]))

// Selo de entrega: Correios só com o opt-in do dono da venda; entrega local
// só quando o dono a oferece. Fallback nos flags antigos quando o backend
// ainda não manda os campos calculados.
const entregaCorreios = computed(() =>
  props.produto.entrega_correios_disponivel ?? Boolean(props.produto.enviavel_correios),
)
const entregaLocal = computed(() => props.produto.entrega_local_disponivel ?? true)
const entregaRetirada = computed(() => props.produto.entrega_retirada_disponivel === true)
// Entrega local e retirada no local só valem na área que o vendedor declarou
// atender, então dependem de saber a cidade do comprador. Sem pin o backend
// devolve entrega_local_confirmada = false e o selo se declara provisório em
// vez de prometer um método que o checkout pode recusar.
const entregaLocalConfirmada = computed(() => props.produto.entrega_local_confirmada !== false)
// Frase do selo: a mesma função do cartão de outra feirinha (CartaoFederado).
const entregaLabel = computed(() => fraseDoSeloDeEntrega({
  correios: entregaCorreios.value,
  local: entregaLocal.value,
  retirada: entregaRetirada.value,
  confirmada: entregaLocalConfirmada.value,
}))
/** Há método presencial no selo cuja cobertura ainda não foi conferida? */
const entregaAConfirmar = computed(
  () => !entregaLocalConfirmada.value && (entregaLocal.value || entregaRetirada.value),
)

/**
 * Multi-variant card: the pack the "desde" price refers to, i.e. the CHEAPEST
 * variant — not `variantes[0]`, which is merely the first listed and may be a
 * different size entirely. Picking the wrong one would attach a real price to
 * the wrong quantity, which is worse than showing none.
 */
const unidadeLabelMin = computed(() => {
  const comPreco = (props.produto.variantes ?? []).filter((v) => v?.preco != null)
  if (comPreco.length === 0) return packLabel(props.produto.variantes?.[0])
  return packLabel(comPreco.reduce((a, b) => (Number(b.preco) < Number(a.preco) ? b : a)))
})

function onVerProduto() {
  // Encostar o dedo para parar a rolagem não é escolher o produto.
  if (props.clickable && !rolandoAgora()) emit('ver-produto', props.produto.id)
}

// ── Toque nos slides do carrossel ────────────────────────────────────────────
// Um "toque" é pointerdown + pointerup do mesmo ponteiro no mesmo lugar (até
// 12 px). Arrastar para trocar de slide passa de 12 px e é ignorado; rolar a
// página vira `pointercancel`, que não chega aqui. Serve para mouse e dedo.
// Encostar o dedo para PARAR uma rolagem com impulso não move o dedo na tela
// (quem se move é a página): por isso o toque também é descartado se a tela
// estava rolando quando o dedo encostou, ou rolou até ele sair (2026-10-31).
// Sem limite de tempo de propósito: navegadores com proteção de privacidade
// arredondam `Date.now()`/`performance.now()` (até 1 s) e um toque normal
// viraria "toque longo". Ver o comentário no template sobre o `click`.
const toque = { x: 0, y: 0, id: -1, marca: inicioDoToque() }
function toqueInicio(e: PointerEvent) {
  toque.x = e.clientX; toque.y = e.clientY; toque.id = e.pointerId
  toque.marca = inicioDoToque()
}
function toqueFim(e: PointerEvent, acao: () => void) {
  if (e.pointerId !== toque.id) return
  toque.id = -1
  const moveu = Math.hypot(e.clientX - toque.x, e.clientY - toque.y) > 12
  if (!moveu && toqueValido(toque.marca)) acao()
}

// ── Cart stepper ────────────────────────────────────────────────────────────
// Sinais + e − em texto, negrito e no MESMO azul do botão Compartilhar: a cor
// `info` do tema do Naive (a que pinta o n-button type="info" quaternary), lida
// do tema em vez de fixada em hex para seguir qualquer ajuste de tema. Inline
// porque o picker de opções é teleportado para o body, fora do CSS escopado.
const themeVars = useThemeVars()
const estiloSinal = computed(() => ({ color: themeVars.value.infoColor }))
// Mesmo azul para o que é clicável no card e não é botão (nome do grupo).
// Na própria vitrine do grupo o nome é o título da página repetido: fica
// branco, sem cara de link.
const estiloLink = estiloSinal
// O mesmo branco do título do perfil (.seller-nome / .ph-nome: 82%).
const BRANCO = { color: 'rgba(255, 255, 255, 0.82)' }
const estiloNomeGrupo = computed(() => {
  const slug = props.produto.grupo_vendedor?.username_slug
  if (!slug) return undefined
  return slug === props.grupoDaPagina ? BRANCO : estiloLink.value
})
// Nome da produtora: branco no Mercado (o azul é do grupo logo abaixo), mas
// na vitrine do próprio grupo (2026-10-31) o grupo fica branco e a produtora
// clicável é quem recebe o azul `info` do Compartilhar — a cor de "leva a
// outro perfil" em todo o app. Sem perfil (sem slug), continua branca.
const estiloNomeVendedor = computed(() => {
  if (!props.grupoDaPagina || !pessoaDoCard.value?.username_slug) return undefined
  return estiloLink.value
})
// The cart is keyed by VARIANT, so every add has to name one. Single-variant
// listings pick it implicitly; multi-variant ones ask, via the modal below.
async function setQuantidadeVariante(variante: ProdutoVariante, v: number | null) {
  // Deslogado, o CartStore guarda a linha no aparelho (carrinho de visitante).
  const produto = props.produto
  const anterior = cartStore.quantityOf(variante.id)
  const res = await cartStore.setQuantity(
    { id: produto.id, titulo: produto.titulo, vendedor: produto.vendedor ?? null, grupo_vendedor: produto.grupo_vendedor ?? null, perecivel: produto.perecivel ?? null, vendedor_perfil_fiscal: produto.vendedor_fiscal?.perfil_fiscal ?? null },
    {
      id: variante.id, unidade: variante.unidade,
      quantidade_por_unidade: variante.quantidade_por_unidade,
      rotulo: variante.rotulo, preco: variante.preco, disponivel: variante.disponivel,
    },
    v,
  )
  if (!res.ok) {
    // `avisado`: o CartStore já abriu o modal "Só a pessoa física pode comprar".
    if (!res.avisado) message.error(res.error ?? 'Não foi possível atualizar o carrinho')
    return
  }
  // Feedback on every direction, not just adds: in the picker several packs of
  // the same listing sit side by side, so a silent decrease leaves the shopper
  // unsure whether the tap registered on the row they meant.
  const depois = typeof v === 'number' && Number.isFinite(v) ? Math.max(0, Math.floor(v)) : 0
  // Name the pack only when there is more than one — otherwise the message for
  // an ordinary single-variant card would gain noise it doesn't need.
  const alvo = variantesCount.value > 1
    ? `"${produto.titulo ?? 'Item'}" (${packLabel(variante)})`
    : `"${produto.titulo ?? 'Item'}"`
  if (depois > anterior) {
    message.success(`${alvo} adicionado ao carrinho`)
  } else if (depois === 0 && anterior > 0) {
    message.warning(`${alvo} removido do carrinho`)
  } else if (depois < anterior) {
    message.info(`${alvo} — quantidade reduzida para ${depois}`)
  }
}

const stepperValue = computed(() =>
  cartStore.quantityOf(props.produto.variantes?.[0]?.id ?? props.produto.id),
)
async function onStepperChange(v: number | null) {
  const variante = props.produto.variantes?.[0]
  if (!variante) return
  await setQuantidadeVariante(variante, v)
}

// ── Variant picker (multi-variant listings) ─────────────────────────────────
// Opened from the card instead of routing to the detail page: a route change
// drops the shopper out of the shelf and loses their scroll position, and each
// variant is its own cart line anyway, so several packs can be added in one
// visit. Back closes it, like every other modal here.
const showVariantesModal = ref(false)
useBackButtonClose(showVariantesModal)
function abrirVariantes() {
  showVariantesModal.value = true
}

/** Units of this listing already in the cart, summed across every variant. */
const totalNoCarrinho = computed(() =>
  (props.produto.variantes ?? []).reduce((s, v) => s + cartStore.quantityOf(v.id), 0),
)
function quantidadeDe(v: ProdutoVariante): number { return cartStore.quantityOf(v.id) }
function precoDe(v: ProdutoVariante): string { return formatBRL(v.preco) }

// ── Inline reviews accordion (lazy-loaded on first expand) ───────────────────
const reviewsAberto = ref(false)
const reviews = ref<Avaliacoes | null>(null)
const loadingReviews = ref(false)
const minhaNotaLocal = ref(props.minhaNota)
watch(() => props.minhaNota, (v) => { minhaNotaLocal.value = v })

async function toggleReviews() {
  const open = !reviewsAberto.value
  reviewsAberto.value = open
  if (open && !reviews.value) {
    loadingReviews.value = true
    try {
      const r = await api.get(`/auth/produtos/${props.produto.id}/avaliacoes`)
      if (r.ok) {
        const data = await r.json() as Avaliacoes
        reviews.value = data
        const mine = data.avaliacoes.find((a) => a.autor?.id === authStore.user?.id)
        if (mine) minhaNotaLocal.value = mine.nota
      }
    } catch { /* swallow — the empty state will render */ }
    finally { loadingReviews.value = false }
  }
}

// ── Denúncia modal ───────────────────────────────────────────────────────────
// Etiquetas do card (2026-11-28): no máximo 4, duas por linha, encostadas à
// direita. Anúncio antigo com mais mostra só as 4 primeiras.
const linhasDeTags = computed(() => {
  const t = (props.produto.tags ?? []).slice(0, 4)
  return [t.slice(0, 2), t.slice(2, 4)].filter((l) => l.length > 0)
})
// Tocar numa etiqueta (só nos feeds com filtro) pergunta antes de filtrar.
const etiquetaParaFiltrar = ref<string | null>(null)
const showFiltrarEtiquetaModal = ref(false)
useBackButtonClose(showFiltrarEtiquetaModal)
function perguntarFiltroDaEtiqueta(nome: string) {
  if (!props.etiquetasFiltram) return
  etiquetaParaFiltrar.value = nome
  showFiltrarEtiquetaModal.value = true
}
function confirmarFiltroDaEtiqueta() {
  showFiltrarEtiquetaModal.value = false
  if (etiquetaParaFiltrar.value) emit('filtrar-etiqueta', etiquetaParaFiltrar.value)
}

const showDenunciaModal = ref(false)
// Phone/browser Back closes the denúncia modal instead of navigating away.
useBackButtonClose(showDenunciaModal)
const denunciaMotivo = ref<'ofensivo' | 'sementes_ilegais' | 'outro' | null>(null)
const denunciaDetalhe = ref('')
const denunciando = ref(false)
function abrirDenuncia() {
  denunciaMotivo.value = null
  denunciaDetalhe.value = ''
  showDenunciaModal.value = true
}
async function confirmarDenuncia() {
  // Logged-out visitor (public profile/storefront) — reporting requires an account.
  if (!authStore.isAuthenticated) { message.info('Faça login para poder denunciar'); return }
  if (!denunciaMotivo.value) return
  denunciando.value = true
  try {
    const res = await api.post(`/auth/produtos/${props.produto.id}/denuncias`, {
      motivo: denunciaMotivo.value,
      detalhe: denunciaDetalhe.value.trim() || null,
    })
    if (res.ok) {
      message.success('Denúncia enviada. Obrigado pela contribuição.')
      showDenunciaModal.value = false
    } else {
      const body = await res.json().catch(() => ({}))
      message.error(body?.error ?? 'Não foi possível enviar a denúncia')
    }
  } catch {
    message.error('Erro de conexão')
  } finally {
    denunciando.value = false
  }
}

// ── "Avaliar produto" modal ──────────────────────────────────────────────────
const showAvaliarModal = ref(false)
const avaliarNota = ref(0)
const avaliarComentario = ref('')
const enviandoAvaliacao = ref(false)
function abrirAvaliarModal(nota: number) {
  if (!nota) return
  avaliarNota.value = nota
  avaliarComentario.value = ''
  showAvaliarModal.value = true
}
async function confirmarAvaliacao() {
  const nota = avaliarNota.value
  if (!nota) return
  enviandoAvaliacao.value = true
  try {
    const res = await api.post(`/auth/produtos/${props.produto.id}/avaliacoes`, { nota })
    if (!res.ok) { message.error('Não foi possível avaliar'); return }
    const updated = await res.json() as Avaliacoes
    minhaNotaLocal.value = nota
    // The produto object is shared by reference with the parent's list, so
    // patching it in place updates the card's "★ X (Y)" summary everywhere.
    props.produto.avaliacao_media = updated.media
    props.produto.avaliacao_count = updated.total
    reviews.value = null // drop cache so the next expand re-fetches with the new entry

    const texto = avaliarComentario.value.trim()
    if (texto) {
      const mine = updated.avaliacoes.find((a) => a.autor?.id === authStore.user?.id)
      if (mine) {
        const r = await api.post(`/auth/avaliacoes/${mine.id}/comentarios`, { comentario: texto })
        if (!r.ok) { message.warning('Avaliação salva, mas o comentário falhou'); return }
      }
    }
    const stars = '★'.repeat(nota)
    const mediaTxt = updated.media != null ? ` — média ${updated.media.toFixed(1)} (${updated.total})` : ''
    message.success(`Avaliação salva: ${stars}${mediaTxt}`)
    emit('avaliado', { id: props.produto.id, media: updated.media, total: updated.total, nota })
    showAvaliarModal.value = false
  } catch {
    message.error('Erro de conexão')
  } finally {
    enviandoAvaliacao.value = false
  }
}
</script>

<template>
  <div class="produto-card">
    <!-- Denounce affordance, pinned to the top-right corner. -->
    <n-button
      v-if="showDenounce"
      text
      size="small"
      type="error"
      class="denunciar-icon-btn"
      title="Denunciar este produto"
      @click.stop="abrirDenuncia"
    >
      <template #icon>
        <n-icon :size="22">
          <svg viewBox="0 0 24 24"><path fill="currentColor" d="M13,14H11V10H13M13,18H11V16H13M12,2A10,10 0 0,0 2,12A10,10 0 0,0 12,22A10,10 0 0,0 22,12A10,10 0 0,0 12,2Z"/></svg>
        </n-icon>
      </template>
    </n-button>
    <!-- Canto superior direito para quem gerencia o anúncio (Meus/Nossos
         anúncios): status + histórico/editar/excluir. Mesmo lugar do
         "denunciar" da vitrine — os dois nunca aparecem juntos. -->
    <div v-if="$slots.corner" class="produto-corner">
      <slot name="corner" />
    </div>

    <!-- Seller header — avatar + name, clickable to the seller's profile. -->
    <!-- Quem aparece (2026-10-26): num anúncio de grupo é a PRODUTORA
         responsável — não quem apertou "publicar" (a gestora publica em
         nome de todas; o repasse segue a produtora). "Do grupo" mostra o
         próprio grupo. Anúncio pessoal: quem publicou, como sempre. -->
    <div
      v-if="showSeller"
      class="produto-seller"
      :class="{ 'is-link': !!pessoaDoCard?.username_slug }"
      data-test="produto-seller"
      @click="emit('go-vendedor', pessoaDoCard)"
    >
      <n-avatar
        v-if="pessoaDoCard?.avatar_url"
        round
        :size="28"
        class="seller-avatar"
        :src="pessoaDoCard.avatar_url"
        object-fit="cover"
      />
      <n-avatar v-else round :size="28" class="seller-avatar">{{ initialsFromUser(pessoaDoCard) }}</n-avatar>
      <div class="produto-seller-textos">
        <span class="produto-seller-nome" :style="estiloNomeVendedor" data-test="produto-seller-nome">{{ nomeUser(pessoaDoCard) }}</span>
        <!--
          Grupo credit — the listing was published under a grupo's name, so say
          so beneath the human who listed it. `.stop` because the whole seller
          header is itself a link to the seller.
        -->
        <!-- Nome do grupo em azul `info` (o mesmo do Compartilhar) quando é
             clicável e leva à vitrine do grupo; sem vitrine, fica neutro. -->
        <a
          v-if="produto.grupo_vendedor"
          class="produto-grupo-nome"
          :class="{ 'is-link': !!produto.grupo_vendedor.username_slug }"
          :style="estiloNomeGrupo"
          @click.stop="emit('go-grupo', produto.grupo_vendedor ?? null)"
        >{{ produto.grupo_vendedor.nome ?? 'Grupo' }}</a>
        <!-- "Vendido por {nome} · {CNPJ} · {município}": quem responde pela
             venda. CPF e CNPJ de MEI não aparecem aqui; vão no pedido. -->
        <span v-if="linhaFiscal" class="produto-seller-fiscal">{{ linhaFiscal }}</span>
      </div>
    </div>

    <!-- Photo carousel + provenance slides. -->
    <n-carousel
      v-if="produto.imagens.length > 0 || provSlides.length > 0"
      ref="carouselRef"
      :show-dots="(produto.imagens.length + provSlides.length) > 1"
      :show-arrow="(produto.imagens.length + provSlides.length) > 1"
      :autoplay="false"
      class="produto-carousel carousel-fit"
    >
      <!-- Toque nos slides por eventos de ponteiro, NÃO por `click`: o
           n-carousel captura o click e o engole enquanto acha que está "em
           transição" — e, no celular, quando o dedo arrasta o slide até o
           fim, a animação final não roda, o `transitionend` nunca chega e
           esse estado fica preso para sempre (naive-ui 2.44, Carousel.mjs,
           translateTo/onCarouselItemClick). Resultado: "clico várias vezes
           em Ver plantio e não funciona". pointerup passa ao largo disso. -->
      <div
        v-for="img in produto.imagens"
        :key="img.id"
        class="produto-carousel-slide carousel-fit-slide"
        @pointerdown="toqueInicio"
        @pointerup="toqueFim($event, onVerProduto)"
      >
        <!-- D120: no feed, a miniatura, pedida só quando o cartão chega perto
             da tela; sem miniatura (foto antiga), cai na foto inteira. -->
        <img
          :src="fotoInteira ? (img.imagem_url ?? '') : miniaturaDe(img.imagem_url)"
          :alt="produto.titulo ?? 'Produto'"
          loading="lazy" decoding="async"
          @error="aoFalharMiniatura($event, img.imagem_url)"
        />
      </div>
      <div
        v-for="s in provSlides"
        :key="s.kind"
        class="produto-carousel-slide carousel-fit-slide produto-prov-slide"
        @pointerdown="toqueInicio"
        @pointerup="toqueFim($event, () => emit('ver-provenancia', { kind: s.kind, id: s.id }))"
      >
        <img v-if="s.imagem_url" :src="fotoInteira ? s.imagem_url : miniaturaDe(s.imagem_url)" :alt="s.label" loading="lazy" decoding="async" @error="aoFalharMiniatura($event, s.imagem_url)" />
        <div v-else class="produto-prov-noimg" />
        <div class="produto-prov-overlay">
          <!-- Ícone e rótulo no MESMO azul `info` do botão Compartilhar,
               lido do tema: é um toque que leva a outra tela. O n-icon não
               repassa `style` (inheritAttrs: false), por isso a prop `color`. -->
          <n-icon :size="52" :color="themeVars.infoColor" class="produto-prov-icon">
            <!-- O glifo de "Minha produção" (planta no solo), o mesmo da aba e do
                 card da produção: o toque leva para lá (2026-10-31). -->
            <IconeAba nome="plantas" />
          </n-icon>
          <span class="produto-prov-label" :style="estiloLink">{{ s.label }}</span>
        </div>
      </div>
    </n-carousel>
    <div v-else class="produto-carousel produto-carousel-empty" @click="onVerProduto">
      <span class="produto-emoji">🧺</span>
    </div>

    <div class="produto-info">
      <!-- Linha de ações acima do título: "Falar com vendedor" à esquerda,
           "Compartilhar" (e a ação extra da página de detalhe) à direita. -->
      <div v-if="(podeFalar && whatsappVendedor) || (showCompartilhar && linkCompartilhar) || $slots['title-action']" class="produto-acoes-row">
        <!-- Mesma cor e peso do Compartilhar ao lado (azul quaternário): as
             duas são ações do anúncio; a principal do card é o carrinho. -->
        <n-button
          v-if="podeFalar && whatsappVendedor"
          size="small"
          type="info"
          quaternary
          class="falar-vendedor"
          title="Abre o WhatsApp de quem vende com o link deste anúncio"
          @click.stop="falarComVendedor"
        >
          <template #icon>
            <n-icon><svg viewBox="0 0 24 24"><path fill="currentColor" d="M12.04 2C6.58 2 2.13 6.45 2.13 11.91c0 1.75.46 3.45 1.32 4.95L2.05 22l5.25-1.38c1.45.79 3.08 1.21 4.74 1.21 5.46 0 9.91-4.45 9.91-9.91S17.5 2 12.04 2m.01 1.67c4.55 0 8.24 3.7 8.24 8.24 0 4.55-3.7 8.24-8.24 8.24-1.48 0-2.93-.39-4.19-1.15l-.3-.17-3.12.82.83-3.04-.2-.32a8.19 8.19 0 0 1-1.26-4.38c0-4.54 3.7-8.24 8.24-8.24M8.53 7.33c-.16 0-.43.06-.66.31-.22.25-.87.86-.87 2.07 0 1.22.89 2.39 1 2.56.14.17 1.76 2.67 4.25 3.73.59.27 1.05.42 1.41.53.59.19 1.13.16 1.56.1.48-.07 1.46-.6 1.67-1.18.21-.58.21-1.07.15-1.18-.07-.1-.23-.16-.48-.27-.25-.14-1.47-.74-1.69-.82-.23-.08-.37-.12-.56.12-.16.25-.64.81-.78.97-.15.17-.29.19-.53.07-.26-.13-1.06-.39-2-1.23-.74-.66-1.23-1.47-1.38-1.72-.12-.24-.01-.39.11-.5.11-.11.27-.29.37-.44.13-.14.17-.25.25-.41.08-.17.04-.31-.02-.43-.06-.11-.56-1.35-.77-1.84-.2-.48-.4-.42-.56-.43-.14 0-.3-.01-.47-.01"/></svg></n-icon>
          </template>
          Falar no WhatsApp
        </n-button>
        <div class="produto-acoes-direita">
          <div v-if="showCompartilhar && linkCompartilhar" class="produto-compartilhar">
            <BotaoCompartilhar titulo="Compartilhar este anúncio" @click="compartilharProduto" />
          </div>
          <!-- Optional action beside the title (e.g. the detail page's share button). -->
          <slot name="title-action" />
        </div>
      </div>
      <!-- D80 (2026-11-01): produto de origem animal mostra o registro da inspeção
           sanitária declarado por quem vende — é o que o comprador confere. -->
      <div v-if="produto.origem_animal && produto.registro_sanitario" class="produto-entrega produto-inspecao" data-test="produto-inspecao">
        <span>Inspeção sanitária: <strong>{{ produto.registro_sanitario }}</strong></span>
      </div>
      <div class="produto-titulo-row">
        <div class="produto-titulo" :class="{ clickable }" @click="onVerProduto">
          {{ produto.titulo ?? 'Produto' }}
        </div>
      </div>
      <!-- Preço à esquerda e quanto ainda tem à direita, na mesma linha. -->
      <div class="produto-preco-row">
        <div class="produto-preco">
          <template v-if="variantesCount > 1">
            <span class="produto-preco-desde">desde</span>
            {{ formatBRL(produto.preco_min) }}<span class="produto-unidade"> / {{ unidadeLabelMin }} · {{ variantesCount }} opções</span>
          </template>
          <template v-else>
            {{ formatBRL(produto.preco) }}<span class="produto-unidade"> / {{ unidadeLabel }}</span>
          </template>
        </div>
        <!--
          Quanto ainda tem. O stepper já limitava pelo estoque, mas em silêncio:
          o comprador só descobria o teto quando o "+" parava de responder.
          Com várias opções o número é a soma; o detalhe por opção fica no
          seletor de variantes.
        -->
        <div v-if="showEstoque" class="produto-estoque" :class="{ 'produto-estoque-esgotado': produto.quantidade_disponivel < 1 }" data-test="produto-estoque">
          <template v-if="produto.quantidade_disponivel < 1">esgotado</template>
          <template v-else-if="variantesCount > 1">{{ produto.quantidade_disponivel }} disponíveis no total</template>
          <template v-else>{{ produto.quantidade_disponivel }} {{ produto.quantidade_disponivel === 1 ? 'disponível' : 'disponíveis' }}</template>
        </div>
      </div>

      <p v-if="produto.descricao" class="produto-descricao">{{ produto.descricao }}</p>

      <!--
        Abaixo da descrição, junto das etiquetas (2026-11-28; antes ficava acima do título): como o produto chega ao comprador. Correios só aparece quando o
        PRODUTO é enviável (não perecível) E o dono da venda (grupo num
        anúncio grupo-branded, senão o vendedor) fez o opt-in envio_correios;
        entrega local só quando o dono a oferece — vem do backend em
        entrega_correios_disponivel / entrega_local_disponivel (fallback para
        o flag do produto em respostas antigas).

        Entrega local e RETIRADA NO LOCAL são regionais: valem só nas cidades
        que o vendedor/grupo atende. Com a localização do comprador pinada o
        backend já filtra os dois aqui, casando com o que o checkout aceita;
        sem pin ele marca entrega_local_confirmada = false e o selo avisa que
        depende do endereço, em vez de prometer.
      -->
      <div class="produto-entrega produto-entrega-envio" data-test="produto-envio">
        <span>
          {{ entregaLabel }}
          <span v-if="entregaAConfirmar" class="produto-entrega-nota">· a confirmar pela sua cidade</span>
          <!-- Perecível é o campo declarado no anúncio (CDC art. 49), não o Correios. -->
          <span v-if="produto.perecivel === true" class="produto-entrega-nota">· perecível</span>
        </span>
      </div>
      <!-- Etiquetas (2026-10-26): categorias do anúncio. No "Nossos anúncios"
           (tagsEditaveis) o botão "+ adicionar etiqueta" abre o modal de adicionar/tirar. -->
      <div v-if="(produto.tags?.length ?? 0) > 0 || tagsEditaveis" class="produto-tags" data-test="produto-tags">
        <div v-for="(linha, i) in linhasDeTags" :key="i" class="produto-tags-linha">
          <n-tag
            v-for="t in linha" :key="t.id" size="small" round :bordered="false"
            class="etiqueta produto-tag" :class="{ 'produto-tag-filtra': etiquetasFiltram }"
            :role="etiquetasFiltram ? 'button' : undefined" :tabindex="etiquetasFiltram ? 0 : undefined"
            :title="etiquetasFiltram ? `Ver só os anúncios de ${t.nome}` : undefined"
            data-test="produto-tag"
            @click.stop="perguntarFiltroDaEtiqueta(t.nome)"
            @keydown.enter.stop="perguntarFiltroDaEtiqueta(t.nome)"
          >{{ t.nome }}</n-tag>
        </div>
        <!-- 2026-11-28: no lugar do lápis, um botão com a cara da etiqueta. -->
        <n-tag
          v-if="tagsEditaveis" size="small" round :bordered="false"
          class="etiqueta etiqueta-adicionar" role="button" tabindex="0"
          title="Adicionar ou tirar etiquetas" data-test="produto-tags-editar"
          @click.stop="emit('editar-tags', produto)"
          @keydown.enter.stop="emit('editar-tags', produto)"
        >+ adicionar etiqueta</n-tag>
      </div>

      <!-- Rating summary + reviews toggle. -->
      <div v-if="showReviews" class="produto-rating-row">
        <span v-if="produto.avaliacao_count" class="produto-nota">
          ★ {{ produto.avaliacao_media?.toFixed(1) }} ({{ produto.avaliacao_count }})
        </span>
        <span v-else class="produto-nota muted">Sem avaliações</span>
        <!-- Mesmo azul `info` do Compartilhar: um botão de texto type="info"
             pinta exatamente com a mesma variável do tema. -->
        <n-button
          v-if="produto.avaliacao_count > 0"
          text size="tiny" type="info"
          class="ver-avaliacoes"
          @click="toggleReviews"
        >
          {{ reviewsAberto ? 'Ocultar avaliações ▴' : 'Ver avaliações ▾' }}
        </n-button>
      </div>

      <!-- Inline "Sua nota" widget — only for non-owner viewers. -->
      <div
        v-if="showAvaliar && !isOwn && (authStore.user || comprou)"
        class="produto-avaliar-row"
        :class="{ 'is-disabled': !comprou }"
      >
        <template v-if="comprou">
          <span class="produto-avaliar-label">Sua nota:</span>
          <n-rate
            size="small"
            :value="minhaNotaLocal"
            @update:value="(v: number | null) => abrirAvaliarModal(v ?? 0)"
          />
        </template>
        <template v-else>
          <span class="produto-avaliar-label">Só quem comprou pode avaliar</span>
        </template>
      </div>

      <!-- Inline reviews — fetched on first expand, cached per card. -->
      <div v-if="showReviews && reviewsAberto" class="avaliacoes-inline">
        <n-spin v-if="loadingReviews" size="small" />
        <template v-else-if="reviews?.avaliacoes?.length">
          <div v-for="a in reviews.avaliacoes" :key="a.id" class="avaliacao-item">
            <div class="avaliacao-topo">
              <span class="avaliacao-estrelas">{{ '★'.repeat(a.nota) }}{{ '☆'.repeat(5 - a.nota) }}</span>
              <span class="avaliacao-autor">{{ nomeUser(a.autor) }}</span>
            </div>
            <div v-for="c in a.comentarios" :key="c.id" class="avaliacao-comentario">
              <strong>{{ nomeUser(c.autor) }}:</strong> {{ c.comentario }}
            </div>
          </div>
        </template>
        <div v-else class="muted">Sem avaliações.</div>
      </div>

      <!--
        Cart stepper. Single-variant edits the cart directly; multi-variant
        wears the SAME control so the shelf reads uniformly, but every
        interaction opens the picker instead — with several packs there is no
        single line for +/- to act on. Its value is the total across variants.
      -->
      <div v-if="showStepper" class="produto-acoes-inline">
        <div v-if="variantesCount > 1" class="variantes-trigger">
          <StepperCarrinho
            :value="totalNoCarrinho"
            :max="Math.max(0, produto.quantidade_disponivel)"
            :disabled="produto.quantidade_disponivel < 1"
            readonly
          />
          <!--
            Transparent hit target over the whole control. Covering it outright
            beats relying on clicks bubbling out of n-input-number's internals:
            every part of the stepper — the field and both buttons — has to
            open the picker, and a missed spot would silently do nothing.
          -->
          <button
            v-if="produto.quantidade_disponivel >= 1"
            type="button"
            class="variantes-trigger-hit"
            title="Escolher opção"
            aria-label="Escolher opção"
            @click="abrirVariantes"
          />
        </div>
        <StepperCarrinho
          v-else
          :value="stepperValue"
          :max="Math.max(0, produto.quantidade_disponivel)"
          :disabled="produto.quantidade_disponivel < 1"
          @update:value="onStepperChange"
        />
      </div>

      <!-- O mesmo "Ir para o carrinho" da página do anúncio (fundo preto,
           letras e borda azuis). Logado, o fechamento (endereço, frete, Pix)
           é do carrinho; deslogado, abre a prévia do carrinho de visitante. -->
      <n-button
        v-if="showStepper"
        type="info"
        ghost
        size="small"
        class="cta-carrinho"
        data-test="ir-para-carrinho"
        @click.stop="irParaCarrinho"
      >
        <span class="cta-carrinho-conteudo">
          <IconeAba nome="carrinho" />
          Ir para o carrinho
          <template v-if="cartStore.cartCount > 0"> · {{ cartStore.cartCount }} item(ns)</template>
        </span>
      </n-button>

      <!-- Extra content below the card body (e.g. the detail page's buy flow). -->
      <slot name="footer" />
    </div>

    <!-- ══════════════ VARIANTES MODAL ══════════════ -->
    <!--
      One row per pack size, each with its own stepper: the cart is keyed by
      variant, so this maps 1:1 onto cart lines and several packs can go in
      without reopening. Sold-out variants stay visible but disabled — knowing
      the 1 kg exists and is out is more useful than it silently vanishing.
    -->
    <n-modal :mask-closable="false"
      v-model:show="showVariantesModal"
      preset="card"
      :title="produto.titulo ?? 'Escolha a opção'"
      class="variantes-modal"
      size="small"
      :bordered="false"
    >
      <div class="variantes-lista">
        <div v-for="v in (produto.variantes ?? [])" :key="v.id" class="variante-opcao">
          <div class="variante-opcao-info">
            <span class="variante-opcao-pack">{{ packLabel(v) }}</span>
            <span v-if="v.rotulo" class="variante-opcao-rotulo">{{ v.rotulo }}</span>
            <span class="variante-opcao-preco">{{ precoDe(v) }}</span>
            <span class="variante-opcao-estoque">
              {{ v.disponivel > 0 ? `${v.disponivel} disponíveis` : 'esgotado' }}
            </span>
          </div>
          <StepperCarrinho
            :value="quantidadeDe(v)"
            :max="Math.max(0, v.disponivel)"
            :disabled="v.disponivel < 1"
            @update:value="(n: number | null) => setQuantidadeVariante(v, n)"
          />
        </div>
      </div>
      <template #footer>
        <div class="variantes-footer">
          <span>{{ totalNoCarrinho }} no carrinho</span>
          <n-button size="small" type="primary" @click="showVariantesModal = false">Pronto</n-button>
        </div>
      </template>
    </n-modal>

    <!-- ══════════════ AVALIAR MODAL ══════════════ -->
    <n-modal :mask-closable="false"
      v-model:show="showAvaliarModal"
      preset="card"
      :title="`Avaliar — ${produto.titulo ?? ''}`"
      style="width: 92vw; max-width: 440px;"
    >
      <div class="avaliar-modal-row">
        <span class="avaliar-modal-label">Sua nota</span>
        <n-rate
          :value="avaliarNota"
          size="large"
          :allow-half="false"
          @update:value="(v: number | null) => (avaliarNota = v ?? 0)"
        />
      </div>
      <div class="avaliar-modal-row stacked">
        <span class="avaliar-modal-label">
          Comentário <span class="avaliar-modal-opt">(opcional)</span>
        </span>
        <n-input
          v-model:value="avaliarComentario"
          type="textarea"
          placeholder="Conte o que achou do produto…"
          :autosize="{ minRows: 3, maxRows: 6 }"
          :maxlength="600"
          show-count
        />
      </div>
      <template #footer>
        <div class="avaliar-modal-actions">
          <n-button @click="showAvaliarModal = false">Cancelar</n-button>
          <n-button
            type="primary"
            :disabled="!avaliarNota"
            :loading="enviandoAvaliacao"
            @click="confirmarAvaliacao"
          >
            Enviar avaliação
          </n-button>
        </div>
      </template>
    </n-modal>

    <!-- ══════════════ DENÚNCIA MODAL ══════════════ -->
    <n-modal :mask-closable="false"
      v-model:show="showDenunciaModal"
      preset="card"
      :title="`Denunciar ${produto.titulo ?? 'produto'}`"
      style="width: 92vw; max-width: 460px;"
    >
      <p class="modal-sub" style="margin-bottom: 12px;">
        Denúncias são revisadas pela moderação. Use esta opção quando o anúncio
        for ofensivo ou estiver desrespeitando a legislação brasileira de
        sementes (Lei nº 10.711/2003).
      </p>
      <n-form-item label="Motivo" :show-feedback="false" style="margin-bottom: 12px;">
        <n-radio-group v-model:value="denunciaMotivo">
          <n-space vertical>
            <n-radio value="ofensivo">Conteúdo ofensivo</n-radio>
            <n-radio value="sementes_ilegais">Venda ilegal de sementes (Lei 10.711/2003)</n-radio>
            <n-radio value="outro">Outro</n-radio>
          </n-space>
        </n-radio-group>
      </n-form-item>
      <n-form-item
        :label="denunciaMotivo === 'outro' ? 'Detalhamento (obrigatório)' : 'Detalhamento (opcional)'"
        :show-feedback="false"
      >
        <n-input
          v-model:value="denunciaDetalhe"
          type="textarea"
          :rows="3"
          maxlength="2000"
          show-count
          placeholder="O que você quer relatar?"
        />
      </n-form-item>
      <n-space justify="end" style="margin-top: 16px;">
        <n-button @click="showDenunciaModal = false">Cancelar</n-button>
        <n-button
          type="error"
          :loading="denunciando"
          :disabled="!denunciaMotivo || (denunciaMotivo === 'outro' && !denunciaDetalhe.trim())"
          @click="confirmarDenuncia"
        >
          Enviar denúncia
        </n-button>
      </n-space>
    </n-modal>

    <!-- Toque na etiqueta (2026-11-28): pergunta antes de filtrar o feed. -->
    <n-modal
      v-model:show="showFiltrarEtiquetaModal"
      preset="card"
      title="Filtrar por etiqueta"
      style="width: 92vw; max-width: 400px;"
      data-test="filtrar-etiqueta-modal"
    >
      <p style="margin: 0;">Quer ver só os anúncios com a etiqueta <strong>{{ etiquetaParaFiltrar }}</strong>?</p>
      <n-space justify="end" style="margin-top: 16px;">
        <n-button @click="showFiltrarEtiquetaModal = false">Não</n-button>
        <n-button type="info" ghost data-test="filtrar-etiqueta-confirmar" @click="confirmarFiltroDaEtiqueta">Filtrar</n-button>
      </n-space>
    </n-modal>
  </div>
</template>

<style scoped lang="sass">
// Etiquetas (2026-10-26)
// Duas por linha, até duas linhas (máximo 4), encostadas à direita (pedido de
// 2026-11-28). Nome comprido encolhe com reticências em vez de quebrar a
// linha de duas. Em Finanças é centralizado.
.produto-tags
  display: flex
  flex-direction: column
  align-items: flex-end
  gap: 4px
  margin: 4px 0 2px
.produto-tags-linha
  display: flex
  flex-wrap: nowrap
  justify-content: flex-end
  gap: 6px
  max-width: 100%
.produto-tag
  flex: 0 1 auto
  min-width: 0
  :deep(.n-tag__content)
    overflow: hidden
    text-overflow: ellipsis
    white-space: nowrap
.produto-tag-filtra
  cursor: pointer

// O card não tem cor própria: fica na cor do fundo do feed. Quem separa um
// anúncio do outro é o espaço (maior que os de dentro do card) e a linha fina
// embaixo. Sem canto arredondado, para a linha sair reta.
.produto-card
  position: relative
  background-color: transparent
  overflow: hidden
  padding-bottom: 20px
  border-bottom: 1px solid rgba(255, 255, 255, 0.12)
  &:last-child
    border-bottom: none
  // No celular (uma coluna) o espaço cresce: 45px, linha, 45px. Os 25px que
  // faltam para a grade chegar a 45 vêm da margem, para valer nas quatro telas.
  @media (max-width: 640px)
    padding-bottom: 45px
    margin-bottom: 25px

// Seller header row on top of the card.
.produto-seller-fiscal
  display: block
  font-size: 0.72rem
  color: #777
  line-height: 1.2
.produto-seller
  display: flex
  align-items: center
  gap: 10px
  padding: 8px 10px
  background-color: rgba(255, 255, 255, 0.03)

  &.is-link
    cursor: pointer
    &:hover
      background-color: rgba(255, 255, 255, 0.06)

// O avatar nunca encolhe: num card estreito (ou com o canto de ações
// ocupando a direita) o flex espremia a foto na horizontal.
.seller-avatar
  flex-shrink: 0

.produto-seller-textos
  display: flex
  flex-direction: column
  min-width: 0    // let both lines ellipsis instead of stretching the row

// Linha de ações acima do título: Falar à esquerda, Compartilhar à direita.
.produto-acoes-row
  display: flex
  align-items: center
  justify-content: space-between
  gap: 8px
  margin-bottom: 2px

.produto-acoes-direita
  display: flex
  align-items: center
  gap: 4px
  margin-left: auto

// Branco, como o título: o cabeçalho inteiro é o alvo do toque e o avatar já
// diz que é uma pessoa — o azul fica para o nome do grupo logo abaixo. Na
// vitrine do próprio grupo é o contrário (estiloNomeVendedor, inline).
.produto-seller-nome
  font-size: 0.85rem
  color: rgba(255, 255, 255, 0.82)
  font-weight: 500
  white-space: nowrap
  overflow: hidden
  text-overflow: ellipsis

// Grupo credit under the seller. Clicável → azul `info` (inline, via
// estiloLink: o mesmo tom do botão Compartilhar, lido do tema); sem vitrine
// para abrir fica neutro, para não parecer link.
.produto-grupo-nome
  font-size: 0.78rem
  color: rgba(255, 255, 255, 0.7)
  font-weight: 600
  white-space: nowrap
  overflow: hidden
  text-overflow: ellipsis

  &.is-link
    cursor: pointer
    &:hover
      text-decoration: underline

// Photo carousel. The frame used to be a hard 200px landscape box with
// `object-fit: cover`, which cropped the top and bottom off any portrait photo.
// The photo now sizes itself via the global `.carousel-fit*` rules in
// style.css, so all that's left here is the backdrop, the 200px resting height
// for a card whose photo hasn't loaded yet, and the two per-surface knobs
// below.
:deep(.produto-carousel)
  width: 100%
  min-height: 200px
  // Shelf cards live in a scrollable list, so the photo has to leave room for
  // the title, price and buy controls beneath it — an uncapped portrait shot
  // pushed them off the bottom of the card. Bounded by both the viewport and an
  // absolute ceiling so it behaves on a tall desktop window too.
  --carousel-fit-max-h: min(48vh, 360px)
  // Fill the frame rather than letterboxing: a portrait photo tall enough to
  // hit the ceiling above gets its top and bottom cropped instead of showing
  // bars, so the shelf reads as a solid grid. Photos shorter than the ceiling
  // are untouched either way.
  --carousel-fit-fit: cover
  background-color: rgba(255, 255, 255, 0.05)

.produto-carousel-slide
  cursor: pointer

.produto-carousel-empty
  display: flex
  align-items: center
  justify-content: center
  height: 200px
  background-color: rgba(255, 255, 255, 0.05)
  cursor: pointer

  .produto-emoji
    font-size: 3rem

// Provenance slide overlay.
.produto-prov-noimg
  width: 100%
  height: 200px
  background-color: rgba(255, 255, 255, 0.06)

.produto-prov-overlay
  position: absolute
  inset: 0
  display: flex
  flex-direction: column
  align-items: center
  justify-content: center
  gap: 10px
  text-align: center
  background: rgba(0, 0, 0, 0.5)

// Cor (azul `info`, o mesmo do Compartilhar) vem inline via estiloLink;
// aqui só a sombra, que mantém a leitura sobre a foto da produção.
.produto-prov-icon
  filter: drop-shadow(0 1px 4px rgba(0, 0, 0, 0.6))

.produto-prov-label
  font-weight: 800
  font-size: 1.7rem
  line-height: 1.1
  letter-spacing: 0.3px
  // "Clique para ver a produção" quebra em 2 linhas: folga das bordas.
  padding: 0 16px
  text-shadow: 0 2px 6px rgba(0, 0, 0, 0.7)

.produto-info
  padding: 8px 10px

.produto-titulo-row
  display: flex
  align-items: flex-start
  justify-content: space-between
  gap: 8px

.produto-titulo
  font-weight: 600
  font-size: 0.9rem
  color: rgba(255, 255, 255, 0.82)

.produto-titulo.clickable
  cursor: pointer
  &:hover
    color: rgba(255, 255, 255, 1)

// Preço e estoque na mesma linha: preço à esquerda (pode quebrar se a
// unidade for comprida), estoque encostado à direita, sem quebrar.
.produto-preco-row
  display: flex
  align-items: baseline
  justify-content: space-between
  gap: 10px
  margin-top: 2px

.produto-preco
  color: #36ad6a
  font-weight: 700
  min-width: 0

.produto-estoque
  font-size: 0.78rem
  color: rgba(255, 255, 255, 0.6)
  margin-left: auto
  text-align: right
  white-space: nowrap
  flex-shrink: 0

.produto-estoque-esgotado
  color: #f0a020

// Stepper do carrinho: componente StepperCarrinho.vue (botões iguais ao
// "Ir para o carrinho", Remover em vermelho, ícone do carrinho + quantidade).

// Multi-variant stepper: the real control underneath, with a transparent hit
// target on top so any tap routes to the picker.
.variantes-trigger
  position: relative
  display: inline-flex

.variantes-trigger-hit
  position: absolute
  inset: 0
  padding: 0
  border: none
  background: transparent
  cursor: pointer

// ── Variant picker modal ────────────────────────────────────────────────────
.variantes-lista
  display: flex
  flex-direction: column
  gap: 10px

.variante-opcao
  display: flex
  align-items: center
  justify-content: space-between
  gap: 12px
  padding: 10px 12px
  border: 1px solid rgba(255, 255, 255, 0.1)
  border-radius: 8px
  background-color: rgba(255, 255, 255, 0.03)

  // Naive left-aligns the field even with buttons on both sides, which leaves
  // the quantity hugging the "−". Centre it so it reads as the value between
  // the two controls. `:deep` because the input element is naive's, not ours.
  :deep(.n-input__input-el)
    text-align: center

.variante-opcao-info
  display: flex
  flex-direction: column
  gap: 2px
  min-width: 0

.variante-opcao-pack
  font-weight: 700
  font-size: 0.95rem
  color: rgba(255, 255, 255, 0.92)

.variante-opcao-rotulo
  font-size: 0.8rem
  opacity: 0.7

.variante-opcao-preco
  font-size: 0.9rem
  color: #7fe7c4
  font-weight: 600

.variante-opcao-estoque
  font-size: 0.75rem
  opacity: 0.6

.variantes-footer
  display: flex
  align-items: center
  justify-content: space-between
  gap: 12px
  font-size: 0.85rem
  opacity: 0.8

.produto-unidade
  color: rgba(255, 255, 255, 0.5)
  font-weight: 400
  font-size: 0.8rem

.produto-preco-desde
  font-size: 0.7rem
  color: rgba(255, 255, 255, 0.5)
  font-weight: 400
  margin-right: 4px
  text-transform: uppercase
  letter-spacing: 0.5px

// Selo de entrega — sempre o mesmo verde, seja Correios, entrega ou retirada
// (o tipo está no texto; a cor só diz "é o selo de entrega"). Discreto: uma
// linha, mesma escala da descrição. Fica abaixo da descrição, antes das
// etiquetas (2026-11-28), na própria linha.
.produto-entrega
  display: inline-flex
  align-items: center
  gap: 5px
  margin: 2px 0 4px
  padding: 2px 8px
  border-radius: 999px
  font-size: 0.74rem
  line-height: 1.5
  color: #63e2b7
  background: rgba(99, 226, 183, 0.10)
  border: 1px solid rgba(99, 226, 183, 0.28)

// O selo do tipo de envio fica encostado à direita, como as etiquetas
// (2026-11-28). Vira bloco do tamanho do texto, empurrado pela margem; frase
// comprida quebra dentro do selo, alinhada à direita.
.produto-entrega-envio
  display: flex
  width: fit-content
  max-width: 100%
  margin-left: auto
  text-align: right
  // 2026-11-29: mesma letra das etiquetas (15,75px — o `.etiqueta` de
  // style.css); se uma mudar, mudar a outra.
  font-size: 15.75px
  // 15px entre a pílula de envio e as etiquetas logo abaixo (antes ficavam
  // coladas). A margem é toda das etiquetas, para as duas não se somarem.
  &:has(+ .produto-tags)
    margin-bottom: 0
  & + .produto-tags
    margin-top: 15px

.produto-entrega-nota
  opacity: 0.75

.produto-descricao
  font-size: 0.82rem
  color: rgba(255, 255, 255, 0.65)
  margin: 6px 0 4px
  white-space: pre-wrap
  display: -webkit-box
  -webkit-line-clamp: 4
  -webkit-box-orient: vertical
  overflow: hidden

.falar-vendedor
  margin: 0

.produto-nota
  font-size: 0.78rem
  color: #f0a020

.produto-nota.muted
  color: rgba(255, 255, 255, 0.4)

.produto-rating-row
  display: flex
  align-items: center
  gap: 10px
  flex-wrap: wrap
  margin-top: 6px

.ver-avaliacoes
  font-size: 0.78rem

.produto-avaliar-row
  display: flex
  align-items: center
  gap: 8px
  margin-top: 4px

  &.is-disabled .produto-avaliar-label
    color: rgba(255, 255, 255, 0.4)
    font-style: italic

.produto-avaliar-label
  font-size: 0.78rem
  color: rgba(255, 255, 255, 0.6)

.avaliacoes-inline
  margin-top: 8px
  padding: 8px 10px
  background-color: rgba(255, 255, 255, 0.03)
  border-radius: 4px
  max-height: 220px
  overflow-y: auto
  display: flex
  flex-direction: column
  gap: 8px

  .muted
    color: rgba(255, 255, 255, 0.5)
    font-size: 0.8rem
    text-align: center

.avaliacao-item
  background-color: rgba(255, 255, 255, 0.04)
  border-radius: 6px
  padding: 8px 10px

.avaliacao-topo
  display: flex
  justify-content: space-between
  align-items: center

.avaliacao-estrelas
  color: #f0a020
  letter-spacing: 1px

.avaliacao-autor
  font-size: 0.78rem
  color: rgba(255, 255, 255, 0.55)

.avaliacao-comentario
  font-size: 0.82rem
  color: rgba(255, 255, 255, 0.8)
  margin-top: 4px

// "Ir para o carrinho" — mesmo desenho da página do anúncio.
.cta-carrinho
  display: flex
  margin: 10px auto 0
  width: max-content
  background-color: rgb(24, 24, 28)

.cta-carrinho-conteudo
  display: inline-flex
  align-items: center
  gap: 0.45em
  .icone-aba
    font-size: 1.25em

.produto-acoes-inline
  display: flex
  justify-content: center
  align-items: center
  margin-top: 10px

  :deep(.n-input__input-el)
    text-align: center

.denunciar-icon-btn
  position: absolute
  top: 10px
  right: 10px
  z-index: 2

.produto-corner
  position: absolute
  top: 4px
  right: 8px
  z-index: 2
  display: flex
  align-items: center
  gap: 6px

// Avaliar modal layout.
.avaliar-modal-row
  display: flex
  align-items: center
  gap: 10px
  margin-bottom: 14px

  &.stacked
    flex-direction: column
    align-items: stretch
    gap: 6px

.avaliar-modal-label
  font-size: 0.86rem
  color: rgba(255, 255, 255, 0.85)

.avaliar-modal-opt
  font-size: 0.78rem
  color: rgba(255, 255, 255, 0.5)
  font-weight: normal

.avaliar-modal-actions
  display: flex
  justify-content: flex-end
  gap: 8px

.modal-sub
  font-size: 0.85rem
  color: rgba(255, 255, 255, 0.6)
</style>
