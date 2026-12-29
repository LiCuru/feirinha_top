<template>
  <!--
    Federação (D116, 2026-12-05) — cartão de um anúncio de OUTRA feirinha.

    Fica na mesma lista e na mesma ordem dos anúncios de casa (ProdutoCard),
    mas não vende aqui: sem carrinho, sem estoque, sem avaliação. O toque no
    anúncio e no nome de quem vende abre a página na feirinha de origem, em
    outra aba — a compra, o Pix e a conversa acontecem lá.

    Os links vêm prontos do NOSSO servidor, que os monta com o endereço que a
    operadora cadastrou. A marca "De outra feirinha" fica sempre à vista: a
    pessoa precisa saber que está saindo desta.
  -->
  <div class="produto-card cartao-federado" data-test="cartao-federado">
    <div class="produto-seller">
      <n-avatar round :size="28" class="seller-avatar">{{ iniciais }}</n-avatar>
      <div class="produto-seller-textos">
        <a
          v-if="item.federado.url_vendedor"
          class="produto-seller-nome" :style="estiloLink"
          :href="item.federado.url_vendedor" target="_blank" rel="noopener"
          data-test="federado-vendedor"
        >{{ item.vendedor_nome }}</a>
        <span v-else class="produto-seller-nome" data-test="federado-vendedor">{{ item.vendedor_nome }}</span>
        <div class="origem" data-test="federado-origem">
          De outra feirinha · <strong>{{ item.federado.feirinha_nome }}</strong>
        </div>
      </div>
    </div>

    <!-- Mais de uma foto, ou alguma produção vinculada: o mesmo carrossel do
         cartão de casa. As fotos abrem o anúncio lá; o slide da produção abre
         a página da produção lá. Toque por eventos de ponteiro, não `click`:
         o n-carousel engole o click (ver ProdutoCard). -->
    <n-carousel
      v-if="comCarrossel"
      :show-dots="true" :show-arrow="true" :autoplay="false"
      class="produto-carousel carousel-fit" data-test="federado-carrossel"
    >
      <div
        v-for="img in item.imagens" :key="img.id"
        class="carousel-fit-slide produto-carousel-slide" role="link" tabindex="0"
        :aria-label="`Abrir ${item.titulo} em ${item.federado.feirinha_nome}`"
        data-test="federado-slide-foto"
        @pointerdown="toqueInicio" @pointerup="toqueFim($event, () => abrir(item.federado.url_anuncio))"
        @keyup.enter="abrir(item.federado.url_anuncio)"
      >
        <img :src="miniaturaDe(img.imagem_url)" :alt="item.titulo" loading="lazy" decoding="async" @error="aoFalharMiniatura($event, img.imagem_url)" />
      </div>
      <div
        v-for="p in producoes" :key="`producao:${p.id}`"
        class="carousel-fit-slide produto-carousel-slide" role="link" tabindex="0"
        :aria-label="`Ver a produção de ${item.titulo} em ${item.federado.feirinha_nome}`"
        data-test="federado-slide-producao"
        @pointerdown="toqueInicio" @pointerup="toqueFim($event, () => abrir(p.url))"
        @keyup.enter="abrir(p.url)"
      >
        <img :src="miniaturaDe(p.imagem_url)" alt="" loading="lazy" decoding="async" @error="aoFalharMiniatura($event, p.imagem_url)" />
        <ChamadaProducao rotulo="Clique para ver a produção" :feirinha="item.federado.feirinha_nome" />
      </div>
    </n-carousel>
    <a v-else class="foto carousel-fit" :href="item.federado.url_anuncio" target="_blank" rel="noopener" :aria-label="`Abrir ${item.titulo} em ${item.federado.feirinha_nome}`">
      <div v-if="foto" class="carousel-fit-slide">
        <img :src="miniaturaDe(foto)" :alt="item.titulo" loading="lazy" decoding="async" @error="aoFalharMiniatura($event, foto)" />
      </div>
      <div v-else class="produto-carousel produto-carousel-empty">
        <span class="produto-emoji">🧺</span>
      </div>
    </a>

    <div class="produto-info">
      <a class="produto-titulo clickable" :href="item.federado.url_anuncio" target="_blank" rel="noopener" data-test="federado-titulo">{{ item.titulo }}</a>
      <div v-if="item.preco_min != null" class="produto-preco-row" data-test="federado-preco">
        <div class="produto-preco">
          <span v-if="item.preco_max != null && item.preco_max > item.preco_min" class="produto-preco-desde">desde</span>
          {{ brl(item.preco_min) }}<span v-if="item.unidade" class="produto-unidade"> / {{ item.unidade }}</span>
        </div>
      </div>
      <p v-if="item.descricao" class="produto-descricao">{{ item.descricao }}</p>
      <div class="produto-entrega produto-entrega-envio" data-test="federado-entrega"
        :class="{ 'envio-com-retirada': item.entrega_correios_disponivel && item.entrega_retirada_disponivel && !item.entrega_local_disponivel }">
        <span>
          {{ entrega }}
          <span v-if="aConfirmar" class="produto-entrega-nota">· a confirmar pela sua cidade</span>
        </span>
      </div>
      <div v-if="item.tags.length > 0" class="produto-tags">
        <n-tag
          v-for="t in item.tags" :key="t.id" size="small" round :bordered="false"
          class="etiqueta produto-tag" :class="{ 'produto-tag-filtra': etiquetasFiltram }"
          :role="etiquetasFiltram ? 'button' : undefined" :tabindex="etiquetasFiltram ? 0 : undefined"
          data-test="federado-tag"
          @click="etiquetasFiltram && emit('filtrar-etiqueta', t.nome)"
          @keyup.enter="etiquetasFiltram && emit('filtrar-etiqueta', t.nome)"
        >{{ t.nome }}</n-tag>
      </div>

      <n-button
        tag="a" :href="item.federado.url_anuncio" target="_blank" rel="noopener"
        type="info" ghost block class="ver" data-test="federado-ver"
      >Ver em {{ item.federado.feirinha_nome }}</n-button>
      <p class="aviso">A compra é feita lá, com conta de lá.</p>

      <n-button v-if="podeModerar" text size="small" type="warning" class="esconder" data-test="federado-esconder" @click="abrirEsconder">
        Esconder este anúncio daqui
      </n-button>
    </div>

    <n-modal v-model:show="esconderAberto" preset="card" title="Esconder este anúncio?" style="max-width: 460px" :mask-closable="!escondendo">
      <p class="aviso-modal">
        <strong>{{ item.titulo }}</strong> sai da vitrine daqui e continua na feirinha de origem. Para mostrar de novo, acesse Moderação → Feirinhas.
      </p>
      <n-input v-model:value="motivo" type="textarea" placeholder="Por que está escondendo (fica registrado)" maxlength="300" show-count :autosize="{ minRows: 2, maxRows: 5 }" data-test="federado-motivo" />
      <template #footer>
        <div class="acoes-confirmacao">
          <n-button secondary :disabled="escondendo" @click="esconderAberto = false">Cancelar</n-button>
          <n-button type="primary" :loading="escondendo" :disabled="motivo.trim().length < 3" data-test="federado-esconder-confirmar" @click="esconder">Esconder</n-button>
        </div>
      </template>
    </n-modal>
  </div>
</template>

<script setup lang="ts">
import { ref, computed } from 'vue'
import { useMessage, useThemeVars } from 'naive-ui'
import { api } from '../utils/api'
import ChamadaProducao from './ChamadaProducao.vue'
import { inicioDoToque, toqueValido } from '../utils/toqueSemRolagem'
import { miniaturaDe, aoFalharMiniatura } from '../utils/miniatura'
import { fraseDoSeloDeEntrega } from '../utils/seloDeEntrega'

export interface ItemFederado {
  id: string
  federado: { feirinha_id: string; feirinha_nome: string; url_anuncio: string; url_vendedor: string | null }
  titulo: string
  descricao: string | null
  preco_min: number | null
  preco_max: number | null
  unidade: string | null
  imagens: { id: string; imagem_url: string; principal: boolean }[]
  /** Produções vinculadas ao anúncio lá: a foto e o link da página dela na feirinha de origem. */
  producoes?: { id: string; imagem_url: string; url: string }[]
  tags: { id: string; nome: string }[]
  vendedor_nome: string
  vendedor_tipo: 'pessoa' | 'grupo'
  entrega_local_disponivel: boolean
  entrega_retirada_disponivel: boolean
  entrega_correios_disponivel: boolean
  entrega_local_confirmada: boolean
}

const props = defineProps<{
  item: ItemFederado
  /** Feed com filtro por etiqueta: tocar na etiqueta filtra o feed por ela. */
  etiquetasFiltram?: boolean
  /** Quem tem moderação da plataforma vê "Esconder este anúncio daqui". */
  podeModerar?: boolean
}>()
const emit = defineEmits<{ (e: 'filtrar-etiqueta', nome: string): void; (e: 'ocultado', id: string): void }>()

const message = useMessage()
const themeVars = useThemeVars()
// Azul `info` do tema: é toque que leva a outra tela (convenção do app).
const estiloLink = computed(() => ({ color: themeVars.value.infoColor }))

const foto = computed(() => props.item.imagens[0]?.imagem_url ?? null)
const producoes = computed(() => props.item.producoes ?? [])
const comCarrossel = computed(() => props.item.imagens.length > 1 || producoes.value.length > 0)

/** Abre a página na feirinha de origem, em outra aba (como os links do cartão). */
function abrir(url: string) { window.open(url, '_blank', 'noopener') }

// Toque nos slides: pointerdown + pointerup no mesmo lugar (até 12 px), e não
// enquanto a tela rola. Arrastar para trocar de slide não abre nada. É o
// mesmo critério do cartão de casa (ProdutoCard).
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
const iniciais = computed(() => {
  const partes = props.item.vendedor_nome.trim().split(/\s+/).filter(Boolean)
  return ((partes[0]?.[0] ?? '') + (partes.length > 1 ? (partes[partes.length - 1]?.[0] ?? '') : '')).toUpperCase() || '?'
})
const brl = (n: number) => n.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })

/** Como o produto chega: a mesma frase do cartão de casa (ProdutoCard). */
const entrega = computed(() => fraseDoSeloDeEntrega({
  correios: props.item.entrega_correios_disponivel,
  local: props.item.entrega_local_disponivel,
  retirada: props.item.entrega_retirada_disponivel,
  confirmada: props.item.entrega_local_confirmada,
}))
const aConfirmar = computed(() =>
  !props.item.entrega_local_confirmada && (props.item.entrega_local_disponivel || props.item.entrega_retirada_disponivel))

const esconderAberto = ref(false)
const motivo = ref('')
const escondendo = ref(false)
function abrirEsconder() { motivo.value = ''; esconderAberto.value = true }
async function esconder() {
  if (escondendo.value) return
  escondendo.value = true
  try {
    const r = await api.post(`/auth/moderacao/anuncios-de-fora/${props.item.id}/ocultar`, { motivo: motivo.value.trim() })
    const body = await r.json().catch(() => ({}))
    if (!r.ok) { message.error(body?.error ?? body?.details?.[0] ?? 'Não foi possível esconder'); return }
    esconderAberto.value = false
    message.success('Anúncio escondido')
    emit('ocultado', props.item.id)
  } catch { message.error('Erro de conexão') }
  finally { escondendo.value = false }
}
</script>

<style scoped lang="sass">
@use "./cartaoProduto"

// O roxo identifica a origem em qualquer perfil. O nome fica visível
// mesmo quando não há link para o vendedor.
.cartao-federado
  --janela-destaque: #c6a7f5

.origem
  color: var(--janela-destaque)
  font: 500 .76rem/1.4 var(--janela-fonte)
  letter-spacing: -.025em
  overflow-wrap: anywhere

.foto, a.produto-titulo
  display: block
  text-decoration: none

.produto-tags
  display: flex
  flex-wrap: wrap
  justify-content: flex-end
  gap: 4px 6px
  margin: 4px 0 2px

.ver
  margin-top: 8px
  white-space: normal
  height: auto
  min-height: 36px
  padding-block: 8px
  line-height: 1.35
  text-align: center
  :deep(.n-button__content)
    min-width: 0
    overflow-wrap: anywhere

.aviso
  font-size: 0.74rem
  opacity: 0.65
  text-align: center
  margin: 4px 0 0

.esconder
  display: block
  margin: 8px auto 0

.aviso-modal
  font-size: 0.86rem
  margin: 0 0 10px
</style>
