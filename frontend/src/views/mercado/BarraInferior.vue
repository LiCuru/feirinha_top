<!--
  A barra de baixo: Comprar / Vender.
  Seção da tela do Mercado: a lógica vem do useMercadoCtx().
-->
<template>
  <!--
    Bottom menu — matches the MinhasPlantas bottom-action-bar layout:
    vertical icon-on-top / label-below buttons. Mercado is a toggle
    rather than a set of actions, so the active button gets the theme
    green while inactive stays in the same muted-white MinhasPlantas
    uses. SVGs use `fill="currentColor"` so they track that color
    without per-state fills. Shopping-cart icon matches TopMenu's
    Mercado tab + the cart icon in the icons row; tag icon mirrors the
    same Material stroke weight.
  -->
  <Teleport to="#app-bottom-slot">
  <div class="bottom-action-bar" :class="{ 'lens-grupo': !!grupoContexto }">
    <button
      class="bottom-action-btn"
      :class="{ active: modo === 'comprar' }"
      @click="setModo('comprar')"
    >
      <!--
        Flying dollar notes — traced from public/icons/flying-money.png
        (that PNG is the source artwork; this is its outline vectorised so
        the glyph can take `currentColor` and track the active/inactive
        state like every other icon in this bar, which a raster <img>
        could not). fill-rule evenodd keeps the outline hollow.
      -->
      <n-icon :size="20">
        <svg viewBox="0 0 24 24">
          <path fill="currentColor" fill-rule="evenodd" d="M2.84,1.50 3.05,1.48 3.30,1.69 3.40,2.34 3.77,2.91 6.38,5.04 7.34,6.14 7.52,6.61 7.52,7.27 7.24,8.16 7.27,9.02 8.74,7.12 10.36,5.74 11.86,4.90 12.75,4.57 12.98,4.52 13.36,4.76 19.17,9.87 19.34,10.12 19.22,10.48 18.54,10.78 19.48,11.62 19.52,12.00 19.31,12.21 18.84,12.35 17.58,13.05 16.01,14.39 16.83,13.99 17.67,14.04 18.75,14.51 21.47,16.24 22.12,16.48 23.02,16.38 23.32,16.64 23.32,16.88 22.85,17.67 22.22,18.30 21.47,18.73 20.91,18.87 20.25,18.87 20.55,19.22 20.55,19.45 20.16,19.95 19.69,20.27 19.08,20.51 18.33,20.55 17.25,20.18 17.32,20.72 16.97,20.98 16.17,20.93 15.28,20.51 14.37,19.45 13.69,18.02 13.20,19.08 12.59,19.97 11.72,20.88 10.97,21.45 9.98,21.96 8.77,22.34 7.73,22.48 6.52,22.38 0.82,16.22 1.08,15.82 1.76,15.89 0.68,14.72 0.63,14.44 0.84,14.18 2.62,14.27 3.52,14.04 4.69,13.34 5.32,12.70 5.93,11.81 5.88,11.58 5.25,11.13 4.41,10.95 3.42,10.90 2.20,10.52 1.29,9.75 0.96,9.14 0.91,8.58 1.17,8.37 1.62,8.39 1.05,7.78 0.77,7.22 0.68,6.89 0.73,5.86 1.17,4.99 1.41,4.90 1.80,5.06 1.62,4.41 1.71,3.09 2.23,2.11 2.84,1.50ZM2.77,2.70 2.37,3.56 2.37,4.36 2.70,5.16 3.45,6.05 3.49,6.33 3.38,6.54 3.05,6.63 1.55,5.84 1.43,6.14 1.43,6.80 1.71,7.41 2.25,7.95 3.52,8.60 3.68,9.00 3.38,9.30 1.80,9.19 2.16,9.59 2.81,9.96 3.52,10.15 5.25,10.34 6.38,10.95 6.87,9.89 6.49,9.05 6.49,8.06 6.77,7.17 6.73,6.61 6.14,5.84 3.89,4.05 3.12,3.28 2.77,2.70ZM12.75,5.37 11.79,5.81 12.47,6.02 13.45,6.02 13.57,5.95 13.50,5.88 12.89,5.37 12.75,5.37ZM10.97,6.26 9.52,7.43 8.27,8.91 7.48,10.27 6.40,12.52 5.79,13.31 4.95,14.06 4.85,14.81 4.52,15.61 4.03,16.20 3.45,16.55 5.58,18.87 6.98,18.82 7.50,18.91 8.58,19.29 9.28,19.76 9.94,19.43 10.85,18.56 11.41,17.77 12.49,15.47 13.48,13.92 15.14,12.12 16.48,11.11 16.34,10.41 16.38,9.84 16.85,8.86 16.59,8.60 14.30,6.59 13.50,6.77 12.42,6.77 11.53,6.54 10.97,6.26ZM11.88,9.23 12.70,9.30 13.24,9.94 13.29,10.45 13.10,10.92 12.47,11.37 12.19,11.41 11.58,11.23 11.27,10.92 11.09,10.50 11.18,9.80 11.53,9.40 11.88,9.23ZM17.44,9.35 17.13,9.94 17.16,10.66 18.26,10.08 17.44,9.35ZM12.05,9.96 11.84,10.17 11.84,10.41 12.19,10.66 12.49,10.45 12.54,10.22 12.33,9.96 12.05,9.96ZM9.16,11.16 9.70,11.13 9.89,11.23 10.01,11.62 9.75,11.88 9.09,11.98 8.70,12.33 8.60,12.52 8.65,13.03 8.81,13.20 9.19,13.15 10.03,12.59 10.69,12.30 11.44,12.40 11.84,12.80 11.98,13.12 11.98,13.55 11.70,14.16 12.21,14.67 12.21,14.91 12.05,15.12 11.72,15.16 11.20,14.74 10.78,15.02 10.17,15.12 9.84,15.02 9.54,14.77 9.54,14.44 9.75,14.23 10.41,14.37 10.99,13.92 11.23,13.45 11.23,13.22 11.06,13.05 10.78,13.05 9.19,13.95 8.53,13.90 8.09,13.55 7.85,13.08 7.85,12.38 7.99,12.00 7.76,11.77 7.71,11.53 7.97,11.23 8.20,11.23 8.53,11.46 9.16,11.16ZM17.77,11.18 15.66,12.68 14.65,13.69 14.04,14.48 14.72,14.74 15.40,13.92 16.50,12.91 17.34,12.30 18.42,11.74 17.77,11.18ZM4.03,14.60 3.09,14.93 1.99,15.05 2.86,15.96 3.33,15.77 3.77,15.38 4.05,14.86 4.03,14.60ZM7.38,14.72 7.88,14.74 8.16,14.88 8.46,15.19 8.65,15.66 8.51,16.36 8.25,16.66 7.78,16.90 7.31,16.90 6.89,16.71 6.45,16.03 6.59,15.23 6.94,14.88 7.38,14.72ZM16.92,14.74 15.94,15.35 15.09,15.54 14.34,15.45 13.59,15.12 12.91,16.31 12.94,16.43 13.45,16.62 13.99,17.11 15.16,19.31 15.70,19.90 16.22,20.18 16.38,20.16 15.77,18.84 15.77,18.61 15.98,18.35 16.36,18.40 17.53,19.48 18.00,19.71 18.75,19.80 19.41,19.57 19.62,19.36 18.40,18.23 18.35,17.95 18.47,17.74 18.80,17.65 19.83,18.07 20.86,18.12 21.52,17.88 22.20,17.30 20.77,16.71 17.95,14.93 17.39,14.74 16.92,14.74ZM7.45,15.45 7.24,15.61 7.20,15.94 7.41,16.15 7.64,16.15 7.85,15.98 7.90,15.75 7.69,15.49 7.45,15.45ZM2.25,16.66 6.94,21.73 8.81,21.59 9.98,21.16 10.83,20.65 12.12,19.36 13.15,17.44 13.08,17.27 12.61,17.13 11.51,18.94 10.83,19.66 10.08,20.23 8.91,20.74 7.31,20.93 6.33,20.74 3.02,17.20 2.48,16.66 2.25,16.66ZM6.28,19.57 6.70,20.09 6.89,20.13 8.02,20.18 8.41,20.06 7.22,19.62 6.28,19.57Z" />
        </svg>
      </n-icon>
      <span>Comprar</span>
    </button>
    <!-- Doors visible, locked doors explain themselves: under a grupo
         lens the Venda button is there for every member; without produtos
         or some entrega grant, the Venda screens show the locked-door
         panel in place (GrupoAcessoPainel: the group's status, your
         situation, who to ask, "Pedir acesso"). Personal context: always. -->
    <button
      class="bottom-action-btn"
      :class="{ active: modo === 'vender' }"
      @click="setModo('vender')"
    >
      <!--
        Dollar-sign glyph — Material's `currency-usd` shape. Replaces
        the previous price-tag icon (which collided visually with the
        "tag" metaphor more than it helped, since the bottom menu is a
        buyer/seller *mode* switcher, not a "list of tagged items"
        switcher). Same 24×24 viewBox + `fill="currentColor"` so the
        active-state color tracking is unchanged.
      -->
      <n-icon :size="20">
        <svg viewBox="0 0 24 24"><path fill="currentColor" d="M7,15H9C9,16.08 10.37,17 12,17C13.63,17 15,16.08 15,15C15,13.9 13.96,13.5 11.76,12.97C9.64,12.44 7,11.78 7,9C7,7.21 8.47,5.69 10.5,5.18V3H13.5V5.18C15.53,5.69 17,7.21 17,9H15C15,7.92 13.63,7 12,7C10.37,7 9,7.92 9,9C9,10.1 10.04,10.5 12.24,11.03C14.36,11.56 17,12.22 17,15C17,16.79 15.53,18.31 13.5,18.82V21H10.5V18.82C8.47,18.31 7,16.79 7,15Z"/></svg>
      </n-icon>
      <span>Vender</span>
    </button>
  </div>
  </Teleport>
</template>

<script setup lang="ts">
import { grupoContexto } from '../../stores/GrupoContexto'
import { useMercadoCtx } from './useMercado'

const {
  modo, setModo,
} = useMercadoCtx()
</script>

<style scoped lang="sass">
$tablet: 640px

.mercado
  // App.vue's global `.filler` (5.5rem) is sized for a non-Mercado TopMenu —
  // its empty `.iconsRow` is ~32px. Mercado teleports an n-tabs strip into
  // that row, which pushes its height to ~46px (default n-tabs vertical
  // padding), leaving ~14px of bar overhanging the spacer. Without this
  // extra top-padding the first content row (the `.view-titulo` heading
  // for whichever sub-view is active) sits visually clipped under the
  // iconsRow. 1.25rem (20px) covers the overhang with a hair of breathing
  // room. Trimming the n-tabs padding further (see `.mercado-subtabs`
  // below) would shrink the bar but risks breaking the line indicator
  // alignment — the extra padding here is the safer lever.
  padding-top: 1.25rem
  padding-bottom: 20px

.bottom-action-bar
  width: 100%
  background-color: rgb(24, 24, 28)
  border-top: 1px solid rgba(255, 255, 255, 0.1)
  display: flex
  justify-content: space-evenly
  align-items: stretch
  height: 64px
  @media (min-width: $tablet)
    max-width: 45rem
    margin: 0 auto

// Matches MinhasPlantas's `.bottom-action-btn` shape: vertical icon-on-top /
// label-below stack, smaller label font, subtle hover. Mercado adds an
// `.active` modifier (Comprar/Vender is a toggle, unlike MinhasPlantas's
// pure-action buttons) — the active state is signaled by Naive UI's dark-
// theme primary (`#7fe7c4`, the same color TopMenu's n-tabs underline and
// active-tab text fade to) AND a 2px line at the top edge, mirroring
// TopMenu's underline but flipped to the top because this is the bottom
// bar.
//
// The line is a `::before` pseudo-element so the button's content doesn't
// shift between states (an alternative border-top would change the box
// model on toggle). Always rendered as transparent + transitioned to the
// primary when active for a smooth color-fade indicator.
.bottom-action-btn
  position: relative
  flex: 1
  display: flex
  flex-direction: column
  align-items: center
  justify-content: center
  gap: 3px
  background: none
  border: none
  cursor: pointer
  color: rgba(255, 255, 255, 0.75)
  font-size: 0.72rem
  font-family: inherit
  padding: 0
  transition: background-color 0.15s, color 0.15s

  &::before
    content: ''
    position: absolute
    top: 0
    left: 0
    right: 0
    height: 2px
    background-color: transparent
    transition: background-color 0.15s

  &:hover
    background-color: rgba(255, 255, 255, 0.06)
    color: #fff

  &:active
    background-color: rgba(255, 255, 255, 0.1)

  &.active
    color: #7fe7c4

    &::before
      background-color: #7fe7c4

// Lens (grupo context): the active Comprar/Vender accent matches the top
// menu's amber (App.vue's lens theme override tints the whole app) instead
// of the brand green — the sub-tab strip above already flips via the theme
// override; this closes the gap for the custom bottom bar.
.bottom-action-bar.lens-grupo
  .bottom-action-btn.active
    color: #e8a24a

    &::before
      background-color: #e8a24a
</style>
