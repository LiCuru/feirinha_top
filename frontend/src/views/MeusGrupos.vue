<template>
    <n-dialog-provider>
        <TituloSticky texto="Meus grupos" icone="grupos" />

        <div class="meus-grupos">
            <div v-if="loading" class="carregando" role="status" aria-label="Carregando grupos"><n-spin /></div>
            <template v-else>
                <AvisoConfiguracao v-if="falhaConvites" tipo="email" tom="atencao">
                    Não foi possível carregar os convites.
                    <n-button text type="warning" @click="loadConvites">Tentar de novo</n-button>
                </AvisoConfiguracao>

                <section v-if="convites.length" aria-labelledby="titulo-convites">
                    <div class="cabecalho">
                        <h2 id="titulo-convites">
                            <MailUnreadOutline aria-hidden="true" /> Convites <span class="quantidade">{{ convites.length }}</span>
                        </h2>
                    </div>
                    <article v-for="c in convites" :key="c.grupo_id" class="cartao convite">
                        <div class="identidade">
                            <span class="avatar" aria-hidden="true">{{ iniciais(c.grupo_nome) }}</span>
                            <div>
                                <h3>{{ c.grupo_nome || 'Grupo sem nome' }}</h3>
                                <p>{{ c.convidado_por ? c.convidado_por + ' convidou você.' : 'Você recebeu um convite.' }}</p>
                            </div>
                        </div>
                        <ul v-if="c.permissoes.length" class="permissoes" aria-label="Seus acessos no grupo">
                            <li v-for="p in c.permissoes" :key="p.funcionalidade + ':' + p.acesso">
                                {{ rotuloGrant(p.funcionalidade, p.acesso) }}
                            </li>
                        </ul>

                        <div v-if="c.grupo_is_vendedor || gerenciaRepasses(c)" class="repasses">
                            <p v-if="c.grupo_is_vendedor">O grupo recebe o valor das vendas e repassa a sua parte.</p>
                            <p v-if="gerenciaRepasses(c)" data-test="convite-aviso-gestora">
                                Você deve fazer os repasses no prazo e anexar os comprovantes.
                            </p>
                            <details>
                                <summary>Como funcionam os repasses?</summary>
                                <template v-if="c.grupo_is_vendedor">
                                    <p>Em <strong>Meus repasses</strong>, veja os valores e confirme quando o Pix chegar. A Feirinha avisa se o grupo atrasar.</p>
                                </template>
                                <template v-if="gerenciaRepasses(c)">
                                    <p>Registre os pagamentos em <strong>Repasses</strong> na data combinada.</p>
                                    <p>Você recebe lembretes pelo app, celular e e-mail 2 dias antes do vencimento, no dia, 7 dias depois e quando passar de 15 dias.</p>
                                </template>
                                <p v-if="c.grupo_is_vendedor">Ao aceitar, você confirma que entendeu essas condições (Termos, itens 7.4 a 7.8).</p>
                            </details>
                        </div>

                        <div class="resposta">
                            <n-button
                                secondary
                                :disabled="conviteRespondendoId !== null"
                                :loading="conviteRespondendoId === c.grupo_id + ':recusar'"
                                @click="responderConvite(c.grupo_id, 'recusar')"
                            >
                                Recusar
                            </n-button>
                            <n-button
                                type="primary"
                                :disabled="conviteRespondendoId !== null"
                                :loading="conviteRespondendoId === c.grupo_id + ':aceitar'"
                                @click="responderConvite(c.grupo_id, 'aceitar')"
                            >
                                <template #icon><CheckmarkOutline aria-hidden="true" /></template>
                                Aceitar
                            </n-button>
                        </div>
                    </article>
                </section>

                <section aria-label="Grupos de que você participa">
                    <div class="cabecalho" :class="{ 'sem-grupos': !grupos.length }">
                        <h2 v-if="grupos.length">
                            <PeopleOutline aria-hidden="true" /> Participando
                            <span class="quantidade">{{ grupos.length }}</span>
                        </h2>
                        <n-button secondary type="primary" data-test="criar-grupo" @click="showCreate = true">
                            <template #icon><AddOutline aria-hidden="true" /></template>
                            Criar grupo
                        </n-button>
                    </div>
                    <AvisoConfiguracao v-if="falhaGrupos" tipo="alerta" tom="atencao">
                        Não foi possível carregar os grupos.
                        <n-button text type="warning" @click="loadGrupos">Tentar de novo</n-button>
                    </AvisoConfiguracao>
                    <div v-else-if="!grupos.length && !convites.length && !falhaConvites" class="vazio">
                        <PeopleOutline aria-hidden="true" />
                        <h3>Nenhum grupo por aqui ainda</h3>
                        <p>Crie um grupo ou aceite um convite quando ele chegar.</p>
                    </div>
                    <article v-for="g in grupos" :key="g.id" class="cartao grupo" :class="{ atual: grupoContexto?.id === g.id }">
                        <div class="identidade">
                            <span class="avatar" aria-hidden="true">
                                {{ iniciais(g.nome) }}
                                <img v-if="g.logo_url" :src="g.logo_url" alt="" loading="lazy" @error="ocultarLogo" />
                            </span>
                            <div>
                                <h3>{{ g.nome || 'Grupo sem nome' }}</h3>
                                <div class="metadados">
                                    <a v-if="g.username_slug" :href="router.resolve({ name: 'grupo-publico', params: { slug: g.username_slug } }).href"
                                       :title="ENDERECO_DO_SITE + '/g/' + g.username_slug">@{{ g.username_slug }}</a>
                                    <span>{{ g.is_creator ? 'Você criou' : g.perfil_gerenciar ? 'Gestão' : 'Membro' }}</span>
                                    <span v-if="grupoContexto?.id === g.id" class="marcador">Em uso</span>
                                </div>
                            </div>
                        </div>
                        <div class="acoes">
                            <ConfirmarAntes v-if="!g.is_creator" titulo="Sair do grupo?"
                                positive-text="Sair do grupo" negative-text="Cancelar" @positive-click="sairDoGrupo(g)"
                            >
                                <template #trigger>
                                    <n-button quaternary :loading="saindoId === g.id" :aria-label="'Sair de ' + (g.nome || 'este grupo')">Sair</n-button>
                                </template>
                                Você perderá o acesso a {{ g.nome || 'este grupo' }}. Para voltar, precisará de outro convite.
                            </ConfirmarAntes>
                            <n-button type="primary" secondary icon-placement="right" :aria-label="'Acessar ' + (g.nome || 'grupo')" @click="acessarGrupo(g)">
                                Acessar
                                <template #icon><ArrowForwardOutline aria-hidden="true" /></template>
                            </n-button>
                        </div>
                    </article>
                </section>
            </template>
        </div>

        <n-modal v-model:show="showCreate" :close-on-esc="!creating" :mask-closable="false">
            <n-card class="criar-grupo-modal" title="Criar grupo" :bordered="false" size="medium" role="dialog" aria-modal="true">
                <n-space vertical size="medium">
                    <n-input
                        v-model:value="form.nome"
                        placeholder="Nome do grupo"
                        :input-props="{ 'aria-label': 'Nome do grupo' }"
                        :disabled="creating"
                        maxlength="255"
                        show-count
                    />
                    <!-- O @ é o endereço público do grupo (<site>/g/<@>).
                         Ninguém sabe o que é "slug" — na tela é "@". O CNPJ não
                         entra aqui: é do cadastro fiscal, nas Configurações do
                         grupo, e nenhum grupo precisa dele para existir. -->
                    <!-- Sem explicação na tela (2026-12-14): o campo corrige
                         enquanto a pessoa digita, e o que ainda sair errado é
                         explicado numa janela. -->
                    <n-input
                        :value="form.slug"
                        placeholder="@ do grupo (opcional)"
                        :disabled="creating"
                        maxlength="100"
                        data-test="criar-grupo-arroba"
                        :input-props="{ 'aria-label': '@ do grupo' }"
                        @keyup.enter="handleCreate"
                        @update:value="onArroba"
                    >
                        <template v-if="form.slug" #prefix>@</template>
                    </n-input>

                    <div v-if="form.slug" class="previa-grupo">/g/{{ form.slug.replace(/-+$/, '') }}</div>
                </n-space>
              <template #footer>
                <div class="acoes-confirmacao">
                  <n-button secondary :disabled="creating" @click="cancelCreate">Cancelar</n-button>
                  <n-button type="primary"
                      :loading="creating"
                      :disabled="!form.nome.trim()"
                      @click="handleCreate"
                  >
                      Criar
                  </n-button>
                </div>
              </template>
            </n-card>
        </n-modal>
        <n-modal :show="erroArroba !== null" preset="card" title="Este @ não pode ser usado" style="width: 92vw; max-width: 420px;" :mask-closable="false" :closable="false" data-test="criar-grupo-arroba-erro">
            <p style="margin: 0 0 16px; line-height: 1.5; text-align: center;">{{ erroArroba }}</p>
            <n-button type="primary" block data-test="criar-grupo-arroba-erro-ok" @click="erroArroba = null">Entendi</n-button>
        </n-modal>
    </n-dialog-provider>
</template>

<script setup lang="ts">
import { AddOutline, ArrowForwardOutline, CheckmarkOutline, MailUnreadOutline, PeopleOutline } from '@vicons/ionicons5'
import AvisoConfiguracao from '../components/AvisoConfiguracao.vue'
import ConfirmarAntes from '../components/ConfirmarAntes.vue'
import { computed, ref, onMounted, onBeforeUnmount } from 'vue'
import { formatarArroba } from '../utils/arroba'
import { ENDERECO_DO_SITE } from '../utils/enderecoDoSite'
import { useBackButtonClose } from '../utils/backButtonClose'
import TituloSticky from '../components/TituloSticky.vue'
import { useRouter } from 'vue-router'
import { useMessage } from 'naive-ui'
import { esperarAvisoDoisFatores } from '../utils/avisoDoisFatoresLigado'
import { api } from '../utils/api'
import { grupoContexto, setGrupoContexto } from '../stores/GrupoContexto'
import { rotuloGrant } from '../stores/GrupoPermissoes'
import { on as onRealtime } from '../utils/realtime'

interface GrupoListItem {
  id: string
  nome: string | null
  logo_url?: string | null
  perfil_gerenciar?: boolean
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

function gerenciaRepasses(c: ConviteItem) {
  return c.permissoes.some(p => p.funcionalidade === 'financeiro' && p.acesso === 'gerenciar')
}

function iniciais(nome: string | null) {
  const partes = (nome?.trim() || 'Grupo').split(/\s+/)
  return partes.filter((_, i) => i === 0 || i === partes.length - 1)
    .map(palavra => Array.from(palavra)[0]).join('').toUpperCase()
}

function ocultarLogo(event: Event) {
  (event.currentTarget as HTMLImageElement).hidden = true
}

const grupos     = ref<GrupoListItem[]>([])
const falhaGrupos = ref(false)
const loading    = ref(true)
const showCreate = ref(false)
const creating   = ref(false)
const form       = ref({ nome: '', slug: '' })

const saindoId = ref<string | null>(null)
async function sairDoGrupo(g: GrupoListItem) {
  saindoId.value = g.id
  try {
    const res = await api.post(`/auth/grupos/${g.id}/sair`, {})
    const data = await res.json().catch(() => ({}))
    if (!res.ok) { message.error(data?.error ?? 'Não foi possível sair do grupo'); return }
    // Se eu estava agindo como esse grupo, volto a ser eu.
    if (grupoContexto.value?.id === g.id) setGrupoContexto(null)
    message.success(g.nome ? `Você saiu de ${g.nome}` : 'Você saiu do grupo')
    await loadGrupos()
  } catch { message.error('Erro de conexão') }
  finally { saindoId.value = null }
}

const convites = ref<ConviteItem[]>([])
// `${grupoId}:${acao}` while a response is in flight — drives per-button spinners.
const conviteRespondendoId = ref<string | null>(null)

const falhaConvites = ref(false)
async function loadConvites() {
  try {
    const res = await api.get('/auth/grupos/convites')
    if (!res.ok) { falhaConvites.value = true; return }
    convites.value = await res.json()
    falhaConvites.value = false
  } catch { falhaConvites.value = true }
}

async function responderConvite(grupoId: string, acao: 'aceitar' | 'recusar') {
  conviteRespondendoId.value = `${grupoId}:${acao}`
  try {
    const res = await api.post(`/auth/grupos/${grupoId}/convites/${acao}`, {})
    const data = await res.json().catch(() => ({}))
    if (!res.ok) { message.error(data?.error ?? 'Erro ao responder o convite'); return }
    convites.value = convites.value.filter(c => c.grupo_id !== grupoId)
    message.success(acao === 'aceitar' ? 'Você entrou no grupo!' : 'Convite recusado')
    await Promise.all([loadConvites(), loadGrupos()])
  } catch {
    message.error('Erro de conexão')
  } finally {
    conviteRespondendoId.value = null
  }
}

async function loadGrupos() {
  try {
    const res = await api.get('/auth/grupos')
    if (!res.ok) { falhaGrupos.value = true; return }
    grupos.value = await res.json()
    falhaGrupos.value = false
  } catch { falhaGrupos.value = true }
}

function cancelCreate() {
  showCreate.value = false
  form.value = { nome: '', slug: '' }
}

/** Explicação do erro no @, numa janela (null = fechada). */
const erroArroba = ref<string | null>(null)
// 2026-12-26: o botão voltar do celular fecha esta janela.
useBackButtonClose(computed({ get: () => erroArroba.value !== null, set: (v) => { if (!v) erroArroba.value = null } }))

/** Corrige o @ enquanto a pessoa digita: minúsculas, sem acento, espaço vira
 *  hífen, e o que não é letra, número ou hífen sai. */
function onArroba(texto: string) {
  form.value.slug = formatarArroba(texto)
}

/** Erro do servidor sobre o @, em palavras de gente. */
function explicarErroDoArroba(msg: string): string {
  if (/em uso/i.test(msg)) return 'Este @ já está sendo usado por outra pessoa ou por outro grupo. Escolha um @ diferente.'
  if (/reservado/i.test(msg)) return 'Este @ é reservado pelo sistema. Escolha um @ diferente.'
  if (/ao menos 2|min/i.test(msg)) return 'O @ precisa ter pelo menos 2 letras ou números.'
  return 'O @ só pode ter letras minúsculas, números e hífen, com pelo menos 2 caracteres. Corrija o @ ou deixe o campo vazio para definir depois.'
}

async function handleCreate() {
  if (creating.value || !form.value.nome.trim()) return
  const arroba = form.value.slug.replace(/-+$/, '')
  form.value.slug = arroba
  if (arroba && arroba.replace(/-/g, '').length < 2) {
    erroArroba.value = 'O @ precisa ter pelo menos 2 letras ou números. Corrija o @ ou deixe o campo vazio para definir depois.'
    return
  }
  const body: Record<string, unknown> = { nome: form.value.nome.trim() }
  if (form.value.slug.trim())  body.slug  = form.value.slug.trim().toLowerCase()

  creating.value = true
  try {
    const res = await api.post('/auth/grupos', body)
    const data = await res.json().catch(() => ({}))
    if (!res.ok) {
      // O aviso global já explica e oferece o cadastro da senha.
      if (data?.code === 'SENHA_NAO_CADASTRADA') return
      const msg = String(data?.error ?? data?.details?.[0] ?? '')
      const detalhes = JSON.stringify(data?.details ?? '')
      if (body.slug && /slug|@/i.test(msg + detalhes)) erroArroba.value = explicarErroDoArroba(msg + ' ' + detalhes)
      else message.error(msg || 'Erro ao criar grupo')
      return
    }
    message.success('Grupo criado!')
    const nome = form.value.nome.trim()
    cancelCreate()
    // O primeiro grupo liga o 2FA da conta, e uma janela explica isso. Entrar
    // no grupo recarrega a página: espera a pessoa fechar a janela.
    await esperarAvisoDoisFatores()
    // Grupo recém-criado: entra nele direto, como o "Acessar" da lista faz.
    setGrupoContexto({ id: data.grupo.id, nome })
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
  setGrupoContexto({ id: g.id, nome: g.nome ?? 'Grupo', logo_url: g.logo_url ?? null })
  window.location.href = router.resolve({
    name: 'atualizar-grupo',
    params: { grupoId: g.id },
  }).href
}

onMounted(async () => {
  await Promise.all([loadGrupos(), loadConvites()])
  loading.value = false
})

// Convite que chega com esta tela aberta aparece sem recarregar.
const pararAvisosDeConvite = onRealtime('notificacao', (n) => {
  if (n?.tipo === 'grupo_convite') void loadConvites()
})
onBeforeUnmount(pararAvisosDeConvite)

// Phone/browser Back closes these modals instead of navigating away.
useBackButtonClose(showCreate)
</script>

<style scoped>
.meus-grupos {
    --destaque: var(--janela-destaque);
    width: min(42rem, 100% - 24px);
    margin: 22px auto 40px;
    display: grid;
    gap: 28px;
    color: #f3f5f5;
    overflow-wrap: anywhere;
}
.meus-grupos section {
    display: flex;
    flex-direction: column;
    gap: 12px;
    min-width: 0;
}
.meus-grupos :deep(.n-button:not(.n-button--text-type)) {
    min-height: 40px;
    border-radius: 10px;
}
.cabecalho, h2, .identidade, .acoes, .metadados, .resposta, .permissoes {
    display: flex;
    align-items: center;
    gap: 8px;
}
.cabecalho, .grupo { justify-content: space-between; }
.cabecalho, .metadados, .permissoes { flex-wrap: wrap; }
.cabecalho.sem-grupos { justify-content: center; order: 1; }
h2, h3, p, ul { margin: 0; }
h2, h3 { font: 600 1.03rem/1.35 var(--janela-fonte); }
h2 svg { width: 21px; color: var(--destaque); }
.quantidade {
    font: 600 .8rem/1.6 system-ui, sans-serif;
    color: var(--destaque);
    background: color-mix(in srgb, var(--destaque) 11%, transparent);
    border-radius: 16px;
    padding: 0 8px;
}
.cartao {
    background: var(--janela-fundo);
    border: 1px solid #34393e;
    border-radius: 16px;
    padding: 16px;
}
.convite {
    display: grid;
    gap: 14px;
    background: linear-gradient(120deg, color-mix(in srgb, var(--destaque) 6%, transparent), transparent 85%), var(--janela-fundo);
    border-color: color-mix(in srgb, var(--destaque) 35%, transparent);
}
.identidade { gap: 12px; min-width: 0; }
.identidade > div, .convite > * { min-width: 0; }
.avatar {
    display: grid;
    place-items: center;
    position: relative;
    overflow: hidden;
    flex: 0 0 44px;
    height: 44px;
    border-radius: 50%;
    color: var(--destaque);
    background: color-mix(in srgb, var(--destaque) 12%, var(--janela-fundo));
    font-size: 1rem;
    font-weight: 600;
}
.avatar img { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; }
p, .metadados { font-size: .9rem; line-height: 1.45; color: #c5ccd0; }
.identidade p, .metadados { margin-top: 3px; }
.permissoes { padding: 0; list-style: none; gap: 6px; }
.permissoes li {
    padding: 4px 10px;
    color: #b7d9ff;
    background: #253447;
    border-radius: 10px;
    font-size: .82rem;
    line-height: 1.4;
}
.repasses {
    border-left: 2px solid color-mix(in srgb, var(--destaque) 50%, transparent);
    padding-left: 12px;
}
.meus-grupos .repasses p + p, .repasses details p { margin-top: 8px; }
summary {
    width: fit-content;
    color: var(--destaque);
    cursor: pointer;
    padding: 6px 0;
    margin-bottom: -5px;
    font-size: .85rem;
    font-weight: 600;
}
summary:focus-visible, a:focus-visible { outline: 2px solid var(--destaque); outline-offset: 2px; }
.resposta, .acoes { justify-content: flex-end; flex-shrink: 0; }
.resposta .n-button { min-width: 106px; }
.grupo { display: flex; align-items: center; gap: 14px; }
.grupo.atual { border-color: color-mix(in srgb, var(--destaque) 54%, transparent); }
.metadados { font-size: .83rem; gap: 4px 10px; }
.metadados a { color: #b7d9ff; text-decoration: none; }
.metadados a:hover { text-decoration: underline; }
.metadados a + span { border-left: 1px solid var(--janela-borda); padding-left: 10px; }
.marcador { color: var(--destaque); font-weight: 600; }
.carregando, .vazio { padding: 32px 12px; text-align: center; }
.vazio { padding-bottom: 6px; }
.vazio h3 { margin: 12px 0 6px; }
.vazio svg { width: 48px; color: var(--destaque); margin: auto; }
.previa-grupo {
    color: var(--janela-destaque);
    font-family: "IBM Plex Mono", monospace;
    overflow-wrap: anywhere;
}
.criar-grupo-modal {
    width: min(92vw, 480px);
    max-height: calc(100dvh - 32px);
    overflow-y: auto;
}
@media (max-width: 520px) {
    .meus-grupos { margin-top: 16px; gap: 22px; }
    .cartao { padding: 14px; }
    .grupo { flex-direction: column; align-items: stretch; }
    .resposta .n-button { flex: 1; }
    .acoes .n-button { flex: 1; }
}
@media (max-width: 375px) {
    h2 { font-size: .93rem; gap: 5px; }
    h2 svg { display: none; }
}
</style>
