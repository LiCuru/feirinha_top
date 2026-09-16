<script setup lang="ts">
// Dedicated, shareable page for a single marketplace listing (/produto/:id).
// The card visual (seller header, carousel + provenance slides, title, price,
// description, rating + reviews) is the shared ProdutoCard so it looks exactly
// like the Mercado storefront card. This page keeps its own richer buy flow —
// variant picker, endereço + frete, "Comprar com PIX", inline PIX box, share —
// injected through the card's #footer / #title-action slots.
//
// Links de "Compras/Vendas feitas" apontam para cá mesmo quando o anúncio já
// saiu do ar — nesse caso a página mostra o STATUS (pausado / aguardando
// aprovação / fora do horário / sem estoque) e trava o carrinho e a compra.
import { ref, computed, onMounted, watch } from 'vue'
import { useBackButtonClose } from '../utils/backButtonClose'
import { useRoute, useRouter } from 'vue-router'
import { useMessage } from 'naive-ui'
import { api } from '../utils/api'
import { useCartStore } from '../stores/CartStore'
import { useLocalizacaoComprador } from '../stores/LocalizacaoCompradorStore'
import { copyText } from '../utils/clipboard'
import { compartilharLink, precoBRL } from '../utils/compartilhar'
import { useChatStore } from '../stores/ChatStore'
import ProdutoCard from '../components/ProdutoCard.vue'
import BotaoCompartilhar from '../components/BotaoCompartilhar.vue'
import ChatModal from '../components/ChatModal.vue'

interface UserRef { id: string; username_slug: string | null; nome: string | null; avatar_url: string | null }
interface ProdutoImg { id: string; imagem_url: string | null; principal: boolean }
interface ProdutoVariante {
  id: string; unidade: string | null; quantidade_por_unidade: number | null;
  rotulo: string | null; preco: number | null; disponivel: number; ativo: boolean;
}
interface Produto {
  id: string; titulo: string | null; descricao: string | null;
  variantes: ProdutoVariante[];
  preco_min: number | null; preco_max: number | null;
  preco: number | null; unidade: string | null; quantidade_disponivel: number;
  ativo: boolean; vendedor: UserRef | null; imagens: ProdutoImg[];
  grupo_vendedor?: { id: string; username_slug: string | null; nome: string | null } | null;
  avaliacao_media: number | null; avaliacao_count: number;
  vendedor_avaliacao_media: number | null; vendedor_avaliacao_count: number;
  atividade_ids: string[];
  atividades: AtividadeRef[];
  // Disponibilidade agora (getById): fora do horário de pedidos do vendedor /
  // anúncio de grupo ainda sem aprovação.
  fora_da_janela?: boolean;
  aprovacao_pendente?: boolean;
}
/** Proveniência: as atividades (plantio/colheita/fabricação) de que o produto veio (N:N). */
interface AtividadeRef {
  id: string; tipo: 'plantio' | 'colheita' | 'fabricacao'; subtipo?: string | null; data?: string | null;
  especie_nome: string | null; imagem_url?: string | null; lote?: string | null; taxa_germinacao?: number | string | null
}
interface PixInfo { status: string; copia_cola: string | null; valor: number | null }
interface Endereco { id: string; cep: string; logradouro: string | null; bairro: string | null; localidade: string | null; uf: string | null }
type FreteMetodo = 'local' | 'correios' | 'retirada'
interface FreteOpcao {
  metodo: FreteMetodo; valor: number; prazo_dias?: number | null; servico?: string; estimado?: boolean
  /** Só em 'retirada': onde o comprador busca. */
  endereco?: string | null
}
interface GrupoFrete {
  usuario_vendedor_id: string | null
  grupo_vendedor_id: string | null
  opcoes: FreteOpcao[]
  itens_sem_entrega: { produto_unidade_tipo_id: string; titulo: string | null; motivo: string }[]
}

const route = useRoute()
const router = useRouter()
const message = useMessage()
const cartStore = useCartStore()
// Localização pinada na vitrine — reaproveitada aqui para os selos de entrega
// local / retirada refletirem a mesma área atendida.
const localizacao = useLocalizacaoComprador()
const chatStore = useChatStore()

// Cart stepper updates only via the +/- buttons. `readonly` on the native input
// suppresses the mobile soft-keyboard (and free typing) while keeping the
// component's own `readonly` prop false so the buttons stay live.
const noKeyboardInput = { readonly: true, inputmode: 'none' } as const

const produto = ref<Produto | null>(null)
const loading = ref(true)
const notFound = ref(false)
const variantSelId = ref<string | null>(null)
const comprando = ref(false)
const pix = ref<PixInfo | null>(null)
const showChat = ref(false)

function formatBRL(v: number | null | undefined): string {
  return v == null ? '—' : v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
}
function verVendedor(u: UserRef | null) {
  if (u?.username_slug) router.push({ name: 'user-profile', params: { slug: u.username_slug } })
}
function goToGrupo(g: { username_slug?: string | null } | null) {
  // Public grupo storefront (/g/:slug). Nothing to navigate to when the grupo
  // has no slug — older grupos may predate the slug field.
  if (!g?.username_slug) return
  router.push({ name: 'grupo-publico', params: { slug: g.username_slug } })
}
// Uma rota para qualquer tipo de atividade (pública — o vínculo a promoveu).
function onVerProvenancia(payload: { kind: 'plantio' | 'colheita' | 'fabricacao'; id: string }) {
  router.push(`/atividades/${payload.id}`)
}
async function conversar(p: { vendedor?: { id: string } | null }) {
  if (!p.vendedor?.id) return
  const conv = await chatStore.openComVendedor(p.vendedor.id)
  if (!conv) { message.error('Não foi possível abrir a conversa'); return }
  showChat.value = true
}

const variantSel = computed<ProdutoVariante | null>(() => {
  const vs = produto.value?.variantes ?? []
  return vs.find((v) => v.id === variantSelId.value) ?? vs[0] ?? null
})
const estoque = computed(() => variantSel.value?.disponivel ?? produto.value?.quantidade_disponivel ?? 0)
const precoUnit = computed(() => variantSel.value?.preco ?? produto.value?.preco ?? 0)

// ── Status do anúncio ───────────────────────────────────────────────────────
// Quando o anúncio não está comprável AGORA (o link pode ter vindo de uma
// compra antiga), a página mostra o motivo e desliga carrinho + compra.
const statusIndisponivel = computed<string | null>(() => {
  const p = produto.value
  if (!p) return null
  if (!p.ativo) return 'Este anúncio foi pausado ou removido pelo vendedor — não está mais à venda.'
  if (p.aprovacao_pendente) return 'Este anúncio aguarda a aprovação do grupo — ainda não está à venda.'
  if (p.fora_da_janela) return 'O vendedor está fora do horário de pedidos agora. Volte mais tarde!'
  if ((p.quantidade_disponivel ?? 0) < 1) return 'Sem estoque no momento.'
  return null
})
const podeComprar = computed(() => statusIndisponivel.value === null && estoque.value > 0)

// The cart stepper's value IS the selected variant's cart quantity (Mercado's
// model — +/- updates the cart live). Buy-now uses at least 1.
const cartQty = computed(() => (variantSel.value ? cartStore.quantityOf(variantSel.value.id) : 0))
const buyQty = computed(() => Math.max(1, cartQty.value))
async function setCartQty(v: number | null) {
  const p = produto.value; const variante = variantSel.value
  if (!p || !variante || !podeComprar.value) return
  const anterior = cartStore.quantityOf(variante.id)
  const res = await cartStore.setQuantity(
    { id: p.id, titulo: p.titulo, vendedor: p.vendedor, grupo_vendedor: p.grupo_vendedor ?? null, perecivel: (p as any).perecivel ?? null, vendedor_perfil_fiscal: (p as any).vendedor_fiscal?.perfil_fiscal ?? null },
    { id: variante.id, unidade: variante.unidade, quantidade_por_unidade: variante.quantidade_por_unidade, rotulo: variante.rotulo, preco: variante.preco, disponivel: variante.disponivel },
    v,
  )
  if (!res.ok) { message.error(res.error ?? 'Não foi possível atualizar o carrinho'); return }
  if (typeof v === 'number' && Number.isFinite(v) && v > anterior) {
    message.success(`"${p.titulo ?? 'Item'}" adicionado ao carrinho`)
  }
}

// ── Endereço + frete (compra direta) ────────────────────────────────────────
// O frete é avaliado no servidor (POST /auth/compras/frete) para o item/qty
// atuais e o endereço escolhido; a escolha vai no POST /auth/compras e o valor
// entra no Pix (o backend recalcula — nunca confia no cliente). Sem endereço:
// retirada/combinação direta, sem frete (comportamento antigo).
const enderecos = ref<Endereco[]>([])
const enderecoSel = ref<string | null>(null)
const freteGrupo = ref<GrupoFrete | null>(null)
const freteMetodoSel = ref<FreteMetodo | null>(null)
const avaliandoFrete = ref(false)

function enderecoLabel(e: Endereco): string {
  const cidade = e.localidade && e.uf ? `${e.localidade}/${e.uf}` : e.localidade ?? ''
  return [e.logradouro, e.bairro, cidade].filter(Boolean).join(', ') || e.cep
}
// Sem a opção "sem endereço": retirada no local também é regional (só vale
// onde o vendedor faz entrega local), e conferir isso exige um destino. O
// backend recusa a compra sem endereco_id justamente por isso.
const enderecoOptions = computed(() =>
  enderecos.value.map((e) => ({ label: enderecoLabel(e), value: e.id })),
)
const semEndereco = computed(() => enderecos.value.length === 0)
async function loadEnderecos() {
  try {
    const r = await api.get('/auth/profile/enderecos')
    if (r.ok) enderecos.value = await r.json()
    // Endereço padrão = o primeiro do comprador — o frete configurado pelo
    // vendedor/grupo entra no Pix por default; retirada é escolha explícita.
    const primeiro = enderecos.value[0]
    if (enderecoSel.value == null && primeiro) {
      enderecoSel.value = primeiro.id
    }
  } catch { /* sem endereços — só retirada */ }
}

const freteOpcaoSel = computed<FreteOpcao | null>(() =>
  freteGrupo.value?.opcoes.find((o) => o.metodo === freteMetodoSel.value) ?? null,
)
const semEntrega = computed(() => (freteGrupo.value?.itens_sem_entrega.length ?? 0) > 0)
const totalComFrete = computed(() => precoUnit.value * buyQty.value + (freteOpcaoSel.value?.valor ?? 0))

async function avaliarFrete() {
  freteGrupo.value = null
  freteMetodoSel.value = null
  const v = variantSel.value
  if (!v || !enderecoSel.value || !podeComprar.value) return
  avaliandoFrete.value = true
  try {
    const r = await api.post('/auth/compras/frete', {
      itens: [{ produto_unidade_tipo_id: v.id, quantidade: buyQty.value }],
      endereco_id: enderecoSel.value,
    })
    if (!r.ok) return
    const aval = (await r.json()) as { grupos: GrupoFrete[] }
    freteGrupo.value = aval.grupos?.[0] ?? null
    freteMetodoSel.value = freteGrupo.value?.opcoes[0]?.metodo ?? null
  } catch { /* avaliação de frete nunca bloqueia a página */ }
  finally { avaliandoFrete.value = false }
}
watch([enderecoSel, variantSelId, buyQty], () => { void avaliarFrete() })

async function carregar(id: string) {
  loading.value = true
  notFound.value = false
  pix.value = null
  try {
    // Mesmo pin da vitrine: sem ele o backend não sabe se entrega local e
    // retirada no local alcançam este comprador, e o selo fica "a confirmar".
    const params = new URLSearchParams()
    localizacao.aplicarParams(params)
    const qs = params.toString()
    const r = await api.get(`/auth/produtos/${id}${qs ? `?${qs}` : ''}`)
    if (!r.ok) { notFound.value = true; return }
    const p = await r.json() as Produto
    produto.value = p
    // Default to the cheapest in-stock variant (same heuristic as the old modal).
    const inStock = (p.variantes ?? []).filter((v) => v.disponivel > 0)
    const candidates = inStock.length > 0 ? inStock : (p.variantes ?? [])
    variantSelId.value = candidates.length > 0
      ? candidates.reduce((a, b) => ((a.preco ?? Infinity) <= (b.preco ?? Infinity) ? a : b)).id
      : null
  } catch { notFound.value = true } finally { loading.value = false }
}

async function comprar() {
  const v = variantSel.value
  if (!v) { message.error('Selecione uma variante'); return }
  if (!podeComprar.value) return
  if (!enderecoSel.value) {
    message.error('Escolha um endereço — é por ele que conferimos se o vendedor atende sua região')
    return
  }
  if (semEntrega.value) {
    message.error('Este produto não tem opção de entrega para o endereço escolhido')
    return
  }
  comprando.value = true
  try {
    // Frete escolhido entra no Pix. Endereço é sempre enviado: sem ele o
    // backend não tem como conferir a área atendida (retirada inclusive).
    const r = await api.post('/auth/compras', {
      produto_unidade_tipo_id: v.id,
      quantidade: buyQty.value,
      endereco_id: enderecoSel.value,
      frete_metodo: freteMetodoSel.value,
    })
    if (r.status === 503) { message.error('Pagamento PIX não está configurado neste servidor'); return }
    if (!r.ok) {
      const body = await r.json().catch(() => ({}))
      message.error(body?.error ?? 'Não foi possível criar o pedido')
      return
    }
    const compra = await r.json()
    pix.value = compra.pix ?? null
    message.success('Pedido criado! Use o PIX abaixo para pagar.')
  } catch { message.error('Erro de conexão') } finally { comprando.value = false }
}

async function copiarPix() {
  if (!pix.value?.copia_cola) return
  if (await copyText(pix.value.copia_cola)) message.success('Código PIX copiado')
  else message.error('Não foi possível copiar')
}
/**
 * Texto que vai junto do link no WhatsApp: "Tomate, R$ 8,00 por kg, de Dona
 * Maria". Menor preço entre as variantes ativas; "a partir de" quando há
 * mais de um preço. Mesma regra da prévia do link na API (textoDePreco).
 */
function textoParaCompartilhar(): string | null {
  const p = produto.value
  if (!p) return null
  const ativas = (p.variantes ?? []).filter((v) => v.preco != null && v.ativo !== false)
  let preco: string | null = null
  if (ativas.length) {
    const barata = ativas.reduce((a, b) => ((a.preco ?? Infinity) <= (b.preco ?? Infinity) ? a : b))
    const medida = barata.rotulo
      ?? (barata.unidade
        ? (Number(barata.quantidade_por_unidade ?? 1) === 1
          ? barata.unidade
          : `${Number(barata.quantidade_por_unidade).toLocaleString('pt-BR', { maximumFractionDigits: 3 })} ${barata.unidade}`)
        : null)
    const valor = precoBRL(barata.preco)
    const base = medida ? `${valor} por ${medida}` : valor
    preco = new Set(ativas.map((v) => v.preco)).size > 1 ? `a partir de ${base}` : base
  }
  const quem = p.grupo_vendedor?.nome ?? p.vendedor?.nome ?? null
  const partes = [p.titulo ?? 'Anúncio', preco, quem ? `de ${quem}` : null].filter(Boolean)
  return `${partes.join(', ')}. Veja na Feirinha Top:`
}

async function compartilhar() {
  const url = window.location.href
  const r = await compartilharLink({ titulo: produto.value?.titulo ?? 'Produto', texto: textoParaCompartilhar(), url })
  if (r === 'copiado') message.success('Link copiado! É só colar no WhatsApp.')
  else if (r === 'falhou') message.info(url, { duration: 10000 }) // não deu para copiar — mostra para copiar na mão
}

onMounted(() => { void carregar(String(route.params.id)); void loadEnderecos() })
// Support client-side navigation between two product pages.
watch(() => route.params.id, (id) => { if (id) carregar(String(id)) })

// Phone/browser Back closes these modals instead of navigating away.
useBackButtonClose(showChat)
</script>

<template>
  <div class="produto-page">
    <button class="voltar" @click="router.push({ name: 'mercado' })">← Voltar à feirinha</button>

    <n-spin v-if="loading" />
    <n-empty v-else-if="notFound || !produto" description="Produto não encontrado — o anúncio pode ter sido removido" />

    <!--
      The card shell matches Mercado exactly. `clickable=false` (we're already on
      the product page), `show-stepper=false` and `show-avaliar=false` because the
      buy flow + rating live elsewhere; the footer slot carries the variant
      picker, endereço + frete, the Comprar-com-PIX action and the inline PIX box.
    -->
    <ProdutoCard
      v-else
      :produto="produto"
      :clickable="false"
      :show-stepper="false"
      :show-avaliar="false"
      @go-vendedor="verVendedor"
      @go-grupo="goToGrupo"
      @ver-provenancia="onVerProvenancia"
      @conversar="conversar"
    >
      <template #title-action>
        <BotaoCompartilhar titulo="Compartilhar este anúncio" @click="compartilhar" />
      </template>

      <template #footer>
        <!-- Status: anúncio pausado / aguardando aprovação / fora do horário /
             sem estoque — mostra o motivo e trava carrinho + compra. -->
        <n-alert
          v-if="statusIndisponivel"
          type="warning"
          :show-icon="true"
          style="margin-top: 10px;"
        >
          {{ statusIndisponivel }}
        </n-alert>

        <!-- Variant picker (multi-variant) or a simple stock line. -->
        <div v-if="(produto.variantes?.length ?? 0) > 1" class="variantes">
          <label class="campo-label">Escolha a variante</label>
          <n-radio-group v-model:value="variantSelId" size="small">
            <n-space vertical :size="6" style="width: 100%;">
              <n-radio v-for="v in produto.variantes" :key="v.id" :value="v.id" :disabled="v.disponivel < 1 || !v.ativo || !podeComprar" style="width: 100%;">
                <span class="variante-row">
                  <span>{{ v.rotulo ?? (v.quantidade_por_unidade != null ? `${v.quantidade_por_unidade} ${v.unidade}` : v.unidade) }}</span>
                  <span>{{ formatBRL(v.preco) }}</span>
                  <span class="muted">{{ v.disponivel }} em estoque</span>
                </span>
              </n-radio>
            </n-space>
          </n-radio-group>
        </div>
        <div v-else class="estoque-linha">{{ estoque }} em estoque</div>

        <!-- Add to cart — same stepper layout as the Mercado card. -->
        <div class="produto-acoes-inline">
          <n-input-number
            :value="cartQty"
            :min="0"
            :max="Math.max(0, estoque)"
            :disabled="estoque < 1 || !podeComprar"
            :show-button="true"
            button-placement="both"
            :input-props="noKeyboardInput"
            size="small"
            style="width: 140px;"
            @update:value="setCartQty"
          />
        </div>

        <!-- Endereço de entrega + frete da compra direta. -->
        <template v-if="podeComprar">
          <div class="campo" style="margin-top: 10px;">
            <label class="campo-label">Endereço de entrega</label>
            <n-select
              v-model:value="enderecoSel"
              :options="enderecoOptions"
              :disabled="semEndereco"
              placeholder="escolha um endereço"
              size="small"
            />
          </div>
          <!-- Retirada no local também depende do endereço: é ele que diz se o
               vendedor atende a região. Sem nenhum cadastrado, não há compra. -->
          <n-alert v-if="semEndereco" type="warning" :show-icon="false" style="margin-top: 6px;">
            Cadastre um endereço no seu perfil para comprar — é por ele que
            conferimos se o vendedor entrega ou aceita retirada na sua região.
          </n-alert>
          <n-spin v-if="avaliandoFrete" size="small" style="margin-top: 6px;" />
          <template v-else-if="enderecoSel && freteGrupo">
            <n-alert v-if="semEntrega" type="warning" :show-icon="false" style="margin-top: 6px;">
              {{ freteGrupo.itens_sem_entrega[0]?.motivo ?? 'Sem opção de entrega para este endereço' }}
            </n-alert>
            <n-radio-group v-else-if="freteGrupo.opcoes.length > 0" v-model:value="freteMetodoSel" size="small" style="margin-top: 6px;">
              <n-space vertical :size="4">
                <n-radio v-for="op in freteGrupo.opcoes" :key="op.metodo" :value="op.metodo">
                  <template v-if="op.metodo === 'local'">
                    <strong>Entrega pelo vendedor</strong>
                    — {{ op.valor === 0 ? 'grátis' : formatBRL(op.valor) }}
                  </template>
                  <!-- Retirada: sem frete; o comprador busca no endereço abaixo. -->
                  <template v-else-if="op.metodo === 'retirada'">
                    <strong>Retirada no local</strong> — sem frete
                    <div v-if="op.endereco" class="frete-retirada-endereco">📍 {{ op.endereco }}</div>
                  </template>
                  <template v-else>
                    <strong>Correios{{ op.servico && op.servico !== 'estimado' ? ` (${op.servico})` : '' }}</strong>
                    — {{ formatBRL(op.valor) }}
                    <span v-if="op.prazo_dias"> · {{ op.prazo_dias }} dia(s)</span>
                    <n-tag v-if="op.estimado" size="tiny" type="warning" style="margin-left: 6px;">estimado</n-tag>
                  </template>
                </n-radio>
              </n-space>
            </n-radio-group>
          </template>
        </template>

        <n-button
          type="primary"
          block
          :loading="comprando"
          :disabled="estoque < 1 || !podeComprar || !enderecoSel || semEntrega"
          style="margin-top: 8px;"
          @click="comprar"
        >
          Comprar com PIX · {{ formatBRL(totalComFrete) }}
          <template v-if="freteOpcaoSel && freteOpcaoSel.valor > 0"> (com frete)</template>
        </n-button>

        <!-- PIX shown inline after a successful purchase. -->
        <div v-if="pix" class="pix-box">
          <div class="pix-titulo">Pague com PIX · {{ formatBRL(pix.valor) }}</div>
          <code class="pix-copia">{{ pix.copia_cola }}</code>
          <div class="pix-acoes">
            <n-button size="small" @click="copiarPix">Copiar código</n-button>
            <n-button size="small" tertiary @click="router.push({ name: 'mercado' })">Ver em Minhas compras</n-button>
          </div>
        </div>
      </template>
    </ProdutoCard>

    <ChatModal v-model:show="showChat" />
  </div>
</template>

<style scoped lang="sass">
.produto-page
  max-width: 480px
  margin: 0 auto
  padding: 12px 16px 48px

.voltar
  background: none
  border: none
  color: rgba(255, 255, 255, 0.7)
  cursor: pointer
  padding: 8px 0
  font-size: 0.9rem

// Footer-slot controls (variant picker + endereço/frete + buy + PIX). The card
// visual itself is styled inside ProdutoCard.vue.
.variantes
  margin-top: 6px

.campo-label
  display: block
  font-size: 0.8rem
  color: rgba(255, 255, 255, 0.6)
  margin-bottom: 4px

.variante-row
  display: grid
  grid-template-columns: 1fr auto auto
  gap: 10px
  align-items: center
  width: 100%

.estoque-linha
  font-size: 0.82rem
  color: rgba(255, 255, 255, 0.55)
  margin-top: 6px

// Endereço da retirada, dentro do radio de escolha de entrega.
.frete-retirada-endereco
  font-size: 0.78rem
  color: rgba(255, 255, 255, 0.6)
  margin-top: 2px

.muted
  color: rgba(255, 255, 255, 0.5)

.produto-acoes-inline
  display: flex
  justify-content: center
  align-items: center
  gap: 10px
  margin-top: 10px

  :deep(.n-input__input-el)
    text-align: center

.pix-box
  margin-top: 12px
  padding: 12px
  border-radius: 10px
  background: rgba(255, 255, 255, 0.05)

.pix-titulo
  font-weight: 600
  margin-bottom: 8px

.pix-copia
  display: block
  word-break: break-all
  font-size: 0.8rem
  background: rgba(0, 0, 0, 0.25)
  padding: 8px
  border-radius: 6px

.pix-acoes
  display: flex
  gap: 8px
  margin-top: 8px
</style>
