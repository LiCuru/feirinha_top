/**
 * Feed que cresce com o botão "Ver mais" (2026-12-07), no Mercado logado e na
 * vitrine deslogada. A API entrega um lote por vez (`page` = número do lote);
 * a tela vai juntando os lotes em vez de trocar de página.
 */
export const TAMANHO_DO_LOTE = 24
/** A vitrine lê no máximo 500 anúncios no servidor: mais lotes que isto não existem. */
export const MAX_LOTES = Math.ceil(500 / TAMANHO_DO_LOTE)

/**
 * Junta um lote ao que já está na tela. Entre um lote e outro a lista pode
 * andar (entrou um anúncio novo no topo): o mesmo anúncio viria de novo no
 * lote seguinte. Repetido não entra.
 */
export function juntarSemRepetir<T extends { id: string }>(naTela: T[], lote: T[]): T[] {
  const vistos = new Set(naTela.map((p) => p.id))
  const out = naTela.slice()
  for (const p of lote) {
    if (vistos.has(p.id)) continue
    vistos.add(p.id)
    out.push(p)
  }
  return out
}

/** Quantos lotes reabrir a partir de um valor lembrado (sessionStorage): inteiro entre 1 e MAX_LOTES. */
export function lotesLembrados(v: unknown): number {
  const n = Math.floor(Number(v))
  return Number.isFinite(n) && n >= 1 ? Math.min(n, MAX_LOTES) : 1
}
