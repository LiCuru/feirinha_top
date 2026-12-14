<template>
  <!--
    O caminho de quem quer pegar corridas (D125, 2026-12-11), usado na página
    de cadastro de entregador (/entregador) e na página da corrida. Sem
    conta: entrar ou criar conta, com volta para cá (`voltar`). Com conta: o
    nome, o CPF e o documento de identidade, os três na mesma tela.

    Quando a pessoa completa os três NESTA visita, abre o modal "dados
    enviados": diz que ela será avisada, convida a ligar as notificações do
    aparelho e, ao fechar, avisa a página (`concluido`), que leva ao início.
  -->
  <div class="pe" data-test="passos-entregador">
    <template v-if="!logada">
      <p class="pe-texto">Para pegar corridas é preciso ter conta na {{ NOME_DA_FEIRINHA }} e um documento de identidade conferido pela moderação.</p>
      <router-link :to="{ name: 'login', query: { redirect: voltar } }" class="pe-botao" data-test="pe-entrar">Entrar ou criar conta</router-link>
    </template>
    <template v-else-if="voce">
      <!-- O nome é cadastrado aqui mesmo. Campo digitado tem botão Salvar. -->
      <div class="pe-campo">
        <label class="pe-rotulo" for="pe-nome">Seu nome completo</label>
        <div class="pe-linha">
          <n-input
            v-model:value="nome"
            :input-props="{ id: 'pe-nome', autocomplete: 'name' }"
            placeholder="Como está no seu documento"
            maxlength="255"
            :disabled="salvando"
            data-test="pe-nome"
            @keydown.enter.prevent="salvarNome"
          />
          <n-button type="primary" :loading="salvando" :disabled="!podeSalvar" data-test="pe-nome-salvar" @click="salvarNome">Salvar</n-button>
        </div>
        <span v-if="erroNome" class="pe-erro" data-test="pe-nome-erro">{{ erroNome }}</span>
        <span v-else-if="voce.nome && !mudou" class="pe-ok" data-test="pe-nome-ok">✓ Nome salvo. É ele que quem vende e quem compra vão ver.</span>
        <span v-else class="pe-dica">É o nome que quem vende e quem compra vão ver.</span>
      </div>
      <!-- CPF: é o que identifica a pessoa; a moderação confere com o do documento. -->
      <div class="pe-campo">
        <label class="pe-rotulo">Seu CPF</label>
        <div class="pe-linha">
          <InputCpf
            v-model:value="cpf"
            :disabled="salvandoCpf"
            data-test="pe-cpf"
            @keydown.enter.prevent="salvarCpf"
          />
          <n-button type="primary" :loading="salvandoCpf" :disabled="!podeSalvarCpf" data-test="pe-cpf-salvar" @click="salvarCpf">Salvar</n-button>
        </div>
        <span v-if="erroCpf" class="pe-erro" data-test="pe-cpf-erro">{{ erroCpf }}</span>
        <span v-else-if="voce.cpf && !cpfMudou" class="pe-ok" data-test="pe-cpf-ok">✓ CPF salvo. Só a moderação o vê, para conferir com o documento.</span>
        <span v-else class="pe-dica">Só a moderação vê o seu CPF, para conferir com o documento.</span>
      </div>
      <EnviarIdentidade
        :status-inicial="voce.identidade"
        :motivo-inicial="voce.identidade_motivo"
        @mudou="aoMudar"
      />
    </template>

    <!-- Tudo enviado nesta visita: confirma, convida às notificações e, ao fechar, vai ao início. -->
    <n-modal
      :show="enviado"
      preset="card"
      title="Dados enviados"
      style="width: min(92vw, 440px);"
      size="small"
      :bordered="false"
      :mask-closable="false"
      data-test="pe-enviado"
      @update:show="(v: boolean) => { if (!v) fechar() }"
    >
      <div class="pe-modal">
        <p class="pe-texto" data-test="pe-enviado-texto">
          Recebemos o seu nome, o seu CPF e o seu documento. A moderação vai conferir, e você será
          avisado quando for aprovado: pelo sino do aplicativo e por e-mail.
        </p>
        <template v-if="pushEstado === 'ligado'">
          <span class="pe-ok" data-test="pe-push-ligado">✓ As notificações deste aparelho estão ligadas: o aviso da aprovação chega aqui também.</span>
        </template>
        <template v-else-if="pushEstado === 'oferecer'">
          <p class="pe-texto">Quer ficar sabendo na hora, neste aparelho?</p>
          <n-button type="info" ghost block :loading="ativandoPush" data-test="pe-push-ativar" @click="ligarPush">Ativar notificações neste aparelho</n-button>
        </template>
        <span v-else-if="pushEstado === 'negado'" class="pe-dica" data-test="pe-push-negado">
          As notificações estão bloqueadas neste navegador. Você será avisado por e-mail e pelo sino do aplicativo.
        </span>
        <div class="pe-acoes">
          <n-button type="primary" data-test="pe-enviado-fechar" @click="fechar">Ir para o início</n-button>
        </div>
      </div>
    </n-modal>
  </div>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { NButton, NInput, NModal } from 'naive-ui'
import InputCpf from './InputCpf.vue'
import { isValidCpf, somenteDigitos } from '../utils/documentosFiscais'
import { ativarPush, pushPermissao, pushSuportado } from '../utils/push'
import { NOME_DA_FEIRINHA } from '../utils/nomeDaFeirinha'
import { api } from '../utils/api'
import EnviarIdentidade from './EnviarIdentidade.vue'
import type { Entregador } from '../utils/motoboy'

const props = defineProps<{ logada: boolean; voce: Entregador | null; voltar: string }>()
const emit = defineEmits<{
  /** O nome, o CPF ou o documento mudou: a página lê de novo o estado de quem está logado. */
  (e: 'mudou'): void
  /** A pessoa fechou o modal "dados enviados": a página a leva ao início. */
  (e: 'concluido'): void
}>()

const nome = ref(props.voce?.nome ?? '')
const salvando = ref(false)
const erroNome = ref('')
// O nome chega depois (a página carrega o estado): preenche sem apagar o que a pessoa já digitou.
watch(() => props.voce?.nome, (n) => { if (n && !nome.value.trim()) nome.value = n })

const mudou = computed(() => nome.value.trim() !== (props.voce?.nome ?? ''))
const podeSalvar = computed(() => !salvando.value && nome.value.trim().length >= 2 && mudou.value)

async function salvarNome() {
  if (!podeSalvar.value) return
  salvando.value = true
  erroNome.value = ''
  try {
    const r = await api.put('/auth/profile/nome', { nome: nome.value.trim() })
    const body = await r.json().catch(() => ({}))
    if (!r.ok) { erroNome.value = body?.error ?? body?.details?.[0] ?? 'Não foi possível salvar o nome'; return }
    aoMudar()
  } catch { erroNome.value = 'Sem conexão. Tente de novo.' }
  finally { salvando.value = false }
}

// ── CPF ──────────────────────────────────────────────────────────────────
const cpf = ref(props.voce?.cpf ?? '')
const salvandoCpf = ref(false)
const erroCpf = ref('')
watch(() => props.voce?.cpf, (c) => { if (c && !somenteDigitos(cpf.value)) cpf.value = c })
const cpfMudou = computed(() => somenteDigitos(cpf.value) !== (props.voce?.cpf ?? ''))
const podeSalvarCpf = computed(() => !salvandoCpf.value && somenteDigitos(cpf.value).length === 11 && cpfMudou.value)

async function salvarCpf() {
  if (!podeSalvarCpf.value) return
  const d = somenteDigitos(cpf.value)
  if (!isValidCpf(d)) { erroCpf.value = 'CPF inválido (confira os dígitos)'; return }
  salvandoCpf.value = true
  erroCpf.value = ''
  try {
    const r = await api.put('/auth/profile/recebimento', { cpf: d })
    const body = await r.json().catch(() => ({}))
    if (!r.ok) { erroCpf.value = body?.error ?? body?.details?.[0] ?? 'Não foi possível salvar o CPF'; return }
    aoMudar()
  } catch { erroCpf.value = 'Sem conexão. Tente de novo.' }
  finally { salvandoCpf.value = false }
}

// ── "Dados enviados" ─────────────────────────────────────────────────────
// Só abre para quem completou algo NESTA visita (salvou nome ou CPF, ou
// enviou o documento) e ficou com os três prontos e o documento em análise.
// Quem volta à página com tudo já enviado vê o estado na própria tela.
let agiuNestaVisita = false
const enviado = ref(false)
let jaMostrou = false
const ativandoPush = ref(false)
const pushEstado = ref<'ligado' | 'oferecer' | 'negado' | 'sem'>('sem')

function lerPush() {
  if (!pushSuportado()) { pushEstado.value = 'sem'; return }
  const p = pushPermissao()
  pushEstado.value = p === 'granted' ? 'ligado' : p === 'denied' ? 'negado' : 'oferecer'
}

function aoMudar() {
  agiuNestaVisita = true
  emit('mudou')
}

watch(() => props.voce, (v) => {
  if (!v || jaMostrou || !agiuNestaVisita) return
  if (v.nome && v.cpf && v.identidade === 'pendente') {
    jaMostrou = true
    lerPush()
    enviado.value = true
  }
}, { deep: true })

// Pedido de permissão sempre a partir do toque no botão (ver utils/push.ts).
async function ligarPush() {
  if (ativandoPush.value) return
  ativandoPush.value = true
  try {
    const r = await ativarPush()
    pushEstado.value = r === 'ok' ? 'ligado' : r === 'negado' ? 'negado' : 'oferecer'
  } finally { ativandoPush.value = false }
}

function fechar() {
  if (!enviado.value) return
  enviado.value = false
  emit('concluido')
}
</script>

<style scoped>
.pe { display: flex; flex-direction: column; gap: 14px; }
.pe-texto { font-size: 0.9rem; line-height: 1.5; margin: 0; }
.pe-botao { display: block; text-align: center; padding: 10px; border: 1px solid #70c0e8; border-radius: 6px; color: #70c0e8; font-weight: 600; text-decoration: none; }
.pe-campo { display: flex; flex-direction: column; gap: 6px; }
.pe-rotulo { font-size: 0.9rem; font-weight: 600; }
.pe-linha { display: flex; gap: 8px; align-items: center; }
.pe-dica { font-size: 0.85rem; opacity: 0.75; }
.pe-ok { font-size: 0.85rem; color: #63e2b7; }
.pe-erro { font-size: 0.85rem; color: #e88080; }
.pe-modal { display: flex; flex-direction: column; gap: 12px; }
.pe-acoes { display: flex; justify-content: flex-end; }
</style>
