<template>
  <!--
    D53: o link "parar de receber" do rodapé dos e-mails de aviso. Público
    (quem clica pode não estar logada); o token assinado identifica a conta e
    a categoria. Mesmo padrão da verificação de e-mail: a página chama a API e
    mostra o resultado.
  -->
  <div class="verify-container">
    <div class="verify-stack">
      <img src="/logo.png" alt="Feirinha de Sementes" class="site-logo" />
      <n-card class="verify-card" title="E-mails de aviso" size="large">
        <div v-if="status === 'loading'" class="center">
          <n-spin size="large" />
          <p>Registrando…</p>
        </div>
        <div v-else-if="status === 'success'" class="center">
          <n-result status="success" title="Pronto" :description="mensagem" />
          <p class="nota">Os avisos continuam no sino do aplicativo. Para voltar a receber e-mails, use as configurações da sua conta.</p>
          <n-button type="primary" @click="router.push({ name: 'login' })">Ir para o aplicativo</n-button>
        </div>
        <div v-else class="center">
          <n-result status="error" title="Link inválido" :description="mensagem" />
          <n-button quaternary @click="router.push({ name: 'login' })">Voltar</n-button>
        </div>
      </n-card>
    </div>
  </div>
</template>

<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import ENDERECO_DE_REDE_DA_API from '../environment/environment'

const route = useRoute()
const router = useRouter()
const status = ref<'loading' | 'success' | 'error'>('loading')
const mensagem = ref('')

onMounted(async () => {
  const token = typeof route.query.token === 'string' ? route.query.token : ''
  if (!token) { status.value = 'error'; mensagem.value = 'Este link não tem o código de descadastro.'; return }
  try {
    const r = await fetch(`${ENDERECO_DE_REDE_DA_API}/avisos/email/descadastrar`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ token }),
    })
    const d = await r.json().catch(() => ({}))
    if (r.ok) { status.value = 'success'; mensagem.value = d.message ?? 'Você não receberá mais e-mails desta categoria.' }
    else { status.value = 'error'; mensagem.value = d.error ?? 'Não foi possível registrar o descadastro.' }
  } catch { status.value = 'error'; mensagem.value = 'Sem conexão — tente de novo.' }
})
</script>

<style scoped>
.verify-container { min-height: 100vh; display: flex; align-items: center; justify-content: center; padding: 16px; }
.verify-stack { display: flex; flex-direction: column; align-items: center; gap: 16px; width: 100%; max-width: 480px; }
.site-logo { width: 96px; }
.verify-card { width: 100%; }
.center { display: flex; flex-direction: column; align-items: center; gap: 12px; text-align: center; }
.nota { font-size: 0.85rem; opacity: 0.75; margin: 0; }
</style>
