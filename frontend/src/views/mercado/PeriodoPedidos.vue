<template>
  <div class="periodo">
    <div class="atalhos" role="group" aria-label="Período">
      <button v-for="p in prazos" :key="p" type="button" :aria-pressed="preset === String(p)"
        @click="datasVisiveis = false; emit('aplicar', p)">{{ p === 'all' ? 'Tudo' : p + ' dias' }}</button>
      <button type="button" :aria-expanded="datasVisiveis" :aria-pressed="preset === 'custom'"
        @click="datasVisiveis = !datasVisiveis">
        <CalendarOutline aria-hidden="true" /> Datas
      </button>
    </div>
    <div v-if="preset === 'custom' && !datasVisiveis" class="intervalo">{{ intervalo }}</div>
    <div v-if="datasVisiveis" class="datas">
      <label>De
        <n-date-picker v-model:value="inicio" type="date" clearable input-readonly format="dd/MM/yyyy"
          placeholder="Início" @update:value="emit('mudarData')" />
      </label>
      <label>Até
        <n-date-picker v-model:value="fim" type="date" clearable input-readonly format="dd/MM/yyyy"
          placeholder="Fim" @update:value="emit('mudarData')" />
      </label>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { CalendarOutline } from '@vicons/ionicons5'
import type { PeriodoPreset } from '../../utils/usePeriodoFiltro'

const props = defineProps<{ preset: PeriodoPreset }>()
const inicio = defineModel<number | null>('inicio', { required: true })
const fim = defineModel<number | null>('fim', { required: true })
const emit = defineEmits<{ aplicar: [prazo: 7 | 30 | 'all']; mudarData: [] }>()
const prazos = [7, 30, 'all'] as const
const datasVisiveis = ref(props.preset === 'custom')
const intervalo = computed(() => [inicio.value, fim.value]
  .map(data => data == null ? '…' : new Date(data).toLocaleDateString('pt-BR')).join(' – '))
</script>

<style scoped>
.atalhos, .datas { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 4px; }
.atalhos { background: var(--janela-rodape); padding: 4px; border-radius: 10px; }
button {
  display: flex; gap: 5px; align-items: center; justify-content: center; min-height: 38px;
  padding: 0; border: 0; border-radius: 7px; color: #d2dadb; cursor: pointer;
  font-size: .83rem; font-weight: 600; background: transparent;
}
button:hover { background: #ffffff0c; }
button[aria-pressed=true] { color: #122119; background: var(--janela-destaque); }
svg { width: 16px; height: 16px; }
.datas { margin-top: 8px; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; }
.intervalo { text-align: center; margin-top: 6px; font-size: .82rem; }
label { color: #c4cdd0; font-size: .81rem; display: grid; gap: 4px; min-width: 0; }
.datas :deep(.n-input-wrapper) { padding-inline: 7px; }
@media (max-width: 380px) {
  svg { display: none; }
  .datas :deep(.n-input) { font-size: .78rem; }
  .datas :deep(.n-input-wrapper) { padding-inline: 4px; }
}
</style>
