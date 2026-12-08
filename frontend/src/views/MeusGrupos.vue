<template>
    <n-dialog-provider>
        <div class="container">
            <TituloSticky texto="Meus grupos" icone="grupos" />
        </div>

        <div class="container">
            <n-card class="grupos-card" size="small">
                <n-spin v-if="loading" />
                <template v-else>
                    <n-empty
                        v-if="grupos.length === 0"
                        description="Você ainda não faz parte de nenhum grupo"
                        style="margin-bottom: 16px;"
                    />
                    <n-space v-else vertical size="medium" style="margin-bottom: 16px;">
                        <n-card v-for="g in grupos" :key="g.id" size="small" :bordered="true">
                            <n-space justify="space-between" align="center" style="flex-wrap: wrap; gap: 12px;">
                                <div style="flex: 1; min-width: 200px;">
                                    <n-text strong>{{ g.nome ?? '(sem nome)' }}</n-text>
                                    <n-tag
                                        :type="g.is_creator ? 'success' : 'info'"
                                        size="small"
                                        style="margin-left: 8px;"
                                    >
                                        {{ g.is_creator ? 'Criador' : 'Membro' }}
                                    </n-tag>
                                    <br/>
                                    <n-text depth="3" style="font-size: 0.85rem;">
                                        {{ g.username_slug ? `${ENDERECO_DO_SITE}/g/${g.username_slug}` : 'Sem @ (defina nas Configurações do grupo)' }}
                                    </n-text>
                                </div>
                                <n-space size="small" align="center">
                                    <!-- Sair: revoga todas as minhas permissões no grupo.
                                         O criador não sai (o grupo ficaria sem gestor). -->
                                    <n-popconfirm
                                        v-if="!g.is_creator"
                                        positive-text="Sair"
                                        negative-text="Cancelar"
                                        @positive-click="sairDoGrupo(g)"
                                    >
                                        <template #trigger>
                                            <n-button size="small" tertiary :loading="saindoId === g.id">Sair</n-button>
                                        </template>
                                        Sair de {{ g.nome ?? 'este grupo' }}? Você perde o acesso ao que é do grupo — quem gerencia pode convidar de novo.
                                    </n-popconfirm>
                                    <n-button size="small" type="primary" @click="acessarGrupo(g)">
                                        Acessar
                                    </n-button>
                                </n-space>
                            </n-space>
                        </n-card>
                    </n-space>

                    <!-- Pending invitations — a first access grant only turns
                         into membership after the invitee accepts it here. -->
                    <template v-if="convites.length > 0">
                        <n-divider style="margin: 12px 0;">Convites</n-divider>
                        <n-space vertical size="medium" style="margin-bottom: 16px;">
                            <n-card v-for="c in convites" :key="c.grupo_id" size="small" :bordered="true">
                                <n-space vertical size="small">
                                    <div>
                                        <n-text strong>{{ c.grupo_nome ?? '(sem nome)' }}</n-text>
                                        <br/>
                                        <n-text depth="3" style="font-size: 0.85rem;">
                                            Convidado por {{ c.convidado_por ?? 'um gestor do grupo' }}
                                        </n-text>
                                    </div>
                                    <n-space size="small" style="flex-wrap: wrap;">
                                        <n-tag v-for="(p, i) in c.permissoes" :key="i" type="info" size="small">
                                            {{ rotuloGrant(p.funcionalidade, p.acesso) }}
                                        </n-tag>
                                    </n-space>
                                    <!-- Aviso ao produtor (Termos 7.4–7.8): quem entra num grupo
                                         que vende precisa saber que o dinheiro das vendas vai para
                                         o grupo e que o repasse é obrigação dele, não do app. -->
                                    <n-text v-if="c.grupo_is_vendedor" depth="3" style="font-size: 0.82rem; display: block;">
                                        Este grupo vende pela Feirinha. Nas vendas do grupo o dinheiro
                                        vai direto para a conta do grupo, e o que couber a você é
                                        repassado pelo próprio grupo, não pelo aplicativo. O app mostra
                                        o seu quinhão em Meus repasses, pede que você confirme quando o
                                        Pix chegar e avisa se o grupo passar do dia de repasse sem pagar. Ao
                                        aceitar, você declara que entendeu isso (Termos, itens 7.4 a 7.8).
                                    </n-text>
                                    <!-- D53: quem recebe GERÊNCIA do financeiro assume a obrigação de
                                         pagar no dia definido pelo grupo — e é cobrada por isso. -->
                                    <n-text v-if="c.permissoes.some((p) => p.funcionalidade === 'financeiro' && p.acesso === 'gerenciar')" depth="3" style="font-size: 0.82rem; display: block;" data-test="convite-aviso-gestora">
                                        Com <strong>Financeiro / gerenciar</strong> você passa a responder pelo repasse do grupo:
                                        registrar o pagamento a quem produziu no dia de repasse definido pelo grupo e anexar o
                                        comprovante. O aplicativo avisa você 2 dias antes, no dia, 7 dias depois e 3 dias antes do
                                        bloqueio; 15 dias depois do vencimento sem pagamento o grupo para de vender. Os avisos vão
                                        pelo sino, pelo celular e por e-mail. O "i" da tela de Repasses explica tudo.
                                    </n-text>
                                    <n-space justify="end">
                                        <n-button
                                            size="small"
                                            :disabled="conviteRespondendoId !== null"
                                            :loading="conviteRespondendoId === c.grupo_id + ':recusar'"
                                            @click="responderConvite(c.grupo_id, 'recusar')"
                                        >
                                            Recusar
                                        </n-button>
                                        <n-button
                                            size="small"
                                            type="primary"
                                            :disabled="conviteRespondendoId !== null"
                                            :loading="conviteRespondendoId === c.grupo_id + ':aceitar'"
                                            @click="responderConvite(c.grupo_id, 'aceitar')"
                                        >
                                            Aceitar
                                        </n-button>
                                    </n-space>
                                </n-space>
                            </n-card>
                        </n-space>
                    </template>

                    <n-divider style="margin: 12px 0;">Criar novo grupo</n-divider>

                    <n-button type="primary" block @click="showCreate = true">
                        Criar grupo
                    </n-button>
                </template>
            </n-card>
        </div>

        <n-modal v-model:show="showCreate" :mask-closable="false">
            <n-card style="width: 480px" title="Criar grupo" :bordered="false" size="huge" role="dialog" aria-modal="true">
                <n-space vertical size="medium">
                    <n-input
                        v-model:value="form.nome"
                        placeholder="Nome do grupo (obrigatório)"
                        :disabled="creating"
                        maxlength="255"
                        show-count
                    />
                    <!-- O @ é o endereço público do grupo (<site>/g/<@>).
                         Ninguém sabe o que é "slug" — na tela é "@". O CNPJ não
                         entra aqui: é do cadastro fiscal, nas Configurações do
                         grupo, e nenhum grupo precisa dele para existir. -->
                    <div>
                        <n-input
                            v-model:value="form.slug"
                            placeholder="@ do grupo (opcional, ex: feirinha-da-vila)"
                            :disabled="creating"
                            maxlength="100"
                            data-test="criar-grupo-arroba"
                        >
                            <template #prefix>@</template>
                        </n-input>
                        <n-text depth="3" style="font-size: 0.8rem; display: block; margin-top: 4px;">
                            O @ é o endereço do grupo na vitrine: {{ ENDERECO_DO_SITE }}/g/<strong>{{ form.slug.trim().toLowerCase() || 'seu-arroba' }}</strong>. Só letras minúsculas, números e hífen; dá para mudar depois.
                        </n-text>
                    </div>
                    <n-switch v-model:value="form.is_vendedor" :disabled="creating">
                        <template #checked>Vendedor</template>
                        <template #unchecked>Não vendedor</template>
                    </n-switch>

                    <n-space justify="end">
                        <n-button :disabled="creating" @click="cancelCreate">Cancelar</n-button>
                        <n-button
                            type="primary"
                            :loading="creating"
                            :disabled="!form.nome.trim()"
                            @click="handleCreate"
                        >
                            Criar
                        </n-button>
                    </n-space>
                </n-space>
            </n-card>
        </n-modal>
    </n-dialog-provider>
</template>

<script setup lang="ts">
import { ref, onMounted } from 'vue'
import { ENDERECO_DO_SITE } from '../utils/enderecoDoSite'
import { useBackButtonClose } from '../utils/backButtonClose'
import TituloSticky from '../components/TituloSticky.vue'
import { useRouter } from 'vue-router'
import { useMessage } from 'naive-ui'
import { api } from '../utils/api'
import { grupoContexto, setGrupoContexto } from '../stores/GrupoContexto'
import { rotuloGrant } from '../stores/GrupoPermissoes'

interface GrupoListItem {
  id: string
  nome: string | null
  username_slug: string | null
  cnpj: string | null
  is_vendedor: boolean
  is_creator: boolean
  created_at: string
}

const router  = useRouter()
const message = useMessage()

interface ConviteItem {
  grupo_id: string
  grupo_nome: string | null
  grupo_slug: string | null
  /** Grupo que vende pela feirinha: o cartão mostra o aviso de repasse. */
  grupo_is_vendedor?: boolean
  convidado_por: string | null
  granted_at: string
  permissoes: { funcionalidade: string; acesso: string }[]
}

const grupos     = ref<GrupoListItem[]>([])
const loading    = ref(true)
const showCreate = ref(false)
const creating   = ref(false)
const form       = ref({ nome: '', slug: '', is_vendedor: false })

const saindoId = ref<string | null>(null)
async function sairDoGrupo(g: GrupoListItem) {
  saindoId.value = g.id
  try {
    const res = await api.post(`/auth/grupos/${g.id}/sair`, {})
    const data = await res.json().catch(() => ({}))
    if (!res.ok) { message.error(data?.error ?? 'Não foi possível sair do grupo'); return }
    // Se eu estava agindo como esse grupo, volto a ser eu.
    if (grupoContexto.value?.id === g.id) setGrupoContexto(null)
    message.success(`Você saiu de ${g.nome ?? 'do grupo'}`)
    await loadGrupos()
  } catch { message.error('Erro de conexão') }
  finally { saindoId.value = null }
}

const convites = ref<ConviteItem[]>([])
// `${grupoId}:${acao}` while a response is in flight — drives per-button spinners.
const conviteRespondendoId = ref<string | null>(null)

async function loadConvites() {
  try {
    const res = await api.get('/auth/grupos/convites')
    if (res.ok) convites.value = await res.json()
  } catch { /* silent — the section just stays hidden */ }
}

async function responderConvite(grupoId: string, acao: 'aceitar' | 'recusar') {
  conviteRespondendoId.value = `${grupoId}:${acao}`
  try {
    const res = await api.post(`/auth/grupos/${grupoId}/convites/${acao}`, {})
    const data = await res.json().catch(() => ({}))
    if (!res.ok) { message.error(data?.error ?? 'Erro ao responder o convite'); return }
    message.success(acao === 'aceitar' ? 'Convite aceito — você agora é membro do grupo' : 'Convite recusado')
    await Promise.all([loadConvites(), loadGrupos()])
  } catch {
    message.error('Erro de conexão')
  } finally {
    conviteRespondendoId.value = null
  }
}

async function loadGrupos() {
  loading.value = true
  try {
    const res = await api.get('/auth/grupos')
    if (!res.ok) {
      message.error('Erro ao carregar grupos')
      return
    }
    grupos.value = await res.json()
  } catch {
    message.error('Erro de conexão ao carregar grupos')
  } finally {
    loading.value = false
  }
}

function cancelCreate() {
  showCreate.value = false
  form.value = { nome: '', slug: '', is_vendedor: false }
}

async function handleCreate() {
  const body: Record<string, unknown> = { nome: form.value.nome.trim() }
  if (form.value.slug.trim())  body.slug  = form.value.slug.trim().toLowerCase()
  if (form.value.is_vendedor)  body.is_vendedor = true

  creating.value = true
  try {
    const res = await api.post('/auth/grupos', body)
    const data = await res.json().catch(() => ({}))
    if (!res.ok) {
      message.error(data?.error ?? data?.details?.[0] ?? 'Erro ao criar grupo')
      return
    }
    message.success('Grupo criado!')
    cancelCreate()
    // Grupo recém-criado: entra nele direto, como o "Acessar" da lista faz.
    setGrupoContexto({ id: data.grupo.id, nome: form.value.nome.trim() || 'Grupo' })
    window.location.href = router.resolve({
      name: 'atualizar-grupo',
      params: { grupoId: data.grupo.id },
    }).href
  } catch {
    message.error('Erro de conexão')
  } finally {
    creating.value = false
  }
}

/**
 * Entra NO grupo: troca a lente para ele e abre as configurações dele já
 * nesse contexto. Recarrega a página inteira em vez de fazer router.push —
 * mesmo motivo do seletor de contexto no TopMenu: toda view remonta buscando
 * pela nova lente e o tema troca de uma vez, sem estado meio-trocado.
 */
function acessarGrupo(g: GrupoListItem) {
  setGrupoContexto({ id: g.id, nome: g.nome ?? 'Grupo' })
  window.location.href = router.resolve({
    name: 'atualizar-grupo',
    params: { grupoId: g.id },
  }).href
}

onMounted(() => { loadGrupos(); loadConvites() })

// Phone/browser Back closes these modals instead of navigating away.
useBackButtonClose(showCreate)
</script>

<style scoped lang="sass">
$tablet: 640px
$desktop: 900px

h1
    color: white
    text-align: center
    font-weight: bold
    font-size: 1.3rem
    // 28px clearance to the icons row above — same effective gap
    // AtualizarPlanta achieves via `padding: 20px` on its root + the
    // h1's 0.5rem margin. Doing it all on margin-top here (vs adding a
    // wrapper div) keeps the existing flat template unchanged.
    margin-top: 1.75rem
    // Tighten the gap below the heading (browser default ≈ 0.67em → 1/3).
    margin-bottom: 0.22rem

.container
    display: flex
    justify-content: center

.grupos-card
    width: 100%
    max-width: 600px

@media (max-width: $tablet)
    .container
        width: 100vw
        margin-bottom: 1rem

@media (min-width: $tablet)
    .container
        width: 90vw
        margin: auto
        margin-bottom: 3rem

@media (min-width: $desktop)
    .container
        width: 50vw
        margin: auto
        margin-bottom: 3rem
</style>
