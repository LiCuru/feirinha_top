<template>
  <!--
    Conhecer quem vende antes de aprovar (D102, 2026-11-25) — bloco dos cartões
    de Vendedores e de Grupos do /moderacao.

    A moderação registra a conversa por WhatsApp, a chamada de vídeo ou a
    visita que fez com a pessoa ou o grupo. Mostra quem ainda não foi
    contatada e guarda a prova de que houve cuidado. Só a moderação vê estes
    registros. Desde a D132 (2026-12-13) a aprovação da PESSOA exige ao menos
    um registro; a do grupo, não.

    O histórico de conversas fica sempre à vista: ao montar, busca no servidor
    todos os registros já feitos, inclusive os tirados (riscados, com quem
    tirou e quando), e mostra a anotação inteira de cada um.
  -->
  <div class="contatos" data-test="contatos">
    <div class="contatos-topo">
      <span class="contatos-titulo">Conhecer quem vende</span>
      <n-tag size="tiny" :type="tem('conversa') || tem('video') ? 'success' : 'warning'" data-test="contatos-conversa">
        {{ tem('conversa') || tem('video') ? 'conversa feita' : 'sem conversa' }}
      </n-tag>
      <n-tag size="tiny" :type="tem('visita') ? 'success' : 'default'" data-test="contatos-visita">
        {{ tem('visita') ? 'visita feita' : 'sem visita' }}
      </n-tag>
    </div>

    <!-- Histórico de conversas, sempre à vista (2026-12-13): todos os
         registros, com a anotação inteira. O que foi tirado aparece riscado,
         com quem tirou e quando. Enquanto o servidor não responde (ou se a
         busca falhar) mostra os registros que vieram com o card. -->
    <div class="contato-historico" data-test="contato-historico">
      <div class="contato-historico-titulo">Histórico de conversas</div>
      <p v-if="itens.length === 0" class="sub" data-test="contato-historico-vazio">Nenhuma conversa registrada ainda.</p>
      <div v-for="h in itens" :key="h.id" class="contato" :class="{ tirado: !!h.removido_em }" data-test="contato-item">
        <div class="contato-texto">
          <div class="contato-historico-linha"><strong>{{ ROTULO[h.tipo] }}</strong> em {{ dia(h.feito_em) }}</div>
          <div class="sub">registrado por {{ h.registrado_por_nome ?? '—' }} em {{ diaHora(h.created_at) }}</div>
          <div v-if="h.nota" class="contato-nota" data-test="contato-nota-texto">{{ h.nota }}</div>
          <div v-else class="sub">(sem anotação)</div>
          <div v-if="h.removido_em" class="sub contato-tirado" data-test="contato-historico-tirado">tirado por {{ h.removido_por_nome ?? '—' }} em {{ diaHora(h.removido_em) }}</div>
        </div>
        <ConfirmarAntes titulo="Tirar este registro?" v-if="!h.removido_em" positive-text="Tirar" :positive-button-props="{ type: 'error', ghost: true }" :negative-button-props="{ type: 'info', ghost: true }" negative-text="Voltar" @positive-click="remover(h.id)">
          <template #trigger>
            <n-button type="error" ghost size="small" :loading="removendo === h.id" data-test="contato-remover">tirar</n-button>
          </template>
          Tirar este registro? Use só se foi lançado por engano.
        </ConfirmarAntes>
      </div>
    </div>

    <n-button type="info" ghost size="small" v-if="!aberto" class="contato-abrir" data-test="contato-abrir" @click="abrir">Registrar conversa ou visita</n-button>
    <div v-else class="contato-form" data-test="contato-form">
      <n-radio-group v-model:value="tipo" :name="campoId" :disabled="salvando" size="small">
        <n-radio value="conversa" data-test="contato-tipo-conversa">Conversa por WhatsApp</n-radio>
        <n-radio value="video" data-test="contato-tipo-video">Chamada de vídeo</n-radio>
        <n-radio value="visita" data-test="contato-tipo-visita">Visita</n-radio>
      </n-radio-group>
      <!-- Data digitada, sempre dia/mês/ano: o campo de data do navegador
           mostrava mês/dia/ano em alguns celulares. -->
      <label class="sub contato-data-rotulo" :for="campoId">Quando aconteceu (dia/mês/ano)</label>
      <input :id="campoId" :disabled="salvando" :value="dataTexto" class="contato-data" type="text" inputmode="numeric" maxlength="10" placeholder="dd/mm/aaaa" autocomplete="off" data-test="contato-data" @input="onData" />
      <span v-if="erroData" class="contato-erro" data-test="contato-data-erro">{{ erroData }}</span>
      <n-input
        v-model:value="nota"
        :disabled="salvando"
        type="textarea"
        :rows="2"
        :maxlength="1000"
        show-count
        placeholder="Anotação (obrigatória): o que foi conversado, o que viu, com quem falou. Só a moderação lê."
        data-test="contato-nota"
      />
      <span v-if="!nota.trim()" class="sub contato-data-rotulo" data-test="contato-nota-falta">Escreva a anotação para poder salvar.</span>
      <div class="contato-botoes">
        <n-button type="info" ghost size="large" :disabled="salvando" data-test="contato-cancelar" @click="aberto = false">Cancelar</n-button>
        <n-button type="info" ghost size="large" :loading="salvando" :disabled="!feitoEm || !nota.trim()" data-test="contato-salvar" @click="salvar">Salvar</n-button>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import ConfirmarAntes from './ConfirmarAntes.vue'
import { ref, computed, onMounted, watch, useId } from 'vue'
import { useMessage } from 'naive-ui'
import { api } from '../utils/api'

type Tipo = 'conversa' | 'video' | 'visita'
export interface ContatoVendedor {
  id: string
  tipo: Tipo
  /** AAAA-MM-DD */
  feito_em: string
  nota: string | null
  registrado_por_nome: string | null
  created_at: string
}

const props = defineProps<{
  alvoTipo: 'usuario' | 'grupo'
  alvoId: string
  contatos: ContatoVendedor[]
}>()
const emit = defineEmits<{ (e: 'mudou'): void }>()

/** Linha do histórico completo (inclui o que foi tirado). */
interface ContatoHistorico extends ContatoVendedor { removido_em: string | null; removido_por_nome: string | null }

const ROTULO: Record<Tipo, string> = { conversa: 'Conversa por WhatsApp', video: 'Chamada de vídeo', visita: 'Visita' }

const message = useMessage()
const campoId = useId()
const aberto = ref(false)
const tipo = ref<Tipo>('conversa')
/** AAAA-MM-DD válido e não futuro; '' enquanto a data digitada não fecha. */
const feitoEm = ref('')
/** O que a pessoa vê e digita: DD/MM/AAAA. */
const dataTexto = ref('')
const erroData = ref<string | null>(null)
/** Histórico completo vindo do servidor; null enquanto não chegou (ou se falhou). */
const historico = ref<ContatoHistorico[] | null>(null)
/** O que a lista mostra: o histórico completo ou, sem ele, os registros do card. */
const itens = computed<ContatoHistorico[]>(() => historico.value ?? props.contatos.map((c) => ({ ...c, removido_em: null, removido_por_nome: null })))
const nota = ref('')
const salvando = ref(false)
const removendo = ref<string | null>(null)

const tem = (t: Tipo) => props.contatos.some((c) => c.tipo === t)

/** Hoje no relógio do aparelho, AAAA-MM-DD. */
function hoje(): string {
  const d = new Date()
  const p = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`
}
/** AAAA-MM-DD → DD/MM/AAAA, sem passar por Date (não escorrega de fuso). */
function dia(iso: string): string {
  const [a, m, d] = iso.split('-')
  return `${d}/${m}/${a}`
}

/** Carimbo do servidor → DD/MM/AAAA HH:MM no relógio do aparelho. */
function diaHora(iso: string): string {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return '—'
  const p = (n: number) => String(n).padStart(2, '0')
  return `${p(d.getDate())}/${p(d.getMonth() + 1)}/${d.getFullYear()} ${p(d.getHours())}:${p(d.getMinutes())}`
}

/** Digitação da data: só números, com as barras postas sozinhas. */
function onData(e: Event) {
  const el = e.target as HTMLInputElement
  const d = el.value.replace(/\D/g, '').slice(0, 8)
  const texto = [d.slice(0, 2), d.slice(2, 4), d.slice(4, 8)].filter(Boolean).join('/')
  dataTexto.value = texto
  el.value = texto
  feitoEm.value = ''
  erroData.value = null
  if (d.length < 8) return
  const iso = `${d.slice(4, 8)}-${d.slice(2, 4)}-${d.slice(0, 2)}`
  const data = new Date(`${iso}T00:00:00.000Z`)
  if (Number.isNaN(data.getTime()) || data.toISOString().slice(0, 10) !== iso) { erroData.value = 'Essa data não existe'; return }
  if (iso > hoje()) { erroData.value = 'A data não pode ser no futuro'; return }
  feitoEm.value = iso
}

let buscaHistorico = 0
async function carregarHistorico() {
  const minha = ++buscaHistorico
  try {
    const r = await api.get(`/auth/moderacao/vendedor-contatos?${props.alvoTipo === 'usuario' ? 'usuario_id' : 'grupo_id'}=${encodeURIComponent(props.alvoId)}`)
    const body = r.ok ? await r.json().catch(() => null) : null
    // Falhou: fica com os registros do card, sem aviso (o essencial está na tela).
    if (minha === buscaHistorico && Array.isArray(body)) historico.value = body
  } catch { /* idem */ }
}
onMounted(carregarHistorico)
// A fila recarregou (registro novo ou tirado, aqui ou em outro card da mesma pessoa).
watch(() => [props.alvoId, props.contatos], () => { void carregarHistorico() })

function abrir() {
  tipo.value = 'conversa'
  feitoEm.value = hoje()
  dataTexto.value = dia(feitoEm.value)
  erroData.value = null
  nota.value = ''
  aberto.value = true
}

async function salvar() {
  if (!feitoEm.value || !nota.value.trim() || salvando.value) return
  salvando.value = true
  try {
    const r = await api.post('/auth/moderacao/vendedor-contatos', {
      [props.alvoTipo === 'usuario' ? 'usuario_id' : 'grupo_id']: props.alvoId,
      tipo: tipo.value,
      feito_em: feitoEm.value,
      nota: nota.value.trim() || null,
    })
    const body = await r.json().catch(() => ({}))
    if (!r.ok) { message.error(body?.error ?? 'Não foi possível registrar'); return }
    message.success(tipo.value === 'visita' ? 'Visita registrada' : tipo.value === 'video' ? 'Chamada registrada' : 'Conversa registrada')
    aberto.value = false
    void carregarHistorico()
    emit('mudou')
  } catch { message.error('Erro de conexão') }
  finally { salvando.value = false }
}

async function remover(id: string) {
  removendo.value = id
  try {
    const r = await api.delete(`/auth/moderacao/vendedor-contatos/${id}`)
    const body = await r.json().catch(() => ({}))
    if (!r.ok) { message.error(body?.error ?? 'Não foi possível tirar o registro'); return }
    message.success('Registro retirado')
    void carregarHistorico()
    emit('mudou')
  } catch { message.error('Erro de conexão') }
  finally { removendo.value = null }
}
</script>

<style scoped lang="sass">
.contatos
  margin: 35px 0
  padding: 8px
  border: 1px dashed rgba(128, 128, 128, 0.35)
  border-radius: 8px
  display: flex
  flex-direction: column
  gap: 6px

.contatos-topo
  display: flex
  align-items: center
  gap: 6px
  flex-wrap: wrap

.contatos-titulo
  color: #89e6af
  font-family: "IBM Plex Mono", monospace
  font-weight: 700
  font-size: 0.85rem

.contato
  display: flex
  justify-content: space-between
  align-items: flex-start
  gap: 8px
  font-size: 0.85rem

.contato-texto
  min-width: 0
  overflow-wrap: anywhere

.contato-nota
  opacity: 0.85
  white-space: pre-wrap

.sub
  font-size: 0.8rem
  opacity: 0.75

.contato-form
  display: flex
  flex-direction: column
  gap: 10px
  :deep(.n-radio-group)
    display: grid
    gap: 10px

.contato-data-rotulo
  text-align: center

.contato-erro
  text-align: center
  font-size: 0.8rem
  color: #e88080

// Só a largura do texto, no meio (antes esticava a linha inteira).
.contato-abrir
  width: max-content
  max-width: 100%
  align-self: center

.contato-historico
  display: flex
  flex-direction: column
  gap: 8px

.contato-historico-titulo
  font-size: 0.8rem
  font-weight: 700
  opacity: 0.8

.contato.tirado .contato-historico-linha,
.contato.tirado .contato-nota
  text-decoration: line-through
  opacity: 0.6

.contato-tirado
  color: #e88080

.contato-data
  align-self: center
  width: 11em
  text-align: center
  padding: 8px 8px
  border-radius: 6px
  border: 1px solid rgba(128, 128, 128, 0.5)
  background: transparent
  color: inherit
  font: inherit
  color-scheme: light dark

.contato-botoes
  display: flex
  justify-content: space-around
  gap: 8px
  margin-top: 4px
</style>
