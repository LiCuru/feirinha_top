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
 * Campo de telefone com a máscara (00) 00000-0000 enquanto se digita
 * (2026-12-16). Irmão do InputCpf: modela a string já mascarada, e o servidor
 * guarda só os dígitos. Com código do país fica +55 (00) 00000-0000.
 */
import { ref } from 'vue'
import { NInput } from 'naive-ui'
import { mascaraTelefone } from '../utils/contatoFormat'
import { useInputMascara } from '../utils/useInputMascara'

const props = withDefaults(defineProps<{ value: string | null; placeholder?: string }>(), { placeholder: '(43) 99999-9999' })
const emit = defineEmits<{ (e: 'update:value', v: string): void }>()

const inputProps = { inputmode: 'tel', autocomplete: 'tel' } as const
const inputRef = ref<InstanceType<typeof NInput> | null>(null)
const { exibido, aplicar } = useInputMascara({
  inputRef, valor: () => props.value ?? '', emitir: (v) => emit('update:value', v), mascarar: mascaraTelefone, maxDigitos: 13,
})
</script>
