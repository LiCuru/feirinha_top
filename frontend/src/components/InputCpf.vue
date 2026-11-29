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
 *
 * Mesma técnica do CNPJ no CadastroFiscalForm e do InputDecimalMascara: o
 * teclado do Android "compõe" até dígito e o n-input segura a digitação
 * durante a composição, então ouvimos também o `input` nativo e reescrevemos
 * o <input> na hora. O cursor volta para depois do mesmo número de dígitos —
 * dá para corrigir um dígito no meio sem ele pular para o fim.
 */
import { computed, ref, nextTick, onMounted, onBeforeUnmount } from 'vue'
import { NInput } from 'naive-ui'
import { mascararCpfInput, somenteDigitos } from '../utils/documentosFiscais'

const props = withDefaults(defineProps<{ value: string | null; placeholder?: string }>(), { placeholder: '000.000.000-00' })
const emit = defineEmits<{ (e: 'update:value', v: string): void }>()

const inputProps = { inputmode: 'numeric', autocomplete: 'off' } as const
const inputRef = ref<InstanceType<typeof NInput> | null>(null)
const exibido = computed(() => mascararCpfInput(props.value ?? ''))

function elemento(): HTMLInputElement | undefined {
  return inputRef.value?.inputElRef as HTMLInputElement | undefined
}

function aplicar(texto: string) {
  const el = elemento()
  const focado = !!el && document.activeElement === el
  const cursor = focado && el.value === texto ? (el.selectionStart ?? texto.length) : texto.length
  const digitosAntes = Math.min(somenteDigitos(texto.slice(0, cursor)).length, 11)
  const mascarado = mascararCpfInput(texto)
  if (mascarado !== (props.value ?? '')) emit('update:value', mascarado)
  // Posição logo depois do N-ésimo dígito; no fim do texto, fica no fim.
  let pos = 0
  for (let vistos = 0; pos < mascarado.length && vistos < digitosAntes; pos++) {
    if (/\d/.test(mascarado[pos] ?? '')) vistos++
  }
  if (digitosAntes >= somenteDigitos(mascarado).length) pos = mascarado.length
  const realinhar = () => {
    const e = elemento()
    if (!e) return
    if (e.value !== mascarado) e.value = mascarado
    if (document.activeElement === e) e.setSelectionRange(pos, pos)
  }
  realinhar()
  void nextTick(realinhar)
}

function onNativeInput(ev: Event) {
  const el = ev.target as HTMLInputElement | null
  if (el && el.value !== exibido.value) aplicar(el.value)
}
onMounted(() => { elemento()?.addEventListener('input', onNativeInput) })
onBeforeUnmount(() => { elemento()?.removeEventListener('input', onNativeInput) })
</script>
