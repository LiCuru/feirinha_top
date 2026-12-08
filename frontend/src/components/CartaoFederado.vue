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
  <div class="cartao-federado" data-test="cartao-federado">
    <div class="origem" data-test="federado-origem">
      <span class="origem-rotulo">De outra feirinha</span>
      <span class="origem-nome">{{ item.federado.feirinha_nome }}</span>
    </div>

    <div class="vendedor">
      <n-avatar round :size="28" class="vendedor-avatar">{{ iniciais }}</n-avatar>
      <a
        v-if="item.federado.url_vendedor"
        class="vendedor-nome is-link" :style="estiloLink"
        :href="item.federado.url_vendedor" target="_blank" rel="noopener"
        data-test="federado-vendedor"
      >{{ item.vendedor_nome }}</a>
      <span v-else class="vendedor-nome" data-test="federado-vendedor">{{ item.vendedor_nome }}</span>
    </div>

    <!-- Mais de uma foto, ou alguma produção vinculada: o mesmo carrossel do
         cartão de casa. As fotos abrem o anúncio lá; o slide da produção abre
         a página da produção lá. Toque por eventos de ponteiro, não `click`:
         o n-carousel engole o click (ver ProdutoCard). -->
    <n-carousel
      v-if="comCarrossel"
      :show-dots="true" :show-arrow="true" :autoplay="false"
      class="carrossel carousel-fit" data-test="federado-carrossel"
    >
      <div
        v-for="img in item.imagens" :key="img.id"
        class="carousel-fit-slide slide" role="link" tabindex="0"
        :aria-label="`Abrir ${item.titulo} em ${item.federado.feirinha_nome}`"
        data-test="federado-slide-foto"
        @pointerdown="toqueInicio" @pointerup="toqueFim($event, () => abrir(item.federado.url_anuncio))"
        @keyup.enter="abrir(item.federado.url_anuncio)"
      >
        <img :src="miniaturaDe(img.imagem_url)" :alt="item.titulo" loading="lazy" decoding="async" @error="aoFalharMiniatura($event, img.imagem_url)" />
      </div>
      <div
        v-for="p in producoes" :key="`producao:${p.id}`"
        class="carousel-fit-slide slide slide-producao" role="link" tabindex="0"
        :aria-label="`Ver a produção de ${item.titulo} em ${item.federado.feirinha_nome}`"
        data-test="federado-slide-producao"
        @pointerdown="toqueInicio" @pointerup="toqueFim($event, () => abrir(p.url))"
        @keyup.enter="abrir(p.url)"
      >
        <img :src="miniaturaDe(p.imagem_url)" alt="" loading="lazy" decoding="async" @error="aoFalharMiniatura($event, p.imagem_url)" />
        <div class="producao-capa">
          <n-icon :size="52" :color="themeVars.infoColor" class="producao-icone"><IconeAba nome="plantas" /></n-icon>
          <span class="producao-rotulo" :style="estiloLink">Clique para ver a produção</span>
          <span class="producao-onde">em {{ item.federado.feirinha_nome }}</span>
        </div>
      </div>
    </n-carousel>
    <a v-else class="foto" :href="item.federado.url_anuncio" target="_blank" rel="noopener" :aria-label="`Abrir ${item.titulo} em ${item.federado.feirinha_nome}`">
      <img v-if="foto" :src="miniaturaDe(foto)" :alt="item.titulo" loading="lazy" decoding="async" @error="aoFalharMiniatura($event, foto)" />
      <span v-else class="foto-vazia">🧺</span>
    </a>

    <div class="info">
      <a class="titulo" :href="item.federado.url_anuncio" target="_blank" rel="noopener" data-test="federado-titulo">{{ item.titulo }}</a>
      <div v-if="item.preco_min != null" class="preco" data-test="federado-preco">
        <span v-if="item.preco_max != null && item.preco_max > item.preco_min" class="desde">desde</span>
        {{ brl(item.preco_min) }}<span v-if="item.unidade" class="unidade"> / {{ item.unidade }}</span>
      </div>
      <p v-if="item.descricao" class="descricao">{{ item.descricao }}</p>
      <!-- O mesmo selo do cartão de casa: mesma frase, mesma pílula verde,
           encostada à direita. -->
      <div class="entrega" data-test="federado-entrega">
        <span>
          {{ entrega }}
          <span v-if="aConfirmar" class="nota">· a confirmar pela sua cidade</span>
        </span>
      </div>
      <div v-if="item.tags.length > 0" class="tags">
        <n-tag
          v-for="t in item.tags" :key="t.id" size="small" round :bordered="false"
          class="etiqueta" :class="{ filtra: etiquetasFiltram }"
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

    <n-modal v-model:show="esconderAberto" preset="card" title="Esconder este anúncio" style="max-width: 460px" :mask-closable="!escondendo">
      <p class="aviso-modal">
        <strong>{{ item.titulo }}</strong> some do Mercado daqui na hora. Ele
        continua existindo na feirinha de origem. Para mostrar de novo, vá em
        Moderação → Feirinhas.
      </p>
      <n-input v-model:value="motivo" type="textarea" placeholder="Por que está escondendo (fica registrado)" maxlength="300" show-count :autosize="{ minRows: 2, maxRows: 5 }" data-test="federado-motivo" />
      <template #footer>
        <div class="fim">
          <n-button :disabled="escondendo" @click="esconderAberto = false">Voltar</n-button>
          <n-button type="warning" :loading="escondendo" :disabled="motivo.trim().length < 3" data-test="federado-esconder-confirmar" @click="esconder">Esconder</n-button>
        </div>
      </template>
    </n-modal>
  </div>
</template>

<script setup lang="ts">
import { ref, computed } from 'vue'
import { useMessage, useThemeVars } from 'naive-ui'
import { api } from '../utils/api'
import IconeAba from './IconeAba.vue'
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
// Cor do cartão de fora (D121, 2026-12-07): roxo-berinjela, o único tom que o
// app ainda não usava (azul = tocável, âmbar = marca, verde/amarelo/vermelho =
// sucesso/aviso/erro). Reforça a faixa "De outra feirinha", que continua
// sendo o aviso de verdade; a cor sozinha não basta para quem não distingue
// tons. Sutil de propósito: o cartão de fora não pode chamar mais atenção que
// o de casa. Uma cor só para todas as feirinhas de fora.
$fora-fundo: #241f2e
$fora-faixa: #3a2f4d
$fora-filete: #9d86c9

.cartao-federado
  position: relative
  background-color: $fora-fundo
  border-left: 3px solid $fora-filete
  border-radius: 8px
  overflow: hidden

.origem
  display: flex
  align-items: baseline
  gap: 6px
  flex-wrap: wrap
  padding: 5px 10px
  font-size: 0.74rem
  background-color: $fora-faixa
.origem-rotulo
  text-transform: uppercase
  letter-spacing: 0.04em
  opacity: 0.7
.origem-nome
  font-weight: 700
  overflow-wrap: anywhere

.vendedor
  display: flex
  align-items: center
  gap: 10px
  padding: 8px 10px
  background-color: rgba(255, 255, 255, 0.03)
.vendedor-avatar
  flex-shrink: 0
.vendedor-nome
  font-size: 0.9rem
  min-width: 0
  overflow-wrap: anywhere
  &.is-link
    text-decoration: none
    cursor: pointer

.foto
  display: flex
  align-items: center
  justify-content: center
  width: 100%
  max-height: min(48vh, 360px)
  aspect-ratio: 4 / 3
  background-color: rgba(0, 0, 0, 0.25)
  overflow: hidden
  text-decoration: none
  img
    width: 100%
    height: 100%
    object-fit: cover
.foto-vazia
  font-size: 2.4rem

// Carrossel: as mesmas medidas do cartão de casa (ProdutoCard).
:deep(.carrossel)
  background-color: rgba(0, 0, 0, 0.25)
  --carousel-fit-max-h: min(48vh, 360px)
  --carousel-fit-fit: cover
.slide
  position: relative
  cursor: pointer
.producao-capa
  position: absolute
  inset: 0
  display: flex
  flex-direction: column
  align-items: center
  justify-content: center
  gap: 8px
  text-align: center
  background: rgba(0, 0, 0, 0.5)
.producao-icone
  filter: drop-shadow(0 1px 4px rgba(0, 0, 0, 0.6))
.producao-rotulo
  font-weight: 800
  font-size: 1.7rem
  line-height: 1.1
  letter-spacing: 0.3px
  padding: 0 16px
  text-shadow: 0 2px 6px rgba(0, 0, 0, 0.7)
.producao-onde
  font-size: 0.82rem
  color: rgba(255, 255, 255, 0.85)
  text-shadow: 0 1px 4px rgba(0, 0, 0, 0.7)

.info
  padding: 8px 10px 12px

.titulo
  display: block
  font-weight: 600
  font-size: 0.9rem
  color: rgba(255, 255, 255, 0.82)
  text-decoration: none
  &:hover
    color: rgba(255, 255, 255, 1)

.preco
  color: #36ad6a
  font-weight: 700
.desde, .unidade
  font-weight: 400
  font-size: 0.8rem
  color: rgba(255, 255, 255, 0.6)

.descricao
  font-size: 0.82rem
  color: rgba(255, 255, 255, 0.7)
  margin: 4px 0
  white-space: pre-line
  overflow-wrap: anywhere

// Selo de entrega: cópia do `.produto-entrega` + `.produto-entrega-envio` do
// cartão de casa (ProdutoCard). Se um mudar, mudar o outro.
.entrega
  display: flex
  align-items: center
  gap: 5px
  width: fit-content
  max-width: 100%
  margin: 2px 0 4px auto
  padding: 2px 8px
  border-radius: 999px
  font-size: 15.75px
  line-height: 1.5
  text-align: right
  color: #63e2b7
  background: rgba(99, 226, 183, 0.10)
  border: 1px solid rgba(99, 226, 183, 0.28)
  &:has(+ .tags)
    margin-bottom: 0
  & + .tags
    margin-top: 15px
.nota
  opacity: 0.75

.tags
  display: flex
  flex-wrap: wrap
  gap: 6px
  margin: 6px 0
.filtra
  cursor: pointer

.ver
  margin-top: 8px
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
.fim
  display: flex
  justify-content: flex-end
  gap: 8px
</style>
