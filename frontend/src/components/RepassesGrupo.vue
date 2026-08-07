<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useMessage } from 'naive-ui'
import { api } from '../utils/api'
import { enviarComprovanteRepasseArquivo } from '../utils/comprovante'
import { grupoContexto } from '../stores/GrupoContexto'
import { acessoDe } from '../stores/GrupoPermissoes'
import ComprovantesPix from './ComprovantesPix.vue'

// Rateio grupo→produtor do Pix manual — as duas pontas num componente só:
//  • LENTE DE GRUPO (admin com financeiro/visualizar|gerenciar): pendências
//    por produtor (derivadas dos splits congelados, só compras com a janela
//    do CDC vencida) + lotes pagos com seus comprovantes;
//  • LENTE PESSOAL (produtor): lotes recebidos e o botão Confirmar — quem
//    confirma é quem vê o dinheiro na própria conta, o mesmo invariante da
//    baixa do comprador.
// Comprovantes reusam o ComprovantesPix (proxy autenticado; o selo
// "conferido" aqui é selado pela confirmação do produtor).

interface Pendencia {
  produtor: { id: string; nome: string | null } | null
  produtor_id: string
  pix_key: string | null
  total: number
  compras: { compra_id: string; valor: number }[]
  copia_cola: string | null
}
interface Lote {
  id: string
  grupo: { id: string; nome: string | null } | null
  produtor: { id: string; nome: string | null } | null
  valor: number
  pago_por: { id: string; nome: string | null } | null
  pago_em: string
  confirmado_em: string | null
  compras: { compra_id: string; valor: number }[]
  comprovantes: { imagem_url: string | null; enviado_em: string; is_pdf?: boolean; conferido?: boolean }[]
}

const message = useMessage()
const ehLenteGrupo = computed(() => !!grupoContexto.value?.id)
const podeGerenciar = computed(() => acessoDe('financeiro') === 'gerenciar')

const pendencias = ref<Pendencia[]>([])
const lotes = ref<Lote[]>([])
const carregando = ref(false)
const semAcesso = ref(false)
const pagando = ref<string | null>(null)
const confirmando = ref<string | null>(null)
const enviandoComprovante = ref<string | null>(null)

function formatBRL(v: number): string {
  return `R$ ${v.toFixed(2).replace('.', ',')}`
}
function formatData(s: string | null): string {
  return s ? new Date(s).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' }) : ''
}

async function carregar() {
  carregando.value = true
  semAcesso.value = false
  try {
    if (ehLenteGrupo.value) {
      const gid = grupoContexto.value!.id
      const [rp, rl] = await Promise.all([
        api.get(`/auth/grupos/${gid}/repasses/pendencias`),
        api.get(`/auth/grupos/${gid}/repasses`),
      ])
      if (rp.status === 403) { semAcesso.value = true; pendencias.value = []; lotes.value = []; return }
      pendencias.value = rp.ok ? await rp.json() : []
      lotes.value = rl.ok ? await rl.json() : []
    } else {
      const r = await api.get('/auth/repasses-lote/meus')
      lotes.value = r.ok ? await r.json() : []
    }
  } finally { carregando.value = false }
}
onMounted(carregar)

async function copiar(texto: string) {
  try { await navigator.clipboard.writeText(texto); message.success('Copiado') }
  catch { message.error('Não foi possível copiar') }
}

async function registrarPagamento(p: Pendencia) {
  pagando.value = p.produtor_id
  try {
    const resp = await api.post(`/auth/grupos/${grupoContexto.value!.id}/repasses`, {
      produtor_id: p.produtor_id,
      compra_ids: p.compras.map((c) => c.compra_id),
    })
    if (!resp.ok) {
      const body = await resp.json().catch(() => ({}))
      message.error(body.error ?? 'Não foi possível registrar o repasse')
      return
    }
    message.success('Repasse registrado — anexe o comprovante do Pix.')
    await carregar()
  } finally { pagando.value = null }
}

async function enviarComprovante(loteId: string, ev: Event) {
  const input = ev.target as HTMLInputElement
  const file = input.files?.[0]
  input.value = ''
  if (!file) return
  enviandoComprovante.value = loteId
  try {
    const resp = await enviarComprovanteRepasseArquivo(loteId, file)
    if (!resp.ok) {
      const body = await resp.json().catch(() => ({}))
      message.error(body.error ?? 'Falha ao enviar o comprovante')
      return
    }
    message.success('Comprovante anexado — o produtor foi avisado.')
    await carregar()
  } catch {
    message.error('Falha ao enviar o comprovante')
  } finally { enviandoComprovante.value = null }
}

async function confirmarRecebimento(lote: Lote) {
  confirmando.value = lote.id
  try {
    const resp = await api.post(`/auth/repasses-lote/${lote.id}/confirmar`)
    if (!resp.ok) {
      const body = await resp.json().catch(() => ({}))
      message.error(body.error ?? 'Não foi possível confirmar')
      return
    }
    message.success('Recebimento confirmado — o grupo foi avisado.')
    await carregar()
  } finally { confirmando.value = null }
}

const visivel = computed(() =>
  !semAcesso.value && (ehLenteGrupo.value || lotes.value.length > 0))
</script>

<template>
  <div v-if="visivel" class="repasses">
    <div class="repasses-titulo">── Repasses do grupo ──</div>

    <!-- LENTE DE GRUPO: pendências por produtor -->
    <template v-if="ehLenteGrupo">
      <n-spin v-if="carregando" size="small" />
      <template v-else>
        <n-empty
          v-if="pendencias.length === 0 && lotes.length === 0"
          description="Nenhum repasse pendente — as vendas do grupo liberadas já foram todas repassadas."
          size="small"
        />
        <div v-for="p in pendencias" :key="p.produtor_id" class="repasse-card">
          <div class="repasse-linha">
            <strong>{{ p.produtor?.nome ?? 'Produtor' }}</strong>
            <span class="repasse-valor">{{ formatBRL(p.total) }}</span>
          </div>
          <div class="repasse-sub">{{ p.compras.length }} venda{{ p.compras.length > 1 ? 's' : '' }} liberada{{ p.compras.length > 1 ? 's' : '' }}</div>
          <div v-if="p.copia_cola" class="repasse-acoes">
            <n-button size="small" @click="copiar(p.copia_cola!)">📋 Copiar Pix ({{ formatBRL(p.total) }})</n-button>
          </div>
          <div v-else class="repasse-sub">Produtor sem chave Pix registrada na venda — combine o pagamento e registre aqui.</div>
          <n-button
            v-if="podeGerenciar"
            size="small"
            type="primary"
            :loading="pagando === p.produtor_id"
            style="margin-top: 6px;"
            @click="registrarPagamento(p)"
          >
            Registrar pagamento
          </n-button>
        </div>
      </template>
    </template>

    <!-- Lotes (admin vê os do grupo; produtor vê os seus) -->
    <div v-for="l in lotes" :key="l.id" class="repasse-card">
      <div class="repasse-linha">
        <strong>{{ ehLenteGrupo ? (l.produtor?.nome ?? 'Produtor') : (l.grupo?.nome ?? 'Grupo') }}</strong>
        <span class="repasse-valor">{{ formatBRL(l.valor) }}</span>
      </div>
      <div class="repasse-sub">
        Pago {{ formatData(l.pago_em) }} por {{ l.pago_por?.nome ?? '—' }} ·
        {{ l.compras.length }} venda{{ l.compras.length > 1 ? 's' : '' }}
        <n-tag v-if="l.confirmado_em" size="tiny" type="success" round>recebimento confirmado {{ formatData(l.confirmado_em) }}</n-tag>
        <n-tag v-else size="tiny" type="warning" round>aguardando confirmação do produtor</n-tag>
      </div>

      <ComprovantesPix :comprovantes="l.comprovantes" :pago="!!l.confirmado_em" />

      <!-- Admin: anexar comprovante enquanto não confirmado -->
      <template v-if="ehLenteGrupo && podeGerenciar && !l.confirmado_em">
        <input
          type="file"
          accept="image/*,application/pdf"
          style="display: none;"
          :id="`repasse-file-${l.id}`"
          @change="enviarComprovante(l.id, $event)"
        />
        <n-button
          size="small"
          :loading="enviandoComprovante === l.id"
          @click="($event.currentTarget as HTMLElement)?.parentElement?.querySelector<HTMLInputElement>(`#repasse-file-${l.id}`)?.click()"
        >
          📎 {{ l.comprovantes.length ? 'Anexar outro comprovante' : 'Anexar comprovante do Pix' }}
        </n-button>
      </template>

      <!-- Produtor: confirmar recebimento -->
      <n-button
        v-if="!ehLenteGrupo && !l.confirmado_em"
        size="small"
        type="primary"
        :loading="confirmando === l.id"
        style="margin-top: 6px;"
        @click="confirmarRecebimento(l)"
      >
        ✓ Confirmar recebimento
      </n-button>
      <div v-if="!ehLenteGrupo && !l.confirmado_em" class="repasse-sub" style="margin-top: 4px;">
        Confirme só depois de ver o valor na sua conta.
      </div>
    </div>
  </div>
</template>

<style scoped>
.repasses { margin: 18px 0; }
.repasses-titulo { text-align: center; opacity: 0.6; font-size: 13px; margin-bottom: 10px; }
.repasse-card { border-radius: 10px; padding: 12px; margin-bottom: 10px; background: rgba(127, 127, 127, 0.08); }
.repasse-linha { display: flex; justify-content: space-between; align-items: baseline; gap: 8px; }
.repasse-valor { font-weight: 700; }
.repasse-sub { font-size: 12px; opacity: 0.75; margin: 4px 0; display: flex; flex-wrap: wrap; align-items: center; gap: 6px; }
.repasse-acoes { margin-top: 6px; }
</style>
