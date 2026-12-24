<script lang="ts">
// As etiquetas que já existem ficam guardadas entre uma abertura e outra do
// campo (por lente), para a sugestão sair na primeira letra: antes cada
// abertura esperava duas idas ao servidor. O que está guardado é usado na
// hora e renovado por trás.
const guardadas = new Map<string, string[]>()
</script>

<script setup lang="ts">
// Janela de adicionar uma etiqueta (2026-12-20, pedido dela). No mesmo dia:
// a janela passou ao desenho de cartão dos outros modais, mostra o limite de
// etiquetas do campo, e as sugestões soltas embaixo do campo dos anúncios
// saíram: escolher uma que já existe é só aqui dentro. Vai no slot
// `#input` de todo <n-dynamic-tags class="etiquetas-campo">: tocar no "+" abre
// uma janela com um campo para escrever o nome e, embaixo, as etiquetas que já
// existem — primeiro as do dono da lente (pessoa ou grupo), depois as mais
// usadas na feira. Tocar numa adiciona; "Adicionar" (ou Enter) adiciona o que
// foi escrito. Escrever filtra a lista. Antes (2026-11-29) era um campo
// pequeno no lugar do "+", com a sugestão abrindo embaixo dele.
// Mostrar as que já existem evita "horta", "Hortaliça" e "hortaliças" virarem
// três etiquetas (e três botões no filtro do feed).
import { computed, nextTick, onMounted, ref } from 'vue'
import { NButton, NModal } from 'naive-ui'
import { api } from '../utils/api'
import { grupoContexto } from '../stores/GrupoContexto'
import { useBackButtonClose } from '../utils/backButtonClose'

const props = defineProps<{
  /** Do slot do n-dynamic-tags: adiciona a etiqueta (sem argumento ou vazio: só fecha). */
  submit: (valor?: string) => void
  /** Etiquetas já postas neste campo — não são oferecidas de novo. */
  escolhidas: string[]
  /** Moderação: só as da feira (as "minhas" são de quem modera, não do anúncio). */
  soDaFeira?: boolean
  maxlength?: number
  /** Limite de etiquetas deste campo (o mesmo `max` do n-dynamic-tags): a janela diz quantas ainda cabem. */
  max?: number
}>()

const aberto = ref(true)
useBackButtonClose(aberto)
const texto = ref('')
const campo = ref<HTMLInputElement | null>(null)
const existentes = ref<string[]>([])
// O campo é um <input> comum, lido a cada tecla: no teclado do celular a
// palavra fica "em composição" (sublinhada) e tanto o v-model quanto o campo
// do Naive só entregam o valor quando ela termina — a lista só filtraria
// depois da palavra inteira.
function lerDoCampo(e: Event) {
  const alvo = e.target
  if (alvo instanceof HTMLInputElement) texto.value = alvo.value
}

/** Mesma chave do servidor (chaveDaTag): sem acento, minúscula, espaços simples. */
const chave = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').trim().replace(/\s+/g, ' ').toLowerCase()

async function carregar() {
  const lente = `${grupoContexto.value?.id ?? 'pessoal'}:${props.soDaFeira ? 'feira' : 'tudo'}`
  const ja = guardadas.get(lente)
  if (ja) existentes.value = ja
  const pega = (rota: string) => api.get(rota).then((r) => (r.ok ? r.json() : [])).catch(() => [])
  const [minhas, feira] = await Promise.all([props.soDaFeira ? Promise.resolve([]) : pega('/auth/tags'), pega('/auth/tags/sugestoes')])
  const vistos = new Set<string>()
  const nomes: string[] = []
  for (const t of [...(Array.isArray(minhas) ? minhas : []), ...(Array.isArray(feira) ? feira : [])]) {
    const nome = typeof t?.nome === 'string' ? t.nome.trim() : ''
    const k = chave(nome)
    if (!nome || vistos.has(k)) continue
    vistos.add(k)
    nomes.push(nome)
  }
  existentes.value = nomes
  guardadas.set(lente, nomes)
}

/** As que já existem e ainda não estão neste campo; escrevendo, só as que combinam. */
const opcoes = computed(() => {
  const q = chave(texto.value)
  const postas = new Set(props.escolhidas.map(chave))
  const livres = existentes.value.filter((n) => !postas.has(chave(n)))
  if (!q) return livres.slice(0, 40).map((n) => ({ label: n, value: n }))
  const combinam = livres.filter((n) => chave(n).includes(q))
  // Primeiro as que COMEÇAM com o digitado.
  combinam.sort((a, b) => Number(chave(b).startsWith(q)) - Number(chave(a).startsWith(q)))
  return combinam.slice(0, 40).map((n) => ({ label: n, value: n }))
})
/** "2 de 4 etiquetas": quantas já estão no campo e qual é o limite. */
const textoDoLimite = computed(() => {
  if (!props.max) return null
  const n = props.escolhidas.length
  const resta = Math.max(props.max - n, 0)
  return `${n} de ${props.max} etiquetas. ${resta === 1 ? 'Cabe mais 1.' : `Cabem mais ${resta}.`}`
})
const limpo = computed(() => texto.value.trim().replace(/\s+/g, ' '))
/** O que foi escrito já está neste campo (não adiciona de novo). */
const repetida = computed(() => !!limpo.value && props.escolhidas.some((e) => chave(e) === chave(limpo.value)))

let enviado = false
function enviar(valor?: string) {
  if (enviado) return
  enviado = true
  aberto.value = false
  // Escrita igual a uma que já existe (só muda maiúscula ou acento): usa a que existe.
  const nome = valor ? (existentes.value.find((n) => chave(n) === chave(valor)) ?? valor) : undefined
  // Um instante para a janela se fechar antes de o campo sair da tela.
  void nextTick(() => props.submit(nome))
}
function adicionarOEscrito() {
  if (!limpo.value || repetida.value) return
  enviar(limpo.value)
}
function aoTeclar(e: KeyboardEvent) {
  if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); adicionarOEscrito() }
}
/** No computador o cursor já vai para o campo; no celular não, para o teclado não cobrir a lista. */
function aoAbrir() {
  if (typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches) return
  campo.value?.focus()
}

onMounted(() => { void carregar() })
</script>

<template>
  <span class="etiqueta-mais-aberto" aria-hidden="true">+</span>
  <n-modal
    :show="aberto"
    preset="card"
    title="Adicionar etiqueta"
    class="etiqueta-modal"
    style="width: 92vw; max-width: 440px;"
    data-test="etiqueta-modal"
    @after-enter="aoAbrir"
    @update:show="(v: boolean) => { if (!v) enviar() }"
  >
    <p v-if="textoDoLimite" class="etiqueta-limite" data-test="etiqueta-limite">{{ textoDoLimite }}</p>
    <label class="etiqueta-rotulo" for="etiqueta-nome">Nome da etiqueta</label>
    <input
      id="etiqueta-nome"
      ref="campo"
      class="etiqueta-campo-nome"
      type="text"
      :value="texto"
      :maxlength="maxlength ?? 40"
      autocapitalize="off"
      autocomplete="off"
      enterkeyhint="done"
      placeholder="Escreva uma etiqueta nova"
      data-test="etiqueta-input"
      @input="lerDoCampo"
      @compositionupdate="lerDoCampo"
      @keydown="aoTeclar"
    >
    <p v-if="repetida" class="etiqueta-aviso" data-test="etiqueta-repetida">Esta etiqueta já está aqui.</p>
    <template v-if="opcoes.length">
      <p class="etiqueta-rotulo">{{ limpo ? 'Etiquetas que já existem e combinam' : 'Ou toque numa que já existe' }}</p>
      <div class="etiqueta-lista" data-test="etiqueta-existentes">
        <button
          v-for="o in opcoes" :key="o.value" type="button" class="etiqueta-opcao"
          data-test="etiqueta-opcao" @click="enviar(o.value)"
        >{{ o.label }}</button>
      </div>
    </template>
    <p v-else-if="limpo && !repetida" class="etiqueta-aviso">Nenhuma etiqueta que já existe combina. Toque em "Adicionar" para criar esta.</p>
    <template #footer>
      <div class="etiqueta-acoes">
        <n-button ghost data-test="etiqueta-cancelar" @click="enviar()">Cancelar</n-button>
        <n-button type="info" :disabled="!limpo || repetida" data-test="etiqueta-adicionar" @click="adicionarOEscrito">Adicionar</n-button>
      </div>
    </template>
  </n-modal>
</template>

<style lang="sass">
// Sem `scoped`: a janela é desenhada fora do componente (no fim da página).
.etiqueta-mais-aberto
  display: inline-flex
  align-items: center
  justify-content: center
  min-width: 28px
  height: 28px
  opacity: .45
.etiqueta-modal
  .etiqueta-limite
    margin: 0 0 12px
    color: #c3cad0
    font-size: .88rem
  .etiqueta-acoes
    display: flex
    justify-content: flex-end
    gap: 10px
  .etiqueta-rotulo
    display: block
    margin: 14px 0 7px
    font-weight: 600
    font-size: .91rem
    &:first-child
      margin-top: 0
  .etiqueta-campo-nome
    box-sizing: border-box
    display: block
    width: 100%
    padding: 10px 12px
    border: 1px solid #555e64
    border-radius: 7px
    background: #101317
    color: #f2f5f3
    // 16px: abaixo disso o celular dá zoom na página ao tocar no campo.
    font: 400 16px/1.5 "IBM Plex Sans", sans-serif
    &:focus
      outline: 2px solid #70c0e8
      outline-offset: 1px
    &::placeholder
      color: #a5b0b5
  .etiqueta-aviso
    margin: 8px 0 0
    color: #c3cad0
    font-size: .88rem
  .etiqueta-lista
    display: flex
    flex-wrap: wrap
    gap: 8px
    max-height: min(34vh, 240px)
    overflow-y: auto
    overscroll-behavior: contain
    padding: 2px
  .etiqueta-opcao
    min-height: 38px
    padding: 6px 14px
    border: 1px solid #70c0e8
    border-radius: 999px
    background: transparent
    color: #70c0e8
    font: inherit
    cursor: pointer
    &:hover, &:focus-visible
      background: #70c0e81f
</style>
