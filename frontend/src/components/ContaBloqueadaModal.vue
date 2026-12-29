<template>
  <!-- D178 (2026-12-27, pedido dela): depois do bloqueio permanente, diz a quem
       bloqueou que a venda da pessoa também foi revogada e o que isso quer
       dizer. Os números vêm da resposta do servidor (encerrarContaBloqueada). -->
  <n-modal v-model:show="aberto" :mask-closable="false" preset="card" title="Conta bloqueada para sempre" style="width: 92vw; max-width: 520px;">
    <div v-if="venda" class="explicacao" data-test="conta-bloqueada-modal">
      <p><strong>{{ nome }}</strong> saiu de todos os aparelhos e não consegue mais entrar.</p>
      <template v-if="venda.venda_revogada">
        <p><strong>A autorização para vender também foi revogada.</strong> Isso significa que:</p>
        <ul>
          <li>a pessoa não pode mais vender em nome próprio;</li>
          <li>os anúncios dela saíram do ar ({{ venda.anuncios_pausados }});</li>
          <li>as vendas ainda não pagas foram canceladas ({{ venda.vendas_canceladas }}), o estoque voltou e quem comprou foi avisado;</li>
          <li>as vendas já pagas não foram canceladas: quem comprou foi avisado para guardar o comprovante do Pix ({{ venda.compradores_avisados }}).</li>
        </ul>
      </template>
      <p v-else data-test="conta-sem-venda">Esta pessoa não tinha autorização para vender em vigor, então não havia o que revogar.</p>
      <p v-if="venda.compras_canceladas > 0">As compras que ela ainda não tinha pago foram canceladas ({{ venda.compras_canceladas }}).</p>
      <p>Os anúncios de grupos continuam no ar. Para tirá-los, revogue o grupo na Moderação, em Grupos vendedores.</p>
      <p v-if="venda.venda_revogada">Desbloquear a conta não devolve a venda. Para isso, use "Reverter revogação" na Moderação, em Usuários vendedores.</p>
    </div>
    <template #footer>
      <div class="rodape"><n-button type="info" ghost data-test="conta-bloqueada-entendi" @click="aberto = false">Entendi</n-button></div>
    </template>
  </n-modal>
</template>

<script setup lang="ts">
import { NButton, NModal } from 'naive-ui'
import type { VendaEncerrada } from '../stores/SecurityDashboardStore'

const aberto = defineModel<boolean>('show', { required: true })
defineProps<{ nome: string; venda: VendaEncerrada | null }>()
</script>

<style scoped>
.explicacao p { margin: 0 0 10px; }
.explicacao ul { margin: 0 0 10px; padding-left: 20px; }
.explicacao li { margin-bottom: 4px; }
.rodape { display: flex; justify-content: flex-end; }
</style>
