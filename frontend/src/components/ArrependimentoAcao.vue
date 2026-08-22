<template>
  <!--
    Arrependimento (CDC art. 49) no card do pedido do comprador. O servidor
    decide (`arrependimento`): elegível → botão (antes da entrega "Desistir da
    compra"; depois "Quero devolver"); em análise → tag; inelegível com motivo
    (perecível / janela encerrada) → texto; compra de grupo ("empresa") → nada.
  -->
  <n-button v-if="elegivel" size="tiny" tertiary class="arrependimento-botao" @click="emit('desistir')">
    ↩️ {{ status === 'entregue' ? 'Quero devolver' : 'Desistir da compra' }}
  </n-button>
  <n-tag v-else-if="solicitada" size="small" type="warning" round>devolução em análise</n-tag>
  <span v-else-if="motivoVisivel" class="arrependimento-motivo">{{ arrependimento?.texto }}</span>
</template>

<script setup lang="ts">
import { computed } from 'vue'

export interface ArrependimentoDto {
  elegivel: boolean
  ate: string | null
  motivo_inelegivel: 'perecivel' | 'janela_encerrada' | 'empresa' | 'nao_pago' | null
  texto: string
}

const props = defineProps<{
  status: string
  arrependimento?: ArrependimentoDto | null
  solicitada?: boolean
}>()
const emit = defineEmits<{ (e: 'desistir'): void }>()

const elegivel = computed(() => props.arrependimento?.elegivel === true)
const motivoVisivel = computed(() => {
  const m = props.arrependimento?.motivo_inelegivel
  if (!m || m === 'empresa' || m === 'nao_pago') return false
  return ['pago', 'separado', 'conferido', 'entregue'].includes(props.status)
})
</script>

<style scoped>
.arrependimento-motivo { font-size: 0.75rem; color: #888; }
</style>
