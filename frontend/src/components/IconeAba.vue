<template>
  <!-- Ícones do menu e dos títulos. A cor e o tamanho vêm do texto. -->
  <span class="icone-aba" :class="`icone-aba-${nome}`" aria-hidden="true">
    <span v-if="nome === 'plantas'" class="icone-aba-mascara" style="--icone-aba-svg: url('/handmade.png')" />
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
  | 'perfil' | 'grupos' | 'plantas' | 'financas-grupo' | 'financas-minhas' | 'repasses' | 'zarc'
  | 'mercado' | 'compras' | 'aprovar' | 'entregas' | 'historico' | 'carrinho'
  | 'configuracoes' | 'termos' | 'seguranca' | 'moderacao'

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
  termos: 'M14,2H6A2,2 0 0,0 4,4V20A2,2 0 0,0 6,22H18A2,2 0 0,0 20,20V8L14,2M18,20H6V4H13V9H18V20M10,19L12,15H9V10H15V15L13,19H10Z',
  seguranca: 'M12,1L3,5V11C3,16.55 6.84,21.74 12,23C17.16,21.74 21,16.55 21,11V5L12,1M12,7C13.4,7 14.8,8.1 14.8,9.5V11C15.4,11 16,11.6 16,12.3V15.8C16,16.4 15.4,17 14.7,17H9.2C8.6,17 8,16.4 8,15.7V12.2C8,11.6 8.6,11 9.2,11V9.5C9.2,8.1 10.6,7 12,7M12,8.2C11.2,8.2 10.5,8.7 10.5,9.5V11H13.5V9.5C13.5,8.7 12.8,8.2 12,8.2Z',
  moderacao: 'M12,1L9,9L12,8L15,9L12,1M3.5,11L1,21H8L5.5,11H3.5M18.5,11L16,21H23L20.5,11H18.5M11,9V22H13V9H11Z',
  // Sub-aba Configurações (Perfil pessoal e grupo): a engrenagem. Reaparece
  // no TituloSticky "Configurações do perfil" (2026-10-22).
  configuracoes: 'M12,15.5A3.5,3.5 0 0,1 8.5,12A3.5,3.5 0 0,1 12,8.5A3.5,3.5 0 0,1 15.5,12A3.5,3.5 0 0,1 12,15.5M19.43,12.97C19.47,12.65 19.5,12.33 19.5,12C19.5,11.67 19.47,11.34 19.43,11L21.54,9.37C21.73,9.22 21.78,8.95 21.66,8.73L19.66,5.27C19.54,5.05 19.27,4.96 19.05,5.05L16.56,6.05C16.04,5.66 15.5,5.32 14.87,5.07L14.5,2.42C14.46,2.18 14.25,2 14,2H10C9.75,2 9.54,2.18 9.5,2.42L9.13,5.07C8.5,5.32 7.96,5.66 7.44,6.05L4.95,5.05C4.73,4.96 4.46,5.05 4.34,5.27L2.34,8.73C2.21,8.95 2.27,9.22 2.46,9.37L4.57,11C4.53,11.34 4.5,11.67 4.5,12C4.5,12.33 4.53,12.65 4.57,12.97L2.46,14.63C2.27,14.78 2.21,15.05 2.34,15.27L4.34,18.73C4.46,18.95 4.73,19.03 4.95,18.95L7.44,17.94C7.96,18.34 8.5,18.68 9.13,18.93L9.5,21.58C9.54,21.82 9.75,22 10,22H14C14.25,22 14.46,21.82 14.5,21.58L14.87,18.93C15.5,18.67 16.04,18.34 16.56,17.94L19.05,18.95C19.27,19.03 19.54,18.95 19.66,18.73L21.66,15.27C21.78,15.05 21.73,14.78 21.54,14.63L19.43,12.97Z',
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
