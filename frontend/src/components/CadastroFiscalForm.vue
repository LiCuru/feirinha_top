<template>
  <!--
    Cadastro fiscal — "Qual destes você tem?" (nunca "você emite nota?").
    O perfil fiscal é DERIVADO da escolha + documentos (mesma regra do
    servidor, em utils/documentosFiscais.ts) e mostrado ao vivo. O PUT vai para
    `endpoint` (perfil próprio ou grupo). Texto fixo D30 abaixo da pergunta.
  -->
  <div class="cadastro-fiscal">
    <!-- Enquanto o cadastro salvo não chegou, nada de "Nenhum" marcado como se
         fosse resposta: spinner curto, o form aparece com o valor real. -->
    <n-spin v-if="carregando" size="small" />
    <template v-else>
    <n-radio-group v-model:value="opcao" :disabled="somenteLeitura || saving" name="cadastro-fiscal">
      <n-space vertical size="small">
        <n-radio value="nenhum">Nenhum — só CPF (produtor ou artesão informal)</n-radio>
        <n-radio value="mei">MEI</n-radio>
        <n-radio value="ie">Inscrição Estadual de produtor rural</n-radio>
        <n-radio value="cnpj">CNPJ (cooperativa, empresa, agroindústria)</n-radio>
      </n-space>
    </n-radio-group>

    <div v-if="opcao === 'mei' || opcao === 'cnpj'" class="campos">
      <!-- Máscara só ao SAIR do campo (2026-10-10). Reescrever o valor a cada
           tecla (campo controlado + máscara) embaralhava dígitos com o teclado
           do Android — o IME recompunha o texto por cima do valor trocado e
           sobrava um CNPJ "inválido" que a pessoa não tinha digitado. Enquanto
           digita, entra só dígito e separador, até 14 dígitos. -->
      <n-form-item label="CNPJ" :show-feedback="false">
        <n-input
          v-model:value="cnpj"
          placeholder="00.000.000/0000-00"
          :input-props="{ inputmode: 'numeric' }"
          :allow-input="permiteCnpj"
          :disabled="somenteLeitura || saving"
          data-test="fiscal-cnpj"
          @blur="cnpj = mascararCnpjInput(cnpj)"
        />
      </n-form-item>
      <!-- A razão social grava no Enter ou ao sair do campo (2026-10-10 /
           2026-10-25): é texto livre, e gravar a cada pausa mandava nomes
           pela metade; só no Enter, quem saía do campo sem apertar não
           gravava nada. -->
      <n-form-item :label="opcao === 'mei' ? 'Nome do MEI (razão social)' : 'Razão social'" :show-feedback="false">
        <n-input
          v-model:value="razaoSocial"
          placeholder="Como está no cartão do CNPJ"
          :maxlength="120"
          :disabled="somenteLeitura || saving"
          data-test="fiscal-razao"
          @keydown.enter.prevent="agendarSalvar(0)"
          @blur="agendarSalvar(0)"
        />
      </n-form-item>
    </div>

    <div v-if="opcao === 'ie'" class="campos">
      <n-form-item label="UF" :show-feedback="false">
        <n-select v-model:value="uf" :options="ufOptions" :disabled="somenteLeitura || saving" style="width: 120px;" />
      </n-form-item>
      <n-form-item label="Inscrição Estadual" :show-feedback="false">
        <n-input
          v-model:value="ie"
          placeholder="só números"
          :input-props="{ inputmode: 'numeric' }"
          :allow-input="permiteIe"
          :disabled="somenteLeitura || saving"
          data-test="fiscal-ie"
          @blur="ie = somenteDigitos(ie).slice(0, 14)"
        />
      </n-form-item>
    </div>

    <p v-if="erroLocal" class="erro">{{ erroLocal }}</p>
    <p v-else-if="erroServidor" class="erro">{{ erroServidor }}</p>

    <p v-if="opcao" class="perfil-derivado">
      <strong>No site você fica como:</strong> {{ PERFIL_FISCAL_LABEL[perfilDerivado] }}
    </p>
    <p v-else class="perfil-derivado">Marque uma opção — se não tiver nenhum documento, marque "Nenhum".</p>

    <p class="texto-d30">
      {{ TEXTO_D30 }}
      <router-link :to="{ name: 'ajuda-nota-fiscal' }" class="ajuda-link">O que é isso?</router-link>
    </p>

    <!-- Grava sozinho assim que o cadastro fica válido (2026-10-10) — a opção
         e a UF na hora, os números logo depois de a pessoa parar de digitar.
         O botão volta (2026-10-25) e fica sempre à vista; só acende quando
         há algo válido ainda não gravado (o motivo, se inválido, aparece em
         vermelho acima). Sem ele, quem não sabia do Enter ficava sem saída. -->
    <div v-if="!somenteLeitura" class="acoes">
      <n-button strong
        type="primary"
        size="small"
        :disabled="!pendente"
        :loading="saving"
        data-test="fiscal-salvar"
        @click="agendarSalvar(0)"
      >Salvar</n-button>
      <span v-if="saving" class="respondido" data-test="fiscal-salvando">Salvando…</span>
      <span v-else-if="respondido && respondidoEm" class="respondido">Respondido em {{ respondidoEm }}</span>
    </div>
    </template>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, watch } from 'vue'
import { useMessage } from 'naive-ui'
import { api } from '../utils/api'
import {
  isValidCnpj, isValidIE, somenteDigitos, mascararCnpjInput, derivarPerfil,
  UFS, PERFIL_FISCAL_LABEL, TEXTO_D30,
} from '../utils/documentosFiscais'

/** Shape devolvido por GET/PUT …/cadastro-fiscal (documentos crus para o dono). */
export interface CadastroFiscalDto {
  perfil_fiscal: string
  perfil_fiscal_em: string | null
  respondido: boolean
  cnpj: string | null
  razao_social: string | null
  mei: boolean | null
  inscricao_estadual: string | null
  inscricao_estadual_uf: string | null
  grace_ate?: string | null
}

type Opcao = 'nenhum' | 'mei' | 'ie' | 'cnpj'
/** null = ainda não respondeu: nenhuma opção marcada (marcar 'Nenhum' é uma resposta). */

const props = withDefaults(defineProps<{
  /** Endpoint do PUT/GET: '/auth/perfil/cadastro-fiscal' ou '/auth/grupos/:id/cadastro-fiscal'. */
  endpoint: string
  /** Valor inicial (se o pai já carregou); senão o form faz GET. */
  inicial?: CadastroFiscalDto | null
  somenteLeitura?: boolean
}>(), { inicial: null, somenteLeitura: false })

const emit = defineEmits<{ (e: 'salvo', dto: CadastroFiscalDto): void }>()
const message = useMessage()

const opcao = ref<Opcao | null>(null)
/** true até o cadastro salvo chegar (via `inicial` ou pelo GET do endpoint). */
const carregando = ref(true)
const cnpj = ref('')
const razaoSocial = ref('')
const ie = ref('')
const uf = ref<string | null>('PR')
const saving = ref(false)
const erroServidor = ref<string | null>(null)
const respondido = ref(false)
const respondidoEm = ref<string | null>(null)

const ufOptions = UFS.map((u) => ({ label: u, value: u }))
/** Enquanto digita: dígitos e separadores do CNPJ, no máximo 14 dígitos. */
function permiteCnpj(v: string): boolean {
  return /^[\d./-]*$/.test(v) && somenteDigitos(v).length <= 14
}
/** Inscrição Estadual: só dígitos, no máximo 14. */
function permiteIe(v: string): boolean {
  return /^\d*$/.test(v) && v.length <= 14
}

/** O corpo do PUT que corresponde a um cadastro já gravado (para não regravar igual). */
function payloadDeDto(dto: CadastroFiscalDto) {
  const cnpjDigitos = dto.cnpj ? somenteDigitos(dto.cnpj) : ''
  const ieDigitos = dto.inscricao_estadual ? somenteDigitos(dto.inscricao_estadual) : ''
  return {
    cnpj: cnpjDigitos || null,
    razao_social: dto.razao_social?.trim() || null,
    mei: cnpjDigitos ? !!dto.mei : null,
    inscricao_estadual: ieDigitos || null,
    inscricao_estadual_uf: ieDigitos ? (dto.inscricao_estadual_uf ?? null) : null,
  }
}
/** JSON do último cadastro gravado; null = nunca respondeu (marcar "Nenhum" já é resposta). */
const ultimoSalvo = ref<string | null>(null)

function aplicar(dto: CadastroFiscalDto | null) {
  if (!dto) return
  carregando.value = false
  respondido.value = dto.respondido
  respondidoEm.value = dto.perfil_fiscal_em ? new Date(dto.perfil_fiscal_em).toLocaleDateString('pt-BR') : null
  // Só sobrescreve o que o servidor TEM: trocar para "Nenhum" (que zera os
  // documentos no servidor) não apaga o CNPJ/IE digitados — um toque errado
  // no rádio se desfaz marcando a opção de volta.
  if (dto.cnpj) cnpj.value = mascararCnpjInput(dto.cnpj)
  if (dto.razao_social) razaoSocial.value = dto.razao_social
  if (dto.inscricao_estadual) ie.value = somenteDigitos(dto.inscricao_estadual)
  if (dto.inscricao_estadual_uf) uf.value = dto.inscricao_estadual_uf
  if (dto.cnpj) opcao.value = dto.mei ? 'mei' : 'cnpj'
  else if (dto.inscricao_estadual) opcao.value = 'ie'
  else opcao.value = dto.respondido ? 'nenhum' : null
  ultimoSalvo.value = dto.respondido ? JSON.stringify(payloadDeDto(dto)) : null
}

watch(() => props.inicial, (v) => aplicar(v), { immediate: true })

if (!props.inicial) {
  void (async () => {
    try {
      const r = await api.get(props.endpoint)
      if (r.ok) aplicar(await r.json())
    } catch { /* sem rede: o form fica em branco */ }
    finally { carregando.value = false }
  })()
}

/** Documentos efetivos (a opção escolhida zera o resto). */
const docs = computed(() => ({
  cnpj: opcao.value === 'mei' || opcao.value === 'cnpj' ? somenteDigitos(cnpj.value) : '',
  mei: opcao.value === 'mei',
  inscricaoEstadual: opcao.value === 'ie' ? somenteDigitos(ie.value) : '',
  uf: opcao.value === 'ie' ? (uf.value ?? '') : '',
  razaoSocial: opcao.value === 'mei' || opcao.value === 'cnpj' ? razaoSocial.value.trim() : '',
}))

/** Perfil que a opção escolhida vai virar (mesma derivação do servidor, pela
 *  intenção — antes mesmo de o documento estar digitado). */
const perfilDerivado = computed(() => {
  if (opcao.value === 'mei') return 'mei_dispensado_pf' as const
  if (opcao.value === 'cnpj') return 'obrigado_sempre' as const
  if (opcao.value === 'ie') return 'produtor_ie' as const
  return derivarPerfil({})
})

/** Validação local (DV) — o servidor valida de novo. */
const erroLocal = computed<string | null>(() => {
  const d = docs.value
  if (opcao.value === 'mei' || opcao.value === 'cnpj') {
    if (!d.cnpj) return 'Informe o CNPJ'
    if (!isValidCnpj(d.cnpj)) return 'CNPJ inválido (confira os dígitos)'
    if (!d.razaoSocial) return opcao.value === 'mei' ? 'Informe o nome do MEI' : 'Informe a razão social'
  }
  if (opcao.value === 'ie') {
    if (!d.uf) return 'Informe a UF'
    if (!d.inscricaoEstadual) return 'Informe a Inscrição Estadual'
    if (!isValidIE(d.uf, d.inscricaoEstadual)) return d.uf === 'PR' ? 'Inscrição Estadual inválida (PR: 10 dígitos com verificador)' : 'Inscrição Estadual inválida'
  }
  return null
})

function payloadAtual() {
  const d = docs.value
  return {
    cnpj: d.cnpj || null,
    razao_social: d.razaoSocial || null,
    mei: d.cnpj ? d.mei : null,
    inscricao_estadual: d.inscricaoEstadual || null,
    inscricao_estadual_uf: d.uf || null,
  }
}

/** Há um cadastro válido na tela que ainda não foi gravado. */
const pendente = computed(() =>
  !carregando.value && !!opcao.value && !erroLocal.value
  && JSON.stringify(payloadAtual()) !== ultimoSalvo.value)

// Grava sozinho (2026-10-10): só quando o cadastro está válido
// (erroLocal nulo) e diferente do último gravado. Opção e UF disparam na
// hora; CNPJ e IE esperam 700 ms depois da última tecla; a razão social só
// grava no Enter (texto livre: a cada pausa mandava o nome pela metade).
// `sequencia` descarta a resposta de um PUT antigo que chegue depois de um
// mais novo. Em falha, o erro fica inline e os campos ficam como estão —
// a próxima mudança tenta de novo.
let sequencia = 0
let salvarTimer: ReturnType<typeof setTimeout> | null = null
function agendarSalvar(atrasoMs: number) {
  if (carregando.value || props.somenteLeitura) return
  if (salvarTimer) clearTimeout(salvarTimer)
  salvarTimer = setTimeout(() => { salvarTimer = null; void salvar() }, atrasoMs)
}
watch([opcao, uf], () => agendarSalvar(0))
watch([cnpj, ie], () => agendarSalvar(700))

async function salvar() {
  if (!opcao.value || erroLocal.value) return
  const payload = payloadAtual()
  const chave = JSON.stringify(payload)
  if (chave === ultimoSalvo.value) return
  const minha = ++sequencia
  saving.value = true
  erroServidor.value = null
  try {
    const r = await api.put(props.endpoint, payload)
    const body = await r.json().catch(() => ({}))
    if (minha !== sequencia) return
    if (!r.ok) { erroServidor.value = body?.error ?? 'Falha ao salvar o cadastro fiscal'; return }
    aplicar(body)
    message.success('Cadastro fiscal salvo')
    emit('salvo', body)
  } catch {
    if (minha === sequencia) erroServidor.value = 'Erro de conexão'
  } finally {
    if (minha === sequencia) saving.value = false
  }
}

defineExpose({ perfilDerivado, erroLocal, respondido })
</script>

<style scoped>
.cadastro-fiscal { display: flex; flex-direction: column; gap: 10px; }
.campos { display: flex; flex-direction: column; gap: 6px; padding-left: 4px; }
.erro { color: #d03050; font-size: 0.85rem; margin: 0; }
.perfil-derivado { margin: 0; font-size: 0.9rem; }
.texto-d30 { margin: 0; font-size: 0.82rem; color: #666; line-height: 1.35; }
.ajuda-link { margin-left: 4px; }
.acoes { display: flex; flex-direction: column; align-items: center; gap: 6px; }
.respondido { font-size: 0.8rem; color: #888; }
</style>
