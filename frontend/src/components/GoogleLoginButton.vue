<template>
  <!-- Entrar com Google (2026-09-04). Só aparece quando VITE_GOOGLE_CLIENT_ID
       está configurado; o botão é o oficial do Google Identity Services e
       devolve um ID token que a API valida em POST /auth/google. -->
  <div v-if="clientId" class="google-login" data-test="google-login">
    <div ref="alvo" class="google-login-alvo"></div>
    <n-text v-if="erro" depth="3" class="google-login-erro">{{ erro }}</n-text>
  </div>
  <!-- Em desenvolvimento sem o ID do cliente: mostra ONDE o botão vai ficar e o
       que falta (docs/LOGIN_COM_GOOGLE.md). Em produção sem ID, nada aparece. -->
  <div v-else-if="ehDev" class="google-login" data-test="google-login-stub">
    <n-button round size="large" disabled style="width: 300px; max-width: 100%;">Continuar com o Google</n-button>
    <n-text depth="3" class="google-login-erro">Falta configurar VITE_GOOGLE_CLIENT_ID (ver docs/LOGIN_COM_GOOGLE.md).</n-text>
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted } from 'vue'
import { NText, NButton } from 'naive-ui'

declare global {
  interface Window {
    google?: {
      accounts: {
        id: {
          initialize: (opts: Record<string, unknown>) => void
          renderButton: (el: HTMLElement, opts: Record<string, unknown>) => void
        }
      }
    }
  }
}

const props = withDefaults(defineProps<{ disabled?: boolean; texto?: 'signin_with' | 'continue_with' | 'signup_with' }>(), {
  disabled: false,
  texto: 'continue_with',
})
const emit = defineEmits<{ (e: 'credential', credential: string): void }>()

const clientId = String(import.meta.env.VITE_GOOGLE_CLIENT_ID ?? '').trim()
const ehDev = import.meta.env.DEV === true
const alvo = ref<HTMLElement | null>(null)
const erro = ref<string | null>(null)

const GIS_SRC = 'https://accounts.google.com/gsi/client'
let carregando: Promise<void> | null = null

/** Carrega o script do Google uma vez por página. */
function carregarGis(): Promise<void> {
  if (window.google?.accounts?.id) return Promise.resolve()
  if (carregando) return carregando
  carregando = new Promise<void>((resolve, reject) => {
    const existente = document.querySelector<HTMLScriptElement>(`script[src="${GIS_SRC}"]`)
    if (existente) {
      existente.addEventListener('load', () => resolve())
      existente.addEventListener('error', () => reject(new Error('gis')))
      return
    }
    const s = document.createElement('script')
    s.src = GIS_SRC
    s.async = true
    s.defer = true
    s.onload = () => resolve()
    s.onerror = () => reject(new Error('gis'))
    document.head.appendChild(s)
  })
  return carregando
}

onMounted(async () => {
  if (!clientId || !alvo.value) return
  try {
    await carregarGis()
    const gis = window.google?.accounts?.id
    if (!gis) throw new Error('gis')
    gis.initialize({
      client_id: clientId,
      callback: (resp: { credential?: string }) => {
        if (props.disabled) return
        if (resp?.credential) emit('credential', resp.credential)
      },
      ux_mode: 'popup',
      auto_select: false,
      itp_support: true,
    })
    gis.renderButton(alvo.value, {
      type: 'standard', theme: 'filled_black', size: 'large', shape: 'pill',
      text: props.texto, logo_alignment: 'left', width: 300, locale: 'pt-BR',
    })
  } catch {
    erro.value = 'Não foi possível carregar o login com Google agora.'
  }
})
</script>

<style scoped>
/* Ocupa a largura do form-item e centraliza o botão; nenhum fundo próprio —
   o que se vê é só o botão do Google (tema filled_black). O wrapper que o GIS
   injeta em volta do iframe também fica transparente. */
.google-login { width: 100%; display: flex; flex-direction: column; align-items: center; gap: 6px; background: transparent; }
.google-login-alvo { width: 100%; min-height: 44px; display: flex; justify-content: center; background: transparent; }
.google-login-alvo :deep(div) { background: transparent !important; }
/* A página declara color-scheme: dark (index.html); o iframe do Google é um
   documento claro. Esquemas diferentes fazem o navegador renderizar o iframe
   OPACO, com fundo branco em volta da pílula. Igualar o esquema no elemento
   do iframe devolve a transparência. */
.google-login-alvo :deep(iframe) { color-scheme: light; background: transparent !important; }
.google-login-erro { font-size: 0.8rem; text-align: center; }
</style>
