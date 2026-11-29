<!--
  Ícone de uma rede social cadastrada no perfil/grupo: a logo da rede quando o
  endereço é de uma das mais usadas (Facebook, Instagram, YouTube, TikTok, X,
  LinkedIn, Pinterest, WhatsApp), ou o elo genérico de link para qualquer outro
  site. O tamanho e a cor vêm de quem usa (o svg herda `currentColor`).
-->
<template>
  <component :is="LOGOS[rede]" v-if="rede && rede !== 'x'" :aria-label="rede" role="img" />
  <svg v-else viewBox="0 0 24 24" :aria-label="rede ?? 'link'" role="img"><path fill="currentColor" :d="rede === 'x' ? X_PATH : ELO_PATH" /></svg>
</template>

<script setup lang="ts">
import { computed, type Component } from 'vue'
import {
  LogoFacebook, LogoInstagram, LogoYoutube, LogoTiktok,
  LogoLinkedin, LogoPinterest, LogoWhatsapp,
} from '@vicons/ionicons5'
import { redeDaUrl, type RedeSocial } from '../utils/redeSocial'

const props = defineProps<{ perfil: string }>()

const rede = computed(() => redeDaUrl(props.perfil))

const LOGOS: Record<Exclude<RedeSocial, 'x'>, Component> = {
  facebook: LogoFacebook,
  instagram: LogoInstagram,
  youtube: LogoYoutube,
  tiktok: LogoTiktok,
  linkedin: LogoLinkedin,
  pinterest: LogoPinterest,
  whatsapp: LogoWhatsapp,
}

// O pacote de ícones só tem o passarinho antigo do Twitter; o X vai à mão.
const X_PATH = 'M18.901 1.153h3.68l-8.04 9.19L24 22.846h-7.406l-5.8-7.584-6.638 7.584H.474l8.6-9.83L0 1.154h7.594l5.243 6.932ZM17.61 20.644h2.039L6.486 3.24H4.298Z'
const ELO_PATH = 'M10.59,13.41C11,13.8 11,14.44 10.59,14.83C10.2,15.22 9.56,15.22 9.17,14.83C7.22,12.88 7.22,9.71 9.17,7.76V7.76L12.71,4.22C14.66,2.27 17.83,2.27 19.78,4.22C21.73,6.17 21.73,9.34 19.78,11.29L18.29,12.78C18.3,11.96 18.17,11.14 17.89,10.36L18.36,9.88C19.54,8.71 19.54,6.81 18.36,5.64C17.19,4.46 15.29,4.46 14.12,5.64L10.59,9.17C9.41,10.34 9.41,12.24 10.59,13.41M13.41,9.17C13.8,8.78 14.44,8.78 14.83,9.17C16.78,11.12 16.78,14.29 14.83,16.24V16.24L11.29,19.78C9.34,21.73 6.17,21.73 4.22,19.78C2.27,17.83 2.27,14.66 4.22,12.71L5.71,11.22C5.7,12.04 5.83,12.86 6.11,13.65L5.64,14.12C4.46,15.29 4.46,17.19 5.64,18.36C6.81,19.54 8.71,19.54 9.88,18.36L13.41,14.83C14.59,13.66 14.59,11.76 13.41,10.59C13,10.2 13,9.56 13.41,9.17Z'
</script>
