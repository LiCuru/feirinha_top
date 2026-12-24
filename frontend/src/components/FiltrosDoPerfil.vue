<script lang="ts">
// Funções puras usadas também pelas páginas (um <script setup> não pode exportar funções).
export interface FiltrosDoPerfilValor { precoMin: number | null; precoMax: number | null; etiqueta: string | null }

/** Os parâmetros que /produtos entende, a partir do que foi escolhido. */
export function paramsDosFiltros(f: FiltrosDoPerfilValor): string {
  const p = new URLSearchParams()
  if (f.precoMin != null) p.set('preco_min', String(f.precoMin))
  if (f.precoMax != null) p.set('preco_max', String(f.precoMax))
  if (f.etiqueta) p.set('etiqueta', f.etiqueta)
  const s = p.toString()
  return s ? `&${s}` : ''
}
export function temFiltroAtivo(f: FiltrosDoPerfilValor): boolean {
  return f.precoMin != null || f.precoMax != null || !!f.etiqueta
}
</script>

<script setup lang="ts">
// Filtros da vitrine de um perfil (2026-12-20), o mesmo para a pessoa e para
// o grupo: preço mínimo e máximo numa linha e, embaixo, as etiquetas dos
// anúncios daquele perfil — os mesmos dois filtros da vitrine da feirinha.
// O componente só guarda o que foi escolhido e avisa (`mudou`); quem busca os
// anúncios é a página. O preço espera a pessoa parar de digitar.
import { onBeforeUnmount } from 'vue'
import FiltroEtiquetas, { type EtiquetaDaFeira } from './FiltroEtiquetas.vue'

const props = defineProps<{ modelValue: FiltrosDoPerfilValor; etiquetas: EtiquetaDaFeira[] }>()
const emit = defineEmits<{ 'update:modelValue': [v: FiltrosDoPerfilValor]; mudou: [] }>()

let espera: ReturnType<typeof setTimeout> | null = null
onBeforeUnmount(() => { if (espera) clearTimeout(espera) })

function preco(campo: 'precoMin' | 'precoMax', v: number | null) {
  emit('update:modelValue', { ...props.modelValue, [campo]: v })
  if (espera) clearTimeout(espera)
  espera = setTimeout(() => emit('mudou'), 400)
}
function etiqueta(chave: string | null) {
  if (espera) { clearTimeout(espera); espera = null }
  emit('update:modelValue', { ...props.modelValue, etiqueta: chave })
  emit('mudou')
}
function limpar() {
  if (espera) { clearTimeout(espera); espera = null }
  emit('update:modelValue', { precoMin: null, precoMax: null, etiqueta: null })
  emit('mudou')
}
</script>

<template>
  <div class="filtros-do-perfil" data-test="filtros-do-perfil">
    <div class="filtros-preco" data-test="filtros-preco">
      <n-input-number
        :value="modelValue.precoMin" placeholder="R$ mín" :min="0" :show-button="false" size="small" class="filtro-preco" clearable
        :input-props="{ 'aria-label': 'Preço mínimo', inputmode: 'decimal' }"
        data-test="filtro-preco-min"
        @update:value="(v: number | null) => preco('precoMin', v)"
      />
      <n-input-number
        :value="modelValue.precoMax" placeholder="R$ máx" :min="0" :show-button="false" size="small" class="filtro-preco" clearable
        :input-props="{ 'aria-label': 'Preço máximo', inputmode: 'decimal' }"
        data-test="filtro-preco-max"
        @update:value="(v: number | null) => preco('precoMax', v)"
      />
    </div>
    <FiltroEtiquetas :etiquetas="etiquetas" :model-value="modelValue.etiqueta" @update:model-value="etiqueta" />
    <div v-if="temFiltroAtivo(modelValue)" class="filtros-limpar">
      <n-button size="small" type="info" ghost data-test="filtros-limpar" @click="limpar">Limpar filtros</n-button>
    </div>
  </div>
</template>

<style scoped lang="sass">
.filtros-do-perfil
  margin-bottom: 12px

.filtros-preco
  display: flex
  justify-content: space-between
  gap: 8px
  margin: 8px 0

.filtro-preco
  flex: 0 1 48%
  min-width: 0

.filtros-limpar
  display: flex
  justify-content: center
  margin-top: 8px
</style>
