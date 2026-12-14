<template>
  <!--
    Cadastro de entregador (D125, 2026-12-11). PÚBLICA. Quem vende envia este
    link aos motoboys dela ANTES da primeira corrida, para o documento já
    estar aprovado quando a corrida aparecer. Não é uma vaga nem um contrato:
    a plataforma só confere a identidade. Quem escolhe o entregador de cada
    corrida, combina e paga é quem vende.
  -->
  <div class="corrida-container">
    <div class="corrida-stack">
      <img src="/logo.png" :alt="NOME_DA_FEIRINHA" class="site-logo" />
      <n-card class="corrida-card" title="Cadastro de entregador" size="large">
        <div class="bloco">
          <p class="nota">
            A {{ NOME_DA_FEIRINHA }} confere a identidade para proteger o endereço de quem compra.
            Ela não contrata, não distribui corridas e não paga entregadores: em cada corrida, quem
            vende escolhe quem vai, combina e paga direto.
            <router-link to="/termos-de-uso">Termos de Uso</router-link> ·
            <router-link to="/privacidade">Política de Privacidade</router-link>.
          </p>

          <div v-if="carregando && !voce" class="center"><n-spin /></div>
          <n-alert v-else-if="voce?.pode" type="success" :show-icon="false" data-test="entregador-pronto">
            Tudo certo, {{ voce.nome }}. Quando chegar um link de corrida no seu grupo, abra com esta conta e toque em "Quero esta corrida".
          </n-alert>
          <PassosDoEntregador v-else :logada="logada" :voce="voce" voltar="/entregador" @mudou="carregar" @concluido="irAoInicio" />
        </div>
      </n-card>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import { INICIO } from '../router'
import { NAlert, NCard, NSpin } from 'naive-ui'
import { NOME_DA_FEIRINHA } from '../utils/nomeDaFeirinha'
import { api } from '../utils/api'
import { useAuthStore } from '../stores/AuthStore'
import PassosDoEntregador from '../components/PassosDoEntregador.vue'
import type { Entregador } from '../utils/motoboy'

const authStore = useAuthStore()
const logada = computed(() => authStore.isAuthenticated)
const voce = ref<Entregador | null>(null)
const carregando = ref(false)
const router = useRouter()
// Fechou o modal "dados enviados": tela inicial do aplicativo.
function irAoInicio() { void router.push(INICIO) }

async function carregar() {
  if (!logada.value) return
  carregando.value = true
  try {
    const r = await api.get('/auth/entregador')
    if (r.ok) voce.value = await r.json()
  } catch { /* sem rede: a página continua explicando o caminho */ }
  finally { carregando.value = false }
}

onMounted(carregar)
</script>

<style scoped>
.corrida-container { min-height: 100vh; display: flex; align-items: flex-start; justify-content: center; padding: 24px 16px; }
.corrida-stack { display: flex; flex-direction: column; align-items: center; gap: 16px; width: 100%; max-width: 480px; }
.site-logo { width: 80px; }
.corrida-card { width: 100%; }
.center { display: flex; justify-content: center; }
.bloco { display: flex; flex-direction: column; gap: 12px; }
.nota { font-size: 0.85rem; opacity: 0.8; margin: 0; line-height: 1.5; }
.nota a { color: #70c0e8; }
</style>
