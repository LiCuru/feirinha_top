<script setup lang="ts">
// Filtro por etiqueta no topo do feed da Feirinha Top (2026-11-19), o mesmo
// nas duas vitrines (deslogada e logada). As etiquetas vêm do próprio feed
// (`etiquetas` na resposta de /produtos): o que os anúncios visíveis para esta
// cidade têm, somado pelo NOME — "Hortaliças" de uma vendedora e "hortaliças"
// de outra são um botão só. Tocar filtra; tocar de novo (ou "Todas") limpa.
// Uma linha só, que rola para o lado, para não empurrar os anúncios para baixo.
//
// 2026-11-28: a lista fica ESCONDIDA atrás do botão "Etiquetas" — com muitos
// anúncios ela acumula. Tocar no botão mostra; tocar de novo esconde. Com a
// lista fechada, a etiqueta que está filtrando continua à vista ao lado do
// botão (com um ✕ para tirar), para ninguém ficar com um filtro ligado sem ver.
import { computed, ref } from 'vue'

export interface EtiquetaDaFeira { chave: string; nome: string; anuncios: number }

const props = defineProps<{ etiquetas: EtiquetaDaFeira[]; modelValue: string | null }>()
const emit = defineEmits<{ 'update:modelValue': [chave: string | null] }>()

const aberto = ref(false)
const escolhida = computed(() => props.etiquetas.find((e) => e.chave === props.modelValue) ?? null)
</script>

<template>
  <div v-if="etiquetas.length" class="filtro-etiquetas" data-test="filtro-etiquetas" role="group" aria-label="Filtrar por etiqueta">
    <n-button
      size="small" round type="info" ghost class="filtro-etiqueta"
      :aria-expanded="aberto"
      data-test="filtro-etiquetas-abrir"
      @click="aberto = !aberto"
    >Etiquetas <span class="filtro-etiqueta-n">{{ aberto ? '▴' : '▾' }}</span></n-button>
    <template v-if="aberto">
      <n-button
        size="small" round type="info" :ghost="modelValue !== null" class="filtro-etiqueta"
        data-test="filtro-etiqueta-todas"
        @click="emit('update:modelValue', null)"
      >Todas</n-button>
      <n-button
        v-for="e in etiquetas" :key="e.chave"
        size="small" round type="info" :ghost="modelValue !== e.chave" class="filtro-etiqueta"
        :aria-pressed="modelValue === e.chave"
        data-test="filtro-etiqueta"
        @click="emit('update:modelValue', modelValue === e.chave ? null : e.chave)"
      >{{ e.nome }} <span class="filtro-etiqueta-n">{{ e.anuncios }}</span></n-button>
    </template>
    <n-button
      v-else-if="escolhida"
      size="small" round type="info" class="filtro-etiqueta"
      :title="`Tirar o filtro ${escolhida.nome}`"
      data-test="filtro-etiqueta-escolhida"
      @click="emit('update:modelValue', null)"
    >{{ escolhida.nome }} <span class="filtro-etiqueta-n">✕</span></n-button>
  </div>
</template>

<style scoped lang="sass">
.filtro-etiquetas
  display: flex
  gap: 8px
  overflow-x: auto
  padding: 2px 0 8px
  margin: 0 0 6px
  scrollbar-width: thin
.filtro-etiqueta
  flex: 0 0 auto
.filtro-etiqueta-n
  margin-left: 6px
  opacity: 0.7
  font-size: 0.78em
</style>
