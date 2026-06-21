<!--
  Renders one carousel item that is either a plain photo or a YouTube video.

  A video is stored as an `imagem` row whose `imagem_url` is the YouTube
  thumbnail and whose `video_url` is the link. Here we show the thumbnail with a
  play overlay; clicking it swaps in an inline (privacy-friendly) embed so the
  video plays in place inside the carousel.
-->
<template>
  <div class="imagem-ou-video">
    <template v-if="embedUrl && playing">
      <iframe
        class="iov-frame"
        :src="`${embedUrl}?autoplay=1&rel=0`"
        title="YouTube video"
        frameborder="0"
        allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
        allowfullscreen
      />
    </template>
    <template v-else>
      <img :src="imagem.imagem_url" :alt="alt" />
      <button
        v-if="embedUrl"
        type="button"
        class="iov-play"
        title="Reproduzir vídeo"
        @click.stop.prevent="playing = true"
      >
        <svg viewBox="0 0 68 48" width="68" height="48" aria-hidden="true">
          <path class="iov-play-bg" d="M66.5 7.7c-.8-2.9-3-5.1-5.9-5.9C55.3.5 34 .5 34 .5S12.7.5 7.4 1.8C4.5 2.6 2.3 4.8 1.5 7.7.2 13 0 24 0 24s.2 11 1.5 16.3c.8 2.9 3 5.1 5.9 5.9C12.7 47.5 34 47.5 34 47.5s21.3 0 26.6-1.3c2.9-.8 5.1-3 5.9-5.9C67.8 35 68 24 68 24s-.2-11-1.5-16.3z"/>
          <path d="M45 24 27 14v20z" fill="#fff"/>
        </svg>
      </button>
    </template>
  </div>
</template>

<script setup lang="ts">
import { ref, computed } from 'vue'
import { youtubeEmbedUrl } from '../utils/youtube'

const props = defineProps<{
  imagem: { imagem_url: string; video_url?: string | null }
  alt?: string
}>()

const playing = ref(false)
const embedUrl = computed(() => youtubeEmbedUrl(props.imagem.video_url))
const alt = computed(() => props.alt ?? '')
</script>

<style scoped lang="sass">
.imagem-ou-video
  position: relative
  width: 100%
  height: 100%
  display: flex
  align-items: center
  justify-content: center
  img
    max-width: 100%
    max-height: 100%
    object-fit: contain
    display: block
  .iov-frame
    width: 100%
    height: 100%
    border: 0
.iov-play
  position: absolute
  top: 50%
  left: 50%
  transform: translate(-50%, -50%)
  background: transparent
  border: none
  cursor: pointer
  padding: 0
  opacity: 0.9
  transition: opacity 0.15s, transform 0.15s
  &:hover
    opacity: 1
    transform: translate(-50%, -50%) scale(1.08)
  .iov-play-bg
    fill: #f00
</style>
