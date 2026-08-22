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

/** Effective level on a surface. `null` = no access at all. */
export type NivelAcesso = 'gerenciar' | 'visualizar' | null

interface Permissao {
  funcionalidade: string
  acesso: string
}

const permissoes = ref<Permissao[]>([])
const canManage = ref(false)
const isCreator = ref(false)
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

async function carregar(grupoId: string | null): Promise<void> {
  if (!grupoId) {
    permissoes.value = []
    canManage.value = false
    isCreator.value = false
    carregadoPara.value = null
    permissoesCarregadas.value = true
    return
  }
  permissoesLoading.value = true
  permissoesCarregadas.value = false
  try {
    const res = await api.get(`/auth/grupos/${grupoId}/minhas-permissoes`)
    if (res.ok) {
      const data = await res.json()
      permissoes.value = Array.isArray(data?.permissoes) ? data.permissoes : []
      canManage.value = data?.can_manage === true
      isCreator.value = data?.is_creator === true
    } else {
      // A failed read must not read as "you may manage this" — fail closed.
      permissoes.value = []
      canManage.value = false
      isCreator.value = false
    }
  } catch {
    permissoes.value = []
    canManage.value = false
    isCreator.value = false
  } finally {
    // A slower, older load must not overwrite a newer lens's answer.
    if ((grupoContexto.value?.id ?? null) === grupoId) {
      carregadoPara.value = grupoId
      permissoesLoading.value = false
      permissoesCarregadas.value = true
    }
  }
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
  return `${funcionalidade} / ${acesso}`
}
/** Label for a funcionalidade in pickers (the super-grant gets its honest name). */
export function rotuloFuncionalidade(funcionalidade: string): string {
  if (funcionalidade === 'perfil') return 'gestão do grupo (acesso total)'
  if (funcionalidade === 'compras') return 'Compras do grupo'
  return funcionalidade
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
