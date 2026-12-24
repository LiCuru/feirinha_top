<template>
  <nav class="indice" aria-label="Seções das configurações">
    <button
      v-for="id in visiveis" :id="'indice-' + id" :key="id"
      type="button" :aria-controls="id" @click="irParaSecao(id)"
    >{{ titulosPerfil[id] }}</button>
  </nav>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { irParaSecao, titulosPerfil, type SecaoPerfil } from '../utils/secoesPerfil'

const props = defineProps<{ secoes: (SecaoPerfil | null)[] }>()
const visiveis = computed(() => props.secoes.filter(id => id !== null))
</script>

<style scoped>
.indice {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 138px), 1fr));
  gap: 8px;
  max-width: 600px;
  margin: 0 auto 16px;
  padding: 0 12px;
  scroll-margin-top: 1rem;
}
button {
  min-height: 42px;
  padding: 5px 7px;
  overflow-wrap: anywhere;
  cursor: pointer;
  font: 500 .85rem/1.3 "IBM Plex Mono", monospace;
  background: var(--secao-fundo, #201e19);
  color: var(--secao-cor, #ffcd7e);
  border: 1px solid var(--secao-borda, #826235);
  border-radius: 6px;
}
button:hover, button:focus-visible { background: var(--secao-realce, #46361f); }
button:focus-visible { outline: 2px solid currentColor; outline-offset: 2px; }
</style>
