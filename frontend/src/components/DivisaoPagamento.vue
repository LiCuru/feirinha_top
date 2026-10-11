<template>
  <!--
    Divisão do dinheiro de uma compra — transparência do checkout e do
    "Minhas Compras": quanto vai para a plataforma (Feirinha), quanto para o
    grupo, quanto é frete (e por qual método/para quem), a estimativa de
    impostos (informativa — nada é retido) e quanto chega a cada produtor.
    Renderiza a partir de `compra.divisao` (congelada no momento da compra);
    compras antigas sem esse dado simplesmente não mostram o bloco.
    Uma compra de grupo com VÁRIOS produtores lista uma linha por produtor
    (nome + valor), para o comprador saber exatamente para onde vai o dinheiro.
  -->
  <div v-if="divisao" class="divisao">
    <div class="divisao-titulo">{{ titulo ?? 'Para onde vai o seu dinheiro' }}</div>
    <div class="divisao-linha">
      <span>Produtos</span>
      <span>{{ brl(divisao.subtotal_produtos) }}</span>
    </div>
    <div v-if="divisao.frete" class="divisao-linha">
      <span>
        Frete — {{ freteLabel }}
        <span class="divisao-nota">(vai para {{ divisao.frete.para === 'grupo' ? 'o grupo' : 'o produtor' }})</span>
      </span>
      <span>{{ brl(divisao.frete.valor) }}</span>
    </div>
    <div class="divisao-sep" />
    <div class="divisao-linha">
      <span>Feirinha (plataforma){{ pct(divisao.plataforma.pct) }}</span>
      <span>{{ brl(divisao.plataforma.valor) }}</span>
    </div>
    <!-- Frete destacado do valor de quem recebe: a linha principal mostra o
         que é PELOS PRODUTOS; o frete (que também vai para o mesmo bolso)
         aparece como sublinha própria — nada fica embutido num "(inclui o
         frete)". As sublinhas somam com as principais no Total abaixo. -->
    <div v-if="divisao.grupo" class="divisao-linha">
      <span>Grupo<template v-if="divisao.grupo.nome"> — {{ divisao.grupo.nome }}</template>{{ pct(divisao.grupo.pct) }}</span>
      <span>{{ brl(divisao.grupo.valor - freteGrupo) }}</span>
    </div>
    <div v-if="divisao.grupo && freteGrupo > 0" class="divisao-linha divisao-sub">
      <span>+ frete (para o grupo)</span>
      <span>{{ brl(freteGrupo) }}</span>
    </div>
    <!-- Vários produtores (compra de grupo): uma linha por produtor. -->
    <template v-if="produtores.length > 1">
      <div v-for="(p, i) in produtores" :key="p.id ?? i" class="divisao-linha divisao-produtor">
        <span>Produtor<template v-if="p.nome"> — {{ p.nome }}</template></span>
        <span>{{ brl(p.valor) }}</span>
      </div>
    </template>
    <template v-else>
      <div class="divisao-linha divisao-produtor">
        <span>Produtor<template v-if="produtores[0]?.nome"> — {{ produtores[0].nome }}</template></span>
        <span>{{ brl(divisao.produtor.valor - freteProdutor) }}</span>
      </div>
      <div v-if="freteProdutor > 0" class="divisao-linha divisao-sub">
        <span>+ frete (para o produtor)</span>
        <span>{{ brl(freteProdutor) }}</span>
      </div>
    </template>
    <div class="divisao-linha divisao-impostos">
      <span>Impostos<span class="divisao-nota"> (estimativa — nada é retido pela feirinha)</span></span>
      <span>{{ divisao.impostos && divisao.impostos.valor > 0 ? brl(divisao.impostos.valor) : 'isento' }}</span>
    </div>
    <div class="divisao-sep" />
    <div class="divisao-linha divisao-total">
      <span>Total</span>
      <span>{{ brl(divisao.total) }}</span>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'

export interface DivisaoProdutor {
  id: string | null
  nome: string | null
  valor: number
  subtotal: number | null
}

export interface Divisao {
  total: number | null
  subtotal_produtos: number
  plataforma: { valor: number; pct: number | null }
  grupo: { id: string | null; nome?: string | null; valor: number; pct: number | null } | null
  frete: { valor: number; para: 'grupo' | 'produtor'; metodo: string | null; servico: string | null; prazo_dias: number | null } | null
  impostos: { pct: number; valor: number; retido: boolean } | null
  produtor: { valor: number }
  /** Um por produtor — compras de grupo podem ter vários; antigas não trazem. */
  produtores?: DivisaoProdutor[]
}

// `titulo`: o padrão fala com o comprador; Vendas feitas passa o seu.
const props = defineProps<{ divisao: Divisao | null; titulo?: string }>()

const produtores = computed<DivisaoProdutor[]>(() => props.divisao?.produtores ?? [])

// Frete separado do valor "pelos produtos" de quem o recebe — as linhas de
// produtor/grupo mostram só a mercadoria; o frete vira sublinha própria.
const freteProdutor = computed(() =>
  props.divisao?.frete?.para === 'produtor' ? props.divisao.frete.valor : 0,
)
const freteGrupo = computed(() =>
  props.divisao?.frete?.para === 'grupo' ? props.divisao.frete.valor : 0,
)

const freteLabel = computed(() => {
  const f = props.divisao?.frete
  if (!f) return ''
  if (f.metodo === 'retirada') return 'retirada no local (sem frete)'
  if (f.metodo === 'correios') {
    const servico = f.servico && f.servico !== 'estimado' ? f.servico : 'Correios'
    const est = f.servico === 'estimado' ? ' (estimado)' : ''
    const prazo = f.prazo_dias ? `, ${f.prazo_dias} dia(s)` : ''
    return `${servico}${est}${prazo}`
  }
  return 'entrega do vendedor'
})

function brl(v: number | null | undefined): string {
  return (v ?? 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
}
function pct(p: number | null | undefined): string {
  return p != null && p > 0 ? ` (${p}%)` : ''
}
</script>

<style scoped lang="sass">
.divisao
  margin: 8px 0
  padding: 8px 6px
  border: 1px solid rgba(128, 128, 128, 0.25)
  border-radius: 8px
  font-size: 0.82rem
  // Branco explícito: dentro do batch-card de "Minhas Compras" o bloco não
  // herda o texto claro do tema e ficava ilegível no fundo escuro.
  color: #fff

.divisao-titulo
  font-weight: 700
  margin-bottom: 6px
  font-size: 0.8rem
  opacity: 0.85

.divisao-linha
  display: flex
  justify-content: space-between
  align-items: baseline
  gap: 8px
  padding: 1px 0
  // Rótulo encolhe e quebra; o valor (até "R$ 999,99" e além) nunca quebra.
  > span:first-child
    flex: 1 1 auto
    min-width: 0
  > span:last-child
    flex: 0 0 auto
    white-space: nowrap
    text-align: right
    font-variant-numeric: tabular-nums

.divisao-nota
  opacity: 0.6
  font-size: 0.72rem

.divisao-sep
  border-top: 1px dashed rgba(128, 128, 128, 0.3)
  margin: 4px 0

.divisao-produtor
  font-weight: 600

.divisao-sub
  padding-left: 14px
  opacity: 0.8

.divisao-impostos
  opacity: 0.75

.divisao-total
  font-weight: 700
</style>
