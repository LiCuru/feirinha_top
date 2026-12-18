<template>
  <!--
    O PORTÃO da lente: agir em nome de um grupo exige o documento de
    identidade APROVADO pela moderação. Este modal abre sozinho sempre que a
    lente está ativa e a identidade não está aprovada — e não fecha por
    máscara/Esc: as saídas são enviar o documento ou sair da lente. O servidor
    tem a trava de verdade (resolveGrupoContexto → 403); aqui é a porta que se
    explica e coleta o documento.

    Estados: nenhum → formulário de envio; pendente → "em análise" (com
    atualizar); rejeitada → motivo + reenviar. Aprovada → o modal nem abre.
    A aprovação chega em tempo real (notificação `identidade_aprovada` via
    SSE) — o modal se fecha sozinho quando o moderador aprova.
  -->
  <n-modal
    :show="mostrar"
    preset="card"
    style="width: 92vw; max-width: 440px;"
    :title="estado.status === 'pendente' ? 'Documento em avaliação' : 'Identidade necessária'"
    :closable="false"
    :mask-closable="false"
    :close-on-esc="false"
  >
    <!-- Depois do envio o texto muda de "o que fazer" para "onde está":
         repetir "é preciso enviar" para quem já enviou lê como se o arquivo
         tivesse se perdido. -->
    <p v-if="estado.status === 'pendente'" class="idg-texto" data-test="idg-texto-pendente">
      Recebemos seu documento. A avaliação está <strong>pendente de liberação</strong>
      pela moderação — enquanto isso, a lente de
      <strong>{{ grupoContexto?.nome ?? 'um grupo' }}</strong> fica fechada. Assim que for
      liberado, você recebe um aviso e este modal se fecha sozinho.
    </p>
    <p v-else class="idg-texto">
      <strong>{{ grupoContexto?.nome ?? 'Este grupo' }}</strong> vende pela feirinha. Para
      agir em nome dele é preciso enviar um documento de identidade (RG ou CNH — foto ou
      PDF) e aguardar a aprovação da moderação.
    </p>

    <!-- Rejeitado: o motivo antes de tudo, com o caminho de volta. -->
    <n-alert v-if="estado.status === 'rejeitada'" type="error" :show-icon="false" style="margin-bottom: 10px;" data-test="idg-rejeitada">
      Seu documento não foi aceito{{ estado.motivo ? `: ${estado.motivo}` : '' }}. Envie outro.
    </n-alert>

    <!-- Em análise -->
    <template v-if="estado.status === 'pendente'">
      <n-alert type="info" :show-icon="false" data-test="idg-pendente">
        📄 Documento enviado{{ estado.enviado_em ? ` em ${formatData(estado.enviado_em)}` : '' }} —
        <strong>avaliação pendente de liberação</strong>. Nada mais a fazer por enquanto.
      </n-alert>
      <n-space justify="center" style="margin-top: 12px;">
        <n-button size="small" :loading="carregando" data-test="idg-atualizar" @click="carregarStatus">Já fui aprovado — atualizar</n-button>
      </n-space>
    </template>

    <!-- Nenhum / rejeitado: enviar -->
    <template v-else>
      <!--
        Sem `capture`: ele força a câmera direto no Android e, junto com
        `accept` de PDF, o toque morria sem abrir nada. O seletor de arquivos
        já oferece câmera, galeria e arquivos — e RG/CNH digitais (gov.br)
        chegam como PDF. O input é acionado por ref, não por `label for`.
      -->
      <input
        ref="inputRef"
        type="file"
        accept="image/*,application/pdf"
        style="display: none;"
        :disabled="enviando"
        @change="enviar"
      />
      <n-button
        type="primary"
        block
        :loading="enviando"
        :disabled="enviando"
        data-test="idg-enviar"
        @click="inputRef?.click()"
      >
        📎 {{ estado.status === 'rejeitada' ? 'Enviar outro documento' : 'Enviar documento (foto ou PDF)' }}
      </n-button>
      <span v-if="erro" class="idg-erro" data-test="idg-erro">{{ erro }}</span>
    </template>

    <template #footer>
      <n-space justify="space-between" align="center">
        <span class="idg-sub">{{ estado.status === 'pendente' ? 'Até a liberação, a lente do grupo fica fechada.' : 'Sem o documento aprovado, a lente do grupo fica fechada.' }}</span>
        <n-button size="small" tertiary data-test="idg-sair" @click="sairDaLente">Sair da lente</n-button>
      </n-space>
    </template>
  </n-modal>

  <!-- Confirmação do envio (2026-12-14): janela própria, com um botão, em vez
       do aviso que some sozinho no canto da tela. -->
  <n-modal
    :show="enviado"
    preset="card"
    :mask-closable="false"
    :closable="false"
    title="Documento enviado"
    style="width: 92vw; max-width: 420px;"
    data-test="idg-confirmado"
  >
    <div class="idg-confirmado">
      <div class="idg-marca">✓</div>
      <p><strong>Recebemos o seu documento.</strong></p>
      <p>Ele foi para a moderação. Você recebe um aviso aqui no site quando a resposta sair.</p>
      <n-button type="primary" block data-test="idg-confirmado-ok" @click="enviado = false">Entendi</n-button>
    </div>
  </n-modal>
</template>

<script setup lang="ts">
import { ref, computed, watch, onMounted, onBeforeUnmount } from 'vue'
import { NModal, NAlert, NButton, NSpace } from 'naive-ui'
import { api } from '../utils/api'
import { prepararArquivoParaEnvio } from '../utils/imageCompression'
import { confirmarArquivo } from '../utils/confirmarArquivo'
import { grupoContexto, setGrupoContexto } from '../stores/GrupoContexto'
import { on as onRealtime } from '../utils/realtime'

/** `exigida`: a lente DESTE grupo pede a identidade? Só grupo que vende (D137). Servidor antigo não manda: vale como sim. */
interface Estado { status: 'nenhum' | 'pendente' | 'aprovada' | 'rejeitada'; enviado_em: string | null; motivo: string | null; exigida?: boolean }

const estado = ref<Estado>({ status: 'nenhum', enviado_em: null, motivo: null })
/** Só mostra depois da PRIMEIRA resposta — sem isso o modal piscaria a cada
 *  troca de lente enquanto o GET /auth/identidade está no ar. */
const statusCarregado = ref(false)
const carregando = ref(false)
const enviando = ref(false)
const erro = ref<string | null>(null)
/** Janela de confirmação logo depois do envio. */
const enviado = ref(false)
const inputRef = ref<HTMLInputElement | null>(null)

// Prestação de contas (lente de CONSULTA, D79/D107): quem só lê as contas do
// grupo da plataforma não age em nome dele, então não se pede documento — o
// servidor já não exige (resolveGrupoContextoConsulta). Até 2026-11-29 este
// portão aparecia mesmo assim e barrava a leitura.
const emConsulta = computed(() => grupoContexto.value?.consulta === true)
const mostrar = computed(() => !!grupoContexto.value && !emConsulta.value && statusCarregado.value && estado.value.exigida !== false && estado.value.status !== 'aprovada')

function formatData(s: string): string {
  const d = new Date(s)
  return Number.isNaN(d.getTime()) ? s : d.toLocaleDateString('pt-BR')
}

async function carregarStatus() {
  carregando.value = true
  try {
    const g = grupoContexto.value?.id
    const r = await api.get(g ? `/auth/identidade?grupo_id=${encodeURIComponent(g)}` : '/auth/identidade')
    if (r.ok) { estado.value = await r.json(); statusCarregado.value = true }
  } catch { /* rede fora: sem status não abre o modal; o 403 do servidor segura */ }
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
    estado.value = { ...data, exigida: true }
    enviado.value = true
  } catch (e) { erro.value = e instanceof Error && e.message ? `Não foi possível preparar ou enviar o arquivo: ${e.message}` : 'Erro de conexão' }
  finally { enviando.value = false }
}

function sairDaLente() {
  setGrupoContexto(null)
}

// Lente ligou (ou trocou de grupo) → consulta o estado. Desligou → nada.
watch(() => [grupoContexto.value?.id ?? null, emConsulta.value] as const, ([id, consulta]) => {
  if (id && !consulta) void carregarStatus()
}, { immediate: true })

// Aprovação/rejeição chega pelo sino em tempo real — reflete sem F5.
let offRealtime: (() => void) | null = null
onMounted(() => {
  offRealtime = onRealtime('notificacao', (n: any) => {
    // 'grupo_vendedor_autorizado': o grupo passou a vender, a lente dele passa a pedir a identidade.
    if (n?.tipo === 'identidade_aprovada' || n?.tipo === 'identidade_rejeitada' || n?.tipo === 'grupo_vendedor_autorizado') { if (grupoContexto.value) void carregarStatus() }
  })
})
onBeforeUnmount(() => { offRealtime?.() })
</script>

<style scoped>
.idg-texto { font-size: 0.9rem; line-height: 1.5; margin: 0 0 12px; }
.idg-sub { font-size: 0.78rem; opacity: 0.75; }
.idg-confirmado { display: flex; flex-direction: column; align-items: center; gap: 10px; text-align: center; }
.idg-confirmado p { margin: 0; line-height: 1.5; }
.idg-marca { width: 48px; height: 48px; border-radius: 50%; display: flex; align-items: center; justify-content: center; font-size: 1.6rem; color: #63e2b7; border: 2px solid #63e2b7; }
.idg-erro { display: block; margin-top: 8px; font-size: 0.8rem; color: #e88080; }
</style>
