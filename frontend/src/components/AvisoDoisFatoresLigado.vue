<script setup lang="ts">
import AvisoConfiguracao from './AvisoConfiguracao.vue'

defineProps<{ grupo: boolean }>()
</script>

<template>
  <p class="motivo">
    Ativamos a verificação em duas etapas para proteger {{ grupo ? 'os dados do grupo' : 'suas vendas' }}.
  </p>
  <AvisoConfiguracao tipo="email" tom="sucesso" detalhes="Prefere usar um aplicativo?">
    Sempre que entrar com sua senha, digite o <strong>código enviado por <span>e-mail</span></strong>.
    <template #detalhes>
      No seu perfil pessoal, abra <strong>Configurações do perfil → Duas etapas</strong>
      e escolha <strong>Ativar aplicativo</strong>.
    </template>
  </AvisoConfiguracao>
</template>

<style scoped>
.motivo { margin: 0 0 14px; text-wrap: pretty; }
strong span { white-space: nowrap; }
</style>
