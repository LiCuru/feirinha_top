<template>
  <div class="resumo-entrega">
    <span v-if="grupoContexto?.nome">Grupo · {{ grupoContexto.nome }}</span>
    <strong>Pedido de {{ nomeUser(comprador) }}</strong>
    <div class="dados-entrega"><slot /></div>
  </div>
</template>

<script setup lang="ts">
import { grupoContexto } from '../../stores/GrupoContexto'
import type { UserRef } from './tipos'
import { nomeUser } from './useMercadoBase'

defineProps<{ comprador: UserRef | null }>()
</script>

<style scoped lang="sass">
.resumo-entrega
  display: grid
  gap: 4px
  overflow-wrap: anywhere
  font-size: 1rem
  line-height: 1.4
  > span, .dados-entrega
    font-size: .88rem
    color: #c3cbd3

.dados-entrega
  display: flex
  justify-content: space-between
  flex-wrap: wrap
  gap: 4px 12px
</style>
