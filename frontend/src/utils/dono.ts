import { grupoContexto } from '../stores/GrupoContexto'

/**
 * "De quem é" (D42): a pessoa do grupo dona de uma produção, no formato que
 * o PessoaAvatar desenha — foto (ou iniciais) + nome, com link ao perfil
 * quando a pessoa tem conta. Sem dona, a produção é do grupo: logo e nome
 * do grupo da lente, sem link (2026-10-14).
 */
export interface DonoRef {
  id?: string
  nome: string
  sem_conta?: boolean
  usuario?: { username_slug?: string | null; avatar_url?: string | null; nome?: string | null } | null
}

export function donoOuGrupo(r?: DonoRef | null): DonoRef {
  if (r) return r
  const g = grupoContexto.value
  const nome = g?.nome?.trim() || 'do grupo'
  return { id: 'grupo', nome, usuario: { username_slug: null, avatar_url: g?.logo_url ?? null, nome } }
}
