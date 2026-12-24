<template>
  <!--
    Correções de CPF pedidas por quem vende (D106, 2026-11-27), no topo da aba
    Vendedores da moderação. Em "pendentes" mostra a fila; em "histórico", as
    já decididas. Sem nada para mostrar, o bloco não aparece.
  -->
  <n-alert v-if="falha" type="warning" :show-icon="false">
    Não foi possível consultar as correções de CPF.
    <n-button ghost type="warning" @click="carregar">Tentar de novo</n-button>
  </n-alert>
  <div v-else-if="itens.length" class="cpf-correcoes" data-test="cpf-correcoes">
    <div class="ccm-titulo">Correções de CPF {{ modo === 'pendente' ? 'pedidas' : 'decididas' }}</div>
    <n-card v-for="c in itens" :key="c.id" size="small" :bordered="true" class="ccm-card" data-test="cpf-correcao-item">
      <div class="ccm-linha">
        <router-link v-if="c.usuario.username_slug" :to="{ name: 'user-profile', params: { slug: c.usuario.username_slug } }" class="ccm-nome">
          {{ c.usuario.nome ?? c.usuario.username_slug }}
        </router-link>
        <strong v-else>{{ c.usuario.nome ?? 'Pessoa' }}</strong>
        <span class="ccm-meta">{{ c.usuario.email }} · pedido em {{ dia(c.created_at) }}</span>
        <n-tag v-if="c.status !== 'pendente'" size="small" :type="c.status === 'aprovada' ? 'success' : 'error'">{{ c.status }}</n-tag>
      </div>
      <div class="ccm-cpfs">
        <span>CPF que estava: <strong>{{ c.cpf_anterior ?? '—' }}</strong></span>
        <span>CPF pedido: <strong data-test="cpf-correcao-novo">{{ c.cpf_novo }}</strong></span>
      </div>
      <p v-if="c.motivo" class="ccm-texto">A pessoa escreveu: “{{ c.motivo }}”</p>
      <p v-if="c.status === 'recusada' && c.motivo_recusa" class="ccm-texto">Motivo da recusa: {{ c.motivo_recusa }}</p>
      <p v-if="c.status !== 'pendente'" class="ccm-meta">
        Decidido em {{ c.decidido_em ? dia(c.decidido_em) : '—' }}<span v-if="c.decidido_por_nome"> por {{ c.decidido_por_nome }}</span>
      </p>
      <template v-if="c.status === 'pendente'">
        <p class="ccm-texto">
          Confira o CPF pedido com o documento da pessoa antes de aprovar. Aprovar troca o CPF da conta na hora.
        </p>
        <div v-if="recusando !== c.id" class="ccm-acoes">
          <ConfirmarAntes titulo="Trocar o CPF?" positive-text="Trocar o CPF" :positive-button-props="{ type: 'info', ghost: true }" :negative-button-props="{ type: 'info', ghost: true }" negative-text="Voltar" @positive-click="aprovar(c)">
            <template #trigger>
              <n-button type="info" ghost size="small" :loading="ocupado === c.id" :disabled="!!ocupado" data-test="cpf-correcao-aprovar">Aprovar</n-button>
            </template>
            Trocar o CPF desta conta para {{ c.cpf_novo }}?
          </ConfirmarAntes>
          <n-button type="error" ghost size="small" :disabled="!!ocupado" data-test="cpf-correcao-recusar" @click="abrirRecusa(c)">Recusar</n-button>
        </div>
        <div v-else class="ccm-recusa">
          <n-input
            v-model:value="motivoRecusa"
            type="textarea"
            :autosize="{ minRows: 2, maxRows: 4 }"
            :maxlength="500"
            placeholder="Motivo da recusa (a pessoa vai ler)"
            data-test="cpf-correcao-motivo-recusa"
          />
          <div class="ccm-acoes">
            <n-button type="error" ghost size="small" :loading="ocupado === c.id" :disabled="!motivoRecusa.trim()" data-test="cpf-correcao-confirmar-recusa" @click="recusar(c)">Recusar pedido</n-button>
            <n-button type="info" ghost size="small" :disabled="!!ocupado" @click="recusando = null">Voltar</n-button>
          </div>
        </div>
      </template>
    </n-card>
  </div>
</template>

<script setup lang="ts">
import ConfirmarAntes from './ConfirmarAntes.vue'
import { ref, watch, onMounted, onBeforeUnmount } from 'vue'
import { on as onRealtime } from '../utils/realtime'
import { useMessage } from 'naive-ui'
import { api } from '../utils/api'

interface CorrecaoModeracao {
  id: string
  cpf_anterior: string | null
  cpf_novo: string
  cpf_atual: string | null
  motivo: string | null
  status: string
  created_at: string
  decidido_em: string | null
  decidido_por_nome: string | null
  motivo_recusa: string | null
  usuario: { id: string; nome: string | null; username_slug: string | null; email: string | null }
}

const props = defineProps<{ modo: string }>()
const message = useMessage()

const itens = ref<CorrecaoModeracao[]>([])
const ocupado = ref<string | null>(null)
const recusando = ref<string | null>(null)
const motivoRecusa = ref('')

const dia = (iso: string) => new Date(iso).toLocaleDateString('pt-BR')

const falha = ref(false)
let consulta = 0
async function carregar() {
  const atual = ++consulta
  try {
    const r = await api.get(`/auth/moderacao/cpf-correcoes?status=${props.modo === 'pendente' ? 'pendente' : 'decididas'}`)
    const b = r.ok ? await r.json() : null
    if (consulta !== atual) return
    falha.value = !Array.isArray(b)
    itens.value = Array.isArray(b) ? b : []
  } catch { if (consulta === atual) falha.value = true }
}
watch(() => props.modo, () => {
  itens.value = []
  recusando.value = null
  void carregar()
}, { immediate: true })
// D143: pedido novo de correção aparece sozinho com a Moderação aberta.
let offRealtime: (() => void) | null = null
onMounted(() => { offRealtime = onRealtime('notificacao', (n: any) => { if (n?.tipo === 'cpf_correcao_pedida') void carregar() }) })
onBeforeUnmount(() => { offRealtime?.() })

function abrirRecusa(c: CorrecaoModeracao) {
  recusando.value = c.id
  motivoRecusa.value = ''
}

async function decidir(c: CorrecaoModeracao, acao: 'aprovar' | 'recusar', corpo: Record<string, unknown>, okMsg: string) {
  if (ocupado.value || !itens.value.some(item => item.id === c.id)) return
  ocupado.value = c.id
  try {
    const r = await api.post(`/auth/moderacao/cpf-correcoes/${c.id}/${acao}`, corpo)
    const b = await r.json().catch(() => ({}))
    if (!r.ok) { message.error(b?.error ?? 'Não foi possível concluir'); return }
    message.success(okMsg)
    recusando.value = null
    await carregar()
  } catch { message.error('Erro de conexão') } finally { ocupado.value = null }
}
const aprovar = (c: CorrecaoModeracao) => decidir(c, 'aprovar', {}, 'CPF trocado; a pessoa foi avisada')
const recusar = (c: CorrecaoModeracao) => decidir(c, 'recusar', { motivo: motivoRecusa.value.trim() }, 'Pedido recusado; a pessoa foi avisada')

defineExpose({ carregar })
</script>

<style scoped>
.cpf-correcoes { display: flex; flex-direction: column; gap: 8px; margin-bottom: 16px; }
.ccm-titulo { color: #ffcd7e; font: 600 1rem "IBM Plex Mono", monospace; }
.ccm-card { overflow-wrap: anywhere; }
.ccm-linha { display: flex; flex-wrap: wrap; gap: 8px; align-items: baseline; }
.ccm-nome { font-weight: 600; }
.ccm-meta { font-size: 0.8rem; color: #b8c9bd; margin: 0; }
.ccm-cpfs { display: flex; flex-wrap: wrap; gap: 4px 16px; margin: 6px 0; }
.ccm-texto { font-size: 0.85rem; margin: 4px 0; }
.ccm-acoes { display: flex; gap: 8px; margin-top: 6px; }
.ccm-recusa { display: flex; flex-direction: column; gap: 6px; margin-top: 6px; }
</style>
