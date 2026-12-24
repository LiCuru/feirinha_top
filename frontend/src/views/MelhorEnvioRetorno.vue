<template>
  <!--
    Volta do Melhor Envio (2026-11-29). O Melhor Envio devolve a pessoa para
    cá com `code` e `state` na URL; a tela entrega os dois ao servidor (que
    confere a assinatura do `state` e troca o `code` pelos tokens) e manda de
    volta às Configurações. O `code` sai da barra de endereço em seguida.
  -->
  <div class="me-retorno">
    <n-spin v-if="fase === 'enviando'" />
    <template v-else-if="fase === 'ok'">
      <h2>Conta do Melhor Envio conectada ✓</h2>
      <p>Volte às Configurações e confira se o envio por transportadora está ativo em <strong>Entregas</strong>. Depois de cada venda, você pode gerar a etiqueta no pedido.</p>
    </template>
    <template v-else>
      <h2>Não foi possível conectar</h2>
      <p>{{ erro }}</p>
    </template>
    <n-button v-if="fase !== 'enviando'" type="info" ghost class="me-retorno-voltar" data-test="melhor-envio-voltar" @click="voltar">{{ veioDoFormulario ? 'Voltar ao formulário do grupo' : voltaDaPessoa ? 'Voltar ao formulário' : 'Voltar às Configurações' }}</n-button>
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { NButton, NSpin } from 'naive-ui'
import { api } from '../utils/api'
import { grupoEsperandoVolta, pedirFormularioAberto } from '../utils/rascunhoVendaGrupo'
import { pessoaEsperandoVolta } from '../utils/rascunhoVendaPessoa'

const route = useRoute()
const router = useRouter()
const fase = ref<'enviando' | 'ok' | 'erro'>('enviando')
const erro = ref('')
const grupoId = ref<string | null>(null)

// D145: a saída partiu do "Vender pelo grupo". A volta reabre o formulário com
// o que estava preenchido, tendo conectado ou não.
const veioDoFormulario = grupoEsperandoVolta()
// D159: o mesmo para o "Quero vender" da pessoa. A tela de onde ela saiu
// guarda o formulário aberto (persistRef), então basta voltar para lá.
const voltaDaPessoa = veioDoFormulario ? null : pessoaEsperandoVolta()

function voltar() {
  if (voltaDaPessoa && !grupoId.value) { void router.replace(voltaDaPessoa); return }
  if (veioDoFormulario && (!grupoId.value || grupoId.value === veioDoFormulario)) {
    pedirFormularioAberto(veioDoFormulario)
    void router.replace(`/grupos/${veioDoFormulario}`)
    return
  }
  void router.replace(grupoId.value ? `/grupos/${grupoId.value}` : '/perfil')
}

onMounted(async () => {
  const code = typeof route.query.code === 'string' ? route.query.code : ''
  const state = typeof route.query.state === 'string' ? route.query.state : ''
  // O código de autorização não fica na barra de endereço nem no histórico.
  void router.replace({ path: route.path, query: {} })
  if (!code || !state) {
    erro.value = route.query.error
      ? 'A autorização foi recusada no Melhor Envio.'
      : 'O Melhor Envio não devolveu a autorização. Comece a conexão de novo em Configurações.'
    fase.value = 'erro'
    return
  }
  try {
    const r = await api.post('/auth/melhor-envio/retorno', { code, state })
    const body = await r.json().catch(() => ({}))
    if (r.ok) {
      grupoId.value = typeof body?.grupo_id === 'string' ? body.grupo_id : null
      fase.value = 'ok'
      if (veioDoFormulario && veioDoFormulario === grupoId.value) voltar()
      else if (voltaDaPessoa && !grupoId.value) voltar()
    } else {
      erro.value = body?.error ?? 'O servidor não aceitou a autorização.'
      fase.value = 'erro'
    }
  } catch {
    erro.value = 'Erro de conexão. Comece a conexão de novo em Configurações.'
    fase.value = 'erro'
  }
})
</script>

<style scoped>
.me-retorno { max-width: 520px; margin: 48px auto; padding: 0 16px; display: flex; flex-direction: column; gap: 14px; align-items: flex-start; color: #fff; }
/* Título no mesmo registro do título dos cards de Minhas Compras
   (.pedido-titulo em Mercado.vue): letra do corpo, peso 600, branco suave. */
.me-retorno h2 { margin: 0; font-size: 1rem; line-height: 1.4; font-weight: 600; color: rgba(255, 255, 255, 0.82); }
.me-retorno p { margin: 0; }
/* Botão centralizado, com 50px de respiro acima. */
.me-retorno-voltar { align-self: center; margin-top: 50px; }
</style>
