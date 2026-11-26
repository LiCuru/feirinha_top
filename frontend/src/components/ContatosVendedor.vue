<template>
  <!--
    Conhecer quem vende antes de aprovar (D102, 2026-11-25) — bloco dos cartões
    de Vendedores e de Grupos do /moderacao.

    A moderação registra a conversa por WhatsApp, a chamada de vídeo ou a
    visita que fez com a pessoa ou o grupo. Não trava a aprovação: mostra quem
    ainda não foi contatada e guarda a prova de que houve cuidado. Só a
    moderação vê estes registros.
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

    <div v-for="c in contatos" :key="c.id" class="contato" data-test="contato-item">
      <div class="contato-texto">
        <strong>{{ ROTULO[c.tipo] }}</strong> em {{ dia(c.feito_em) }}
        <span class="sub"> · registrado por {{ c.registrado_por_nome ?? '—' }}</span>
        <div v-if="c.nota" class="contato-nota">{{ c.nota }}</div>
      </div>
      <n-popconfirm positive-text="Tirar" negative-text="Voltar" @positive-click="remover(c.id)">
        <template #trigger>
          <n-button size="tiny" quaternary type="error" :loading="removendo === c.id" data-test="contato-remover">tirar</n-button>
        </template>
        Tirar este registro? Use só se foi lançado por engano.
      </n-popconfirm>
    </div>

    <n-button v-if="!aberto" size="small" type="info" ghost data-test="contato-abrir" @click="abrir">Registrar conversa ou visita</n-button>
    <div v-else class="contato-form" data-test="contato-form">
      <n-radio-group v-model:value="tipo" name="contato-tipo" size="small">
        <n-radio value="conversa" data-test="contato-tipo-conversa">Conversa por WhatsApp</n-radio>
        <n-radio value="video" data-test="contato-tipo-video">Chamada de vídeo</n-radio>
        <n-radio value="visita" data-test="contato-tipo-visita">Visita</n-radio>
      </n-radio-group>
      <label class="sub" for="contato-data">Quando aconteceu</label>
      <input id="contato-data" v-model="feitoEm" class="contato-data" type="date" :max="hoje()" data-test="contato-data" />
      <n-input
        v-model:value="nota"
        type="textarea"
        :rows="2"
        :maxlength="1000"
        show-count
        placeholder="Anotação (opcional): o que viu, com quem falou. Só a moderação lê."
        data-test="contato-nota"
      />
      <div class="contato-botoes">
        <n-button size="small" :disabled="salvando" @click="aberto = false">Cancelar</n-button>
        <n-button size="small" type="primary" :loading="salvando" :disabled="!feitoEm" data-test="contato-salvar" @click="salvar">Salvar</n-button>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref } from 'vue'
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

const ROTULO: Record<Tipo, string> = { conversa: 'Conversa por WhatsApp', video: 'Chamada de vídeo', visita: 'Visita' }

const message = useMessage()
const aberto = ref(false)
const tipo = ref<Tipo>('conversa')
const feitoEm = ref('')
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

function abrir() {
  tipo.value = 'conversa'
  feitoEm.value = hoje()
  nota.value = ''
  aberto.value = true
}

async function salvar() {
  if (!feitoEm.value || salvando.value) return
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
    message.success('Registrado')
    aberto.value = false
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
    emit('mudou')
  } catch { message.error('Erro de conexão') }
  finally { removendo.value = null }
}
</script>

<style scoped lang="sass">
.contatos
  margin: 10px 0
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
  gap: 6px

.contato-data
  align-self: flex-start
  padding: 6px 8px
  border-radius: 6px
  border: 1px solid rgba(128, 128, 128, 0.5)
  background: transparent
  color: inherit
  font: inherit
  color-scheme: light dark

.contato-botoes
  display: flex
  justify-content: flex-end
  gap: 8px
</style>
