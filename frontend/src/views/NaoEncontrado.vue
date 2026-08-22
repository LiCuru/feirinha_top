<template>
  <div class="nao-encontrado">
    <h2>Página não encontrada</h2>
    <p>O endereço <code>{{ $route.path }}</code> não existe na Feirinha.</p>
    <router-link to="/">Voltar ao início</router-link>
  </div>
</template>

<style scoped>
.nao-encontrado { max-width: 440px; margin: 48px auto; padding: 0 16px; text-align: center; color: #ddd; }
.nao-encontrado a { color: #63e2b7; }
.nao-encontrado code { font-size: 0.9em; opacity: 0.8; }
.nao-encontrado a { display: inline-block; margin-top: 12px; }
</style>
