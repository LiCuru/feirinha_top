<template>
  <n-modal v-model:show="aberto" :mask-closable="false" :close-on-esc="!ocupado">
    <!-- O controle de foco do Naive UI procura uma div como raiz do modal. -->
    <div
      class="decisao" :class="{ atencao: tipo === 'error' || cancelarVermelho, ampla }"
      role="dialog" aria-modal="true" :aria-labelledby="tituloId" :aria-describedby="resumoId"
      :aria-busy="ocupado"
    >
      <header>
        <svg aria-hidden="true" viewBox="0 0 24 24" width="21" height="21" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round">
          <path d="M12 2 3.5 5.5V11c0 5 4 9 8.5 11 4.5-2 8.5-6 8.5-11V5.5Z" />
          <path v-if="tipo === 'error' || cancelarVermelho" d="M12 7v5m0 3v.2" />
          <path v-else d="m8 11 3 3 5-5" />
        </svg>
        Moderação
        <button type="button" aria-label="Fechar" :disabled="ocupado" @click="aberto = false">
          <svg aria-hidden="true" width="18" height="18" viewBox="0 0 18 18" stroke="currentColor" stroke-width="1.6">
            <path d="m3 3 12 12M3 15 15 3" />
          </svg>
        </button>
      </header>
      <div class="corpo" tabindex="0">
        <h2 :id="tituloId">{{ titulo }}</h2>
        <div :id="resumoId" class="resumo"><slot name="resumo" /></div>
        <slot />
        <template v-if="motivo !== undefined">
          <label class="motivo" :for="campoId">{{ rotuloMotivo }}</label>
          <textarea
            :id="campoId" v-model="motivo" required rows="3" :maxlength="limite"
            :disabled="ocupado" :data-test="teste + '-motivo'"
            placeholder="Explique o que aconteceu."
            @focus="acompanharTeclado" @blur="pararDeAcompanhar"
          />
          <div class="contagem">{{ motivo.length }} / {{ limite }}</div>
        </template>
      </div>
      <footer>
        <n-button :type="cancelarVermelho ? 'error' : 'default'" ghost :disabled="ocupado" :data-test="teste + '-cancelar'" @click="aberto = false">
          Cancelar
        </n-button>
        <n-button :type="tipo" :data-test="teste + '-confirmar'" :loading="ocupado" :disabled="bloqueado || ocupado" @click="emit('confirmar')">
          {{ acao }}
        </n-button>
      </footer>
    </div>
  </n-modal>
</template>

<script setup lang="ts">
import { onBeforeUnmount, useId } from 'vue'

const aberto = defineModel<boolean>('show', { required: true })
const motivo = defineModel<string>('motivo')
defineProps<{
  limite?: number
  rotuloMotivo?: string
  titulo: string
  acao: string
  tipo: 'success' | 'error' | 'info'
  teste: string
  ocupado: boolean
  bloqueado?: boolean
  cancelarVermelho?: boolean
  ampla?: boolean
}>()
const emit = defineEmits<{ confirmar: [] }>()
const tituloId = useId()
const resumoId = useId()
const campoId = useId()

// Ao abrir o teclado, a área do modal encolhe depois que o campo recebe foco.
let observador: ResizeObserver | undefined
function acompanharTeclado(event: FocusEvent) {
  const campo = event.target as HTMLTextAreaElement
  if (!campo.parentElement || typeof ResizeObserver === 'undefined') return
  observador = new ResizeObserver(() => campo.scrollIntoView({ block: 'nearest' }))
  observador.observe(campo.parentElement)
}
function pararDeAcompanhar() {
  observador?.disconnect()
}
onBeforeUnmount(pararDeAcompanhar)
</script>

<style scoped>
.decisao {
  --destaque: #83e7ae;
  --recuo: clamp(16px, 5vw, 26px);
  box-sizing: border-box;
  display: flex;
  flex-direction: column;
  width: min(480px, calc(100vw - 24px));
  max-height: calc(var(--app-vh, 100dvh) - 24px);
  margin: auto;
  background: #191b20;
  border: 1px solid #41474b;
  border-top: 3px solid var(--destaque);
  border-radius: 12px;
  box-shadow: 0 18px 70px #0009;
  color: #edf1ef;
  overflow: hidden;
}
.atencao { --destaque: #ffca76; }
.ampla { width: min(590px, calc(100vw - 24px)); }
header {
  display: flex;
  align-items: center;
  gap: 9px;
  padding: 6px 8px 6px var(--recuo);
  border-bottom: 1px solid #ffffff15;
  color: var(--destaque);
  font: 600 .8rem "IBM Plex Mono", monospace;
  text-transform: uppercase;
  letter-spacing: .12em;
}
header button {
  display: grid;
  place-items: center;
  margin-left: auto;
  width: 42px;
  height: 42px;
  border: 0;
  border-radius: 6px;
  background: transparent;
  color: #c1c9ca;
  cursor: pointer;
}
header button:hover { background: #ffffff10; }
header button:focus-visible, .corpo:focus-visible { outline: 2px solid var(--destaque); outline-offset: -3px; }
.corpo {
  padding: 20px var(--recuo) 24px;
  overflow-y: auto;
  overscroll-behavior: contain;
  overflow-wrap: anywhere;
  scrollbar-color: #656e72 transparent;
}
h2 {
  margin: 0 0 12px;
  color: var(--destaque);
  font: 600 1.22rem/1.3 "IBM Plex Mono", monospace;
  letter-spacing: -.025em;
}
.resumo { font-size: .96rem; line-height: 1.55; }
.resumo :deep(p) { margin: 0; }
.resumo :deep(p + p) { margin-top: 8px; color: #c3cad0; font-size: .91rem; }
.motivo {
  display: block;
  margin: 18px 0 7px;
  font-weight: 600;
  font-size: .91rem;
}
textarea {
  box-sizing: border-box;
  width: 100%;
  display: block;
  padding: 10px 12px;
  border: 1px solid #555e64;
  border-radius: 7px;
  background: #101317;
  color: #f2f5f3;
  font: 400 16px/1.5 "IBM Plex Sans", sans-serif;
  resize: vertical;
  scroll-margin-block: 12px 32px;
}
textarea:focus { outline: 2px solid var(--destaque); outline-offset: 1px; }
textarea::placeholder { color: #a5b0b5; }
.contagem {
  margin-top: 6px;
  text-align: right;
  color: #aebabe;
  font: .77rem "IBM Plex Mono", monospace;
}
footer {
  display: grid;
  grid-template-columns: 1fr 1.35fr;
  gap: 10px;
  background: #14161a;
  border-top: 1px solid #ffffff15;
  padding: 16px var(--recuo);
}
footer :deep(.n-button) {
  height: auto;
  min-height: 44px;
  padding: 9px 10px;
  white-space: normal;
  line-height: 1.25;
  font-size: .92rem;
  font-weight: 600;
  border-radius: 7px;
}
footer :deep(.n-button:last-child .n-button__content) { color: #10161a; }
footer :deep(.n-button:last-child:disabled:not(.n-button--loading)) {
  opacity: 1;
  background: #363c42;
}
footer :deep(.n-button:last-child:disabled:not(.n-button--loading) .n-button__content) { color: #b7bdc3; }
@media (max-height: 480px) {
  header { padding-block: 0; }
  .corpo, footer { padding-block: 10px; }
}
</style>
