import { AUTENTICA_POR_COOKIE } from '../environment/environment'

/**
 * Como um pedido feito com `fetch` direto (fora de utils/api.ts) leva a sessão.
 *
 * Produção (cookie httpOnly): NÃO vai cabeçalho Authorization — a tela nem tem
 * o token, só a marca "logada" — e o navegador manda o cookie porque o pedido
 * sai com `credentials: 'include'`.
 * Desenvolvimento (túnel): o token do localStorage vai como Bearer.
 *
 * Revisão de 2026-12-21 (A07-1): vários pedidos montavam
 * `Authorization: Bearer ${authStore.sessionToken}` à mão. Em produção, depois
 * de recarregar a página, esse valor é a palavra "cookie": o servidor recusava
 * (e o "Sair" não encerrava a sessão). Todo pedido direto usa estas duas peças.
 */
export function cabecalhoDeSessao(): Record<string, string> {
  if (AUTENTICA_POR_COOKIE) return {}
  const token = localStorage.getItem('sessionToken')
  return token ? { Authorization: `Bearer ${token}` } : {}
}

export const CREDENCIAIS_DA_SESSAO: RequestCredentials = AUTENTICA_POR_COOKIE ? 'include' : 'same-origin'
