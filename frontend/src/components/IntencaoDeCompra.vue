<script setup lang="ts">
/**
 * Sem tela própria: assim que a pessoa está autenticada, põe no carrinho o
 * anúncio que ela tocou antes de entrar (utils/intencaoDeCompra.ts) e abre o
 * carrinho. Tenta de novo a cada troca de tela enquanto a intenção existir —
 * a conta nova pode passar pelos Termos antes de o carrinho responder.
 */
import { watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useMessage } from 'naive-ui'
import { useAuthStore } from '../stores/AuthStore'
import { useCartStore } from '../stores/CartStore'
import { consumirIntencaoDeCompra, lerIntencaoDeCompra } from '../utils/intencaoDeCompra'

const route = useRoute()
const router = useRouter()
const message = useMessage()
const authStore = useAuthStore()
const cartStore = useCartStore()

let ocupado = false

async function tentar() {
  if (ocupado || !authStore.isAuthenticated) return
  // Telas de entrada (login, redefinição) e de Termos: ainda não é hora.
  if (route.meta.requiresGuest || route.name === 'termos' || route.name === 'conta-em-exclusao') return
  if (!lerIntencaoDeCompra()) return
  ocupado = true
  try {
    const r = await consumirIntencaoDeCompra(cartStore)
    if (r.estado === 'adicionado') {
      message.success(r.jaEstava
        ? `"${r.titulo ?? 'O produto'}" já estava no seu carrinho`
        : `"${r.titulo ?? 'O produto'}" foi para o seu carrinho`)
      // Mesmo gesto do ícone do carrinho: marca a intenção e vai ao Mercado.
      cartStore.showModal = true
      if (route.name !== 'mercado') void router.push({ name: 'mercado' })
    } else if (r.estado === 'desistiu') {
      message.warning(`Não deu para pôr "${r.titulo ?? 'o produto'}" no carrinho: ${r.motivo}.`, { duration: 8000 })
    }
  } finally { ocupado = false }
}

watch(() => [authStore.isAuthenticated, route.fullPath] as const, () => { void tentar() }, { immediate: true })
</script>

<template><span v-if="false" /></template>
