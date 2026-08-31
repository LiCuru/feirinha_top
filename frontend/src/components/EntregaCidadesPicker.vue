<template>
  <!--
    Seletor das cidades onde o vendedor (usuário ou grupo) faz entrega local.
    Busca municípios no backend (/auth/zarc/municipios — a base IBGE já usada
    pelo ZARC) e também aceita entrada livre no formato "Cidade/UF" (tag),
    para o caso da base não estar carregada no servidor. A lista escolhida é
    enviada inteira no PUT (replace-all); vazia = entrega só no próprio
    município do endereço do vendedor.
  -->
  <n-select
    :value="selectValue"
    multiple
    filterable
    tag
    remote
    clearable
    :loading="buscando"
    :disabled="disabled"
    :options="options"
    :placeholder="placeholder ?? 'Cidades onde você entrega (ex.: Osasco/SP)'"
    @search="buscar"
    @update:value="onUpdate"
  />
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { useMessage } from 'naive-ui'
import { api } from '../utils/api'

export interface EntregaCidade {
  cidade: string
  uf: string
  ibge_code?: string | null
}

const props = defineProps<{ modelValue: EntregaCidade[]; placeholder?: string; disabled?: boolean }>()
const emit = defineEmits<{ (e: 'update:modelValue', v: EntregaCidade[]): void }>()

const message = useMessage()
const buscando = ref(false)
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

function onUpdate(values: string[]) {
  const cidades: EntregaCidade[] = []
  let invalida = false
  for (const v of values ?? []) {
    const c = fromValue(v)
    if (c) cidades.push(c)
    else invalida = true
  }
  if (invalida) message.warning('Use o formato "Cidade/UF" (ex.: Osasco/SP)')
  emit('update:modelValue', cidades)
}
</script>
