<template>
  <!--
    A situação da mensalidade de QUEM VENDE (D35/D40) — a mesma caixa no
    onboarding, em Perfil → Configurações → Assinatura e nos dados do grupo.
    Quatro estados: nenhuma / ativa / cortesia / vencida.

    Como se paga (2026-10-22): igual ao pagamento de um pedido. A pessoa escolhe
    quantos meses e pede a cobrança; o servidor cria a cob na API Pix do banco
    da PLATAFORMA e devolve o QR dinâmico + copia-e-cola. Quando o Pix cai, o
    banco avisa a Feirinha e a assinatura nasce sozinha — sem comprovante, sem
    operador conferindo extrato. Enquanto o QR está no ar a caixa pergunta "já
    caiu?" a cada 3 s (o servidor consulta o banco sob demanda, com freio).
    Com a cobrança desligada (piloto), a caixa avisa que é grátis, mas pagar
    continua disponível — a flag só liga a TRAVA de anunciar no servidor.
  -->
  <div class="ass-caixa" :class="'ass-' + dto.situacao" data-testid="assinatura-situacao">
    <div class="ass-cabeca">
      <span class="ass-titulo">{{ titulo }}</span>
      <n-tag size="small" round :type="tagType">{{ tagTexto }}</n-tag>
    </div>

    <p v-if="!dto.cobranca_ativa" class="ass-linha">
      Durante o piloto, vender é <strong>gratuito</strong> — pagar é opcional. Quando a cobrança
      começar (avisada com 3 meses de antecedência), o plano {{ alvoGrupo ? 'deste grupo' : 'seu' }} será
      <strong>{{ planoSugeridoRotulo }}</strong> — {{ formatBRL(dto.valor_sugerido_centavos) }}/mês<span v-if="alvoGrupo && dto.membros != null"> ({{ dto.membros }} {{ dto.membros === 1 ? 'membro' : 'membros' }} hoje)</span>.
    </p>

    <p v-if="dto.situacao === 'ativa'" class="ass-linha">
      Plano <strong>{{ dto.plano_rotulo }}</strong>, pago até
      <strong>{{ formatData(dto.valido_ate) }}</strong>
      <span class="ass-sub">({{ dto.dias_restantes }} {{ dto.dias_restantes === 1 ? 'dia' : 'dias' }})</span>.
    </p>
    <p v-else-if="dto.situacao === 'cortesia'" class="ass-linha">
      Cortesia até <strong>{{ formatData(dto.valido_ate) }}</strong> — {{ alvoGrupo ? 'o grupo' : 'você' }} vende sem pagar até lá.
    </p>
    <p v-else-if="dto.situacao === 'vencida'" class="ass-linha ass-aviso">
      A assinatura venceu em <strong>{{ formatData(dto.valido_ate) }}</strong>. Os anúncios no ar
      continuam; para publicar novos, renove.
    </p>
    <p v-else-if="dto.cobranca_ativa" class="ass-linha ass-aviso">
      {{ alvoGrupo ? 'Este grupo ainda não tem' : 'Você ainda não tem' }} assinatura — é uma mensalidade fixa,
      sem comissão por venda.
    </p>

    <div v-if="dto.situacao !== 'cortesia'" class="ass-pagar">
      <div>
        <strong>{{ planoSugeridoRotulo }}</strong> — {{ formatBRL(dto.valor_sugerido_centavos) }}/mês
        <span v-if="alvoGrupo && dto.membros != null" class="ass-sub">· {{ dto.membros }} {{ dto.membros === 1 ? 'membro' : 'membros' }} hoje</span>
      </div>
      <!-- D71 (2026-10-24): preço com cupom, para sempre; ou o campo "tenho um cupom". -->
      <p v-if="dto.com_cupom" class="ass-sub ass-cupom-ok" data-testid="ass-com-cupom">
        Preço com cupom, para sempre<template v-if="dto.valor_tabela_centavos"> (sem cupom seria {{ formatBRL(dto.valor_tabela_centavos) }}/mês)</template>.
      </p>
      <div v-else class="ass-cupom" data-testid="ass-cupom">
        <n-input v-model:value="cupom" size="small" placeholder="Tenho um cupom" maxlength="41" :disabled="aplicandoCupom" data-testid="ass-cupom-input" @keyup.enter="aplicarCupom" />
        <n-button size="small" type="info" ghost :loading="aplicandoCupom" :disabled="!cupom.trim()" data-testid="ass-cupom-aplicar" @click="aplicarCupom">Aplicar</n-button>
      </div>

      <!-- A plataforma ainda não ligou a conta do banco: não há como cobrar. -->
      <p v-if="!dto.pagamento.disponivel" class="ass-sub" data-testid="ass-indisponivel">
        {{ dto.pagamento.motivo ?? 'O pagamento da mensalidade está indisponível no momento.' }}
      </p>

      <!-- Cobrança no ar: QR dinâmico do banco da plataforma + copia-e-cola. -->
      <div v-else-if="aberta" class="ass-cobranca" data-testid="ass-cobranca">
        <div class="ass-cb-auto">
          <span>🏦</span>
          <span>Pague pelo app do seu banco: {{ formatBRL(aberta.valor_centavos) }} por {{ aberta.meses }} {{ aberta.meses === 1 ? 'mês' : 'meses' }}.
            O banco avisa a Feirinha e a assinatura é confirmada <strong>sozinha</strong>, sem comprovante.</span>
        </div>
        <!-- Banco de mentira (só em dev): o QR leva à página onde se "paga". -->
        <div v-if="aberta.simulador_url" class="ass-simulador" data-testid="ass-simulador">
          <n-button type="primary" size="small" ghost tag="a" :href="aberta.simulador_url" target="_blank" rel="noopener">
            Pagar no banco de mentira
          </n-button>
          <span class="ass-sub">Ambiente de teste: nenhum dinheiro anda.</span>
        </div>
        <img v-if="aberta.qr_code_base64" :src="aberta.qr_code_base64" class="ass-qr" alt="QR Code Pix da mensalidade" />
        <n-input :value="aberta.copia_cola ?? ''" type="textarea" readonly size="small" :autosize="{ minRows: 2, maxRows: 3 }" />
        <n-space size="small" align="center" justify="center">
          <n-button size="small" tertiary data-testid="ass-copiar" @click="copiar(aberta!.copia_cola)">Copiar código</n-button>
          <n-button size="small" quaternary :loading="cancelando" data-testid="ass-cancelar" @click="cancelar(aberta!)">Desistir desta cobrança</n-button>
        </n-space>
        <span class="ass-sub">Vale até {{ formatDataHora(aberta.expira_em) }}. Depois de pagar, esta caixa atualiza sozinha.</span>
      </div>

      <!-- Sem cobrança no ar: escolhe os meses e pede o QR. -->
      <div v-else class="ass-envio" data-testid="ass-pedir">
        <n-space size="small" align="center" wrap>
          <n-select v-model:value="meses" :options="MESES_OPCOES" size="small" style="width: 150px;" :disabled="pedindo" data-testid="ass-meses" />
          <span class="ass-sub">= {{ formatBRL(dto.valor_sugerido_centavos * meses) }}</span>
        </n-space>
        <n-button size="small" type="primary" secondary :loading="pedindo" :disabled="pedindo" data-testid="ass-gerar" @click="pedirCobranca">
          Gerar cobrança Pix
        </n-button>
        <span class="ass-sub">O QR é criado no banco da plataforma e o pagamento é confirmado pelo banco, na hora.</span>
      </div>
    </div>

    <!-- Histórico: cobranças pagas / expiradas / canceladas. -->
    <div v-if="historico.length > 0" class="ass-comprovantes" data-testid="ass-historico">
      <div class="ass-sub" style="font-weight: 600;">Pagamentos</div>
      <div v-for="c in historico" :key="c.id" class="ass-comprovante" :class="'ass-cp-' + c.status">
        <span>{{ formatData(c.criada_em) }} · {{ c.meses }} {{ c.meses === 1 ? 'mês' : 'meses' }} · {{ formatBRL(c.valor_centavos) }}</span>
        <n-tag size="tiny" round :type="c.status === 'paga' ? 'success' : c.status === 'expirada' ? 'warning' : 'default'">
          {{ { paga: 'paga — confirmada pelo banco', expirada: 'expirou sem pagamento', cancelada: 'cancelada', pendente: 'aguardando' }[c.status] }}
        </n-tag>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, onMounted, onBeforeUnmount, watch } from 'vue'
import { useMessage } from 'naive-ui'
import { copyText } from '../utils/clipboard'
import { api } from '../utils/api'

export interface AssinaturaResumo {
  situacao: 'ativa' | 'cortesia' | 'vencida' | 'nenhuma'
  plano: string | null
  plano_rotulo: string | null
  tipo: 'paga' | 'cortesia' | null
  valido_ate: string | null
  dias_restantes: number | null
  valor_centavos: number | null
  cobranca_ativa: boolean
  /** A plataforma consegue cobrar (conta do banco ligada)? Senão, o motivo. */
  pagamento: { disponivel: boolean; motivo: string | null }
  plano_sugerido: string
  valor_sugerido_centavos: number
  /** D71: preço de tabela e se a conta/grupo tem o preço com cupom (para sempre). */
  valor_tabela_centavos?: number
  com_cupom?: boolean
  membros?: number | null
}

const PLANO_ROTULO: Record<string, string> = {
  individual: 'Vendedor sozinho (artesão, produtor)',
  grupo_ate_10: 'Grupo até 10 pessoas',
  grupo_ate_25: 'Grupo até 25 pessoas',
  grupo_acima: 'Grupo com mais de 25',
}

/** Uma cobrança Pix da mensalidade (GET /auth/assinatura/cobrancas). */
export interface CobrancaAssinatura {
  id: string
  status: 'pendente' | 'paga' | 'expirada' | 'cancelada'
  plano: string
  meses: number
  valor_centavos: number
  copia_cola: string | null
  qr_code_base64: string | null
  simulador_url: string | null
  expira_em: string
  pago_em: string | null
  criada_em: string
}

/** `grupoId`: a caixa é do grupo — a cobrança sai em nome dele. */
const props = defineProps<{ dto: AssinaturaResumo; alvoGrupo?: boolean; grupoId?: string | null }>()
/** `pago`: o banco confirmou — o host recarrega a situação. */
const emit = defineEmits<{ (e: 'pago', c: CobrancaAssinatura): void; (e: 'atualizar'): void }>()
const message = useMessage()

const titulo = computed(() => (props.alvoGrupo ? 'Assinatura do grupo' : 'Sua assinatura'))
const planoSugeridoRotulo = computed(() => PLANO_ROTULO[props.dto.plano_sugerido] ?? props.dto.plano_sugerido)
const tagType = computed(() => {
  if (!props.dto.cobranca_ativa && props.dto.situacao === 'nenhuma') return 'info'
  return props.dto.situacao === 'ativa' ? 'success' : props.dto.situacao === 'cortesia' ? 'info' : props.dto.situacao === 'vencida' ? 'error' : 'warning'
})
const tagTexto = computed(() => {
  if (!props.dto.cobranca_ativa && props.dto.situacao === 'nenhuma') return 'grátis no piloto'
  return { ativa: 'ativa', cortesia: 'cortesia', vencida: 'vencida', nenhuma: 'sem assinatura' }[props.dto.situacao]
})

function formatBRL(c: number | null | undefined) {
  return ((c ?? 0) / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
}
function formatData(iso: string | null) {
  return iso ? new Date(iso).toLocaleDateString('pt-BR') : '—'
}
function formatDataHora(iso: string | null) {
  return iso ? new Date(iso).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : '—'
}
async function copiar(texto: string | null) {
  if (!texto) return
  await copyText(texto)
  message.success('Código Pix copiado')
}

// ── Cupom (D71) ──────────────────────────────────────────────────────────────
// Aplica o cupom de uma vendedora: o desconto vale para sempre. A cobrança no
// ar com o preço antigo é cancelada, para a próxima sair com o preço novo.
const cupom = ref('')
const aplicandoCupom = ref(false)
async function aplicarCupom() {
  const codigo = cupom.value.trim()
  if (!codigo) return
  aplicandoCupom.value = true
  try {
    const body: Record<string, unknown> = { codigo }
    if (props.grupoId) body.grupo_id = props.grupoId
    const r = await api.post('/auth/assinatura/cupom', body)
    const data = await r.json().catch(() => ({}))
    if (!r.ok) { message.error(r.status === 404 ? 'Cupom não encontrado' : (data?.error ?? 'Não foi possível aplicar o cupom')); return }
    message.success('Cupom aplicado — o desconto vale para sempre')
    cupom.value = ''
    if (aberta.value) await cancelar(aberta.value)
    emit('atualizar')
  } catch {
    message.error('Sem conexão — tente de novo')
  } finally { aplicandoCupom.value = false }
}

// ── Cobranças ────────────────────────────────────────────────────────────────
const MESES_OPCOES = Array.from({ length: 12 }, (_, i) => ({ label: `${i + 1} ${i === 0 ? 'mês' : 'meses'}`, value: i + 1 }))
const meses = ref(1)
const pedindo = ref(false)
const cancelando = ref(false)
const cobrancas = ref<CobrancaAssinatura[]>([])
const qs = computed(() => (props.grupoId ? `?grupo_id=${props.grupoId}` : ''))

/** A cobrança no ar (QR válido), se houver. */
const aberta = computed(() => cobrancas.value.find((c) => c.status === 'pendente') ?? null)
const historico = computed(() => cobrancas.value.filter((c) => c.status !== 'pendente'))

async function carregarCobrancas() {
  try {
    const r = await api.get(`/auth/assinatura/cobrancas${qs.value}`)
    if (r.ok) cobrancas.value = await r.json()
  } catch { /* sem rede: a lista fica vazia; a situação em si já veio no dto */ }
}

async function pedirCobranca() {
  pedindo.value = true
  try {
    const body: Record<string, unknown> = { meses: meses.value }
    if (props.grupoId) body.grupo_id = props.grupoId
    const r = await api.post('/auth/assinatura/cobranca', body)
    const data = await r.json().catch(() => ({}))
    if (!r.ok) { message.error(data?.error ?? 'Não foi possível gerar a cobrança'); return }
    await carregarCobrancas()
    message.success('Cobrança criada — pague pelo app do seu banco.')
  } catch {
    message.error('Sem conexão — tente de novo')
  } finally { pedindo.value = false }
}

async function cancelar(c: CobrancaAssinatura) {
  cancelando.value = true
  try {
    const r = await api.post(`/auth/assinatura/cobrancas/${c.id}/cancelar`, {})
    const data = await r.json().catch(() => ({}))
    if (!r.ok) { message.error(data?.error ?? 'Não foi possível cancelar'); return }
    await carregarCobrancas()
  } catch {
    message.error('Sem conexão — tente de novo')
  } finally { cancelando.value = false }
}

/**
 * "Já caiu?" — enquanto houver cobrança no ar, pergunta a cada 3 s (o mesmo
 * ritmo do modal do pedido). Quando o banco confirma, avisa, recarrega a
 * lista e emite `pago` para o host recarregar a situação.
 */
let vigia = 0
let vivo = true
async function vigiar() {
  const minha = ++vigia
  const fim = Date.now() + 15 * 60_000
  while (vivo && vigia === minha && aberta.value && Date.now() < fim) {
    await new Promise((r) => setTimeout(r, 3000))
    if (!vivo || vigia !== minha || !aberta.value) return
    try {
      const r = await api.get(`/auth/assinatura/cobrancas/${aberta.value.id}/situacao`)
      const d: CobrancaAssinatura | null = r.ok ? await r.json() : null
      if (d && d.status !== 'pendente') {
        await carregarCobrancas()
        if (d.status === 'paga') {
          message.success('O banco confirmou o seu Pix — assinatura registrada.')
          emit('pago', d)
        }
      }
    } catch { /* tenta de novo */ }
  }
}
watch(aberta, (c) => { if (c) void vigiar() })

onMounted(carregarCobrancas)
onBeforeUnmount(() => { vivo = false })
watch(() => props.grupoId, carregarCobrancas)
</script>

<style scoped>
.ass-cupom { display: flex; gap: 8px; align-items: center; margin: 6px 0; max-width: 320px; }
.ass-cupom-ok { color: #63e2b7; }
.ass-caixa { border: 1px solid rgba(255, 255, 255, 0.18); border-radius: 8px; padding: 10px 12px; margin: 8px 0; color: #ddd; background: rgba(255, 255, 255, 0.04); font-size: 0.88rem; display: flex; flex-direction: column; gap: 6px; }
.ass-vencida { border-color: #d03050; background: rgba(208, 48, 80, 0.1); }
.ass-nenhuma { border-color: #f0a020; background: rgba(240, 160, 32, 0.1); }
.ass-cabeca { display: flex; align-items: center; gap: 8px; }
.ass-titulo { font-weight: 600; }
.ass-linha { margin: 0; line-height: 1.4; }
.ass-aviso { color: #f5b350; }
.ass-sub { color: #999; font-size: 0.8rem; }
.ass-pagar { display: flex; flex-direction: column; gap: 4px; padding-top: 4px; border-top: 1px dashed rgba(255, 255, 255, 0.15); }
.ass-envio { display: flex; flex-direction: column; gap: 6px; padding-top: 6px; }
.ass-cobranca { display: flex; flex-direction: column; gap: 8px; padding-top: 6px; align-items: stretch; }
.ass-cb-auto { display: flex; gap: 8px; align-items: flex-start; line-height: 1.4; }
.ass-simulador { display: flex; flex-direction: column; gap: 4px; align-items: center; }
.ass-qr { width: 200px; max-width: 70vw; align-self: center; background: #fff; padding: 6px; border-radius: 6px; }
.ass-comprovantes { display: flex; flex-direction: column; gap: 4px; padding-top: 6px; border-top: 1px dashed rgba(255, 255, 255, 0.15); }
.ass-comprovante { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; font-size: 0.82rem; }
</style>
