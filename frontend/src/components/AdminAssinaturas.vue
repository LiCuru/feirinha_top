<template>
  <!--
    Assinaturas (D35) — a tela do operador financeiro. Lista quem deveria
    pagar (vendedores aprovados, grupos autorizados) e quem já tem linha, com
    a situação derivada e a faixa sugerida pelos membros de hoje. O botão
    registra um Pix recebido ou uma cortesia — append-only, o servidor soma o
    período ao que ainda vale. Nada aqui cobra ninguém: a cobrança é um gate
    (COBRANCA_ATIVA) e este é o caixa manual.
  -->
  <n-card size="small" class="fin-card">
    <h3 class="fin-subtitulo">Assinaturas</h3>
    <p class="fin-explicacao">
      Mensalidade de quem vende, paga por Pix manual para a plataforma. Registre
      aqui cada Pix recebido (ou uma cortesia). "Vencida" não apaga anúncio —
      só trava publicar novos, e só quando a cobrança estiver ligada
      <n-tag size="tiny" :type="cobrancaAtiva ? 'success' : 'warning'">{{ cobrancaAtiva ? 'cobrança ligada' : 'cobrança desligada (piloto)' }}</n-tag>.
    </p>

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
    <n-modal v-model:show="modalAberto" preset="card" title="Registrar assinatura" style="max-width: 460px;">
      <n-space vertical size="medium">
        <div v-if="!form.alvo">
          <div class="campo-label">Quem paga</div>
          <n-select v-model:value="form.alvoChave" :options="alvoOptions" filterable placeholder="escolha pessoa ou grupo" data-testid="ass-alvo" />
        </div>
        <div v-else class="ass-item-cabeca">
          <span>{{ form.alvo.tipo === 'grupo' ? '🏢' : '👤' }} <strong>{{ form.alvo.nome ?? form.alvo.slug }}</strong></span>
          <span v-if="form.alvo.membros != null" class="fin-explicacao">{{ form.alvo.membros }} membros → {{ PLANO_ROTULO[form.alvo.plano_sugerido] }}</span>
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
interface Linha {
  alvo: { tipo: 'usuario' | 'grupo'; id: string; nome: string | null; slug: string | null }
  situacao: Situacao; plano: string | null; tipo: string | null; valido_ate: string | null; dias_restantes: number | null
  membros: number | null; plano_sugerido: string; valor_sugerido_centavos: number
}

const PLANO_ROTULO: Record<string, string> = {
  individual: 'Vendedor sozinho', grupo_ate_10: 'Grupo até 10', grupo_ate_25: 'Grupo até 25', grupo_acima: 'Grupo com mais de 25',
}
const PLANO_VALOR: Record<string, number> = { individual: 2500, grupo_ate_10: 12000, grupo_ate_25: 20000, grupo_acima: 30000 }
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
const alvoEscolhido = computed<Linha | null>(() => form.value.alvo ? (linhas.value.find((a) => chave(a) === `${form.value.alvo!.tipo}:${form.value.alvo!.id}`) ?? null) : (linhas.value.find((a) => chave(a) === form.value.alvoChave) ?? null))
const planoOptions = computed(() => {
  const grupo = alvoEscolhido.value?.alvo.tipo === 'grupo'
  return Object.keys(PLANO_ROTULO).filter((p) => grupo ? p !== 'individual' : p === 'individual').map((p) => ({ label: `${PLANO_ROTULO[p]} — R$ ${PLANO_VALOR[p] / 100}/mês`, value: p }))
})
const valorTabela = computed(() => (PLANO_VALOR[form.value.plano] ?? 0) * form.value.meses)
const podeSalvar = computed(() => !!alvoEscolhido.value && !!form.value.plano && form.value.meses >= 1 && (form.value.tipo === 'cortesia' || (form.value.valorReais ?? 0) >= 0))

function abrirRegistro(a: Linha | null) {
  erro.value = null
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
    const r = await api.post('/auth/financeiro/assinaturas', body)
    if (!r.ok) { const d = await r.json().catch(() => ({})); erro.value = d.error ?? 'Não foi possível registrar'; return }
    message.success(form.value.tipo === 'cortesia' ? 'Cortesia registrada' : 'Pagamento registrado')
    modalAberto.value = false
    await carregar()
  } catch { erro.value = 'Sem conexão — tente de novo' }
  finally { salvando.value = false }
}

function brl(c: number | null | undefined) { return ((c ?? 0) / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }) }
function formatData(iso: string | null) { return iso ? new Date(iso).toLocaleDateString('pt-BR') : '—' }
function rotuloSituacao(s: Situacao) { return { ativa: 'ativa', cortesia: 'cortesia', vencida: 'vencida', nenhuma: 'sem assinatura' }[s] }
function tipoTag(s: Situacao) { return s === 'ativa' ? 'success' : s === 'cortesia' ? 'info' : s === 'vencida' ? 'error' : 'warning' }

onMounted(() => { void carregar() })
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
</style>
