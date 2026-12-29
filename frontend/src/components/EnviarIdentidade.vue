<template>
  <!--
    Envio do documento de identidade fora da lente de grupo (D125,
    2026-12-11): usado na página de cadastro de entregador e na página da
    corrida. É o mesmo documento e a mesma fila da moderação que o portão da
    lente usa (IdentidadeGate.vue); aqui ele aparece dentro da página, sem
    modal. Emite `mudou` a cada estado novo, para a página reagir.
  -->
  <div class="ei" data-test="enviar-identidade">
    <n-alert v-if="status === 'aprovada'" type="success" :show-icon="false" data-test="ei-aprovada">
      Documento de identidade aprovado.
    </n-alert>

    <template v-else-if="status === 'pendente'">
      <n-alert type="info" :show-icon="false" data-test="ei-pendente">
        Documento enviado{{ enviadoEm ? ` em ${formatData(enviadoEm)}` : '' }}. A moderação ainda vai conferir.
        Você recebe um aviso quando for aprovado.
      </n-alert>
      <PreviaDocumento v-if="previa" :previa="previa" />
      <n-button size="small" type="info" ghost :loading="carregando" data-test="ei-atualizar" @click="carregar">Já fui aprovado: atualizar</n-button>
    </template>

    <template v-else>
      <n-alert v-if="status === 'rejeitada'" type="error" :show-icon="false" data-test="ei-rejeitada">
        Seu documento não foi aceito{{ motivo ? `: ${motivo}` : '' }}. Envie outro.
      </n-alert>
      <p v-if="!compacto" class="ei-texto">
        Envie um documento de identidade com foto (RG ou CNH, foto ou PDF).
      </p>
      <!-- Sem `capture`: junto com PDF, o toque morria no Android (ver IdentidadeGate). -->
      <input ref="inputRef" type="file" accept="image/*,application/pdf" style="display: none;" :disabled="enviando" @change="enviar" />
      <n-button type="primary" :secondary="compacto" block :loading="enviando" :disabled="enviando" data-test="ei-enviar" @click="inputRef?.click()">
        <template v-if="compacto">Enviar RG ou CNH</template>
        <template v-else>📎 {{ status === 'rejeitada' ? 'Enviar outro documento' : 'Enviar documento (foto ou PDF)' }}</template>
      </n-button>
      <span v-if="compacto" class="ei-formatos">Foto ou PDF</span>
      <span v-if="erro" class="ei-erro" data-test="ei-erro">{{ erro }}</span>
    </template>
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted, onBeforeUnmount } from 'vue'
import { NAlert, NButton } from 'naive-ui'
import { api } from '../utils/api'
import { prepararArquivoParaEnvio } from '../utils/imageCompression'
import { confirmarArquivo } from '../utils/confirmarArquivo'
import { on as onRealtime } from '../utils/realtime'
import PreviaDocumento, { type PreviaDoDocumento } from './PreviaDocumento.vue'

export type StatusIdentidade = 'nenhum' | 'pendente' | 'aprovada' | 'rejeitada'

const props = withDefaults(defineProps<{
  compacto?: boolean
  /** Estado já conhecido pela página (evita uma chamada a mais). */
  statusInicial?: StatusIdentidade | null
  motivoInicial?: string | null
}>(), { statusInicial: null, motivoInicial: null })

const emit = defineEmits<{
  (e: 'mudou', status: StatusIdentidade): void
  /** O documento que acabou de ser enviado, para a tela de fora mostrar a prévia. */
  (e: 'enviado', previa: PreviaDoDocumento): void
}>()

/** Prévia do documento enviado NESTA visita (o arquivo fica no bucket privado; a foto vem do próprio aparelho). */
const previa = ref<PreviaDoDocumento | null>(null)

const status = ref<StatusIdentidade>(props.statusInicial ?? 'nenhum')
const motivo = ref<string | null>(props.motivoInicial)
const enviadoEm = ref<string | null>(null)
const carregando = ref(false)
const enviando = ref(false)
const erro = ref<string | null>(null)
const inputRef = ref<HTMLInputElement | null>(null)

function formatData(s: string): string {
  const d = new Date(s)
  return Number.isNaN(d.getTime()) ? s : d.toLocaleDateString('pt-BR')
}

function aplicar(e: { status: StatusIdentidade; enviado_em: string | null; motivo: string | null }) {
  const antes = status.value
  status.value = e.status
  enviadoEm.value = e.enviado_em
  motivo.value = e.motivo
  if (e.status !== antes) emit('mudou', e.status)
}

async function carregar() {
  carregando.value = true
  try {
    const r = await api.get('/auth/identidade')
    if (r.ok) aplicar(await r.json())
  } catch { /* sem rede: fica o estado que já estava na tela */ }
  finally { carregando.value = false }
}

async function enviar(e: Event) {
  const input = e.target as HTMLInputElement
  const file = input.files?.[0]
  input.value = ''
  if (!file) return
  // A pessoa vê a foto (ou o PDF) que escolheu e confirma antes de enviar,
  // como em todo envio de arquivo do aplicativo. "Escolher outro" não envia
  // nada: o botão de enviar continua na tela para escolher de novo.
  if (!(await confirmarArquivo(file, { titulo: 'Enviar este documento de identidade?', confirmar: 'É este, enviar' }))) return
  enviando.value = true
  erro.value = null
  try {
    const form = new FormData()
    const arquivo = await prepararArquivoParaEnvio(file)
    form.append('file', arquivo, arquivo.name)
    const r = await api.postForm('/auth/identidade/documento', form)
    const data = await r.json().catch(() => ({}))
    if (!r.ok) { erro.value = data?.error ?? 'Não foi possível enviar o documento'; return }
    if (previa.value?.url) URL.revokeObjectURL(previa.value.url)
    previa.value = { url: file.type.startsWith('image/') ? URL.createObjectURL(file) : null, nome: file.name }
    emit('enviado', previa.value)
    aplicar(data)
  } catch (e) { erro.value = e instanceof Error && e.message ? `Não foi possível preparar ou enviar o arquivo: ${e.message}` : 'Erro de conexão' }
  finally { enviando.value = false }
}

// A aprovação ou a recusa chegam pelo sino em tempo real.
let offRealtime: (() => void) | null = null
onMounted(() => {
  if (props.statusInicial == null) void carregar()
  offRealtime = onRealtime('notificacao', (n: { tipo?: string }) => {
    if (n?.tipo === 'identidade_aprovada' || n?.tipo === 'identidade_rejeitada') void carregar()
  })
})
onBeforeUnmount(() => { offRealtime?.() })
// A prévia não é revogada ao desmontar: a tela de fora (formulário do grupo) continua mostrando a mesma foto.
</script>

<style scoped>
.ei { display: flex; flex-direction: column; gap: 10px; align-items: stretch; }
.ei-formatos { color: #c4ccd1; font-size: .8rem; text-align: center; margin-top: -5px; }
.ei-texto { font-size: 0.9rem; line-height: 1.5; margin: 0; }
.ei-erro { font-size: 0.85rem; color: #e88080; }
</style>
