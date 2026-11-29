<script setup lang="ts">
/**
 * Carrinho de quem ainda não entrou (utils/carrinhoVisitante.ts), em duas partes:
 *
 *  · deslogada — a PRÉVIA: um modal com o que a visitante já escolheu nas
 *    vitrines públicas. Dá para conferir, mudar quantidade, tirar e voltar a
 *    escolher. Não fecha pedido: endereço, frete e Pix são do carrinho de
 *    verdade, depois de entrar.
 *  · logada — assim que há sessão, passa as linhas da prévia ao carrinho de
 *    verdade e o abre. Tenta de novo a cada troca de tela enquanto houver
 *    linhas guardadas — a conta nova pode passar pelos Termos antes de o
 *    carrinho responder.
 */
import { watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useMessage, darkTheme } from 'naive-ui'
import { useAuthStore } from '../stores/AuthStore'
import { useCartStore, type CartItem } from '../stores/CartStore'
import { consumirCarrinhoVisitante, lerCarrinhoVisitante } from '../utils/carrinhoVisitante'
import { useBackButtonClose } from '../utils/backButtonClose'
import StepperCarrinho from './StepperCarrinho.vue'
import IconeAba from './IconeAba.vue'
import { storeToRefs } from 'pinia'

const route = useRoute()
const router = useRouter()
const message = useMessage()
const authStore = useAuthStore()
const cartStore = useCartStore()
const { showPrevia } = storeToRefs(cartStore)
useBackButtonClose(showPrevia)

function formatBRL(v: number | null | undefined): string {
  return v == null ? '—' : v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
}
function embalagem(i: CartItem): string {
  const v = i.variante
  return v.rotulo ?? (v.quantidade_por_unidade != null ? `${v.quantidade_por_unidade} ${v.unidade ?? ''}`.trim() : v.unidade ?? '')
}
function quemVende(i: CartItem): string | null {
  return i.produto.grupo_vendedor?.nome ?? i.produto.vendedor?.nome ?? null
}
function mudar(i: CartItem, v: number | null) { void cartStore.setQuantity(i.produto, i.variante, v) }
function tirar(i: CartItem) { void cartStore.removeByVariantId(i.variante.id) }
function entrar() {
  showPrevia.value = false
  void router.push({ name: 'login', query: { tab: 'entrar' } })
}

let ocupado = false
async function passarParaACompra() {
  if (ocupado || !authStore.isAuthenticated) return
  // Telas de entrada (login, redefinição) e de Termos: ainda não é hora.
  if (route.meta.requiresGuest || route.name === 'termos' || route.name === 'conta-em-exclusao') return
  if (lerCarrinhoVisitante().length === 0) return
  ocupado = true
  try {
    const r = await consumirCarrinhoVisitante(cartStore)
    if (r.adicionados.length === 1) message.success(`"${r.adicionados[0]}" foi para o seu carrinho`)
    else if (r.adicionados.length > 1) message.success(`${r.adicionados.length} produtos foram para o seu carrinho`)
    for (const x of r.recusados) {
      message.warning(`Não deu para pôr "${x.titulo}" no carrinho: ${x.motivo}.`, { duration: 8000 })
    }
    if (r.adicionados.length > 0) {
      // Mesmo gesto do ícone do carrinho: marca a intenção e vai ao Mercado.
      cartStore.showModal = true
      if (route.name !== 'mercado') void router.push({ name: 'mercado' })
    }
  } finally { ocupado = false }
}

watch(() => [authStore.isAuthenticated, route.fullPath] as const, () => {
  if (authStore.isAuthenticated) showPrevia.value = false
  void passarParaACompra()
}, { immediate: true })
</script>

<template>
  <n-config-provider v-if="!authStore.isAuthenticated" :theme="darkTheme">
    <n-modal v-model:show="showPrevia" preset="card" class="previa-carrinho" style="width: 94vw; max-width: 480px;" data-test="previa-carrinho">
      <template #header>
        <span class="previa-titulo"><IconeAba nome="carrinho" /> Carrinho</span>
      </template>

      <n-empty v-if="cartStore.items.length === 0" description="Carrinho vazio — escolha produtos na Feirinha" />
      <template v-else>
        <div v-for="i in cartStore.items" :key="i.variante.id" class="previa-linha" data-test="previa-linha">
          <div class="previa-linha-topo">
            <div class="previa-linha-nome">
              <strong>{{ i.produto.titulo ?? 'Item' }}</strong>
              <span class="muted">
                {{ embalagem(i) }} · {{ formatBRL(i.variante.preco) }}<template v-if="quemVende(i)"> · {{ quemVende(i) }}</template>
              </span>
            </div>
            <n-button size="tiny" type="error" quaternary data-test="previa-tirar" @click="tirar(i)">Tirar</n-button>
          </div>
          <StepperCarrinho :value="i.quantidade" :max="Math.max(i.quantidade, i.variante.disponivel)" @update:value="(v) => mudar(i, v)" />
          <div class="previa-subtotal">{{ formatBRL((i.variante.preco ?? 0) * i.quantidade) }}</div>
        </div>

        <div class="previa-total" data-test="previa-total">
          <span>Produtos</span>
          <strong>{{ formatBRL(cartStore.cartTotal) }}</strong>
        </div>
        <p class="muted previa-nota">
          Esta é uma prévia guardada neste aparelho: nada está reservado ainda. Frete, entrega e
          pagamento por Pix aparecem depois que você entra — e os produtos vão juntos para o seu carrinho.
        </p>
      </template>

      <template #footer>
        <div class="previa-acoes">
          <n-button ghost @click="showPrevia = false">Continuar escolhendo</n-button>
          <n-button v-if="cartStore.items.length > 0" type="info" ghost class="previa-entrar" data-test="previa-entrar" @click="entrar">
            Entrar para concluir a compra
          </n-button>
        </div>
      </template>
    </n-modal>
  </n-config-provider>
</template>

<style scoped lang="sass">
.previa-titulo
  display: inline-flex
  align-items: center
  gap: 0.45em
  .icone-aba
    font-size: 1.25em

.muted
  color: rgba(255, 255, 255, 0.55)
  font-size: 0.82rem

.previa-linha
  padding: 10px 0
  border-bottom: 1px solid rgba(255, 255, 255, 0.1)

.previa-linha-topo
  display: flex
  align-items: flex-start
  justify-content: space-between
  gap: 8px
  margin-bottom: 8px

.previa-linha-nome
  display: flex
  flex-direction: column
  min-width: 0

.previa-subtotal
  text-align: right
  margin-top: 6px
  font-weight: 600

.previa-total
  display: flex
  justify-content: space-between
  padding: 12px 0 4px
  font-size: 1.05rem

.previa-nota
  margin: 6px 0 0

.previa-acoes
  display: flex
  flex-wrap: wrap
  justify-content: flex-end
  gap: 8px

.previa-entrar
  background-color: rgb(24, 24, 28)
</style>
