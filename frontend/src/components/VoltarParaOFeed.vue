<template>
  <!--
    "Voltar" de quem chegou por um cartão "De outra feirinha" (D116,
    2026-12-06): fica no topo esquerdo, preso à borda de cima enquanto a
    página rola, e leva ao feed DESTA feirinha. Ver
    utils/chegadaDeOutraFeirinha.ts.
  -->
  <div class="voltar-para-o-feed">
    <n-button type="info" ghost round size="medium" class="botao" data-test="voltar-para-o-feed" @click="emit('voltar')">
      ← Voltar · {{ NOME_DA_FEIRINHA }}
    </n-button>
  </div>
</template>

<script setup lang="ts">
import { NOME_DA_FEIRINHA } from '../utils/nomeDaFeirinha'

const emit = defineEmits<{ (e: 'voltar'): void }>()
</script>

<style scoped lang="sass">
.voltar-para-o-feed
  position: sticky
  top: 8px
  z-index: 5
  display: flex
  justify-content: flex-start
  width: 100%
  padding: 8px 10px 4px
  pointer-events: none
.botao
  pointer-events: auto
  max-width: 100%
  background-color: rgba(16, 16, 20, 0.88)
  backdrop-filter: blur(4px)
  font-weight: 600
</style>
