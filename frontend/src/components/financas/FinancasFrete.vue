<!-- Frete e tarifa do banco em Finanças: dois cards FORA dos totais, com o
     extrato por pedido e o modal financeiro do pedido. Só mostra; os números
     vêm prontos do resumo. -->
<template>
    <!--
      Frete — card PRÓPRIO, fora dos totais acima: os totais são
      de produção e produto; o frete é repasse de custo de envio
      (o comprador paga, o vendedor gasta no balcão). Recebido =
      frete cobrado nas vendas (Correios ou entrega na cidade);
      pago = o que o vendedor informou na baixa da postagem.
    -->
    <n-empty
        v-if="soVisaoFrete && !(temFrete && freteResumo) && !tarifaBanco"
        :description="todoOPeriodo ? 'Nenhum frete recebido ou pago nas vendas do grupo.' : 'Nenhum frete neste período.'"
        style="margin-top: 30px;"
    />
    <div v-if="temFrete && freteResumo && visivel" class="frete-card">
        <div class="frete-titulo"><IconeAba nome="entregas" /> Frete</div>
        <div v-if="freteResumo.recebido_correios > 0" class="frete-linha">
            <span>Recebido — Correios</span>
            <strong class="val-earn">{{ brl(freteResumo.recebido_correios) }}</strong>
        </div>
        <div v-if="freteResumo.recebido_local > 0" class="frete-linha">
            <span>Recebido — Delivery</span>
            <strong class="val-earn">{{ brl(freteResumo.recebido_local) }}</strong>
        </div>
        <div v-if="freteResumo.pago_correios > 0" class="frete-linha">
            <span>Pago nos Correios (postagem)</span>
            <strong class="val-gasto">{{ brl(freteResumo.pago_correios) }}</strong>
        </div>
        <div v-if="(freteResumo.pago_entregador ?? 0) > 0" class="frete-linha">
            <span>Pago ao entregador</span>
            <strong class="val-gasto">{{ brl(freteResumo.pago_entregador!) }}</strong>
        </div>
        <div class="frete-linha frete-saldo">
            <span>Saldo do frete</span>
            <strong :class="freteSaldo < 0 ? 'val-gasto' : 'val-earn'">{{ brl(freteSaldo) }}</strong>
        </div>
        <template v-if="freteExtrato.length">
            <button class="frete-extrato-toggle" type="button" :aria-expanded="mostrarExtrato" @click="mostrarExtrato = !mostrarExtrato">
                {{ mostrarExtrato ? 'esconder extrato' : 'ver extrato' }}
            </button>
            <!-- Um bloco por pedido: o recebido e os pagamentos do
                 mesmo frete ficam PAREADOS sob o cabeçalho, em vez
                 de espalhados em linhas soltas. O bloco inteiro
                 abre o modal do pedido. -->
            <div v-if="mostrarExtrato" class="frete-extrato">
                <button
                    v-for="g in freteExtratoPedidos" :key="g.compra_id"
                    class="frete-extrato-pedido" type="button"
                    @click="abrirPedidoFrete(g.compra_id)"
                >
                    <span class="frete-extrato-info">
                        {{ fmtDate(g.data) }} — <u>Pedido #{{ g.compra_id.slice(0, 8) }}</u> — {{ g.metodo === 'local' ? 'Delivery' : 'Correios' }}
                    </span>
                    <span v-for="m in g.movimentos" :key="`${m.tipo}-${m.metodo}`" class="frete-extrato-mov">
                        <span>
                            {{ movimentoLabel(m) }}
                            <em v-if="m.pendente" class="frete-extrato-pendente">postagem pendente</em>
                        </span>
                        <strong :class="m.tipo === 'pago' ? 'val-gasto' : 'val-earn'">
                            {{ m.tipo === 'pago' ? '−' : '+' }}{{ brl(m.valor) }}
                        </strong>
                    </span>
                </button>
            </div>
        </template>
        <div class="frete-nota">
            O frete não entra nos totais de gastos e ganhos da produção.
        </div>
    </div>

    <!--
      Tarifa do banco (2026-12-22, pedido dela) — card PRÓPRIO, no
      mesmo lugar do Frete. Só existe para quem tem o Pix conferido
      pelo banco com o percentual informado por quem instalou. O
      valor é ESTIMADO pelo sistema (Pix × percentual); o extrato
      do banco é que vale. Sai da conta do dono (grupo ou pessoa):
      não mexe no quinhão de ninguém.
    -->
    <div v-if="tarifaBanco && visivel" class="frete-card" data-test="tarifa-banco">
        <div class="frete-titulo"><IconeAba nome="compras" /> Tarifa do banco (estimada)</div>
        <div class="frete-linha">
            <span>Recebido pelo banco</span>
            <strong class="val-earn" data-test="tarifa-banco-recebido">{{ brl(tarifaBanco.recebido) }}</strong>
        </div>
        <div class="frete-linha">
            <span>Tarifa do banco</span>
            <strong class="val-gasto" data-test="tarifa-banco-tarifa">−{{ brl(tarifaBanco.tarifa) }}</strong>
        </div>
        <div class="frete-linha frete-saldo">
            <span>Líquido na conta</span>
            <strong class="val-earn" data-test="tarifa-banco-liquido">{{ brl(tarifaBancoLiquido) }}</strong>
        </div>
        <template v-if="(tarifaBanco.pedidos ?? []).length">
            <button class="frete-extrato-toggle" type="button" data-test="tarifa-banco-ver" :aria-expanded="mostrarTarifaPedidos" @click="mostrarTarifaPedidos = !mostrarTarifaPedidos">
                {{ mostrarTarifaPedidos ? 'esconder pedidos' : 'ver pedidos' }}
            </button>
            <div v-if="mostrarTarifaPedidos" class="frete-extrato">
                <div v-for="p in tarifaBanco.pedidos" :key="p.compra_id" class="frete-extrato-pedido" data-test="tarifa-banco-pedido">
                    <span class="frete-extrato-info">{{ fmtDate(p.data) }} — Pedido #{{ p.compra_id.slice(0, 8) }}</span>
                    <span class="frete-extrato-mov"><span>Pix recebido</span><strong class="val-earn">+{{ brl(p.recebido) }}</strong></span>
                    <span class="frete-extrato-mov"><span>Tarifa</span><strong class="val-gasto">−{{ brl(p.tarifa) }}</strong></span>
                </div>
            </div>
        </template>
        <div class="frete-nota">
            Valor calculado pelo aplicativo a partir da tarifa informada para a conta do banco; confira no extrato do banco.
            {{ noGrupo ? 'A tarifa sai da conta do grupo e não muda o quinhão de ninguém.' : '' }}
            Não entra nos totais de gastos e ganhos da produção.
        </div>
    </div>

    <!-- Modal: visão financeira de um pedido do extrato de frete. Sem
         comprador/endereço/WhatsApp de propósito — acesso a finanças não
         é acesso operacional (esse vive em Entregas/Vendas). -->
    <n-modal :mask-closable="false"
        v-model:show="showPedidoFrete"
        preset="card"
        :title="pedidoFrete ? `Pedido #${pedidoFrete.compra_id.slice(0, 8)}` : 'Pedido'"
        style="width: 92vw; max-width: 420px;"
    >
        <div v-if="pedidoFrete" class="pedido-frete">
            <div class="pedido-frete-meta">
                <span>{{ fmtDate(pedidoFrete.data) }}</span>
                <span>{{ pedidoFrete.metodo === 'local' ? 'Delivery' : 'Correios' }}</span>
                <span class="pedido-frete-status">{{ statusPedidoLabel(pedidoFrete) }}</span>
            </div>
            <div class="pedido-frete-itens">
                <div v-for="(item, i) in pedidoFrete.itens" :key="i" class="frete-linha">
                    <span>{{ item.quantidade }}× {{ item.titulo }}</span>
                    <strong>{{ brl(item.quantidade * item.valor_unitario) }}</strong>
                </div>
                <div class="frete-linha pedido-frete-total">
                    <span>Total do pedido</span>
                    <strong>{{ brl(pedidoFrete.total) }}</strong>
                </div>
            </div>
            <div class="pedido-frete-frete">
                <div v-if="pedidoFrete.frete_recebido > 0" class="frete-linha">
                    <span>Frete recebido</span>
                    <strong class="val-earn">+{{ brl(pedidoFrete.frete_recebido) }}</strong>
                </div>
                <div v-if="pedidoFrete.frete_pago != null" class="frete-linha">
                    <span>Pago nos Correios (postagem)</span>
                    <strong class="val-gasto">−{{ brl(pedidoFrete.frete_pago) }}</strong>
                </div>
                <div v-else-if="pedidoFrete.metodo === 'correios'" class="frete-linha">
                    <span>Pago nos Correios (postagem)</span>
                    <em class="frete-extrato-pendente">postagem pendente</em>
                </div>
                <!-- Sem linha "pendente" para o entregador: a ausência de
                     repasse pode significar que o próprio vendedor entregou,
                     não que há pagamento devido. O nome vem do resumo (só
                     existe na lente de grupo) — nome público, nunca a
                     chave Pix do repasse. -->
                <div v-if="pedidoFrete.frete_pago_entregador != null" class="frete-linha">
                    <span>
                        Pago ao entregador<template v-if="pedidoFrete.entregador">
                            (<a
                                v-if="pedidoFrete.entregador.username_slug"
                                class="frete-entregador-link"
                                :href="`/u/${pedidoFrete.entregador.username_slug}`"
                                @click.prevent="irPerfilEntregador"
                            >{{ pedidoFrete.entregador.nome ?? pedidoFrete.entregador.username_slug }}</a><template v-else>{{ pedidoFrete.entregador.nome }}</template>)
                        </template>
                    </span>
                    <strong class="val-gasto">−{{ brl(pedidoFrete.frete_pago_entregador) }}</strong>
                </div>
                <div class="frete-linha frete-saldo">
                    <span>Saldo do frete deste pedido</span>
                    <strong :class="pedidoFreteSaldo < 0 ? 'val-gasto' : 'val-earn'">{{ brl(pedidoFreteSaldo) }}</strong>
                </div>
            </div>
        </div>
    </n-modal>
</template>

<script setup lang="ts">
import { ref, computed } from 'vue'
import IconeAba from '../IconeAba.vue'
import { useRouter } from 'vue-router'
import { useBackButtonClose } from '../../utils/backButtonClose'
import { brl, fmtDate } from './formatos'
import type { FreteMovimento, FretePedido, ResumoFrete, ResumoTarifaBanco } from './tipos'

const props = defineProps<{
    frete: ResumoFrete | null
    tarifa: ResumoTarifaBanco | null
    /** A tela está na visão "Frete" do grupo: sem movimento, mostra o vazio. */
    soVisaoFrete: boolean
    /** Os cards aparecem (fora da lente de grupo, ou na visão "Frete"). */
    visivel: boolean
    todoOPeriodo: boolean
    noGrupo: boolean
}>()
const router = useRouter()

// Card da tarifa do banco — só quando houve pedido pago pelo banco com tarifa no período.
const tarifaBanco = computed(() => props.tarifa)
const tarifaBancoLiquido = computed(() => Math.round(((tarifaBanco.value?.recebido ?? 0) - (tarifaBanco.value?.tarifa ?? 0)) * 100) / 100)
const mostrarTarifaPedidos = ref(false)
// Card de Frete — só aparece quando houve movimento de frete no período.
const freteResumo = computed(() => props.frete)
const temFrete = computed(() => {
  const f = freteResumo.value
  return !!f && (f.recebido_correios > 0 || f.recebido_local > 0 || f.pago_correios > 0 || (f.pago_entregador ?? 0) > 0)
})
// Saldo do frete (recebido − pago): negativo = o vendedor está cobrando
// menos frete do que paga no balcão / ao entregador. É esse número que torna
// o card acionável.
const freteSaldo = computed(() => {
  const f = freteResumo.value
  if (!f) return 0
  return Math.round((f.recebido_correios + f.recebido_local - f.pago_correios - (f.pago_entregador ?? 0)) * 100) / 100
})
// Extrato do frete — fechado por padrão para manter o card quieto; abre sob
// demanda para o vendedor conferir de quais pedidos o saldo veio.
const mostrarExtrato = ref(false)
const freteExtrato = computed(() => freteResumo.value?.extrato ?? [])
// Extrato agrupado por pedido: o frete recebido e os pagamentos correspondentes
// (postagem, entregador) pareados num bloco só. A ordem dos pedidos segue a do
// extrato (mais recente primeiro); o método do cabeçalho vem do resumo do
// pedido, porque um grupo pode não ter linha de recebido (frete grátis com
// custo de postagem, por exemplo).
interface FreteExtratoPedido { compra_id: string; data: string; metodo: string; movimentos: FreteMovimento[] }
const freteExtratoPedidos = computed<FreteExtratoPedido[]>(() => {
  const grupos: FreteExtratoPedido[] = []
  const porId = new Map<string, FreteExtratoPedido>()
  const pedidos = freteResumo.value?.pedidos ?? []
  for (const m of freteExtrato.value) {
    let g = porId.get(m.compra_id)
    if (!g) {
      const metodo = pedidos.find((p) => p.compra_id === m.compra_id)?.metodo ?? m.metodo
      g = { compra_id: m.compra_id, data: m.data, metodo, movimentos: [] }
      porId.set(m.compra_id, g)
      grupos.push(g)
    }
    g.movimentos.push(m)
  }
  return grupos
})
function movimentoLabel(m: FreteMovimento): string {
  if (m.tipo === 'recebido') return 'recebido'
  return m.metodo === 'entregador' ? 'pago ao entregador' : 'pago na postagem'
}
// Modal do pedido — a visão FINANCEIRA da venda (itens, total, frete), servida
// pelo próprio resumo e portanto já dentro da lente de finanças. A visão
// operacional (endereço, rastreio, WhatsApp) fica em Entregas/Vendas.
const showPedidoFrete = ref(false)
const pedidoFrete = ref<FretePedido | null>(null)
useBackButtonClose(showPedidoFrete)
function abrirPedidoFrete(compraId: string) {
  const p = (freteResumo.value?.pedidos ?? []).find((x) => x.compra_id === compraId)
  if (!p) return
  pedidoFrete.value = p
  showPedidoFrete.value = true
}
const pedidoFreteSaldo = computed(() => {
  const p = pedidoFrete.value
  if (!p) return 0
  return Math.round((p.frete_recebido - (p.frete_pago ?? 0) - (p.frete_pago_entregador ?? 0)) * 100) / 100
})
// Perfil público do entregador (/u/:slug) — mesmo idioma do goToVendedor do
// Mercado: sem slug, sem navegação. Fecha o modal ANTES de navegar para o
// useBackButtonClose tirá-lo da pilha — senão o unmount da tela com o modal
// ainda "aberto" daria history.back() em cima da rota nova.
function irPerfilEntregador() {
  const slug = pedidoFrete.value?.entregador?.username_slug
  if (!slug) return
  showPedidoFrete.value = false
  router.push({ name: 'user-profile', params: { slug } })
}
const STATUS_PEDIDO: Record<string, string> = {
  pago: 'Pago', separado: 'Separado', conferido: 'Conferido', entregue: 'Entregue',
}
function statusPedidoLabel(p: FretePedido): string {
  // Correios: "entregue" na máquina de status significa POSTADO.
  if (p.status === 'entregue' && p.metodo === 'correios') return 'Postado'
  return STATUS_PEDIDO[p.status] ?? p.status
}
</script>

<style scoped src="./cartoes.css"></style>
