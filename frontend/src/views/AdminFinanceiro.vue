<template>
  <!--
    Admin financeiro — caixa da plataforma. Rota gated por requiresFinanceiro
    (grant financeiro/gerenciar); o backend revalida em /auth/financeiro/*.
    D40 (2026-08-23): a feirinha NÃO retém comissão por venda — a receita é a
    MENSALIDADE de quem vende (AdminAssinaturas). O que entra por venda vai
    direto, via Pix, ao produtor ou ao grupo (que rateia internamente pelos
    repasses em lote); a plataforma não intermedeia o dinheiro das vendas
    (2026-10-12: a integração com PSP e a fila de repasses da plataforma
    saíram). Esta tela registra mensalidades e, desde 2026-10-22, liga a
    CONTA DA PLATAFORMA: a cobrança de cada mensalidade nasce nela e é
    confirmada pelo provedor (hoje o Mercado Pago). É a única conta com API
    do sistema desde D73 (2026-10-26): os pedidos são Pix manual.
  -->
  <div class="financeiro-page">
    <Teleport to="#topmenu-actions-slot">
      <div class="financeiro-titulo-slot">
        <span class="financeiro-titulo-text">Financeiro</span>
      </div>
    </Teleport>

    <div class="container">
      <n-card size="small" class="fin-card fin-modelo">
        <h3 class="fin-subtitulo">Como a plataforma se sustenta</h3>
        <p class="fin-explicacao">
          A feirinha <strong>não cobra comissão sobre as vendas</strong> e
          <strong>não intermedeia o dinheiro</strong>: o comprador paga por Pix
          direto na chave de quem vende. Quem vende paga uma
          <strong>mensalidade</strong>: uma cobrança Pix criada na conta da
          plataforma e <strong>confirmada pelo provedor</strong>, sem comprovante
          nem conferência de extrato. Numa venda com marca de grupo, o grupo recebe e reparte com
          os produtores pelos repasses em lote, na tela do próprio grupo.
        </p>
      </n-card>

      <!-- ══════════════ CONTA DA PLATAFORMA (2026-10-22) ══════════════ -->
      <n-card size="small" class="fin-card">
        <h3 class="fin-subtitulo">Conta do banco da plataforma</h3>
        <p class="fin-explicacao">
          É nesta conta que cada mensalidade é cobrada: uma conta no Mercado
          Pago com uma aplicação criada por você, no computador.
          Com a conta ativa, a caixa "Assinatura" de cada pessoa e grupo
          passa a oferecer "Gerar cobrança Pix"; sem ela, avisa que o
          pagamento está indisponível.
        </p>
        <ContaBancariaPix :can-manage="true" />
      </n-card>

      <!-- ══════════════ ASSINATURAS (D35/D40) ══════════════ -->
      <AdminAssinaturas />

    </div>
  </div>
</template>

<script setup lang="ts">
import AdminAssinaturas from '../components/AdminAssinaturas.vue'
import ContaBancariaPix from '../components/ContaBancariaPix.vue'
</script>

<style scoped lang="sass">
$tablet: 640px
$desktop: 1024px

.financeiro-titulo-slot
  display: flex
  align-items: center
  height: 100%

.financeiro-titulo-text
  font-weight: 800
  font-size: 1.05rem

.fin-card
  margin-top: 1rem

.fin-subtitulo
  margin: 0 0 6px
  display: flex
  align-items: center
  gap: 6px

.fin-explicacao
  font-size: 0.88rem
  opacity: 0.8
  margin: 0 0 12px

@media (max-width: $tablet)
  .container
    width: 100vw

@media (min-width: $tablet)
  .container
    width: 90vw
    margin: auto

@media (min-width: $desktop)
  .container
    width: 50vw
    margin: auto
</style>
