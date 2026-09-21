<template>
  <!--
    A situação da mensalidade de QUEM VENDE (D35/D40) — a mesma caixa no
    onboarding, na seção "Assinatura" do perfil e nos dados do grupo. Quatro
    estados: nenhuma / ativa / cortesia / vencida. Como se paga: Pix manual
    para a chave da plataforma; a pessoa anexa o COMPROVANTE aqui mesmo
    (POST /auth/assinatura/comprovante/arquivo, bucket privado) e ele fica
    "pendente" até o admin financeiro conferir o extrato e confirmar — aí a
    assinatura nasce e a caixa vira "ativa". Recusado vem com motivo, e a
    pessoa reenvia. Com a cobrança desligada (piloto), a caixa avisa que é
    grátis, mas pagar/anexar continua disponível — a flag só liga a TRAVA
    de anunciar no servidor, não esconde o fluxo.
  -->
  <div class="ass-caixa" :class="'ass-' + dto.situacao" data-testid="assinatura-situacao">
    <div class="ass-cabeca">
      <span class="ass-titulo">{{ titulo }}</span>
      <n-tag size="small" round :type="tagType">{{ tagTexto }}</n-tag>
    </div>

    <!-- Cobrança desligada (piloto): vender é grátis e nada trava, mas o
         bloco de pagar/anexar fica disponível mesmo assim — quem quiser já
         deixa a assinatura em dia, e a equipe testa o fluxo inteiro
         (comprovante → conferência no Financeiro) sem ligar a trava. -->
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
      <div v-if="dto.pix.chave" class="ass-pix">
        Pague no Pix <code>{{ dto.pix.chave }}</code><span v-if="dto.pix.nome"> ({{ dto.pix.nome }})</span>
        <n-button size="tiny" quaternary @click="copiarPix">copiar</n-button>
        <span class="ass-sub">e anexe o comprovante aqui — a plataforma confere e avisa.</span>
      </div>
      <div v-else class="ass-sub">A chave Pix da plataforma ainda não foi configurada — fale com a coordenação.</div>

      <!-- Envio do comprovante: quantos meses pagou, E2E opcional, arquivo.
           O upload acontece ao escolher o arquivo. -->
      <div class="ass-envio" data-testid="ass-envio">
        <n-space size="small" align="center" wrap>
          <n-select v-model:value="meses" :options="MESES_OPCOES" size="small" style="width: 150px;" :disabled="enviando" />
          <span class="ass-sub">= {{ formatBRL(dto.valor_sugerido_centavos * meses) }}</span>
          <n-input v-model:value="pixE2e" size="small" :maxlength="32" placeholder="Identificador Pix (E2E) — opcional" style="width: 250px;" :disabled="enviando" />
        </n-space>
        <input :id="inputId" type="file" accept="image/*,application/pdf" style="display: none" :disabled="enviando" @change="onPick" />
        <n-button size="small" type="primary" secondary tag="label" :for="inputId" :loading="enviando" :disabled="enviando" data-testid="ass-anexar">
          📎 Anexar comprovante do Pix
        </n-button>
      </div>
    </div>

    <!-- Os comprovantes que já mandei (pendente / confirmado / recusado). -->
    <div v-if="comprovantes.length > 0" class="ass-comprovantes" data-testid="ass-comprovantes">
      <div class="ass-sub" style="font-weight: 600;">Comprovantes enviados</div>
      <div v-for="c in comprovantes" :key="c.id" class="ass-comprovante" :class="'ass-cp-' + c.status">
        <span>{{ formatData(c.enviado_em) }} · {{ c.meses }} {{ c.meses === 1 ? 'mês' : 'meses' }} · {{ formatBRL(c.valor_centavos) }}</span>
        <n-tag size="tiny" round :type="c.status === 'confirmado' ? 'success' : c.status === 'recusado' ? 'error' : 'warning'">
          {{ c.status === 'pendente' ? 'aguardando conferência' : c.status }}
        </n-tag>
        <span v-if="c.status === 'recusado' && c.motivo_recusa" class="ass-aviso">{{ c.motivo_recusa }}</span>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, onMounted, watch } from 'vue'
import { useMessage } from 'naive-ui'
import { copyText } from '../utils/clipboard'
import { api } from '../utils/api'
import { enviarComprovanteAssinaturaArquivo, ehTimeout } from '../utils/comprovante'
import { confirmarArquivo } from '../utils/confirmarArquivo'

export interface AssinaturaResumo {
  situacao: 'ativa' | 'cortesia' | 'vencida' | 'nenhuma'
  plano: string | null
  plano_rotulo: string | null
  tipo: 'paga' | 'cortesia' | null
  valido_ate: string | null
  dias_restantes: number | null
  valor_centavos: number | null
  cobranca_ativa: boolean
  pix: { chave: string | null; nome: string | null }
  plano_sugerido: string
  valor_sugerido_centavos: number
  membros?: number | null
}

const PLANO_ROTULO: Record<string, string> = {
  individual: 'Vendedor sozinho (artesão, produtor)',
  grupo_ate_10: 'Grupo até 10 pessoas',
  grupo_ate_25: 'Grupo até 25 pessoas',
  grupo_acima: 'Grupo com mais de 25',
}

export interface ComprovanteEnviado {
  id: string; status: 'pendente' | 'confirmado' | 'recusado'; meses: number; valor_centavos: number
  enviado_em: string; motivo_recusa: string | null; pix_e2e: string | null
}

/** `grupoId`: a caixa é do grupo — o comprovante vai em nome dele. */
const props = defineProps<{ dto: AssinaturaResumo; alvoGrupo?: boolean; grupoId?: string | null }>()
const emit = defineEmits<{ (e: 'enviado', c: ComprovanteEnviado): void }>()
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
async function copiarPix() {
  if (!props.dto.pix.chave) return
  await copyText(props.dto.pix.chave)
  message.success('Chave Pix copiada')
}

// ── Comprovante ──────────────────────────────────────────────────────────────
const MESES_OPCOES = Array.from({ length: 12 }, (_, i) => ({ label: `${i + 1} ${i === 0 ? 'mês' : 'meses'}`, value: i + 1 }))
const meses = ref(1)
const pixE2e = ref('')
const enviando = ref(false)
const comprovantes = ref<ComprovanteEnviado[]>([])
const inputId = computed(() => `ass-comprovante-${props.grupoId ?? 'eu'}`)

async function carregarComprovantes() {
  try {
    const qs = props.grupoId ? `?grupo_id=${props.grupoId}` : ''
    const r = await api.get(`/auth/assinatura/comprovantes${qs}`)
    if (r.ok) comprovantes.value = await r.json()
  } catch { /* sem rede: a lista fica vazia; a situação em si já veio no dto */ }
}

async function onPick(ev: Event) {
  const input = ev.target as HTMLInputElement
  const file = input.files?.[0]
  input.value = ''
  if (!file) return
  if (!(await confirmarArquivo(file, { titulo: 'Enviar este comprovante da mensalidade?' }))) return
  enviando.value = true
  try {
    const r = await enviarComprovanteAssinaturaArquivo(file, { grupoId: props.grupoId ?? null, meses: meses.value, pixE2e: pixE2e.value || null })
    const data = await r.json().catch(() => ({}))
    if (!r.ok) { message.error(data?.error ?? 'Não foi possível enviar o comprovante'); return }
    message.success('Comprovante enviado — a plataforma confere e avisa aqui')
    pixE2e.value = ''
    comprovantes.value = [data, ...comprovantes.value]
    emit('enviado', data)
  } catch (err) {
    message.error(ehTimeout(err) ? 'O envio demorou demais — tente de novo' : 'Sem conexão — tente de novo')
  } finally { enviando.value = false }
}

onMounted(carregarComprovantes)
watch(() => props.grupoId, carregarComprovantes)
</script>

<style scoped>
.ass-caixa { border: 1px solid rgba(255, 255, 255, 0.18); border-radius: 8px; padding: 10px 12px; margin: 8px 0; color: #ddd; background: rgba(255, 255, 255, 0.04); font-size: 0.88rem; display: flex; flex-direction: column; gap: 6px; }
.ass-vencida { border-color: #d03050; background: rgba(208, 48, 80, 0.1); }
.ass-nenhuma { border-color: #f0a020; background: rgba(240, 160, 32, 0.1); }
.ass-cabeca { display: flex; align-items: center; gap: 8px; }
.ass-titulo { font-weight: 600; }
.ass-linha { margin: 0; line-height: 1.4; }
.ass-aviso { color: #f5b350; }
.ass-sub { color: #999; font-size: 0.8rem; }
.ass-pagar { display: flex; flex-direction: column; gap: 4px; padding-top: 4px; border-top: 1px dashed rgba(255, 255, 255, 0.15); }
.ass-pix code { font-size: 0.85em; word-break: break-all; }
.ass-envio { display: flex; flex-direction: column; gap: 6px; padding-top: 6px; }
.ass-comprovantes { display: flex; flex-direction: column; gap: 4px; padding-top: 6px; border-top: 1px dashed rgba(255, 255, 255, 0.15); }
.ass-comprovante { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; font-size: 0.82rem; }
</style>
