<template>
  <!--
    Seletor das cidades onde o vendedor (usuário ou grupo) faz entrega local.
    Busca municípios no backend (/auth/zarc/municipios — a base IBGE já usada
    pelo ZARC) e também aceita entrada livre no formato "Cidade/UF" (tag),
    para o caso da base não estar carregada no servidor. A lista escolhida é
    enviada inteira no PUT (replace-all); vazia = entrega só no próprio
    município do endereço do vendedor.
  -->
  <!-- `show` controlado + useBackButtonClose: o Voltar do celular com a lista
       aberta fecha a lista em vez de sair da tela (2026-10-10). -->
  <n-select
    :value="selectValue"
    :show="aberto"
    multiple
    filterable
    tag
    remote
    clearable
    :loading="buscando"
    :disabled="disabled"
    :options="options"
    :placeholder="placeholder ?? 'Cidades onde você entrega (ex.: Osasco/SP)'"
    @update:show="(v: boolean) => (aberto = v)"
    @search="buscar"
    @update:value="onUpdate"
  />
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { useMessage } from 'naive-ui'
import { api } from '../utils/api'
import { useBackButtonClose } from '../utils/backButtonClose'

export interface EntregaCidade {
  cidade: string
  uf: string
  ibge_code?: string | null
}

const props = defineProps<{ modelValue: EntregaCidade[]; placeholder?: string; disabled?: boolean }>()
const emit = defineEmits<{ (e: 'update:modelValue', v: EntregaCidade[]): void }>()

const message = useMessage()
const buscando = ref(false)
// Lista suspensa aberta? O Voltar do celular fecha só ela (pilha dos modais).
const aberto = ref(false)
useBackButtonClose(aberto)
const sugestoes = ref<{ label: string; value: string }[]>([])

// Valor canônico de uma cidade no select: "Cidade/UF|ibge" (ibge opcional).
function toValue(c: EntregaCidade): string {
  return `${c.cidade}/${c.uf}${c.ibge_code ? `|${c.ibge_code}` : ''}`
}
function fromValue(v: string): EntregaCidade | null {
  const [rotulo, ibge] = v.split('|')
  const m = rotulo?.match(/^(.{2,})\/([A-Za-z]{2})$/)
  if (!m || m[1] === undefined || m[2] === undefined) return null
  return { cidade: m[1].trim(), uf: m[2].toUpperCase(), ibge_code: ibge || null }
}

const selectValue = computed(() => props.modelValue.map(toValue))

// As cidades já escolhidas precisam existir como opção para o select
// renderizar o rótulo; as sugestões da busca entram por cima.
const options = computed(() => {
  const escolhidas = props.modelValue.map((c) => ({ label: `${c.cidade}/${c.uf}`, value: toValue(c) }))
  const vistos = new Set(escolhidas.map((o) => o.value))
  return [...escolhidas, ...sugestoes.value.filter((o) => !vistos.has(o.value))]
})

let buscaTimer: ReturnType<typeof setTimeout> | null = null
function buscar(q: string) {
  if (buscaTimer) clearTimeout(buscaTimer)
  const query = q.trim()
  if (query.length < 2) { sugestoes.value = []; return }
  buscaTimer = setTimeout(async () => {
    buscando.value = true
    try {
      const r = await api.get(`/auth/zarc/municipios?q=${encodeURIComponent(query)}`)
      if (r.ok) {
        const rows = (await r.json()) as { geocodigo: string; nome: string; uf: string }[]
        sugestoes.value = (Array.isArray(rows) ? rows : []).map((m) => ({
          label: `${m.nome}/${m.uf}`,
          value: `${m.nome}/${m.uf}|${m.geocodigo}`,
        }))
      }
    } catch { /* base de municípios indisponível — a entrada livre cobre */ }
    finally { buscando.value = false }
  }, 250)
}

/** Sem acento e minúsculo, para casar "Londrina" com "LONDRINA"/"Lôndrina". */
function chave(texto: string): string {
  return texto.normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLowerCase()
}

/**
 * Texto digitado sem UF ("Londrina") → a cidade da lista de sugestões com
 * esse nome exato. É o que acontece no celular quando a pessoa digita e
 * aperta Ir/Enter em vez de tocar na sugestão: o n-select cria a tag com o
 * texto cru, e aqui ela vira a cidade que apareceu para selecionar. Com
 * mais de uma cidade de mesmo nome (UFs diferentes) ou nenhuma, devolve
 * null e vale o aviso de formato.
 */
function resolverPeloNome(texto: string): EntregaCidade | null {
  const alvo = chave(texto)
  if (!alvo) return null
  const candidatas = sugestoes.value
    .map((o) => fromValue(o.value))
    .filter((c): c is EntregaCidade => !!c && chave(c.cidade) === alvo)
  return candidatas.length === 1 ? candidatas[0]! : null
}

function onUpdate(values: string[]) {
  const cidades: EntregaCidade[] = []
  let invalida = false
  for (const v of values ?? []) {
    const c = fromValue(v) ?? resolverPeloNome(v)
    if (c) cidades.push(c)
    else invalida = true
  }
  if (invalida) message.warning('Escolha a cidade na lista, ou digite "Cidade/UF" (ex.: Osasco/SP)')
  emit('update:modelValue', cidades)
}
</script>
