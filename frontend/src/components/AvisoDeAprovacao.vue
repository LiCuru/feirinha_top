<script setup lang="ts">
// D151 (2026-12-19): boas notícias da moderação abrem o app com um modal.
// O toque no aviso (sino ou push) chega com `?aviso=<id do aviso>`; aqui o
// app busca esse aviso NA CONTA de quem está logado e só então decide o que
// dizer. O texto nunca vem do link: um endereço montado à mão por outra
// pessoa não acha aviso nenhum, e o modal não abre.
import { computed, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { api } from '../utils/api'
import { useAuthStore } from '../stores/AuthStore'
import { useNotificacoesStore, type Notificacao } from '../stores/NotificacoesStore'
import { useBackButtonClose } from '../utils/backButtonClose'

type Aviso = { titulo: string; texto: string }

const route = useRoute()
const authStore = useAuthStore()
const notif = useNotificacoesStore()

const aviso = ref<Aviso | null>(null)
const aberto = computed({
  get: () => aviso.value !== null,
  set: (v: boolean) => { if (!v) aviso.value = null },
})
useBackButtonClose(aberto)

/** O que dizer para cada aprovação; `null` = este aviso não abre modal. */
function avisoDe(n: Notificacao): Aviso | null {
  if (n.tipo === 'identidade_aprovada') {
    return { titulo: 'Identificação reconhecida', texto: 'Sua identificação foi reconhecida pela moderação.' }
  }
  if (n.dados?.evento !== 'aprovada') return null
  if (n.tipo === 'vendedor_autorizado') {
    return { titulo: 'Venda autorizada', texto: 'A moderação autorizou você a vender na feirinha.' }
  }
  if (n.tipo === 'grupo_vendedor_autorizado') {
    const nome = typeof n.dados?.grupo?.nome === 'string' ? n.dados.grupo.nome : null
    return {
      titulo: 'Venda autorizada',
      texto: nome
        ? `A moderação autorizou o grupo ${nome} a vender na feirinha. Você já pode anunciar pelo grupo.`
        : 'A moderação autorizou o grupo a vender na feirinha. Você já pode anunciar pelo grupo.',
    }
  }
  return null
}

// O `?aviso=` fica no endereço (tirá-lo daqui disputaria com a tela, que
// também limpa os parâmetros dela). Para um F5 não repetir o modal, a aba
// lembra quais avisos já mostrou.
const CHAVE = 'avisos-de-aprovacao-vistos'
function jaVisto(id: string): boolean {
  try { return (sessionStorage.getItem(CHAVE) ?? '').split(',').includes(id) } catch { return false }
}
function marcarVisto(id: string) {
  try {
    const ids = (sessionStorage.getItem(CHAVE) ?? '').split(',').filter(Boolean)
    sessionStorage.setItem(CHAVE, [...ids, id].slice(-20).join(','))
  } catch { /* sem sessionStorage: o modal pode repetir num F5, e só */ }
}

async function abrir(id: string) {
  if (jaVisto(id)) return
  try {
    const r = await api.get('/auth/notificacoes?limit=100')
    if (!r.ok) return
    const lista: Notificacao[] = await r.json()
    const n = Array.isArray(lista) ? lista.find((x) => x.id === id) : undefined
    const a = n ? avisoDe(n) : null
    if (!n || !a) return
    marcarVisto(id)
    aviso.value = a
    // Quem veio pelo push ainda não tinha lido o aviso no sino.
    if (!n.lida) {
      await api.post(`/auth/notificacoes/${id}/lida`, {})
      void notif.refreshCount()
    }
  } catch { /* sem rede: fica sem o modal; o aviso continua no sino */ }
}

watch(
  () => [route.query.aviso, authStore.isAuthenticated] as const,
  ([id, logada]) => { if (logada && typeof id === 'string' && id) void abrir(id) },
  { immediate: true },
)
</script>

<template>
  <!-- z-index fixo: no aviso do grupo o "Anunciar produto" abre junto
       (?anunciar=novo); este fica sempre por cima, seja qual abrir primeiro. -->
  <n-modal
    v-model:show="aberto"
    preset="card"
    :title="aviso?.titulo"
    style="width: 92vw; max-width: 400px;"
    :z-index="5000"
    data-test="aviso-de-aprovacao"
  >
    <p style="margin: 0; line-height: 1.5;" data-test="aviso-de-aprovacao-texto">{{ aviso?.texto }}</p>
    <n-space justify="end" style="margin-top: 16px;">
      <n-button type="info" ghost data-test="aviso-de-aprovacao-ok" @click="aberto = false">Entendi</n-button>
    </n-space>
  </n-modal>
</template>
