<template>
  <n-input
    ref="inputRef"
    :value="display"
    type="text"
    :placeholder="placeholder"
    :disabled="disabled"
    :status="status"
    :input-props="inputProps"
    @update:value="onInput"
    @focus="onFocus"
    @blur="onBlur"
  />
</template>

<script setup lang="ts">
/**
 * Campo numérico com máscara "de centavos", sempre com vírgula e duas casas:
 * o que a pessoa digita entra pela direita — "1" → 0,01, "12" → 0,12,
 * "1250" → 12,50. Backspace tira o último dígito. Nunca aparece texto cru
 * ("12.5", "1250") enquanto se digita, que é o que o n-input-number fazia
 * (ele só formata no blur).
 *
 * Modela um number (v-model:value) como o n-input-number, então troca por ele
 * sem mexer em quem lê o form. Vazio → null.
 */
import { ref, watch, nextTick } from 'vue'
import { NInput } from 'naive-ui'
import { aplicarMascara, formatarNumero, numeroParaCentavos } from '../utils/mascaraDecimal'

const props = withDefaults(defineProps<{
  value: number | null
  min?: number | null
  disabled?: boolean
  placeholder?: string
  status?: 'success' | 'warning' | 'error'
}>(), {
  min: null,
  disabled: false,
  placeholder: '0,00',
  status: undefined,
})

const emit = defineEmits<{
  (e: 'update:value', v: number | null): void
  (e: 'focus', ev: FocusEvent): void
  (e: 'blur', ev: FocusEvent): void
}>()

// Teclado numérico decimal no celular (só dígitos são lidos de qualquer forma).
const inputProps = { inputmode: 'numeric' } as const

const inputRef = ref<InstanceType<typeof NInput> | null>(null)

const display = ref(formatarNumero(props.value))

// Valor vindo de fora (abrir edição, reset do form) — só reescreve se mudou
// de fato, pra não brigar com o que está sendo digitado.
watch(() => props.value, (v) => {
  if (numeroParaCentavos(v) !== numeroParaCentavos(aplicarMascara(display.value).valor)) {
    display.value = formatarNumero(v)
  }
})

function onInput(texto: string) {
  // Recalcula a máscara a partir dos dígitos — serve tanto pra digitar
  // quanto pra backspace / colar "R$ 12,50".
  const { display: d, valor } = aplicarMascara(texto)
  display.value = d
  emit('update:value', valor)
  // A máscara é preenchida pela direita; cursor sempre no fim.
  nextTick(() => {
    const el = inputRef.value?.inputElRef as HTMLInputElement | undefined
    if (!el) return
    // Se a máscara não mudou (ex.: digitou uma letra), o Vue não re-renderiza
    // e o <input> ficaria mostrando o caractere perdido — realinha na mão.
    if (el.value !== display.value) el.value = display.value
    if (document.activeElement === el) {
      const fim = el.value.length
      el.setSelectionRange(fim, fim)
    }
  })
}

function onFocus(ev: FocusEvent) {
  emit('focus', ev)
}

function onBlur(ev: FocusEvent) {
  // Mínimo só se aplica ao sair: no meio da digitação "0,01" é um passo
  // legítimo até "1,00".
  const atual = aplicarMascara(display.value).valor
  if (atual !== null && props.min !== null && props.min !== undefined && atual < props.min) {
    display.value = formatarNumero(props.min)
    emit('update:value', props.min)
  }
  emit('blur', ev)
}
</script>
