import { computed, nextTick, onBeforeUnmount, onMounted, type Ref } from 'vue'
import type { NInput } from 'naive-ui'
import { somenteDigitos } from './documentosFiscais'

/**
 * Máscara enquanto se digita, para campo só de dígitos (CPF, telefone).
 *
 * O teclado do Android "compõe" até dígito e o n-input segura a digitação
 * durante a composição, então ouvimos também o `input` nativo e reescrevemos
 * o <input> na hora. O cursor volta para depois do mesmo número de dígitos:
 * dá para corrigir um dígito no meio sem ele pular para o fim.
 */
export function useInputMascara(opcoes: {
  inputRef: Ref<InstanceType<typeof NInput> | null>
  valor: () => string
  emitir: (v: string) => void
  mascarar: (texto: string) => string
  maxDigitos: number
}) {
  const { inputRef, valor, emitir, mascarar, maxDigitos } = opcoes
  const exibido = computed(() => mascarar(valor()))

  function elemento(): HTMLInputElement | undefined {
    return inputRef.value?.inputElRef as HTMLInputElement | undefined
  }

  function aplicar(texto: string) {
    const el = elemento()
    const focado = !!el && document.activeElement === el
    const cursor = focado && el.value === texto ? (el.selectionStart ?? texto.length) : texto.length
    const digitosAntes = Math.min(somenteDigitos(texto.slice(0, cursor)).length, maxDigitos)
    const mascarado = mascarar(texto)
    if (mascarado !== valor()) emitir(mascarado)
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

  return { exibido, aplicar }
}
