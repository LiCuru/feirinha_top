<template>
  <!--
    "Vender pelo grupo" (2026-12-13) — o irmão do "Quero vender na feirinha"
    (VendedorOnboarding.vue) para o GRUPO que ainda não tem a venda aprovada.

    Antes, quem tentava anunciar pelo grupo sem autorização via só um aviso
    mandando ir à página do grupo. Aqui fica tudo num lugar: o que falta ao
    grupo (endereço, chave Pix, forma de entrega, dia do repasse, cadastro
    fiscal), o que falta a quem pede (CPF e identidade) e UM botão que grava o
    que falta, na ordem, e manda o pedido para a moderação.

    Os dados vêm de GET /auth/grupos/:id/vendedor-autorizacao/status
    (`requisitos_grupo`, `requisitos_solicitante`) e são gravados pelos mesmos
    endpoints das Configurações do grupo. O que já está cumprido aparece com ✓.
  -->
  <n-modal :mask-closable="false"
    :show="show"
    preset="card"
    :title="grupoNome ? `Vender pelo grupo ${grupoNome}` : 'Vender pelo grupo'"
    style="width: 92vw; max-width: 560px;"
    @update:show="(v: boolean) => emit('update:show', v)"
  >
    <n-spin v-if="loading" style="width: 100%;" />
    <n-alert v-else-if="!st" type="error" :show-icon="false">Não foi possível carregar a situação do grupo. Feche e tente de novo.</n-alert>

    <template v-else>
      <!-- Já autorizado: nada a pedir; pode ainda faltar algo para anunciar. -->
      <n-alert v-if="st.autorizado" type="success" :show-icon="false" data-test="grupo-autorizado" style="margin-bottom: 12px;">
        O grupo já tem autorização para vender.
        <template v-if="faltaCampo"> Falta completar os dados abaixo para conseguir anunciar.</template>
      </n-alert>
      <!-- D136: a moderação pediu um documento ao grupo. Quem administra lê
           a mensagem, escolhe a foto (com prévia) e o pedido volta à fila. -->
      <n-alert v-else-if="statusPedido === 'aguardando_documento'" type="warning" :show-icon="false" data-test="grupo-doc-pedido" style="margin-bottom: 12px;">
        <div class="campo-titulo" style="margin-bottom: 4px;">A moderação pediu um documento do grupo</div>
        <div><strong>{{ st.ultima?.documento_pedido }}</strong></div>
        <p v-if="st.ultima?.documento_pedido_mensagem" class="doc-pedido-mensagem" data-test="grupo-doc-pedido-mensagem">{{ st.ultima.documento_pedido_mensagem }}</p>
        <template v-if="st.pode_solicitar">
          <p class="modal-sub" style="margin: 6px 0;">Tire uma foto nítida do documento e envie. Ela fica em área privada, só a moderação vê, e o pedido do grupo volta para a análise.</p>
          <input ref="inputDocPedido" type="file" accept="image/*,application/pdf" hidden data-test="grupo-doc-pedido-arquivo" @change="onPickDocumentoPedido" />
          <n-button type="primary" :loading="enviandoDocPedido" :disabled="enviandoDocPedido" data-test="grupo-doc-pedido-enviar" @click="inputDocPedido?.click()">Enviar foto do documento</n-button>
        </template>
        <p v-else class="modal-sub" style="margin: 6px 0 0;">Quem administra o grupo envia o documento.</p>
      </n-alert>
      <n-alert v-else-if="statusPedido === 'pendente'" type="info" :show-icon="false" data-test="grupo-pendente" style="margin-bottom: 12px;">
        O pedido do grupo está na fila da moderação. Vocês são avisados quando for revisado.
        <template v-if="faltaCampo"> Enquanto isso, dá para completar os dados abaixo.</template>
      </n-alert>
      <!-- Teste fechado (D100): só o grupo convidado pede. -->
      <n-alert v-else-if="inscricaoFechada" type="info" :show-icon="false" data-test="grupo-inscricao-fechada">
        <div class="campo-titulo" style="margin-bottom: 4px;">Inscrições fechadas durante o teste</div>
        A {{ NOME_DA_FEIRINHA }} está em fase de teste: por enquanto só vende o grupo que foi convidado.
      </n-alert>
      <n-alert v-else-if="!st.pode_solicitar" type="info" :show-icon="false" data-test="grupo-sem-permissao">
        O grupo ainda não tem autorização para vender. Só quem administra o grupo pode pedir.
      </n-alert>

      <template v-if="mostraFormulario">
        <div class="modal-intro">
          <p>Para o grupo vender na {{ NOME_DA_FEIRINHA }}, preencha o que falta abaixo e confirme tudo de uma vez, no botão do fim.</p>
        </div>

        <div class="form-central" data-test="grupo-onboarding-form">
          <!-- Quem pede responde pelo grupo: CPF e identidade (2026-10-26). -->
          <div v-if="podePedir && st.requisitos_solicitante" class="campo" :class="{ ok: solicitanteOk }">
            <div class="campo-titulo">Quem pede (você)</div>
            <template v-if="!solicitanteOk">
              <p v-if="!st.requisitos_solicitante.cpf_valido" class="passo-erro" data-test="grupo-falta-cpf">
                Falta o seu CPF. Informe em Configurações do seu perfil e volte aqui.
              </p>
              <p v-if="faltaIdentidade" class="passo-erro" data-test="grupo-falta-identidade">
                <template v-if="st.requisitos_solicitante.identidade === 'pendente'">O seu documento de identidade está em análise pela moderação. O pedido do grupo só sai depois da aprovação.</template>
                <template v-else-if="st.requisitos_solicitante.identidade === 'rejeitada'">O seu documento de identidade não foi aceito<template v-if="st.requisitos_solicitante.identidade_motivo">: {{ st.requisitos_solicitante.identidade_motivo }}</template>. Envie outro pelo aviso que aparece ao entrar no grupo.</template>
                <template v-else>Falta o seu documento de identidade. O site pede o envio ao entrar no grupo; quem já foi aprovada como vendedora não precisa enviar de novo.</template>
              </p>
              <n-button v-if="!st.requisitos_solicitante.cpf_valido" size="small" secondary @click="irParaPerfil">Ir para o meu perfil</n-button>
            </template>
          </div>

          <!-- Endereço do grupo: a origem das vendas. -->
          <div class="campo" :class="{ ok: req.endereco_definido }">
            <div class="campo-titulo">Endereço do grupo</div>
            <template v-if="!req.endereco_definido">
              <p class="modal-sub">É de onde os pedidos saem: define a cidade atendida e o remetente das etiquetas. Digite o CEP: o resto aparece sozinho.</p>
              <n-input :value="cepForm" :input-props="{ inputmode: 'numeric', autocomplete: 'postal-code' }" placeholder="CEP (00000-000)" :disabled="confirmando" :loading="buscandoCep" data-test="grupo-cep" @update:value="onCep" />
              <template v-if="enderecoDoCep">
                <n-input :value="enderecoDoCep.logradouro || '(CEP sem rua: escreva no campo de baixo)'" readonly data-test="grupo-rua" />
                <n-input :value="enderecoDoCep.bairro || '—'" readonly />
                <n-input :value="cidadeDoCep" readonly data-test="grupo-cidade" />
              </template>
              <n-input v-model:value="complementoForm" placeholder="Número e complemento" :maxlength="255" :disabled="confirmando" />
              <span v-if="erros.endereco" class="passo-erro" data-test="grupo-erro-endereco">{{ erros.endereco }}</span>
            </template>
          </div>

          <!-- Chave Pix do grupo: o dinheiro da venda do grupo entra nela. -->
          <div class="campo" :class="{ ok: req.pix_configurado }">
            <div class="campo-titulo">Chave Pix do grupo</div>
            <template v-if="!req.pix_configurado">
              <p class="modal-sub">É para ela que quem compra do grupo paga.</p>
              <n-select v-model:value="pixTipoForm" :options="PIX_TIPOS" placeholder="Tipo da chave" :disabled="confirmando" />
              <n-input v-model:value="pixForm" placeholder="Chave Pix do grupo" :maxlength="255" :disabled="confirmando" data-test="grupo-pix" />
              <span v-if="erros.pix" class="passo-erro" data-test="grupo-erro-pix">{{ erros.pix }}</span>
            </template>
          </div>

          <!-- Forma de entrega do grupo (D133). -->
          <div class="campo" :class="{ ok: req.entrega_configurada }">
            <div class="campo-titulo">Forma de entrega</div>
            <template v-if="!req.entrega_configurada">
              <p class="modal-sub">Marque ao menos uma: sem forma de entrega o grupo não anuncia.</p>
              <div v-if="req.despacho_sem_conta" class="aviso-despacho" data-test="grupo-despacho-sem-conta">
                O despacho por transportadora está ligado no grupo, mas a conta do Melhor Envio não está conectada, então ele não vale.
              </div>
              <div class="entrega-opcoes">
                <n-checkbox v-model:checked="retiradaForm" :disabled="confirmando" data-test="grupo-retirada">O comprador retira com o grupo</n-checkbox>
                <n-checkbox v-model:checked="entregaLocalForm" :disabled="confirmando" data-test="grupo-entrega-local">O grupo entrega na cidade</n-checkbox>
                <n-checkbox v-if="melhorEnvio.disponivel" v-model:checked="despachoForm" :disabled="confirmando" data-test="grupo-despacho">Despacho por transportadora (Melhor Envio)</n-checkbox>
              </div>
              <n-input-number v-if="entregaLocalForm" v-model:value="entregaLocalValorForm" :min="0" :step="1" placeholder="Taxa da entrega na cidade (R$)" :disabled="confirmando" style="width: 100%;" />
              <div v-if="despachoForm && melhorEnvio.disponivel" class="aviso-despacho" data-test="grupo-despacho-aviso">
                <template v-if="melhorEnvio.conectada">✓ A conta do Melhor Envio do grupo já está conectada. O despacho é ligado junto, ao confirmar.</template>
                <template v-else>
                  O despacho usa uma conta do Melhor Envio conectada AO GRUPO. Ela é conectada em
                  Configurações do grupo → Despacho por transportadora. Sem a conta conectada o
                  despacho não vale: se for a única forma de entrega, o grupo só anuncia depois de conectar.
                </template>
              </div>
              <span v-if="erros.entrega" class="passo-erro" data-test="grupo-erro-entrega">{{ erros.entrega }}</span>
            </template>
          </div>

          <!-- Dia do repasse (D53): exigido para anunciar pelo grupo. -->
          <div class="campo" :class="{ ok: req.repasse_definido }">
            <div class="campo-titulo">Dia do repasse</div>
            <template v-if="!req.repasse_definido">
              <p class="modal-sub">Quando o grupo paga a parte de quem produziu. É exigido para anunciar, mesmo que hoje tudo seja do grupo.</p>
              <n-select v-model:value="repasseCicloForm" :options="REPASSE_CICLOS" placeholder="Com que frequência" :disabled="confirmando" data-test="grupo-repasse-ciclo" />
              <n-select v-if="repasseCicloForm === 'semanal'" v-model:value="repasseDiaForm" :options="DIAS_DA_SEMANA" placeholder="Dia da semana" :disabled="confirmando" />
              <n-input-number v-else-if="repasseCicloForm === 'mensal'" v-model:value="repasseDiaForm" :min="1" :max="28" :step="1" placeholder="Dia do mês (1 a 28)" :disabled="confirmando" style="width: 100%;" />
              <p v-else-if="repasseCicloForm === 'nenhum'" class="modal-sub">"Sem repasse" só vale para grupo que é MEI (uma pessoa só recebe tudo).</p>
              <span v-if="erros.repasse" class="passo-erro" data-test="grupo-erro-repasse">{{ erros.repasse }}</span>
            </template>
          </div>

          <!-- Cadastro fiscal do GRUPO: a venda pelo grupo usa o perfil dele. -->
          <div class="campo" :class="{ ok: req.cadastro_fiscal_respondido }">
            <div class="campo-titulo">Cadastro fiscal do grupo — qual destes o grupo tem?</div>
            <template v-if="!req.cadastro_fiscal_respondido || podePedir">
              <div class="fiscal-caixa">
                <CadastroFiscalForm ref="fiscalRef" :endpoint="`/auth/grupos/${grupoId}/cadastro-fiscal`" sem-botao @salvo="onFiscalSalvo" />
              </div>
              <span v-if="erros.fiscal" class="passo-erro" data-test="grupo-erro-fiscal">{{ erros.fiscal }}</span>
            </template>
          </div>

          <div v-if="podePedir" class="campo">
            <n-input v-model:value="observacao" type="textarea" :rows="2" :maxlength="2000" :disabled="confirmando"
              placeholder="Observação (opcional): o que o grupo vende, quem faz parte…" />
          </div>
        </div>

        <div v-if="temOQueConfirmar" class="form-central confirmar-bloco">
          <n-button type="primary" block size="large" :loading="confirmando" :disabled="confirmando" data-test="grupo-confirmar" @click="confirmarTudo">
            {{ podePedir ? 'Confirmar e pedir a venda pelo grupo' : 'Confirmar' }}
          </n-button>
          <p v-if="temErro" class="passo-erro" data-test="grupo-erro-geral">Confira os campos marcados em vermelho acima.</p>
          <n-alert v-if="erroEnvio" type="error" :show-icon="false" data-test="grupo-erro-envio">{{ erroEnvio }}</n-alert>
        </div>
        <div class="form-central" style="margin-top: 10px;">
          <n-button size="tiny" quaternary @click="irParaConfiguracoesDoGrupo">Prefiro preencher nas Configurações do grupo</n-button>
        </div>
      </template>

      <n-alert v-if="st.ultima?.rejection_reason" type="warning" style="margin-top: 8px;">
        <strong>Última revisão:</strong> {{ st.ultima.rejection_reason }}
      </n-alert>
    </template>
  </n-modal>

  <!-- Confirmação, como no "Quero vender". -->
  <n-modal :show="confirmado !== null" preset="card" :mask-closable="false" :closable="false"
    :title="confirmado === 'pedido' ? 'Pedido enviado' : 'Dados salvos'" style="width: 92vw; max-width: 420px;" data-test="grupo-confirmado">
    <div class="confirmado-corpo">
      <div class="confirmado-marca">✓</div>
      <template v-if="confirmado === 'pedido'">
        <p><strong>Recebemos o pedido do grupo.</strong></p>
        <p>Ele foi para a moderação. Vocês recebem um aviso aqui no site quando a resposta sair.</p>
      </template>
      <p v-else><strong>Os dados do grupo foram salvos.</strong></p>
      <p v-if="faltaConectarMelhorEnvio" class="modal-sub">Falta conectar a conta do Melhor Envio do grupo para o despacho valer: Configurações do grupo → Despacho por transportadora.</p>
      <n-button type="primary" block data-test="grupo-confirmado-ok" @click="fecharConfirmado">Entendi</n-button>
    </div>
  </n-modal>
</template>

<script setup lang="ts">
import { ref, computed, watch } from 'vue'
import { useRouter } from 'vue-router'
import { useMessage } from 'naive-ui'
import { NOME_DA_FEIRINHA } from '../utils/nomeDaFeirinha'
import { useBackButtonClose } from '../utils/backButtonClose'
import { api } from '../utils/api'
import CadastroFiscalForm from './CadastroFiscalForm.vue'
import { prepararArquivoParaEnvio } from '../utils/imageCompression'
import { confirmarArquivo } from '../utils/confirmarArquivo'

interface Status {
  pode_solicitar: boolean
  autorizado: boolean
  requisitos_solicitante: { cpf_valido: boolean; identidade: string; identidade_exigida: boolean; identidade_motivo: string | null } | null
  /** Ausente em servidor antigo: o formulário trata como "nada a preencher". */
  requisitos_grupo?: {
    endereco_definido: boolean; entrega_configurada: boolean; despacho_sem_conta: boolean
    pix_configurado: boolean; cadastro_fiscal_respondido: boolean; repasse_definido: boolean
  }
  teste_fechado?: { ativo: boolean; convidado: boolean; inscricao_aberta: boolean }
  ultima: { id: string; status: string; rejection_reason: string | null; documento_pedido?: string | null; documento_pedido_mensagem?: string | null } | null
}

const props = defineProps<{ show: boolean; grupoId: string | null; grupoNome?: string | null }>()
const emit = defineEmits<{ (e: 'update:show', v: boolean): void; (e: 'mudou'): void }>()
const message = useMessage()
const router = useRouter()

const aberto = computed<boolean>({ get: () => props.show, set: (v) => emit('update:show', v) })
useBackButtonClose(aberto)

const loading = ref(false)
const st = ref<Status | null>(null)
const melhorEnvio = ref({ disponivel: false, conectada: false })

const TUDO_CERTO = { endereco_definido: true, entrega_configurada: true, despacho_sem_conta: false, pix_configurado: true, cadastro_fiscal_respondido: true, repasse_definido: true }
const req = computed(() => st.value?.requisitos_grupo ?? TUDO_CERTO)
const statusPedido = computed(() => st.value?.ultima?.status ?? null)
const inscricaoFechada = computed(() => {
  const t = st.value?.teste_fechado
  return !!t?.ativo && !t.inscricao_aberta && !st.value?.autorizado && !['pendente', 'aguardando_documento'].includes(statusPedido.value ?? '')
})
/** Dá para mandar o pedido agora? (administra o grupo, sem autorização nem pedido na fila, e a inscrição está aberta) */
const emAnalise = computed(() => statusPedido.value === 'pendente' || statusPedido.value === 'aguardando_documento')
const podePedir = computed(() => !!st.value?.pode_solicitar && !st.value.autorizado && !emAnalise.value && !inscricaoFechada.value)
const faltaCampo = computed(() => {
  const r = req.value
  return !r.endereco_definido || !r.entrega_configurada || !r.pix_configurado || !r.cadastro_fiscal_respondido || !r.repasse_definido
})
/** Os campos são do grupo: só quem administra o grupo os grava. */
const mostraFormulario = computed(() => !!st.value?.pode_solicitar && !inscricaoFechada.value && (podePedir.value || faltaCampo.value))
const temOQueConfirmar = computed(() => podePedir.value || faltaCampo.value)
const faltaIdentidade = computed(() => {
  const s = st.value?.requisitos_solicitante
  return !!s && s.identidade_exigida && s.identidade !== 'aprovada'
})
const solicitanteOk = computed(() => !!st.value?.requisitos_solicitante?.cpf_valido && !faltaIdentidade.value)

async function carregar(silencioso = false) {
  if (!props.grupoId) return
  if (!silencioso) loading.value = true
  try {
    const [r, me] = await Promise.all([
      api.get(`/auth/grupos/${props.grupoId}/vendedor-autorizacao/status`),
      api.get(`/auth/melhor-envio?grupo_id=${encodeURIComponent(props.grupoId)}`).catch(() => null),
    ])
    st.value = r.ok ? await r.json() : null
    const d = me && me.ok ? await me.json().catch(() => null) : null
    melhorEnvio.value = { disponivel: d?.disponivel === true, conectada: d?.conectada === true }
  } catch { st.value = null }
  finally { loading.value = false }
}
watch(() => [props.show, props.grupoId], () => { if (props.show) void carregar() }, { immediate: true })

// ── Campos ──────────────────────────────────────────────────────────────────
const confirmando = ref(false)
const erros = ref<Record<string, string | null>>({})
const temErro = computed(() => Object.values(erros.value).some(Boolean))
const erroEnvio = ref<string | null>(null)
const cepForm = ref('')
const complementoForm = ref('')
const pixForm = ref('')
const pixTipoForm = ref<string | null>(null)
const PIX_TIPOS = [
  { label: 'CNPJ', value: 'cnpj' }, { label: 'CPF', value: 'cpf' }, { label: 'Telefone', value: 'telefone' },
  { label: 'E-mail', value: 'email' }, { label: 'Aleatória', value: 'aleatoria' },
]
const retiradaForm = ref(false)
const entregaLocalForm = ref(false)
const entregaLocalValorForm = ref<number | null>(null)
const despachoForm = ref(false)
const repasseCicloForm = ref<'mensal' | 'semanal' | 'nenhum' | null>(null)
const repasseDiaForm = ref<number | null>(null)
const REPASSE_CICLOS = [
  { label: 'Uma vez por mês', value: 'mensal' }, { label: 'Uma vez por semana', value: 'semanal' },
  { label: 'Sem repasse (só para grupo MEI)', value: 'nenhum' },
]
const DIAS_DA_SEMANA = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'].map((label, value) => ({ label, value }))
watch(repasseCicloForm, () => { repasseDiaForm.value = null })
const observacao = ref('')
const fiscalRef = ref<{ salvarAgora?: () => Promise<boolean> } | null>(null)
function onFiscalSalvo() { if (st.value?.requisitos_grupo) st.value.requisitos_grupo.cadastro_fiscal_respondido = true }

interface EnderecoDoCep { logradouro?: string | null; bairro?: string | null; localidade?: string | null; uf?: string | null }
const enderecoDoCep = ref<EnderecoDoCep | null>(null)
const buscandoCep = ref(false)
const cidadeDoCep = computed(() => {
  const e = enderecoDoCep.value
  return e?.localidade && e?.uf ? `${e.localidade} / ${e.uf}` : (e?.localidade || e?.uf || '—')
})
let buscaCep = 0
async function onCep(texto: string) {
  const d = texto.replace(/\D/g, '').slice(0, 8)
  cepForm.value = d.length > 5 ? `${d.slice(0, 5)}-${d.slice(5)}` : d
  erros.value.endereco = null
  const minha = ++buscaCep
  if (d.length !== 8) { enderecoDoCep.value = null; buscandoCep.value = false; return }
  buscandoCep.value = true
  try {
    const r = await api.post(`/auth/grupos/${props.grupoId}/enderecos/preview`, { cep: d })
    const data = await r.json().catch(() => ({}))
    if (minha !== buscaCep) return
    if (r.ok) enderecoDoCep.value = data
    else { enderecoDoCep.value = null; erros.value.endereco = data?.error ?? 'CEP não encontrado' }
  } catch {
    if (minha === buscaCep) { enderecoDoCep.value = null; erros.value.endereco = 'Não foi possível consultar o CEP. Confira a conexão.' }
  } finally { if (minha === buscaCep) buscandoCep.value = false }
}

function validarTudo(): boolean {
  const r = req.value
  const e: Record<string, string | null> = {}
  if (!r.endereco_definido) {
    if (cepForm.value.replace(/\D/g, '').length !== 8) e.endereco = 'Informe o CEP do grupo (8 dígitos)'
    else if (erros.value.endereco) e.endereco = erros.value.endereco
  }
  if (!r.pix_configurado && (!pixTipoForm.value || !pixForm.value.trim())) e.pix = 'Informe o tipo e a chave Pix do grupo'
  if (!r.entrega_configurada && !retiradaForm.value && !entregaLocalForm.value && !(despachoForm.value && melhorEnvio.value.disponivel)) {
    e.entrega = 'Marque ao menos uma forma de entrega'
  }
  if (!r.repasse_definido) {
    if (!repasseCicloForm.value) e.repasse = 'Escolha quando o grupo faz o repasse'
    else if (repasseCicloForm.value !== 'nenhum' && repasseDiaForm.value == null) e.repasse = 'Escolha o dia do repasse'
  }
  erros.value = e
  return !Object.values(e).some(Boolean)
}

async function gravar(campo: string, fn: () => Promise<Response>): Promise<boolean> {
  try {
    const r = await fn()
    if (r.ok) return true
    const data = await r.json().catch(() => ({}))
    erros.value[campo] = data?.error ?? 'Não foi possível salvar'
  } catch { erros.value[campo] = 'Erro de conexão' }
  return false
}

const confirmado = ref<'pedido' | 'dados' | null>(null)
const faltaConectarMelhorEnvio = ref(false)
function fecharConfirmado() { confirmado.value = null; emit('update:show', false) }

async function confirmarTudo() {
  if (!st.value || !props.grupoId || confirmando.value) return
  erroEnvio.value = null
  if (!validarTudo()) return
  const r = req.value
  const g = `/auth/grupos/${props.grupoId}`
  confirmando.value = true
  let ok = true
  let enviouPedido = false
  try {
    if (ok && !r.endereco_definido) ok = await gravar('endereco', () => api.post(`${g}/enderecos`, {
      cep: cepForm.value.replace(/\D/g, ''), complemento: complementoForm.value.trim() || undefined, publico: false,
    }))
    if (ok && !r.pix_configurado) ok = await gravar('pix', () => api.put(g, { pix_key: pixForm.value.trim(), pix_key_type: pixTipoForm.value }))
    // Cadastro fiscal antes da entrega: o despacho só liga com ele respondido.
    if (ok && (podePedir.value || !r.cadastro_fiscal_respondido)) {
      const gravou = fiscalRef.value?.salvarAgora ? await fiscalRef.value.salvarAgora() : r.cadastro_fiscal_respondido
      if (!gravou && !r.cadastro_fiscal_respondido) {
        erros.value.fiscal = 'Responda o cadastro fiscal do grupo: marque uma das opções (se não tiver nenhum documento, marque "Nenhum")'
        ok = false
      }
    }
    if (ok && !r.repasse_definido) ok = await gravar('repasse', () => api.put(g, {
      repasse_ciclo: repasseCicloForm.value, repasse_dia: repasseCicloForm.value === 'nenhum' ? null : repasseDiaForm.value,
    }))
    if (ok && !r.entrega_configurada) {
      const ligarDespacho = despachoForm.value && melhorEnvio.value.disponivel && melhorEnvio.value.conectada
      if (retiradaForm.value || entregaLocalForm.value || ligarDespacho) {
        ok = await gravar('entrega', () => api.put(g, {
          retirada_local: retiradaForm.value,
          entrega_local_valor: entregaLocalForm.value ? (entregaLocalValorForm.value ?? 0) : null,
          ...(ligarDespacho ? { envio_correios: true } : {}),
        }))
      }
    }
    if (ok && podePedir.value) {
      if (!solicitanteOk.value) {
        erroEnvio.value = 'Os dados do grupo foram salvos, mas o pedido ainda não saiu: falta resolver o item "Quem pede (você)".'
        ok = false
      } else {
        try {
          const rp = await api.post(`${g}/vendedor-autorizacao`, { observacao: observacao.value.trim() || null })
          if (rp.ok) { enviouPedido = true; observacao.value = '' }
          else { erroEnvio.value = (await rp.json().catch(() => ({})))?.error ?? 'Não foi possível enviar o pedido'; ok = false }
        } catch { erroEnvio.value = 'Erro de conexão'; ok = false }
      }
    }
    await carregar(true)
    emit('mudou')
    if (ok) {
      faltaConectarMelhorEnvio.value = despachoForm.value && melhorEnvio.value.disponivel && !melhorEnvio.value.conectada
      confirmado.value = enviouPedido ? 'pedido' : 'dados'
    } else message.error(erroEnvio.value ?? 'Não deu para salvar tudo. Veja o campo em vermelho.')
  } finally { confirmando.value = false }
}

// D136: resposta ao pedido de documento da moderação.
const inputDocPedido = ref<HTMLInputElement | null>(null)
const enviandoDocPedido = ref(false)
async function onPickDocumentoPedido(e: Event) {
  const input = e.target as HTMLInputElement
  const file = input.files?.[0]
  input.value = ''
  const u = st.value?.ultima
  if (!file || !u || enviandoDocPedido.value) return
  if (file.size > 5 * 1024 * 1024) { message.error('Documento muito grande (máximo 5MB)'); return }
  if (!(await confirmarArquivo(file, { titulo: `Enviar este arquivo como "${u.documento_pedido ?? 'documento'}"?`, confirmar: 'Enviar para a moderação' }))) return
  enviandoDocPedido.value = true
  try {
    const form = new FormData()
    const arquivo = await prepararArquivoParaEnvio(file)
    form.append('file', arquivo, arquivo.name)
    const r = await api.postForm(`/auth/grupo-vendedor/autorizacao/${u.id}/documento-pedido`, form)
    const data = await r.json().catch(() => ({}))
    if (!r.ok) { message.error(data?.error ?? 'Falha ao enviar o documento'); return }
    message.success('Documento enviado. O pedido do grupo voltou para a análise da moderação.')
    await carregar(true)
    emit('mudou')
  } catch { message.error('Erro ao enviar o documento') }
  finally { enviandoDocPedido.value = false }
}

function irParaPerfil() { emit('update:show', false); void router.push({ name: 'perfil' }) }
function irParaConfiguracoesDoGrupo() {
  emit('update:show', false)
  if (props.grupoId) void router.push({ name: 'atualizar-grupo', params: { grupoId: props.grupoId } })
}
</script>

<style scoped lang="sass">
// Mesmo desenho do "Quero vender na feirinha" (VendedorOnboarding.vue).
.modal-intro
  margin-bottom: 14px
  padding-bottom: 10px
  border-bottom: 1px solid rgba(128, 128, 128, 0.25)
  p
    font-size: 0.85rem
    opacity: 0.85
    margin: 0

// A mensagem que a moderação escreveu, com as quebras de linha dela.
.doc-pedido-mensagem
  margin: 6px 0 0
  white-space: pre-wrap
  overflow-wrap: anywhere

.form-central
  display: flex
  flex-direction: column
  align-items: stretch
  gap: 16px
  width: 100%
  max-width: 340px
  margin: 0 auto
  text-align: center

.campo
  display: flex
  flex-direction: column
  align-items: stretch
  gap: 6px
  .modal-sub
    margin: 0
  &.ok .campo-titulo::before
    content: '✓ '
    color: #63e2b7

.campo-titulo
  font-weight: 700
  font-size: 0.9rem

.modal-sub
  font-size: 0.8rem
  opacity: 0.7
  margin: 0

.passo-erro
  display: block
  margin: 0
  font-size: 0.8rem
  color: #e88080

.entrega-opcoes
  display: inline-flex
  flex-direction: column
  align-items: flex-start
  align-self: center
  gap: 6px
  text-align: left

.aviso-despacho
  font-size: 0.8rem
  line-height: 1.45
  text-align: left
  padding: 8px 10px
  border-radius: 6px
  border: 1px solid rgba(112, 192, 232, 0.35)
  background: rgba(112, 192, 232, 0.08)

.fiscal-caixa
  text-align: left

.confirmar-bloco
  margin-top: 16px
  gap: 8px

.confirmado-corpo
  display: flex
  flex-direction: column
  align-items: center
  gap: 10px
  text-align: center
  p
    margin: 0
    line-height: 1.5

.confirmado-marca
  width: 48px
  height: 48px
  border-radius: 50%
  display: flex
  align-items: center
  justify-content: center
  font-size: 1.6rem
  color: #63e2b7
  border: 2px solid #63e2b7
</style>
