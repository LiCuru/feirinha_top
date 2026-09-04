<template>
  <!--
    Pessoas sem conta (D42): a gestora cadastra quem produz/vende pelo grupo
    só pelo nome. Membros com conta aparecem no quadro de membros normal; aqui
    vivem as pessoas que ainda não têm conta, e a porta para vincular uma.
  -->
  <div class="pessoas-painel" data-test="pessoas-painel">
    <n-text depth="3" class="pessoas-explica">
      Quem produz ou vende pelo grupo e ainda não tem conta no app. Você cadastra pelo nome,
      marca "de quem é" cada planta, produto ou anúncio, e o quinhão da venda vai para a pessoa certa.
      Ninguém precisa criar conta para isso.
    </n-text>

    <n-spin v-if="carregando" size="small" />
    <template v-else>
      <n-empty v-if="semConta.length === 0" description="Nenhuma pessoa sem conta" size="small" />
      <n-space v-else vertical size="small">
        <div v-for="p in semConta" :key="p.id" class="pessoa-linha" data-test="pessoa-sem-conta">
          <n-avatar round :size="28" class="pessoa-avatar">{{ iniciais(p.nome) }}</n-avatar>
          <div class="pessoa-textos">
            <span class="pessoa-nome">{{ p.nome }}</span>
            <span v-if="p.pix_key" class="pessoa-pix">Pix: {{ p.pix_key }}</span>
          </div>
          <n-tag size="small" type="warning">Sem conta</n-tag>
          <template v-if="canManage">
            <n-button text size="small" title="Vincular a uma conta" data-test="pessoa-vincular" @click="abrirVincular(p)">vincular conta</n-button>
            <n-popconfirm @positive-click="remover(p)">
              <template #trigger>
                <n-button text size="small" type="error" title="Remover pessoa" data-test="pessoa-remover">remover</n-button>
              </template>
              Remover {{ p.nome }} do grupo? Plantas, produtos e anúncios dela ficam "do grupo".
            </n-popconfirm>
          </template>
        </div>
      </n-space>
    </template>

    <template v-if="canManage">
      <div class="pessoas-form">
        <n-input v-model:value="novo.nome" placeholder="Nome da pessoa (ex.: Dona Cida)" maxlength="120" size="small" data-test="pessoa-nome" @keyup.enter="adicionar" />
        <n-input v-model:value="novo.pix_key" placeholder="Chave Pix (opcional, para o repasse)" maxlength="255" size="small" data-test="pessoa-pix" />
        <n-button size="small" type="primary" :loading="salvando" :disabled="novo.nome.trim().length < 2" data-test="pessoa-adicionar" @click="adicionar">
          + pessoa sem conta
        </n-button>
      </div>

      <!-- Vincular: mesma busca de usuários do "Conceder acesso". -->
      <n-modal v-model:show="vincular.aberto" preset="card" :title="`Vincular ${vincular.pessoa?.nome ?? ''} a uma conta`" style="width: 92vw; max-width: 420px;">
        <n-text depth="3" style="display: block; margin-bottom: 8px; font-size: 0.85rem;">
          A conta passa a ser essa pessoa no grupo. Se ainda não for membro, ela recebe um convite para ver a produção.
        </n-text>
        <n-auto-complete
          v-model:value="vincular.busca"
          :options="vincular.opcoes"
          :loading="vincular.buscando"
          placeholder="Buscar por nome ou e-mail"
          clearable
          data-test="vincular-busca"
          @update:value="onBuscaInput"
          @select="onBuscaSelect"
        />
        <n-space justify="end" style="margin-top: 12px;">
          <n-button :disabled="vincular.salvando" @click="vincular.aberto = false">Cancelar</n-button>
          <n-button type="primary" :loading="vincular.salvando" :disabled="!vincular.usuarioId" data-test="vincular-salvar" @click="confirmarVincular">Vincular</n-button>
        </n-space>
      </n-modal>
    </template>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, onMounted, watch } from 'vue'
import { useMessage } from 'naive-ui'
import { api } from '../utils/api'
import { invalidarPessoas, type PessoaDoGrupo } from '../stores/GrupoPessoas'

const props = defineProps<{ grupoId: string; canManage: boolean }>()
const emit = defineEmits<{ (e: 'changed'): void }>()
const message = useMessage()

const pessoas = ref<PessoaDoGrupo[]>([])
const carregando = ref(true)
const salvando = ref(false)
const novo = ref({ nome: '', pix_key: '' })
const semConta = computed(() => pessoas.value.filter((p) => p.sem_conta))

async function carregar() {
  carregando.value = true
  try {
    const res = await api.get(`/auth/grupos/${props.grupoId}/pessoas`)
    pessoas.value = res.ok ? await res.json() : []
  } catch { pessoas.value = [] }
  finally { carregando.value = false }
}

function iniciais(nome: string): string {
  const partes = nome.trim().split(/\s+/).filter(Boolean)
  return ((partes[0]?.[0] ?? '') + (partes[1]?.[0] ?? '')).toUpperCase() || '?'
}

async function adicionar() {
  const nome = novo.value.nome.trim()
  if (nome.length < 2) return
  salvando.value = true
  try {
    const body: Record<string, unknown> = { nome }
    if (novo.value.pix_key.trim()) body.pix_key = novo.value.pix_key.trim()
    const res = await api.post(`/auth/grupos/${props.grupoId}/pessoas`, body)
    const data = await res.json().catch(() => ({}))
    if (!res.ok) { message.error(data?.error ?? 'Não foi possível adicionar'); return }
    novo.value = { nome: '', pix_key: '' }
    message.success(`${nome} adicionada ao grupo`)
    invalidarPessoas()
    await carregar()
    emit('changed')
  } catch { message.error('Erro de conexão') }
  finally { salvando.value = false }
}

async function remover(p: PessoaDoGrupo) {
  try {
    const res = await api.delete(`/auth/grupos/${props.grupoId}/pessoas/${p.id}`)
    const data = await res.json().catch(() => ({}))
    if (!res.ok) { message.error(data?.error ?? 'Não foi possível remover'); return }
    invalidarPessoas()
    await carregar()
    emit('changed')
  } catch { message.error('Erro de conexão') }
}

// ── Vincular conta ──
const vincular = ref<{
  aberto: boolean; pessoa: PessoaDoGrupo | null; busca: string;
  opcoes: { label: string; value: string; userId: string }[]; buscando: boolean; usuarioId: string | null; salvando: boolean
}>({ aberto: false, pessoa: null, busca: '', opcoes: [], buscando: false, usuarioId: null, salvando: false })
let buscaTimer: ReturnType<typeof setTimeout> | null = null

function abrirVincular(p: PessoaDoGrupo) {
  vincular.value = { aberto: true, pessoa: p, busca: '', opcoes: [], buscando: false, usuarioId: null, salvando: false }
}

function onBuscaInput(value: string) {
  vincular.value.usuarioId = null
  if (buscaTimer) clearTimeout(buscaTimer)
  const q = (value ?? '').trim()
  if (q.length < 2) { vincular.value.opcoes = []; return }
  buscaTimer = setTimeout(async () => {
    vincular.value.buscando = true
    try {
      const res = await api.get(`/auth/grupos/${props.grupoId}/members/search?q=${encodeURIComponent(q)}`)
      const rows: { id: string; email: string; nome: string | null }[] = res.ok ? await res.json() : []
      vincular.value.opcoes = rows.map((u) => {
        const label = `${u.nome ?? '(sem nome)'} (${u.email})`
        return { label, value: label, userId: u.id }
      })
    } catch { vincular.value.opcoes = [] }
    finally { vincular.value.buscando = false }
  }, 300)
}

function onBuscaSelect(value: string) {
  const opt = vincular.value.opcoes.find((o) => o.value === value)
  vincular.value.usuarioId = opt?.userId ?? null
}

async function confirmarVincular() {
  const p = vincular.value.pessoa
  const uid = vincular.value.usuarioId
  if (!p || !uid) return
  vincular.value.salvando = true
  try {
    const res = await api.post(`/auth/grupos/${props.grupoId}/pessoas/${p.id}/vincular`, { usuario_id: uid })
    const data = await res.json().catch(() => ({}))
    if (!res.ok) { message.error(data?.error ?? 'Não foi possível vincular'); return }
    message.success('Conta vinculada')
    vincular.value.aberto = false
    invalidarPessoas()
    await carregar()
    emit('changed')
  } catch { message.error('Erro de conexão') }
  finally { vincular.value.salvando = false }
}

onMounted(carregar)
watch(() => props.grupoId, carregar)
defineExpose({ carregar })
</script>

<style scoped>
.pessoas-painel { display: flex; flex-direction: column; gap: 10px; margin-bottom: 16px; }
.pessoas-explica { font-size: 0.85rem; line-height: 1.4; }
.pessoa-linha { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
.pessoa-avatar { flex-shrink: 0; }
.pessoa-textos { display: flex; flex-direction: column; min-width: 0; flex: 1; }
.pessoa-nome { font-weight: 600; }
.pessoa-pix { font-size: 0.8rem; opacity: 0.75; }
.pessoas-form { display: flex; flex-direction: column; gap: 6px; }
</style>
