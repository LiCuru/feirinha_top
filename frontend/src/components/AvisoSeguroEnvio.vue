<template>
  <p v-if="obrigatorio" :data-test="prefixo + 'entrega-seguro-obrigatorio'">
    Para envios com nota fiscal, o Melhor Envio exige seguro no valor da nota.
    O frete que o comprador paga já inclui o seguro.
  </p>
  <p v-else-if="ativo">
    O seguro cobre o valor dos produtos em caso de perda ou dano no transporte.
    O frete que o comprador paga já inclui o seguro.
  </p>
  <div v-else class="sem-seguro" :data-test="prefixo + 'entrega-seguro-desligado'">
    <p>Sem seguro, o frete pode sair mais barato e incluir opções como o Mini Envios dos Correios.</p>
    <p>Se o pacote sumir ou chegar danificado, a transportadora devolve só o frete.
      {{ grupo ? 'O grupo assume' : 'Você assume' }} o prejuízo dos produtos.</p>
    <p>Se uma nota fiscal for anexada depois da venda, o Melhor Envio vai incluir o seguro.
      A etiqueta pode custar mais que o frete recebido.</p>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'

const props = defineProps<{ obrigatorio: boolean; ativo: boolean; grupo?: boolean }>()
const prefixo = computed(() => props.grupo ? 'grupo-' : '')
</script>

<style scoped>
p { margin: 0; font-size: .9rem; line-height: 1.5; opacity: .9; }
.sem-seguro { display: grid; gap: 8px; }
</style>
