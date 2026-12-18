<template>
  <!--
    Título da aba na faixa do TopMenu (#topmenu-actions-slot), no mesmo lugar e
    com a mesma letra do título "Moderação" (views/Moderacao.vue). Usado pelas
    outras abas de administração: Segurança, Textos legais e Mensalidades.
  -->
  <Teleport to="#topmenu-actions-slot">
    <div class="titulo-da-aba-slot" data-test="titulo-da-aba">
      <span class="titulo-da-aba-text">{{ titulo }}</span>
    </div>
  </Teleport>
</template>

<script setup lang="ts">
defineProps<{ titulo: string }>()
</script>

<style lang="sass">
// Sem `scoped`: o conteúdo é teleportado para fora do componente.
// Mesmas medidas de .moderacao-titulo-slot / .moderacao-titulo-text.
.titulo-da-aba-slot
  display: flex
  align-items: center
  gap: 6px
  padding-left: 10px
  min-width: 0
  overflow: hidden

.titulo-da-aba-text
  color: white
  font-weight: bold
  font-size: 0.95rem
  white-space: nowrap
  overflow: hidden
  text-overflow: ellipsis
</style>
