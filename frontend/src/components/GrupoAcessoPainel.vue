<template>
  <!--
    "Porta trancada que se explica" — o painel que ocupa o lugar do conteúdo
    quando um membro abre, na lente do grupo, uma superfície para a qual não
    tem permissão (Anúncios do grupo / Vendas, Produção do grupo, Finanças do grupo,
    Repasses do grupo, Entregas pendentes do grupo, Histórico de entregas). Regra do lens: as portas ficam visíveis para todo
    membro (senão ninguém sabe o que existe nem pede), e a porta trancada diz
    três coisas, nesta ordem, no próprio lugar do conteúdo:

      1. o estado do GRUPO naquela superfície (para vender: autorizado / em
         análise / ainda não pediu);
      2. a SUA situação (sem permissão, ou só visualizar);
      3. QUEM muda isso (gestores, pelo nome) — e um botão para bater à porta:
         "Pedir acesso" avisa os gestores uma vez (por janela) e vira "já
         pedido".

    Inline, não modal (2026-08-17): a tela trancada É a explicação — mesma
    experiência em todas as superfícies, sem camada extra. Não é o
    VendedorOnboarding: aquele é sobre os requisitos da PESSOA para vender por
    conta própria (CPF, Pix, aprovação). Este é sobre o grupo.
  -->
  <div class="grupo-acesso-painel">
    <div class="painel-titulo">{{ titulo }}</div>
<n-spin v-if="loading" style="width: 100%;" />
  <template v-else>
    <!-- 1. o grupo -->
    <div v-if="funcionalidade === 'produtos'" class="bloco">
      <div class="bloco-titulo">O grupo</div>
      <p v-if="!vendaStatus" class="sub">Não foi possível consultar a autorização de venda.</p>
      <n-tag v-else-if="vendaStatus.autorizado" type="success" size="small">
        {{ nomeGrupo }} pode vender
      </n-tag>
      <n-tag v-else-if="vendaStatus?.ultima?.status === 'pendente'" type="warning" size="small">
        {{ nomeGrupo }} pediu para vender — em análise
      </n-tag>
      <n-tag v-else-if="vendaStatus?.ultima?.status === 'aguardando_documento'" type="warning" size="small">
        {{ nomeGrupo }} pediu para vender — a moderação pediu um documento
      </n-tag>
      <n-tag v-else type="default" size="small">
        {{ nomeGrupo }} ainda não pode vender
      </n-tag>
      <p class="sub">
        Vender pelo grupo é anunciar com a marca do grupo: o pedido é do
        grupo, o Pix cai na conta do grupo, e o rateio entre quem produziu
        é decidido pelo grupo.
      </p>
    </div>
    <div v-else class="bloco">
      <div class="bloco-titulo">O grupo</div>
      <p class="sub">{{ descricaoSuperficie }}</p>
    </div>

    <!-- 2. você -->
    <div class="bloco">
      <div class="bloco-titulo">Você</div>
      <!-- Histórico de entregas is gerenciar-or-nothing: holding "entregar"
           does not open it, so "pode visualizar" would be a false promise —
           name the door as locked whatever the method grants say. -->
      <n-tag v-if="funcionalidade === 'entregas-historico'" type="error" size="small">Você não tem acesso ao histórico de entregas neste grupo</n-tag>
      <n-tag v-else-if="nivel === 'visualizar'" type="success" size="small">Você pode visualizar, mas não mexer</n-tag>
      <n-tag v-else type="error" size="small">Você não tem acesso a {{ rotuloFuncionalidade(funcionalidade) }} neste grupo</n-tag>
      <p v-if="funcionalidade === 'entregas-historico'" class="sub">
        {{ nivel === 'visualizar'
          ? 'Você já pode entregar pelo grupo, mas o histórico (quem entregou o quê e os repasses de frete) pede mais: alguém que gerencia o grupo precisa te dar “gerenciar” em pelo menos um tipo de entrega — Delivery, Correios ou retirada.'
          : 'Para ver quem entregou o quê e os repasses de frete, alguém que gerencia o grupo precisa te dar “gerenciar” em pelo menos um tipo de entrega — Delivery, Correios ou retirada.' }}
      </p>
      <!-- Entregas: the grant is per method ("entregar" on entrega na cidade /
           Correios / retirada), not "visualizar" on one funcionalidade — say
           what the manager actually has to tick. -->
      <p v-else-if="funcionalidade === 'entregas'" class="sub">
        {{ nivel === 'visualizar'
          ? 'Para ver quem entregou o quê e os repasses de frete, alguém que gerencia o grupo precisa te dar “gerenciar” em algum tipo de entrega.'
          : 'Para ver a fila e registrar entregas, alguém que gerencia o grupo precisa te dar “entregar” em pelo menos um tipo de entrega — Delivery, Correios ou retirada.' }}
      </p>
      <p v-else class="sub">
        {{ nivel === 'visualizar'
          ? `Para ${verboGerenciar}, alguém que gerencia o grupo precisa te dar “${rotuloFuncionalidade(funcionalidade)} / gerenciar”.`
          : `Para ${verboVer}, alguém que gerencia o grupo precisa te dar “${rotuloFuncionalidade(funcionalidade)} / visualizar” (ou gerenciar).` }}
      </p>
    </div>

    <!-- 3. quem muda isso, e o botão de bater à porta -->
    <div class="bloco">
      <div class="bloco-titulo">Quem gerencia o grupo</div>
      <n-space v-if="gestores.length" size="small" style="flex-wrap: wrap;">
        <n-tag v-for="g in gestores" :key="g.id" size="small" round>{{ g.nome }}</n-tag>
      </n-space>
      <div v-else class="sub">
        Não foi possível listar os gestores agora.
        <n-button ghost type="warning" @click="carregar">Tentar de novo</n-button>
      </div>
      <div class="acao">
        <n-button
          v-if="!jaPedido && gestores.length"
          type="primary"
          :loading="pedindo"
          @click="pedir"
        >
          Pedir acesso
        </n-button>
        <n-alert v-else-if="jaPedido" role="status" type="success" :show-icon="false">
          Pedido enviado — {{ gestores.length === 1 ? 'a pessoa que gerencia o grupo foi avisada' : 'quem gerencia o grupo foi avisado' }}.
          Quando alguém conceder, você recebe uma notificação.
        </n-alert>
      </div>
    </div>
  </template>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, watch } from 'vue'
import { useMessage } from 'naive-ui'
import { api } from '../utils/api'
import { grupoContexto } from '../stores/GrupoContexto'
import { acessoDe, rotuloFuncionalidade, ENTREGA_FUNCIONALIDADES, type Funcionalidade, type NivelAcesso } from '../stores/GrupoPermissoes'

/**
 * `entregas` is a surface over three funcionalidades (entrega_local /
 * entrega_correios / entrega_retirada): the API accepts it as one knock
 * (GrupoMemberService.pedirAcesso) and the level here is the best of the three.
 * `entregas-historico` is the same door one step in (needs `gerenciar` on a
 * method instead of `entregar`): same knock on the API — the manager decides
 * which level to tick — with its own wording here.
 */
type Superficie = 'produtos' | 'producao' | 'financeiro' | 'entregas' | 'entregas-historico' | 'compras'

/**
 * `grupoId` / `grupoNome` / `nivel`: fora da lente (o checkout "Comprar como
 * grupo" acontece no contexto pessoal) o painel não pode ler a lente nem
 * `acessoDe` — o chamador diz de que grupo se trata e qual o nível da pessoa.
 * Sob a lente os três ficam vazios e tudo vem de GrupoContexto/GrupoPermissoes.
 */
const props = defineProps<{ funcionalidade: Superficie; titulo?: string; grupoId?: string | null; grupoNome?: string | null; nivel?: NivelAcesso }>()
const message = useMessage()

const loading = ref(false)
const pedindo = ref(false)
const jaPedido = ref(false)
const gestores = ref<{ id: string; nome: string }[]>([])
const vendaStatus = ref<{ autorizado: boolean; ultima: { status: string } | null } | null>(null)

const grupoIdAtivo = computed(() => props.grupoId ?? grupoContexto.value?.id ?? null)
const nomeGrupo = computed(() => props.grupoNome ?? grupoContexto.value?.nome ?? 'O grupo')
/** What the API knows this surface as (the histórico knocks on `entregas`). */
const funcionalidadeApi = computed(() => props.funcionalidade === 'entregas-historico' ? 'entregas' : props.funcionalidade)
const nivel = computed<NivelAcesso>(() => {
  if (props.grupoId) return props.nivel ?? null
  if (props.funcionalidade !== 'entregas' && props.funcionalidade !== 'entregas-historico') return acessoDe(props.funcionalidade as Funcionalidade)
  const niveis = Object.values(ENTREGA_FUNCIONALIDADES).map((f) => acessoDe(f))
  return niveis.includes('gerenciar') ? 'gerenciar' : niveis.includes('visualizar') ? 'visualizar' : null
})

const titulo = computed(() =>
  props.titulo ? props.titulo
    : props.funcionalidade === 'produtos' ? 'Vender pelo grupo'
    : props.funcionalidade === 'producao' ? 'Produção do grupo'
    : props.funcionalidade === 'entregas' ? 'Entregas do grupo'
    : props.funcionalidade === 'entregas-historico' ? 'Histórico de entregas'
    : props.funcionalidade === 'compras' ? 'Comprar pelo grupo'
    : 'Finanças do grupo',
)
const descricaoSuperficie = computed(() =>
  props.funcionalidade === 'producao'
    ? `Produção do grupo é onde ${nomeGrupo.value} registra plantas e produções — a produção que aparece nos anúncios do grupo.`
    : props.funcionalidade === 'entregas-historico'
    ? `Histórico de entregas é o registro do que já saiu de ${nomeGrupo.value}: quem entregou cada pedido, quando, por qual tipo de entrega, e quanto de frete vira repasse a quem entregou. É a conta de quem coordena as entregas — a fila do dia fica em Entregas pendentes do grupo.`
    : props.funcionalidade === 'compras'
    ? `Comprar pelo grupo é fechar um pedido em nome de ${nomeGrupo.value} — no CNPJ do grupo, entregue no endereço do grupo, com nota fiscal em nome do grupo. A pessoa que clica continua registrada; o comprador é o grupo. As compras do grupo só aparecem sob a lente, em Compras do grupo.`
    : props.funcionalidade === 'entregas'
    ? `Entregas pendentes do grupo é a fila dos pedidos de ${nomeGrupo.value} que ainda faltam sair — retirada, Correios ou Delivery — com o nome e o endereço de quem comprou; quem entrega registra a saída aqui. As suas próprias entregas você já vê em Entregas pendentes fora da lente do grupo.`
    : `Finanças do grupo e Repasses do grupo são o caixa de ${nomeGrupo.value}: gastos, ganhos, os repasses pagos a cada produtor e a comissão do grupo. A sua parte (o que você vendeu, entregou e recebeu) você já vê em Minhas finanças e Meus repasses.`,
)
const verboVer = computed(() =>
  props.funcionalidade === 'produtos' ? 'ver os anúncios e as vendas do grupo'
    : props.funcionalidade === 'producao' ? 'ver a produção do grupo'
    : props.funcionalidade === 'entregas' ? 'ver a fila de entregas do grupo'
    : props.funcionalidade === 'entregas-historico' ? 'ver o histórico e os repasses de frete'
    : props.funcionalidade === 'compras' ? 'ver as compras feitas em nome do grupo'
    : 'ver as finanças e os repasses do grupo',
)
const verboGerenciar = computed(() =>
  props.funcionalidade === 'produtos' ? 'anunciar, editar e dar baixa'
    : props.funcionalidade === 'producao' ? 'cadastrar e editar a produção'
    : props.funcionalidade === 'entregas' || props.funcionalidade === 'entregas-historico' ? 'ver o histórico e os repasses de frete'
    : props.funcionalidade === 'compras' ? 'comprar em nome do grupo e agir nos pedidos'
    : 'lançar, editar e registrar repasses',
)

let consulta = 0
async function carregar() {
  const atual = ++consulta
  const gid = grupoIdAtivo.value
  gestores.value = []
  jaPedido.value = false
  vendaStatus.value = null
  pedindo.value = false
  loading.value = !!gid
  if (!gid) return
  const obter = async (caminho: string) => {
    try {
      const r = await api.get(`/auth/grupos/${gid}/${caminho}`)
      return r.ok ? await r.json() : null
    } catch { return null }
  }
  const [membros, pedidos, venda] = await Promise.all([
    obter('members'), obter('pedidos-acesso'),
    props.funcionalidade === 'produtos' ? obter('vendedor-autorizacao/status') : null,
  ])
  if (atual !== consulta) return
  if (Array.isArray(membros)) {
    gestores.value = membros
      .filter(m => m.is_creator || m.grants?.some((g: { funcionalidade: { funcionalidade: string }; acesso: { acesso: string }; pending?: boolean }) =>
        !g.pending && g.funcionalidade.funcionalidade === 'perfil' && g.acesso.acesso === 'gerenciar'))
      .map(m => ({ id: m.id, nome: m.nome || m.username_slug || 'Gestor(a)' }))
  }
  jaPedido.value = Array.isArray(pedidos?.funcionalidades) && pedidos.funcionalidades.includes(funcionalidadeApi.value)
  vendaStatus.value = venda
  loading.value = false
}

async function pedir() {
  const gid = grupoIdAtivo.value
  if (!gid || pedindo.value || jaPedido.value) return
  const atual = consulta
  pedindo.value = true
  try {
    const r = await api.post(`/auth/grupos/${gid}/pedir-acesso`, { funcionalidade: funcionalidadeApi.value })
    const d = await r.json().catch(() => ({}))
    if (atual !== consulta) return
    if (!r.ok) { message.error(d?.error ?? 'Não foi possível pedir acesso'); return }
    jaPedido.value = true
    if (d?.ja_pedido) message.info('Você já tinha pedido — quem gerencia o grupo já foi avisado.')
  } catch { if (atual === consulta) message.error('Erro de conexão') }
  finally { if (atual === consulta) pedindo.value = false }
}

watch([grupoIdAtivo, funcionalidadeApi], carregar, { immediate: true })
</script>

<style scoped>
/* Explicit text colour: hosts differ (Mercado's cards inherit a dark colour,
   Repasses forces white on everything) — the panel must read the same
   everywhere. Dark theme only, like the rest of the app. */
.grupo-acesso-painel { max-width: 45rem; margin: 12px auto 0; padding: 4px 4px 12px; color: #ececec; }
.grupo-acesso-painel .sub { color: #ececec; }
.grupo-acesso-painel :deep(.n-tag) { white-space: normal; overflow-wrap: anywhere; max-width: 100%; height: auto; min-height: 28px; }
.painel-titulo { color: #ffcd7e; font-family: "IBM Plex Mono", monospace; font-weight: 600; font-size: 1.05rem; margin-bottom: 12px; }
.bloco { margin-bottom: 14px; }
.grupo-acesso-painel .bloco-titulo { font-weight: 700; font-size: 0.85rem; letter-spacing: .03em; text-transform: uppercase; color: #89e6af; margin-bottom: 6px; }
.sub { font-size: 0.85rem; line-height: 1.55; margin: 8px 0 0; }
.acao { margin-top: 10px; }
</style>
