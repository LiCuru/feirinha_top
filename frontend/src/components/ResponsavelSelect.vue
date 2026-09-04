<template>
  <!-- "De quem é" (D42): só existe sob a lente do grupo. Vazio = do grupo. -->
  <div v-if="grupoContexto" class="responsavel-select" data-test="responsavel-select">
    <n-text v-if="label" depth="3" class="responsavel-select-label">{{ label }}</n-text>
    <n-select
      :value="valorInterno"
      :options="opcoes"
      :loading="pessoasLoading"
      :disabled="disabled"
      :size="size"
      :placeholder="placeholder"
      filterable
      @update:value="onUpdate"
    />
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted } from 'vue'
import { NSelect, NText } from 'naive-ui'
import { grupoContexto } from '../stores/GrupoContexto'
import { pessoasLoading, pessoasOptions, carregarPessoas } from '../stores/GrupoPessoas'

const props = withDefaults(defineProps<{
  modelValue: string | null | undefined
  disabled?: boolean
  label?: string | null
  placeholder?: string
  size?: 'small' | 'medium' | 'large'
  /** Rótulo da opção vazia: "Do grupo" (padrão) ou, no anúncio novo, "Automático". */
  vazioLabel?: string
}>(), {
  disabled: false,
  label: 'De quem é',
  placeholder: 'Do grupo',
  size: 'medium',
  vazioLabel: 'Do grupo (sem responsável)',
})
const emit = defineEmits<{ (e: 'update:modelValue', v: string | null): void }>()

const VAZIO = ''
const valorInterno = computed(() => props.modelValue ?? VAZIO)
const opcoes = computed(() => [{ label: props.vazioLabel, value: VAZIO }, ...pessoasOptions.value])

function onUpdate(v: string | null) {
  emit('update:modelValue', v ? v : null)
}

onMounted(() => { void carregarPessoas() })
</script>

<style scoped>
.responsavel-select { display: flex; flex-direction: column; gap: 4px; }
.responsavel-select-label { font-size: 0.85rem; }
</style>
