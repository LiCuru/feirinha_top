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
          convidado. As inscrições para todo mundo ainda estão sem data marcada; até lá
          você pode comprar normalmente.
        </p>
      </n-alert>
    </template>
    <template v-else-if="tier">
      <!-- ── Intro enxuta ── -->
      <div class="modal-intro">
        <p>
          Para vender na {{ NOME_DA_FEIRINHA }}, preencha o que falta abaixo e
          confirme tudo de uma vez, no botão do fim.
        </p>
      </div>

      <!-- ── Formulário único (2026-12-13) ──
           Antes cada requisito tinha o próprio botão "Salvar". Agora os campos
           ficam numa coluna só, centralizada, e UM botão no fim grava tudo na
           ordem (confirmarTudo). Cada bloco continua amarrado ao requisito real
           do /auth/vendedor/tier: o que já está cumprido vira uma linha com ✓ e
           não pede nada. Os endpoints são os mesmos do perfil. -->
      <div class="form-central" data-test="onboarding-form">
        <!-- Nome (2026-12-13): exigido para pedir a aprovação. É por ele que
             a moderação confere o documento e chama a pessoa para conversar. -->
        <div class="campo" :class="{ ok: !faltaNome }">
          <div class="campo-titulo">Nome</div>
          <template v-if="faltaNome">
            <n-input v-model:value="nomeForm" :maxlength="255" :input-props="{ autocomplete: 'name' }" placeholder="Seu nome completo" :disabled="confirmando" data-test="onboarding-nome" />
            <span v-if="errosPasso.nome" class="passo-erro" data-test="erro-nome">{{ errosPasso.nome }}</span>
          </template>
        </div>

        <!-- CPF -->
        <div class="campo" :class="{ ok: tier.anunciar.requisitos.cpf_valido }">
          <div class="campo-titulo">CPF</div>
          <template v-if="!tier.anunciar.requisitos.cpf_valido">
            <InputCpf v-model:value="cpfForm" :disabled="confirmando" data-test="onboarding-cpf" />
            <span v-if="errosPasso.cpf" class="passo-erro" data-test="erro-cpf">{{ errosPasso.cpf }}</span>
          </template>
        </div>

        <!-- Endereço: o CEP preenche rua, bairro e cidade (só leitura: o
             servidor guarda o CEP e o complemento, e tira o resto do CEP). -->
        <div class="campo" :class="{ ok: tier.anunciar.requisitos.endereco_definido }">
          <div class="campo-titulo">Endereço</div>
          <template v-if="!tier.anunciar.requisitos.endereco_definido">
            <p class="modal-sub">É ele que diz em qual município você entrega e aceita retirada. Digite o CEP: o resto aparece sozinho.</p>
            <n-input :value="cepForm" :input-props="{ inputmode: 'numeric', autocomplete: 'postal-code' }" placeholder="CEP (00000-000)" :disabled="confirmando" :loading="buscandoCep" data-test="onboarding-cep" @update:value="onCep" />
            <template v-if="enderecoDoCep">
              <n-input :value="enderecoDoCep.logradouro || '(CEP sem rua: escreva no campo de baixo)'" readonly placeholder="Rua" data-test="onboarding-rua" />
              <n-input :value="enderecoDoCep.bairro || '—'" readonly placeholder="Bairro" data-test="onboarding-bairro" />
              <n-input :value="cidadeDoCep" readonly placeholder="Cidade / UF" data-test="onboarding-cidade" />
            </template>
            <n-input v-model:value="complementoForm" placeholder="Número e complemento" :maxlength="255" :disabled="confirmando" data-test="onboarding-complemento" />
            <span v-if="errosPasso.endereco" class="passo-erro" data-test="erro-endereco">{{ errosPasso.endereco }}</span>
          </template>
        </div>

        <!-- WhatsApp -->
        <div class="campo" :class="{ ok: tier.anunciar.requisitos.whatsapp_cadastrado }">
          <div class="campo-titulo">WhatsApp</div>
          <template v-if="!tier.anunciar.requisitos.whatsapp_cadastrado">
            <p class="modal-sub">É por ele que o comprador manda o comprovante do Pix e a moderação fala com você.</p>
            <n-input v-model:value="whatsappForm" :input-props="{ inputmode: 'tel', autocomplete: 'tel' }" placeholder="(43) 99999-9999" :disabled="confirmando" data-test="onboarding-whatsapp" />
            <span v-if="errosPasso.whatsapp" class="passo-erro" data-test="erro-whatsapp">{{ errosPasso.whatsapp }}</span>
          </template>
        </div>

        <!-- Chave Pix -->
        <div class="campo" :class="{ ok: tier.receber.pix_configurado }">
          <div class="campo-titulo">Chave Pix</div>
          <template v-if="!tier.receber.pix_configurado">
            <n-select v-model:value="pixTipoForm" :options="PIX_TIPOS" placeholder="Tipo da chave" :disabled="confirmando" data-test="onboarding-pix-tipo" />
            <InputChavePix v-model:value="pixForm" :tipo="pixTipoForm" placeholder="Sua chave Pix" :disabled="confirmando" data-test="onboarding-pix" />
            <span v-if="errosPasso.pix" class="passo-erro" data-test="erro-pix">{{ errosPasso.pix }}</span>
          </template>
        </div>

        <!-- Forma de entrega -->
        <div class="campo" :class="{ ok: tier.anunciar.requisitos.entrega_configurada }">
          <div class="campo-titulo">Forma de entrega</div>
          <template v-if="!tier.anunciar.requisitos.entrega_configurada">
            <p class="modal-sub">Marque ao menos uma: sem forma de entrega não dá para anunciar.</p>
            <!-- 2026-12-13: despacho ligado no perfil, mas a conta do Melhor
                 Envio não está conectada: ele não vale como forma de entrega. -->
            <div v-if="tier.anunciar.requisitos.despacho_sem_conta" class="aviso-despacho" data-test="onboarding-despacho-sem-conta">
              O despacho por transportadora está ligado no seu perfil, mas a conta do
              Melhor Envio não está conectada, então ele não vale. Conecte a conta em
              Configurações → Despacho por transportadora, ou marque outra forma de
              entrega aqui.
            </div>
            <div class="entrega-opcoes">
              <n-checkbox v-model:checked="entregaRetiradaForm" :disabled="confirmando" data-test="onboarding-retirada">O comprador retira comigo</n-checkbox>
              <n-checkbox v-model:checked="entregaLocalForm" :disabled="confirmando" data-test="onboarding-entrega-local">Eu entrego na cidade</n-checkbox>
              <!-- D117: despacho só existe pela conta do Melhor Envio de quem
                   vende. A opção some quando o servidor não tem a integração. -->
              <n-checkbox v-if="melhorEnvio.disponivel" v-model:checked="despachoForm" :disabled="confirmando" data-test="onboarding-despacho">Vou despachar por transportadora (Melhor Envio)</n-checkbox>
            </div>
            <n-input-number v-if="entregaLocalForm" v-model:value="entregaLocalValorForm" :min="0" :step="1" placeholder="Taxa da entrega na cidade (R$)" :disabled="confirmando" style="width: 100%;" />
            <div v-if="despachoForm && melhorEnvio.disponivel" class="aviso-despacho" data-test="onboarding-despacho-aviso">
              <template v-if="melhorEnvio.conectada">
                ✓ Sua conta do Melhor Envio já está conectada. O despacho é ligado
                junto com o resto, ao confirmar.
              </template>
              <template v-else>
                O despacho usa a <strong>sua</strong> conta do Melhor Envio (é gratuita):
                o frete é calculado por ela e você gera a etiqueta do pedido com o
                saldo da sua carteira de lá. A conta é conectada depois de confirmar,
                em Configurações → Despacho por transportadora. Sem a conta conectada
                o despacho não vale: se for a sua única forma de entrega, você só
                consegue anunciar depois de conectar. Para anunciar antes disso,
                marque também outra forma de entrega.
              </template>
            </div>
            <span v-if="errosPasso.entrega" class="passo-erro" data-test="erro-entrega">{{ errosPasso.entrega }}</span>
          </template>
        </div>
      </div>

      <!-- Categorias restritas (sementes crioulas) saíram do modal: a
           autorização específica é solicitada na tela de anúncio, onde o
           vendedor escolhe a categoria — aqui só confundia. -->

      <!-- ── Quanto custa (D78, 2026-11-01): nada. ──
           A Feirinha não cobra mensalidade nem comissão: o comprador paga por
           Pix direto para quem vende. O site é custeado por doação, e as
           contas ficam abertas no grupo da plataforma (D79). -->
      <div class="form-central custo-bloco">
        <div class="campo-titulo">
          Quanto custa vender
        </div>
        <p v-if="faseDeTeste" class="modal-sub" data-test="custo-fase-teste">
          Durante a fase de teste da {{ NOME_DA_FEIRINHA }} não há mensalidade. Quando ela
          passar a valer, avisamos antes: o primeiro mês será de teste, sem custo,
          e depois há uma mensalidade fixa de quem vende, sem comissão por venda.
          Quem compra paga por Pix direto para você.
        </p>
        <p v-else class="modal-sub">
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
          <div class="campo-label" style="margin-bottom: 4px;">
            A moderação pediu um documento
            <n-tag size="tiny" type="warning">falta um documento</n-tag>
          </div>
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
      <template v-else-if="podeSolicitar">
        <n-divider style="margin: 12px 0;" />
        <div class="form-central">
          <div class="campo">
            <div class="campo-titulo">Cadastro fiscal — qual destes você tem?</div>
            <p class="modal-sub">Vender só com CPF vale; nota fiscal (MEI ou mais) só é obrigatória para vender para empresa (CNPJ).</p>
            <!-- A mesma pergunta do perfil. Sem botão próprio aqui: grava
                 sozinho ao marcar, e o botão do fim confere (salvarAgora). -->
            <div class="fiscal-caixa">
              <CadastroFiscalForm
                ref="fiscalRef"
                endpoint="/auth/perfil/cadastro-fiscal"
                sem-botao
                @salvo="onCadastroFiscalSalvo"
              />
            </div>
            <span v-if="errosPasso.fiscal" class="passo-erro" data-test="erro-fiscal">{{ errosPasso.fiscal }}</span>
          </div>

          <div class="campo">
            <div class="campo-titulo">Documentos</div>
            <p class="modal-sub">
              Anexe um <strong>documento de identificação com foto</strong> (RG ou
              CNH) e o seu <strong>CPF</strong> (se não constar no documento, anexe
              os dois). Ficam em área privada: só a moderação vê.
            </p>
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
                <input type="file" accept="image/*" hidden :disabled="uploadingDoc || confirmando" @change="onPickDocumento" />
                <span v-if="uploadingDoc">…</span>
                <span v-else>+ doc</span>
              </label>
            </div>
            <span v-if="errosPasso.docs" class="passo-erro" data-test="erro-docs">{{ errosPasso.docs }}</span>
          </div>

          <div class="campo">
            <n-input
              v-model:value="observacao"
              type="textarea"
              :rows="2"
              :maxlength="2000"
              :disabled="confirmando"
              placeholder="Observação (opcional): o que pretende vender, de onde vem a produção…"
            />
          </div>
        </div>
      </template>
      <n-alert v-if="solicitacaoStatus === 'pendente'" type="info" style="margin-top: 8px;">
        Sua solicitação está na fila da moderação. Você será notificado quando for revisada.
      </n-alert>
      <n-alert v-if="rejectionReason" type="warning" style="margin-top: 8px;">
        <strong>Última revisão:</strong> {{ rejectionReason }}
      </n-alert>

      <!-- ── O único botão do formulário ── -->
      <div v-if="temOQueConfirmar" class="form-central confirmar-bloco">
        <n-button type="primary" block size="large" :loading="confirmando" :disabled="confirmando || uploadingDoc" data-test="onboarding-confirmar" @click="confirmarTudo">
          {{ podeSolicitar ? 'Confirmar e enviar para revisão' : 'Confirmar' }}
        </n-button>
        <p v-if="temErro" class="passo-erro" data-test="erro-geral">Confira os campos marcados em vermelho acima.</p>
        <n-alert v-if="erroEnvio" type="error" :show-icon="false">{{ erroEnvio }}</n-alert>
      </div>
      <!-- Para quem prefere o formulário completo (mais endereços, cidades
           de entrega, despacho, privacidade dos contatos). -->
      <div class="form-central" style="margin-top: 10px;">
        <n-button size="tiny" quaternary @click="irParaPerfil">Prefiro cadastrar pelo perfil completo</n-button>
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
        Falta conectar a conta do Melhor Envio para o despacho valer:
        Configurações → Despacho por transportadora. Se for a sua única forma
        de entrega, você só consegue anunciar depois de conectar.
      </p>
      <n-button type="primary" block data-test="onboarding-confirmado-ok" @click="fecharConfirmado">Entendi</n-button>
    </div>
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
/** "Vou despachar por transportadora (Melhor Envio)". */
const despachoForm = ref(false)
const fiscalRef = ref<{ salvarAgora?: () => Promise<boolean> } | null>(null)

// CEP → rua, bairro e cidade. O servidor guarda só o CEP e o complemento e
// tira o resto do próprio CEP; aqui a pessoa vê o que vai ficar gravado.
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
  errosPasso.value.endereco = null
  const minha = ++buscaCep
  if (d.length !== 8) { enderecoDoCep.value = null; buscandoCep.value = false; return }
  buscandoCep.value = true
  try {
    const r = await api.post('/auth/profile/enderecos/preview', { cep: d })
    const data = await r.json().catch(() => ({}))
    if (minha !== buscaCep) return
    if (r.ok) enderecoDoCep.value = data
    else { enderecoDoCep.value = null; errosPasso.value.endereco = data?.error ?? 'CEP não encontrado' }
  } catch {
    if (minha === buscaCep) { enderecoDoCep.value = null; errosPasso.value.endereco = 'Não foi possível consultar o CEP. Confira a conexão.' }
  } finally { if (minha === buscaCep) buscandoCep.value = false }
}

/** Pode pedir a aprovação: ainda não aprovada e sem pedido na fila. */
const podeSolicitar = computed(() => {
  const a = tier.value?.anunciar
  if (!a || a.requisitos.aprovado_como_vendedor) return false
  return !['pendente', 'aguardando_documento'].includes(a.solicitacao?.status ?? '')
})
/** Há algum campo em aberto no formulário de cima? */
const faltaCampo = computed(() => {
  const t = tier.value
  if (!t) return false
  const r = t.anunciar.requisitos
  return faltaNome.value || !r.cpf_valido || !r.endereco_definido || !r.whatsapp_cadastrado || !t.receber.pix_configurado || !r.entrega_configurada
})
const temOQueConfirmar = computed(() => podeSolicitar.value || faltaCampo.value)

/** Confere tudo antes de gravar qualquer coisa; preenche `errosPasso`. */
function validarTudo(): boolean {
  const t = tier.value
  if (!t) return false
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
    else if (errosPasso.value.endereco) e.endereco = errosPasso.value.endereco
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
  errosPasso.value = e
  return !Object.values(e).some(Boolean)
}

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
  if (!validarTudo()) return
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
        errosPasso.value.fiscal = 'Responda o cadastro fiscal: marque uma das opções (se não tiver nenhum documento, marque "Nenhum")'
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
    } else message.error(erroEnvio.value ?? 'Não deu para salvar tudo. Veja o campo em vermelho.')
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
// D95: a mensagem que a moderação escreveu, com as quebras de linha dela.
.doc-pedido-mensagem
  margin: 6px 0 0
  white-space: pre-wrap
  overflow-wrap: anywhere

.passo-erro
  display: block
  font-size: 0.8rem
  color: #e88080

// Formulário único: uma coluna só, no meio do modal.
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

  &.ok
    .campo-titulo::before
      content: '✓ '
      color: #63e2b7

.campo-titulo
  font-weight: 700
  font-size: 0.9rem

// As caixinhas ficam alinhadas entre si, e o conjunto fica no meio.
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

.custo-bloco
  margin-top: 16px
  gap: 6px

  .modal-sub
    margin: 0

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
  justify-content: center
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
