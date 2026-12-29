<template>
  <details class="secao-pedido" :class="{ erro, pronta: pronta && !erro }" :open="aberta">
    <summary tabindex="0">
      <span class="icone" aria-hidden="true">
        <AlertCircleOutline v-if="erro" />
        <CheckmarkCircleOutline v-else-if="pronta" />
        <component v-else :is="icone" />
      </span>
      <span class="campo-titulo">{{ titulo }}</span>
      <span v-if="erro" class="revisar">Revisar</span>
      <span v-else-if="pronta" class="sr-only">Preenchido</span>
      <ChevronDownOutline class="seta" aria-hidden="true" />
    </summary>
    <div class="campos"><slot /></div>
  </details>
</template>

<script setup lang="ts">
import type { Component } from 'vue'
import { AlertCircleOutline, CheckmarkCircleOutline, ChevronDownOutline } from '@vicons/ionicons5'

defineProps<{
  titulo: string
  icone: Component
  aberta: boolean
  erro?: boolean
  pronta?: boolean
}>()
</script>

<style scoped>
.secao-pedido {
  --cor: var(--janela-destaque);
  border: 1px solid var(--janela-borda);
  border-radius: 13px;
  background: var(--janela-rodape);
  scroll-margin: 12px;
}
.secao-pedido.pronta { --cor: #83e7ae; }
.secao-pedido.erro { --cor: #ffaaaa; }
.secao-pedido[open], .secao-pedido.erro {
  border-color: color-mix(in srgb, var(--cor) 45%, var(--janela-rodape));
}
summary {
  display: flex;
  align-items: center;
  gap: 10px;
  cursor: pointer;
  padding: 11px 13px;
  list-style: none;
  border-radius: inherit;
}
summary::-webkit-details-marker { display: none; }
summary:focus-visible { outline: 2px solid var(--cor); outline-offset: 1px; }
summary:hover { background: #ffffff06; }
.icone {
  display: grid;
  place-items: center;
  flex: 0 0 30px;
  height: 30px;
  border-radius: 9px;
  color: var(--cor);
  background: color-mix(in srgb, currentColor 10%, transparent);
}
.icone svg { width: 19px; height: 19px; }
.campo-titulo { flex: 1; font-weight: 600; font-size: .95rem; line-height: 1.3; }
.revisar { font-size: .78rem; color: var(--cor); }
.seta { width: 17px; color: #b9c4cb; }
details[open] .seta { transform: rotate(180deg); }
.campos { display: flex; flex-direction: column; gap: 10px; padding: 0 14px 15px; }
@media (max-width: 360px) {
  summary { padding: 10px; gap: 7px; }
  .campos { padding-inline: 10px; }
}
</style>
