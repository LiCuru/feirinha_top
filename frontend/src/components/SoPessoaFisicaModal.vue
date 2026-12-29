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
    title="Comprar no seu nome?"
    style="width: 92vw; max-width: 400px;"
    data-test="so-pessoa-fisica-modal"
  >
    <p style="margin: 0; line-height: 1.5;">
      Você está usando o perfil de <strong>{{ grupoContexto?.nome ?? 'um grupo' }}</strong>.
      Para comprar, mude para o seu perfil pessoal. Você continua no grupo.
    </p>
    <template #footer>
      <div class="acoes-confirmacao">
        <n-button secondary data-test="so-pessoa-fisica-fechar" @click="aberto = false">Agora não</n-button>
        <n-button type="primary" data-test="so-pessoa-fisica-sair" @click="sairDoGrupo">Usar meu perfil</n-button>
      </div>
    </template>
  </n-modal>
</template>
