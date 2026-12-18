<template>
  <!--
    Teste fechado (D100, 2026-11-25) — aba "Convites" do /moderacao.

    Com MODO_TESTE_FECHADO=true no servidor, só pede autorização para vender
    quem está nesta lista: a pessoa pelo e-mail da conta (pode ser convidada
    antes de criar a conta), o grupo pelo endereço dele (/g/...). O convite só
    abre a porta do pedido — a aprovação continua nas abas Vendedores e Grupos.
  -->
  <div class="convites-teste">
    <n-spin v-if="loading" />
    <template v-else>
      <n-alert v-if="ativo" type="info" :show-icon="false" data-test="convites-modo-ligado">
        <strong>Teste fechado ligado.</strong> Só quem está nesta lista consegue
        pedir autorização para vender. Comprar e criar grupo continuam abertos.
      </n-alert>
      <n-alert v-else type="warning" :show-icon="false" data-test="convites-modo-desligado">
        <strong>Teste fechado desligado.</strong> Qualquer pessoa pode pedir
        autorização para vender; esta lista só passa a valer quando o modo for
        ligado no servidor (MODO_TESTE_FECHADO=true).
      </n-alert>

      <n-card size="small" class="convite-form" title="Convidar uma pessoa">
        <p class="sub">O e-mail da conta dela na Feirinha (ou o que ela vai usar para criar a conta).</p>
        <div class="linha">
          <n-input v-model:value="email" placeholder="email@exemplo.com" :input-props="{ type: 'email', autocomplete: 'off' }" :disabled="salvando === 'pessoa'" data-test="convite-email" @keyup.enter="convidar('pessoa')" />
          <n-button type="info" ghost size="small" :loading="salvando === 'pessoa'" :disabled="!email.trim()" data-test="convite-pessoa-salvar" @click="convidar('pessoa')">Convidar</n-button>
        </div>
      </n-card>

      <n-card size="small" class="convite-form" title="Convidar um grupo">
        <p class="sub">O endereço do grupo: o que vem depois de <code>/g/</code> na página dele (pode colar o link inteiro). O grupo precisa já existir.</p>
        <div class="linha">
          <n-input v-model:value="grupo" placeholder="feirinha-da-esquina" :disabled="salvando === 'grupo'" data-test="convite-grupo" @keyup.enter="convidar('grupo')" />
          <n-button type="info" ghost size="small" :loading="salvando === 'grupo'" :disabled="!grupo.trim()" data-test="convite-grupo-salvar" @click="convidar('grupo')">Convidar</n-button>
        </div>
        <p class="sub">Quem anuncia pelo grupo também precisa do próprio convite de pessoa.</p>
      </n-card>

      <div class="lista-titulo">Convidados ({{ convites.length }})</div>
      <n-empty v-if="convites.length === 0" description="Ninguém convidado ainda" />
      <div v-else class="lista">
        <n-card v-for="c in convites" :key="c.id" size="small" data-test="convite-item">
          <div class="item">
            <div class="item-texto">
              <template v-if="c.tipo === 'pessoa'">
                <div class="item-nome">{{ c.email }}</div>
                <div class="sub">
                  Pessoa{{ c.pessoa_nome ? ` — ${c.pessoa_nome}` : '' }} ·
                  {{ c.tem_conta ? 'já tem conta' : 'ainda não criou a conta' }}
                </div>
              </template>
              <template v-else>
                <div class="item-nome">{{ c.grupo?.nome ?? 'Grupo' }}</div>
                <div class="sub">Grupo{{ c.grupo?.username_slug ? ` · /g/${c.grupo.username_slug}` : '' }}</div>
              </template>
              <div class="sub">
                Convidado em {{ data(c.created_at) }}{{ c.convidado_por_nome ? ` por ${c.convidado_por_nome}` : '' }}
              </div>
            </div>
            <n-popconfirm positive-text="Tirar" :positive-button-props="{ type: 'error', ghost: true }" :negative-button-props="{ type: 'info', ghost: true }" negative-text="Voltar" @positive-click="remover(c.id)">
              <template #trigger>
                <n-button type="error" ghost size="small" :loading="removendo === c.id" data-test="convite-remover">Tirar convite</n-button>
              </template>
              Tirar o convite fecha a porta para um pedido novo. Quem já foi
              aprovado continua aprovado — para isso use "revogar" na fila.
              Se a pessoa ainda não criou a conta, o e-mail dela é apagado.
            </n-popconfirm>
          </div>
        </n-card>
      </div>

      <template v-if="retirados.length > 0">
        <div class="lista-titulo">Convites retirados ({{ retirados.length }})</div>
        <p class="sub">
          Histórico: estes convites não valem mais. Para reabrir a porta,
          convide de novo. O convite de quem não chegou a criar a conta não
          aparece aqui, porque o e-mail é apagado ao tirar.
        </p>
        <div class="lista">
          <n-card v-for="c in retirados" :key="c.id" size="small" class="retirado" data-test="convite-retirado">
            <div class="item-texto">
              <template v-if="c.tipo === 'pessoa'">
                <div class="item-nome">{{ c.email }}</div>
                <div class="sub">Pessoa{{ c.pessoa_nome ? ` — ${c.pessoa_nome}` : '' }}</div>
              </template>
              <template v-else>
                <div class="item-nome">{{ c.grupo?.nome ?? 'Grupo' }}</div>
                <div class="sub">Grupo{{ c.grupo?.username_slug ? ` · /g/${c.grupo.username_slug}` : '' }}</div>
              </template>
              <div class="sub">
                Convidado em {{ data(c.created_at) }}{{ c.convidado_por_nome ? ` por ${c.convidado_por_nome}` : '' }}
              </div>
              <div class="sub">
                Retirado em {{ c.removido_em ? data(c.removido_em) : '—' }}{{ c.removido_por_nome ? ` por ${c.removido_por_nome}` : '' }}
              </div>
            </div>
          </n-card>
        </div>
      </template>
    </template>
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted } from 'vue'
import { useMessage } from 'naive-ui'
import { api } from '../utils/api'

interface Convite {
  id: string
  tipo: 'pessoa' | 'grupo'
  email: string | null
  tem_conta: boolean | null
  pessoa_nome: string | null
  grupo: { id: string; nome: string | null; username_slug: string | null } | null
  convidado_por_nome: string | null
  created_at: string
  removido_em?: string | null
  removido_por_nome?: string | null
}

const message = useMessage()
const loading = ref(true)
const ativo = ref(false)
const convites = ref<Convite[]>([])
const retirados = ref<Convite[]>([])
const email = ref('')
const grupo = ref('')
const salvando = ref<'pessoa' | 'grupo' | null>(null)
const removendo = ref<string | null>(null)

function data(iso: string): string {
  return new Date(iso).toLocaleDateString('pt-BR')
}

async function carregar(silencioso = false) {
  if (!silencioso) loading.value = true
  try {
    const r = await api.get('/auth/moderacao/teste-fechado')
    if (r.ok) {
      const d = await r.json()
      ativo.value = d?.ativo === true
      convites.value = Array.isArray(d?.convites) ? d.convites : []
      retirados.value = Array.isArray(d?.retirados) ? d.retirados : []
    } else message.error('Falha ao carregar os convites')
  } catch { message.error('Erro de conexão') }
  finally { loading.value = false }
}

async function convidar(tipo: 'pessoa' | 'grupo') {
  const valor = (tipo === 'pessoa' ? email.value : grupo.value).trim()
  if (!valor || salvando.value) return
  salvando.value = tipo
  try {
    const r = await api.post('/auth/moderacao/teste-fechado/convites', tipo === 'pessoa' ? { tipo, email: valor } : { tipo, grupo: valor })
    const body = await r.json().catch(() => ({}))
    if (!r.ok) { message.error(body?.error ?? 'Não foi possível convidar'); return }
    message.success(tipo === 'pessoa' ? 'Pessoa convidada' : 'Grupo convidado')
    if (tipo === 'pessoa') email.value = ''
    else grupo.value = ''
    await carregar(true)
  } catch { message.error('Erro de conexão') }
  finally { salvando.value = null }
}

async function remover(id: string) {
  removendo.value = id
  try {
    const r = await api.delete(`/auth/moderacao/teste-fechado/convites/${id}`)
    const body = await r.json().catch(() => ({}))
    if (!r.ok) { message.error(body?.error ?? 'Não foi possível tirar o convite'); return }
    message.success('Convite retirado')
    await carregar(true)
  } catch { message.error('Erro de conexão') }
  finally { removendo.value = null }
}

onMounted(() => carregar())
</script>

<style scoped lang="sass">
.convites-teste
  display: flex
  flex-direction: column
  gap: 10px
  width: 100%

.linha
  display: flex
  gap: 8px
  align-items: center
  flex-wrap: wrap
  > .n-input
    flex: 1 1 200px
    min-width: 0

.sub
  font-size: 0.82rem
  opacity: 0.75
  margin: 4px 0

.lista-titulo
  font-weight: 700
  margin-top: 6px

.lista
  display: flex
  flex-direction: column
  gap: 8px

.item
  display: flex
  justify-content: space-between
  align-items: center
  gap: 10px
  flex-wrap: wrap

.item-texto
  min-width: 0
  flex: 1 1 200px

.retirado
  opacity: 0.8

.item-nome
  font-weight: 600
  overflow-wrap: anywhere
</style>
