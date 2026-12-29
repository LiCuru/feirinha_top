<template>
  <!--
    Onboarding de vendedor em tiers — aberto pelo Mercado quando o usuário
    tenta anunciar sem ter o cadastro aprovado (Tier 0), e reutilizável de
    qualquer lugar via v-model:show.

      Tier 0 (anunciar)  : CPF válido + termos assinados + aprovação manual
                           (documentos revisados pela moderação)
      Tier 1 (receber)   : chave Pix configurada
  -->
  <n-modal
    :mask-closable="somentePedido && solicitacaoStatus === 'pendente'"
    :show="show && !(somentePedido && confirmado)"
    preset="card"
    :title="titulo"
    :content-style="{ minHeight: 0, overflowY: 'auto', overscrollBehavior: 'contain', padding: '12px var(--janela-recuo) 20px' }"
    :style="{ maxHeight: 'calc(100dvh - 28px)', width: '92vw', maxWidth: somentePedido ? '440px' : '560px' }"
    @update:show="(v: boolean) => emit('update:show', v)"
  >
    <!-- D163: o aviso abre direto no pedido, antes de eventuais campos pendentes. -->
    <SituacaoPedidoVenda
      v-if="!loading && emAnalise && solicitacao"
      :pedido="solicitacao"
      :com-formulario="faltaCampo"
      pode-enviar
      :enviando="enviandoDocPedido"
      @escolher="onPickDocumentoPedido"
      @fechar="emit('update:show', false)"
    />
    <n-spin v-if="loading" style="width: 100%;" />
    <!-- Teste fechado (D100): com o modo ligado no servidor, só quem a
         moderação convidou vê o formulário. Os outros leem o aviso — o
         servidor recusaria o pedido e o envio de documento de qualquer jeito. -->
    <AvisoVendaEmTeste v-else-if="tier && inscricaoFechada" data-test="inscricao-fechada" />
    <template v-else-if="tier && !somentePedido">
      <!-- ── Formulário único ── UM botão no fim grava tudo na ordem
           (confirmarTudo). Desde 2026-12-27 tem o desenho do "Vender pelo
           grupo": partes que abrem e fecham, só com o que falta, abertas na
           primeira pendente. Recolhidas, continuam montadas: nada digitado
           se perde. Os endpoints são os mesmos do perfil. -->
      <p v-if="podeSolicitar" class="modal-sub intro">Preencha só o que falta.</p>
      <div ref="formulario" class="form-central" data-test="onboarding-form">
        <SecaoPedidoVenda v-if="mostraPessoa" titulo="Seus dados" :icone="PersonOutline" v-bind="estadoSecao('pessoa')">
          <!-- É pelo nome que a moderação confere o documento e chama a pessoa para conversar. -->
          <template v-if="faltaNome">
            <n-input v-model:value="nomeForm" :maxlength="255" :input-props="{ autocomplete: 'name', 'aria-label': 'Seu nome completo' }" placeholder="Seu nome completo" :disabled="confirmando" data-test="onboarding-nome" />
            <span v-if="errosPasso.nome" class="passo-erro" data-test="erro-nome">{{ errosPasso.nome }}</span>
          </template>
          <template v-if="!tier.anunciar.requisitos.cpf_valido">
            <InputCpf v-model:value="cpfForm" placeholder="Seu CPF" :disabled="confirmando" data-test="onboarding-cpf" />
            <span v-if="errosPasso.cpf" class="passo-erro" data-test="erro-cpf">{{ errosPasso.cpf }}</span>
          </template>
          <template v-if="podeSolicitar">
            <p class="modal-sub">
              Anexe um <strong>documento de identificação com foto</strong> (RG ou
              CNH) e o seu <strong>CPF</strong>. Só a moderação vê.
            </p>
            <!-- Prévia de cada documento: foto inteira, toque para ampliar. PDF mostra o nome. -->
            <div v-for="(d, i) in docs" :key="d.imagem_id" class="doc-previa" data-test="doc-previa">
              <img v-if="d.preview" :src="d.preview" :alt="'Documento: ' + d.descricao" title="Toque para ampliar" data-lightbox @error="d.preview = ''" />
              <span v-else class="doc-previa-sem" data-test="doc-previa-sem">📎 {{ d.descricao }} (enviado)</span>
              <n-button size="tiny" type="error" ghost :disabled="confirmando" data-test="doc-remover" @click="docs.splice(i, 1)">Remover</n-button>
            </div>
            <input ref="docInput" type="file" accept="image/*,application/pdf" hidden :disabled="uploadingDoc || confirmando" data-test="onboarding-doc-arquivo" @change="onPickDocumento" />
            <n-button block secondary type="primary" :loading="uploadingDoc" :disabled="uploadingDoc || confirmando" data-test="onboarding-doc-escolher" @click="docInput?.click()">
              {{ docs.length ? 'Anexar outro documento' : 'Anexar documento (foto ou PDF)' }}
            </n-button>
            <span v-if="errosPasso.docs" class="passo-erro" data-test="erro-docs">{{ errosPasso.docs }}</span>
          </template>
        </SecaoPedidoVenda>

        <SecaoPedidoVenda v-if="faltaEndereco || faltaWhatsapp"
          :titulo="!faltaEndereco ? 'WhatsApp' : faltaWhatsapp ? 'Endereço e WhatsApp' : 'Endereço'"
          :icone="faltaEndereco ? LocationOutline : LogoWhatsapp" v-bind="estadoSecao('contato')">
          <!-- O CEP preenche rua, bairro e cidade (só leitura: o servidor
               guarda o CEP e o complemento, e tira o resto do CEP). -->
          <template v-if="faltaEndereco">
            <p class="modal-sub">É ele que diz em qual município você entrega e aceita retirada.</p>
            <n-input :value="cepForm" :input-props="{ inputmode: 'numeric', autocomplete: 'postal-code', 'aria-label': 'CEP' }" placeholder="CEP" :disabled="confirmando" :loading="buscandoCep" data-test="onboarding-cep" @update:value="onCep" />
            <div v-if="enderecoDoCep" class="endereco">
              <n-input v-if="enderecoDoCep.logradouro" :value="enderecoDoCep.logradouro" readonly :bordered="false" size="small" data-test="onboarding-rua" />
              <n-input v-if="enderecoDoCep.bairro" :value="enderecoDoCep.bairro" readonly :bordered="false" size="small" data-test="onboarding-bairro" />
              <n-input :value="cidadeDoCep" readonly :bordered="false" size="small" data-test="onboarding-cidade" />
            </div>
            <n-input v-model:value="complementoForm" :placeholder="enderecoDoCep && !enderecoDoCep.logradouro ? 'Rua, número e complemento' : 'Número e complemento'" :maxlength="255" :disabled="confirmando" data-test="onboarding-complemento" />
            <span v-if="errosPasso.endereco" class="passo-erro" data-test="erro-endereco">{{ errosPasso.endereco }}</span>
          </template>
          <template v-if="faltaWhatsapp">
            <p class="modal-sub">É por ele que o comprador manda o comprovante do Pix e a moderação fala com você.</p>
            <n-input v-model:value="whatsappForm" :input-props="{ inputmode: 'tel', autocomplete: 'tel', 'aria-label': 'WhatsApp com DDD' }" placeholder="WhatsApp com DDD" :disabled="confirmando" data-test="onboarding-whatsapp" />
            <span v-if="errosPasso.whatsapp" class="passo-erro" data-test="erro-whatsapp">{{ errosPasso.whatsapp }}</span>
          </template>
        </SecaoPedidoVenda>

        <SecaoPedidoVenda v-if="faltaEntrega" titulo="Forma de entrega" :icone="CubeOutline" v-bind="estadoSecao('entrega')">
          <!-- Despacho ligado no perfil sem a conta do Melhor Envio: não vale como forma de entrega. -->
          <p v-if="tier.anunciar.requisitos.despacho_sem_conta" class="modal-sub" data-test="onboarding-despacho-sem-conta">
            Sua conta do Melhor Envio não está conectada. Conecte a conta ou escolha outra forma de entrega.
          </p>
          <div class="entrega-opcoes">
            <n-checkbox v-model:checked="entregaRetiradaForm" :disabled="confirmando" data-test="onboarding-retirada">Retirada comigo</n-checkbox>
            <n-checkbox v-model:checked="entregaLocalForm" :disabled="confirmando" data-test="onboarding-entrega-local">Entrega na cidade</n-checkbox>
            <n-input-number v-if="entregaLocalForm" v-model:value="entregaLocalValorForm" :min="0" :step="1" :input-props="{ inputmode: 'decimal', 'aria-label': 'Taxa de entrega em reais' }" placeholder="Taxa de entrega" :disabled="confirmando">
              <template #prefix>R$</template>
            </n-input-number>
            <!-- D117: só existe pela conta do Melhor Envio de quem vende; some sem a integração no servidor. -->
            <n-checkbox v-if="melhorEnvio.disponivel" v-model:checked="despachoForm" :disabled="confirmando" data-test="onboarding-despacho">Transportadora</n-checkbox>
          </div>
          <div v-if="despachoForm && melhorEnvio.disponivel" data-test="onboarding-despacho-aviso">
            <AvisoConfiguracao v-if="melhorEnvio.conectada" tipo="ok" tom="sucesso">Sua conta do Melhor Envio já está conectada.</AvisoConfiguracao>
            <template v-else>
              <!-- D159: a autorização acontece na página do Melhor Envio; o que já
                   foi digitado fica guardado e o formulário reabre preenchido. -->
              <AvisoConfiguracao detalhes="Quais dados são enviados?">
                O cadastro no Melhor Envio é grátis. Você paga as etiquetas com o saldo da conta.
                <template #detalhes>Para gerar a etiqueta, o Melhor Envio recebe nome, CPF ou CNPJ, telefone e endereço de quem envia e de quem recebe.</template>
              </AvisoConfiguracao>
              <n-button block secondary type="primary" class="conectar-me" :loading="conectandoMe" :disabled="confirmando || conectandoMe" data-test="onboarding-conectar-melhor-envio" @click="conectarMelhorEnvio">Conectar Melhor Envio</n-button>
              <p class="modal-sub">Quando voltar, seus dados continuarão preenchidos.</p>
            </template>
          </div>
          <span v-if="errosPasso.entrega" class="passo-erro" data-test="erro-entrega">{{ errosPasso.entrega }}</span>
        </SecaoPedidoVenda>

        <SecaoPedidoVenda v-if="faltaPix" titulo="Chave Pix" :icone="WalletOutline" v-bind="estadoSecao('pagamento')">
          <p class="modal-sub">Onde você vai receber as vendas?</p>
          <n-select v-model:value="pixTipoForm" :options="PIX_TIPOS" placeholder="Tipo de chave Pix" :disabled="confirmando" data-test="onboarding-pix-tipo" />
          <InputChavePix v-model:value="pixForm" :tipo="pixTipoForm" placeholder="Sua chave Pix" :disabled="confirmando" data-test="onboarding-pix" />
          <span v-if="errosPasso.pix" class="passo-erro" data-test="erro-pix">{{ errosPasso.pix }}</span>
        </SecaoPedidoVenda>

        <!-- A mesma pergunta do perfil: grava sozinha ao marcar, e o botão do fim confere (salvarAgora). -->
        <SecaoPedidoVenda v-if="podeSolicitar && mostraFiscal" titulo="Cadastro fiscal" :icone="ReceiptOutline" v-bind="estadoSecao('fiscal')">
          <CadastroFiscalForm ref="fiscalRef" endpoint="/auth/perfil/cadastro-fiscal" :rascunho="rascunhoFiscal" sem-botao @salvo="onCadastroFiscalSalvo" />
          <span v-if="errosPasso.fiscal" class="passo-erro" data-test="erro-fiscal">{{ errosPasso.fiscal }}</span>
        </SecaoPedidoVenda>

        <details v-if="podeSolicitar" class="observacao" :open="!!observacao">
          <summary><ChatbubbleOutline aria-hidden="true" /> Observação (opcional)</summary>
          <n-input v-model:value="observacao" type="textarea" :rows="2" :maxlength="2000" :disabled="confirmando"
            :input-props="{ 'aria-label': 'Observação para a moderação' }" placeholder="O que pretende vender, de onde vem a produção…" />
        </details>
      </div>

      <!-- ── Quanto custa ── Na fase de teste não há mensalidade e o bloco
           não aparece (retirado a pedido, 2026-12-23). Fora dela, a pessoa
           lê a regra da mensalidade antes de pedir. -->
      <div v-if="!faseDeTeste" class="form-central custo-bloco" data-test="custo-bloco">
        <div class="campo-titulo">
          Quanto custa vender
        </div>
        <p class="modal-sub">
          O primeiro mês é de teste, sem custo. Depois há uma mensalidade fixa de
          quem vende, sem comissão por venda: quem compra paga por Pix direto para
          você. O valor e como pagar ficam em Configurações → Mensalidade.
        </p>
      </div>

      <n-alert v-if="rejectionReason" type="warning" style="margin-top: 8px;">
        <strong>Última revisão:</strong> {{ rejectionReason }}
      </n-alert>

      <!-- ── O único botão do formulário ── -->
      <div v-if="temOQueConfirmar" class="form-central confirmar-bloco">
        <n-button type="primary" block size="large" :loading="confirmando" :disabled="confirmando || uploadingDoc" data-test="onboarding-confirmar" @click="confirmarTudo">
          {{ podeSolicitar ? 'Enviar pedido' : 'Confirmar' }}
        </n-button>
        <p v-if="temErro" role="alert" class="passo-erro" data-test="erro-geral">Confira as seções marcadas para revisão.</p>
        <AvisoConfiguracao v-if="erroEnvio" tipo="alerta" tom="erro" data-test="erro-envio">{{ erroEnvio }}</AvisoConfiguracao>
      </div>
      <!-- Para quem prefere o formulário completo (mais endereços, cidades
           de entrega, despacho, privacidade dos contatos). -->
      <div class="form-central" style="margin-top: 10px;">
        <n-button size="small" quaternary @click="irParaPerfil">Abrir configurações do perfil</n-button>
      </div>
    </template>
  </n-modal>

  <!-- Confirmação do preenchimento (2026-12-13): janela própria, com um botão,
       em vez do aviso que some sozinho no canto da tela. -->
  <n-modal
    :show="confirmado !== null"
    preset="card"
    :mask-closable="false"
    :closable="false"
    :title="confirmado === 'pedido' ? 'Pedido enviado' : 'Dados salvos'"
    style="width: 92vw; max-width: 420px;"
    data-test="onboarding-confirmado"
  >
    <div class="confirmado-corpo">
      <div class="confirmado-marca">✓</div>
      <template v-if="confirmado === 'pedido'">
        <p><strong>Recebemos o seu cadastro.</strong></p>
        <p>
          O seu pedido para vender na {{ NOME_DA_FEIRINHA }} foi para a moderação.
          Ela pode chamar você pelo WhatsApp para conversar antes de aprovar.
          Você recebe um aviso aqui no site quando a resposta sair.
        </p>
      </template>
      <template v-else>
        <p><strong>Seus dados foram salvos.</strong></p>
      </template>
      <p v-if="faltaConectarMelhorEnvio" class="modal-sub" data-test="onboarding-confirmado-melhor-envio">
        Para ativar o envio por transportadora, volte a “Forma de entrega” e conecte sua conta do Melhor Envio.
        Se essa for sua única forma de entrega, conclua essa etapa para anunciar.
      </p>
      <n-button type="primary" block data-test="onboarding-confirmado-ok" @click="fecharConfirmado">Entendi</n-button>
    </div>
  </n-modal>
</template>

<script setup lang="ts">
import SituacaoPedidoVenda from './SituacaoPedidoVenda.vue'
import AvisoVendaEmTeste, { TITULO_VENDA_EM_TESTE } from './AvisoVendaEmTeste.vue'
import { NOME_DA_FEIRINHA } from '../utils/nomeDaFeirinha'
import { ref, computed, watch, nextTick, onMounted, onBeforeUnmount } from 'vue'
import { ChatbubbleOutline, CubeOutline, LocationOutline, LogoWhatsapp, PersonOutline, ReceiptOutline, WalletOutline } from '@vicons/ionicons5'
import AvisoConfiguracao from './AvisoConfiguracao.vue'
import SecaoPedidoVenda from './SecaoPedidoVenda.vue'
import InputCpf from './InputCpf.vue'
import InputChavePix from './InputChavePix.vue'
import { useRouter } from 'vue-router'
import { useBackButtonClose } from '../utils/backButtonClose'
import { persistRef, clearPersisted } from '../utils/persistState'
import { guardarRascunhoPessoa, retomarRascunhoPessoa } from '../utils/rascunhoVendaPessoa'
import { useMessage } from 'naive-ui'
import { api } from '../utils/api'
import { prepararArquivoParaEnvio } from '../utils/imageCompression'
import { enviarDocumentoPedido } from '../utils/enviarDocumentoPedido'
import { isValidCpf, somenteDigitos } from '../utils/documentosFiscais'
import CadastroFiscalForm, { type CadastroFiscalDto, type RascunhoFiscal } from '../components/CadastroFiscalForm.vue'

interface TierStatus {
  anunciar: {
    liberado: boolean
    aprovacao_exigida: boolean
    /** Teste fechado (D100): só convidados pedem a autorização. */
    teste_fechado?: { ativo: boolean; convidado: boolean; inscricao_aberta: boolean }
    requisitos: {
      /** Nome informado (2026-12-13). Ausente em servidor antigo: não pede. */
      nome_preenchido?: boolean
      cpf_valido: boolean
      termos_assinados: boolean
      whatsapp_cadastrado: boolean
      aprovado_como_vendedor: boolean
      cadastro_fiscal_respondido?: boolean
      endereco_definido: boolean
      entrega_configurada: boolean
      /** Despacho ligado sem a conta do Melhor Envio conectada (2026-12-13). */
      despacho_sem_conta?: boolean
    }
    solicitacao: {
      id: string; status: string; submitted_at: string; rejection_reason: string | null
      // D95: o documento que a moderação pediu e a mensagem dela (status aguardando_documento).
      documento_pedido?: string | null; documento_pedido_mensagem?: string | null; documento_pedido_em?: string | null
    } | null
  }
  receber: { liberado: boolean; pix_configurado: boolean }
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
const solicitacaoStatus = computed(() => solicitacao.value?.status ?? null)
const emAnalise = computed(() => solicitacaoStatus.value === 'pendente' || solicitacaoStatus.value === 'aguardando_documento')
// Teste fechado (D100): porta fechada para quem não foi convidado. Quem já
// está aprovado ou tem pedido em andamento segue o fluxo normal.
/** Fase de teste: ninguém paga mensalidade (2026-11-27). */
const faseDeTeste = computed(() => tier.value?.anunciar.teste_fechado?.ativo === true)
const inscricaoFechada = computed(() => {
  const a = tier.value?.anunciar
  if (!a?.teste_fechado?.ativo || a.teste_fechado.inscricao_aberta) return false
  if (a.requisitos.aprovado_como_vendedor) return false
  return !emAnalise.value
})
const rejectionReason = computed(() => tier.value?.anunciar.solicitacao?.rejection_reason ?? null)
// D95 — resposta ao pedido de documento da moderação. Escolher o arquivo abre
// a prévia ("é este mesmo?"); confirmando, a foto vai para o bucket privado e
// a solicitação volta para a fila.
const enviandoDocPedido = ref(false)
async function onPickDocumentoPedido(files: File[], accept: string) {
  const u = solicitacao.value
  if (files.length === 0 || !u || enviandoDocPedido.value) return
  try {
    const r = await enviarDocumentoPedido({
      files, rota: `/auth/vendedor/autorizacao/${u.id}/documento-pedido`, documento: u.documento_pedido,
      accept, aoComecar: () => { enviandoDocPedido.value = true },
    })
    if (!r.ok) { if (r.erro) message.error(r.erro); return }
    message.success('Documento enviado. Sua solicitação voltou para a análise da moderação.')
    await carregar()
  } finally { enviandoDocPedido.value = false }
}

const docs = ref<{ imagem_id: string; descricao: string; preview: string }[]>([])
const observacao = ref('')
const uploadingDoc = ref(false)
const docInput = ref<HTMLInputElement | null>(null)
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

/** Conta do Melhor Envio de quem vende (D117): decide se a opção de despacho aparece. */
const melhorEnvio = ref({ disponivel: false, conectada: false })
async function carregarMelhorEnvio() {
  try {
    const r = await api.get('/auth/melhor-envio')
    const d = r.ok ? await r.json().catch(() => null) : null
    melhorEnvio.value = { disponivel: d?.disponivel === true, conectada: d?.conectada === true }
  } catch { melhorEnvio.value = { disponivel: false, conectada: false } }
}

/** `silencioso`: recarrega sem trocar o formulário pelo "carregando" (depois de confirmar). */
async function carregar(silencioso = false) {
  if (!silencioso) loading.value = true
  try {
    const [tierRes] = await Promise.all([api.get('/auth/vendedor/tier'), carregarMelhorEnvio()])
    if (tierRes.ok) {
      tier.value = await tierRes.json()
      if (tier.value?.anunciar.liberado) emit('liberado')
      if (!silencioso) {
        // Despacho já ligado, mas sem conta: a opção chega marcada, com o botão de conectar.
        if (tier.value?.anunciar.requisitos.despacho_sem_conta) despachoForm.value = true
        retomarRascunho()
        mostraFiscal.value = !cadastroFiscalRespondido.value
        secaoInicial.value = primeiraSecao()
      }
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
  uploadingDoc.value = true
  try {
    const form = new FormData()
    // O tamanho vale depois da compressão: foto de celular costuma passar de 5 MB antes dela.
    const arquivo = await prepararArquivoParaEnvio(file)
    if (arquivo.size > 5 * 1024 * 1024) { message.error('Documento muito grande (máximo 5MB)'); return }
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
    docs.value.push({ imagem_id: data.imagem.id, descricao: file.name, preview: file.type === 'application/pdf' ? '' : URL.createObjectURL(file) })
    errosPasso.value.docs = null
  } catch { message.error('Erro ao enviar documento') }
  finally { uploadingDoc.value = false; input.value = '' }
}

/** Manda o pedido de aprovação. Devolve se deu certo; quem chama recarrega. */
async function enviarSolicitacao(): Promise<boolean> {
  erroEnvio.value = null
  try {
    const r = await api.post('/auth/vendedor/autorizacao', {
      documentos: docs.value.map((d) => ({ imagem_id: d.imagem_id, descricao: d.descricao })),
      observacao: observacao.value.trim() || null,
    })
    if (r.ok) {
      docs.value = []
      observacao.value = ''
      clearPersisted('vendedorOnboarding:docs')
      clearPersisted('vendedorOnboarding:obs')
      return true
    }
    const body = await r.json().catch(() => ({}))
    erroEnvio.value = body?.error ?? 'Falha ao enviar solicitação'
  } catch { erroEnvio.value = 'Erro de conexão' }
  return false
}

// ── Formulário único (2026-12-13) — mesmos endpoints do perfil ──────────────
// Um botão só: confere tudo aqui (validarTudo), grava o que falta na ordem e,
// se couber, manda o pedido de aprovação. Para no primeiro erro do servidor,
// que aparece embaixo do próprio campo; o que já gravou fica com ✓.
const confirmando = ref(false)
/** Janela de confirmação depois de gravar: 'pedido' (foi para a moderação) ou 'dados'. */
const confirmado = ref<'pedido' | 'dados' | null>(null)
const faltaConectarMelhorEnvio = ref(false)
/** "Entendi": fecha a confirmação e o formulário junto. */
// 2026-12-26: o botão voltar do celular fecha a janela "Pedido enviado" /
// "Dados salvos", como o botão "Entendi".
useBackButtonClose(computed({ get: () => confirmado.value !== null, set: (v) => { if (!v) fecharConfirmado() } }))
function fecharConfirmado() {
  confirmado.value = null
  emit('update:show', false)
}
/** Erro POR CAMPO, mostrado embaixo dele: validação local ou recusa do
 *  servidor (ex.: "CPF já cadastrado em outra conta"). */
const errosPasso = ref<Record<string, string | null>>({})
const temErro = computed(() => Object.values(errosPasso.value).some(Boolean))
const nomeForm = ref('')
/** Falta o nome? Só quando o servidor diz que falta (servidor antigo não manda o campo). */
const faltaNome = computed(() => tier.value?.anunciar.requisitos.nome_preenchido === false)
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
/** "Envio por transportadora (Melhor Envio)". */
const despachoForm = ref(false)
const fiscalRef = ref<{ salvarAgora?: () => Promise<boolean>; lerRascunho?: () => RascunhoFiscal; erroLocal?: string | null } | null>(null)

// ── Conectar o Melhor Envio sem perder o que foi digitado (D159) ────────────
const conectandoMe = ref(false)
const rascunhoFiscal = ref<RascunhoFiscal | null>(null)
async function conectarMelhorEnvio() {
  if (conectandoMe.value) return
  conectandoMe.value = true
  try {
    const r = await api.post('/auth/melhor-envio/conectar', {})
    const body = await r.json().catch(() => ({}))
    if (!r.ok || typeof body?.url !== 'string') { message.error(body?.error ?? 'Não foi possível iniciar a conexão'); conectandoMe.value = false; return }
    const guardou = guardarRascunhoPessoa({
      nome: nomeForm.value, cpf: cpfForm.value, cep: cepForm.value, complemento: complementoForm.value,
      whatsapp: whatsappForm.value, pix: pixForm.value, pixTipo: pixTipoForm.value,
      retirada: entregaRetiradaForm.value, entregaLocal: entregaLocalForm.value, entregaLocalValor: entregaLocalValorForm.value,
      fiscal: fiscalRef.value?.lerRascunho?.() ?? null,
    }, window.location.pathname + window.location.search)
    // Sem onde guardar, sair apagaria tudo: melhor ficar e avisar.
    if (!guardou) { message.error('Este navegador não deixou guardar o que você preencheu. Confirme os dados primeiro e conecte depois, em Configurações.'); conectandoMe.value = false; return }
    window.location.assign(body.url)
  } catch { message.error('Erro de conexão'); conectandoMe.value = false }
}
function retomarRascunho() {
  const c = retomarRascunhoPessoa()
  rascunhoFiscal.value = c?.fiscal ?? null
  if (!c) return
  nomeForm.value = c.nome ?? ''
  cpfForm.value = c.cpf ?? ''
  complementoForm.value = c.complemento ?? ''
  whatsappForm.value = c.whatsapp ?? ''
  pixForm.value = c.pix ?? ''
  pixTipoForm.value = c.pixTipo ?? null
  entregaRetiradaForm.value = c.retirada === true
  entregaLocalForm.value = c.entregaLocal === true
  entregaLocalValorForm.value = c.entregaLocalValor ?? null
  despachoForm.value = true
  if (c.cep) void onCep(c.cep)
}
// Voltar pelo botão do navegador pode trazer a página congelada, com o botão ainda girando.
const aoReaparecer = (e: PageTransitionEvent) => { if (e.persisted) conectandoMe.value = false }
onMounted(() => window.addEventListener('pageshow', aoReaparecer))
onBeforeUnmount(() => window.removeEventListener('pageshow', aoReaparecer))

// CEP → rua, bairro e cidade. O servidor guarda só o CEP e o complemento e
// tira o resto do próprio CEP; aqui a pessoa vê o que vai ficar gravado.
interface EnderecoDoCep { logradouro?: string | null; bairro?: string | null; localidade?: string | null; uf?: string | null }
const enderecoDoCep = ref<EnderecoDoCep | null>(null)
const buscandoCep = ref(false)
/** Recusa da consulta do CEP. À parte dos erros de gravação, que não podem travar a próxima tentativa. */
const erroCep = ref<string | null>(null)
const cidadeDoCep = computed(() => {
  const e = enderecoDoCep.value
  return e?.localidade && e?.uf ? `${e.localidade} / ${e.uf}` : (e?.localidade || e?.uf || '—')
})
let buscaCep = 0
async function onCep(texto: string) {
  const d = texto.replace(/\D/g, '').slice(0, 8)
  cepForm.value = d.length > 5 ? `${d.slice(0, 5)}-${d.slice(5)}` : d
  errosPasso.value.endereco = erroCep.value = null
  const minha = ++buscaCep
  if (d.length !== 8) { enderecoDoCep.value = null; buscandoCep.value = false; return }
  buscandoCep.value = true
  try {
    const r = await api.post('/auth/profile/enderecos/preview', { cep: d })
    const data = await r.json().catch(() => ({}))
    if (minha !== buscaCep) return
    if (r.ok) enderecoDoCep.value = data
    else { enderecoDoCep.value = null; errosPasso.value.endereco = erroCep.value = data?.error ?? 'CEP não encontrado' }
  } catch {
    if (minha === buscaCep) { enderecoDoCep.value = null; errosPasso.value.endereco = erroCep.value = 'Não foi possível consultar o CEP. Confira a conexão.' }
  } finally { if (minha === buscaCep) buscandoCep.value = false }
}

/** Pode pedir a aprovação: ainda não aprovada e sem pedido na fila. */
const podeSolicitar = computed(() => {
  const a = tier.value?.anunciar
  if (!a || a.requisitos.aprovado_como_vendedor) return false
  return !emAnalise.value
})
/** Há algum campo em aberto no formulário de cima? */
const faltaCampo = computed(() => {
  const t = tier.value
  if (!t) return false
  const r = t.anunciar.requisitos
  return faltaNome.value || !r.cpf_valido || !r.endereco_definido || !r.whatsapp_cadastrado || !t.receber.pix_configurado || !r.entrega_configurada
})
const temOQueConfirmar = computed(() => podeSolicitar.value || faltaCampo.value)
/** Pedido na fila e nenhum campo em aberto: a janela curta toma o lugar do formulário. */
const somentePedido = computed(() => !loading.value && emAnalise.value && !faltaCampo.value)
const titulo = computed(() => {
  if (somentePedido.value) return solicitacaoStatus.value === 'pendente' ? 'Pedido em análise' : 'Documento solicitado'
  if (!loading.value && inscricaoFechada.value) return TITULO_VENDA_EM_TESTE
  return 'Quero vender na feirinha'
})

const faltaEndereco = computed(() => !!tier.value && !tier.value.anunciar.requisitos.endereco_definido)
const faltaWhatsapp = computed(() => !!tier.value && !tier.value.anunciar.requisitos.whatsapp_cadastrado)
const faltaEntrega = computed(() => !!tier.value && !tier.value.anunciar.requisitos.entrega_configurada)
const faltaPix = computed(() => !!tier.value && !tier.value.receber.pix_configurado)
/** O documento é pedido em toda solicitação, então a parte aparece mesmo com nome e CPF prontos. */
const mostraPessoa = computed(() => !!tier.value && (podeSolicitar.value || faltaNome.value || !tier.value.anunciar.requisitos.cpf_valido))
/** O cadastro fiscal grava sozinho ao marcar: fica à vista até fechar, para dar tempo de trocar a opção. */
const mostraFiscal = ref(false)

/** O que falta em cada campo, antes de gravar qualquer coisa. */
const pendencias = computed<Record<string, string | null>>(() => {
  const t = tier.value
  if (!t) return {}
  const r = t.anunciar.requisitos
  const e: Record<string, string | null> = {}
  if (faltaNome.value && nomeForm.value.trim().length < 2) e.nome = 'Informe o seu nome'
  if (!r.cpf_valido) {
    if (!cpfForm.value.trim()) e.cpf = 'Informe o CPF'
    // Dígito verificador errado é o erro mais comum: resposta na hora.
    else if (!isValidCpf(somenteDigitos(cpfForm.value))) e.cpf = 'CPF inválido — confira os 11 dígitos'
  }
  if (!r.endereco_definido) {
    if (cepForm.value.replace(/\D/g, '').length !== 8) e.endereco = 'Informe o CEP (8 dígitos)'
    else if (erroCep.value) e.endereco = erroCep.value
  }
  if (!r.whatsapp_cadastrado) {
    const d = somenteDigitos(whatsappForm.value)
    if (d.length < 10 || d.length > 13) e.whatsapp = 'Informe o WhatsApp com DDD (ex.: 43 99999-9999)'
  }
  if (!t.receber.pix_configurado) {
    if (!pixTipoForm.value || !pixForm.value.trim()) e.pix = 'Informe o tipo e a chave Pix'
    else e.pix = erroChavePix(pixTipoForm.value, pixForm.value.trim())
  }
  if (!r.entrega_configurada && !entregaRetiradaForm.value && !entregaLocalForm.value && !(despachoForm.value && melhorEnvio.value.disponivel)) {
    e.entrega = 'Marque ao menos uma forma de entrega'
  }
  if (podeSolicitar.value && docs.value.length === 0) e.docs = 'Anexe ao menos um documento'
  if (podeSolicitar.value && mostraFiscal.value && !cadastroFiscalRespondido.value && !fiscalRef.value?.lerRascunho?.().opcao) e.fiscal = 'Responda o cadastro fiscal: marque uma das opções e informe o documento'
  return e
})

// ── Partes que abrem e fecham (o mesmo desenho do "Vender pelo grupo") ──────
const formulario = ref<HTMLElement | null>(null)
const campos = {
  pessoa: ['nome', 'cpf', 'docs'],
  contato: ['endereco', 'whatsapp'],
  entrega: ['entrega'],
  pagamento: ['pix'],
  fiscal: ['fiscal'],
}
type Secao = keyof typeof campos
const secaoInicial = ref<Secao | null>(null)
function primeiraSecao(): Secao | null {
  // Voltando do Melhor Envio, ou com a conta desconectada: direto na entrega.
  if (despachoForm.value && faltaEntrega.value && melhorEnvio.value.disponivel) return 'entrega'
  if (mostraPessoa.value) return 'pessoa'
  if (faltaEndereco.value || faltaWhatsapp.value) return 'contato'
  if (faltaEntrega.value) return 'entrega'
  if (faltaPix.value) return 'pagamento'
  return podeSolicitar.value && mostraFiscal.value ? 'fiscal' : null
}
function estadoSecao(secao: Secao) {
  return {
    aberta: secaoInicial.value === secao,
    erro: campos[secao].some((campo) => errosPasso.value[campo]),
    pronta: secao === 'fiscal' ? cadastroFiscalRespondido.value && !fiscalRef.value?.erroLocal
      : !campos[secao].some((campo) => pendencias.value[campo])
        && !(secao === 'contato' && buscandoCep.value)
        && !(secao === 'entrega' && despachoForm.value && !melhorEnvio.value.conectada),
  }
}
/** Abre a primeira parte com erro e leva até ela. */
async function revelarErro() {
  await nextTick()
  const secao = formulario.value?.querySelector<HTMLDetailsElement>('details.secao-pedido.erro')
  if (!secao) return
  secao.open = true
  const cabecalho = secao.querySelector('summary')
  cabecalho?.focus({ preventScroll: true })
  cabecalho?.scrollIntoView?.({ block: 'nearest' })
}
/** Um campo recusado para tudo antes do pedido: sem esta frase parecia que ele tinha ido. */
function avisarNaoEnviado() {
  if (podeSolicitar.value) erroEnvio.value = 'O pedido ainda não foi enviado à moderação. Corrija o que está em vermelho e confirme de novo.'
}
// Corrigiu o campo: o erro dele sai (também o que veio do servidor).
watch(nomeForm, () => { errosPasso.value.nome = null })
watch(cpfForm, () => { errosPasso.value.cpf = null })
watch(complementoForm, () => { if (enderecoDoCep.value) errosPasso.value.endereco = null })
watch(whatsappForm, () => { errosPasso.value.whatsapp = null })
watch([pixForm, pixTipoForm], () => { errosPasso.value.pix = null })
watch([entregaRetiradaForm, entregaLocalForm, entregaLocalValorForm, despachoForm], () => { errosPasso.value.entrega = null })
watch(() => fiscalRef.value?.lerRascunho?.().opcao, () => { errosPasso.value.fiscal = null })

/** Uma gravação: devolve se deu certo; a recusa do servidor vai para o campo. */
async function gravar(campo: string, fn: () => Promise<Response>): Promise<boolean> {
  try {
    const r = await fn()
    if (r.ok) return true
    const data = await r.json().catch(() => ({}))
    errosPasso.value[campo] = data?.error ?? 'Não foi possível salvar'
  } catch { errosPasso.value[campo] = 'Erro de conexão' }
  return false
}

async function confirmarTudo() {
  const t = tier.value
  if (!t || confirmando.value) return
  erroEnvio.value = null
  errosPasso.value = { ...pendencias.value }
  if (temErro.value) { avisarNaoEnviado(); return revelarErro() }
  const r = t.anunciar.requisitos
  confirmando.value = true
  let ok = true
  let enviouPedido = false
  try {
    if (ok && faltaNome.value) ok = await gravar('nome', () => api.put('/auth/profile/nome', { nome: nomeForm.value.trim() }))
    if (ok && !r.cpf_valido) ok = await gravar('cpf', () => api.put('/auth/profile/recebimento', { cpf: cpfForm.value.trim() }))
    if (ok && !r.endereco_definido) ok = await gravar('endereco', () => api.post('/auth/profile/enderecos', {
      cep: cepForm.value.replace(/\D/g, ''),
      complemento: complementoForm.value.trim() || undefined,
      publico: false,
    }))
    if (ok && !r.whatsapp_cadastrado) ok = await gravar('whatsapp', () => api.post('/auth/profile/whatsapp', {
      whatsapp_number: whatsappForm.value.trim(),
      publico: true,
    }))
    if (ok && !t.receber.pix_configurado) ok = await gravar('pix', () => api.put('/auth/profile/recebimento', {
      pix_key: pixForm.value.trim(),
      pix_key_type: pixTipoForm.value,
    }))
    // Cadastro fiscal antes da entrega: o despacho só liga com ele respondido.
    if (ok && podeSolicitar.value) {
      const gravou = fiscalRef.value?.salvarAgora ? await fiscalRef.value.salvarAgora() : cadastroFiscalRespondido.value
      if (!gravou && !cadastroFiscalRespondido.value) {
        errosPasso.value.fiscal = 'Responda o cadastro fiscal: marque uma das opções e informe o documento'
        ok = false
      }
    }
    if (ok && !r.entrega_configurada) {
      const ligarDespacho = despachoForm.value && melhorEnvio.value.disponivel && melhorEnvio.value.conectada
      if (entregaRetiradaForm.value || entregaLocalForm.value || ligarDespacho) {
        ok = await gravar('entrega', () => api.put('/auth/profile/entrega', {
          retirada_local: entregaRetiradaForm.value,
          // null = não faço entrega na cidade; 0 = faço de graça.
          entrega_local_valor: entregaLocalForm.value ? (entregaLocalValorForm.value ?? 0) : null,
          ...(ligarDespacho ? { envio_correios: true } : {}),
        }))
      }
    }
    if (ok && podeSolicitar.value) { ok = await enviarSolicitacao(); enviouPedido = ok }
    await carregar(true)
    if (ok) {
      faltaConectarMelhorEnvio.value = despachoForm.value && melhorEnvio.value.disponivel && !melhorEnvio.value.conectada
      confirmado.value = enviouPedido ? 'pedido' : 'dados'
    } else if (temErro.value) { avisarNaoEnviado(); await revelarErro() }
  } finally { confirmando.value = false }
}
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
// `immediate: true`: o chamador persiste o `show` (persistRef) — depois de um
// reload o modal volta ABERTO, e sem o immediate o carregar() nunca rodava.
watch(() => props.show, (v) => { if (v) void carregar() }, { immediate: true })
</script>

<style scoped lang="sass">
// O mesmo desenho do "Vender pelo grupo" (GrupoVendedorOnboarding.vue).
.intro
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

.campo-titulo
  font-weight: 600
  font-size: .95rem

.conectar-me
  margin: 10px 0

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

.custo-bloco
  margin-top: 16px
  gap: 6px

  .modal-sub
    margin: 0

// Prévia do documento: o mesmo desenho da foto do pedido no card de Minhas
// compras (`.conferencia-foto-midia`): centrada, teto de 320px, cantos
// arredondados, toque para ampliar (data-lightbox → FotoLightbox).
.doc-previa
  max-width: 320px
  margin: 0 auto 10px
  display: flex
  flex-direction: column
  align-items: center
  gap: 6px
  img
    max-width: 100%
    border-radius: 6px
    display: block
    margin: 0 auto
    cursor: zoom-in
    &[src=""]
      display: none

.doc-previa-sem
  font-size: 0.85rem
  opacity: 0.8
  overflow-wrap: anywhere
</style>
