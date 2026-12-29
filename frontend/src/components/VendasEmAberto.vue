<template>
  <!-- D179 (2026-12-27): quanto foi pago e ainda não entregue, os pedidos acima
       do teto, os "não recebi" e o teto de cada pessoa ou grupo. -->
  <div class="abertas" data-test="vendas-em-aberto">
    <n-card size="small" class="bloco">
      <div class="sub">Pago e ainda não entregue em toda a Feirinha</div>
      <div class="total" data-test="abertas-total">{{ brl(painel.pago_nao_entregue) }}</div>
      <div class="sub">É o máximo que você teria de reembolsar hoje se nenhum pedido pago chegasse.</div>
    </n-card>

    <template v-if="painel.pedidos_grandes.length">
      <h3>Pedidos acima do teto</h3>
      <n-card v-for="p in painel.pedidos_grandes" :key="p.id" size="small" class="bloco" data-test="pedido-grande">
        <div><strong>{{ brl(p.valor) }}</strong> · {{ p.comprador }} quer comprar de {{ p.vendedor.nome }}</div>
        <div class="sub">Pedido em {{ data(p.pedido_em) }}<template v-if="linhaDe(p.vendedor)">. {{ resumo(linhaDe(p.vendedor)!) }}</template></div>
        <n-button type="success" ghost size="small" data-test="liberar-pedido" @click="liberar(p)">Liberar este pedido</n-button>
      </n-card>
    </template>

    <template v-if="painel.queixas.length">
      <h3>Não recebi</h3>
      <n-card v-for="q in painel.queixas" :key="q.compra_id" size="small" class="bloco" data-test="queixa">
        <div><strong>{{ brl(q.valor) }}</strong> · {{ q.comprador }} comprou de {{ q.vendedor.nome }}</div>
        <div class="sub">{{ q.motivo === 'devolucao_sem_conta' ? 'Devolução sem resposta, conta de quem vendeu bloqueada' : 'Avisou que não recebeu' }} em {{ data(q.em) }}</div>
        <div class="botoes">
          <n-button type="info" ghost size="small" data-test="ver-compra-queixa" @click="emit('ver-compra', q.compra_id)">Ver a compra</n-button>
          <n-button type="success" ghost size="small" data-test="resolver-queixa" @click="resolver(q)">Resolvido</n-button>
        </div>
      </n-card>
    </template>

    <h3>Teto de quem vende</h3>
    <p class="sub">O teto limita quanto a pessoa ou o grupo pode ter pago e ainda não entregue. Ele sobe quando 5 pessoas diferentes recebem sem reclamação, e acaba com 10 pessoas e 3 meses. O valor continua contando por 7 dias depois da entrega, ou 15 no despacho.</p>
    <n-empty v-if="painel.vendedores.length === 0" description="Ninguém vende ainda" />
    <n-card v-for="v in painel.vendedores" :key="v.tipo + v.id" size="small" class="bloco" data-test="teto-linha">
      <div><strong>{{ v.nome }}</strong> <n-tag size="small">{{ v.tipo === 'grupo' ? 'grupo' : 'pessoa' }}</n-tag></div>
      <div class="sub">{{ resumo(v) }}</div>
      <n-button v-if="v.tirado_pela_moderacao" type="info" ghost size="small" data-test="voltar-teto" @click="mudarTeto(v, false)">Voltar o teto</n-button>
      <n-button v-else-if="painel.ligado && v.teto !== null" type="info" ghost size="small" data-test="tirar-teto" @click="mudarTeto(v, true)">Tirar o teto</n-button>
    </n-card>
  </div>
</template>

<script lang="ts">
interface Quem { tipo: 'usuario' | 'grupo'; id: string; nome: string }
interface Vendedor extends Quem { em_aberto: number; teto: number | null; pessoas: number; tirado_pela_moderacao: boolean }
export interface PainelVendasEmAberto {
  ligado: boolean
  pago_nao_entregue: number
  pedidos_grandes: Array<{ id: string; valor: number; pedido_em: string; vendedor: Quem; comprador: string }>
  queixas: Array<{ compra_id: string; valor: number; status: string; em: string; motivo: string; vendedor: Quem; comprador: string }>
  vendedores: Vendedor[]
}
export interface AcaoDoTeto { id: string; titulo: string; pergunta: string; efeito: string; rotulo: string; url: string; corpo: unknown; sucesso: string }
</script>

<script setup lang="ts">
import { NButton, NCard, NEmpty, NTag } from 'naive-ui'

const props = defineProps<{ painel: PainelVendasEmAberto }>()
// A Moderação pede a confirmação, chama o servidor e recarrega.
const emit = defineEmits<{ 'ver-compra': [id: string]; agir: [acao: AcaoDoTeto] }>()

const brl = (v: number) => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
const data = (d: string) => new Date(d).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })
const linhaDe = (q: Quem) => props.painel.vendedores.find((v) => v.tipo === q.tipo && v.id === q.id)
function resumo(v: Vendedor): string {
  const teto = v.teto === null ? (v.tirado_pela_moderacao ? 'sem teto, tirado por você' : 'sem teto') : `teto de ${brl(v.teto)}`
  return `${brl(v.em_aberto)} em aberto, ${teto} · entregou sem reclamação a ${v.pessoas} ${v.pessoas === 1 ? 'pessoa' : 'pessoas diferentes'}`
}
function liberar(p: PainelVendasEmAberto['pedidos_grandes'][number]) {
  emit('agir', {
    id: p.id, titulo: 'Liberar este pedido', rotulo: 'Liberar',
    pergunta: `Liberar o pedido de ${brl(p.valor)} de ${p.comprador}?`,
    efeito: `Se ${p.vendedor.nome} não entregar, você pode ter de reembolsar esse valor. A liberação vale só para este pedido, por 7 dias.`,
    url: `/auth/moderacao/vendas-em-aberto/pedidos/${p.id}/liberar`, corpo: {}, sucesso: 'Pedido liberado. Quem compra foi avisado.',
  })
}
function resolver(q: PainelVendasEmAberto['queixas'][number]) {
  emit('agir', {
    id: q.compra_id, titulo: 'Reclamação resolvida', rotulo: 'Resolvido',
    pergunta: `A compra de ${q.comprador} foi resolvida?`,
    efeito: 'A reclamação sai desta lista e isso fica no histórico do pedido. Quem comprou pode reclamar de novo se precisar.',
    url: `/auth/moderacao/compras/${q.compra_id}/nao-recebi/resolver`, corpo: {}, sucesso: 'Reclamação resolvida',
  })
}
function mudarTeto(v: Vendedor, semTeto: boolean) {
  emit('agir', {
    id: v.id, titulo: semTeto ? 'Tirar o teto' : 'Voltar o teto', rotulo: semTeto ? 'Tirar o teto' : 'Voltar o teto',
    pergunta: semTeto ? `Tirar o teto de ${v.nome}?` : `Voltar o teto de ${v.nome}?`,
    efeito: semTeto
      ? 'Nenhum pedido vai esperar por você, e não haverá limite para o valor que você pode ter de reembolsar.'
      : 'Volta a valer a regra normal, de acordo com as entregas já concluídas.',
    url: '/auth/moderacao/vendas-em-aberto/teto', corpo: { tipo: v.tipo, id: v.id, sem_teto: semTeto },
    sucesso: semTeto ? 'Teto retirado' : 'O teto voltou',
  })
}
</script>

<style scoped>
.bloco { margin-bottom: 10px; }
.sub { font-size: 0.86rem; opacity: 0.8; margin: 4px 0 8px; }
.total { font-size: 1.6rem; font-weight: 600; }
.botoes { display: flex; flex-wrap: wrap; gap: 8px; }
h3 { margin: 18px 0 8px; }
</style>
