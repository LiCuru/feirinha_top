<template>
  <n-dialog-provider>
    <div class="mercado">
      <div class="container">
        <h1 class="titulo">Mercado</h1>
      </div>

      <!-- ══════════════ COMPRAR ══════════════ -->
      <template v-if="modo === 'comprar'">
        <div class="container sub-toggle">
          <n-button size="small" :type="comprarView === 'produtos' ? 'primary' : 'default'" @click="comprarView = 'produtos'">Produtos</n-button>
          <n-button size="small" :type="comprarView === 'compras' ? 'primary' : 'default'" @click="irMinhasCompras">Minhas compras</n-button>
          <n-button size="small" @click="showCartModal = true">🛒 {{ cartCount }}</n-button>
        </div>

        <template v-if="comprarView === 'produtos'">
          <div class="container search-container">
            <n-input v-model:value="busca" placeholder="Buscar produtos…" clearable @update:value="onBuscaInput" />
          </div>
          <div class="container">
            <n-button text size="small" @click="showFiltros = !showFiltros">{{ showFiltros ? 'Ocultar filtros ▴' : 'Filtros ▾' }}</n-button>
            <div v-if="showFiltros" class="filtros">
              <n-input-number v-model:value="precoMin" placeholder="R$ mín" :min="0" size="small" style="width: 100px;" @update:value="aplicarFiltros" />
              <n-input-number v-model:value="precoMax" placeholder="R$ máx" :min="0" size="small" style="width: 100px;" @update:value="aplicarFiltros" />
              <n-select v-model:value="unidadeFiltro" :options="unidadeFiltroOptions" size="small" style="width: 120px;" @update:value="aplicarFiltros" />
              <n-select v-model:value="ordenar" :options="ordenarOptions" size="small" style="width: 150px;" @update:value="aplicarFiltros" />
            </div>
          </div>
          <div v-if="!pixConfigurado" class="container">
            <n-alert type="warning" :show-icon="true" size="small">
              Pagamento PIX não está configurado neste servidor — você pode navegar, mas a compra ficará indisponível.
            </n-alert>
          </div>

          <div class="container">
            <n-spin v-if="loadingProdutos" />
            <n-empty v-else-if="produtos.length === 0" description="Nenhum produto à venda" />
            <div v-else class="grid">
              <div v-for="p in produtos" :key="p.id" class="produto-card" @click="abrirProduto(p)">
                <div class="produto-foto" :style="fotoStyle(p)">
                  <span v-if="!fotoUrl(p)">🧺</span>
                </div>
                <div class="produto-info">
                  <div class="produto-titulo">{{ p.titulo ?? 'Produto' }}</div>
                  <div class="produto-preco">{{ formatBRL(p.preco) }}<span class="produto-unidade"> / {{ p.unidade ?? 'un' }}</span></div>
                  <div class="produto-vendedor">por {{ nomeUser(p.vendedor) }}</div>
                  <div v-if="p.avaliacao_count" class="produto-nota">★ {{ p.avaliacao_media?.toFixed(1) }} ({{ p.avaliacao_count }})</div>
                </div>
              </div>
            </div>
            <div v-if="produtosTotal > pageSize" class="pager">
              <n-button size="small" :disabled="page <= 1" @click="mudarPagina(-1)">Anterior</n-button>
              <span class="pager-info">{{ page }} / {{ totalPaginas }}</span>
              <n-button size="small" :disabled="page >= totalPaginas" @click="mudarPagina(1)">Próxima</n-button>
            </div>
          </div>
        </template>

        <div v-else class="container">
          <n-spin v-if="loadingPedidos" />
          <n-empty v-else-if="compras.length === 0" description="Você ainda não comprou nada" />
          <div v-else class="lista">
            <div v-for="c in compras" :key="c.id" class="pedido-row">
              <div class="pedido-topo">
                <span class="pedido-titulo">{{ tituloPedido(c) }}</span>
                <n-tag size="small" :type="statusType(c.status)" round>{{ statusLabel(c.status) }}</n-tag>
              </div>
              <div class="pedido-sub">{{ formatBRL(c.total) }} · {{ formatData(c.criado_em) }} · de {{ nomeUser(c.vendedor) }}</div>
              <div v-if="c.endereco" class="pedido-sub">📦 {{ c.endereco.resumo }}</div>
              <div class="pedido-acoes">
                <n-button v-if="c.pix && c.status === 'pending'" size="tiny" type="primary" @click="reabrirPix(c)">Ver PIX</n-button>
                <n-button v-if="['pending'].includes(c.status)" size="tiny" tertiary @click="cancelar(c)">Cancelar</n-button>
                <n-button v-if="c.status === 'entregue'" size="tiny" tertiary type="error" @click="naoRecebi(c)">Não recebi</n-button>
                <n-button size="tiny" tertiary @click="conversarPedido(c)">💬 Conversar</n-button>
              </div>
            </div>
          </div>
        </div>
      </template>

      <!-- ══════════════ VENDER ══════════════ -->
      <template v-else>
        <div class="container sub-toggle">
          <n-button size="small" type="primary" @click="abrirNovoProduto">+ Anunciar</n-button>
          <n-button size="small" :type="venderView === 'anuncios' ? 'primary' : 'default'" @click="irMeusAnuncios">Meus anúncios</n-button>
          <n-button size="small" :type="venderView === 'vendas' ? 'primary' : 'default'" @click="irMinhasVendas">Minhas vendas</n-button>
        </div>

        <div v-if="venderView === 'anuncios'" class="container">
          <n-spin v-if="loadingAnuncios" />
          <n-empty v-else-if="meusAnuncios.length === 0" description="Você ainda não anunciou nada" />
          <div v-else class="lista">
            <div v-for="p in meusAnuncios" :key="p.id" class="pedido-row">
              <div class="pedido-topo">
                <span class="pedido-titulo">{{ p.titulo }}</span>
                <n-tag size="small" :type="p.ativo ? 'success' : 'default'" round>{{ p.ativo ? 'ativo' : 'inativo' }}</n-tag>
              </div>
              <div class="pedido-sub">{{ formatBRL(p.preco) }} / {{ p.unidade }} · {{ p.quantidade_disponivel }} em estoque</div>
              <div class="pedido-acoes">
                <n-button size="tiny" tertiary @click="alternarAtivo(p)">{{ p.ativo ? 'Pausar' : 'Reativar' }}</n-button>
                <n-button size="tiny" type="error" tertiary @click="removerAnuncio(p)">Remover</n-button>
              </div>
            </div>
          </div>
        </div>

        <div v-else class="container">
          <n-spin v-if="loadingPedidos" />
          <n-empty v-else-if="vendas.length === 0" description="Nenhuma venda ainda" />
          <div v-else class="lista">
            <div v-for="c in vendas" :key="c.id" class="pedido-row">
              <div class="pedido-topo">
                <span class="pedido-titulo">{{ tituloPedido(c) }}</span>
                <n-tag size="small" :type="statusType(c.status)" round>{{ statusLabel(c.status) }}</n-tag>
              </div>
              <div class="pedido-sub">{{ formatBRL(c.total) }} · {{ formatData(c.criado_em) }} · para {{ nomeUser(c.comprador) }}</div>
              <div v-if="c.endereco" class="pedido-sub">📦 {{ c.endereco.resumo }}</div>
              <div class="pedido-acoes">
                <n-button v-if="c.status === 'pago'" size="tiny" @click="acaoVenda(c, 'separar')">Separar</n-button>
                <n-button v-if="c.status === 'separado'" size="tiny" @click="acaoVenda(c, 'conferir')">Conferir</n-button>
                <n-button v-if="c.status === 'conferido'" size="tiny" type="primary" @click="acaoVenda(c, 'entregar')">Entregar</n-button>
                <n-button v-if="['pago', 'separado', 'conferido'].includes(c.status)" size="tiny" type="error" tertiary @click="reembolsar(c)">Reembolsar</n-button>
                <n-button size="tiny" tertiary @click="conversarPedido(c)">💬 Conversar</n-button>
              </div>
            </div>
          </div>
        </div>
      </template>

      <div class="mercado-filler" />

      <!-- ══════════════ BOTTOM MENU ══════════════ -->
      <div class="bottom-action-bar">
        <button class="bottom-item" :class="{ active: modo === 'comprar' }" @click="setModo('comprar')">🛒 Comprar</button>
        <button class="bottom-item" :class="{ active: modo === 'vender' }" @click="setModo('vender')">🏷️ Vender</button>
      </div>

      <!-- ══════════════ PRODUTO / COMPRAR MODAL ══════════════ -->
      <n-modal v-model:show="showProdutoModal" preset="card" :title="produtoSel?.titulo ?? 'Produto'" style="width: 92vw; max-width: 460px;">
        <template v-if="produtoSel">
          <div class="modal-foto" :style="fotoStyle(produtoSel)"><span v-if="!fotoUrl(produtoSel)">🧺</span></div>
          <p v-if="produtoSel.descricao" class="modal-desc">{{ produtoSel.descricao }}</p>
          <div class="modal-preco">{{ formatBRL(produtoSel.preco) }} / {{ produtoSel.unidade }}</div>
          <div class="modal-sub">Vendido por {{ nomeUser(produtoSel.vendedor) }} · {{ produtoSel.quantidade_disponivel }} em estoque</div>
          <div v-if="produtoSel.vendedor_avaliacao_count" class="modal-sub">Vendedor: ★ {{ produtoSel.vendedor_avaliacao_media?.toFixed(1) }} ({{ produtoSel.vendedor_avaliacao_count }} avaliações)</div>

          <div class="campo">
            <label class="campo-label">Quantidade</label>
            <n-input-number v-model:value="quantidade" :min="1" :max="produtoSel.quantidade_disponivel" style="width: 100%;" />
          </div>
          <div v-if="enderecos.length" class="campo">
            <label class="campo-label">Endereço de entrega (opcional)</label>
            <n-select v-model:value="enderecoSel" :options="enderecoOptions" />
          </div>
          <n-button block tertiary :disabled="produtoSel.quantidade_disponivel < 1" style="margin-bottom: 8px;" @click="addToCart">
            + Adicionar ao carrinho
          </n-button>
          <n-button type="primary" block :loading="comprando" :disabled="!pixConfigurado || produtoSel.quantidade_disponivel < 1" @click="comprar">
            Comprar com PIX · {{ formatBRL((produtoSel.preco ?? 0) * (quantidade || 1)) }}
          </n-button>

          <!-- Avaliações -->
          <n-divider style="margin: 12px 0 8px;">Avaliações</n-divider>
          <div class="avaliar-linha">
            <span>Sua nota:</span>
            <n-rate v-model:value="minhaNota" @update:value="avaliar" />
          </div>
          <div v-if="avaliacoes && avaliacoes.total > 0" class="avaliacoes-resumo">
            ★ {{ avaliacoes.media?.toFixed(1) }} ({{ avaliacoes.total }} avaliações)
          </div>
          <div v-if="avaliacoes && avaliacoes.avaliacoes.length" class="avaliacoes-lista">
            <div v-for="a in avaliacoes.avaliacoes" :key="a.id" class="avaliacao-item">
              <div class="avaliacao-topo">
                <span class="avaliacao-estrelas">{{ '★'.repeat(a.nota) }}{{ '☆'.repeat(5 - a.nota) }}</span>
                <span class="avaliacao-autor">{{ nomeUser(a.autor) }}</span>
              </div>
              <div v-for="c in a.comentarios" :key="c.id" class="avaliacao-comentario">
                <strong>{{ nomeUser(c.autor) }}:</strong> {{ c.comentario }}
              </div>
              <div class="avaliacao-responder">
                <n-input v-model:value="comentarioInputs[a.id]" size="small" placeholder="Responder…" @keyup.enter="comentar(a.id)" />
                <n-button size="small" tertiary :disabled="!comentarioInputs[a.id]" @click="comentar(a.id)">Enviar</n-button>
              </div>
            </div>
          </div>
        </template>
      </n-modal>

      <!-- ══════════════ PIX MODAL ══════════════ -->
      <n-modal v-model:show="showPixModal" preset="card" title="Pagamento PIX" style="width: 92vw; max-width: 420px;">
        <template v-if="pixCompra?.pix">
          <div v-if="pixCompra.status === 'pago'" class="pix-pago">✅ Pagamento confirmado!</div>
          <template v-else>
            <img v-if="pixCompra.pix.qr_code_base64" :src="pixCompra.pix.qr_code_base64" class="pix-qr" alt="QR Code PIX" />
            <div class="campo">
              <label class="campo-label">PIX copia e cola</label>
              <n-input :value="pixCompra.pix.copia_cola ?? ''" type="textarea" readonly :autosize="{ minRows: 2, maxRows: 4 }" />
              <n-button size="small" tertiary style="margin-top: 6px;" @click="copiar(pixCompra.pix.copia_cola)">Copiar código</n-button>
            </div>
            <div class="pix-total">Total: {{ formatBRL(pixCompra.total) }}</div>
            <n-button block :loading="atualizandoPix" @click="atualizarPix">Já paguei — atualizar status</n-button>
          </template>
        </template>
      </n-modal>

      <!-- ══════════════ NOVO PRODUTO MODAL ══════════════ -->
      <n-modal v-model:show="showNovoModal" preset="card" title="Anunciar produto" style="width: 92vw; max-width: 460px;">
        <div class="campo">
          <label class="campo-label">Título *</label>
          <n-input v-model:value="novoForm.titulo" placeholder="Ex.: Tomate orgânico" />
        </div>
        <div class="campo">
          <label class="campo-label">Descrição</label>
          <n-input v-model:value="novoForm.descricao" type="textarea" :autosize="{ minRows: 2, maxRows: 4 }" />
        </div>
        <div class="campo-linha">
          <div class="campo">
            <label class="campo-label">Preço (R$) *</label>
            <n-input-number v-model:value="novoForm.preco" :min="0.01" :precision="2" style="width: 100%;" />
          </div>
          <div class="campo">
            <label class="campo-label">Unidade</label>
            <n-select v-model:value="novoForm.unidade" :options="unidadeOptions" />
          </div>
          <div class="campo">
            <label class="campo-label">Estoque</label>
            <n-input-number v-model:value="novoForm.quantidade" :min="0" :precision="0" style="width: 100%;" />
          </div>
        </div>
        <div class="campo">
          <label class="campo-label">Fotos</label>
          <div class="fotos-upload">
            <div
              v-for="(src, i) in novoImagemPreviews"
              :key="i"
              class="foto-thumb"
              :style="{ backgroundImage: `url(${src})` }"
            >
              <button class="foto-remove" type="button" @click="removerNovaImagem(i)">×</button>
            </div>
            <label class="foto-add">
              <input type="file" accept="image/*" hidden :disabled="uploadingImg" @change="onPickImagem" />
              <span v-if="uploadingImg">…</span>
              <span v-else>+ foto</span>
            </label>
          </div>
        </div>
        <n-button type="primary" block :loading="criando" :disabled="!podeAnunciar" @click="criarProduto">Publicar anúncio</n-button>
      </n-modal>

      <!-- ══════════════ CARRINHO MODAL ══════════════ -->
      <n-modal v-model:show="showCartModal" preset="card" title="🛒 Carrinho" style="width: 92vw; max-width: 460px;">
        <n-empty v-if="cart.length === 0" description="Carrinho vazio" />
        <template v-else>
          <div v-for="(item, i) in cart" :key="item.produto.id" class="pedido-row" style="margin-bottom: 8px;">
            <div class="pedido-topo">
              <span class="pedido-titulo">{{ item.produto.titulo }}</span>
              <n-button size="tiny" text type="error" @click="removerDoCarrinho(i)">remover</n-button>
            </div>
            <div class="pedido-sub">{{ formatBRL(item.produto.preco) }} / {{ item.produto.unidade }} · {{ nomeUser(item.produto.vendedor) }}</div>
            <n-input-number v-model:value="item.quantidade" :min="1" :max="item.produto.quantidade_disponivel" size="small" style="width: 120px; margin-top: 6px;" />
          </div>
          <div class="pix-total">Total: {{ formatBRL(cartTotal) }}</div>
          <div v-if="enderecos.length" class="campo">
            <label class="campo-label">Endereço de entrega (opcional)</label>
            <n-select v-model:value="enderecoSel" :options="enderecoOptions" />
          </div>
          <div v-if="!pixConfigurado" class="modal-sub">Pagamento PIX não configurado neste servidor.</div>
          <n-button type="primary" block :loading="finalizando" :disabled="!pixConfigurado" @click="finalizarCarrinho">Finalizar com PIX</n-button>
        </template>
      </n-modal>

      <!-- ══════════════ CHECKOUT (multi-PIX) MODAL ══════════════ -->
      <n-modal v-model:show="showCheckoutModal" preset="card" title="Pagamento PIX" style="width: 92vw; max-width: 440px;">
        <p class="modal-sub">{{ checkoutCompras.length }} pagamento(s) — um por vendedor.</p>
        <div v-for="c in checkoutCompras" :key="c.id" class="pedido-row" style="margin-bottom: 12px;">
          <div class="pedido-topo">
            <span class="pedido-titulo">{{ tituloPedido(c) }}</span>
            <span>{{ formatBRL(c.total) }}</span>
          </div>
          <div class="pedido-sub">Vendedor: {{ nomeUser(c.vendedor) }}</div>
          <img v-if="c.pix?.qr_code_base64" :src="c.pix.qr_code_base64" class="pix-qr" alt="QR Code PIX" />
          <n-input :value="c.pix?.copia_cola ?? ''" type="textarea" readonly :autosize="{ minRows: 2, maxRows: 3 }" />
          <n-button size="small" tertiary style="margin-top: 6px;" @click="copiar(c.pix?.copia_cola ?? null)">Copiar código</n-button>
        </div>
      </n-modal>

      <!-- Phase 11b — chat for the selected order. -->
      <ChatModal v-model:show="showChat" />
    </div>
  </n-dialog-provider>
</template>

<script setup lang="ts">
import { ref, computed, onMounted, watch } from 'vue'
import { useMessage } from 'naive-ui'
import { useRoute, useRouter } from 'vue-router'
import { api, getDeviceInfo } from '../utils/api'
import { useAuthStore } from '../stores/AuthStore'
import { useChatStore } from '../stores/ChatStore'
import ChatModal from '../components/ChatModal.vue'
import ENDERECO_DE_REDE_DA_API from '../environment/environment'

interface UserRef { id: string; username_slug: string | null; nome: string | null }
interface ProdutoImg { id: string; imagem_url: string | null; principal: boolean }
interface Produto {
  id: string; titulo: string | null; descricao: string | null; preco: number | null;
  unidade: string | null; quantidade_disponivel: number; ativo: boolean;
  vendedor: UserRef | null; imagens: ProdutoImg[]; avaliacao_media: number | null; avaliacao_count: number;
  vendedor_avaliacao_media: number | null; vendedor_avaliacao_count: number;
}
interface PixInfo { status: string; copia_cola: string | null; qr_code_base64: string | null; txid: string | null; valor: number | null }
interface CompraItem { id: string; titulo: string | null; unidade: string | null; quantidade: number; preco_unitario: number | null }
interface EnderecoResumo { id: string; resumo: string; cep: string; nome: string | null }
interface Compra {
  id: string; status: string; total: number | null; criado_em: string;
  comprador: UserRef | null; vendedor: UserRef | null; itens: CompraItem[]; pix: PixInfo | null;
  endereco: EnderecoResumo | null;
}
interface AvalComentario { id: string; comentario: string; autor: UserRef | null; created_at: string }
interface AvalItem { id: string; nota: number; autor: UserRef | null; comentarios: AvalComentario[] }
interface Avaliacoes { media: number | null; total: number; avaliacoes: AvalItem[] }

const message = useMessage()
const authStore = useAuthStore()
const chatStore = useChatStore()
const route = useRoute()
const router = useRouter()

// Phase 11b — chat modal state. `conversarPedido` opens the thread for an
// order; the deep-link from the bell uses `?conversa=<compraId>` to do the
// same thing from outside this view.
const showChat = ref(false)
async function conversarPedido(c: Compra) {
  const conv = await chatStore.openCompra(c.id)
  if (!conv) {
    message.error('Não foi possível abrir a conversa')
    return
  }
  showChat.value = true
}

const modo = ref<'comprar' | 'vender'>('comprar')
const comprarView = ref<'produtos' | 'compras'>('produtos')
const venderView = ref<'anuncios' | 'vendas'>('anuncios')
const pixConfigurado = ref(true)

const busca = ref('')
const produtos = ref<Produto[]>([])
const loadingProdutos = ref(false)
const produtosTotal = ref(0)
const page = ref(1)
const pageSize = 24
const precoMin = ref<number | null>(null)
const precoMax = ref<number | null>(null)
const unidadeFiltro = ref<string | null>(null)
const ordenar = ref<string | null>(null)
const showFiltros = ref(false)
const totalPaginas = computed(() => Math.max(1, Math.ceil(produtosTotal.value / pageSize)))

const compras = ref<Compra[]>([])
const vendas = ref<Compra[]>([])
const meusAnuncios = ref<Produto[]>([])
const loadingPedidos = ref(false)
const loadingAnuncios = ref(false)

// Produto / comprar modal
const showProdutoModal = ref(false)
const produtoSel = ref<Produto | null>(null)
const quantidade = ref(1)
const comprando = ref(false)
const avaliacoes = ref<Avaliacoes | null>(null)
const minhaNota = ref(0)
const comentarioInputs = ref<Record<string, string>>({})

// PIX modal
const showPixModal = ref(false)
const pixCompra = ref<Compra | null>(null)
const atualizandoPix = ref(false)

// Delivery address (Phase 7)
interface Endereco { id: string; cep: string; logradouro: string | null; bairro: string | null; localidade: string | null; uf: string | null }
const enderecos = ref<Endereco[]>([])
const enderecoSel = ref<string | null>(null)
function enderecoLabel(e: Endereco): string {
  const cidade = e.localidade && e.uf ? `${e.localidade}/${e.uf}` : e.localidade ?? ''
  return [e.logradouro, e.bairro, cidade].filter(Boolean).join(', ') || e.cep
}
const enderecoOptions = computed(() => [
  { label: '— sem endereço —', value: null },
  ...enderecos.value.map((e) => ({ label: enderecoLabel(e), value: e.id })),
])
async function loadEnderecos() {
  try {
    const r = await api.get('/auth/profile/enderecos')
    if (r.ok) enderecos.value = await r.json()
  } catch { /* ignore */ }
}

// Cart (Phase 6)
const cart = ref<{ produto: Produto; quantidade: number }[]>([])
const showCartModal = ref(false)
const showCheckoutModal = ref(false)
const checkoutCompras = ref<Compra[]>([])
const finalizando = ref(false)
const cartCount = computed(() => cart.value.reduce((s, i) => s + i.quantidade, 0))
const cartTotal = computed(() => cart.value.reduce((s, i) => s + (i.produto.preco ?? 0) * i.quantidade, 0))

// Novo produto modal
const showNovoModal = ref(false)
const criando = ref(false)
const novoForm = ref<{ titulo: string; descricao: string; preco: number | null; unidade: string; quantidade: number }>({
  titulo: '', descricao: '', preco: null, unidade: 'kg', quantidade: 1,
})
const novoImagemIds = ref<string[]>([])
const novoImagemPreviews = ref<string[]>([])
const uploadingImg = ref(false)
const unidadeOptions = ['kg', 'g', 'unidade', 'dúzia', 'maço', 'l', 'ml', 'caixa', 'pacote'].map((u) => ({ label: u, value: u }))

const podeAnunciar = computed(() => novoForm.value.titulo.trim().length >= 2 && (novoForm.value.preco ?? 0) > 0)

// ── Helpers ────────────────────────────────────────────────────────────────
function formatBRL(v: number | null | undefined): string {
  return v == null ? '—' : v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
}
function formatData(s: string): string {
  return s ? new Date(s).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' }) : ''
}
function nomeUser(u: UserRef | null): string {
  return u?.nome ?? u?.username_slug ?? 'usuário'
}
function fotoUrl(p: Produto): string | null {
  return p.imagens?.find((i) => i.principal)?.imagem_url ?? p.imagens?.[0]?.imagem_url ?? null
}
function fotoStyle(p: Produto) {
  const u = fotoUrl(p)
  return u ? { backgroundImage: `url(${u})`, backgroundSize: 'cover', backgroundPosition: 'center' } : {}
}
function tituloPedido(c: Compra): string {
  return c.itens?.[0]?.titulo ?? 'Pedido'
}
function statusLabel(s: string): string {
  const m: Record<string, string> = {
    pending: 'aguardando pagamento', pago: 'pago', separado: 'separado',
    conferido: 'conferido', entregue: 'entregue', cancelado: 'cancelado',
  }
  return m[s] ?? s
}
function statusType(s: string): 'default' | 'warning' | 'success' | 'info' | 'error' {
  if (s === 'pending') return 'warning'
  if (s === 'cancelado') return 'error'
  if (s === 'entregue' || s === 'pago') return 'success'
  return 'info'
}

// ── Comprar ──────────────────────────────────────────────────────────────────
let buscaTimer: ReturnType<typeof setTimeout> | null = null
function onBuscaInput() {
  if (buscaTimer) clearTimeout(buscaTimer)
  buscaTimer = setTimeout(aplicarFiltros, 300)
}
function aplicarFiltros() {
  page.value = 1
  loadProdutos()
}
function mudarPagina(delta: number) {
  page.value = Math.min(Math.max(1, page.value + delta), totalPaginas.value)
  loadProdutos()
}
const ordenarOptions = [
  { label: 'Mais recentes', value: null },
  { label: 'Menor preço', value: 'preco_asc' },
  { label: 'Maior preço', value: 'preco_desc' },
]
const unidadeFiltroOptions = [{ label: 'Todas', value: null }, ...unidadeOptions]
async function loadProdutos() {
  loadingProdutos.value = true
  try {
    const params = new URLSearchParams()
    const q = busca.value.trim()
    if (q) params.set('q', q)
    if (precoMin.value != null) params.set('preco_min', String(precoMin.value))
    if (precoMax.value != null) params.set('preco_max', String(precoMax.value))
    if (unidadeFiltro.value) params.set('unidade', unidadeFiltro.value)
    if (ordenar.value) params.set('ordenar', ordenar.value)
    params.set('page', String(page.value))
    params.set('page_size', String(pageSize))
    const res = await api.get(`/auth/produtos?${params.toString()}`)
    const data = res.ok ? await res.json() : { items: [], total: 0 }
    produtos.value = data.items ?? []
    produtosTotal.value = data.total ?? 0
  } catch { produtos.value = []; produtosTotal.value = 0 } finally { loadingProdutos.value = false }
}
async function abrirProduto(p: Produto) {
  produtoSel.value = p
  quantidade.value = 1
  minhaNota.value = 0
  avaliacoes.value = null
  showProdutoModal.value = true
  try {
    const res = await api.get(`/auth/produtos/${p.id}/avaliacoes`)
    if (res.ok) avaliacoes.value = await res.json()
  } catch { /* ignore */ }
}
async function comprar() {
  if (!produtoSel.value) return
  comprando.value = true
  try {
    const res = await api.post('/auth/compras', { produto_id: produtoSel.value.id, quantidade: quantidade.value, endereco_id: enderecoSel.value })
    if (res.status === 503) { message.error('Pagamento PIX não está configurado neste servidor'); return }
    if (!res.ok) { message.error('Não foi possível criar o pedido'); return }
    pixCompra.value = await res.json()
    showProdutoModal.value = false
    showPixModal.value = true
  } catch { message.error('Erro de conexão') } finally { comprando.value = false }
}
async function atualizarPix() {
  if (!pixCompra.value) return
  atualizandoPix.value = true
  try {
    const res = await api.get(`/auth/compras/${pixCompra.value.id}`)
    if (res.ok) {
      pixCompra.value = await res.json()
      if (pixCompra.value?.status === 'pago') message.success('Pagamento confirmado!')
      else message.info('Pagamento ainda não identificado')
    }
  } catch { /* ignore */ } finally { atualizandoPix.value = false }
}
function reabrirPix(c: Compra) { pixCompra.value = c; showPixModal.value = true }

// ── Carrinho (Phase 6) ───────────────────────────────────────────────────────
function addToCart() {
  if (!produtoSel.value) return
  const existing = cart.value.find((i) => i.produto.id === produtoSel.value!.id)
  if (existing) existing.quantidade = Math.min(existing.quantidade + quantidade.value, produtoSel.value.quantidade_disponivel)
  else cart.value.push({ produto: produtoSel.value, quantidade: quantidade.value })
  showProdutoModal.value = false
  message.success('Adicionado ao carrinho')
}
function removerDoCarrinho(i: number) { cart.value.splice(i, 1) }
async function finalizarCarrinho() {
  if (cart.value.length === 0) return
  finalizando.value = true
  try {
    const itens = cart.value.map((i) => ({ produto_id: i.produto.id, quantidade: i.quantidade }))
    const res = await api.post('/auth/compras/carrinho', { itens, endereco_id: enderecoSel.value })
    if (res.status === 503) { message.error('Pagamento PIX não está configurado neste servidor'); return }
    if (!res.ok) { message.error('Não foi possível finalizar a compra'); return }
    checkoutCompras.value = await res.json()
    cart.value = []
    showCartModal.value = false
    showCheckoutModal.value = true
  } catch { message.error('Erro de conexão') } finally { finalizando.value = false }
}
async function copiar(text: string | null) {
  if (!text) return
  try { await navigator.clipboard.writeText(text); message.success('Código copiado') } catch { /* ignore */ }
}

// ── Avaliar / comentar ───────────────────────────────────────────────────────
async function recarregarAvaliacoes() {
  if (!produtoSel.value) return
  try {
    const res = await api.get(`/auth/produtos/${produtoSel.value.id}/avaliacoes`)
    if (res.ok) avaliacoes.value = await res.json()
  } catch { /* ignore */ }
}
async function avaliar(nota: number) {
  if (!produtoSel.value || !nota) return
  try {
    const res = await api.post(`/auth/produtos/${produtoSel.value.id}/avaliacoes`, { nota })
    if (res.ok) { avaliacoes.value = await res.json(); message.success('Avaliação registrada') }
    else message.error('Não foi possível avaliar')
  } catch { message.error('Erro de conexão') }
}
async function comentar(avaliacaoId: string) {
  const texto = (comentarioInputs.value[avaliacaoId] ?? '').trim()
  if (!texto) return
  const r = await api.post(`/auth/avaliacoes/${avaliacaoId}/comentarios`, { comentario: texto })
  if (r.ok) { comentarioInputs.value[avaliacaoId] = ''; await recarregarAvaliacoes() }
  else message.error('Falha ao comentar')
}

// ── Pedidos / vendas ─────────────────────────────────────────────────────────
async function irMinhasCompras() {
  comprarView.value = 'compras'
  loadingPedidos.value = true
  try { const r = await api.get('/auth/compras/minhas'); compras.value = r.ok ? await r.json() : [] }
  finally { loadingPedidos.value = false }
}
async function irMinhasVendas() {
  venderView.value = 'vendas'
  loadingPedidos.value = true
  try { const r = await api.get('/auth/compras/vendas'); vendas.value = r.ok ? await r.json() : [] }
  finally { loadingPedidos.value = false }
}
async function cancelar(c: Compra) {
  const r = await api.post(`/auth/compras/${c.id}/cancelar`, {})
  if (r.ok) { message.success('Pedido cancelado'); irMinhasCompras() } else message.error('Não foi possível cancelar')
}
async function naoRecebi(c: Compra) {
  const item = c.itens?.[0]
  if (!item) return
  const r = await api.post(`/auth/compras/${c.id}/itens/${item.id}/nao-entregue`, { note: 'Não recebido' })
  if (r.ok) { message.success('Reportado ao vendedor'); irMinhasCompras() } else message.error('Falha ao reportar')
}
async function acaoVenda(c: Compra, acao: 'separar' | 'conferir' | 'entregar') {
  const r = await api.post(`/auth/compras/${c.id}/${acao}`, {})
  if (r.ok) { message.success('Pedido atualizado'); irMinhasVendas() } else message.error('Falha ao atualizar')
}
async function reembolsar(c: Compra) {
  const r = await api.post(`/auth/compras/${c.id}/reembolsar`, {})
  if (r.status === 503) { message.error('Pagamento PIX não está configurado neste servidor'); return }
  if (r.ok) { message.success('Pedido reembolsado'); irMinhasVendas() } else message.error('Falha ao reembolsar')
}

// ── Vender / anúncios ────────────────────────────────────────────────────────
async function irMeusAnuncios() {
  venderView.value = 'anuncios'
  loadingAnuncios.value = true
  try { const r = await api.get('/auth/produtos/meus'); meusAnuncios.value = r.ok ? await r.json() : [] }
  finally { loadingAnuncios.value = false }
}
function abrirNovoProduto() {
  novoForm.value = { titulo: '', descricao: '', preco: null, unidade: 'kg', quantidade: 1 }
  novoImagemIds.value = []
  novoImagemPreviews.value = []
  showNovoModal.value = true
}
async function onPickImagem(e: Event) {
  const input = e.target as HTMLInputElement
  const file = input.files?.[0]
  if (!file) return
  uploadingImg.value = true
  try {
    const form = new FormData()
    form.append('file', file, file.name)
    const di = getDeviceInfo()
    const res = await fetch(`${ENDERECO_DE_REDE_DA_API}/imagens`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${authStore.sessionToken}`,
        'x-device-info': JSON.stringify({
          user_agent: di.user_agent, device_type: di.device_type, screen_resolution: di.screen_resolution,
          screen_color_depth: di.screen_color_depth, pixel_ratio: di.pixel_ratio,
        }),
      },
      body: form,
    })
    const data = await res.json().catch(() => ({}))
    if (!res.ok || !data?.imagem?.id) { message.error(data?.error ?? 'Falha ao enviar imagem'); return }
    novoImagemIds.value.push(data.imagem.id)
    novoImagemPreviews.value.push(data.imagem.imagem_url ?? '')
  } catch { message.error('Erro ao enviar imagem') } finally { uploadingImg.value = false; input.value = '' }
}
function removerNovaImagem(i: number) {
  novoImagemIds.value.splice(i, 1)
  novoImagemPreviews.value.splice(i, 1)
}
async function criarProduto() {
  criando.value = true
  try {
    const res = await api.post('/auth/produtos', {
      titulo: novoForm.value.titulo.trim(),
      descricao: novoForm.value.descricao.trim() || null,
      preco: novoForm.value.preco,
      unidade: novoForm.value.unidade,
      quantidade_disponivel: novoForm.value.quantidade,
      imagem_ids: novoImagemIds.value,
    })
    if (res.ok) { message.success('Anúncio publicado!'); showNovoModal.value = false; irMeusAnuncios() }
    else message.error('Não foi possível publicar')
  } catch { message.error('Erro de conexão') } finally { criando.value = false }
}
async function alternarAtivo(p: Produto) {
  const r = await api.put(`/auth/produtos/${p.id}`, { ativo: !p.ativo })
  if (r.ok) irMeusAnuncios()
}
async function removerAnuncio(p: Produto) {
  const r = await api.delete(`/auth/produtos/${p.id}`)
  if (r.ok) { message.success('Anúncio removido'); irMeusAnuncios() }
}

// ── Modo / init ──────────────────────────────────────────────────────────────
function setModo(m: 'comprar' | 'vender') {
  modo.value = m
  if (m === 'comprar' && comprarView.value === 'produtos') loadProdutos()
  if (m === 'vender' && venderView.value === 'anuncios') irMeusAnuncios()
}

onMounted(async () => {
  try {
    const r = await api.get('/auth/pagamento/status')
    if (r.ok) pixConfigurado.value = (await r.json()).pix_efi_configurado ?? false
  } catch { /* ignore */ }
  loadProdutos()
  loadEnderecos()
  await handleDeepLink()
})

/**
 * Bell → mercado deep-links land here. `?conversa=<compraId>` opens the chat
 * for that order; `?compra=<id>` is a placeholder for a future "open this
 * order" landing — for now we just switch into the "compras" view.
 */
async function handleDeepLink() {
  const conversaCompraId = typeof route.query.conversa === 'string' ? route.query.conversa : null
  const compraId = typeof route.query.compra === 'string' ? route.query.compra : null
  if (conversaCompraId) {
    const conv = await chatStore.openCompra(conversaCompraId)
    if (conv) showChat.value = true
    router.replace({ query: { ...route.query, conversa: undefined } })
  } else if (compraId) {
    modo.value = 'comprar'
    comprarView.value = 'compras'
    router.replace({ query: { ...route.query, compra: undefined } })
  }
}
watch(() => route.query, () => { handleDeepLink() })
</script>

<style scoped lang="sass">
$tablet: 640px

.mercado
  padding-bottom: 20px

.container
  width: 50%
  margin: 0 auto
  padding: 0 var(--n-padding-left, 16px)
  @media (max-width: $tablet)
    width: 100vw
  @media (min-width: $tablet)
    width: 45rem

.titulo
  color: #fff
  text-align: center
  font-weight: bold
  font-size: 1.3rem
  margin-top: 0.5rem
  margin-bottom: 0.5rem

.sub-toggle
  display: flex
  gap: 8px
  justify-content: center
  flex-wrap: wrap
  margin-bottom: 10px

.search-container
  margin-bottom: 10px

.filtros
  display: flex
  gap: 8px
  flex-wrap: wrap
  margin: 8px 0

.pager
  display: flex
  align-items: center
  justify-content: center
  gap: 14px
  margin-top: 14px

.pager-info
  font-size: 0.85rem
  color: rgba(255, 255, 255, 0.6)

.grid
  display: grid
  grid-template-columns: repeat(auto-fill, minmax(150px, 1fr))
  gap: 12px

.produto-card
  background-color: rgba(255, 255, 255, 0.04)
  border-radius: 8px
  overflow: hidden
  cursor: pointer
  transition: background-color 0.15s
  &:hover
    background-color: rgba(255, 255, 255, 0.08)

.produto-foto
  height: 110px
  background-color: rgba(255, 255, 255, 0.06)
  display: flex
  align-items: center
  justify-content: center
  font-size: 2rem

.produto-info
  padding: 8px 10px

.produto-titulo
  font-weight: 600
  font-size: 0.9rem

.produto-preco
  color: #36ad6a
  font-weight: 700
  margin-top: 2px

.produto-unidade
  color: rgba(255, 255, 255, 0.5)
  font-weight: 400
  font-size: 0.8rem

.produto-vendedor
  font-size: 0.78rem
  color: rgba(255, 255, 255, 0.5)
  margin-top: 2px

.produto-nota
  font-size: 0.78rem
  color: #f0a020
  margin-top: 2px

.lista
  display: flex
  flex-direction: column
  gap: 8px

.pedido-row
  background-color: rgba(255, 255, 255, 0.04)
  border-radius: 8px
  padding: 10px 12px

.pedido-topo
  display: flex
  justify-content: space-between
  align-items: center
  gap: 8px

.pedido-titulo
  font-weight: 600

.pedido-sub
  font-size: 0.8rem
  color: rgba(255, 255, 255, 0.6)
  margin-top: 2px

.pedido-acoes
  display: flex
  gap: 8px
  margin-top: 8px

.campo
  display: flex
  flex-direction: column
  gap: 6px
  flex: 1
  min-width: 0
  margin-top: 10px

.campo-label
  font-size: 0.85rem
  color: rgba(255, 255, 255, 0.7)

.campo-linha
  display: flex
  gap: 10px
  flex-wrap: wrap

.fotos-upload
  display: flex
  gap: 8px
  flex-wrap: wrap

.foto-thumb
  position: relative
  width: 64px
  height: 64px
  border-radius: 6px
  background-color: rgba(255, 255, 255, 0.06)
  background-size: cover
  background-position: center

.foto-remove
  position: absolute
  top: -6px
  right: -6px
  width: 18px
  height: 18px
  border-radius: 50%
  border: none
  background: #d03050
  color: #fff
  cursor: pointer
  line-height: 1
  font-size: 0.85rem

.foto-add
  width: 64px
  height: 64px
  border-radius: 6px
  border: 1px dashed rgba(255, 255, 255, 0.3)
  display: flex
  align-items: center
  justify-content: center
  cursor: pointer
  color: rgba(255, 255, 255, 0.6)
  font-size: 0.8rem

.modal-foto
  height: 140px
  border-radius: 8px
  background-color: rgba(255, 255, 255, 0.06)
  display: flex
  align-items: center
  justify-content: center
  font-size: 2.5rem
  margin-bottom: 10px

.modal-desc
  font-size: 0.88rem
  color: rgba(255, 255, 255, 0.75)
  margin: 0 0 6px

.modal-preco
  font-size: 1.1rem
  font-weight: 700
  color: #36ad6a

.modal-sub
  font-size: 0.8rem
  color: rgba(255, 255, 255, 0.55)
  margin-bottom: 6px

.avaliar-linha
  display: flex
  align-items: center
  gap: 10px
  font-size: 0.85rem
  color: rgba(255, 255, 255, 0.75)

.avaliacoes-resumo
  margin-top: 6px
  font-size: 0.82rem
  color: #f0a020

.avaliacoes-lista
  margin-top: 10px
  display: flex
  flex-direction: column
  gap: 10px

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

.avaliacao-responder
  display: flex
  gap: 6px
  margin-top: 6px

.pix-qr
  display: block
  width: 200px
  max-width: 60vw
  margin: 0 auto 10px
  border-radius: 8px
  background: #fff

.pix-total
  text-align: center
  font-weight: 700
  margin: 8px 0

.pix-pago
  text-align: center
  font-size: 1.1rem
  color: #36ad6a
  padding: 16px 0

.mercado-filler
  height: 84px

.bottom-action-bar
  position: fixed
  bottom: 0
  left: 50%
  transform: translateX(-50%)
  width: 100vw
  z-index: 1000
  background-color: rgb(24, 24, 28)
  border-top: 1px solid rgba(255, 255, 255, 0.1)
  display: flex
  justify-content: space-evenly
  align-items: stretch
  height: 64px
  @media (min-width: $tablet)
    width: 45rem

.bottom-item
  flex: 1
  background: transparent
  border: none
  color: rgba(255, 255, 255, 0.6)
  font-size: 0.95rem
  font-weight: 600
  cursor: pointer
  display: flex
  align-items: center
  justify-content: center
  gap: 6px
  &.active
    color: #36ad6a
    border-top: 2px solid #36ad6a
</style>
