<template>
  <!--
    Glifo de uma aba do top menu (abas principais e sub-abas teleportadas para
    #topmenu-actions-slot), para reaparecer em outros lugares — hoje, antes do
    texto do TituloSticky. Os paths são os MESMOS que TopMenu.vue, Mercado.vue,
    MinhasPlantas.vue e AtualizarPerfil.vue desenham nas abas; ao mudar um
    glifo lá, mude aqui. Tamanho segue o font-size (1em) e a cor, currentColor.
  -->
  <span class="icone-aba" :class="`icone-aba-${nome}`" aria-hidden="true">
    <span v-if="nome === 'plantas'" class="icone-aba-mascara" style="--icone-aba-svg: url('/planta_solo.svg')" />
    <span v-else-if="nome === 'especie'" class="icone-aba-mascara" style="--icone-aba-svg: url('/planta_especie.svg')" />
    <!-- Finanças do grupo / Minhas finanças: o glifo de pessoas (ou de uma
         pessoa) em cima à esquerda e um cifrão menor embaixo à direita, no
         mesmo viewBox. Reaparecem nas sub-abas de MinhasPlantas e no
         TituloSticky de GastosResumo. -->
    <svg v-else-if="nome === 'financas-grupo'" viewBox="0 0 24 24">
      <path fill="currentColor" transform="translate(-0.7 -0.5) scale(0.7)" :d="PATHS.grupos" />
      <path fill="currentColor" transform="translate(10.5 8.5) scale(0.6)" :d="CIFRAO" />
    </svg>
    <svg v-else-if="nome === 'financas-minhas'" viewBox="0 0 24 24">
      <path fill="currentColor" transform="translate(-1 1) scale(0.72)" :d="PATHS.perfil" />
      <path fill="currentColor" transform="translate(9 8) scale(0.6)" :d="CIFRAO" />
    </svg>
    <svg v-else-if="nome === 'zarc'" viewBox="0 0 15 15" fill="none">
      <path d="M7.5 15V7M7.5 7.5V10.5M7.5 7.5C7.5 5.29086 5.70914 3.5 3.5 3.5H0.5V6.5C0.5 8.70914 2.29086 10.5 4.5 10.5H7.5M7.5 7.5H10.5C12.7091 7.5 14.5 5.70914 14.5 3.5V0.5H11.5C9.29086 0.5 7.5 2.29086 7.5 4.5V7.5ZM7.5 7.5L11.5 3.5M7.5 10.5L3.5 6.5" stroke="currentColor" />
    </svg>
    <svg v-else viewBox="0 0 24 24">
      <path fill="currentColor" :fill-rule="nome === 'mercado' ? 'evenodd' : undefined" :d="PATHS[nome]" />
    </svg>
  </span>
</template>

<script setup lang="ts">
/** Nomes das abas cujo glifo este componente conhece. */
export type NomeIconeAba =
  | 'perfil' | 'grupos' | 'plantas' | 'financas-grupo' | 'financas-minhas' | 'repasses' | 'especie' | 'zarc'
  | 'mercado' | 'compras' | 'aprovar' | 'entregas' | 'historico' | 'carrinho'

defineProps<{ nome: NomeIconeAba }>()

// Cifrão (viewBox 0 0 24 24) — parte dos glifos compostos de finanças:
// `financas-grupo` (cifrão + grupo) e `financas-minhas` (cifrão + pessoa),
// sub-abas de MinhasPlantas desde 2026-10-13 (antes, um cifrão só).
const CIFRAO = 'M11.8 10.9c-2.27-.59-3-1.2-3-2.15 0-1.09 1.01-1.85 2.7-1.85 1.78 0 2.44.85 2.5 2.1h2.21c-.07-1.72-1.12-3.3-3.21-3.81V3h-3v2.16c-1.94.42-3.5 1.68-3.5 3.61 0 2.31 1.91 3.46 4.7 4.13 2.5.6 3 1.48 3 2.41 0 .69-.49 1.79-2.7 1.79-2.06 0-2.87-.92-2.98-2.1h-2.2c.12 2.19 1.76 3.42 3.68 3.83V21h3v-2.15c1.95-.37 3.5-1.5 3.5-3.55 0-2.84-2.43-3.81-4.7-4.4Z'

// viewBox 0 0 24 24, preenchidos com currentColor.
const PATHS: Partial<Record<NomeIconeAba, string>> = {
  // TopMenu "perfil" (lente pessoal) e sub-aba Perfil.
  perfil: 'M12,4A4,4 0 0,1 16,8A4,4 0 0,1 12,12A4,4 0 0,1 8,8A4,4 0 0,1 12,4M12,14C16.42,14 20,15.79 20,18V20H4V18C4,15.79 7.58,14 12,14Z',
  // TopMenu "perfil" (lente de grupo) e sub-aba Meus grupos.
  grupos: 'M16,13C15.71,13 15.38,13 15.03,13.05C16.19,13.89 17,15 17,16.5V19H23V16.5C23,14.17 18.33,13 16,13M8,13C5.67,13 1,14.17 1,16.5V19H15V16.5C15,14.17 10.33,13 8,13M8,11A3,3 0 0,0 11,8A3,3 0 0,0 8,5A3,3 0 0,0 5,8A3,3 0 0,0 8,11M16,11A3,3 0 0,0 19,8A3,3 0 0,0 16,5A3,3 0 0,0 13,8A3,3 0 0,0 16,11Z',
  // MinhasPlantas sub-aba Repasses do grupo.
  repasses: 'M2 7h13v3l5-4-5-4v3H2v2Zm20 8H9v-3l-5 4 5 4v-3h13v-2Z',
  // TopMenu "mercado", sub-abas Produtos / Meus anúncios (marca do app).
  mercado: 'M12,1A11,11 0 1,0 12,23A11,11 0 1,0 12,1ZM18.6,11.4C18.6,10.73 18.06,10.2 17.4,10.2H13.61L14.18,7.46C14.2,7.4 14.2,7.33 14.2,7.27C14.2,7.02 14.1,6.79 13.94,6.63L13.3,6L9.35,9.95C9.13,10.17 9,10.47 9,10.8V16.8A1.2,1.2 0 0,0 10.2,18H15.6C16.1,18 16.52,17.7 16.7,17.27L18.52,13.04C18.57,12.9 18.6,12.76 18.6,12.6V11.4M5.4,18H7.8V10.8H5.4V18Z',
  // Carrinho do top menu (CartIcon) e cabeçalho do modal do carrinho.
  carrinho: 'M17,18A2,2 0 0,1 19,20A2,2 0 0,1 17,22A2,2 0 0,1 15,20A2,2 0 0,1 17,18M1,2H4.27L5.21,4H20A1,1 0 0,1 21,5C21,5.17 20.95,5.34 20.88,5.5L17.3,11.97C16.96,12.58 16.3,13 15.55,13H8.1L7.2,14.63L7.17,14.75A0.25,0.25 0 0,0 7.42,15H19V17H7C5.9,17 5,16.1 5,15C5,14.65 5.09,14.32 5.24,14.04L6.6,11.59L3,4H1V2M7,18A2,2 0 0,1 9,20A2,2 0 0,1 7,22A2,2 0 0,1 5,20A2,2 0 0,1 7,18Z',
  // Mercado sub-abas Compras / Minhas vendas (dinheiro empilhado).
  compras: 'M5,6H23V18H5V6M14,9A3,3 0 0,1 17,12A3,3 0 0,1 14,15A3,3 0 0,1 11,12A3,3 0 0,1 14,9M9,8A2,2 0 0,1 7,10V14A2,2 0 0,1 9,16H19A2,2 0 0,1 21,14V10A2,2 0 0,1 19,8H9M1,10H3V20H19V22H1V10Z',
  // Mercado sub-aba Aprovar anúncios.
  aprovar: 'M21,7L9,19L3.5,13.5L4.91,12.09L9,16.17L19.59,5.59L21,7Z',
  // Mercado sub-aba Entregas.
  entregas: 'M3,4A2,2 0 0,0 1,6V17H3A3,3 0 0,0 6,20A3,3 0 0,0 9,17H15A3,3 0 0,0 18,20A3,3 0 0,0 21,17H23V12L20,8H17V4M10,6L14,10L10,14V11H4V9H10M17,9.5H19.5L21.47,12H17M6,15.5A1.5,1.5 0 0,1 7.5,17A1.5,1.5 0 0,1 6,18.5A1.5,1.5 0 0,1 4.5,17A1.5,1.5 0 0,1 6,15.5M18,15.5A1.5,1.5 0 0,1 19.5,17A1.5,1.5 0 0,1 18,18.5A1.5,1.5 0 0,1 16.5,17A1.5,1.5 0 0,1 18,15.5Z',
  // Mercado sub-aba Histórico de entregas.
  historico: 'M13.5,8H12V13L16.28,15.54L17,14.33L13.5,12.25V8M13,3A9,9 0 0,0 4,12H1L4.96,16.03L9,12H6A7,7 0 0,1 13,5A7,7 0 0,1 20,12A7,7 0 0,1 13,19C11.07,19 9.32,18.21 8.06,16.94L6.64,18.36C8.27,20 10.5,21 13,21A9,9 0 0,0 22,12A9,9 0 0,0 13,3',
}
</script>

<style scoped lang="sass">
.icone-aba
  display: inline-flex
  align-items: center
  justify-content: center
  width: 1em
  height: 1em
  flex: none
  vertical-align: -0.15em

  svg
    width: 100%
    height: 100%
    display: block

// Mesma técnica de máscara dos ícones de planta no TopMenu/MinhasPlantas: o
// SVG público vira máscara e a cor vem de currentColor.
.icone-aba-mascara
  display: block
  width: 100%
  height: 100%
  background-color: currentColor
  -webkit-mask: var(--icone-aba-svg) no-repeat center / contain
  mask: var(--icone-aba-svg) no-repeat center / contain
</style>
