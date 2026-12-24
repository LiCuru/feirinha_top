<!--
  As abas de quem compra (Feirinha / Compras), no menu do topo.
  Seção da tela do Mercado: a lógica vem do useMercadoCtx().
-->
<template>
  <Teleport to="#topmenu-actions-slot">
    <AbasMenu
      :value="comprarView"
      :abas="abasCompra"
      class="mercado-subtabs"
      @update:value="onComprarViewChange"
      @click.capture="onSubTabClick"
    />
  </Teleport>
</template>

<script setup lang="ts">
import AbasMenu, { abasCompra } from '../../components/AbasMenu.vue'
import { useMercadoCtx } from './useMercado'

const { comprarView, onComprarViewChange, onSubTabClick } = useMercadoCtx()
</script>
