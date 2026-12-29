<template>
  <!--
    Pessoas sem conta (D42): a gestora cadastra quem produz/vende pelo grupo
    só pelo nome. Quem já foi cadastrada aparece no quadro de membros (com a
    chave Pix, "vincular conta" e excluir); aqui vive só a porta de entrada
    (o formulário) e o modal de vincular, aberto pelo quadro via abrirVincular.
  -->
  <div class="pessoas-painel" data-test="pessoas-painel">
    <template v-if="canManage">
      <n-text depth="2" class="pessoas-explica">
        Basta o nome. Depois, indique de quem é cada produto para calcular a parte de cada pessoa nas vendas.
      </n-text>
      <div class="pessoas-form">
        <n-input v-model:value="novo.nome" placeholder="Nome da pessoa" :input-props="{ 'aria-label': 'Nome da pessoa' }" maxlength="120" data-test="pessoa-nome" @keyup.enter="adicionar" />
        <n-input v-model:value="novo.pix_key" placeholder="Chave Pix (opcional)" :input-props="{ 'aria-label': 'Chave Pix (opcional)' }" maxlength="255" data-test="pessoa-pix" />
        <n-button type="primary" :loading="salvando" :disabled="novo.nome.trim().length < 2" data-test="pessoa-adicionar" @click="adicionar">
          Adicionar pessoa
        </n-button>
      </div>

      <!-- Vincular: mesma busca de usuários do "Conceder acesso". -->
      <n-modal :mask-closable="false" v-model:show="vincular.aberto" preset="card" title="Vincular conta?" style="width: 92vw; max-width: 420px;">
        <n-text depth="3" style="display: block; margin-bottom: 8px; font-size: 0.85rem;">
          Escolha a conta de <strong>{{ vincular.pessoa?.nome }}</strong>. Se a pessoa ainda não fizer parte do grupo, receberá um convite para ver a produção.
        </n-text>
        <n-auto-complete
          v-model:value="vincular.busca"
          :options="vincular.opcoes"
          :loading="vincular.buscando"
          placeholder="E-mail completo, @usuário ou nome (perfis públicos)"
          clearable
          data-test="vincular-busca"
          @update:value="onBuscaInput"
          @select="onBuscaSelect"
        />
        <template #footer>
          <div class="acoes-confirmacao">
            <n-button secondary :disabled="vincular.salvando" @click="vincular.aberto = false">Cancelar</n-button>
            <n-button type="primary" :loading="vincular.salvando" :disabled="!vincular.usuarioId" data-test="vincular-salvar" @click="confirmarVincular">Vincular</n-button>
          </div>
        </template>
      </n-modal>
    </template>
  </div>
</template>

<script setup lang="ts">
import { ref } from 'vue'
import { useMessage } from 'naive-ui'
import { api } from '../utils/api'
import { invalidarPessoas } from '../stores/GrupoPessoas'

/** O que o quadro de membros passa para abrir o "vincular". */
export interface PessoaAlvo { id: string; nome: string }

const props = defineProps<{ grupoId: string; canManage: boolean }>()
const emit = defineEmits<{ (e: 'changed'): void }>()
const message = useMessage()

const salvando = ref(false)
const novo = ref({ nome: '', pix_key: '' })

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
    emit('changed')
  } catch { message.error('Erro de conexão') }
  finally { salvando.value = false }
}

// ── Vincular conta ──
const vincular = ref<{
  aberto: boolean; pessoa: PessoaAlvo | null; busca: string;
  opcoes: { label: string; value: string; userId: string }[]; buscando: boolean; usuarioId: string | null; salvando: boolean
}>({ aberto: false, pessoa: null, busca: '', opcoes: [], buscando: false, usuarioId: null, salvando: false })
let buscaTimer: ReturnType<typeof setTimeout> | null = null

function abrirVincular(p: PessoaAlvo) {
  vincular.value = { aberto: true, pessoa: p, busca: '', opcoes: [], buscando: false, usuarioId: null, salvando: false }
}

function onBuscaInput(value: string) {
  // Escolher uma opção também dispara update:value (com o rótulo inteiro),
  // DEPOIS de @select já ter guardado o id — zerar aqui às cegas apagava a
  // escolha e deixava "Vincular" desabilitado. Só limpa quando o texto não é
  // mais uma opção listada (mesma regra do "Conceder acesso").
  const match = vincular.value.opcoes.find((o) => o.value === value)
  vincular.value.usuarioId = match?.userId ?? null
  if (buscaTimer) clearTimeout(buscaTimer)
  if (match) return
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
    emit('changed')
  } catch { message.error('Erro de conexão') }
  finally { vincular.value.salvando = false }
}

defineExpose({ abrirVincular })
</script>

<style scoped>
.pessoas-painel { display: flex; flex-direction: column; gap: 14px; margin: 6px 0 8px; }
.pessoas-explica { font-size: 0.85rem; line-height: 1.5; }
.pessoas-form { display: flex; flex-direction: column; gap: 12px; }
.pessoas-form .n-button { align-self: center; }
</style>
