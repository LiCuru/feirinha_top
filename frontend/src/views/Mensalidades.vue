<template>
  <!--
    Aba de administração Mensalidades (2026-11-23) — a operadora confere os
    comprovantes, define os preços e concede cortesias. Antes isso ficava
    dentro das Finanças do grupo da plataforma; saiu de lá para não misturar a
    cobrança dos clientes com a prestação de contas do grupo.
    Pessoal, como Termos, Segurança e Moderação: só fora da lente de grupo e
    só com a permissão de plataforma mensalidades / gerenciar (a rota barra
    no router.ts; o servidor, no requireGrant das rotas).
    O dinheiro confirmado continua entrando no card "Mensalidades" das
    Finanças do grupo da plataforma — isso é feito no servidor.
  -->
  <div class="mensalidades-page">
    <TituloDaAba titulo="Mensalidades" />
    <div class="mensalidades-conteudo">
      <MensalidadesPlataforma />
      <!-- DIMP (2026-12-18): declaração das vendas à Fazenda; veio no lugar do "CSV fiscal" da Moderação. -->
      <DimpPlataforma />
    </div>
  </div>
</template>

<script setup lang="ts">
import TituloDaAba from '../components/TituloDaAba.vue'
import MensalidadesPlataforma from '../components/MensalidadesPlataforma.vue'
import DimpPlataforma from '../components/DimpPlataforma.vue'
import { useAdminNoCelular } from '../utils/adminNoCelular'

// Leitura confortável no celular (ver utils/adminNoCelular.ts).
useAdminNoCelular()
</script>

<style scoped lang="sass">
.mensalidades-page
  // Mesmo respiro que Moderação e Mercado usam para livrar a faixa do TopMenu.
  padding-top: 1.25rem
  padding-bottom: 20px
  display: flex
  flex-direction: column
  align-items: center
  width: 100%

.mensalidades-conteudo
  width: 100%
  max-width: 720px
  padding: 0 12px
  box-sizing: border-box
</style>
