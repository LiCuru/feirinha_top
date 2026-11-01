<template>
  <n-button text class="card-hist-btn" :title="`Histórico — ${titulo}`" data-test="card-historico" @click.stop="abrir">
    <template #icon>
      <n-icon :size="20">
        <svg viewBox="0 0 24 24"><path fill="currentColor" d="M11,9H13V7H11M12,20C7.59,20 4,16.41 4,12C4,7.59 7.59,4 12,4C16.41,4 20,7.59 20,12C20,16.41 16.41,20 12,20M12,2A10,10 0 0,0 2,12A10,10 0 0,0 12,22A10,10 0 0,0 22,12A10,10 0 0,0 12,2M11,17H13V11H11V17Z"/></svg>
      </n-icon>
    </template>
  </n-button>
  <n-modal :mask-closable="false" v-model:show="aberto" preset="card" :title="`Histórico — ${titulo}`" style="width: 92vw; max-width: 460px;">
    <n-spin v-if="carregando" style="display: block; margin: 20px auto;" />
    <template v-else>
      <n-empty v-if="eventos.length === 0" description="Nada registrado ainda" />
      <div v-for="e in eventos" :key="e.id" class="hist-row" data-test="card-historico-linha">
        <div class="hist-head">
          <span class="hist-tag" :class="e.area === 'financeiro' ? 'hist-tag-fin' : 'hist-tag-prod'">{{ e.area === 'financeiro' ? 'finanças' : 'produção' }}</span>
          <span class="hist-label">{{ rotulo(e) }}</span>
        </div>
        <div class="hist-meta">
          por <strong>{{ e.usuario?.nome || (e.usuario?.username_slug ? '@' + e.usuario.username_slug : 'sistema') }}</strong>
          · {{ fmtDataHora(e.em) }}
        </div>
      </div>
    </template>
  </n-modal>
</template>

<script setup lang="ts">
/**
 * O "i" de cada card de Produção e de Finanças (2026-10-24): o que mudou no
 * card, quem mudou e quando — GET /auth/cards/:tipo/:id/historico. O anúncio
 * soma o histórico próprio dele (o mesmo do Mercado). Sob a lente, quem não vê
 * o financeiro do grupo só recebe os eventos de produção (o servidor filtra).
 */
import { ref } from 'vue'
import { NButton, NIcon, NModal, NSpin, NEmpty, useMessage } from 'naive-ui'
import { api } from '../utils/api'
import { historicoAnuncioLabel } from '../utils/historicoAnuncio'
import { useBackButtonClose } from '../utils/backButtonClose'

const props = defineProps<{
  tipo: 'anuncio' | 'produto_artesanal' | 'especie' | 'atividade_avulsa'
  id: string
  titulo: string
}>()

interface Evento {
  id: string
  area: 'producao' | 'financeiro'
  acao: string
  descricao: string | null
  /** Eventos do histórico próprio do anúncio vêm com tipo/detalhe. */
  tipo?: string
  detalhe?: string | null
  em: string
  usuario: { nome?: string | null; username_slug?: string | null } | null
}

const message = useMessage()
const aberto = ref(false)
useBackButtonClose(aberto)
const carregando = ref(false)
const eventos = ref<Evento[]>([])

function rotulo(e: Evento): string {
  return e.descricao ?? historicoAnuncioLabel(e.tipo ?? e.acao, e.detalhe)
}
function fmtDataHora(iso: string): string {
  const d = new Date(iso)
  return d.toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' })
}

async function abrir() {
  aberto.value = true
  carregando.value = true
  eventos.value = []
  try {
    const res = await api.get(`/auth/cards/${props.tipo}/${props.id}/historico`)
    if (res.ok) eventos.value = await res.json()
    else message.error('Não foi possível carregar o histórico')
  } catch {
    message.error('Erro de conexão')
  } finally {
    carregando.value = false
  }
}
</script>

<style scoped>
.card-hist-btn { color: #70c0e8; }
.hist-row { padding: 10px 0; border-bottom: 1px solid rgba(255, 255, 255, 0.06); }
.hist-row:last-child { border-bottom: none; }
.hist-head { display: flex; align-items: flex-start; gap: 8px; }
.hist-tag {
  flex: none;
  font-size: 0.68rem;
  padding: 1px 6px;
  border-radius: 8px;
  margin-top: 2px;
  color: #000;
}
.hist-tag-fin { background: #f2c97d; }
.hist-tag-prod { background: #7fe7c4; }
.hist-label { font-weight: 500; color: rgba(255, 255, 255, 0.9); overflow-wrap: anywhere; }
.hist-meta { margin-top: 4px; margin-left: 2px; font-size: 0.78rem; color: rgba(255, 255, 255, 0.6); }
</style>
