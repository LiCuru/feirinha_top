<template>
  <!--
    Assinaturas (D35) — a tela do operador financeiro. Lista quem deveria
    pagar (vendedores aprovados, grupos autorizados) e quem já tem linha, com
    a situação derivada e a faixa sugerida pelos membros de hoje. O botão
    registra uma cortesia ou um acerto à mão — append-only, o servidor soma o
    período ao que ainda vale. O pagamento normal (2026-10-22) não passa por
    aqui: é uma cobrança Pix no banco da plataforma, confirmada pelo banco, que
    registra a assinatura sozinha. Os "comprovantes enviados" são o modelo
    antigo e só aparecem enquanto houver algum.
  -->
  <n-card size="small" class="fin-card">
    <h3 class="fin-subtitulo">Assinaturas</h3>
    <p class="fin-explicacao">
      Mensalidade de quem vende. O pagamento é uma cobrança Pix no banco da
      plataforma, confirmada pelo banco — a assinatura nasce sozinha. Registre
      aqui só cortesias e acertos à mão. "Vencida" não apaga anúncio —
      só trava publicar novos, e só quando a cobrança estiver ligada
      <n-tag size="tiny" :type="cobrancaAtiva ? 'success' : 'warning'">{{ cobrancaAtiva ? 'cobrança ligada' : 'cobrança desligada (piloto)' }}</n-tag>.
    </p>

    <!-- ── Comprovantes enviados pelo site ──
         Quem vende anexa o Pix no perfil / dados do grupo; entra aqui como
         "pendente". Confirmar abre o mesmo modal de registro, pré-preenchido
         com o que a pessoa declarou — o operador confere no extrato, ajusta
         se preciso e registra (a linha em assinatura nasce e o comprovante é
         ligado a ela). Recusar pede motivo, que a pessoa lê. -->
    <div v-if="cpLoading || comprovantes.length > 0" class="cp-bloco" data-testid="ass-comprovantes">
      <div class="cp-cabeca">
        <strong>Comprovantes enviados (modelo antigo)</strong>
        <n-tag v-if="pendentes.length" size="tiny" type="warning" round>{{ pendentes.length }} para conferir</n-tag>
        <n-select v-model:value="cpFiltro" :options="CP_FILTROS" size="tiny" style="width: 140px; margin-left: auto;" @update:value="carregarComprovantes" />
      </div>
      <n-spin v-if="cpLoading" size="small" />
      <n-empty v-else-if="comprovantes.length === 0" description="Nenhum comprovante nesse recorte" size="small" />
      <div v-else class="cp-lista">
        <div v-for="c in comprovantes" :key="c.id" class="cp-item" :data-testid="'cp-' + c.id">
          <div class="ass-item-cabeca">
            <span>{{ c.alvo.tipo === 'grupo' ? '🏢' : '👤' }} <strong>{{ c.alvo.nome ?? c.alvo.slug ?? c.alvo.id.slice(0, 8) }}</strong></span>
            <n-tag size="small" round :type="c.status === 'confirmado' ? 'success' : c.status === 'recusado' ? 'error' : 'warning'">{{ c.status }}</n-tag>
          </div>
          <div class="ass-item-sub">
            {{ formatData(c.enviado_em) }} · declarou <strong>{{ PLANO_ROTULO[c.plano] ?? c.plano }}</strong> × {{ c.meses }} {{ c.meses === 1 ? 'mês' : 'meses' }} = {{ brl(c.valor_centavos) }}
            <span v-if="c.pix_e2e"> · E2E <code>{{ c.pix_e2e }}</code></span>
            <span v-if="c.observacao"> · “{{ c.observacao }}”</span>
            <span v-if="c.enviado_por && c.alvo.tipo === 'grupo'"> · enviado por {{ c.enviado_por }}</span>
            <span v-if="c.status !== 'pendente' && c.decidido_por"> · {{ c.status }} por {{ c.decidido_por }} em {{ formatData(c.decidido_em) }}</span>
            <span v-if="c.motivo_recusa" class="ass-erro"> · {{ c.motivo_recusa }}</span>
          </div>
          <n-space size="small" align="center">
            <n-button size="tiny" tertiary :loading="cpAbrindo === c.id" @click="verArquivo(c)">{{ c.is_pdf ? '📄 Baixar PDF' : '🖼 Ver comprovante' }}</n-button>
            <template v-if="c.status === 'pendente'">
              <n-button size="tiny" type="primary" @click="abrirConfirmacao(c)" :data-testid="'cp-confirmar-' + c.id">Confirmar</n-button>
              <n-button size="tiny" type="error" secondary @click="abrirRecusa(c)">Recusar</n-button>
            </template>
          </n-space>
          <div v-if="recusando?.id === c.id" class="cp-recusa">
            <n-input v-model:value="motivoRecusa" size="small" maxlength="300" placeholder="Motivo (a pessoa vai ler): ex. valor não bateu com o extrato" />
            <n-space size="small">
              <n-button size="tiny" @click="recusando = null">Cancelar</n-button>
              <n-button size="tiny" type="error" :loading="salvando" :disabled="motivoRecusa.trim().length < 3" @click="recusar(c)">Recusar</n-button>
            </n-space>
          </div>
        </div>
      </div>
    </div>

    <n-space align="center" style="margin-bottom: 10px;">
      <n-select v-model:value="filtro" :options="FILTROS" size="small" style="width: 180px;" @update:value="carregar" />
      <n-input v-model:value="busca" size="small" placeholder="nome ou @slug" clearable style="width: 200px;" />
      <n-button size="small" type="primary" @click="abrirRegistro(null)">Registrar pagamento / cortesia</n-button>
    </n-space>

    <n-spin v-if="loading" />
    <n-empty v-else-if="filtradas.length === 0" description="Ninguém nesse recorte" />
    <div v-else class="ass-lista">
      <div v-for="a in filtradas" :key="a.alvo.tipo + a.alvo.id" class="ass-item" :data-testid="'ass-' + a.alvo.id">
        <div class="ass-item-cabeca">
          <span>{{ a.alvo.tipo === 'grupo' ? '🏢' : '👤' }} <strong>{{ a.alvo.nome ?? a.alvo.slug ?? a.alvo.id.slice(0, 8) }}</strong></span>
          <n-tag size="small" round :type="tipoTag(a.situacao)">{{ rotuloSituacao(a.situacao) }}</n-tag>
        </div>
        <div class="ass-item-sub">
          <span v-if="a.valido_ate">até {{ formatData(a.valido_ate) }} ({{ a.dias_restantes }} d)</span>
          <span v-else>sem assinatura</span>
          · sugerido: <strong>{{ PLANO_ROTULO[a.plano_sugerido] }}</strong> {{ brl(a.valor_sugerido_centavos) }}/mês<span v-if="a.membros != null"> · {{ a.membros }} membros</span>
        </div>
        <n-space size="small">
          <n-button size="tiny" type="primary" secondary @click="abrirRegistro(a)">Registrar</n-button>
          <n-button size="tiny" quaternary @click="verHistorico(a)">Histórico</n-button>
        </n-space>
        <div v-if="historicoDe === chave(a)" class="ass-historico">
          <div v-for="h in historico" :key="h.id">
            {{ h.tipo === 'cortesia' ? 'cortesia' : brl(h.valor_centavos) }} · {{ PLANO_ROTULO[h.plano] ?? h.plano }} ·
            {{ formatData(h.valido_de) }} → {{ formatData(h.valido_ate) }}<span v-if="h.motivo"> · {{ h.motivo }}</span>
          </div>
          <n-empty v-if="historico.length === 0" description="Nenhuma linha" size="small" />
        </div>
      </div>
    </div>

    <!-- Registro -->
    <n-modal :mask-closable="false" v-model:show="modalAberto" preset="card" :title="confirmando ? 'Confirmar comprovante' : 'Registrar assinatura'" style="max-width: 460px;">
      <n-space vertical size="medium">
        <n-alert v-if="confirmando" type="info" :show-icon="false">
          Confira no extrato: a pessoa declarou <strong>{{ brl(confirmando.valor_centavos) }}</strong>
          ({{ confirmando.meses }} {{ confirmando.meses === 1 ? 'mês' : 'meses' }}).
          Ajuste abaixo se o Pix veio diferente — o que você registrar é o que vale.
        </n-alert>
        <div v-if="!form.alvo">
          <div class="campo-label">Quem paga</div>
          <n-select v-model:value="form.alvoChave" :options="alvoOptions" filterable placeholder="escolha pessoa ou grupo" data-testid="ass-alvo" />
        </div>
        <div v-else class="ass-item-cabeca">
          <span>{{ form.alvo.tipo === 'grupo' ? '🏢' : '👤' }} <strong>{{ form.alvo.nome ?? form.alvo.slug }}</strong></span>
          <span v-if="form.alvo.membros != null" class="fin-explicacao">{{ form.alvo.membros }} membros → {{ PLANO_ROTULO[form.alvo.plano_sugerido ?? 'individual'] }}</span>
        </div>
        <div>
          <div class="campo-label">Plano</div>
          <n-select v-model:value="form.plano" :options="planoOptions" data-testid="ass-plano" />
        </div>
        <n-space>
          <div>
            <div class="campo-label">Tipo</div>
            <n-radio-group v-model:value="form.tipo" size="small">
              <n-radio-button value="paga">Pix recebido</n-radio-button>
              <n-radio-button value="cortesia">Cortesia</n-radio-button>
            </n-radio-group>
          </div>
          <div>
            <div class="campo-label">Meses</div>
            <n-input-number v-model:value="form.meses" :min="1" :max="12" size="small" style="width: 100px;" />
          </div>
        </n-space>
        <div v-if="form.tipo === 'paga'">
          <div class="campo-label">Valor recebido (R$) <span class="fin-explicacao">— tabela: {{ brl(valorTabela) }}; anual = 10× o mensal</span></div>
          <n-input-number v-model:value="form.valorReais" :min="0" :step="5" size="small" style="width: 160px;" />
        </div>
        <div v-if="form.tipo === 'paga'">
          <div class="campo-label">Identificador Pix (E2E) — opcional</div>
          <n-input v-model:value="form.pixE2e" size="small" placeholder="E…" maxlength="32" />
        </div>
        <div>
          <div class="campo-label">Motivo / observação</div>
          <n-input v-model:value="form.motivo" size="small" maxlength="300" :placeholder="form.tipo === 'cortesia' ? 'ex.: grupo-parceiro de desenho' : 'ex.: Pix de 22/08'" />
        </div>
        <span v-if="erro" class="ass-erro" data-testid="ass-erro">{{ erro }}</span>
        <n-space justify="end">
          <n-button @click="modalAberto = false">Cancelar</n-button>
          <n-button type="primary" :loading="salvando" :disabled="!podeSalvar" @click="salvar" data-testid="ass-salvar">Registrar</n-button>
        </n-space>
      </n-space>
    </n-modal>
  </n-card>
</template>

<script setup lang="ts">
import { ref, computed, onMounted, watch } from 'vue'
import { useMessage } from 'naive-ui'
import { api } from '../utils/api'

type Situacao = 'ativa' | 'cortesia' | 'vencida' | 'nenhuma'
interface Comprovante {
  id: string; status: 'pendente' | 'confirmado' | 'recusado'; plano: string; meses: number; valor_centavos: number
  pix_e2e: string | null; observacao: string | null; enviado_em: string; decidido_em: string | null; motivo_recusa: string | null
  alvo: { tipo: 'usuario' | 'grupo'; id: string; nome: string | null; slug: string | null }
  enviado_por: string | null; decidido_por: string | null; is_pdf: boolean
}
interface Linha {
  alvo: { tipo: 'usuario' | 'grupo'; id: string; nome: string | null; slug: string | null }
  situacao: Situacao; plano: string | null; tipo: string | null; valido_ate: string | null; dias_restantes: number | null
  membros: number | null; plano_sugerido: string; valor_sugerido_centavos: number
}

const PLANO_ROTULO: Record<string, string> = {
  individual: 'Vendedor sozinho', grupo_ate_10: 'Grupo até 10', grupo_ate_25: 'Grupo até 25', grupo_acima: 'Grupo com mais de 25',
}
// D71 (2026-10-24): preço de TABELA. Quem tem cupom paga os valores da D40 (75/350/600/900) — o
// servidor sugere o preço certo de cada alvo em valor_sugerido_centavos; isto é só o fallback.
const PLANO_VALOR: Record<string, number> = { individual: 9900, grupo_ate_10: 46200, grupo_ate_25: 79200, grupo_acima: 118800 }
const FILTROS = [
  { label: 'Todos', value: 'todos' }, { label: 'Vencidas', value: 'vencida' }, { label: 'Sem assinatura', value: 'nenhuma' },
  { label: 'Ativas', value: 'ativa' }, { label: 'Cortesia', value: 'cortesia' },
]

const message = useMessage()
const loading = ref(true)
const linhas = ref<Linha[]>([])
const filtro = ref('todos')
const busca = ref('')
const cobrancaAtiva = ref(false)
const historicoDe = ref<string | null>(null)
const historico = ref<any[]>([])

const chave = (a: Linha) => `${a.alvo.tipo}:${a.alvo.id}`

// ── comprovantes ──
const CP_FILTROS = [{ label: 'Pendentes', value: 'pendente' }, { label: 'Todos', value: 'todos' }, { label: 'Confirmados', value: 'confirmado' }, { label: 'Recusados', value: 'recusado' }]
const cpFiltro = ref('pendente')
const cpLoading = ref(true)
const comprovantes = ref<Comprovante[]>([])
const pendentes = computed(() => comprovantes.value.filter((c) => c.status === 'pendente'))
const cpAbrindo = ref<string | null>(null)
const recusando = ref<Comprovante | null>(null)
const motivoRecusa = ref('')
/** O comprovante sendo confirmado — o modal de registro vira "confirmar". */
const confirmando = ref<Comprovante | null>(null)

async function carregarComprovantes() {
  cpLoading.value = true
  try {
    const qs = cpFiltro.value === 'todos' ? '' : `?status=${cpFiltro.value}`
    const r = await api.get(`/auth/financeiro/assinaturas/comprovantes${qs}`)
    comprovantes.value = r.ok ? await r.json() : []
  } finally { cpLoading.value = false }
}
/** O arquivo é privado: baixa pelo proxy autenticado e abre num blob. */
async function verArquivo(c: Comprovante) {
  cpAbrindo.value = c.id
  try {
    const r = await api.get(`/auth/financeiro/assinaturas/comprovantes/${c.id}/arquivo`)
    if (!r.ok) { message.error('Não foi possível abrir o comprovante'); return }
    const url = URL.createObjectURL(await r.blob())
    window.open(url, '_blank', 'noopener')
    setTimeout(() => URL.revokeObjectURL(url), 60_000)
  } catch { message.error('Sem conexão — tente de novo') }
  finally { cpAbrindo.value = null }
}
function abrirRecusa(c: Comprovante) { recusando.value = c; motivoRecusa.value = '' }
async function recusar(c: Comprovante) {
  salvando.value = true
  try {
    const r = await api.post(`/auth/financeiro/assinaturas/comprovantes/${c.id}/recusar`, { motivo: motivoRecusa.value.trim() })
    if (!r.ok) { const d = await r.json().catch(() => ({})); message.error(d.error ?? 'Não foi possível recusar'); return }
    message.success('Comprovante recusado — a pessoa foi avisada')
    recusando.value = null
    await carregarComprovantes()
  } catch { message.error('Sem conexão — tente de novo') }
  finally { salvando.value = false }
}
function abrirConfirmacao(c: Comprovante) {
  erro.value = null
  confirmando.value = c
  form.value = {
    alvo: { ...c.alvo, membros: null, plano_sugerido: c.plano }, alvoChave: null,
    plano: c.plano, tipo: 'paga', meses: c.meses, valorReais: c.valor_centavos / 100, pixE2e: c.pix_e2e ?? '', motivo: '',
  }
  modalAberto.value = true
}
const filtradas = computed(() => {
  const q = busca.value.trim().toLowerCase()
  return linhas.value.filter((a) => !q || (a.alvo.nome ?? '').toLowerCase().includes(q) || (a.alvo.slug ?? '').toLowerCase().includes(q))
})

async function carregar() {
  loading.value = true
  try {
    const qs = filtro.value === 'todos' ? '' : `?situacao=${filtro.value}`
    const r = await api.get(`/auth/financeiro/assinaturas${qs}`)
    linhas.value = r.ok ? await r.json() : []
    const t = await api.get('/auth/assinatura/minha')
    if (t.ok) cobrancaAtiva.value = !!(await t.json()).pessoa?.cobranca_ativa
  } finally { loading.value = false }
}
async function verHistorico(a: Linha) {
  if (historicoDe.value === chave(a)) { historicoDe.value = null; return }
  const r = await api.get(`/auth/financeiro/assinaturas/historico?${a.alvo.tipo}_id=${a.alvo.id}`)
  historico.value = r.ok ? await r.json() : []
  historicoDe.value = chave(a)
}

// ── registro ──
const modalAberto = ref(false)
const salvando = ref(false)
const erro = ref<string | null>(null)
const form = ref<{ alvo: Linha['alvo'] & { membros?: number | null; plano_sugerido?: string } | null; alvoChave: string | null; plano: string; tipo: 'paga' | 'cortesia'; meses: number; valorReais: number | null; pixE2e: string; motivo: string }>({
  alvo: null, alvoChave: null, plano: 'individual', tipo: 'paga', meses: 1, valorReais: 25, pixE2e: '', motivo: '',
})
const alvoOptions = computed(() => linhas.value.map((a) => ({ label: `${a.alvo.tipo === 'grupo' ? '🏢' : '👤'} ${a.alvo.nome ?? a.alvo.slug ?? a.alvo.id}`, value: chave(a) })))
const alvoEscolhido = computed<Linha | null>(() => {
  if (form.value.alvo) {
    const a = linhas.value.find((l) => chave(l) === `${form.value.alvo!.tipo}:${form.value.alvo!.id}`)
    if (a) return a
    // Confirmando comprovante de alguém fora do recorte da lista: monta a linha mínima.
    return { alvo: form.value.alvo, situacao: 'nenhuma', plano: null, tipo: null, valido_ate: null, dias_restantes: null, membros: form.value.alvo.membros ?? null, plano_sugerido: form.value.alvo.plano_sugerido ?? 'individual', valor_sugerido_centavos: PLANO_VALOR[form.value.alvo.plano_sugerido ?? 'individual'] ?? 0 }
  }
  return linhas.value.find((a) => chave(a) === form.value.alvoChave) ?? null
})
const planoOptions = computed(() => {
  const grupo = alvoEscolhido.value?.alvo.tipo === 'grupo'
  return Object.keys(PLANO_ROTULO).filter((p) => grupo ? p !== 'individual' : p === 'individual').map((p) => ({ label: `${PLANO_ROTULO[p]} — R$ ${(PLANO_VALOR[p] ?? 0) / 100}/mês (tabela)`, value: p }))
})
const valorTabela = computed(() => (PLANO_VALOR[form.value.plano] ?? 0) * form.value.meses)
const podeSalvar = computed(() => !!alvoEscolhido.value && !!form.value.plano && form.value.meses >= 1 && (form.value.tipo === 'cortesia' || (form.value.valorReais ?? 0) >= 0))

function abrirRegistro(a: Linha | null) {
  erro.value = null
  confirmando.value = null
  const sugerido = a?.plano_sugerido ?? 'individual'
  form.value = {
    alvo: a ? { ...a.alvo, membros: a.membros, plano_sugerido: a.plano_sugerido } : null, alvoChave: null,
    plano: sugerido, tipo: 'paga', meses: 1, valorReais: (PLANO_VALOR[sugerido] ?? 0) / 100, pixE2e: '', motivo: '',
  }
  modalAberto.value = true
}
// Ao escolher o alvo no seletor, sugere a faixa dele.
watch(alvoEscolhido, (a) => { if (a && !form.value.alvo) { form.value.plano = a.plano_sugerido; form.value.valorReais = a.valor_sugerido_centavos / 100 } })
watch(() => [form.value.plano, form.value.meses], () => { if (form.value.tipo === 'paga') form.value.valorReais = valorTabela.value / 100 })

async function salvar() {
  const a = alvoEscolhido.value
  if (!a) return
  salvando.value = true; erro.value = null
  try {
    const body: any = {
      [a.alvo.tipo === 'grupo' ? 'grupo_id' : 'usuario_id']: a.alvo.id,
      plano: form.value.plano, tipo: form.value.tipo, meses: form.value.meses,
      valor_centavos: form.value.tipo === 'paga' ? Math.round((form.value.valorReais ?? 0) * 100) : null,
      pix_e2e: form.value.pixE2e.trim() || null, motivo: form.value.motivo.trim() || null,
    }
    // Confirmando um comprovante: o endpoint registra E liga o comprovante à
    // linha — com o que o operador conferiu (pode diferir do declarado).
    const r = confirmando.value
      ? await api.post(`/auth/financeiro/assinaturas/comprovantes/${confirmando.value.id}/confirmar`, { plano: body.plano, meses: body.meses, valor_centavos: body.valor_centavos, pix_e2e: body.pix_e2e, motivo: body.motivo })
      : await api.post('/auth/financeiro/assinaturas', body)
    if (!r.ok) { const d = await r.json().catch(() => ({})); erro.value = d.error ?? 'Não foi possível registrar'; return }
    message.success(confirmando.value ? 'Comprovante confirmado — assinatura registrada' : form.value.tipo === 'cortesia' ? 'Cortesia registrada' : 'Pagamento registrado')
    modalAberto.value = false
    confirmando.value = null
    await Promise.all([carregar(), carregarComprovantes()])
  } catch { erro.value = 'Sem conexão — tente de novo' }
  finally { salvando.value = false }
}

function brl(c: number | null | undefined) { return ((c ?? 0) / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }) }
function formatData(iso: string | null) { return iso ? new Date(iso).toLocaleDateString('pt-BR') : '—' }
function rotuloSituacao(s: Situacao) { return { ativa: 'ativa', cortesia: 'cortesia', vencida: 'vencida', nenhuma: 'sem assinatura' }[s] }
function tipoTag(s: Situacao) { return s === 'ativa' ? 'success' : s === 'cortesia' ? 'info' : s === 'vencida' ? 'error' : 'warning' }

onMounted(() => { void carregar(); void carregarComprovantes() })
defineExpose({ carregar })
</script>

<style scoped>
.fin-card { margin-bottom: 16px; }
.fin-subtitulo { margin: 0 0 6px; }
.fin-explicacao { font-size: 0.82rem; opacity: 0.8; margin: 0 0 10px; }
.ass-lista { display: flex; flex-direction: column; gap: 8px; }
.ass-item { border: 1px solid rgba(255, 255, 255, 0.12); border-radius: 8px; padding: 8px 10px; display: flex; flex-direction: column; gap: 4px; }
.ass-item-cabeca { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
.ass-item-sub { font-size: 0.82rem; opacity: 0.85; }
.ass-historico { font-size: 0.8rem; opacity: 0.85; border-top: 1px dashed rgba(255, 255, 255, 0.15); padding-top: 4px; margin-top: 2px; }
.ass-erro { color: #d03050; font-size: 0.85rem; }
.campo-label { font-size: 0.82rem; font-weight: 600; margin-bottom: 4px; }
.cp-bloco { border: 1px dashed rgba(255, 255, 255, 0.2); border-radius: 8px; padding: 8px 10px; margin-bottom: 12px; display: flex; flex-direction: column; gap: 6px; }
.cp-cabeca { display: flex; align-items: center; gap: 8px; }
.cp-lista { display: flex; flex-direction: column; gap: 6px; }
.cp-item { border-top: 1px solid rgba(255, 255, 255, 0.08); padding-top: 6px; display: flex; flex-direction: column; gap: 4px; }
.cp-item code { font-size: 0.75rem; }
.cp-recusa { display: flex; flex-direction: column; gap: 4px; }
</style>
