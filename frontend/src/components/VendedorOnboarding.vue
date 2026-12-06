<template>
  <!--
    Onboarding de vendedor em tiers — aberto pelo Mercado quando o usuário
    tenta anunciar sem ter o cadastro aprovado (Tier 0), e reutilizável de
    qualquer lugar via v-model:show.

      Tier 0 (anunciar)  : CPF válido + termos assinados + aprovação manual
                           (documentos revisados pela moderação)
      Tier 1 (receber)   : chave Pix configurada
      Tier 2 (categorias): autorizações específicas (ex.: sementes crioulas)
  -->
  <n-modal :mask-closable="false"
    :show="show"
    preset="card"
    title="Quero vender na feirinha"
    style="width: 92vw; max-width: 560px;"
    @update:show="(v: boolean) => emit('update:show', v)"
  >
    <n-spin v-if="loading" style="width: 100%;" />
    <!-- Teste fechado (D100): com o modo ligado no servidor, só quem a
         moderação convidou vê o formulário. Os outros leem o aviso — o
         servidor recusaria o pedido e o envio de documento de qualquer jeito. -->
    <template v-else-if="tier && inscricaoFechada">
      <n-alert type="info" :show-icon="false" data-test="inscricao-fechada">
        <div class="campo-label" style="margin-bottom: 4px;">Inscrições fechadas durante o teste</div>
        <p style="margin: 0;">
          A {{ NOME_DA_FEIRINHA }} está em fase de teste: por enquanto só vende quem foi
          convidado. As inscrições abrem para todo mundo ao fim do teste — até lá
          você pode comprar normalmente.
        </p>
      </n-alert>
    </template>
    <template v-else-if="tier">
      <!-- ── Intro enxuta ── -->
      <div class="modal-intro">
        <p>Para vender na {{ NOME_DA_FEIRINHA }}, você vai precisar:</p>
      </div>

      <!-- ── Checklist único ──
           Sem títulos de etapa: uma lista só, na ordem em que o vendedor
           resolve. Cada item continua amarrado ao requisito real do
           /auth/vendedor/tier (✓ quando cumprido); o último é a solicitação
           de aprovação, cujo formulário é a seção de baixo do modal. -->
      <!-- ── Checklist RESOLVÍVEL aqui mesmo ──
           Cada requisito em aberto traz o próprio mini-formulário embaixo:
           salvar chama o MESMO endpoint do perfil e recarrega o tier — o ✓
           acende na hora, sem sair do modal. Quebra a barreira de entrada:
           antes a lista só apontava para o perfil. O atalho para o perfil
           continua no rodapé, para quem preferir o formulário completo. -->
      <div class="tier-bloco">
        <ul class="tier-lista">
          <li :class="{ ok: tier.anunciar.requisitos.cpf_valido }">
            Cadastrar o CPF
            <div v-if="!tier.anunciar.requisitos.cpf_valido" class="passo-form">
              <InputCpf v-model:value="cpfForm" size="small" :disabled="salvandoPasso === 'cpf'" style="max-width: 200px;" data-test="onboarding-cpf" />
              <n-button size="small" type="primary" :loading="salvandoPasso === 'cpf'" :disabled="!cpfForm.trim()" @click="salvarCpf">Salvar</n-button>
              <span v-if="errosPasso.cpf" class="passo-erro">{{ errosPasso.cpf }}</span>
            </div>
          </li>
          <li :class="{ ok: tier.anunciar.requisitos.endereco_definido }">
            Cadastrar endereço
            <div v-if="!tier.anunciar.requisitos.endereco_definido" class="passo-form passo-form-col">
              <p class="modal-sub">É ele que diz em qual município você entrega e aceita retirada — sem isso o anúncio não chega a nenhum comprador. Só o CEP basta.</p>
              <div class="passo-form">
                <n-input v-model:value="cepForm" size="small" :input-props="{ inputmode: 'numeric' }" placeholder="CEP (00000-000)" :disabled="salvandoPasso === 'endereco'" style="max-width: 160px;" />
                <n-input v-model:value="complementoForm" size="small" placeholder="Complemento (opcional)" :disabled="salvandoPasso === 'endereco'" style="max-width: 200px;" />
                <n-button size="small" type="primary" :loading="salvandoPasso === 'endereco'" :disabled="!cepForm.trim()" @click="salvarEnderecoRapido">Salvar</n-button>
              </div>
              <span v-if="errosPasso.endereco" class="passo-erro">{{ errosPasso.endereco }}</span>
            </div>
          </li>
          <li :class="{ ok: tier.anunciar.requisitos.whatsapp_cadastrado }">
            Cadastrar WhatsApp
            <div v-if="!tier.anunciar.requisitos.whatsapp_cadastrado" class="passo-form passo-form-col">
              <p class="modal-sub">É por ele que o comprador manda o comprovante do Pix e a moderação fala com você.</p>
              <div class="passo-form">
                <n-input v-model:value="whatsappForm" size="small" :input-props="{ inputmode: 'tel' }" placeholder="(43) 99999-9999" :disabled="salvandoPasso === 'whatsapp'" style="max-width: 200px;" />
                <n-button size="small" type="primary" :loading="salvandoPasso === 'whatsapp'" :disabled="!whatsappForm.trim()" @click="salvarWhatsapp">Salvar</n-button>
              </div>
              <span v-if="errosPasso.whatsapp" class="passo-erro">{{ errosPasso.whatsapp }}</span>
            </div>
          </li>
          <li :class="{ ok: tier.receber.pix_configurado }">
            Cadastrar chave PIX
            <div v-if="!tier.receber.pix_configurado" class="passo-form">
              <n-select v-model:value="pixTipoForm" size="small" :options="PIX_TIPOS" placeholder="tipo" style="width: 120px;" :disabled="salvandoPasso === 'pix'" />
              <InputChavePix v-model:value="pixForm" :tipo="pixTipoForm" size="small" placeholder="sua chave Pix" :disabled="salvandoPasso === 'pix'" style="max-width: 220px;" data-test="onboarding-pix" />
              <n-button size="small" type="primary" :loading="salvandoPasso === 'pix'" :disabled="!pixForm.trim() || !pixTipoForm" @click="salvarPix">Salvar</n-button>
              <span v-if="errosPasso.pix" class="passo-erro">{{ errosPasso.pix }}</span>
            </div>
          </li>
          <li :class="{ ok: tier.anunciar.requisitos.entrega_configurada }">
            Escolher ao menos uma forma de entrega
            <div v-if="!tier.anunciar.requisitos.entrega_configurada" class="passo-form passo-form-col">
              <n-checkbox v-model:checked="entregaRetiradaForm" size="small">O comprador retira comigo</n-checkbox>
              <div class="passo-form">
                <n-checkbox v-model:checked="entregaLocalForm" size="small">Eu entrego na cidade</n-checkbox>
                <n-input-number v-if="entregaLocalForm" v-model:value="entregaLocalValorForm" size="small" :min="0" :step="1" placeholder="taxa (R$)" style="width: 130px;" />
              </div>
              <p class="modal-sub">
                📮 <strong>Despachar por transportadora ou Correios</strong>: quem tem
                MEI ou outro CNPJ despacha normalmente (o MEI é gratuito, sai na
                hora no site do governo e dispensa a nota na venda para pessoa
                física). Quem vende só com CPF também pode ligar o despacho no
                perfil: o pacote vai com declaração de conteúdo, e a
                responsabilidade por poder usá-la é de quem vende.
              </p>
              <n-button size="small" type="primary" :loading="salvandoPasso === 'entrega'" :disabled="!entregaRetiradaForm && !entregaLocalForm" style="align-self: flex-start;" @click="salvarEntregaRapida">Salvar</n-button>
              <span v-if="errosPasso.entrega" class="passo-erro">{{ errosPasso.entrega }}</span>
            </div>
          </li>
          <li :class="{ ok: tier.anunciar.requisitos.cadastro_fiscal_respondido }">
            Responder o cadastro fiscal ("qual destes você tem?" — logo abaixo).
            <span class="modal-sub">Vender só com CPF vale; nota fiscal (MEI ou mais) só é obrigatória para enviar pelos Correios ou vender para empresa (CNPJ).</span>
          </li>
          <li :class="{ ok: tier.anunciar.requisitos.aprovado_como_vendedor }">
            Solicitar autorização para vender
            <n-tag v-if="solicitacaoStatus" size="tiny" :type="solicitacaoTagType">
              {{ solicitacaoStatus === 'aguardando_documento' ? 'falta um documento' : solicitacaoStatus }}
            </n-tag>
          </li>
        </ul>
        <!-- Para quem prefere o formulário completo (mais endereços, cidades
             de entrega, Correios, privacidade dos contatos). -->
        <n-button size="tiny" secondary style="margin-top: 8px;" @click="irParaPerfil">
          Prefiro cadastrar pelo perfil completo
        </n-button>
      </div>

      <!-- Categorias restritas (sementes crioulas) saíram do modal: a
           autorização específica é solicitada na tela de anúncio, onde o
           vendedor escolhe a categoria — aqui só confundia. -->

      <!-- ── Quanto custa (D78, 2026-11-01): nada. ──
           A Feirinha não cobra mensalidade nem comissão: o comprador paga por
           Pix direto para quem vende. O site é custeado por doação, e as
           contas ficam abertas no grupo da plataforma (D79). -->
      <div class="tier-bloco">
        <div class="tier-titulo">
          <n-tag type="default" size="small">R$</n-tag>
          Quanto custa vender
        </div>
        <p v-if="faseDeTeste" class="modal-sub" style="margin-left: 30px;" data-test="custo-fase-teste">
          Durante a fase de teste da {{ NOME_DA_FEIRINHA }} não há mensalidade. Quando ela
          passar a valer, avisamos antes: o primeiro mês será de teste, sem custo,
          e depois há uma mensalidade fixa de quem vende, sem comissão por venda.
          Quem compra paga por Pix direto para você.
        </p>
        <p v-else class="modal-sub" style="margin-left: 30px;">
          O primeiro mês é de teste, sem custo. Depois há uma mensalidade fixa de
          quem vende, sem comissão por venda: quem compra paga por Pix direto para
          você. O valor e como pagar ficam em Configurações → Mensalidade.
        </p>
      </div>

      <!-- ── Solicitação de aprovação (Tier 0) ── -->
      <!-- D95: a moderação pediu um documento que faltou. A pessoa lê a
           mensagem, escolhe a foto (com prévia antes de enviar) e a
           solicitação volta para a fila — sem refazer o pedido inteiro. -->
      <template v-if="solicitacaoStatus === 'aguardando_documento' && solicitacao">
        <n-divider style="margin: 12px 0;" />
        <n-alert type="warning" :show-icon="false" data-test="doc-pedido">
          <div class="campo-label" style="margin-bottom: 4px;">A moderação pediu um documento</div>
          <div><strong>{{ solicitacao.documento_pedido }}</strong></div>
          <p v-if="solicitacao.documento_pedido_mensagem" class="doc-pedido-mensagem" data-test="doc-pedido-mensagem">{{ solicitacao.documento_pedido_mensagem }}</p>
          <p class="modal-sub" style="margin: 6px 0;">
            Tire uma foto nítida do documento e envie. Ela fica em área privada, só a moderação vê,
            e a sua solicitação volta para a análise.
          </p>
          <input ref="inputDocPedido" type="file" accept="image/*" hidden data-test="doc-pedido-arquivo" @change="onPickDocumentoPedido" />
          <n-button type="primary" :loading="enviandoDocPedido" :disabled="enviandoDocPedido" data-test="doc-pedido-enviar" @click="inputDocPedido?.click()">
            Enviar foto do documento
          </n-button>
        </n-alert>
      </template>
      <template v-else-if="!tier.anunciar.requisitos.aprovado_como_vendedor && solicitacaoStatus !== 'pendente'">
        <n-divider style="margin: 12px 0;" />
        <div class="campo-label">Solicitar aprovação como vendedor</div>
        <p class="modal-sub">
          Anexe um <strong>documento de identificação com foto</strong> (RG ou
          CNH) e o seu <strong>CPF</strong> (se não constar no documento, anexe
          os dois). Os documentos ficam guardados em área privada — só a
          moderação os vê — como registro de quem vende na plataforma.
        </p>
        <!--
          A moderação precisa falar com uma pessoa de verdade para concluir a
          análise; sem WhatsApp e sem nome no perfil o pedido trava na fila.
        -->
        <n-alert type="info" :show-icon="false" style="margin-bottom: 8px;">
          Confira seus dados de contato antes de enviar — nome, WhatsApp e
          endereço atualizados no perfil. É por eles que a moderação entra em
          contato para concluir a análise.
          <n-button size="tiny" secondary style="margin-top: 6px;" @click="irParaPerfil">
            Revisar meus dados
          </n-button>
        </n-alert>
        <!-- Passo "Cadastro fiscal": a mesma pergunta do perfil, aqui dentro
             do pedido — o servidor recusa a solicitação sem resposta (422). -->
        <div class="campo-label" style="margin-top: 4px;">Cadastro fiscal — qual destes você tem?</div>
        <CadastroFiscalForm
          endpoint="/auth/perfil/cadastro-fiscal"
          @salvo="onCadastroFiscalSalvo"
        />
        <n-divider style="margin: 12px 0;" />
        <div class="campo-label">Documentos</div>
        <div class="docs-upload">
          <div
            v-for="(d, i) in docs"
            :key="i"
            class="doc-thumb"
            :style="{ backgroundImage: `url(${d.preview})` }"
          >
            <button class="doc-remove" type="button" @click="docs.splice(i, 1)">×</button>
          </div>
          <label class="doc-add">
            <input type="file" accept="image/*" hidden :disabled="uploadingDoc" @change="onPickDocumento" />
            <span v-if="uploadingDoc">…</span>
            <span v-else>+ doc</span>
          </label>
        </div>
        <n-input
          v-model:value="observacao"
          type="textarea"
          :rows="2"
          :maxlength="2000"
          placeholder="Observação (opcional): o que pretende vender, de onde vem a produção…"
          style="margin: 8px 0;"
        />
        <n-button
          type="primary"
          block
          :loading="enviando"
          :disabled="docs.length === 0 || !cadastroFiscalRespondido"
          @click="enviarSolicitacao"
        >
          Enviar para revisão
        </n-button>
        <p v-if="!cadastroFiscalRespondido" class="modal-sub" style="margin-top: 6px;">
          Salve o cadastro fiscal acima para liberar o envio.
        </p>
        <n-alert v-if="erroEnvio" type="error" :show-icon="false" style="margin-top: 8px;">{{ erroEnvio }}</n-alert>
      </template>
      <n-alert v-else-if="solicitacaoStatus === 'pendente'" type="info" style="margin-top: 8px;">
        Sua solicitação está na fila da moderação. Você será notificado quando for revisada.
      </n-alert>
      <n-alert v-if="rejectionReason" type="warning" style="margin-top: 8px;">
        <strong>Última revisão:</strong> {{ rejectionReason }}
      </n-alert>
    </template>
  </n-modal>
</template>

<script setup lang="ts">
import { NOME_DA_FEIRINHA } from '../utils/nomeDaFeirinha'
import { ref, computed, watch } from 'vue'
import InputCpf from './InputCpf.vue'
import InputChavePix from './InputChavePix.vue'
import { useRouter } from 'vue-router'
import { useBackButtonClose } from '../utils/backButtonClose'
import { persistRef, clearPersisted } from '../utils/persistState'
import { useMessage } from 'naive-ui'
import { api } from '../utils/api'
import { prepararArquivoParaEnvio } from '../utils/imageCompression'
import { confirmarArquivo } from '../utils/confirmarArquivo'
import { isValidCpf, somenteDigitos } from '../utils/documentosFiscais'
import CadastroFiscalForm, { type CadastroFiscalDto } from '../components/CadastroFiscalForm.vue'

interface TierStatus {
  anunciar: {
    liberado: boolean
    aprovacao_exigida: boolean
    /** Teste fechado (D100): só convidados pedem a autorização. */
    teste_fechado?: { ativo: boolean; convidado: boolean; inscricao_aberta: boolean }
    requisitos: {
      cpf_valido: boolean
      termos_assinados: boolean
      whatsapp_cadastrado: boolean
      aprovado_como_vendedor: boolean
      cadastro_fiscal_respondido?: boolean
      endereco_definido: boolean
      entrega_configurada: boolean
    }
    solicitacao: {
      id: string; status: string; submitted_at: string; rejection_reason: string | null
      // D95: o documento que a moderação pediu e a mensagem dela (status aguardando_documento).
      documento_pedido?: string | null; documento_pedido_mensagem?: string | null; documento_pedido_em?: string | null
    } | null
  }
  receber: { liberado: boolean; pix_configurado: boolean }
  categorias: { sementes_crioulas: boolean }
}

const props = defineProps<{ show: boolean }>()

const emit = defineEmits<{ (e: 'update:show', v: boolean): void; (e: 'liberado'): void }>()

const message = useMessage()
const router = useRouter()

// Botão voltar (Android / gesto) fecha o modal em vez de sair da tela — o
// mesmo tratamento que os modais do Mercado recebem.
const aberto = computed<boolean>({
  get: () => props.show,
  set: (v) => emit('update:show', v),
})
useBackButtonClose(aberto)

/** Fecha o onboarding e leva ao perfil, onde o endereço é cadastrado. */
function irParaPerfil() {
  emit('update:show', false)
  void router.push({ name: 'perfil' })
}

const loading = ref(false)
const tier = ref<TierStatus | null>(null)

// Planos anunciados no modal (D35, docs/MONETIZACAO.md). Preço FIXO — não
// varia com quanto se vendeu (promessa que só se cumpre com custos fixos se
// for fixa). O grupo paga um plano (a associação, um Pix, de preferência
// anual pós-colheita — o grupo é o caixa); quem vende sozinho paga o seu; a
// faixa gratuita individual (poucos anúncios, teto baixo) é permanente.
// Revisto só com dado real do piloto; qualquer mudança avisada com 3 meses.
// Faixas por TAMANHO do grupo (nunca por volume vendido): tamanho é o que mede
// o quanto o grupo usa a ferramenta, é conhecido pelo grupo e não muda com a
// safra. Membro = quem tem qualquer permissão ativa no grupo. Valores
// provisórios até o piloto medir; a estrutura é o que se anuncia.
// Ordem: vendedor sozinho primeiro — é a opção de quem chega sem grupo (a
// maioria de quem abre este modal); as faixas de grupo vêm em seguida.

const solicitacao = computed(() => tier.value?.anunciar.solicitacao ?? null)
const solicitacaoStatus = computed(() => tier.value?.anunciar.solicitacao?.status ?? null)
// Teste fechado (D100): porta fechada para quem não foi convidado. Quem já
// está aprovado ou tem pedido em andamento segue o fluxo normal.
/** Fase de teste: ninguém paga mensalidade (2026-11-27). */
const faseDeTeste = computed(() => tier.value?.anunciar.teste_fechado?.ativo === true)
const inscricaoFechada = computed(() => {
  const a = tier.value?.anunciar
  if (!a?.teste_fechado?.ativo || a.teste_fechado.inscricao_aberta) return false
  if (a.requisitos.aprovado_como_vendedor) return false
  return !['pendente', 'aguardando_documento'].includes(a.solicitacao?.status ?? '')
})
const rejectionReason = computed(() => tier.value?.anunciar.solicitacao?.rejection_reason ?? null)
const solicitacaoTagType = computed(() => {
  const s = solicitacaoStatus.value
  if (s === 'aprovada') return 'success'
  if (s === 'pendente' || s === 'aguardando_documento') return 'warning'
  return 'error'
})

// D95 — resposta ao pedido de documento da moderação. Escolher o arquivo abre
// a prévia ("é este mesmo?"); confirmando, a foto vai para o bucket privado e
// a solicitação volta para a fila.
const inputDocPedido = ref<HTMLInputElement | null>(null)
const enviandoDocPedido = ref(false)
async function onPickDocumentoPedido(e: Event) {
  const input = e.target as HTMLInputElement
  const file = input.files?.[0]
  input.value = ''
  const s = solicitacao.value
  if (!file || !s || enviandoDocPedido.value) return
  if (file.size > 5 * 1024 * 1024) { message.error('Documento muito grande (máximo 5MB)'); return }
  if (!(await confirmarArquivo(file, { titulo: `Enviar esta foto como "${s.documento_pedido ?? 'documento'}"?`, confirmar: 'Enviar para a moderação' }))) return
  enviandoDocPedido.value = true
  try {
    const form = new FormData()
    const arquivo = await prepararArquivoParaEnvio(file)
    form.append('file', arquivo, arquivo.name)
    const res = await api.postForm(`/auth/vendedor/autorizacao/${s.id}/documento-pedido`, form)
    const data = await res.json().catch(() => ({}))
    if (!res.ok) { message.error(data?.error ?? 'Falha ao enviar o documento'); return }
    message.success('Documento enviado. Sua solicitação voltou para a análise da moderação.')
    await carregar()
  } catch { message.error('Erro ao enviar o documento') }
  finally { enviandoDocPedido.value = false }
}

const docs = ref<{ imagem_id: string; descricao: string; preview: string }[]>([])
const observacao = ref('')
const uploadingDoc = ref(false)
const enviando = ref(false)
// Mensagem do 422 do servidor (ex.: cadastro fiscal faltando) inline, não só toast.
const erroEnvio = ref<string | null>(null)
const cadastroFiscalRespondido = computed(() => tier.value?.anunciar.requisitos.cadastro_fiscal_respondido === true)
function onCadastroFiscalSalvo(_dto: CadastroFiscalDto) {
  if (tier.value) tier.value.anunciar.requisitos.cadastro_fiscal_respondido = true
}

// Documentos já enviados e observação digitada sobrevivem ao reload (os
// uploads acontecem na hora da escolha, então os imagem_ids continuam
// válidos). Limpos no envio bem-sucedido da solicitação.
persistRef('vendedorOnboarding:docs', docs)
persistRef('vendedorOnboarding:obs', observacao)

async function carregar() {
  loading.value = true
  try {
    // Só o tier: recebimento e entrega são editados no perfil, não aqui.
    const tierRes = await api.get('/auth/vendedor/tier')
    if (tierRes.ok) {
      tier.value = await tierRes.json()
      if (tier.value?.anunciar.liberado) emit('liberado')
    } else message.error('Falha ao carregar seu status de vendedor')
  } catch { message.error('Erro de conexão') }
  finally { loading.value = false }
}

// Upload PRIVADO de documento (pasta documentos/ do bucket privado) — ver
// enviarDocumentoVendedor na API. Fotos de produto continuam no POST /imagens.
async function onPickDocumento(e: Event) {
  const input = e.target as HTMLInputElement
  const file = input.files?.[0]
  if (!file) return
  if (file.size > 5 * 1024 * 1024) {
    message.error('Documento muito grande (máximo 5MB)')
    input.value = ''
    return
  }
  uploadingDoc.value = true
  try {
    const form = new FormData()
    const arquivo = await prepararArquivoParaEnvio(file)
    form.append('file', arquivo, arquivo.name)
    // Documento de identificação vai para o BUCKET PRIVADO (só a moderação
    // vê) — nunca pelo POST /imagens público. Preview local (object URL):
    // o servidor não devolve URL nenhuma de propósito.
    const res = await api.postForm('/auth/vendedor/autorizacao/documento', form)
    const data = await res.json().catch(() => ({}))
    if (!res.ok || !data?.imagem?.id) {
      message.error(data?.error ?? 'Falha ao enviar documento')
      return
    }
    docs.value.push({ imagem_id: data.imagem.id, descricao: file.name, preview: URL.createObjectURL(file) })
  } catch { message.error('Erro ao enviar documento') }
  finally { uploadingDoc.value = false; input.value = '' }
}

async function enviarSolicitacao() {
  if (docs.value.length === 0) return
  enviando.value = true
  erroEnvio.value = null
  try {
    const r = await api.post('/auth/vendedor/autorizacao', {
      documentos: docs.value.map((d) => ({ imagem_id: d.imagem_id, descricao: d.descricao })),
      observacao: observacao.value.trim() || null,
    })
    if (r.ok) {
      message.success('Solicitação enviada — aguarde a revisão da moderação.')
      docs.value = []
      observacao.value = ''
      clearPersisted('vendedorOnboarding:docs')
      clearPersisted('vendedorOnboarding:obs')
      await carregar()
    } else {
      const body = await r.json().catch(() => ({}))
      erroEnvio.value = body?.error ?? 'Falha ao enviar solicitação'
      message.error(erroEnvio.value ?? '')
    }
  } catch { message.error('Erro de conexão') }
  finally { enviando.value = false }
}

// `immediate: true`: o chamador persiste o `show` (persistRef) — depois de um
// reload o modal volta ABERTO, e sem o immediate o carregar() nunca rodava:
// `tier` ficava nulo e o modal renderizava só o cabeçalho, vazio.
// ── Mini-formulários do checklist — mesmos endpoints do perfil ──────────────
// Salvou → recarrega o tier → o ✓ acende sem sair do modal. Erros aparecem
// numa linha só (`erroPasso`), abaixo da lista.
const salvandoPasso = ref<'cpf' | 'endereco' | 'whatsapp' | 'pix' | 'entrega' | null>(null)
/** Erro POR PASSO, mostrado embaixo do próprio campo — inclui a recusa do
 *  servidor (ex.: "CPF já cadastrado em outra conta") e a validação local. */
const errosPasso = ref<Record<string, string | null>>({})
const cpfForm = ref('')
const cepForm = ref('')
const complementoForm = ref('')
const whatsappForm = ref('')
const pixForm = ref('')
const pixTipoForm = ref<string | null>(null)
const PIX_TIPOS = [
  { label: 'CPF', value: 'cpf' },
  { label: 'Telefone', value: 'telefone' },
  { label: 'E-mail', value: 'email' },
  { label: 'Aleatória', value: 'aleatoria' },
]
const entregaRetiradaForm = ref(false)
const entregaLocalForm = ref(false)
const entregaLocalValorForm = ref<number | null>(null)

async function passo(nome: NonNullable<typeof salvandoPasso.value>, fn: () => Promise<Response>, okMsg: string) {
  salvandoPasso.value = nome
  errosPasso.value[nome] = null
  try {
    const r = await fn()
    const data = await r.json().catch(() => ({}))
    if (!r.ok) { errosPasso.value[nome] = data?.error ?? 'Não foi possível salvar'; return }
    message.success(okMsg)
    await carregar()
  } catch { errosPasso.value[nome] = 'Erro de conexão' }
  finally { salvandoPasso.value = null }
}
function salvarCpf() {
  // Recusa local antes do POST: dígito verificador errado é o erro mais
  // comum e merece resposta imediata, não uma viagem ao servidor.
  if (!isValidCpf(somenteDigitos(cpfForm.value))) {
    errosPasso.value.cpf = 'CPF inválido — confira os 11 dígitos'
    return
  }
  void passo('cpf', () => api.put('/auth/profile/recebimento', { cpf: cpfForm.value.trim() }), 'CPF salvo')
}
const salvarEnderecoRapido = () => passo('endereco', () => api.post('/auth/profile/enderecos', {
  cep: cepForm.value.replace(/\D/g, ''),
  complemento: complementoForm.value.trim() || undefined,
  publico: false,
}), 'Endereço salvo')
const salvarWhatsapp = () => passo('whatsapp', () => api.post('/auth/profile/whatsapp', {
  whatsapp_number: whatsappForm.value.trim(),
  publico: true,
}), 'WhatsApp salvo')
/** Recusa local da chave por tipo — formato, não titularidade. */
function erroChavePix(tipo: string, chave: string): string | null {
  if (tipo === 'cpf') {
    return isValidCpf(somenteDigitos(chave)) ? null : 'Chave do tipo CPF precisa ser um CPF válido (11 dígitos)'
  }
  if (tipo === 'telefone') {
    const d = somenteDigitos(chave)
    return d.length >= 10 && d.length <= 13 ? null : 'Telefone inválido — use DDD + número (ex.: 43 99999-9999)'
  }
  if (tipo === 'email') {
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(chave) ? null : 'E-mail inválido — confira o endereço'
  }
  // aleatória: UUID gerado pelo banco — 32 hex, com ou sem hífens.
  return /^[0-9a-fA-F]{8}-?[0-9a-fA-F]{4}-?[0-9a-fA-F]{4}-?[0-9a-fA-F]{4}-?[0-9a-fA-F]{12}$/.test(chave)
    ? null
    : 'Chave aleatória inválida — copie a chave completa do app do banco'
}
function salvarPix() {
  const tipo = pixTipoForm.value
  if (!tipo) return
  const erro = erroChavePix(tipo, pixForm.value.trim())
  if (erro) { errosPasso.value.pix = erro; return }
  void passo('pix', () => api.put('/auth/profile/recebimento', {
    pix_key: pixForm.value.trim(),
    pix_key_type: tipo,
  }), 'Chave Pix salva')
}
const salvarEntregaRapida = () => passo('entrega', () => api.put('/auth/profile/entrega', {
  retirada_local: entregaRetiradaForm.value,
  // null = não faço entrega na cidade; 0 = faço de graça.
  entrega_local_valor: entregaLocalForm.value ? (entregaLocalValorForm.value ?? 0) : null,
}), 'Forma de entrega salva')

watch(() => props.show, (v) => { if (v) void carregar() }, { immediate: true })
</script>

<style scoped lang="sass">
// D95: a mensagem que a moderação escreveu, com as quebras de linha dela.
.doc-pedido-mensagem
  margin: 6px 0 0
  white-space: pre-wrap
  overflow-wrap: anywhere

.passo-form
  display: flex
  flex-wrap: wrap
  align-items: center
  gap: 6px
  margin: 6px 0 2px

.passo-form-col
  flex-direction: column
  align-items: stretch

  > .passo-form
    margin: 0

  .modal-sub
    margin: 0

.passo-erro
  display: block
  margin-top: 6px
  font-size: 0.8rem
  color: #e88080

.modal-intro
  margin-bottom: 14px
  padding-bottom: 10px
  border-bottom: 1px solid rgba(128, 128, 128, 0.25)

  p
    font-size: 0.85rem
    opacity: 0.85
    margin: 0 0 8px

    &:last-child
      margin-bottom: 0

.tier-bloco
  margin-bottom: 10px

.tier-titulo
  display: flex
  align-items: center
  gap: 8px
  font-weight: 700
  margin-bottom: 4px

.tier-lista
  list-style: none
  margin: 0
  padding-left: 30px

  li
    font-size: 0.85rem
    opacity: 0.75
    &::before
      content: '○ '
    &.ok
      opacity: 1
      &::before
        content: '✓ '
        color: #63e2b7
// Faixas de preço: linhas informativas, não itens de checklist — bolinha
// neutra no lugar do ✓/○ de requisito.
.preco-faixas li,
.preco-faixas li.ok
  opacity: 0.85
  &::before
    content: '• '
    color: inherit

.campo-label
  font-weight: 700
  margin-bottom: 6px

.modal-sub
  font-size: 0.8rem
  opacity: 0.7
  margin: 0 0 8px

.docs-upload
  display: flex
  flex-wrap: wrap
  gap: 8px

.doc-thumb
  width: 64px
  height: 64px
  border-radius: 6px
  background-size: cover
  background-position: center
  position: relative

.doc-remove
  position: absolute
  top: -6px
  right: -6px
  width: 20px
  height: 20px
  border-radius: 50%
  border: none
  background: rgba(0, 0, 0, 0.7)
  color: #fff
  cursor: pointer
  line-height: 1

.doc-add
  width: 64px
  height: 64px
  border: 1px dashed rgba(128, 128, 128, 0.6)
  border-radius: 6px
  display: flex
  align-items: center
  justify-content: center
  cursor: pointer
  font-size: 0.8rem
  opacity: 0.8
</style>
