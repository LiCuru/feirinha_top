<template>
  <!-- Conta com pedido de exclusão pendente (D57): a API recusa tudo fora das
       rotas de conta, então esta é a única tela. Cancelar devolve a conta
       inteira; sair deixa o relógio correr. -->
  <div class="page-container">
    <n-card title="Sua conta está marcada para ser apagada" size="large">
      <n-alert type="warning" :show-icon="false" style="margin-bottom: 1rem;">
        <template v-if="pedido">
          O apagamento está marcado para <strong>{{ fmt(pedido.executa_em) }}</strong>
          ({{ pedido.dias_restantes === 0 ? 'hoje' : `em ${pedido.dias_restantes} dia${pedido.dias_restantes === 1 ? '' : 's'}`
          }}). Até lá, seus anúncios ficam fora da vitrine e a conta não pode ser usada.
        </template>
        <template v-else>
          O apagamento está marcado. Até lá, seus anúncios ficam fora da vitrine e a conta não pode ser usada.
        </template>
      </n-alert>
      <p class="texto">
        Se você mudou de ideia, é só manter a conta: tudo volta como estava, inclusive os anúncios.
        Se não fizer nada, no dia marcado apagamos nome, e-mail, contatos, endereços, documentos
        enviados e chave Pix. Dados fiscais ficam guardados por 6 anos e registros de acesso por
        2 anos, por obrigação legal (Política de Privacidade, item 5).
      </p>
      <n-space vertical align="center" style="margin-top: 1rem;">
        <n-button type="info" ghost size="large" class="cta" :loading="salvando" data-test="manter-conta" @click="manter">
          Manter minha conta
        </n-button>
        <n-button quaternary :disabled="salvando" @click="sair">Sair e deixar apagar</n-button>
      </n-space>
    </n-card>
  </div>
</template>

<script setup lang="ts">
import { ref, computed } from 'vue'
import { useRouter } from 'vue-router'
import { useMessage } from 'naive-ui'
import { useAuthStore } from '../stores/AuthStore'

const router = useRouter()
const message = useMessage()
const authStore = useAuthStore()
const salvando = ref(false)
const pedido = computed(() => authStore.exclusaoPendente)

function fmt(iso: string): string {
  return new Date(iso).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' })
}

async function manter() {
  salvando.value = true
  try {
    const r = await authStore.cancelarExclusao()
    if (!r.ok) { message.error(r.error ?? 'Não foi possível cancelar'); return }
    message.success('Pedido cancelado. Sua conta continua.')
    router.replace({ name: 'perfil' })
  } finally {
    salvando.value = false
  }
}

async function sair() {
  await authStore.logout()
  router.replace({ name: 'login' })
}
</script>

<style scoped>
.page-container { padding: 1.5rem; max-width: 640px; margin: auto; }
.texto { font-size: 0.95rem; line-height: 1.6; margin: 0; }
.cta { background: rgb(24, 24, 28); width: max-content; }
</style>
