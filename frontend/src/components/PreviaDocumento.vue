<template>
  <!--
    Prévia de um documento escolhido para envio (2026-12-20): a foto inteira,
    centrada, com teto de 320px e toque para ampliar, no mesmo desenho da foto
    do pedido no card de Minhas compras. PDF não tem foto: aparece o nome.
  -->
  <div class="previa-doc" data-test="previa-documento">
    <img v-if="previa.url" :src="previa.url" alt="Documento enviado" title="Toque para ampliar" data-lightbox />
    <span v-else class="previa-doc-nome">📄 {{ previa.nome }}</span>
  </div>
</template>

<script setup lang="ts">
export interface PreviaDoDocumento { url: string | null; nome: string }
defineProps<{ previa: PreviaDoDocumento }>()
</script>

<style scoped>
.previa-doc { max-width: 320px; margin: 0 auto; text-align: center; }
.previa-doc img { max-width: 100%; border-radius: 6px; display: block; margin: 0 auto; cursor: zoom-in; }
.previa-doc-nome { font-size: 0.85rem; opacity: 0.8; overflow-wrap: anywhere; }
</style>
