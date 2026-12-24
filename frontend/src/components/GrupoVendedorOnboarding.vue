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
    endpoints das Configurações do grupo. O que já está cumprido aparece com ✓.
  -->
  <n-modal :mask-closable="false"
    :show="show"
    preset="card"
    :title="!loading && inscricaoFechada ? TITULO_VENDA_EM_TESTE : grupoNome ? `Vender pelo grupo ${grupoNome}` : 'Vender pelo grupo'"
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
        <div class="campo-titulo doc-pedido-titulo">Documento solicitado:</div>
        <div class="doc-pedido-nome"><strong>{{ st.ultima?.documento_pedido }}</strong></div>
        <p v-if="st.ultima?.documento_pedido_mensagem" class="doc-pedido-mensagem" data-test="grupo-doc-pedido-mensagem">{{ st.ultima.documento_pedido_mensagem }}</p>
        <template v-if="st.pode_solicitar">
          <p class="modal-sub" style="margin: 6px 0;">Tire uma foto nítida do documento e envie. Se precisar de mais de uma (frente e verso, por exemplo), dá para juntar até 5. O pedido do grupo volta para a análise.</p>
          <input ref="inputDocPedido" type="file" accept="image/*,application/pdf" multiple hidden data-test="grupo-doc-pedido-arquivo" @change="onPickDocumentoPedido" />
          <n-button class="doc-pedido-enviar" type="primary" :loading="enviandoDocPedido" :disabled="enviandoDocPedido" data-test="grupo-doc-pedido-enviar" @click="inputDocPedido?.click()">Enviar foto do documento</n-button>
        </template>
        <p v-else class="modal-sub" style="margin: 6px 0 0;">Quem administra o grupo envia o documento.</p>
      </n-alert>
      <n-alert v-else-if="statusPedido === 'pendente'" type="info" :show-icon="false" data-test="grupo-pendente" style="margin-bottom: 12px;">
        O pedido do grupo está na fila da moderação. Vocês são avisados quando for revisado.
        <template v-if="faltaCampo"> Enquanto isso, dá para completar os dados abaixo.</template>
        <!-- D143: o pedido sai com o documento ainda em análise; se a moderação
             recusar o documento, quem pediu envia outro aqui. -->
        <div v-if="st.pode_solicitar && identidadeExigida && identidadeStatus === 'rejeitada'" class="identidade-recusada" data-test="grupo-identidade-recusada">
          <EnviarIdentidade status-inicial="rejeitada" :motivo-inicial="st.requisitos_solicitante?.identidade_motivo" @mudou="onIdentidadeMudou" @enviado="(p: PreviaDoDocumento) => { previaIdentidade = p }" />
        </div>
      </n-alert>
      <!-- Teste fechado (D100): só o grupo convidado pede. -->
      <AvisoVendaEmTeste v-else-if="inscricaoFechada" data-test="grupo-inscricao-fechada" />
      <n-alert v-else-if="!st.pode_solicitar" type="info" :show-icon="false" data-test="grupo-sem-permissao">
        O grupo ainda não tem autorização para vender. Só quem administra o grupo pode pedir.
      </n-alert>

      <template v-if="mostraFormulario">
        <!-- D145 (2026-12-16): só aparece o que falta; o que já está no
             servidor não volta à tela. -->
        <div v-if="podePedir" class="modal-intro" data-test="grupo-intro">
          <p v-if="faltaAlgo">Faltou esses dados para aprovar seu grupo como vendedor, por favor preencha abaixo:</p>
          <p v-else>Os dados do grupo estão completos. Confirme para enviar o pedido.</p>
        </div>

        <div class="form-central" data-test="grupo-onboarding-form">
          <!-- Quem pede responde pelo grupo: CPF e identidade (2026-10-26). -->
          <div v-if="podePedir && st.requisitos_solicitante && (!solicitanteOk || identidadeEnviadaAgora)" class="campo">
            <div class="campo-titulo">Quem pede (você)</div>
            <!-- D143 (2026-12-15): nome, CPF e documento de quem pede são
                 preenchidos AQUI, sem sair para as Configurações do perfil. O
                 nome e o CPF são gravados no botão do fim, junto com o resto;
                 o documento sobe na hora em que a foto é confirmada. -->
            <template v-if="!solicitanteOk || identidadeEnviadaAgora">
              <p class="modal-sub">Quem pede responde pelo grupo. Estes dados são da sua conta, não do grupo.</p>
              <template v-if="faltaNome">
                <n-input v-model:value="nomeForm" :maxlength="255" :input-props="{ autocomplete: 'name' }" placeholder="Seu nome completo" :disabled="confirmando" data-test="grupo-nome" />
                <span v-if="erros.nome" class="passo-erro" data-test="grupo-erro-nome">{{ erros.nome }}</span>
              </template>
              <template v-if="!st.requisitos_solicitante.cpf_valido">
                <InputCpf v-model:value="cpfForm" :disabled="confirmando" data-test="grupo-cpf" />
                <span v-if="erros.cpf" class="passo-erro" data-test="grupo-erro-cpf">{{ erros.cpf }}</span>
              </template>
              <template v-if="identidadeExigida && identidadeStatus !== 'aprovada'">
                <p v-if="identidadeStatus === 'pendente' && identidadeEnviadaAgora" class="modal-sub" data-test="grupo-identidade-enviada">
                  ✓ Documento de identidade enviado. A moderação confere o documento junto com o pedido do grupo.
                </p>
                <!-- D137: a lente já não pede o documento de grupo que ainda não vende; o envio é aqui. -->
                <EnviarIdentidade
                  v-else-if="identidadeStatus !== 'pendente'"
                  :status-inicial="identidadeStatus as StatusIdentidade"
                  :motivo-inicial="st.requisitos_solicitante.identidade_motivo"
                  data-test="grupo-enviar-identidade"
                  @mudou="onIdentidadeMudou"
                  @enviado="(p: PreviaDoDocumento) => { previaIdentidade = p }"
                />
                <!-- Prévia do documento enviado agora (2026-12-20), como a foto do card de Minhas compras. -->
                <PreviaDocumento v-if="identidadeStatus === 'pendente' && identidadeEnviadaAgora && previaIdentidade" :previa="previaIdentidade" />
                <span v-if="erros.identidade" class="passo-erro" data-test="grupo-erro-identidade">{{ erros.identidade }}</span>
              </template>
            </template>
          </div>

          <!-- Endereço do grupo: a origem das vendas. -->
          <div v-if="!req.endereco_definido" class="campo">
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

          <!-- WhatsApp do grupo (D144): exigido para o pedido sair. -->
          <div v-if="faltaWhatsapp" class="campo">
            <div class="campo-titulo">WhatsApp do grupo</div>
            <template v-if="faltaWhatsapp">
              <p class="modal-sub">É por ele que a moderação conversa com o grupo e quem compra fala com vocês. Ele aparece na página do grupo.</p>
              <InputTelefone v-model:value="whatsappForm" :disabled="confirmando" data-test="grupo-whatsapp" />
              <span v-if="erros.whatsapp" class="passo-erro" data-test="grupo-erro-whatsapp">{{ erros.whatsapp }}</span>
            </template>
          </div>

          <!-- Chave Pix do grupo: o dinheiro da venda do grupo entra nela. -->
          <div v-if="!req.pix_configurado" class="campo">
            <div class="campo-titulo">Chave Pix do grupo</div>
            <template v-if="!req.pix_configurado">
              <p class="modal-sub">É para ela que quem compra do grupo paga.</p>
              <n-select v-model:value="pixTipoForm" :options="PIX_TIPOS" placeholder="Tipo da chave" :disabled="confirmando" />
              <n-input v-model:value="pixForm" placeholder="Chave Pix do grupo" :maxlength="255" :disabled="confirmando" data-test="grupo-pix" />
              <span v-if="erros.pix" class="passo-erro" data-test="grupo-erro-pix">{{ erros.pix }}</span>
            </template>
          </div>

          <!-- Forma de entrega do grupo (D133). -->
          <div v-if="!req.entrega_configurada" class="campo">
            <div class="campo-titulo">Forma de entrega</div>
            <template v-if="!req.entrega_configurada">
              <div v-if="req.despacho_sem_conta" class="aviso-despacho" data-test="grupo-despacho-sem-conta">
                A conta do grupo no Melhor Envio não está conectada. Conecte a conta para enviar por transportadora ou escolha outra forma de entrega.
              </div>
              <div class="entrega-opcoes">
                <n-checkbox v-model:checked="retiradaForm" :disabled="confirmando" data-test="grupo-retirada">O comprador retira com o grupo</n-checkbox>
                <n-checkbox v-model:checked="entregaLocalForm" :disabled="confirmando" data-test="grupo-entrega-local">O grupo entrega na cidade</n-checkbox>
                <n-checkbox v-if="melhorEnvio.disponivel" v-model:checked="despachoForm" :disabled="confirmando" data-test="grupo-despacho">Envio por transportadora (Melhor Envio)</n-checkbox>
              </div>
              <n-input-number v-if="entregaLocalForm" v-model:value="entregaLocalValorForm" :min="0" :step="1" placeholder="Taxa da entrega na cidade (R$)" :disabled="confirmando" style="width: 100%;" />
              <div v-if="despachoForm && melhorEnvio.disponivel" class="aviso-despacho" data-test="grupo-despacho-aviso">
                <template v-if="melhorEnvio.conectada">
                  ✓ A conta do Melhor Envio do grupo já está conectada<template v-if="melhorEnvio.conta"> ({{ melhorEnvio.conta }})</template>. Ao confirmar, você ativa o envio por transportadora.
                </template>
                <template v-else>
                  <!-- D145: conecta daqui. A autorização acontece na página do
                       Melhor Envio; o que já foi digitado fica guardado e o
                       formulário reabre preenchido na volta. -->
                  <p>Conecte a conta do grupo no Melhor Envio para calcular o frete. Criar a conta é grátis. O grupo paga a etiqueta com o saldo dessa conta.</p>
                  <p>Para gerar a etiqueta, compartilhamos com o Melhor Envio o nome, o CPF ou CNPJ, o telefone e o endereço de quem envia e de quem recebe.</p>
                  <n-button size="small" type="info" ghost class="conectar-me" :loading="conectandoMe" :disabled="confirmando || conectandoMe" data-test="grupo-conectar-melhor-envio" @click="conectarMelhorEnvio">Conectar conta do Melhor Envio</n-button>
                  <p>Você vai autorizar a conexão no Melhor Envio. Quando voltar, seus dados continuarão preenchidos.</p>
                </template>
              </div>
              <span v-if="erros.entrega" class="passo-erro" data-test="grupo-erro-entrega">{{ erros.entrega }}</span>
            </template>
          </div>

          <!-- Dia do repasse (D53): exigido para anunciar pelo grupo. -->
          <div v-if="!req.repasse_definido" class="campo">
            <div class="campo-titulo">Dia do repasse</div>
            <template v-if="!req.repasse_definido">
              <p class="modal-sub">Quando o grupo paga a parte de quem produziu. É exigido para anunciar, mesmo que hoje tudo seja do grupo.</p>
              <n-select v-model:value="repasseCicloForm" :options="REPASSE_CICLOS" placeholder="Com que frequência" :disabled="confirmando" data-test="grupo-repasse-ciclo" />
              <n-select v-if="repasseCicloForm === 'semanal'" v-model:value="repasseDiaForm" :options="DIAS_DA_SEMANA" placeholder="Dia da semana" :disabled="confirmando" />
              <n-input-number v-else-if="repasseCicloForm === 'mensal'" v-model:value="repasseDiaForm" :min="1" :max="28" :step="1" placeholder="Dia do mês (1 a 28)" :disabled="confirmando" style="width: 100%;" />
              <p v-else-if="repasseCicloForm === 'nenhum'" class="modal-sub">Todo o dinheiro das vendas fica na chave Pix do grupo, e o site não cobra repasse a ninguém.</p>
              <span v-if="erros.repasse" class="passo-erro" data-test="grupo-erro-repasse">{{ erros.repasse }}</span>
            </template>
          </div>

          <!-- Cadastro fiscal do GRUPO: a venda pelo grupo usa o perfil dele. -->
          <div v-if="mostraFiscal" class="campo">
            <div class="campo-titulo">Cadastro fiscal do grupo — qual destes o grupo tem?</div>
            <template v-if="mostraFiscal">
              <div class="fiscal-caixa">
                <CadastroFiscalForm ref="fiscalRef" :endpoint="`/auth/grupos/${grupoId}/cadastro-fiscal`" :rascunho="rascunhoFiscal" sem-botao @salvo="onFiscalSalvo" />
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
const REPASSE_CICLOS = [
  { label: 'Uma vez por mês', value: 'mensal' }, { label: 'Uma vez por semana', value: 'semanal' },
  { label: 'Sem repasse', value: 'nenhum' },
]
const DIAS_DA_SEMANA = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'].map((label, value) => ({ label, value }))
watch(repasseCicloForm, () => { repasseDiaForm.value = null })
const observacao = ref('')
const fiscalRef = ref<{ salvarAgora?: () => Promise<boolean>; lerRascunho?: () => RascunhoFiscal } | null>(null)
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
      repasseCiclo: repasseCicloForm.value, repasseDia: repasseDiaForm.value, observacao: observacao.value,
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
  if (c.cep) void onCep(c.cep)
}
// Voltar pelo botão do navegador pode trazer a página congelada, com o botão ainda girando.
const aoReaparecer = (e: PageTransitionEvent) => { if (e.persisted) conectandoMe.value = false }
onMounted(() => window.addEventListener('pageshow', aoReaparecer))
onBeforeUnmount(() => window.removeEventListener('pageshow', aoReaparecer))

function validarTudo(): boolean {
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
    if (faltaIdentidade.value) e.identidade = 'Envie o seu documento de identidade no botão acima'
  }
  if (!r.endereco_definido) {
    if (cepForm.value.replace(/\D/g, '').length !== 8) e.endereco = 'Informe o CEP do grupo (8 dígitos)'
    else if (erros.value.endereco) e.endereco = erros.value.endereco
  }
  if (faltaWhatsapp.value) {
    const d = somenteDigitos(whatsappForm.value)
    if (d.length < 10 || d.length > 13) e.whatsapp = 'Informe o WhatsApp do grupo com DDD (ex.: 43 99999-9999)'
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

const confirmado = ref<'pedido' | 'dados' | 'documento' | null>(null)
const faltaConectarMelhorEnvio = ref(false)
/** Ainda há o que enviar por aqui (campo em branco ou documento pedido)? Então o formulário continua aberto. */
const aindaFalta = computed(() => !!st.value?.pode_solicitar && (faltaCampo.value || statusPedido.value === 'aguardando_documento'))
function fecharConfirmado() {
  const continuar = aindaFalta.value
  confirmado.value = null
  if (!continuar) emit('update:show', false)
}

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
        erros.value.fiscal = 'Responda o cadastro fiscal do grupo: marque uma das opções e informe o documento'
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
        erroEnvio.value = 'Os dados do grupo foram salvos, mas o pedido ainda não saiu: falta completar o item "Quem pede (você)".'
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
  const files = Array.from(input.files ?? [])
  input.value = ''
  const u = st.value?.ultima
  if (files.length === 0 || !u || enviandoDocPedido.value) return
  try {
    const r = await enviarDocumentoPedido({
      files, rota: `/auth/grupo-vendedor/autorizacao/${u.id}/documento-pedido`, documento: u.documento_pedido,
      accept: 'image/*,application/pdf', aoComecar: () => { enviandoDocPedido.value = true },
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

.doc-pedido-titulo
  text-align: center

.doc-pedido-nome
  margin: 24.5px 0
  text-align: center
  overflow-wrap: anywhere

.doc-pedido-enviar
  display: flex
  width: fit-content
  margin: 35px auto 0

.identidade-recusada
  margin-top: 10px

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
  p
    margin: 0 0 8px
    &:last-child
      margin-bottom: 0

.conectar-me
  display: flex
  width: fit-content
  margin: 0 auto 8px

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
