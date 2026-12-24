<script setup lang="ts">
/**
 * Um documento legal (Termos de Uso, Política de Privacidade) como BOTÃO que
 * abre o texto num modal do tamanho da tela (2026-11-26). Antes o texto vinha
 * numa caixa rolável dentro da página — um scroll dentro do outro, ruim de ler
 * no celular. Usado nas Configurações do perfil e no portão de aceite
 * (/termos). O Voltar do celular fecha o modal.
 */
import { ref } from 'vue'
import { useBackButtonClose } from '../utils/backButtonClose'

// O padrão `undefined` é necessário: sem ele o Vue converte uma propriedade
// booleana ausente em `false`, e a etiqueta "Aceite pendente" aparecia mesmo
// em quem não passava `aceito` (a tela de Termos, 2026-12-22).
withDefaults(defineProps<{
  titulo: string
  texto: string | null
  /** Versão atual aceita? `undefined` = não mostra a etiqueta. */
  aceito?: boolean
}>(), { aceito: undefined })

const aberto = ref(false)
useBackButtonClose(aberto)
</script>

<template>
  <div class="doc-legal" data-test="doc-legal">
    <n-button type="info" ghost class="doc-legal-botao" :disabled="!texto" data-test="doc-legal-abrir" @click="aberto = true">
      {{ titulo }}
    </n-button>
    <span v-if="!texto" class="doc-legal-vazio">Nenhuma versão publicada</span>
    <n-tag v-else-if="aceito !== undefined" size="small" :type="aceito ? 'success' : 'warning'">
      {{ aceito ? 'Versão atual aceita' : 'Aceite pendente' }}
    </n-tag>

    <n-modal
      v-model:show="aberto"
      preset="card"
      :title="titulo"
      class="doc-legal-modal"
      style="width: 100vw; max-width: 100vw; height: 100dvh; margin: 0; border-radius: 0;"
      content-style="overflow-y: auto; flex: 1 1 auto; min-height: 0;"
      data-test="doc-legal-modal"
    >
      <pre class="doc-legal-texto">{{ texto }}</pre>
      <template #footer>
        <div class="doc-legal-rodape">
          <n-button type="info" ghost class="doc-legal-botao" data-test="doc-legal-fechar" @click="aberto = false">Fechar</n-button>
        </div>
      </template>
    </n-modal>
  </div>
</template>

<style scoped lang="sass">
.doc-legal
  display: flex
  flex-direction: column
  align-items: center
  gap: 8px

// Mesmo esquema dos botões de ação do app: fundo preto, letras e borda azuis.
.doc-legal-botao
  background-color: rgb(24, 24, 28)

.doc-legal-vazio
  font-size: 0.8rem
  opacity: 0.6

.doc-legal-texto
  white-space: pre-wrap
  font-size: 0.95rem
  line-height: 1.6
  font-family: inherit
  margin: 0 auto
  max-width: 720px
  color: white

.doc-legal-rodape
  display: flex
  justify-content: center
</style>
