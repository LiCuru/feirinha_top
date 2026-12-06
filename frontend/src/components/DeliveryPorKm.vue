<template>
  <!--
    Delivery por distância (2026-11-30, D114): R$ por km de rota, somado à
    Taxa do Delivery. Fica logo abaixo dela, nas Configurações da pessoa e do
    grupo, com o Delivery ligado. Só aparece em servidor com serviço de mapas
    (GET /recursos → delivery_por_km). Campo digitado: grava no "Salvar".
  -->
  <div v-if="deliveryPorKm || salvo > 0" class="dkm" data-test="delivery-km">
    <label class="dkm-rotulo">Valor por km (opcional)</label>
    <div class="dkm-linha">
      <InputDecimalMascara
        v-model:value="valor"
        :min="0"
        :disabled="!podeEditar || ocupado"
        placeholder="0,00 = só a taxa"
        style="width: 140px;"
        data-test="delivery-km-valor"
        @keydown.enter.prevent="salvar"
      >
        <template #prefix>R$</template>
      </InputDecimalMascara>
      <n-button v-if="podeEditar" strong size="small" type="primary" :loading="ocupado" :disabled="(valor ?? 0) === salvo" data-test="delivery-km-salvar" @click="salvar">Salvar</n-button>
    </div>
    <p class="dkm-explica">
      <template v-if="(valor ?? 0) > 0">
        Quem compra paga a taxa mais {{ brl(valor ?? 0) }} por km do caminho
        entre o seu endereço e o dele. Exemplo: 5 km = {{ brl((taxa ?? 0) + 5 * (valor ?? 0)) }}.
        Se o mapa não responder na hora da compra, é cobrada só a taxa.
      </template>
      <template v-else>
        Deixe em 0,00 para cobrar só a taxa fixa. Com um valor aqui, o site
        mede o caminho até o endereço de quem compra e soma à taxa.
      </template>
    </p>
  </div>
</template>

<script setup lang="ts">
import { ref, watch, onMounted } from 'vue'
import { NButton, useMessage } from 'naive-ui'
import InputDecimalMascara from './InputDecimalMascara.vue'
import { api } from '../utils/api'
import { deliveryPorKm, carregarRecursos } from '../utils/recursos'

const props = withDefaults(defineProps<{
  /** Conta do grupo; ausente = a da pessoa. */
  grupoId?: string | null
  /** O que está gravado (null = sem valor por km). */
  inicial?: number | string | null
  /** Taxa do Delivery, para o exemplo. */
  taxa?: number | null
  podeEditar?: boolean
}>(), { grupoId: null, inicial: null, taxa: 0, podeEditar: true })

const emit = defineEmits<{ (e: 'salvo', valor: number | null): void }>()

const message = useMessage()
const salvo = ref(0)
const valor = ref<number | null>(0)
const ocupado = ref(false)

watch(() => props.inicial, (v) => {
  const n = v != null ? Number(v) : 0
  salvo.value = Number.isFinite(n) ? n : 0
  valor.value = salvo.value
}, { immediate: true })

onMounted(() => { void carregarRecursos() })

const brl = (n: number) => n.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })

async function salvar() {
  const v = valor.value ?? 0
  if (ocupado.value || v === salvo.value) return
  ocupado.value = true
  try {
    const corpo = { entrega_local_km_valor: v > 0 ? v : null }
    const r = props.grupoId
      ? await api.put(`/auth/grupos/${props.grupoId}`, corpo)
      : await api.put('/auth/profile/entrega', corpo)
    const data = await r.json().catch(() => ({}))
    if (!r.ok) { message.error(data?.error ?? data?.details?.[0] ?? 'Não foi possível salvar o valor por km', { duration: 8000 }); return }
    salvo.value = v
    message.success(v > 0 ? 'Valor por km salvo' : 'Delivery volta a cobrar só a taxa')
    emit('salvo', v > 0 ? v : null)
  } catch { message.error('Erro de conexão') }
  finally { ocupado.value = false }
}
</script>

<style scoped>
.dkm { display: flex; flex-direction: column; gap: 6px; margin: 4px 0 10px; }
.dkm-rotulo { font-size: 0.9rem; }
.dkm-linha { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
.dkm-explica { margin: 0; font-size: 0.85rem; opacity: 0.8; }
</style>
