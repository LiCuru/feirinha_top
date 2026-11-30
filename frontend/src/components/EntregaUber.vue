<template>
  <!--
    Entregador do Uber Direct no card da fila de Entregas (2026-11-29). Só
    aparece em pedido de Delivery cuja conta (de quem vende, ou do grupo) está
    cadastrada. Sem corrida: "Chamar entregador da Uber" — primeiro mostra
    quanto a Uber cobra, e só pede depois da confirmação. Com corrida: o
    estado, o link de acompanhamento e o cancelamento. A baixa do pedido
    continua manual ("Registrar entrega").
  -->
  <div class="uber" data-test="entrega-uber">
    <template v-if="!uber">
      <n-button size="small" type="info" ghost :disabled="disabled" :loading="ocupado" data-test="uber-chamar" @click="cotar">
        Chamar entregador da Uber
      </n-button>
    </template>
    <template v-else>
      <span class="uber-ok" data-test="uber-status">🛵 Uber: {{ rotuloStatus(uber.status) }}<template v-if="entregador"> · {{ entregador }}</template></span>
      <span v-if="uber.status === 'delivered'" class="uber-dica">A Uber informou a entrega. Toque em "Registrar entrega" para dar a baixa do pedido.</span>
      <div class="uber-botoes">
        <a v-if="uber.rastreio_url" :href="uber.rastreio_url" target="_blank" rel="noopener noreferrer" class="uber-link" data-test="uber-link">Acompanhar na Uber ↗</a>
        <n-button size="small" type="info" ghost :disabled="disabled" :loading="ocupado" data-test="uber-atualizar" @click="atualizar">
          Atualizar
        </n-button>
        <n-button v-if="uber.status !== 'delivered'" size="small" type="error" ghost :disabled="disabled || ocupado" data-test="uber-cancelar" @click="confirmar = 'cancelar'">
          Cancelar entregador
        </n-button>
      </div>
    </template>

    <n-modal :show="confirmar !== null" preset="card" :title="confirmar === 'cancelar' ? 'Cancelar o entregador?' : 'Chamar o entregador?'" style="width: min(92vw, 420px);" size="small" :bordered="false" @update:show="(v: boolean) => { if (!v) confirmar = null }">
      <div class="uber-confirm">
        <template v-if="confirmar === 'pedir' && cotacao">
          <span data-test="uber-cotacao">
            A Uber cobra <strong>{{ brl(cotacao.valor) }}</strong> por esta corrida<template v-if="cotacao.minutos"> (cerca de {{ cotacao.minutos }} min até a entrega)</template>.
            O valor é cobrado na conta do Uber Direct cadastrada.
          </span>
          <span v-if="freteValor != null" :class="{ 'uber-alerta': cotacao.valor > freteValor }">
            Quem comprou pagou {{ brl(freteValor) }} de taxa de Delivery neste pedido<template v-if="cotacao.valor > freteValor">: a diferença de {{ brl(cotacao.valor - freteValor) }} fica por sua conta</template>.
          </span>
          <span>
            O site envia à Uber o nome, o telefone e o endereço de quem vende
            e de quem comprou. Deixe o pedido pronto: o entregador pode chegar
            em poucos minutos.
          </span>
        </template>
        <span v-else>
          A Uber pode cobrar uma taxa de cancelamento, conforme o momento
          (por exemplo, se o entregador já estiver a caminho). O pedido volta
          a ficar sem entregador.
        </span>
        <div class="uber-acoes">
          <n-button size="small" secondary :disabled="ocupado" @click="confirmar = null">Voltar</n-button>
          <n-button size="small" :type="confirmar === 'cancelar' ? 'error' : 'primary'" :loading="ocupado" data-test="uber-confirmar" @click="confirmar === 'cancelar' ? cancelar() : pedir()">
            {{ confirmar === 'cancelar' ? 'Cancelar entregador' : 'Chamar entregador' }}
          </n-button>
        </div>
      </div>
    </n-modal>
  </div>
</template>

<script setup lang="ts">
import { ref } from 'vue'
import { NButton, NModal, useMessage } from 'naive-ui'
import { api } from '../utils/api'
import { rotuloStatusUber as rotuloStatus } from '../utils/uberDirect'

export interface UberEntrega { status: string | null; rastreio_url: string | null }

const props = withDefaults(defineProps<{
  compraId: string
  uber: UberEntrega | null
  /** Taxa de Delivery que o comprador pagou neste pedido. */
  freteValor?: number | null
  disabled?: boolean
}>(), { freteValor: null, disabled: false })

const emit = defineEmits<{ (e: 'mudou', uber: UberEntrega | null): void }>()

const ocupado = ref(false)
const confirmar = ref<'pedir' | 'cancelar' | null>(null)
const cotacao = ref<{ quote_id: string; valor: number; minutos: number | null } | null>(null)
const entregador = ref<string | null>(null)
const message = useMessage()

const brl = (v: number) => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })

async function chamar(metodo: 'get' | 'post' | 'delete', sufixo: string, corpo: unknown, falha: string): Promise<any | null> {
  if (ocupado.value) return null
  ocupado.value = true
  try {
    const url = `/auth/compras/${props.compraId}/frete-uber${sufixo}`
    const r = metodo === 'post' ? await api.post(url, corpo ?? {}) : metodo === 'delete' ? await api.delete(url) : await api.get(url)
    const body = await r.json().catch(() => ({}))
    if (r.ok) return body
    message.error(body?.error ?? falha, { duration: 8000 })
  } catch { message.error('Erro de conexão') }
  finally { ocupado.value = false }
  return null
}

/** Primeiro o preço; o pedido só sai depois da confirmação. */
async function cotar() {
  const q = await chamar('post', '/cotacao', {}, 'Não foi possível consultar a Uber')
  if (!q?.quote_id) return
  cotacao.value = { quote_id: q.quote_id, valor: Number(q.valor), minutos: q.minutos ?? null }
  confirmar.value = 'pedir'
}

async function pedir() {
  const r = await chamar('post', '', { quote_id: cotacao.value?.quote_id ?? null }, 'Não foi possível chamar o entregador')
  confirmar.value = null
  cotacao.value = null
  if (!r) return
  message.success('Entregador pedido à Uber')
  emit('mudou', r.frete?.uber ?? { status: 'pending', rastreio_url: null })
}

async function atualizar() {
  const r = await chamar('get', '', null, 'Não foi possível consultar a Uber')
  if (!r) return
  entregador.value = r.entregador ?? null
  if (r.ativa === false) {
    message.warning(r.status === 'returned' ? 'O entregador devolveu o pedido a você. Ele voltou a ficar sem entregador.' : 'A entrega foi cancelada na Uber. O pedido voltou a ficar sem entregador.', { duration: 8000 })
    emit('mudou', null)
    return
  }
  emit('mudou', { status: r.status, rastreio_url: r.rastreio_url ?? null })
}

async function cancelar() {
  const ok = await chamar('delete', '', null, 'Não foi possível cancelar o entregador')
  confirmar.value = null
  if (!ok) return
  entregador.value = null
  message.success('Entregador cancelado')
  emit('mudou', null)
}
</script>

<style scoped>
.uber { display: flex; flex-direction: column; gap: 6px; align-items: flex-start; margin: 8px 0; }
.uber-ok { color: #63e2b7; font-weight: 600; }
.uber-dica { font-size: 0.85rem; opacity: 0.8; }
.uber-botoes { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; }
.uber-link { color: #70c0e8; text-decoration: underline; }
.uber-confirm { display: flex; flex-direction: column; gap: 12px; }
.uber-alerta { color: #f2c97d; }
.uber-acoes { display: flex; justify-content: flex-end; gap: 8px; }
</style>
