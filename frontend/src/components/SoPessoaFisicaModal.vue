<script setup lang="ts">
// "Só a pessoa física pode comprar" (2026-11-28): atuando como grupo, com a
// compra em nome do grupo desligada, o toque no "+" de qualquer tela não põe
// no carrinho — o CartStore recusa e abre este modal (um só, no App.vue), no
// lugar de um aviso que some sozinho. Daqui a pessoa sai do grupo num toque.
import { computed } from 'vue'
import { useCartStore } from '../stores/CartStore'
import { grupoContexto, setGrupoContexto } from '../stores/GrupoContexto'
import { useBackButtonClose } from '../utils/backButtonClose'

const cartStore = useCartStore()
const aberto = computed({
  get: () => cartStore.avisoSoPessoaFisica,
  set: (v: boolean) => { cartStore.avisoSoPessoaFisica = v },
})
useBackButtonClose(aberto)

function sairDoGrupo() {
  aberto.value = false
  setGrupoContexto(null)
}
</script>

<template>
  <n-modal
    v-model:show="aberto"
    preset="card"
    title="Só a pessoa física pode comprar"
    style="width: 92vw; max-width: 400px;"
    data-test="so-pessoa-fisica-modal"
  >
    <p style="margin: 0; line-height: 1.5;">
      Você está atuando como <strong>{{ grupoContexto?.nome ?? 'um grupo' }}</strong>, e um grupo
      não compra nem põe no carrinho. Saia do grupo para comprar no seu nome.
    </p>
    <n-space justify="end" style="margin-top: 16px;">
      <n-button data-test="so-pessoa-fisica-fechar" @click="aberto = false">Agora não</n-button>
      <n-button type="info" ghost data-test="so-pessoa-fisica-sair" @click="sairDoGrupo">Sair do grupo</n-button>
    </n-space>
  </n-modal>
</template>
