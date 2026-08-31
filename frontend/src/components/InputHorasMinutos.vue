<template>
  <div class="hm-linha">
    <n-input
      ref="hRef"
      :value="hTxt"
      type="text"
      placeholder="0"
      :size="size"
      :disabled="disabled"
      :input-props="inputProps"
      class="hm-campo"
      @update:value="(v: string) => onTexto('h', v)"
    >
      <template #suffix>h</template>
    </n-input>
    <n-input
      ref="mRef"
      :value="mTxt"
      type="text"
      placeholder="0"
      :size="size"
      :disabled="disabled"
      :input-props="inputProps"
      class="hm-campo"
      @update:value="(v: string) => onTexto('m', v)"
    >
      <template #suffix>min</template>
    </n-input>
  </div>
</template>

<script setup lang="ts">
/**
 * Tempo trabalhado em dois campos — horas e minutos — em vez de hora decimal
 * ("1,50"): ninguém pensa "uma vírgula cinco horas", pensa "1h 30min".
 *
 * Modela um number (v-model:value) em HORAS DECIMAIS, como o campo antigo:
 * 1h 30min → 1.5. Quem lê o form e o backend não mudam. Vazio (ou 0h 0min)
 * → null. Arredonda a 2 casas — round-trip exato até 59 min (0,02 ↔ 1 min).
 */
import { ref, watch, nextTick, onMounted, onBeforeUnmount } from 'vue'
import { NInput } from 'naive-ui'

const props = withDefaults(defineProps<{
  value: number | null
  disabled?: boolean
  size?: 'tiny' | 'small' | 'medium' | 'large'
}>(), {
  disabled: false,
  size: 'medium',
})

const emit = defineEmits<{
  (e: 'update:value', v: number | null): void
}>()

// Teclado numérico (numpad) no celular — só dígitos são lidos de qualquer forma.
const inputProps = { inputmode: 'numeric' } as const

const hRef = ref<InstanceType<typeof NInput> | null>(null)
const mRef = ref<InstanceType<typeof NInput> | null>(null)

const hTxt = ref('')
const mTxt = ref('')

/** Decompõe horas decimais em (h, min); null → campos vazios. */
function decompor(v: number | null): { h: string; m: string } {
  if (v == null || !Number.isFinite(v) || v <= 0) return { h: '', m: '' }
  let h = Math.floor(v)
  let m = Math.round((v - h) * 60)
  if (m === 60) { h += 1; m = 0 }
  return { h: String(h), m: m > 0 ? String(m) : '' }
}

function valorAtual(): number | null {
  if (hTxt.value === '' && mTxt.value === '') return null
  const total = Number(hTxt.value || 0) + Number(mTxt.value || 0) / 60
  if (!(total > 0)) return null
  return Math.round(total * 100) / 100
}

// Valor vindo de fora (abrir edição, reset do form) — só reescreve se mudou
// de fato, pra não brigar com o que está sendo digitado.
watch(() => props.value, (v) => {
  if (v !== valorAtual()) {
    const { h, m } = decompor(v)
    hTxt.value = h
    mTxt.value = m
  }
}, { immediate: true })

function onTexto(campo: 'h' | 'm', texto: string) {
  let d = texto.replace(/\D/g, '')
  if (campo === 'h') d = d.slice(0, 3)
  else if (d !== '' && Number(d) > 59) d = '59'
  const alvo = campo === 'h' ? hTxt : mTxt
  alvo.value = d
  emit('update:value', valorAtual())
  // Se o texto filtrado não mudou (ex.: digitou uma letra), o Vue não
  // re-renderiza e o <input> ficaria mostrando o caractere perdido —
  // realinha o DOM na mão.
  nextTick(() => {
    const el = elemento(campo === 'h' ? hRef : mRef)
    if (el && el.value !== alvo.value) el.value = alvo.value
  })
}

// O n-input engole a digitação enquanto o teclado está "compondo"
// (isComposing) e só entrega no compositionend — e o teclado Samsung/Android
// compõe até dígito, às vezes sem nunca fechar a composição (mesmo problema
// já visto no InputDecimalMascara). Como só lemos dígitos, não há composição
// a preservar: ouvimos o `input` nativo direto no <input>.
function elemento(r: typeof hRef): HTMLInputElement | undefined {
  return r.value?.inputElRef as HTMLInputElement | undefined
}
function onNativeH(ev: Event) { onTexto('h', (ev.target as HTMLInputElement).value) }
function onNativeM(ev: Event) { onTexto('m', (ev.target as HTMLInputElement).value) }
onMounted(() => {
  elemento(hRef)?.addEventListener('input', onNativeH)
  elemento(mRef)?.addEventListener('input', onNativeM)
})
onBeforeUnmount(() => {
  elemento(hRef)?.removeEventListener('input', onNativeH)
  elemento(mRef)?.removeEventListener('input', onNativeM)
})
</script>

<style scoped>
.hm-linha {
  display: flex;
  gap: 8px;
}
.hm-campo {
  flex: 1;
  min-width: 0;
}
</style>
