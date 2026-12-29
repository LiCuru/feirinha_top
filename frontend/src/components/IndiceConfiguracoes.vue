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
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 6px;
  width: min(600px, 100% - 24px);
  margin: 12px auto 14px;
  scroll-margin-top: 1rem;
}
button {
  min-height: 42px;
  padding: 5px;
  overflow-wrap: anywhere;
  text-wrap: balance;
  cursor: pointer;
  font: inherit;
  font-size: .85rem;
  line-height: 1.22;
  font-weight: 500;
  background: var(--secao-fundo, #201e19);
  color: var(--secao-cor, #ffcd7e);
  border: 1px solid var(--secao-borda, #826235);
  border-radius: 10px;
}
button:last-child:nth-child(3n+1) { grid-column: 1 / -1; }
@media (max-width: 350px) {
  .indice { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  button:last-child:nth-child(3n+1) { grid-column: auto; }
  button:last-child:nth-child(odd) { grid-column: 1 / -1; }
}
button:hover, button:focus-visible { background: var(--secao-realce, #46361f); }
button:focus-visible { outline: 2px solid currentColor; outline-offset: 2px; }
</style>
