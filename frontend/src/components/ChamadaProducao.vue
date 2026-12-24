<template>
  <div class="produto-prov-overlay">
    <div class="chamada">
      <IconeAba nome="plantas" class="produto-prov-icon" />
      <span class="produto-prov-label">{{ rotulo }}</span>
      <span v-if="feirinha" class="origem">em {{ feirinha }}</span>
    </div>
  </div>
</template>

<script setup lang="ts">
import IconeAba from './IconeAba.vue'

defineProps<{ rotulo: string; feirinha?: string }>()
</script>

<style scoped lang="sass">
// A foto inteira recebe o toque. A cor vem do cartão, inclusive de outra feira.
.produto-prov-overlay
  position: absolute
  inset: 0
  display: grid
  place-items: center
  padding: 16px
  background: rgb(0 0 0 / 25%)
  pointer-events: none
  container-type: inline-size

.chamada
  display: grid
  grid-template-columns: auto minmax(0, 1fr)
  align-items: center
  gap: 6px 10px
  color: var(--janela-destaque)
  background: var(--janela-fundo)
  border: 1px solid currentColor
  border-radius: 10px
  box-shadow: 0 3px 0 currentColor, 0 5px 14px #0008
  padding: 12px 14px
  text-align: center
  font: 600 clamp(.92rem, 6cqi, 1.16rem)/1.25 var(--janela-fonte)
  letter-spacing: -.025em

.produto-prov-icon
  font-size: 2.1em

.produto-prov-label
  max-width: 15ch
  text-wrap: balance

.origem
  grid-column: 1 / -1
  max-width: 25ch
  color: #edf1ef
  font-size: .77rem
  font-weight: 400
  overflow-wrap: anywhere
  text-wrap: balance
</style>
