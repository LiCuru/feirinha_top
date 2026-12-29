<template>
  <!--
    "Vender pelo grupo" (2026-12-13) — o irmão do "Quero vender na feirinha"
    (VendedorOnboarding.vue) para o GRUPO que ainda não tem a venda aprovada.

    Antes, quem tentava anunciar pelo grupo sem autorização via só um aviso
    mandando ir à página do grupo. Aqui fica tudo num lugar: o que falta ao
    grupo (endereço, chave Pix, forma de entrega, dia do repasse, cadastro
    fiscal), o que falta a quem pede (nome, CPF e identidade, preenchidos aqui
    mesmo desde a D143) e UM botão que grava o que falta, na ordem, e manda o
    pedido para a moderação.

    Os dados vêm de GET /auth/grupos/:id/vendedor-autorizacao/status
    (`requisitos_grupo`, `requisitos_solicitante`) e são gravados pelos mesmos
    endpoints das Configurações do grupo. Só aparecem os dados que faltam.
  -->
  <n-modal :mask-closable="false"
    :show="show"
    preset="card"
    :title="titulo"
    :content-style="{ minHeight: 0, overflowY: 'auto', overscrollBehavior: 'contain', padding: '12px var(--janela-recuo) 20px' }"
    :style="{ maxHeight: 'calc(100dvh - 28px)', width: '92vw', maxWidth: somentePedido ? '440px' : '560px' }"
    @update:show="(v: boolean) => emit('update:show', v)"
  >
    <n-spin v-if="loading" style="width: 100%;" />
    <AvisoConfiguracao v-else-if="!st" tipo="alerta" tom="erro">
      Não foi possível carregar os dados do grupo.
      <n-button text @click="carregar()">Tentar novamente</n-button>
    </AvisoConfiguracao>

    <template v-else>
      <!-- Já autorizado: nada a pedir; pode ainda faltar algo para anunciar. -->
      <n-alert v-if="st.autorizado" type="success" :show-icon="false" data-test="grupo-autorizado" style="margin-bottom: 12px;">
        O grupo já tem autorização para vender.
        <template v-if="faltaCampo"> Falta completar os dados abaixo para conseguir anunciar.</template>
      </n-alert>
      <SituacaoPedidoVenda
        v-else-if="emAnalise && st.ultima"
        grupo
        :grupo-nome="grupoNome"
        :pedido="st.ultima"
        :com-formulario="mostraFormulario"
        :pode-enviar="st.pode_solicitar"
        :enviando="enviandoDocPedido"
        @escolher="onPickDocumentoPedido"
        @fechar="emit('update:show', false)"
      >
        <!-- D143: se a moderação recusar a identidade, quem pediu envia outra aqui. -->
        <div v-if="st.pode_solicitar && identidadeExigida && identidadeStatus === 'rejeitada'" data-test="grupo-identidade-recusada">
          <EnviarIdentidade status-inicial="rejeitada" :motivo-inicial="st.requisitos_solicitante?.identidade_motivo" @mudou="onIdentidadeMudou" @enviado="(p: PreviaDoDocumento) => { previaIdentidade = p }" />
        </div>
      </SituacaoPedidoVenda>
      <!-- Teste fechado (D100): só o grupo convidado pede. -->
      <AvisoVendaEmTeste v-else-if="inscricaoFechada" data-test="grupo-inscricao-fechada" />
      <n-alert v-else-if="!st.pode_solicitar" type="info" :show-icon="false" data-test="grupo-sem-permissao">
        Só quem administra o grupo pode pedir autorização para vender.
      </n-alert>

      <template v-if="mostraFormulario">
        <div v-if="podePedir" class="modal-intro" data-test="grupo-intro">
          <p v-if="faltaAlgo" class="modal-sub">Preencha só o que falta.</p>
          <AvisoConfiguracao v-else tipo="ok" tom="sucesso">Tudo pronto para enviar o pedido.</AvisoConfiguracao>
        </div>

        <!-- As seções recolhidas continuam montadas para preservar o preenchimento e o cadastro fiscal. -->
        <div ref="formulario" class="form-central" data-test="grupo-onboarding-form">
          <SecaoPedidoVenda v-if="mostraSolicitante && st.requisitos_solicitante"
            titulo="Seus dados" :icone="PersonOutline" v-bind="estadoSecao('pessoa')">
            <p class="modal-sub">Você representa o grupo neste pedido.</p>
            <template v-if="faltaNome">
              <n-input v-model:value="nomeForm" :maxlength="255" :input-props="{ autocomplete: 'name', 'aria-label': 'Seu nome completo' }" placeholder="Seu nome completo" :disabled="confirmando" data-test="grupo-nome" />
              <span v-if="erros.nome" class="passo-erro" data-test="grupo-erro-nome">{{ erros.nome }}</span>
            </template>
            <template v-if="!st.requisitos_solicitante.cpf_valido">
              <InputCpf v-model:value="cpfForm" placeholder="Seu CPF" :disabled="confirmando" data-test="grupo-cpf" />
              <span v-if="erros.cpf" class="passo-erro" data-test="grupo-erro-cpf">{{ erros.cpf }}</span>
            </template>
            <template v-if="identidadeExigida && identidadeStatus !== 'aprovada'">
              <AvisoConfiguracao v-if="identidadeStatus === 'pendente' && identidadeEnviadaAgora" tipo="ok" tom="sucesso" data-test="grupo-identidade-enviada">
                Documento de identidade enviado.
              </AvisoConfiguracao>
              <EnviarIdentidade v-else-if="identidadeStatus !== 'pendente'" compacto
                :status-inicial="identidadeStatus as StatusIdentidade"
                :motivo-inicial="st.requisitos_solicitante.identidade_motivo"
                data-test="grupo-enviar-identidade"
                @mudou="onIdentidadeMudou"
                @enviado="(p: PreviaDoDocumento) => { previaIdentidade = p }"
              />
              <PreviaDocumento v-if="identidadeStatus === 'pendente' && identidadeEnviadaAgora && previaIdentidade" :previa="previaIdentidade" />
              <span v-if="erros.identidade" class="passo-erro" data-test="grupo-erro-identidade">{{ erros.identidade }}</span>
            </template>
          </SecaoPedidoVenda>

          <SecaoPedidoVenda v-if="!req.endereco_definido || faltaWhatsapp"
            :titulo="req.endereco_definido ? 'WhatsApp do grupo' : faltaWhatsapp ? 'Endereço e WhatsApp' : 'Endereço do grupo'"
            :icone="req.endereco_definido ? LogoWhatsapp : LocationOutline" v-bind="estadoSecao('contato')">
            <template v-if="!req.endereco_definido">
              <p class="modal-sub">De onde saem os pedidos?</p>
              <n-input :value="cepForm" :input-props="{ inputmode: 'numeric', autocomplete: 'postal-code', 'aria-label': 'CEP do grupo' }" placeholder="CEP" :disabled="confirmando" :loading="buscandoCep" data-test="grupo-cep" @update:value="onCep" />
              <div v-if="enderecoDoCep" class="endereco">
                <n-input v-if="enderecoDoCep.logradouro" :value="enderecoDoCep.logradouro" readonly :bordered="false" size="small" data-test="grupo-rua" />
                <n-input v-if="enderecoDoCep.bairro" :value="enderecoDoCep.bairro" readonly :bordered="false" size="small" />
                <n-input :value="cidadeDoCep" readonly :bordered="false" size="small" data-test="grupo-cidade" />
              </div>
              <n-input v-model:value="complementoForm" :placeholder="enderecoDoCep && !enderecoDoCep.logradouro ? 'Rua, número e complemento' : 'Número e complemento'" :maxlength="255" :disabled="confirmando" />
              <span v-if="erros.endereco" class="passo-erro" data-test="grupo-erro-endereco">{{ erros.endereco }}</span>
            </template>
            <template v-if="faltaWhatsapp">
              <p class="modal-sub">O WhatsApp ficará visível no perfil do grupo.</p>
              <InputTelefone v-model:value="whatsappForm" placeholder="WhatsApp com DDD" :disabled="confirmando" data-test="grupo-whatsapp" />
              <span v-if="erros.whatsapp" class="passo-erro" data-test="grupo-erro-whatsapp">{{ erros.whatsapp }}</span>
            </template>
          </SecaoPedidoVenda>

          <SecaoPedidoVenda v-if="!req.entrega_configurada" titulo="Forma de entrega" :icone="CubeOutline" v-bind="estadoSecao('entrega')">
            <p v-if="req.despacho_sem_conta && !(despachoForm && melhorEnvio.disponivel)" class="modal-sub" data-test="grupo-despacho-sem-conta">
              O Melhor Envio está desconectado. Escolha como entregar.
            </p>
            <div class="entrega-opcoes">
              <n-checkbox v-model:checked="retiradaForm" :disabled="confirmando" data-test="grupo-retirada">Retirada com o grupo</n-checkbox>
              <n-checkbox v-model:checked="entregaLocalForm" :disabled="confirmando" data-test="grupo-entrega-local">Entrega na cidade</n-checkbox>
              <n-input-number v-if="entregaLocalForm" v-model:value="entregaLocalValorForm" :min="0" :step="1" :input-props="{ inputmode: 'decimal', 'aria-label': 'Taxa de entrega em reais' }" placeholder="Taxa de entrega" :disabled="confirmando">
                <template #prefix>R$</template>
              </n-input-number>
              <n-checkbox v-if="melhorEnvio.disponivel" v-model:checked="despachoForm" :disabled="confirmando" data-test="grupo-despacho">Transportadora</n-checkbox>
            </div>
            <div v-if="despachoForm && melhorEnvio.disponivel" data-test="grupo-despacho-aviso">
              <AvisoConfiguracao v-if="melhorEnvio.conectada" tipo="ok" tom="sucesso">
                A conta do Melhor Envio já está conectada<template v-if="melhorEnvio.conta"> ({{ melhorEnvio.conta }})</template>.
              </AvisoConfiguracao>
              <template v-else>
                <AvisoConfiguracao detalhes="Quais dados são enviados?">
                  O cadastro no Melhor Envio é grátis. O grupo paga as etiquetas com o saldo da conta.
                  <template #detalhes>Para gerar a etiqueta, o Melhor Envio recebe nome, CPF ou CNPJ, telefone e endereço de quem envia e de quem recebe.</template>
                </AvisoConfiguracao>
                <n-button block secondary type="primary" class="conectar-me" :loading="conectandoMe" :disabled="confirmando || conectandoMe" data-test="grupo-conectar-melhor-envio" @click="conectarMelhorEnvio">Conectar Melhor Envio</n-button>
                <p class="modal-sub">Quando voltar, seus dados continuarão preenchidos.</p>
              </template>
            </div>
            <span v-if="erros.entrega" class="passo-erro" data-test="grupo-erro-entrega">{{ erros.entrega }}</span>
          </SecaoPedidoVenda>

          <SecaoPedidoVenda v-if="!req.pix_configurado || !req.repasse_definido"
            :titulo="req.pix_configurado ? 'Comissão e repasse' : req.repasse_definido ? 'Chave Pix do grupo' : 'Pix e repasses'"
            :icone="WalletOutline" v-bind="estadoSecao('pagamento')">
            <template v-if="!req.pix_configurado">
              <p class="modal-sub">Onde o grupo vai receber as vendas?</p>
              <n-select v-model:value="pixTipoForm" :options="PIX_TIPOS" placeholder="Tipo de chave Pix" :disabled="confirmando" />
              <n-input v-model:value="pixForm" placeholder="Chave Pix do grupo" :maxlength="255" :disabled="confirmando" data-test="grupo-pix" />
              <span v-if="erros.pix" class="passo-erro" data-test="grupo-erro-pix">{{ erros.pix }}</span>
            </template>
            <template v-if="!req.repasse_definido">
              <p class="modal-sub">Quanto fica com o grupo? Use 0% se não houver comissão.</p>
              <n-input-number v-model:value="comissaoForm" :input-props="{ inputmode: 'decimal', 'aria-label': 'Comissão do grupo em porcentagem' }" :min="0" :max="100" :step="0.5" placeholder="Comissão" :disabled="confirmando" data-test="grupo-comissao-form">
                <template #suffix>%</template>
              </n-input-number>
              <span v-if="erros.comissao" class="passo-erro" data-test="grupo-erro-comissao">{{ erros.comissao }}</span>
              <p class="modal-sub">Quando o grupo paga quem produziu?</p>
              <n-select v-model:value="repasseCicloForm" :options="REPASSE_CICLOS" placeholder="Frequência do repasse" :disabled="confirmando" data-test="grupo-repasse-ciclo" />
              <n-select v-if="repasseCicloForm === 'semanal'" v-model:value="repasseDiaForm" :options="DIAS_DA_SEMANA" placeholder="Dia da semana" :disabled="confirmando" />
              <n-input-number v-else-if="repasseCicloForm === 'mensal'" v-model:value="repasseDiaForm" :input-props="{ inputmode: 'numeric' }" :min="1" :max="28" :step="1" placeholder="Dia do mês (1 a 28)" :disabled="confirmando" />
              <p v-else-if="repasseCicloForm === 'nenhum'" class="modal-sub">O valor total fica com o grupo.</p>
              <span v-if="erros.repasse" class="passo-erro" data-test="grupo-erro-repasse">{{ erros.repasse }}</span>
            </template>
          </SecaoPedidoVenda>

          <SecaoPedidoVenda v-if="mostraFiscal" titulo="Cadastro fiscal" :icone="ReceiptOutline" v-bind="estadoSecao('fiscal')">
            <CadastroFiscalForm ref="fiscalRef" :endpoint="`/auth/grupos/${grupoId}/cadastro-fiscal`" :rascunho="rascunhoFiscal" sem-botao @salvo="onFiscalSalvo" />
            <span v-if="erros.fiscal" class="passo-erro" data-test="grupo-erro-fiscal">{{ erros.fiscal }}</span>
          </SecaoPedidoVenda>

          <details v-if="podePedir" class="observacao" :open="!!observacao">
            <summary><ChatbubbleOutline aria-hidden="true" /> Observação (opcional)</summary>
            <n-input v-model:value="observacao" type="textarea" :rows="2" :maxlength="2000" :disabled="confirmando"
              :input-props="{ 'aria-label': 'Observação para a moderação' }" placeholder="Conte um pouco sobre o grupo…" />
          </details>
        </div>

        <div v-if="temOQueConfirmar" class="form-central confirmar-bloco">
          <p v-if="temErro" role="alert" class="passo-erro" data-test="grupo-erro-geral">Confira as seções marcadas para revisão.</p>
          <AvisoConfiguracao v-if="erroEnvio" tipo="alerta" tom="erro" data-test="grupo-erro-envio">{{ erroEnvio }}</AvisoConfiguracao>
          <n-button type="primary" block size="large" :loading="confirmando" :disabled="confirmando" data-test="grupo-confirmar" @click="confirmarTudo">
            {{ podePedir ? 'Enviar pedido' : 'Confirmar' }}
          </n-button>
          <n-button v-if="router.currentRoute?.value.name !== 'atualizar-grupo'" size="small" quaternary @click="irParaConfiguracoesDoGrupo">Abrir configurações do grupo</n-button>
        </div>
      </template>

      <n-alert v-if="st.ultima?.rejection_reason" type="warning" style="margin-top: 8px;">
        <strong>Última revisão:</strong> {{ st.ultima.rejection_reason }}
      </n-alert>
    </template>
  </n-modal>

  <!-- Confirmação, como no "Quero vender". -->
  <n-modal :show="confirmado !== null" preset="card" :mask-closable="false" :closable="false"
    :title="confirmado === 'pedido' ? 'Pedido enviado' : confirmado === 'documento' ? 'Documento enviado' : 'Dados salvos'" style="width: 92vw; max-width: 420px;" data-test="grupo-confirmado">
    <div class="confirmado-corpo">
      <div class="confirmado-marca">✓</div>
      <template v-if="confirmado === 'pedido'">
        <p><strong>Recebemos o pedido do grupo.</strong></p>
        <p>Ele foi para a moderação<template v-if="identidadeExigida && identidadeStatus === 'pendente'">, junto com o seu documento de identidade</template>. Vocês recebem um aviso aqui no site quando a resposta sair.</p>
      </template>
      <template v-else-if="confirmado === 'documento'">
        <p><strong>Recebemos o documento do grupo.</strong></p>
        <p>O pedido voltou para a análise da moderação. Vocês recebem um aviso aqui no site quando a resposta sair.</p>
      </template>
      <p v-else><strong>Os dados do grupo foram salvos.</strong></p>
      <p v-if="aindaFalta" data-test="grupo-confirmado-falta">{{ statusPedido === 'aguardando_documento' ? 'Ainda falta enviar o documento solicitado pela moderação.' : 'Ainda faltam dados do grupo. O formulário continua aberto para você completar.' }}</p>
      <p v-if="faltaConectarMelhorEnvio" class="modal-sub">Para ativar o envio por transportadora, volte a “Forma de entrega” e conecte a conta do grupo no Melhor Envio.</p>
      <n-button type="primary" block data-test="grupo-confirmado-ok" @click="fecharConfirmado">{{ aindaFalta ? 'Continuar preenchendo' : 'Entendi' }}</n-button>
    </div>
  </n-modal>
</template>

<script setup lang="ts">
import { ref, computed, watch, nextTick, onMounted, onBeforeUnmount } from 'vue'
import { useRouter } from 'vue-router'
import { useMessage } from 'naive-ui'
import { ChatbubbleOutline, CubeOutline, LocationOutline, LogoWhatsapp, PersonOutline, ReceiptOutline, WalletOutline } from '@vicons/ionicons5'
import AvisoConfiguracao from './AvisoConfiguracao.vue'
import SecaoPedidoVenda from './SecaoPedidoVenda.vue'
import SituacaoPedidoVenda from './SituacaoPedidoVenda.vue'
import AvisoVendaEmTeste, { TITULO_VENDA_EM_TESTE } from './AvisoVendaEmTeste.vue'
import { useBackButtonClose } from '../utils/backButtonClose'
import { api } from '../utils/api'
import CadastroFiscalForm, { type RascunhoFiscal } from './CadastroFiscalForm.vue'
import { guardarRascunhoVenda, retomarRascunhoVenda } from '../utils/rascunhoVendaGrupo'
import InputCpf from './InputCpf.vue'
import InputTelefone from './InputTelefone.vue'
import { isValidCpf, somenteDigitos } from '../utils/documentosFiscais'
import EnviarIdentidade, { type StatusIdentidade } from './EnviarIdentidade.vue'
import PreviaDocumento, { type PreviaDoDocumento } from './PreviaDocumento.vue'
import { enviarDocumentoPedido } from '../utils/enviarDocumentoPedido'

interface Status {
  pode_solicitar: boolean
  autorizado: boolean
  /** `nome_preenchido` ausente em servidor antigo: o formulário trata como "tem nome". */
  requisitos_solicitante: { nome_preenchido?: boolean; cpf_valido: boolean; identidade: string; identidade_exigida: boolean; identidade_motivo: string | null } | null
  /** Ausente em servidor antigo: o formulário trata como "nada a preencher". */
  requisitos_grupo?: {
    endereco_definido: boolean; entrega_configurada: boolean; despacho_sem_conta: boolean
    /** Ausente em servidor antigo: trata como cadastrado. */
    whatsapp_cadastrado?: boolean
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
const melhorEnvio = ref<{ disponivel: boolean; conectada: boolean; conta: string | null }>({ disponivel: false, conectada: false, conta: null })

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
/** D144: pedido antes ou durante a análise; grupo já autorizado não é cobrado. */
const faltaWhatsapp = computed(() => st.value?.requisitos_grupo?.whatsapp_cadastrado === false && !st.value.autorizado)
const faltaCampo = computed(() => {
  const r = req.value
  return !r.endereco_definido || !r.entrega_configurada || !r.pix_configurado || !r.cadastro_fiscal_respondido || !r.repasse_definido || faltaWhatsapp.value
})
/** Os campos são do grupo: só quem administra o grupo os grava. */
const mostraFormulario = computed(() => !!st.value?.pode_solicitar && !inscricaoFechada.value && (podePedir.value || faltaCampo.value))
const somentePedido = computed(() => !loading.value && !st.value?.autorizado && emAnalise.value && !mostraFormulario.value)
const titulo = computed(() => {
  if (somentePedido.value) return statusPedido.value === 'pendente' ? 'Pedido em análise' : 'Documento solicitado'
  if (!loading.value && inscricaoFechada.value) return TITULO_VENDA_EM_TESTE
  return props.grupoNome ? `Vender pelo grupo ${props.grupoNome}` : 'Vender pelo grupo'
})
const temOQueConfirmar = computed(() => podePedir.value || faltaCampo.value)
// D143: quem pede preenche nome, CPF e documento aqui mesmo. Para o pedido
// SAIR basta o documento ter sido enviado ('pendente'); a aprovação da venda
// do grupo é que exige a identidade aprovada (servidor).
const identidadeExigida = computed(() => !!st.value?.requisitos_solicitante?.identidade_exigida)
const identidadeStatus = computed(() => st.value?.requisitos_solicitante?.identidade ?? 'nenhum')
const faltaIdentidade = computed(() => identidadeExigida.value && !['aprovada', 'pendente'].includes(identidadeStatus.value))
const faltaNome = computed(() => st.value?.requisitos_solicitante?.nome_preenchido === false)
/** Tudo de quem pede já está no servidor (nada a mostrar além do ✓). */
const solicitanteOk = computed(() => !!st.value?.requisitos_solicitante?.cpf_valido && !faltaNome.value && !faltaIdentidade.value)
/** Documento enviado com o formulário aberto: mostra a confirmação ali; enviado antes, nem aparece. */
const identidadeEnviadaAgora = ref(false)
/** O cadastro fiscal grava sozinho ao marcar: fica à vista até fechar, para dar tempo de trocar a opção. */
const mostraFiscal = ref(false)
const faltaAlgo = computed(() => faltaCampo.value || !solicitanteOk.value || mostraFiscal.value)
/** O documento de identidade enviado agora, para mostrar a prévia no formulário. */
const previaIdentidade = ref<PreviaDoDocumento | null>(null)
function onIdentidadeMudou(novo: StatusIdentidade) {
  // O envio acabou de acontecer: reflete na hora, sem recarregar o formulário
  // (recarregar apagaria o que a pessoa já digitou nos outros campos).
  if (st.value?.requisitos_solicitante) st.value.requisitos_solicitante.identidade = novo
  if (novo === 'pendente') identidadeEnviadaAgora.value = true
  if (novo === 'pendente' || novo === 'aprovada') erros.value.identidade = null
}

async function carregar(silencioso = false) {
  if (!props.grupoId) return
  if (!silencioso) { loading.value = true; identidadeEnviadaAgora.value = false }
  try {
    const [r, me] = await Promise.all([
      api.get(`/auth/grupos/${props.grupoId}/vendedor-autorizacao/status`),
      api.get(`/auth/melhor-envio?grupo_id=${encodeURIComponent(props.grupoId)}`).catch(() => null),
    ])
    st.value = r.ok ? await r.json() : null
    const d = me && me.ok ? await me.json().catch(() => null) : null
    melhorEnvio.value = { disponivel: d?.disponivel === true, conectada: d?.conectada === true, conta: d?.conta?.nome || d?.conta?.email || null }
    if (!silencioso) {
      mostraFiscal.value = st.value?.requisitos_grupo?.cadastro_fiscal_respondido === false
      // Despacho já ligado, mas sem conta: a opção chega marcada, com o botão de conectar.
      if (st.value?.requisitos_grupo?.despacho_sem_conta) despachoForm.value = true
      await retomarRascunho()
      secaoInicial.value = primeiraSecao()
    }
  } catch { st.value = null }
  finally { loading.value = false }
}

// ── Campos ──────────────────────────────────────────────────────────────────
const confirmando = ref(false)
const erros = ref<Record<string, string | null>>({})
const temErro = computed(() => Object.values(erros.value).some(Boolean))
const erroEnvio = ref<string | null>(null)
const nomeForm = ref('')
const cpfForm = ref('')
const cepForm = ref('')
const complementoForm = ref('')
const whatsappForm = ref('')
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
const comissaoForm = ref<number | null>(null)
const REPASSE_CICLOS = [
  { label: 'Uma vez por mês', value: 'mensal' }, { label: 'Uma vez por semana', value: 'semanal' },
  { label: 'Sem repasse', value: 'nenhum' },
]
const DIAS_DA_SEMANA = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'].map((label, value) => ({ label, value }))
watch(repasseCicloForm, () => { repasseDiaForm.value = null })
const observacao = ref('')
const fiscalRef = ref<{ erroLocal?: string | null; salvarAgora?: () => Promise<boolean>; lerRascunho?: () => RascunhoFiscal } | null>(null)
function onFiscalSalvo() {
  if (st.value?.requisitos_grupo) st.value.requisitos_grupo.cadastro_fiscal_respondido = true
  erros.value.fiscal = null
}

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

// ── Conectar o Melhor Envio sem perder o que foi digitado (D145) ────────────
const conectandoMe = ref(false)
const rascunhoFiscal = ref<RascunhoFiscal | null>(null)
async function conectarMelhorEnvio() {
  if (!props.grupoId || conectandoMe.value) return
  conectandoMe.value = true
  try {
    const r = await api.post('/auth/melhor-envio/conectar', { grupo_id: props.grupoId })
    const body = await r.json().catch(() => ({}))
    if (!r.ok || typeof body?.url !== 'string') { message.error(body?.error ?? 'Não foi possível iniciar a conexão'); conectandoMe.value = false; return }
    const guardou = guardarRascunhoVenda(props.grupoId, {
      nome: nomeForm.value, cpf: cpfForm.value, cep: cepForm.value, complemento: complementoForm.value,
      whatsapp: whatsappForm.value, pix: pixForm.value, pixTipo: pixTipoForm.value,
      retirada: retiradaForm.value, entregaLocal: entregaLocalForm.value, entregaLocalValor: entregaLocalValorForm.value,
      repasseCiclo: repasseCicloForm.value, repasseDia: repasseDiaForm.value, comissao: comissaoForm.value, observacao: observacao.value,
      fiscal: fiscalRef.value?.lerRascunho?.() ?? null,
    })
    // Sem onde guardar, sair apagaria tudo: melhor ficar e avisar.
    if (!guardou) { message.error('Este navegador não deixou guardar o que você preencheu. Confirme os dados primeiro e conecte depois, nas Configurações do grupo.'); conectandoMe.value = false; return }
    window.location.assign(body.url)
  } catch { message.error('Erro de conexão'); conectandoMe.value = false }
}
async function retomarRascunho() {
  const c = props.grupoId ? retomarRascunhoVenda(props.grupoId) : null
  rascunhoFiscal.value = c?.fiscal ?? null
  if (!c) return
  nomeForm.value = c.nome ?? ''
  cpfForm.value = c.cpf ?? ''
  complementoForm.value = c.complemento ?? ''
  whatsappForm.value = c.whatsapp ?? ''
  pixForm.value = c.pix ?? ''
  pixTipoForm.value = c.pixTipo ?? null
  retiradaForm.value = c.retirada === true
  entregaLocalForm.value = c.entregaLocal === true
  entregaLocalValorForm.value = c.entregaLocalValor ?? null
  despachoForm.value = true
  observacao.value = c.observacao ?? ''
  repasseCicloForm.value = c.repasseCiclo ?? null
  await nextTick() // trocar o ciclo zera o dia; o dia entra depois
  repasseDiaForm.value = c.repasseDia ?? null
  comissaoForm.value = c.comissao ?? null
  if (c.cep) void onCep(c.cep)
}
// Voltar pelo botão do navegador pode trazer a página congelada, com o botão ainda girando.
const aoReaparecer = (e: PageTransitionEvent) => { if (e.persisted) conectandoMe.value = false }
onMounted(() => window.addEventListener('pageshow', aoReaparecer))
onBeforeUnmount(() => window.removeEventListener('pageshow', aoReaparecer))

const pendencias = computed(() => {
  const r = req.value
  const e: Record<string, string | null> = {}
  // Quem pede (D143): só é conferido quando o pedido vai sair agora.
  const s = st.value?.requisitos_solicitante
  if (podePedir.value && s) {
    if (faltaNome.value && nomeForm.value.trim().length < 2) e.nome = 'Informe o seu nome'
    if (!s.cpf_valido) {
      if (!cpfForm.value.trim()) e.cpf = 'Informe o seu CPF'
      else if (!isValidCpf(somenteDigitos(cpfForm.value))) e.cpf = 'CPF inválido: confira os 11 dígitos'
    }
    if (faltaIdentidade.value) e.identidade = 'Envie o seu documento de identidade.'
  }
  if (!r.endereco_definido) {
    if (cepForm.value.replace(/\D/g, '').length !== 8) e.endereco = 'Informe o CEP do grupo (8 dígitos)'
    else if (erros.value.endereco) e.endereco = erros.value.endereco
  }
  if (faltaWhatsapp.value) {
    const d = somenteDigitos(whatsappForm.value)
    if (d.length < 10 || d.length > 13) e.whatsapp = 'Informe o WhatsApp com DDD.'
  }
  if (!r.pix_configurado && (!pixTipoForm.value || !pixForm.value.trim())) e.pix = 'Informe o tipo e a chave Pix do grupo'
  if (!r.entrega_configurada && !retiradaForm.value && !entregaLocalForm.value && !(despachoForm.value && melhorEnvio.value.disponivel)) {
    e.entrega = 'Marque ao menos uma forma de entrega'
  }
  if (!r.repasse_definido) {
    if (comissaoForm.value == null) e.comissao = 'Defina a comissão'
    if (!repasseCicloForm.value) e.repasse = 'Escolha quando o grupo faz o repasse'
    else if (repasseCicloForm.value !== 'nenhum' && repasseDiaForm.value == null) e.repasse = 'Marque o dia do repasse'
    else if (repasseCicloForm.value === 'nenhum' && comissaoForm.value != null && comissaoForm.value > 0 && comissaoForm.value < 100) e.repasse = 'Marque o dia do repasse. “Sem repasse” só vale para 0% ou 100%.'
  }
  if (mostraFiscal.value && !r.cadastro_fiscal_respondido && !fiscalRef.value?.lerRascunho?.().opcao) {
    e.fiscal = 'Escolha o documento do grupo.'
  }
  return e
})

const formulario = ref<HTMLElement | null>(null)
const mostraSolicitante = computed(() => podePedir.value && !!st.value?.requisitos_solicitante && (!solicitanteOk.value || identidadeEnviadaAgora.value))
const campos = {
  pessoa: ['nome', 'cpf', 'identidade'],
  contato: ['endereco', 'whatsapp'],
  entrega: ['entrega'],
  pagamento: ['pix', 'comissao', 'repasse'],
  fiscal: ['fiscal'],
}
type Secao = keyof typeof campos
const secaoInicial = ref<Secao | null>(null)
function primeiraSecao(): Secao | null {
  const r = req.value
  if (despachoForm.value && !r.entrega_configurada && melhorEnvio.value.disponivel) return 'entrega'
  if (mostraSolicitante.value) return 'pessoa'
  if (!r.endereco_definido || faltaWhatsapp.value) return 'contato'
  if (!r.entrega_configurada) return 'entrega'
  if (!r.pix_configurado || !r.repasse_definido) return 'pagamento'
  return mostraFiscal.value ? 'fiscal' : null
}
function estadoSecao(secao: Secao) {
  return {
    aberta: secaoInicial.value === secao,
    erro: campos[secao].some(campo => erros.value[campo]),
    pronta: secao === 'fiscal' ? req.value.cadastro_fiscal_respondido && !fiscalRef.value?.erroLocal
      : !campos[secao].some(campo => pendencias.value[campo])
        && !(secao === 'contato' && buscandoCep.value)
        && !(secao === 'entrega' && despachoForm.value && !melhorEnvio.value.conectada),
  }
}

// Limpa também erros do servidor quando a pessoa corrige o campo.
watch(() => fiscalRef.value?.lerRascunho?.().opcao, () => { erros.value.fiscal = null })
watch(nomeForm, () => { erros.value.nome = null })
watch(cpfForm, () => { erros.value.cpf = null })
watch(complementoForm, () => { if (enderecoDoCep.value) erros.value.endereco = null })
watch(whatsappForm, () => { erros.value.whatsapp = null })
watch([pixForm, pixTipoForm], () => { erros.value.pix = null })
watch([retiradaForm, entregaLocalForm, entregaLocalValorForm, despachoForm], () => { erros.value.entrega = null })
watch(comissaoForm, () => { erros.value.comissao = null })
watch([repasseCicloForm, repasseDiaForm, comissaoForm], () => { erros.value.repasse = null })

async function revelarErro() {
  await nextTick()
  const secao = formulario.value?.querySelector<HTMLDetailsElement>('details.secao-pedido.erro')
  if (!secao) return
  secao.open = true
  const titulo = secao.querySelector('summary')
  titulo?.focus({ preventScroll: true })
  titulo?.scrollIntoView?.({ block: 'nearest' })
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

const confirmado = ref<'pedido' | 'dados' | 'documento' | null>(null)
const faltaConectarMelhorEnvio = ref(false)
/** Ainda há o que enviar por aqui (campo em branco ou documento pedido)? Então o formulário continua aberto. */
const aindaFalta = computed(() => !!st.value?.pode_solicitar && (faltaCampo.value || statusPedido.value === 'aguardando_documento'))
// 2026-12-26: o botão voltar do celular fecha a janela "Pedido enviado" /
// "Dados salvos", como o botão "Entendi".
useBackButtonClose(computed({ get: () => confirmado.value !== null, set: (v) => { if (!v) fecharConfirmado() } }))
function fecharConfirmado() {
  const continuar = aindaFalta.value
  confirmado.value = null
  if (!continuar) emit('update:show', false)
}

/** Um campo recusado para tudo antes do pedido: sem esta frase parecia que ele tinha ido (2026-12-27). */
function avisarNaoEnviado() {
  if (podePedir.value) erroEnvio.value = 'O pedido ainda não foi enviado à moderação. Corrija o que está em vermelho e confirme de novo.'
}

async function confirmarTudo() {
  if (!st.value || !props.grupoId || confirmando.value) return
  erroEnvio.value = null
  erros.value = { ...pendencias.value }
  if (temErro.value) { avisarNaoEnviado(); return revelarErro() }
  const r = req.value
  const g = `/auth/grupos/${props.grupoId}`
  confirmando.value = true
  let ok = true
  let enviouPedido = false
  try {
    // Quem pede primeiro (D143): sem nome e CPF o servidor recusa o pedido.
    const s = st.value.requisitos_solicitante
    if (podePedir.value && s) {
      if (ok && faltaNome.value) {
        ok = await gravar('nome', () => api.put('/auth/profile/nome', { nome: nomeForm.value.trim() }))
        if (ok) s.nome_preenchido = true
      }
      if (ok && !s.cpf_valido) {
        ok = await gravar('cpf', () => api.put('/auth/profile/recebimento', { cpf: cpfForm.value.trim() }))
        if (ok) s.cpf_valido = true
      }
    }
    if (ok && !r.endereco_definido) ok = await gravar('endereco', () => api.post(`${g}/enderecos`, {
      cep: cepForm.value.replace(/\D/g, ''), complemento: complementoForm.value.trim() || undefined, publico: false,
    }))
    if (ok && faltaWhatsapp.value) {
      ok = await gravar('whatsapp', () => api.post(`${g}/whatsapp`, { whatsapp_number: whatsappForm.value.trim(), publico: true }))
      // Se outro campo falhar depois, confirmar de novo não grava o número duas vezes.
      if (ok && st.value.requisitos_grupo) st.value.requisitos_grupo.whatsapp_cadastrado = true
    }
    if (ok && !r.pix_configurado) ok = await gravar('pix', () => api.put(g, { pix_key: pixForm.value.trim(), pix_key_type: pixTipoForm.value }))
    // Cadastro fiscal antes da entrega: o despacho só liga com ele respondido.
    if (ok && (podePedir.value || !r.cadastro_fiscal_respondido)) {
      const gravou = fiscalRef.value?.salvarAgora ? await fiscalRef.value.salvarAgora() : r.cadastro_fiscal_respondido
      if (!gravou && !r.cadastro_fiscal_respondido) {
        erros.value.fiscal = 'Escolha uma opção e informe o documento do grupo.'
        ok = false
      }
    }
    if (ok && !r.repasse_definido) ok = await gravar('repasse', () => api.put(`${g}/comissao`, {
      percentual_grupo: comissaoForm.value,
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
        erroEnvio.value = 'Salvamos os dados do grupo. Complete “Seus dados” para enviar o pedido.'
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
    } else if (temErro.value) { avisarNaoEnviado(); await revelarErro() }
  } finally { confirmando.value = false }
}

// D136: resposta ao pedido de documento da moderação.
const enviandoDocPedido = ref(false)
async function onPickDocumentoPedido(files: File[], accept: string) {
  const u = st.value?.ultima
  if (files.length === 0 || !u || enviandoDocPedido.value) return
  try {
    const r = await enviarDocumentoPedido({
      files, rota: `/auth/grupo-vendedor/autorizacao/${u.id}/documento-pedido`, documento: u.documento_pedido,
      accept, aoComecar: () => { enviandoDocPedido.value = true },
    })
    if (!r.ok) { if (r.erro) message.error(r.erro); return }
    await carregar(true)
    emit('mudou')
    confirmado.value = 'documento'
  } finally { enviandoDocPedido.value = false }
}

// No fim do setup: com o modal já aberto ao montar, `carregar` usa os campos declarados acima.
watch(() => [props.show, props.grupoId], () => { if (props.show) void carregar() }, { immediate: true })

function irParaConfiguracoesDoGrupo() {
  emit('update:show', false)
  if (props.grupoId) void router.push({ name: 'atualizar-grupo', params: { grupoId: props.grupoId } })
}
</script>

<style scoped lang="sass">
.modal-intro
  margin-bottom: 12px

.form-central
  display: flex
  flex-direction: column
  gap: 10px
  text-align: left
  :deep(.n-input-number)
    width: 100%

.modal-sub, .passo-erro
  font-size: .86rem
  line-height: 1.45
  color: #c4ccd1
  margin: 0

.passo-erro
  color: #ffaaaa

.endereco
  display: grid
  gap: 2px

.entrega-opcoes
  display: flex
  flex-direction: column
  gap: 6px
  .n-checkbox
    border-radius: 9px
    padding: 10px
    background: #ffffff08
    &.n-checkbox--checked
      background: color-mix(in srgb, var(--janela-destaque) 9%, transparent)

.conectar-me
  margin: 10px 0

.observacao
  summary
    display: flex
    align-items: center
    gap: 8px
    min-height: 42px
    padding: 0 4px
    cursor: pointer
    list-style: none
    color: #c4ccd1
    font-size: .87rem
    &::-webkit-details-marker
      display: none
    &:hover, &:focus-visible
      color: var(--janela-destaque)
    svg
      width: 18px
  &[open] summary
    color: var(--janela-destaque)

.confirmar-bloco
  margin-top: 12px
  gap: 8px
  text-align: center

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
