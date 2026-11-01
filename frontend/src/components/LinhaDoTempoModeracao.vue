<template>
  <!--
    D81 (2026-11-01): a linha do tempo de moderação de um anúncio ou de uma
    conta — denúncias recebidas, decisões, retiradas, suspensões, documento de
    identidade e autorizações, da mais recente para a mais antiga. É a
    resposta a "o que a plataforma fez, quando e por quê"; quem denunciou
    nunca aparece.
  -->
  <div class="ltm" data-test="linha-do-tempo">
    <n-spin v-if="carregando" size="small" />
    <n-alert v-else-if="erro" type="error" :show-icon="false">{{ erro }}</n-alert>
    <n-empty v-else-if="itens.length === 0" description="Nenhum evento de moderação registrado." />
    <div v-else class="ltm-lista">
      <div v-for="i in itens" :key="i.id" class="ltm-item" :class="`ltm-${i.origem}`" data-test="ltm-item">
        <span class="ltm-rotulo"><strong>{{ i.rotulo }}</strong></span>
        <span class="ltm-meta">{{ fmt(i.em) }} · {{ i.por ? (i.por.nome ?? (i.por.username_slug ? `@${i.por.username_slug}` : i.por.id.slice(0, 8))) : (i.origem === 'denuncia' ? 'denunciante protegido' : 'sistema') }}</span>
        <span v-if="i.motivo" class="ltm-motivo">— {{ i.motivo }}</span>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, watch } from 'vue'
import { NSpin, NAlert, NEmpty } from 'naive-ui'
import { api } from '../utils/api'

export interface ItemLinhaDoTempo {
  id: string
  em: string
  origem: 'moderacao' | 'anuncio' | 'denuncia' | 'autorizacao' | 'suspensao'
  acao: string
  rotulo: string
  motivo: string | null
  por: { id: string; nome: string | null; username_slug: string | null } | null
  denuncia_id: string | null
  produto_id: string | null
}

const props = defineProps<{ tipo: 'produto' | 'usuario'; id: string }>()
const itens = ref<ItemLinhaDoTempo[]>([])
const carregando = ref(false)
const erro = ref<string | null>(null)

function fmt(iso: string): string {
  const d = new Date(iso)
  return Number.isNaN(d.getTime()) ? iso : d.toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' })
}

async function carregar() {
  carregando.value = true
  erro.value = null
  try {
    const r = await api.get(`/auth/moderacao/linha-do-tempo/${props.tipo}/${props.id}`)
    if (!r.ok) { erro.value = 'Não foi possível carregar a linha do tempo'; itens.value = []; return }
    itens.value = await r.json()
  } catch {
    erro.value = 'Erro de conexão'
  } finally {
    carregando.value = false
  }
}
watch(() => [props.tipo, props.id], () => { void carregar() }, { immediate: true })
</script>

<style scoped lang="sass">
.ltm-lista
  display: flex
  flex-direction: column
  gap: 10px
.ltm-item
  display: flex
  flex-direction: column
  gap: 2px
  padding-left: 10px
  border-left: 3px solid rgba(255, 255, 255, 0.18)
.ltm-moderacao, .ltm-suspensao
  border-left-color: #e88080
.ltm-denuncia
  border-left-color: #f2c97d
.ltm-anuncio, .ltm-autorizacao
  border-left-color: #70c0e8
.ltm-meta
  font-size: 0.8rem
  opacity: 0.75
.ltm-motivo
  font-size: 0.88rem
  opacity: 0.9
</style>
