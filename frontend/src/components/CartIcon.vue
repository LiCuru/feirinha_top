<template>
  <!--
    Shopping-cart icon for the top menu — same affordance as the chat +
    notification icons. Clicking opens the cart modal that lives in
    `Mercado.vue`; if the user is on a different route we navigate to
    `/mercado` first so the modal has a host to mount into.

    The whole thing is wrapped in a button rather than hanging the click on
    the 20px `n-icon`: on a phone that glyph is a smaller target than a
    fingertip, and the red count badge is painted *over* its top-right corner
    inside the badge root — so taps landing on the badge (or a few pixels off
    the glyph) hit nothing and the cart appeared not to open.
    `.topmenu-icon-hit` (style.css) grows the target and makes the bubble
    click-through; the chat + notification icons wear the same class.
  -->
  <button
    type="button"
    class="topmenu-icon-hit"
    :title="`Carrinho (${cartStore.cartCount} item(ns))`"
    :aria-label="`Carrinho, ${cartStore.cartCount} item(ns)`"
    @click="openCart"
  >
    <n-badge
      :value="cartStore.cartCount"
      :max="99"
      :show="cartStore.cartCount > 0"
      dot-type="error"
    >
      <n-icon :size="20" style="vertical-align: middle;">
        <svg viewBox="0 0 24 24"><path fill="currentColor" d="M17,18A2,2 0 0,1 19,20A2,2 0 0,1 17,22A2,2 0 0,1 15,20A2,2 0 0,1 17,18M1,2H4.27L5.21,4H20A1,1 0 0,1 21,5C21,5.17 20.95,5.34 20.88,5.5L17.3,11.97C16.96,12.58 16.3,13 15.55,13H8.1L7.2,14.63L7.17,14.75A0.25,0.25 0 0,0 7.42,15H19V17H7C5.9,17 5,16.1 5,15C5,14.65 5.09,14.32 5.24,14.04L6.6,11.59L3,4H1V2M7,18A2,2 0 0,1 9,20A2,2 0 0,1 7,22A2,2 0 0,1 5,20A2,2 0 0,1 7,18Z"/></svg>
      </n-icon>
    </n-badge>
  </button>
</template>

<script setup lang="ts">
import { useRoute, useRouter } from 'vue-router'
import { useCartStore } from '../stores/CartStore'

const route = useRoute()
const router = useRouter()
const cartStore = useCartStore()

async function openCart() {
  // Record the open intent synchronously, *before* any await. Previously the
  // flag was set only after `await router.push(...)` resolved; if navigation was
  // delayed or returned a navigation-failure the flag was never set, so the tap
  // appeared to do nothing and the user had to tap repeatedly. Setting it first
  // means the cart modal opens as soon as Mercado is mounted (its
  // useBackButtonClose watch is `immediate`, so the back-button entry is still
  // registered even though the value is already true at mount).
  cartStore.showModal = true
  if (route.name !== 'mercado') {
    await router.push({ name: 'mercado' })
  }
}
</script>
