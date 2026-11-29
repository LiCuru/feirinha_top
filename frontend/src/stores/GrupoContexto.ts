import { ref } from 'vue'

/**
 * The "lens" context: who the user is currently acting as — themselves
 * (null) or one of their grupos. The user never stops being logged in as
 * themselves; this only tells the API (via the `x-grupo-contexto` header,
 * injected in utils/api.ts) to serve/write the grupo's data instead of the
 * personal one. Authorization happens server-side against the grupo-level
 * grant system on every request.
 *
 * Persisted in localStorage so the lens survives reloads; cleared on logout.
 */
export interface GrupoContexto {
  id: string
  nome: string
  /** Logo do grupo (opcional) — para o avatar do topo e do seletor. */
  logo_url?: string | null
  /**
   * D79 (2026-11-01): lente de CONSULTA — o grupo da plataforma visto por quem
   * não é membro (prestação de contas). Só a aba de Finanças existe; nada se
   * gerencia. O servidor decide o mesmo pela regra dele; esta marca só diz ao
   * TopMenu e ao MinhasPlantas o que desenhar.
   */
  consulta?: boolean
}

const STORAGE_KEY = 'grupoContexto'

function load(): GrupoContexto | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    const parsed = raw ? JSON.parse(raw) : null
    return parsed && typeof parsed.id === 'string' ? parsed : null
  } catch {
    return null
  }
}

export const grupoContexto = ref<GrupoContexto | null>(load())

export function setGrupoContexto(ctx: GrupoContexto | null): void {
  grupoContexto.value = ctx
  if (ctx) localStorage.setItem(STORAGE_KEY, JSON.stringify(ctx))
  else localStorage.removeItem(STORAGE_KEY)
}

/**
 * Nome ou logo do grupo mudaram numa tela do grupo: se a lente está NESSE
 * grupo, a tarja "Atuando como <nome>" e o avatar do topo acompanham na hora
 * (2026-10-10). Antes o contexto guardava o nome de quando a lente foi
 * ligada e só mudava ao trocar de lente.
 */
export function sincronizarContextoDoGrupo(id: string, dados: { nome?: string | null; logo_url?: string | null }): void {
  const atual = grupoContexto.value
  if (!atual || atual.id !== id) return
  const nome = dados.nome?.trim() || atual.nome
  const logo_url = dados.logo_url !== undefined ? dados.logo_url : atual.logo_url
  if (nome === atual.nome && logo_url === atual.logo_url) return
  setGrupoContexto({ ...atual, nome, logo_url })
}

/** Read straight from the ref — used by the api util to stamp the header. */
export function getGrupoContextoId(): string | null {
  return grupoContexto.value?.id ?? null
}
