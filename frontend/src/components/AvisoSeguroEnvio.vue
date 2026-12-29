<template>
  <AvisoConfiguracao v-if="obrigatorio" tipo="seguro" :data-test="prefixo + 'entrega-seguro-obrigatorio'">
    O <strong>seguro no valor da nota</strong> é obrigatório e já está incluído no frete.
  </AvisoConfiguracao>
  <AvisoConfiguracao v-else-if="ativo" tipo="seguro" tom="sucesso">
    O seguro está no frete e cobre o valor dos produtos em caso de perda ou dano.
  </AvisoConfiguracao>
  <AvisoConfiguracao v-else tipo="alerta" tom="atencao" :data-test="prefixo + 'entrega-seguro-desligado'">
    Sem seguro, a transportadora devolve só o frete em caso de perda ou dano.
    <strong>{{ grupo ? 'O grupo assume' : 'Você assume' }} o prejuízo dos produtos.</strong>
    A etiqueta pode custar mais se a nota for anexada depois da venda.
  </AvisoConfiguracao>
</template>

<script setup lang="ts">
import AvisoConfiguracao from './AvisoConfiguracao.vue'
import { computed } from 'vue'

const props = defineProps<{ obrigatorio: boolean; ativo: boolean; grupo?: boolean }>()
const prefixo = computed(() => props.grupo ? 'grupo-' : '')
</script>
