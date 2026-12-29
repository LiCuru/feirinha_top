<script setup lang="ts">
import { computed } from 'vue'
import { NOME_DA_FEIRINHA } from '../utils/nomeDaFeirinha'
import AvisoConfiguracao from './AvisoConfiguracao.vue'

const props = defineProps<{ mensagem: string }>()
// A mensagem da API começa com “Para criar um grupo, …” e inclui o caminho
// até a senha. O botão já leva até lá, então só precisamos da ação.
const acao = computed(() => props.mensagem.match(/^Para ([^,]+),/)?.[1] ?? 'continuar')
</script>

<template>
  <p class="motivo">Você precisa de uma senha da {{ NOME_DA_FEIRINHA }} para {{ acao }}.</p>
  <AvisoConfiguracao tipo="seguro" tom="sucesso">
    Você ainda pode entrar pelo <strong>Google</strong>.
  </AvisoConfiguracao>
</template>

<style scoped>
.motivo { margin: 0 0 14px; text-wrap: balance; }
</style>
