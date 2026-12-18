/**
 * "Novo desde a última vez que você abriu" (2026-12-18).
 *
 * As abas Trocas e Reembolsos da Segurança são um histórico dos últimos 90
 * dias, sem estado de "resolvido". Acender o botão sempre que a lista tem algo
 * deixaria o âmbar aceso por três meses. Aqui o que conta é o que CHEGOU
 * depois da última vez em que a pessoa abriu aquela aba: abriu, apagou.
 *
 * A marca ("vi até aqui") fica no próprio aparelho (localStorage), separada
 * por conta e por aba. Não vai ao servidor: celular e computador têm marcas
 * separadas, e limpar os dados do navegador reacende tudo uma vez.
 */
const chaveDe = (usuarioId: string, aba: string) => `seguranca-visto:${usuarioId}:${aba}`

export function lerVisto(usuarioId: string, aba: string): string | null {
  try { return localStorage.getItem(chaveDe(usuarioId, aba)) } catch { return null }
}

export function marcarVisto(usuarioId: string, aba: string, quando: Date = new Date()): string {
  const iso = quando.toISOString()
  try { localStorage.setItem(chaveDe(usuarioId, aba), iso) } catch { /* sem armazenamento: o âmbar só não apaga */ }
  return iso
}

/** Quantas das datas são posteriores à marca. Sem marca, todas contam; data vazia não conta. */
export function novosDesde(datas: Array<string | null | undefined>, visto: string | null): number {
  const corte = visto ? Date.parse(visto) : NaN
  return datas.filter((d) => {
    if (!d) return false
    const t = Date.parse(d)
    return Number.isFinite(t) && (!Number.isFinite(corte) || t > corte)
  }).length
}
