<!--
  Modal único de "é este arquivo mesmo?" — ver utils/confirmarArquivo.ts.
  Montado uma vez no App; tudo acontece no navegador (o arquivo só sobe depois
  do "confirmar").
-->
<template>
  <n-modal
    :show="confirmacaoAberta"
    preset="card"
    style="width: 92vw; max-width: 480px;"
    :title="opcoesDaConfirmacao.titulo ?? 'Enviar este arquivo?'"
    :mask-closable="false"
    @update:show="(v: boolean) => { if (!v) responderConfirmacao(false) }"
  >
    <div class="ca-lista">
      <div v-for="(a, i) in arquivos" :key="chaveDe(a)" class="ca-item" data-test="ca-item">
        <PreviaArquivo :arquivo="a" />
        <n-button v-if="varios && arquivos.length > 1" size="small" type="error" ghost data-test="ca-tirar" @click="tirarArquivo(i)">Tirar esta foto</n-button>
      </div>
      <!-- D146: documento com frente e verso, ou mais de uma página. -->
      <template v-if="varios">
        <input ref="inputMais" type="file" :accept="opcoesDaConfirmacao.accept ?? 'image/*'" multiple hidden data-test="ca-mais-arquivo" @change="onMais" />
        <n-button v-if="arquivos.length < maximo" size="small" type="info" ghost data-test="ca-mais" @click="inputMais?.click()">Adicionar outra foto</n-button>
        <span class="ca-dica">{{ fotosDeFora ? `São no máximo ${maximo} fotos: as que passaram disso ficaram de fora.` : `${arquivos.length} de até ${maximo} fotos` }}</span>
      </template>
    </div>
    <template #footer>
      <div class="acoes-confirmacao">
        <n-button secondary @click="responderConfirmacao(false)">Escolher outro</n-button>
        <n-button type="primary" @click="responderConfirmacao(true)">
          {{ opcoesDaConfirmacao.confirmar ?? 'É este, enviar' }}
        </n-button>
      </div>
    </template>
  </n-modal>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { NModal, NButton } from 'naive-ui'
import { arquivosEmConfirmacao as arquivos, opcoesDaConfirmacao, confirmacaoAberta, responderConfirmacao, adicionarArquivos, tirarArquivo, fotosDeFora } from '../utils/confirmarArquivo'
import { useBackButtonClose } from '../utils/backButtonClose'
import PreviaArquivo from './PreviaArquivo.vue'

// O Voltar do celular fecha ESTE modal (2026-11-21). Sem entrar na pilha
// compartilhada, o Voltar fechava o modal de baixo (ex.: a conferência do
// pedido) e deixava este aberto. Fechado pelo Voltar conta como "escolher
// outro": a promessa de quem chamou precisa ser respondida, senão a tela fica
// esperando para sempre. Depois de um confirmar/cancelar normal a chamada
// abaixo não faz nada (já respondido).
useBackButtonClose(confirmacaoAberta)
watch(confirmacaoAberta, (aberta) => { if (!aberta) responderConfirmacao(false) })

const maximo = computed(() => opcoesDaConfirmacao.value.maximo ?? 1)
const varios = computed(() => maximo.value > 1)
const inputMais = ref<HTMLInputElement | null>(null)
function onMais(e: Event) {
  const input = e.target as HTMLInputElement
  const novos = Array.from(input.files ?? [])
  input.value = ''
  adicionarArquivos(novos)
}
// Chave por arquivo, e não por posição: tirar uma foto do meio não troca a prévia das outras.
const chaves = new WeakMap<File, number>()
let proxima = 0
function chaveDe(a: File): number {
  if (!chaves.has(a)) chaves.set(a, proxima++)
  return chaves.get(a)!
}
</script>

<style scoped>
.ca-lista { display: flex; flex-direction: column; align-items: center; gap: 16px; max-height: 65vh; overflow-y: auto; }
.ca-item { display: flex; flex-direction: column; align-items: center; gap: 8px; width: 100%; }
.ca-dica { font-size: 12px; opacity: 0.6; text-align: center; }
</style>
