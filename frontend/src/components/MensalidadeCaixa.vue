<template>
  <!--
    Mensalidade de quem vende (D93, 2026-11-18) — a mesma caixa em
    Configurações da pessoa e Configurações do grupo (`grupoId`).
    Mostra a situação (teste, em dia, cortesia, vencida, suspensa), o Pix da
    mensalidade (QR + copia-e-cola, para a conta do grupo da plataforma) e o
    envio do comprovante. Quem confere e libera é a operadora; enquanto o
    comprovante aguarda, nada é suspenso.
    O grupo da plataforma é isento: a caixa não aparece.
    Fase de teste (2026-11-27): com o teste fechado ligado no servidor a
    situação é `fase_teste` — ninguém é cobrado, e a caixa só diz isso (sem
    valor, Pix nem histórico).
  -->
  <div v-if="dto && visivel" ref="caixa" class="mens-caixa" :class="'mens-' + dto.situacao" data-test="mensalidade-caixa">
    <div class="mens-cabeca">
      <span class="mens-titulo">{{ grupoId ? 'Mensalidade do grupo' : 'Sua mensalidade' }}</span>
      <n-tag size="small" round :type="tagType" data-test="mensalidade-situacao">{{ tagTexto }}</n-tag>
    </div>

    <p class="mens-linha" data-test="mensalidade-texto">
      <template v-if="dto.situacao === 'fase_teste'">
        Durante a fase de teste da {{ NOME_DA_FEIRINHA }} não há mensalidade: {{ grupoId ? 'o grupo vende' : 'você vende' }} sem pagar nada.
        Quando a mensalidade passar a valer, avisamos antes, e o primeiro mês ainda será de teste, sem custo.
      </template>
      <template v-else-if="dto.situacao === 'sem_uso'">
        <template v-if="!grupoId">Caso você queira vender pela {{ NOME_DA_FEIRINHA }}, tem que pagar uma mensalidade. </template>O primeiro mês é de teste, sem custo. Ele começa quando {{ grupoId ? 'o grupo publicar' : 'você publicar' }} o primeiro anúncio.
      </template>
      <template v-else-if="dto.situacao === 'teste'">
        Mês de teste até <strong>{{ formatData(dto.valido_ate) }}</strong> ({{ diasTexto }}). Depois dele a mensalidade passa a valer.
      </template>
      <template v-else-if="dto.situacao === 'ativa'">
        Em dia até <strong>{{ formatData(dto.valido_ate) }}</strong> ({{ diasTexto }}).
      </template>
      <template v-else-if="dto.situacao === 'cortesia'">
        Cortesia até <strong>{{ formatData(dto.valido_ate) }}</strong> ({{ diasTexto }}): {{ grupoId ? 'o grupo' : 'você' }} não paga até lá.
      </template>
      <template v-else-if="dto.situacao === 'vencida'">
        Venceu em <strong>{{ formatData(dto.valido_ate) }}</strong>.
        <template v-if="dto.comprovante_pendente">O comprovante está aguardando conferência; nada muda enquanto isso.</template>
        <template v-else>Nada muda até <strong>{{ formatData(dto.tolerancia_ate) }}</strong>; depois disso os anúncios saem da vitrine até o pagamento.</template>
      </template>
      <template v-else>
        Venceu em <strong>{{ formatData(dto.valido_ate) }}</strong> e o prazo de tolerância acabou: os anúncios estão fora da
        vitrine e não entram pedidos novos. Os pedidos já feitos, os repasses e os seus dados seguem normais.
      </template>
    </p>

    <!-- Último comprovante recusado: o motivo que a operadora escreveu. -->
    <p v-if="ultimo?.status === 'recusado'" class="mens-linha mens-aviso" data-test="mensalidade-recusado">
      O comprovante enviado em {{ formatData(ultimo.enviado_em) }} não foi aceito: {{ ultimo.motivo_recusa }}.
    </p>

    <div v-if="dto.pagamento" class="mens-pagar">
      <div v-if="dto.pagamento.valor_centavos != null" data-test="mensalidade-valor">
        <strong>{{ formatBRL(dto.pagamento.valor_centavos) }}</strong> por mês
      </div>

      <!-- Comprovante aguardando conferência: não há o que fazer além de esperar. -->
      <div v-if="pendente" class="mens-pendente" data-test="mensalidade-pendente">
        Comprovante enviado em {{ formatData(pendente.enviado_em) }}, aguardando conferência. Você recebe um aviso quando for confirmado.
      </div>

      <p v-else-if="!dto.pagamento.disponivel" class="mens-sub" data-test="mensalidade-indisponivel">
        {{ dto.pagamento.motivo ?? 'O pagamento da mensalidade está indisponível no momento.' }}
      </p>

      <template v-else>
        <span class="mens-sub">
          Pague o Pix abaixo para <strong>{{ dto.pagamento.recebedor }}</strong> e anexe o comprovante. Cada pagamento libera mais 1 mês,
          contado do fim do período atual.
        </span>
        <img v-if="dto.pagamento.qr_code_base64" :src="dto.pagamento.qr_code_base64" class="mens-qr" alt="QR Code Pix da mensalidade" />
        <n-input :value="dto.pagamento.copia_cola ?? ''" type="textarea" readonly size="small" :autosize="{ minRows: 2, maxRows: 3 }" />
        <n-button size="small" type="info" ghost class="mens-botao" data-test="mensalidade-copiar" @click="copiar">Copiar código Pix</n-button>

        <input ref="inputArquivo" type="file" accept="image/*,application/pdf" class="mens-arquivo-oculto" data-test="mensalidade-arquivo" @change="escolher" />
        <!-- Escolher o arquivo abre a prévia ("é este mesmo?"); só confirmando ele é enviado. -->
        <n-button size="small" type="primary" class="mens-botao" :loading="enviando" :disabled="enviando" data-test="mensalidade-anexar" @click="inputArquivo?.click()">
          Anexar comprovante
        </n-button>
      </template>
    </div>

    <!-- Períodos: cada um é um dropdown; abrindo, aparece o comprovante que o pagou. -->
    <div v-if="dto.periodos.length || comprovantesSoltos.length" class="mens-historico" data-test="mensalidade-periodos">
      <div class="mens-sub mens-forte">Períodos</div>
      <n-collapse>
        <!-- O mês ainda não pago: aparece quando há comprovante recusado ou
             aguardando conferência que ainda não virou período. -->
        <n-collapse-item v-if="comprovantesSoltos.length" name="nao-pago" data-test="mensalidade-periodo-nao-pago">
          <template #header>
            <span class="mens-periodo">
              <span v-if="naoPago">{{ formatData(naoPago.de) }} a {{ formatData(naoPago.ate) }}</span>
              <span v-else>Próximo mês</span>
              <n-tag size="tiny" round type="error">não pago</n-tag>
            </span>
          </template>
          <div v-for="c in comprovantesSoltos" :key="c.id" class="mens-comprovante" data-test="mensalidade-comprovante">
            <div class="mens-periodo">
              <span class="mens-sub">Comprovante enviado em {{ formatDataHora(c.enviado_em) }}<template v-if="c.status === 'recusado' && c.decidido_em">, recusado em {{ formatDataHora(c.decidido_em) }}</template></span>
              <n-tag size="tiny" round :type="c.status === 'recusado' ? 'error' : 'warning'">
                {{ c.status === 'recusado' ? 'recusado' : 'aguardando conferência' }}
              </n-tag>
            </div>
            <span v-if="c.motivo_recusa" class="mens-sub">Motivo da recusa: {{ c.motivo_recusa }}</span>
            <ComprovantesPix :comprovantes="[{ imagem_url: c.arquivo_url, enviado_em: c.enviado_em, is_pdf: c.is_pdf }]" :pago="false" rotulo="Comprovante" sem-dropdown sem-estado />
          </div>
        </n-collapse-item>
        <n-collapse-item v-for="p in dto.periodos" :key="p.id" :name="p.id" data-test="mensalidade-periodo">
          <template #header>
            <span class="mens-periodo">
              <span>{{ formatData(p.valido_de) }} a {{ formatData(p.valido_ate) }}</span>
              <n-tag size="tiny" round :type="p.tipo === 'paga' ? 'success' : 'info'">
                {{ p.tipo === 'paga' ? `pago · ${formatBRL(p.valor_centavos)}` : p.tipo === 'cortesia' ? 'cortesia' : 'mês de teste' }}
              </n-tag>
            </span>
          </template>
          <template v-if="comprovantesDoPeriodo(p.id).length">
            <div v-for="c in comprovantesDoPeriodo(p.id)" :key="c.id" class="mens-comprovante" data-test="mensalidade-periodo-comprovante">
              <div class="mens-periodo">
                <span class="mens-sub">Comprovante enviado em {{ formatDataHora(c.enviado_em) }}<template v-if="c.decidido_em">, {{ c.status === 'recusado' ? 'recusado' : 'confirmado' }} em {{ formatDataHora(c.decidido_em) }}</template></span>
                <n-tag size="tiny" round :type="c.status === 'recusado' ? 'error' : 'success'">{{ c.status === 'recusado' ? 'recusado' : 'confirmado' }}</n-tag>
              </div>
              <span v-if="c.motivo_recusa" class="mens-sub">Motivo da recusa: {{ c.motivo_recusa }}</span>
              <ComprovantesPix :comprovantes="[{ imagem_url: c.arquivo_url, enviado_em: c.enviado_em, is_pdf: c.is_pdf }]" :pago="c.status === 'confirmado'" rotulo="Comprovante" sem-dropdown sem-estado />
            </div>
          </template>
          <span v-else class="mens-sub" data-test="mensalidade-periodo-sem-comprovante">
            {{ p.tipo === 'teste' ? 'Mês de teste: não houve pagamento.' : p.tipo === 'cortesia' ? `Cortesia: não houve pagamento${p.motivo ? ` (${p.motivo})` : ''}.` : 'Sem comprovante anexado a este período.' }}
          </span>
        </n-collapse-item>
      </n-collapse>
    </div>

  </div>
</template>

<script setup lang="ts">
import { NOME_DA_FEIRINHA } from '../utils/nomeDaFeirinha'
import { computed, nextTick, onMounted, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { NButton, NCollapse, NCollapseItem, NInput, NTag, useMessage } from 'naive-ui'
import { api } from '../utils/api'
import { copyText } from '../utils/clipboard'
import { prepararArquivoParaEnvio } from '../utils/imageCompression'
import { confirmarArquivo } from '../utils/confirmarArquivo'
import ComprovantesPix from './ComprovantesPix.vue'
import { comprovantesDoPeriodo as doPeriodo, comprovantesSemPeriodo as semPeriodo, periodoNaoPago } from '../utils/mensalidade'

type Situacao = 'isenta' | 'fase_teste' | 'sem_uso' | 'teste' | 'ativa' | 'cortesia' | 'vencida' | 'suspensa'
interface Comprovante {
  id: string; status: 'pendente' | 'confirmado' | 'recusado'; valor_centavos: number
  enviado_em: string; motivo_recusa: string | null; arquivo_url: string; is_pdf?: boolean
  decidido_em?: string | null; mensalidade_id?: string | null
}
export interface MensalidadeResumo {
  situacao: Situacao
  valido_ate: string | null
  tolerancia_ate: string | null
  dias_restantes: number | null
  comprovante_pendente: boolean
  pagamento: {
    disponivel: boolean; motivo: string | null; valor_centavos: number | null
    copia_cola: string | null; qr_code_base64: string | null; recebedor: string | null
    /** Em dia e longe do vencimento: o Pix fica escondido de propósito. */
    em_dia?: boolean
  } | null
  comprovantes: Comprovante[]
  periodos: Array<{ id: string; tipo: 'teste' | 'paga' | 'cortesia'; meses: number; valor_centavos: number; valido_de: string; valido_ate: string; motivo?: string | null; created_at?: string | null }>
}

/** `grupoId`: a caixa é do grupo; ausente, é da pessoa logada. */
const props = defineProps<{ grupoId?: string | null }>()
const message = useMessage()

const dto = ref<MensalidadeResumo | null>(null)
const visivel = computed(() => !!dto.value && dto.value.situacao !== 'isenta')
defineExpose({ visivel })
const qs = computed(() => (props.grupoId ? `?grupo_id=${props.grupoId}` : ''))

async function carregar() {
  try {
    const r = await api.get(`/auth/mensalidade${qs.value}`)
    // 403 = não administra este grupo: a caixa simplesmente não aparece.
    dto.value = r.ok ? await r.json() : null
  } catch { dto.value = null }
}
// Chegando com `?mensalidade=1` (botão "Pagar agora" do aviso nas vendas, ou
// o toque num aviso de vencimento), a tela rola até esta caixa. Duas vezes:
// logo que ela aparece e de novo um instante depois, porque as seções acima
// ainda estão carregando e empurram a página.
const route = useRoute()
const caixa = ref<HTMLElement | null>(null)
async function rolarAteAqui() {
  if (!route.query.mensalidade) return
  await nextTick()
  caixa.value?.scrollIntoView({ behavior: 'smooth', block: 'center' })
  setTimeout(() => caixa.value?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 700)
}
onMounted(async () => { await carregar(); await rolarAteAqui() })
watch(() => props.grupoId, carregar)
watch(() => route.query.mensalidade, rolarAteAqui)

const ROTULO: Record<Situacao, string> = {
  isenta: 'isenta', fase_teste: 'sem cobrança na fase de teste', sem_uso: 'teste ainda não começou', teste: 'mês de teste', ativa: 'em dia',
  cortesia: 'cortesia', vencida: 'vencida', suspensa: 'suspensa',
}
const tagTexto = computed(() => (dto.value ? ROTULO[dto.value.situacao] : ''))
const tagType = computed(() => {
  const s = dto.value?.situacao
  return s === 'suspensa' ? 'error' : s === 'vencida' ? 'warning' : s === 'ativa' ? 'success' : 'info'
})
const diasTexto = computed(() => {
  const d = dto.value?.dias_restantes ?? 0
  return d <= 0 ? 'vence hoje' : d === 1 ? 'falta 1 dia' : `faltam ${d} dias`
})
const pendente = computed(() => dto.value?.comprovantes.find((c) => c.status === 'pendente') ?? null)
const ultimo = computed(() => dto.value?.comprovantes[0] ?? null)
/** Cada comprovante fica dentro do período a que pertence (utils/mensalidade.ts); os sem período, numa lista à parte. */
const comprovantesDoPeriodo = (periodoId: string) => (dto.value ? doPeriodo(periodoId, dto.value.comprovantes, dto.value.periodos) : [])
const comprovantesSoltos = computed(() => (dto.value ? semPeriodo(dto.value.comprovantes, dto.value.periodos) : []))
const naoPago = computed(() => (dto.value ? periodoNaoPago(dto.value.periodos) : null))

function formatBRL(c: number | null | undefined) {
  return ((c ?? 0) / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
}
function formatData(iso: string | null | undefined) {
  return iso ? new Date(iso).toLocaleDateString('pt-BR') : ''
}
function formatDataHora(iso: string) {
  return new Date(iso).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' })
}
async function copiar() {
  const texto = dto.value?.pagamento?.copia_cola
  if (!texto) return
  await copyText(texto)
  message.success('Código Pix copiado')
}

const inputArquivo = ref<HTMLInputElement | null>(null)
const enviando = ref(false)
/** Arquivo escolhido → prévia com confirmação (o mesmo modal dos outros comprovantes) → envio. */
async function escolher(e: Event) {
  const input = e.target as HTMLInputElement
  const arquivo = input.files?.[0] ?? null
  input.value = '' // escolher o mesmo arquivo de novo dispara o change outra vez
  if (!arquivo || enviando.value) return
  if (!(await confirmarArquivo(arquivo, { titulo: 'Enviar este comprovante da mensalidade?', confirmar: 'Enviar comprovante' }))) return
  enviando.value = true
  try {
    const form = new FormData()
    const pronto = await prepararArquivoParaEnvio(arquivo)
    form.append('file', pronto, pronto.name)
    if (props.grupoId) form.append('grupo_id', props.grupoId)
    const r = await api.postForm('/auth/mensalidade/comprovante/arquivo', form)
    const data = await r.json().catch(() => ({}))
    if (!r.ok) { message.error(data?.error ?? 'Não foi possível enviar o comprovante'); return }
    message.success('Comprovante enviado. Você recebe um aviso quando for conferido.')
    await carregar()
  } catch {
    message.error('Sem conexão. Tente de novo.')
  } finally { enviando.value = false }
}
</script>

<style scoped>
.mens-caixa { border: 1px solid rgba(255, 255, 255, 0.18); border-radius: 8px; padding: 10px 12px; color: #ddd; background: rgba(255, 255, 255, 0.04); font-size: 0.88rem; display: flex; flex-direction: column; gap: 8px; text-align: left; }
.mens-vencida { border-color: #f0a020; background: rgba(240, 160, 32, 0.1); }
.mens-suspensa { border-color: #d03050; background: rgba(208, 48, 80, 0.1); }
.mens-cabeca { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
.mens-titulo { font-weight: 600; }
.mens-linha { margin: 0; line-height: 1.4; }
.mens-aviso { color: #f5b350; }
.mens-sub { color: #999; font-size: 0.8rem; line-height: 1.4; }
.mens-forte { font-weight: 600; }
.mens-pagar { display: flex; flex-direction: column; gap: 8px; padding-top: 8px; border-top: 1px dashed rgba(255, 255, 255, 0.15); }
.mens-pendente { display: flex; flex-direction: column; gap: 6px; line-height: 1.4; }
.mens-qr { width: 200px; max-width: 70vw; align-self: center; background: #fff; padding: 6px; border-radius: 6px; }
.mens-botao { width: max-content; align-self: center; }
.mens-arquivo-oculto { display: none; }
.mens-historico { display: flex; flex-direction: column; gap: 4px; padding-top: 8px; border-top: 1px dashed rgba(255, 255, 255, 0.15); }
.mens-comprovante { display: flex; flex-direction: column; gap: 4px; padding: 4px 0; }
.mens-periodo { display: flex; align-items: center; justify-content: space-between; gap: 8px; flex-wrap: wrap; font-size: 0.82rem; }
</style>
