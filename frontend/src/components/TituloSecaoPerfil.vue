<template>
  <div class="linha">
    <h2 :id="secao" tabindex="-1" class="subtitulo">{{ titulosPerfil[secao] }}</h2>
    <button type="button" title="Voltar ao índice" :aria-label="'Voltar ao índice de configurações — ' + titulosPerfil[secao]" @click="voltar">
      <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
        <path d="M5 4h14M12 21V9m-6 6 6-6 6 6" />
      </svg>
    </button>
  </div>
</template>

<script setup lang="ts">
import { rolarAte, titulosPerfil, type SecaoPerfil } from '../utils/secoesPerfil'

const props = defineProps<{ secao: SecaoPerfil }>()
function voltar() {
  const botao = document.getElementById('indice-' + props.secao)
  if (!botao) return
  botao.focus({ preventScroll: true })
  rolarAte(botao.closest('nav') ?? botao, 'start')
}
</script>

<style scoped>
.linha {
  display: flex;
  align-items: center;
  width: 100%;
  max-width: 600px;
  box-sizing: border-box;
  margin: 14px 0 0;
  color: var(--secao-cor, #ffcd7e);
}
.subtitulo {
  display: flex;
  flex: 1;
  align-items: center;
  text-align: center;
  gap: 8px;
  margin: 0;
  font: 600 clamp(1rem, 4.7vw, 1.18rem)/1.35 var(--janela-fonte);
  text-wrap: balance;
  color: inherit;
  scroll-margin-top: 2rem;
}
.subtitulo::before, .subtitulo::after {
  content: '';
  flex: 1;
  height: 1px;
  background: #ffffff35;
}
.subtitulo::before { margin-left: 42px; }
@media (max-width: 380px) {
  .subtitulo::before { margin-left: 8px; }
}
button {
  display: grid;
  place-items: center;
  background: transparent;
  color: inherit;
  width: 42px;
  height: 42px;
  cursor: pointer;
  border: none;
  border-radius: 6px;
}
button:hover, button:focus-visible { background: var(--secao-realce, #46361f); }
button:focus-visible, .subtitulo:focus-visible { outline: 2px solid currentColor; outline-offset: 2px; }
</style>
