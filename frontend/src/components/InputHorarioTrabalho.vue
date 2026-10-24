<template>
  <div class="ht">
    <div class="ht-linha">
      <n-time-picker
        :formatted-value="inicio"
        value-format="HH:mm"
        format="HH:mm"
        :minutes="5"
        :actions="['confirm']"
        clearable
        placeholder="Início"
        :size="size"
        :disabled="disabled"
        class="ht-campo"
        data-test="horario-inicio"
        @update:formatted-value="(v: string | null) => emit('update:inicio', v || null)"
      />
      <span class="ht-ate">às</span>
      <n-time-picker
        :formatted-value="fim"
        value-format="HH:mm"
        format="HH:mm"
        :minutes="5"
        :actions="['confirm']"
        clearable
        placeholder="Fim"
        :size="size"
        :disabled="disabled"
        class="ht-campo"
        data-test="horario-fim"
        @update:formatted-value="(v: string | null) => emit('update:fim', v || null)"
      />
    </div>
    <div v-if="erro" class="ht-erro" data-test="horario-erro">{{ erro }}</div>
    <div v-else-if="duracao != null" class="ht-duracao" data-test="horario-duracao">Duração: {{ fmtDuracao(duracao) }}</div>
  </div>
</template>

<script setup lang="ts">
/**
 * Horário do trabalho (2026-10-23): início e fim, opcionais e juntos. Com os
 * dois, a duração sai deles (o servidor recalcula; aqui é só para a pessoa
 * ver). Fim "00:00" = meia-noite do fim do dia. Valores "HH:MM".
 */
import { computed } from 'vue'
import { NTimePicker } from 'naive-ui'

const props = withDefaults(defineProps<{
  inicio: string | null
  fim: string | null
  disabled?: boolean
  size?: 'small' | 'medium' | 'large'
}>(), { disabled: false, size: 'medium' })

const emit = defineEmits<{
  (e: 'update:inicio', v: string | null): void
  (e: 'update:fim', v: string | null): void
}>()

function minutos(v: string | null): number | null {
  if (!v) return null
  const m = v.match(/^(\d{1,2}):(\d{2})$/)
  return m ? Number(m[1]) * 60 + Number(m[2]) : null
}
/** Duração em horas decimais, ou null sem os dois. */
const duracao = computed<number | null>(() => horasDoHorario(props.inicio, props.fim))
const erro = computed<string | null>(() => {
  const i = minutos(props.inicio)
  let f = minutos(props.fim)
  if (i == null && f == null) return null
  if (i == null || f == null) return 'Informe o início e o fim'
  if (f === 0) f = 1440
  return f <= i ? 'O fim deve ser depois do início' : null
})
function fmtDuracao(h: number): string {
  const tot = Math.round(h * 60)
  const hh = Math.floor(tot / 60)
  const mm = tot % 60
  return mm ? `${hh}h ${mm}min` : `${hh}h`
}
</script>

<script lang="ts">
/** Horas decimais entre "HH:MM" e "HH:MM" (fim 00:00 = 24:00); null se faltar ou for inválido. */
export function horasDoHorario(inicio: string | null, fim: string | null): number | null {
  const p = (v: string | null) => {
    const m = v?.match(/^(\d{1,2}):(\d{2})$/)
    return m ? Number(m[1]) * 60 + Number(m[2]) : null
  }
  const i = p(inicio)
  let f = p(fim)
  if (i == null || f == null) return null
  if (f === 0) f = 1440
  if (f <= i) return null
  return Math.round(((f - i) / 60) * 100) / 100
}
</script>

<style scoped>
.ht { display: flex; flex-direction: column; gap: 4px; }
.ht-linha { display: flex; align-items: center; gap: 8px; }
.ht-campo { flex: 1; min-width: 0; }
.ht-ate { opacity: 0.7; flex: none; }
.ht-duracao { font-size: 0.82rem; opacity: 0.75; }
.ht-erro { font-size: 0.82rem; color: #e88c8c; }
</style>
