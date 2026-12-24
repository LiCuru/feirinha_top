<template>
  <!--
    Cadastro fiscal — "Qual destes você tem?" (nunca "você emite nota?").
    O perfil fiscal é DERIVADO da escolha + documentos (mesma regra do
    servidor, em utils/documentosFiscais.ts) e mostrado ao vivo. O PUT vai para
    `endpoint` (perfil próprio ou grupo). Texto fixo D30 abaixo da pergunta.
  -->
  <div class="cadastro-fiscal">
    <!-- Enquanto o cadastro salvo não chegou, nada marcado como se fosse
         resposta: spinner curto, o form aparece com o valor real.
         D161 (2026-12-20): a opção "Nenhum — só CPF" saiu. Para vender é
         preciso MEI, Inscrição Estadual ou CNPJ. -->
    <n-spin v-if="carregando" size="small" />
    <template v-else>
    <n-radio-group v-model:value="opcao" :disabled="somenteLeitura || saving" name="cadastro-fiscal">
      <n-space vertical size="small">
        <n-radio value="mei">MEI</n-radio>
        <n-radio value="ie">Inscrição Estadual de produtor rural</n-radio>
        <n-radio value="cnpj">CNPJ (cooperativa, empresa, agroindústria)</n-radio>
      </n-space>
    </n-radio-group>

    <div v-if="opcao === 'mei' || opcao === 'cnpj'" class="campos">
      <!-- Máscara ENQUANTO digita (2026-11-27): 00.000.000/0000-00 vai se
           montando a cada dígito. Em 2026-10-10 a máscara tinha ido para o
           blur porque o teclado do Android embaralhava os dígitos; agora ela
           é aplicada direto no <input> nativo (ver aplicarMascaraCnpj), como
           no InputDecimalMascara, o que encerra a composição do teclado. -->
      <n-form-item label="CNPJ" :show-feedback="false">
        <n-input
          ref="cnpjInputRef"
          :value="cnpj"
          placeholder="00.000.000/0000-00"
          :input-props="{ inputmode: 'numeric' }"
          :disabled="somenteLeitura || saving"
          data-test="fiscal-cnpj"
          @update:value="aplicarMascaraCnpj"
        />
      </n-form-item>
      <!-- Consulta na Receita (2026-11-27): com o CNPJ completo e válido, o
           servidor busca o nome oficial e preenche a razão social (sem o CPF
           que vem embutido no nome do MEI). Os avisos não bloqueiam. -->
      <p v-if="consultandoCnpj" class="consulta-info" data-test="fiscal-cnpj-consultando">Buscando o nome na Receita…</p>
      <p v-for="aviso in avisosCnpj" :key="aviso" class="consulta-aviso" data-test="fiscal-cnpj-aviso">{{ aviso }}</p>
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
      <p v-if="razaoVeioDaReceita" class="consulta-info" data-test="fiscal-razao-receita">
        Preenchido com o nome que está na Receita. Confira e corrija se precisar.
      </p>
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
    <p v-else class="perfil-derivado" data-test="fiscal-sem-opcao">Marque uma opção. Para vender na feirinha é preciso ter um destes documentos.</p>

    <div class="texto-d30" role="note">
      <div class="aviso-titulo">
        <n-icon :size="20" aria-hidden="true"><ReceiptOutline /></n-icon>
        Nota fiscal e tributos
      </div>
      <p>
        Você é responsável pelos seus tributos e pela emissão da nota fiscal.
        A plataforma não emite nota de produto, não recolhe e não calcula imposto.
      </p>
      <p>
        Você precisa <strong>anexar a nota</strong> quando enviar por transportadora ou quando quem compra pedir.
      </p>
      <!-- Abre numa janela por cima (2026-12-23): ir para a página de ajuda
           apagava o que a pessoa já tinha digitado no "Quero vender". -->
      <button type="button" class="ajuda-link" data-test="fiscal-ajuda" aria-haspopup="dialog" @click="ajudaAberta = true">
        <n-icon :size="20" aria-hidden="true"><HelpCircleOutline /></n-icon>
        O que é isso?
      </button>
    </div>
    <n-modal v-model:show="ajudaAberta" preset="card" title="Nota fiscal na feirinha" style="width: 92vw; max-width: 560px;" data-test="fiscal-ajuda-janela">
      <AjudaNotaFiscalTexto para-vendedor />
    </n-modal>

    <!-- Grava sozinho assim que o cadastro fica válido (2026-10-10) — a opção
         e a UF na hora, os números logo depois de a pessoa parar de digitar.
         O botão volta (2026-10-25) e fica sempre à vista; só acende quando
         há algo válido ainda não gravado (o motivo, se inválido, aparece em
         vermelho acima). Sem ele, quem não sabia do Enter ficava sem saída. -->
    <div v-if="!somenteLeitura" class="acoes">
      <n-button v-if="!semBotao" strong
        type="primary"
        size="small"
        :disabled="!pendente"
        :loading="saving"
        data-test="fiscal-salvar"
        @click="agendarSalvar(0)"
      >Salvar</n-button>
      <span v-if="saving" class="respondido" data-test="fiscal-salvando">Salvando…</span>
      <!-- Nos formulários de "Quero vender" (semBotao) a data não aparece
           (retirada a pedido, 2026-12-23); em Configurações continua. -->
      <span v-else-if="respondido && respondidoEm && !semBotao" class="respondido" data-test="fiscal-respondido-em">Respondido em {{ respondidoEm }}</span>
    </div>
    </template>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, watch, nextTick, onBeforeUnmount } from 'vue'
import { useMessage, type NInput } from 'naive-ui'
import { HelpCircleOutline, ReceiptOutline } from '@vicons/ionicons5'
import { api } from '../utils/api'
import { useBackButtonClose } from '../utils/backButtonClose'
import AjudaNotaFiscalTexto from './AjudaNotaFiscalTexto.vue'
import {
  isValidCnpj, isValidIE, somenteDigitos, mascararCnpjInput, derivarPerfil,
  UFS, PERFIL_FISCAL_LABEL,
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

type Opcao = 'mei' | 'ie' | 'cnpj'
/** O que está na tela e pode ainda não ter sido gravado (D145). */
export interface RascunhoFiscal { opcao: Opcao | null; cnpj: string; razaoSocial: string; ie: string; uf: string | null }
/** null = ainda não respondeu: nenhuma opção marcada. */

const props = withDefaults(defineProps<{
  /** Endpoint do PUT/GET: '/auth/perfil/cadastro-fiscal' ou '/auth/grupos/:id/cadastro-fiscal'. */
  endpoint: string
  /** Valor inicial (se o pai já carregou); senão o form faz GET. */
  inicial?: CadastroFiscalDto | null
  somenteLeitura?: boolean
  /** CPF já gravado em Pix e vendas (só dígitos ou mascarado; '' = não
   *  informado). Ausente = a tela de fora não tem CPF a mostrar (grupo). */
  cpf?: string | null
  /** Sem o botão "Salvar" próprio: a tela de fora tem um botão só para tudo
   *  e chama `salvarAgora()` (formulário "Quero vender", 2026-12-13). */
  semBotao?: boolean
  /** Digitado antes de sair da página: entra por cima do que veio do servidor. */
  rascunho?: RascunhoFiscal | null
}>(), { inicial: null, rascunho: null, somenteLeitura: false, cpf: undefined, semBotao: false })

const emit = defineEmits<{ (e: 'salvo', dto: CadastroFiscalDto): void }>()
const message = useMessage()
/** Janela do "O que é isso?": o botão voltar do celular fecha só ela. */
const ajudaAberta = ref(false)
useBackButtonClose(ajudaAberta)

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
// Máscara do CNPJ enquanto digita. O n-input segura a digitação enquanto o
// teclado está "compondo" (Samsung/Android compõe até dígito), então ouvimos
// também o `input` nativo e reescrevemos o <input> na hora. O cursor volta
// para depois do mesmo número de dígitos que tinha antes — dá para corrigir
// um dígito no meio sem o cursor pular para o fim.
const cnpjInputRef = ref<InstanceType<typeof NInput> | null>(null)
function cnpjEl(): HTMLInputElement | undefined {
  return cnpjInputRef.value?.inputElRef as HTMLInputElement | undefined
}
function aplicarMascaraCnpj(texto: string) {
  const el = cnpjEl()
  const focado = !!el && document.activeElement === el
  const cursor = focado && el.value === texto ? (el.selectionStart ?? texto.length) : texto.length
  const digitosAntes = Math.min(somenteDigitos(texto.slice(0, cursor)).length, 14)
  const mascarado = mascararCnpjInput(texto)
  cnpj.value = mascarado
  void consultarCnpjNaReceita()
  // Posição logo depois do N-ésimo dígito; no fim do texto, fica no fim.
  let pos = 0
  for (let vistos = 0; pos < mascarado.length && vistos < digitosAntes; pos++) {
    if (/\d/.test(mascarado[pos] ?? '')) vistos++
  }
  if (digitosAntes >= somenteDigitos(mascarado).length) pos = mascarado.length
  const realinhar = () => {
    const e = cnpjEl()
    if (!e) return
    if (e.value !== cnpj.value) e.value = cnpj.value
    if (document.activeElement === e) e.setSelectionRange(pos, pos)
  }
  realinhar()
  void nextTick(realinhar)
}
function onCnpjNativeInput(ev: Event) {
  const el = ev.target as HTMLInputElement | null
  if (el && el.value !== cnpj.value) aplicarMascaraCnpj(el.value)
}
// O campo só existe com MEI/CNPJ marcado: liga o ouvinte quando ele aparece.
let cnpjElOuvido: HTMLInputElement | undefined
watch(cnpjInputRef, () => {
  cnpjElOuvido?.removeEventListener('input', onCnpjNativeInput)
  cnpjElOuvido = cnpjEl()
  cnpjElOuvido?.addEventListener('input', onCnpjNativeInput)
}, { flush: 'post' })
onBeforeUnmount(() => cnpjElOuvido?.removeEventListener('input', onCnpjNativeInput))
// Consulta do CNPJ na Receita para preencher a razão social (2026-11-27).
// Só dispara quando a PESSOA digita (não ao abrir um cadastro já salvo) e o
// CNPJ está completo e com os dígitos verificadores certos. Preenche a razão
// social se ela estiver vazia ou ainda for a que o sistema preencheu antes —
// o que a pessoa digitou nunca é trocado. Falha da consulta não atrapalha: o
// campo fica como está e a pessoa digita.
interface ConsultaReceita { cnpj: string; razao_social: string | null; mei: boolean | null; situacao: string | null; situacao_ativa: boolean | null; naoEncontrado?: boolean }
const consultaReceita = ref<ConsultaReceita | null>(null)
const consultandoCnpj = ref(false)
/** O último nome que o sistema preencheu sozinho ('' = nenhum). */
const razaoPreenchida = ref('')
let cnpjConsultado = ''
let consultasEmVoo = 0
async function consultarCnpjNaReceita() {
  const digitos = somenteDigitos(cnpj.value)
  if (digitos !== consultaReceita.value?.cnpj) consultaReceita.value = null
  if (props.somenteLeitura || !isValidCnpj(digitos) || digitos === cnpjConsultado) return
  cnpjConsultado = digitos
  consultasEmVoo++
  consultandoCnpj.value = true
  try {
    const r = await api.get(`/auth/cadastro-fiscal/consulta-cnpj/${digitos}`)
    if (somenteDigitos(cnpj.value) !== digitos) return
    if (r.status === 404) {
      consultaReceita.value = { cnpj: digitos, razao_social: null, mei: null, situacao: null, situacao_ativa: null, naoEncontrado: true }
      return
    }
    if (!r.ok) { cnpjConsultado = ''; return }
    const b = await r.json()
    consultaReceita.value = {
      cnpj: digitos,
      razao_social: typeof b?.razao_social === 'string' ? b.razao_social : null,
      mei: typeof b?.mei === 'boolean' ? b.mei : null,
      situacao: typeof b?.situacao === 'string' ? b.situacao : null,
      situacao_ativa: typeof b?.situacao_ativa === 'boolean' ? b.situacao_ativa : null,
    }
    const nome = consultaReceita.value.razao_social?.slice(0, 120) ?? ''
    const atual = razaoSocial.value.trim()
    if (nome && (!atual || atual === razaoPreenchida.value)) {
      razaoSocial.value = nome
      razaoPreenchida.value = nome
      agendarSalvar(0)
    }
  } catch {
    // sem rede ou serviço fora: a pessoa digita a razão social como antes
    if (cnpjConsultado === digitos) cnpjConsultado = ''
  } finally {
    consultandoCnpj.value = --consultasEmVoo > 0
  }
}
/** A razão social na tela é a que o sistema trouxe da Receita. */
const razaoVeioDaReceita = computed(() => !!razaoPreenchida.value && razaoSocial.value.trim() === razaoPreenchida.value)
/** Avisos do que a Receita diz sobre o CNPJ digitado — informam, não bloqueiam. */
const avisosCnpj = computed<string[]>(() => {
  const c = consultaReceita.value
  if (!c || c.cnpj !== somenteDigitos(cnpj.value)) return []
  if (c.naoEncontrado) return ['Não encontramos este CNPJ na Receita. Confira os dígitos.']
  const avisos: string[] = []
  if (opcao.value === 'mei' && c.mei === false) avisos.push('Na Receita este CNPJ não aparece como MEI. Se for empresa ou cooperativa, marque "CNPJ".')
  if (opcao.value === 'cnpj' && c.mei === true) avisos.push('Na Receita este CNPJ é de MEI. Se for o seu caso, marque "MEI".')
  if (c.situacao_ativa === false) avisos.push(`Na Receita a situação deste CNPJ é "${c.situacao}".`)
  return avisos
})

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
/** JSON do último cadastro gravado; null = nunca respondeu. */
const ultimoSalvo = ref<string | null>(null)

function aplicar(dto: CadastroFiscalDto | null) {
  if (!dto) return
  carregando.value = false
  respondido.value = dto.respondido
  respondidoEm.value = dto.perfil_fiscal_em ? new Date(dto.perfil_fiscal_em).toLocaleDateString('pt-BR') : null
  // Só sobrescreve o que o servidor TEM: trocar de opção não apaga o CNPJ/IE
  // digitados — um toque errado no rádio se desfaz marcando a opção de volta.
  if (dto.cnpj) cnpj.value = mascararCnpjInput(dto.cnpj)
  if (dto.razao_social) razaoSocial.value = dto.razao_social
  if (dto.inscricao_estadual) ie.value = somenteDigitos(dto.inscricao_estadual)
  if (dto.inscricao_estadual_uf) uf.value = dto.inscricao_estadual_uf
  if (dto.cnpj) opcao.value = dto.mei ? 'mei' : 'cnpj'
  else if (dto.inscricao_estadual) opcao.value = 'ie'
  // Cadastro antigo "só CPF" (D161): volta como não respondido, sem opção marcada.
  else opcao.value = null
  ultimoSalvo.value = dto.respondido ? JSON.stringify(payloadDeDto(dto)) : null
}

watch(() => props.inicial, (v) => aplicar(v), { immediate: true })

if (!props.inicial) {
  void (async () => {
    try {
      const r = await api.get(props.endpoint)
      if (r.ok) aplicar(await r.json())
    } catch { /* sem rede: o form fica em branco */ }
    finally {
      const d = props.rascunho
      // Rascunho antigo com a opção "nenhum", que não existe mais, é ignorado.
      if (d?.opcao && ['mei', 'ie', 'cnpj'].includes(d.opcao)) {
        cnpj.value = d.cnpj; razaoSocial.value = d.razaoSocial; ie.value = d.ie; uf.value = d.uf
        opcao.value = d.opcao
      }
      carregando.value = false
    }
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

/**
 * Grava já o que estiver pendente (sem esperar o atraso da digitação) e diz
 * se o cadastro ficou respondido. Para a tela que tem um botão só para tudo.
 */
async function salvarAgora(): Promise<boolean> {
  if (salvarTimer) { clearTimeout(salvarTimer); salvarTimer = null }
  await salvar()
  return respondido.value && !erroLocal.value && !erroServidor.value
}

const lerRascunho = (): RascunhoFiscal => ({ opcao: opcao.value, cnpj: cnpj.value, razaoSocial: razaoSocial.value, ie: ie.value, uf: uf.value })

defineExpose({ perfilDerivado, erroLocal, respondido, salvarAgora, lerRascunho })
</script>

<style scoped>
.cadastro-fiscal { display: flex; flex-direction: column; gap: 10px; }
.campos { display: flex; flex-direction: column; gap: 6px; padding-left: 4px; }
.erro { color: #d03050; font-size: 0.85rem; margin: 0; }
.perfil-derivado { margin: 0; font-size: 0.9rem; }
.texto-d30 {
  padding: 14px;
  border: 1px solid color-mix(in srgb, var(--janela-destaque) 28%, transparent);
  border-radius: 12px;
  background: color-mix(in srgb, var(--janela-destaque) 6%, transparent);
  text-align: left;
  font-size: .9rem;
  line-height: 1.5;
}
.aviso-titulo, .ajuda-link {
  display: flex;
  align-items: center;
  gap: 7px;
  color: var(--janela-destaque);
  font-weight: 600;
}
.aviso-titulo { margin-bottom: 8px; font-size: .96rem; }
.ajuda-link {
  margin: 14px auto 0;
  min-height: 44px;
  padding: 8px 18px;
  border: 1px solid currentColor;
  border-radius: 24px;
  background: color-mix(in srgb, currentColor 10%, transparent);
  cursor: pointer;
}
.ajuda-link:hover, .ajuda-link:active { background: color-mix(in srgb, currentColor 20%, transparent); }
.ajuda-link:focus-visible { outline: 2px solid currentColor; outline-offset: 3px; }
.acoes { display: flex; flex-direction: column; align-items: center; gap: 6px; }
.respondido { font-size: 0.8rem; color: #888; }
.consulta-info { font-size: 0.8rem; color: #888; margin: 0; }
.consulta-aviso { font-size: 0.85rem; color: #c77700; margin: 0; }
</style>
