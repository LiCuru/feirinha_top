/**
 * Leitura guardada (2026-12-18) — as abas de administração abrem na hora.
 *
 * As telas de Moderação, Segurança, Textos legais e Mensalidades buscavam
 * tudo no servidor a cada abertura, e a pessoa esperava olhando o "carregando".
 * Aqui a última resposta boa de cada leitura fica guardada na memória do
 * aparelho (só enquanto o app está aberto; nada vai para o disco). Ao abrir a
 * aba, a tela é preenchida com o que está guardado e, em seguida, confere com
 * o servidor em silêncio — o que mudou aparece sozinho, sem trocar a tela pelo
 * "carregando".
 *
 * A pré-carga (router.ts) faz essas leituras em segundo plano logo depois de
 * o app abrir, para a PRIMEIRA abertura da aba também ser imediata.
 *
 * O que fica guardado é de quem está logado: `esquecerLeituras()` apaga tudo
 * na saída da conta (AuthStore.logout).
 */
import { api } from './api'

export type Buscar = (url: string) => Promise<Response>

const guardadas = new Map<string, { status: number; corpo: string }>()

/** Busca no servidor e guarda a resposta boa. É o `buscar` de sempre. */
export const buscarEGuardar: Buscar = async (url) => {
  const r = await api.get(url)
  if (r.ok && typeof r.clone === 'function') {
    try { guardadas.set(url, { status: r.status, corpo: await r.clone().text() }) } catch { /* guardar é só otimização */ }
  }
  return r
}

/** Devolve o que está guardado, sem ir ao servidor. Sem nada guardado, responde "não deu". */
export const buscarNoGuardado: Buscar = async (url) => {
  const g = guardadas.get(url)
  if (!g) return new Response('null', { status: 504 })
  return new Response(g.corpo, { status: 200, headers: { 'Content-Type': 'application/json' } })
}

export function temGuardado(urls: string[]): boolean {
  return urls.length > 0 && urls.every((u) => guardadas.has(u))
}

/**
 * Abre uma lista: com tudo guardado, preenche a tela na hora e depois confere
 * com o servidor em silêncio; sem isso, carrega do jeito de sempre.
 * `carregar(silencioso, buscar)` é a função de carga da tela.
 */
export async function abrirComGuardado(urls: string[], carregar: (silencioso: boolean, buscar: Buscar) => Promise<unknown>): Promise<void> {
  if (temGuardado(urls)) {
    await carregar(true, buscarNoGuardado)
    await carregar(true, buscarEGuardar)
  } else {
    await carregar(false, buscarEGuardar)
  }
}

/** Pré-carga: lê em segundo plano o que ainda não está guardado. Falha é ignorada. */
export async function anteciparLeituras(urls: string[]): Promise<void> {
  await Promise.all(urls.filter((u) => !guardadas.has(u)).map((u) => buscarEGuardar(u).catch(() => null)))
}

export function esquecerLeituras(): void { guardadas.clear() }

/** As leituras que cada aba de administração faz ao abrir (as mesmas das telas). */
export const MENSALIDADES_POR_PAGINA = 5
export function urlComprovantesMensalidade(status: 'pendente' | 'conferidos', pagina: number): string {
  return `/auth/plataforma/mensalidades/comprovantes?status=${status}&pagina=${pagina}&por_pagina=${MENSALIDADES_POR_PAGINA}`
}
export const LEITURAS_DE_ABERTURA = {
  moderacao: {
    vendedores: ['/auth/vendedor/autorizacao'],
    identidades: ['/auth/moderacao/identidades?status=pendente'],
    grupos: ['/auth/grupo-vendedor/autorizacao'],
    sementes: ['/auth/sementes/autorizacao'],
    denuncias: ['/auth/denuncias'],
    denunciasUsuarios: ['/auth/denuncias-usuarios', '/auth/moderacao/usuarios/suspensos', '/auth/moderacao/usuarios/quarentena'],
    vendasSemNota: ['/auth/moderacao/vendas-sem-nota'],
    atrasos: ['/auth/moderacao/repasses-atrasados'],
  },
  mensalidades: ['/auth/plataforma/mensalidades', urlComprovantesMensalidade('pendente', 1), urlComprovantesMensalidade('conferidos', 1)],
  termos: ['/admin/terms/termos/history', '/admin/terms/politica/history'],
} as const
