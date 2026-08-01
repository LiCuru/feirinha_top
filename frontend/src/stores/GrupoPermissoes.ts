import { ref, watch } from 'vue'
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

/** The funcionalidades that can be granted at the grupo level. */
export type Funcionalidade =
  | 'plantas' | 'pessoas' | 'produtos' | 'financeiro' | 'perfil'
  | 'entrega_local' | 'entrega_correios' | 'entrega_retirada'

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
export const permissoesLoading = ref(false)
/** Flips true once a load settles, so tags can stay hidden until we know. */
export const permissoesCarregadas = ref(false)

async function carregar(grupoId: string | null): Promise<void> {
  if (!grupoId) {
    permissoes.value = []
    canManage.value = false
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
    } else {
      // A failed read must not read as "you may manage this" — fail closed.
      permissoes.value = []
      canManage.value = false
    }
  } catch {
    permissoes.value = []
    canManage.value = false
  } finally {
    permissoesLoading.value = false
    permissoesCarregadas.value = true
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
  if (minhas.some((p) => p.acesso === 'visualizar' || p.acesso === 'aprovar')) return 'visualizar'
  return null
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

/** Re-fetch whenever the lens changes; `immediate` covers a hard page load. */
watch(
  () => grupoContexto.value?.id ?? null,
  (grupoId) => { void carregar(grupoId) },
  { immediate: true },
)
