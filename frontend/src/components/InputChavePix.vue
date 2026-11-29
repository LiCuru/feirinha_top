<template>
  <n-input
    ref="inputRef"
    :value="exibido"
    type="text"
    :placeholder="placeholderChavePix(tipo, placeholder)"
    :input-props="inputProps"
    maxlength="255"
    @update:value="aplicar"
  />
</template>

<script setup lang="ts">
/**
 * Campo da chave Pix que acompanha o TIPO escolhido (2026-11-27): CPF, CNPJ
 * e telefone abrem o teclado numérico e ganham a máscara enquanto se digita;
 * e-mail abre o teclado de e-mail; chave aleatória é texto livre.
 *
 * Modela uma string (v-model:value). O valor salvo vem cru do servidor
 * ("52998224725", "+5543999990000") e é mostrado mascarado sem ser alterado;
 * o que a pessoa digita sai mascarado, e o servidor normaliza ao gravar
 * (utils/chavePix.ts da API). Demais atributos passam para o n-input.
 *
 * Nos tipos com máscara, mesma técnica do InputCpf: ouvimos o `input` nativo
 * (o teclado do Android "compõe" até dígito) e o cursor volta para depois do
 * mesmo número de dígitos. Nos tipos de texto não mexemos em nada.
 */
import { computed, ref, nextTick, onMounted, onBeforeUnmount } from 'vue'
import { NInput } from 'naive-ui'
import { somenteDigitos } from '../utils/documentosFiscais'
import { mascararChavePix, tipoComMascara, inputmodeChavePix, placeholderChavePix } from '../utils/chavePixMascara'

const props = withDefaults(defineProps<{ value: string | null; tipo: string | null; placeholder?: string }>(), { placeholder: 'Sua chave Pix' })
const emit = defineEmits<{ (e: 'update:value', v: string): void }>()

const inputRef = ref<InstanceType<typeof NInput> | null>(null)
const inputProps = computed(() => ({ inputmode: inputmodeChavePix(props.tipo), autocomplete: 'off', autocapitalize: 'off' }))
const exibido = computed(() => mascararChavePix(props.tipo, props.value ?? ''))

function elemento(): HTMLInputElement | undefined {
  return inputRef.value?.inputElRef as HTMLInputElement | undefined
}

function aplicar(texto: string) {
  if (!tipoComMascara(props.tipo)) {
    if (texto !== (props.value ?? '')) emit('update:value', texto)
    return
  }
  const el = elemento()
  const focado = !!el && document.activeElement === el
  const cursor = focado && el.value === texto ? (el.selectionStart ?? texto.length) : texto.length
  const mascarado = mascararChavePix(props.tipo, texto, exibido.value)
  if (mascarado !== (props.value ?? '')) emit('update:value', mascarado)
  // Cursor logo depois do N-ésimo dígito. Se a máscara cortou dígitos (o 55
  // de um telefone colado, dígitos a mais), não há conta a fazer: vai ao fim.
  const total = somenteDigitos(mascarado).length
  const cortou = somenteDigitos(texto).length !== total
  const digitosAntes = somenteDigitos(texto.slice(0, cursor)).length
  let pos = 0
  for (let vistos = 0; pos < mascarado.length && vistos < digitosAntes; pos++) {
    if (/\d/.test(mascarado[pos] ?? '')) vistos++
  }
  if (cortou || digitosAntes >= total) pos = mascarado.length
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
  if (el && tipoComMascara(props.tipo) && el.value !== exibido.value) aplicar(el.value)
}
onMounted(() => { elemento()?.addEventListener('input', onNativeInput) })
onBeforeUnmount(() => { elemento()?.removeEventListener('input', onNativeInput) })
</script>
