<template>
  <n-input
    ref="inputRef"
    :value="exibido"
    type="text"
    :placeholder="placeholder"
    :input-props="inputProps"
    @update:value="aplicar"
  />
</template>

<script setup lang="ts">
/**
 * Campo de CPF com a máscara 000.000.000-00 enquanto se digita (2026-11-27).
 * Modela uma string (v-model:value) já mascarada; quem usa tira os dígitos
 * com `somenteDigitos`. Aceita valor só com dígitos vindo de fora (mostra
 * mascarado). Os demais atributos (size, disabled, data-test, @keydown…)
 * passam direto para o n-input.
 */
import { ref } from 'vue'
import { NInput } from 'naive-ui'
import { mascararCpfInput } from '../utils/documentosFiscais'
import { useInputMascara } from '../utils/useInputMascara'

const props = withDefaults(defineProps<{ value: string | null; placeholder?: string }>(), { placeholder: '000.000.000-00' })
const emit = defineEmits<{ (e: 'update:value', v: string): void }>()

const inputProps = { inputmode: 'numeric', autocomplete: 'off' } as const
const inputRef = ref<InstanceType<typeof NInput> | null>(null)
const { exibido, aplicar } = useInputMascara({
  inputRef, valor: () => props.value ?? '', emitir: (v) => emit('update:value', v), mascarar: mascararCpfInput, maxDigitos: 11,
})
</script>
