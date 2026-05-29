<template>
  <!--
    Shopping-cart icon for the top menu — same affordance as the chat +
    notification icons. Clicking opens the cart modal that lives in
    `Mercado.vue`; if the user is on a different route we navigate to
    `/mercado` first so the modal has a host to mount into.
  -->
  <n-badge
    :value="cartStore.cartCount"
    :max="99"
    :show="cartStore.cartCount > 0"
    dot-type="error"
  >
    <n-icon
      :size="20"
      :title="`Carrinho (${cartStore.cartCount} item(ns))`"
      style="vertical-align: middle; cursor: pointer;"
      @click="openCart"
    >
      <svg viewBox="0 0 24 24"><path fill="currentColor" d="M17,18A2,2 0 0,1 19,20A2,2 0 0,1 17,22A2,2 0 0,1 15,20A2,2 0 0,1 17,18M1,2H4.27L5.21,4H20A1,1 0 0,1 21,5C21,5.17 20.95,5.34 20.88,5.5L17.3,11.97C16.96,12.58 16.3,13 15.55,13H8.1L7.2,14.63L7.17,14.75A0.25,0.25 0 0,0 7.42,15H19V17H7C5.9,17 5,16.1 5,15C5,14.65 5.09,14.32 5.24,14.04L6.6,11.59L3,4H1V2M7,18A2,2 0 0,1 9,20A2,2 0 0,1 7,22A2,2 0 0,1 5,20A2,2 0 0,1 7,18Z"/></svg>
    </n-icon>
  </n-badge>
</template>

<script setup lang="ts">
import { useRoute, useRouter } from 'vue-router'
import { useCartStore } from '../stores/CartStore'

const route = useRoute()
const router = useRouter()
const cartStore = useCartStore()

async function openCart() {
  if (route.name !== 'mercado') {
    await router.push({ name: 'mercado' })
  }
  cartStore.showModal = true
}
</script>
