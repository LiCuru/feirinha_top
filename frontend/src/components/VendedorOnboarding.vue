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
  <n-modal
    :show="show"
    preset="card"
    title="Quero vender na feirinha"
    style="width: 92vw; max-width: 560px;"
    @update:show="(v: boolean) => emit('update:show', v)"
  >
    <n-spin v-if="loading" style="width: 100%;" />
    <template v-else-if="tier">
      <!-- ── Intro enxuta ── -->
      <div class="modal-intro">
        <p>Para vender na Feirinha Top, você vai precisar:</p>
      </div>

      <!-- ── Checklist único ──
           Sem títulos de etapa: uma lista só, na ordem em que o vendedor
           resolve. Cada item continua amarrado ao requisito real do
           /auth/vendedor/tier (✓ quando cumprido); o último é a solicitação
           de aprovação, cujo formulário é a seção de baixo do modal. -->
      <div class="tier-bloco">
        <ul class="tier-lista">
          <li :class="{ ok: tier.anunciar.requisitos.cpf_valido }">
            Cadastrar o CPF
          </li>
          <li :class="{ ok: tier.anunciar.requisitos.endereco_definido }">
            Cadastrar endereço
          </li>
          <li :class="{ ok: tier.anunciar.requisitos.whatsapp_cadastrado }">
            Cadastrar WhatsApp
          </li>
          <li :class="{ ok: tier.receber.pix_configurado }">
            Cadastrar chave PIX
          </li>
          <li :class="{ ok: tier.anunciar.requisitos.entrega_configurada }">
            Escolher ao menos uma forma de entrega
          </li>
          <li :class="{ ok: tier.anunciar.requisitos.cadastro_fiscal_respondido }">
            Responder o cadastro fiscal ("qual destes você tem?")
          </li>
          <li :class="{ ok: tier.anunciar.requisitos.aprovado_como_vendedor }">
            Solicitar autorização para vender
            <n-tag v-if="solicitacaoStatus" size="tiny" :type="solicitacaoTagType">
              {{ solicitacaoStatus }}
            </n-tag>
          </li>
        </ul>
        <!-- O endereço é o requisito que mais trava e o vendedor resolve na
             hora: leva direto ao perfil em vez de só apontar o que falta. -->
        <n-alert
          v-if="!tier.anunciar.requisitos.endereco_definido"
          type="warning"
          :show-icon="false"
          style="margin-top: 8px;"
        >
          Falta seu endereço. É ele que diz em qual município você entrega e
          aceita retirada — sem isso o anúncio não chega a nenhum comprador.
        </n-alert>
        <!-- CPF, endereço, WhatsApp e chave Pix moram todos no perfil — um
             atalho só cobre a lista inteira. -->
        <n-button size="tiny" secondary style="margin-top: 8px;" @click="irParaPerfil">
          Cadastrar dados no perfil
        </n-button>
      </div>

      <!-- Categorias restritas (sementes crioulas) saíram do modal: a
           autorização específica é solicitada na tela de anúncio, onde o
           vendedor escolhe a categoria — aqui só confundia. -->

      <!-- ── Mensalidade fixa por tamanho do grupo (D35) ──
           A feirinha não cobra comissão por venda e não cobra por faixa de
           vendas: é uma mensalidade FIXA, por tamanho do grupo — o grupo paga
           uma (a associação, num Pix só, mês a mês) e quem vende sozinho paga
           a sua. Sem free tier e sem promessa atrelada a quanto se vendeu: é
           a única promessa que dá para cumprir com custos fixos. Valores em
           PRECO_PLANOS no script; durante o piloto é grátis; parceiros de
           desenho têm condições combinadas diretamente; qualquer mudança é
           avisada com 3 meses de antecedência. -->
      <div class="tier-bloco">
        <div class="tier-titulo">
          <n-tag type="default" size="small">R$</n-tag>
          Quanto custa vender
        </div>
        <p class="modal-sub" style="margin-left: 30px;">
          Aqui não tem comissão por venda: é uma mensalidade fixa, pelo tamanho
          do grupo — por pessoa, sempre menos que uma diária de banca. Nos
          marketplaces grandes a comissão fica entre 12% e 17% do que você vende.
        </p>
        <!-- A situação DESTA pessoa primeiro (ativa / cortesia / vencida /
             nenhuma, com a chave Pix para pagar); a tabela de preços depois. -->
        <div v-if="tier.assinatura" style="margin-left: 30px;">
          <AssinaturaSituacao :dto="tier.assinatura" />
        </div>
        <ul class="tier-lista preco-faixas">
          <li v-for="p in PRECO_PLANOS" :key="p.plano" class="ok">
            <strong>{{ p.plano }}</strong> — {{ p.preco }}
            <span v-if="p.nota" class="modal-sub"> · {{ p.nota }}</span>
          </li>
        </ul>
        <n-alert v-if="!tier.assinatura || !tier.assinatura.cobranca_ativa" type="success" :show-icon="false" style="margin: 8px 0 0 30px;">
          Durante o piloto, vender é <strong>gratuito</strong>. Os valores acima
          passam a valer depois — grupos que estão construindo a ferramenta
          junto têm as condições combinadas diretamente —, e qualquer mudança é
          avisada com <strong>3 meses de antecedência</strong>.
        </n-alert>
        <p v-else class="modal-sub" style="margin-left: 30px;">
          Pagamento por Pix manual para a plataforma, registrado por uma pessoa —
          sem cartão, sem cobrança automática. Qualquer mudança de preço é avisada
          com <strong>3 meses de antecedência</strong>.
        </p>
      </div>

      <!-- ── Solicitação de aprovação (Tier 0) ── -->
      <template v-if="!tier.anunciar.requisitos.aprovado_como_vendedor && solicitacaoStatus !== 'pendente'">
        <n-divider style="margin: 12px 0;" />
        <div class="campo-label">Solicitar aprovação como vendedor</div>
        <p class="modal-sub">
          Anexe uma foto do seu CPF (ou documento com CPF) e o que mais ajudar a
          moderação a confirmar quem você é. Após a revisão, os documentos são
          apagados — fica apenas o resultado.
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
import AssinaturaSituacao, { type AssinaturaResumo } from './AssinaturaSituacao.vue'
import { ref, computed, watch } from 'vue'
import { useRouter } from 'vue-router'
import { useBackButtonClose } from '../utils/backButtonClose'
import { persistRef, clearPersisted } from '../utils/persistState'
import { useMessage } from 'naive-ui'
import { api, getDeviceInfo } from '../utils/api'
import { useAuthStore } from '../stores/AuthStore'
import ENDERECO_DE_REDE_DA_API from '../environment/environment'
import CadastroFiscalForm, { type CadastroFiscalDto } from '../components/CadastroFiscalForm.vue'

interface TierStatus {
  anunciar: {
    liberado: boolean
    aprovacao_exigida: boolean
    requisitos: {
      cpf_valido: boolean
      termos_assinados: boolean
      whatsapp_cadastrado: boolean
      aprovado_como_vendedor: boolean
      cadastro_fiscal_respondido?: boolean
      endereco_definido: boolean
      entrega_configurada: boolean
    }
    solicitacao: { id: string; status: string; submitted_at: string; rejection_reason: string | null } | null
  }
  receber: { liberado: boolean; pix_configurado: boolean }
  categorias: { sementes_crioulas: boolean }
  assinatura?: AssinaturaResumo | null
}

const props = defineProps<{ show: boolean }>()

const emit = defineEmits<{ (e: 'update:show', v: boolean): void; (e: 'liberado'): void }>()

const message = useMessage()
const authStore = useAuthStore()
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
const PRECO_PLANOS = [
  { plano: 'Vendedor sozinho (artesão, produtor)', preco: 'R$ 25/mês', nota: null },
  { plano: 'Grupo até 10 pessoas', preco: 'R$ 120/mês', nota: 'pago pelo grupo, num Pix só — dá uns R$ 10 por pessoa' },
  { plano: 'Grupo até 25 pessoas', preco: 'R$ 200/mês', nota: null },
  { plano: 'Grupo com mais de 25', preco: 'R$ 300/mês', nota: null },
] as const

const solicitacaoStatus = computed(() => tier.value?.anunciar.solicitacao?.status ?? null)
const rejectionReason = computed(() => tier.value?.anunciar.solicitacao?.rejection_reason ?? null)
const solicitacaoTagType = computed(() => {
  const s = solicitacaoStatus.value
  if (s === 'aprovada') return 'success'
  if (s === 'pendente') return 'warning'
  return 'error'
})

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

// Mesmo pipeline de upload que o Mercado usa para fotos de produto e a fila
// de sementes usa para documentos (POST /imagens).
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
    form.append('file', file, file.name)
    const di = getDeviceInfo()
    const res = await fetch(`${ENDERECO_DE_REDE_DA_API}/imagens`, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${authStore.sessionToken}`,
        'x-device-info': JSON.stringify({
          user_agent: di.user_agent, device_type: di.device_type,
          screen_resolution: di.screen_resolution,
          screen_color_depth: di.screen_color_depth, pixel_ratio: di.pixel_ratio,
        }),
      },
      body: form,
    })
    const data = await res.json().catch(() => ({}))
    if (!res.ok || !data?.imagem?.id) {
      message.error(data?.error ?? 'Falha ao enviar documento')
      return
    }
    docs.value.push({ imagem_id: data.imagem.id, descricao: file.name, preview: data.imagem.imagem_url ?? '' })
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

watch(() => props.show, (v) => { if (v) void carregar() }, { immediate: false })
</script>

<style scoped lang="sass">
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
