<template>
  <div class="ajuda">
    <div class="container">
      <n-button quaternary size="small" @click="voltar">← Voltar</n-button>
      <h1>Nota fiscal na {{ NOME_DA_FEIRINHA }}</h1>
      <AjudaNotaFiscalTexto />
    </div>
  </div>
</template>

<script setup lang="ts">
import { useRouter } from 'vue-router'
import { NOME_DA_FEIRINHA } from '../utils/nomeDaFeirinha'
import AjudaNotaFiscalTexto from '../components/AjudaNotaFiscalTexto.vue'

const router = useRouter()

function voltar() {
  if (window.history.length > 1) router.back()
  else void router.push({ name: 'perfil' })
}
</script>

<style scoped>
.ajuda { padding: 12px 0 40px; color: #eee; }
.ajuda > .container { width: min(100%, 720px); margin: 0 auto; padding: 0 16px; line-height: 1.55; }
h1 { font-size: 1.3rem; margin: 12px 0 6px; }
</style>
