<script lang="ts">
// As etiquetas que já existem ficam guardadas entre uma abertura e outra do
// campo (por lente), para a sugestão sair na primeira letra: antes cada
// abertura esperava duas idas ao servidor. O que está guardado é usado na
// hora e renovado por trás.
const guardadas = new Map<string, string[]>()
</script>

<script setup lang="ts">
// Campo de digitar uma etiqueta nova, com sugestão das que já existem
// (2026-11-29). Vai no slot `#input` de todo <n-dynamic-tags
// class="etiquetas-campo">: ao começar a escrever, abre embaixo a lista das
// etiquetas que já existem e combinam com o que foi digitado — primeiro as do
// dono da lente (pessoa ou grupo), depois as mais usadas na feira. Tocar numa
// adiciona; Enter (ou tocar fora) adiciona o que foi digitado, como antes.
// Sugerir a que já existe evita "horta", "Hortaliça" e "hortaliças" virarem
// três etiquetas (e três botões no filtro do feed).
import { computed, nextTick, onBeforeUnmount, onMounted, ref } from 'vue'
import { NAutoComplete } from 'naive-ui'
import { api } from '../utils/api'
import { grupoContexto } from '../stores/GrupoContexto'

const props = defineProps<{
  /** Do slot do n-dynamic-tags: adiciona a etiqueta (sem argumento ou vazio: só fecha o campo). */
  submit: (valor?: string) => void
  /** Etiquetas já postas neste campo — não são sugeridas de novo. */
  escolhidas: string[]
  /** Moderação: só as da feira (as "minhas" são de quem modera, não do anúncio). */
  soDaFeira?: boolean
  maxlength?: number
}>()

const texto = ref('')
const campo = ref<{ focus: () => void; $el?: HTMLElement } | null>(null)
const existentes = ref<string[]>([])
// No teclado do celular a palavra fica "em composição" (sublinhada) e o Naive
// só entrega o valor quando ela termina — a sugestão só aparecia depois da
// palavra inteira. Aqui o valor é lido direto do <input> a cada tecla e posto
// no MESMO `texto` que o campo mostra. Tem de ser o mesmo: com um valor à
// parte, o campo (controlado por `texto`, ainda vazio) era redesenhado a cada
// tecla e apagava o que a pessoa estava escrevendo.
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

const opcoes = computed(() => {
  const q = chave(texto.value)
  if (!q) return []
  const postas = new Set(props.escolhidas.map(chave))
  const combinam = existentes.value.filter((n) => chave(n).includes(q) && !postas.has(chave(n)))
  // Primeiro as que COMEÇAM com o digitado.
  combinam.sort((a, b) => Number(chave(b).startsWith(q)) - Number(chave(a).startsWith(q)))
  return combinam.slice(0, 8).map((n) => ({ label: n, value: n }))
})

let enviado = false
let espera: ReturnType<typeof setTimeout> | null = null
function enviar(valor: string) {
  if (enviado) return
  enviado = true
  if (espera) clearTimeout(espera)
  props.submit(valor.trim().replace(/\s+/g, ' '))
}
function aoTeclar(e: KeyboardEvent) {
  // Enter com a lista aberta e uma opção destacada é do n-auto-complete
  // (vira `select`); sem opção destacada, adiciona o que foi digitado.
  // O setTimeout dá a vez ao `select` do n-auto-complete (opção destacada pelas setas).
  if (e.key === 'Enter' && !e.isComposing) setTimeout(() => enviar(texto.value), 0)
}
function aoSairDoCampo() {
  // Tocar numa sugestão tira o foco do campo ANTES do `select` chegar: espera
  // um instante para não gravar o pedaço digitado ("hor") no lugar dela.
  espera = setTimeout(() => enviar(texto.value), 180)
}

onMounted(() => {
  void carregar()
  void nextTick(() => campo.value?.focus())
  // Na captura: vale para toda tecla, inclusive no meio da composição.
  campo.value?.$el?.addEventListener('input', lerDoCampo, true)
  campo.value?.$el?.addEventListener('compositionupdate', lerDoCampo, true)
})
onBeforeUnmount(() => {
  if (espera) clearTimeout(espera)
  campo.value?.$el?.removeEventListener('input', lerDoCampo, true)
  campo.value?.$el?.removeEventListener('compositionupdate', lerDoCampo, true)
})
</script>

<template>
  <n-auto-complete
    ref="campo"
    v-model:value="texto"
    :options="opcoes"
    :input-props="{ maxlength: maxlength ?? 40, autocapitalize: 'off', enterkeyhint: 'done' }"
    :get-show="() => opcoes.length > 0"
    size="small"
    placeholder=""
    class="etiqueta-input"
    data-test="etiqueta-input"
    @select="(v: string | number) => enviar(String(v))"
    @keydown="aoTeclar"
    @blur="aoSairDoCampo"
  />
</template>

<style scoped lang="sass">
.etiqueta-input
  width: 150px
  max-width: 100%
</style>
