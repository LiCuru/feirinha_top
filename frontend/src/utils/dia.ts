/**
 * Dia escolhido num seletor de data (2026-10-27).
 *
 * O n-date-picker (tipo "date") devolve o dia tocado COM a hora de agora
 * quando o campo estava vazio — por exemplo, depois de "Tudo" ou de limpar
 * o campo. Um filtro "Início = 27/10" montado às 17:30 deixava de fora a
 * manhã do dia 27, e "Fim = 27/10" avançava até as 17:30 do dia 28. Os
 * recortes comparam com a meia-noite local, então todo valor que vem do
 * seletor passa por aqui antes de ser usado.
 */
export function inicioDoDia(ms: number | null | undefined): number | null {
  if (ms == null) return null
  const d = new Date(ms)
  d.setHours(0, 0, 0, 0)
  return d.getTime()
}
