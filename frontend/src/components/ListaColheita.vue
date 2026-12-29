<template>
  <!--
    "Para colher e separar" (2026-11-17) — topo de Minhas Vendas / Nossas
    Vendas. Soma os itens dos pedidos PAGOS e ainda não separados, para a
    produtora saber quanto colher e levar sem abrir pedido por pedido. Sob a
    lente do grupo (`agrupar`), um dropdown escolhe a produtora — ou "Todo
    o grupo", a soma de todas (o que chega para montar as cestas). Pedido
    com comprovante enviado mas sem baixa fica numa lista à parte, apagada —
    é planejamento, não colheita.
    Sem nada para colher nem aguardando, o bloco não aparece.
    Regras e soma: utils/listaColheita.ts.
  -->
  <details v-if="temAlgo" class="colheita" data-test="lista-colheita">
    <summary>
      <span class="colheita-titulo">Para colher e separar</span>
      <span class="colheita-sub" data-test="colheita-resumo">
        <template v-if="lista.pedidos > 0">
          {{ lista.pedidos }} {{ lista.pedidos === 1 ? 'pedido pago esperando' : 'pedidos pagos esperando' }} separação
        </template>
        <template v-else>Nenhum pedido pago esperando separação</template>
      </span>
      <span v-if="lista.pedidosAguardando" class="colheita-pendente">
        {{ lista.pedidosAguardando }} {{ lista.pedidosAguardando === 1 ? 'aguarda' : 'aguardam' }} confirmação do pagamento
      </span>
    </summary>

    <!-- Lente do grupo: um dropdown escolhe a produtora (ou o grupo todo) e
         a lista mostra só o que ela tem para colher. Abre em quem está
         olhando, quando ela tem itens; senão, no grupo todo. -->
    <div v-if="agrupar" class="colheita-escolha">
      <label class="colheita-escolha-label" for="colheita-produtora">Produtora</label>
      <n-select
        :value="selecionada"
        :options="opcoes"
        :consistent-menu-width="true"
        :input-props="{ id: 'colheita-produtora' }"
        size="small"
        class="colheita-escolha-select"
        data-test="colheita-produtora"
        @update:value="(v: string) => escolha = v"
      />
    </div>

    <div v-if="linhasVisiveis.length" class="colheita-grupo" data-test="colheita-linhas">
      <div v-for="l in linhasVisiveis" :key="l.chave" class="colheita-linha" data-test="colheita-linha">
        <!-- O nome abre o card do produto (a página do anúncio). -->
        <a
          v-if="l.postId"
          class="colheita-link"
          role="link"
          tabindex="0"
          title="Ver o card deste produto"
          data-test="colheita-link"
          @click="abrir(l.postId)"
          @keydown.enter.prevent="abrir(l.postId)"
        >{{ nomeDaLinha(l) }}</a>
        <span v-else>{{ nomeDaLinha(l) }}</span>
        <span>{{ quantidadeDaLinha(l) }}</span>
      </div>
    </div>
    <div v-else-if="agrupar" class="colheita-grupo colheita-vazio" data-test="colheita-vazio">
      Nada pago para colher agora.
    </div>
    <div v-if="aguardandoVisiveis.length" class="colheita-grupo">
      <div class="colheita-aguardando-titulo">Aguardando baixa do pagamento — ainda não colher</div>
      <div v-for="l in aguardandoVisiveis" :key="'ag-' + l.chave" class="colheita-linha colheita-linha--aguardando" data-test="colheita-aguardando">
        <a
          v-if="l.postId"
          class="colheita-link"
          role="link"
          tabindex="0"
          title="Ver o card deste produto"
          data-test="colheita-link"
          @click="abrir(l.postId)"
          @keydown.enter.prevent="abrir(l.postId)"
        >{{ nomeDaLinha(l) }}</a>
        <span v-else>{{ nomeDaLinha(l) }}</span>
        <span>{{ quantidadeDaLinha(l) }}</span>
      </div>
    </div>

    <div class="colheita-nota">
      Ao marcar um pedido como <strong>Separado</strong>, os itens dele saem desta lista.
    </div>
  </details>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { NSelect } from 'naive-ui'
import { montarListaColheita, nomeDaLinha, quantidadeDaLinha, type ColheitaVenda } from '../utils/listaColheita'

const props = defineProps<{
  /** As vendas já carregadas pela tela (todas, não o recorte dos filtros). */
  vendas: ColheitaVenda[]
  /** Lente do grupo: dropdown de produtora (ou o grupo todo). */
  agrupar?: boolean
  /** Id de quem está olhando — é a opção que abre escolhida, com "(você)". */
  meuId?: string | null
}>()
const emit = defineEmits<{
  /**
   * Tocaram no nome de um produto: a tela abre o card dele. `separar` diz
   * quanto desse anúncio está pago e esperando separação (2026-12-26), para
   * a página do produto mostrar numa etiqueta; vazio se nada dele está pago.
   */
  (e: 'ver-produto', postId: string, separar: string): void
}>()

/** Opção "Todo o grupo": a soma de todas as produtoras (o que chega para as cestas). */
const TODO_O_GRUPO = '__todo_o_grupo__'

const lista = computed(() => montarListaColheita(props.vendas, props.meuId ?? null))
const temAlgo = computed(() => lista.value.total.length > 0 || lista.value.totalAguardando.length > 0)

const opcoes = computed(() => [
  { label: 'Todo o grupo', value: TODO_O_GRUPO },
  ...lista.value.grupos.map((g) => ({ label: g.meu ? `${g.nome} (você)` : g.nome, value: g.chave })),
])
// O que a pessoa escolheu no dropdown; null = ainda não escolheu.
const escolha = ref<string | null>(null)
// Escolha que vale: a da pessoa enquanto existir na lista (a produtora some
// quando o último pedido dela é separado); senão quem está olhando, se tem
// itens; senão o grupo todo.
const selecionada = computed(() => {
  if (escolha.value && opcoes.value.some((o) => o.value === escolha.value)) return escolha.value
  return lista.value.grupos.find((g) => g.meu)?.chave ?? TODO_O_GRUPO
})
const grupoEscolhido = computed(() =>
  props.agrupar && selecionada.value !== TODO_O_GRUPO
    ? lista.value.grupos.find((g) => g.chave === selecionada.value) ?? null
    : null,
)
const linhasVisiveis = computed(() => grupoEscolhido.value ? grupoEscolhido.value.linhas : lista.value.total)
const aguardandoVisiveis = computed(() => grupoEscolhido.value ? grupoEscolhido.value.aguardando : lista.value.totalAguardando)

/**
 * Quanto separar do anúncio, por extenso, somando as variantes dele que estão
 * na lista de pagos que a pessoa está vendo: "3 maço", ou, com mais de uma
 * variante, "2 × 0,2 kg (0,4 kg) · 1 kg (Pacote grande)".
 */
function separarDoAnuncio(postId: string): string {
  const doAnuncio = linhasVisiveis.value.filter((l) => l.postId === postId)
  return doAnuncio
    .map((l) => doAnuncio.length > 1 && l.rotulo ? `${quantidadeDaLinha(l)} (${l.rotulo})` : quantidadeDaLinha(l))
    .join(' · ')
}
function abrir(postId: string) {
  emit('ver-produto', postId, separarDoAnuncio(postId))
}
</script>

<style scoped lang="sass">
.colheita
  margin: 0 0 10px
  padding: 0 12px
  border: 1px solid rgba(128, 128, 128, 0.3)
  border-radius: 10px
  color: #fff
  text-align: left

  background: color-mix(in srgb, var(--janela-destaque) 5%, transparent)
  summary
    display: grid
    grid-template-columns: 1fr auto
    align-items: center
    gap: 2px 8px
    cursor: pointer
    padding: 10px 0
    &::-webkit-details-marker
      display: none
    &::after
      content: ''
      grid-area: 1 / 2 / 3 / 3
      width: 9px
      height: 9px
      margin-right: 5px
      border: solid var(--janela-destaque)
      border-width: 0 2px 2px 0
      transform: rotate(45deg)
  &[open]
    padding-bottom: 10px
    summary::after
      transform: rotate(225deg)

.colheita-titulo
  color: var(--janela-destaque)
  font-size: .94rem
  font-weight: 700

.colheita-pendente
  grid-column: 1
  font-size: .8rem
  color: #ffda9f

.colheita-sub
  font-size: 0.82rem
  opacity: 0.8

.colheita-grupo
  padding: 8px 0
  border-top: 1px dashed rgba(128, 128, 128, 0.3)

.colheita-escolha
  display: flex
  align-items: center
  gap: 10px
  margin-bottom: 8px

.colheita-escolha-label
  flex: 0 0 auto
  font-size: 0.85rem
  font-weight: 600

.colheita-escolha-select
  flex: 1 1 auto
  min-width: 0

.colheita-vazio
  font-size: 0.85rem
  opacity: 0.65

.colheita-linha
  display: flex
  justify-content: space-between
  align-items: baseline
  gap: 10px
  padding: 2px 0
  font-size: 0.92rem
  // Nome do produto encolhe e quebra; a quantidade nunca quebra.
  > :first-child
    flex: 1 1 auto
    min-width: 0
  > span:last-child
    flex: 0 0 auto
    white-space: nowrap
    text-align: right
    font-weight: 600
    font-variant-numeric: tabular-nums

// Nome do produto que abre o card: azul de link, como todo nome clicável.
.colheita-link
  color: var(--cor-link, #70c0e8)
  cursor: pointer
  text-decoration: none
  overflow-wrap: anywhere
  &:hover, &:focus-visible
    text-decoration: underline

.colheita-aguardando-titulo
  margin-top: 6px
  font-size: 0.76rem
  opacity: 0.65

.colheita-linha--aguardando
  opacity: 0.6
  font-size: 0.85rem
  > span:last-child
    font-weight: 400

.colheita-nota
  border-top: 1px dashed rgba(128, 128, 128, 0.3)
  padding-top: 8px
  font-size: 0.76rem
  opacity: 0.65
</style>
