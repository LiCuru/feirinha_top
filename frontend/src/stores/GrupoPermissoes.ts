import { ref, computed, watch } from 'vue'
import { api } from '../utils/api'
import { grupoContexto } from './GrupoContexto'

/**
 * The current user's own grants on the grupo they are acting as.
 *
 * Only meaningful while a grupo lens is active ([[GrupoContexto]]); in the
 * personal context there is no grupo to have grants on, so everything reads as
 * `null` and the access tags render nothing.
 *
 * Loaded once per lens switch from `GET /auth/grupos/:id/minhas-permissoes` —
 * the endpoint returns only the caller's own rows, so no member roster is
 * fetched just to answer "what may I do here".
 */

/**
 * The funcionalidades that can be granted at the grupo level (mirrors the
 * API's GRUPO_GRANT_MATRIX; `pessoas` exists in the catalogue but is not
 * grupo-grantable — nothing reads it).
 */
export type Funcionalidade =
  | 'producao' | 'produtos' | 'financeiro' | 'perfil'
  | 'entrega_local' | 'entrega_correios' | 'entrega_retirada'
  // Compras do grupo: visualizar = ver as compras feitas em nome do grupo;
  // gerenciar = comprar em nome do grupo (CNPJ) e agir no pedido.
  | 'compras'

/** Delivery funcionalidade for each compra frete_metodo. */
export const ENTREGA_FUNCIONALIDADES: Record<'local' | 'correios' | 'retirada', Funcionalidade> = {
  local: 'entrega_local',
  correios: 'entrega_correios',
  retirada: 'entrega_retirada',
}

/**
 * Effective level on a surface. `null` = no access at all. `consultar` (D79,
 * 2026-11-01) é o nível implícito de quem não é do grupo da plataforma: só o
 * resumo de Finanças, mascarado — lê, não gerencia.
 */
export type NivelAcesso = 'gerenciar' | 'visualizar' | 'consultar' | null

interface Permissao {
  funcionalidade: string
  acesso: string
}

const permissoes = ref<Permissao[]>([])
const canManage = ref(false)
const isCreator = ref(false)
/** D79: a lente atual é de CONSULTA (o servidor respondeu `consulta: true`). */
export const emConsulta = ref(false)
export const permissoesLoading = ref(false)
/** Flips true once a load settles, so tags can stay hidden until we know. */
export const permissoesCarregadas = ref(false)
/** Which grupo the loaded grants belong to (null = personal context). */
const carregadoPara = ref<string | null>(null)

/**
 * "The grants for the CURRENT lens are known." `permissoesCarregadas` alone
 * is not enough: right after a lens switch it is still true from the previous
 * lens (the reload starts on the next tick), and a screen deciding its
 * default face on that stale flag would read the new grupo as "no access".
 */
export const permissoesProntas = computed(
  () => permissoesCarregadas.value && carregadoPara.value === (grupoContexto.value?.id ?? null),
)

/**
 * Só uma resposta do servidor decide o acesso. Um 401 (sessão expirada ou
 * ainda não validada neste aparelho), um 5xx/429 (API reiniciando) ou falha
 * de rede NÃO viram "você não tem acesso": antes (até 2026-10-17) qualquer
 * erro fechava a porta e marcava a lente como resolvida, e nada recarregava
 * até trocar de lente — a criadora do grupo abria o app com a lente salva,
 * a sessão tinha caído, ela entrava de novo (sem reload) e ficava sem os
 * controles de produção do próprio grupo, com a tarja "Você não tem acesso".
 *
 *  - 401/403 de sessão: fica "não sei" (permissoesProntas false); o login
 *    chama `recarregarPermissoes()` e aí a resposta de verdade decide;
 *  - 5xx/429/rede: tenta de novo em 0 / 0,4 / 2 / 5 s (mesmo ritmo do
 *    checkAuth, que cobre o reinício da API no dev); esgotadas, fica "não sei";
 *  - 403 de permissão (membro sem grant) e 404: fecha, como sempre.
 */
const ESPERAS_MS = [0, 400, 2000, 5000]
let carregamentoAtual = 0

function limpar(): void {
  permissoes.value = []
  canManage.value = false
  isCreator.value = false
  emConsulta.value = false
}

async function carregar(grupoId: string | null): Promise<void> {
  const meu = ++carregamentoAtual
  if (!grupoId) {
    limpar()
    carregadoPara.value = null
    permissoesCarregadas.value = true
    permissoesLoading.value = false
    return
  }
  permissoesLoading.value = true
  permissoesCarregadas.value = false
  let decidiu = false
  try {
    for (const espera of ESPERAS_MS) {
      if (espera) await new Promise((r) => setTimeout(r, espera))
      // Outra carga (troca de lente, login) começou enquanto esperávamos.
      if (meu !== carregamentoAtual) return
      let res: Response
      try {
        res = await api.get(`/auth/grupos/${grupoId}/minhas-permissoes`)
      } catch {
        continue // rede: tenta de novo
      }
      if (meu !== carregamentoAtual) return
      if (res.ok) {
        const data = await res.json()
        permissoes.value = Array.isArray(data?.permissoes) ? data.permissoes : []
        canManage.value = data?.can_manage === true
        isCreator.value = data?.is_creator === true
        emConsulta.value = data?.consulta === true
        decidiu = true
        break
      }
      if (res.status === 401) {
        // Sessão inválida/expirada: não é "sem acesso", é "ainda não sei".
        limpar()
        break
      }
      if (res.status >= 500 || res.status === 429) continue
      // 403 (não é membro / consentimento pendente), 404 (grupo sumiu)…:
      // resposta de verdade — fecha a porta.
      limpar()
      decidiu = true
      break
    }
  } finally {
    if (meu === carregamentoAtual && (grupoContexto.value?.id ?? null) === grupoId) {
      permissoesLoading.value = false
      if (decidiu) {
        carregadoPara.value = grupoId
        permissoesCarregadas.value = true
      } else {
        // Sem resposta que decida: as telas seguem em "carregando" em vez de
        // cravar "Você não tem acesso" para quem talvez seja a criadora.
        limpar()
        carregadoPara.value = null
        permissoesCarregadas.value = false
      }
    }
  }
}

/**
 * Refaz a leitura das permissões da lente atual. O AuthStore chama depois de
 * um login bem-sucedido (sem reload de página): a lente persistida no
 * localStorage sobrevive à sessão que caiu, e a carga feita no boot com a
 * sessão velha não vale para a sessão nova.
 */
export function recarregarPermissoes(): void {
  void carregar(grupoContexto.value?.id ?? null)
}

/**
 * Effective level on a funcionalidade, mirroring the server's `hasGrupoGrant`:
 * `can_manage` (creator / root admin / perfil-gerenciar) short-circuits every
 * check, and `aprovar` implies `visualizar` without implying `gerenciar`.
 */
export function acessoDe(funcionalidade: Funcionalidade): NivelAcesso {
  if (!grupoContexto.value) return null
  if (canManage.value) return 'gerenciar'
  const minhas = permissoes.value.filter((p) => p.funcionalidade === funcionalidade)
  if (minhas.some((p) => p.acesso === 'gerenciar')) return 'gerenciar'
  // Same as the server: aprovar and entregar both need to SEE the surface.
  if (minhas.some((p) => p.acesso === 'visualizar' || p.acesso === 'aprovar' || p.acesso === 'entregar')) return 'visualizar'
  if (minhas.some((p) => p.acesso === 'consultar')) return 'consultar'
  return null
}

/**
 * The gate for mutation buttons ("+ Anunciar", editar, remover, "+ Atividade",
 * "+ Plantio"…): in the PERSONAL context the user owns everything on the
 * screen, so it is always true; under a grupo lens it is `gerenciar` on that
 * funcionalidade. Buttons rendered against this never 403 on click.
 */
export function podeGerenciar(funcionalidade: Funcionalidade): boolean {
  if (!grupoContexto.value) return true
  return acessoDe(funcionalidade) === 'gerenciar'
}

/**
 * Whether the user may even OPEN the surface under the lens (any level).
 * Personal context: always. Used to hide tabs a member has no grant for
 * (e.g. Mercado → Vender for a plantas-only member) instead of a bare 403.
 */
export function podeVer(funcionalidade: Funcionalidade): boolean {
  if (!grupoContexto.value) return true
  return acessoDe(funcionalidade) !== null
}

/**
 * How a grant reads to a person. `perfil / gerenciar` is the super-grant
 * (= the creator everywhere); "perfil" alone would suggest it only edits the
 * group's page, so the label says what it really is. Everything else reads
 * as "funcionalidade / acesso".
 */
export function rotuloGrant(funcionalidade: string, acesso: string): string {
  if (funcionalidade === 'perfil' && acesso === 'gerenciar') return 'gestão do grupo (acesso total)'
  if (funcionalidade === 'compras') {
    return acesso === 'gerenciar'
      ? 'Compras do grupo / comprar em nome do grupo'
      : 'Compras do grupo / ver as compras'
  }
  return `${rotuloFuncionalidade(funcionalidade)} / ${acesso}`
}
/** Label for a funcionalidade in pickers (the super-grant gets its honest name). */
export function rotuloFuncionalidade(funcionalidade: string): string {
  if (funcionalidade === 'perfil') return 'gestão do grupo (acesso total)'
  if (funcionalidade === 'compras') return 'Compras do grupo'
  switch (funcionalidade) {
    case 'produtos': return 'Anúncios e vendas'
    case 'producao': return 'Produção'
    case 'financeiro': return 'Financeiro'
    case 'entrega_local': return 'Delivery'
    case 'entrega_correios': return 'Despachos'
    case 'entrega_retirada': return 'Retiradas'
    default: return funcionalidade
  }
}
/** One-line description of what each level of a funcionalidade unlocks. */
export function descricaoGrant(funcionalidade: string, acesso: string): string | null {
  if (funcionalidade === 'compras') {
    return acesso === 'gerenciar'
      ? 'Fecha pedidos em nome do grupo (no CNPJ), anexa comprovante, contesta e pede nota — e vê todas as compras do grupo.'
      : 'Vê as compras feitas em nome do grupo (sob a lente), sem agir nelas.'
  }
  return null
}

/** Creator of the grupo being acted as (creator-only actions). */
export function souCriador(): boolean {
  return !!grupoContexto.value && isCreator.value
}

/**
 * Separation of duties: `aprovar` is its own responsibility, so a plain
 * `gerenciar` grant does NOT confer it — only an explicit `aprovar` row, or
 * the can_manage short-circuit.
 */
export function podeAprovar(funcionalidade: Funcionalidade): boolean {
  if (!grupoContexto.value) return false
  if (canManage.value) return true
  return permissoes.value.some((p) => p.funcionalidade === funcionalidade && p.acesso === 'aprovar')
}

/**
 * Delivery hand-off on one of the `entrega_*` funcionalidades, mirroring the
 * server: `gerenciar` implies `entregar` (whoever manages a delivery surface
 * can also perform it), and can_manage short-circuits. Only meaningful in a
 * grupo lens — in the personal context the caller IS the seller and the
 * views gate on that directly.
 */
export function podeEntregar(funcionalidade: Funcionalidade): boolean {
  if (!grupoContexto.value) return false
  if (canManage.value) return true
  return permissoes.value.some(
    (p) => p.funcionalidade === funcionalidade && (p.acesso === 'entregar' || p.acesso === 'gerenciar'),
  )
}

/**
 * Re-fetch whenever the lens changes; `immediate` covers a hard page load.
 * `sync` so the "not loaded yet" state is visible in the same tick as the
 * lens switch — screens mounted right after setGrupoContexto() see
 * permissoesProntas === false instead of the previous lens's grants.
 */
watch(
  () => grupoContexto.value?.id ?? null,
  (grupoId) => { void carregar(grupoId) },
  { immediate: true, flush: 'sync' },
)
