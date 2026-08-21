/**
 * Máscara "de centavos" dos campos de quantidade/preço do anúncio: sempre
 * vírgula + duas casas, preenchida pela direita conforme se digita.
 *   "1" → 0,01 · "12" → 0,12 · "1250" → 12,50 · "" → (vazio)
 */
export function formatarCentavos(centavos: number): string {
  const inteiro = Math.floor(centavos / 100)
  const frac = centavos % 100
  return `${inteiro},${String(frac).padStart(2, '0')}`
}

export function numeroParaCentavos(v: number | null | undefined): number | null {
  if (v === null || v === undefined || Number.isNaN(v)) return null
  return Math.round(v * 100)
}

export function formatarNumero(v: number | null | undefined): string {
  const c = numeroParaCentavos(v)
  return c === null ? '' : formatarCentavos(c)
}

/** Só os dígitos do que foi digitado/colado, sem zeros à esquerda. */
export function extrairDigitos(texto: string): string {
  return (texto ?? '').replace(/\D/g, '').replace(/^0+(?=\d)/, '')
}

export function digitosParaNumero(digitos: string): number | null {
  return digitos === '' ? null : Number(digitos) / 100
}

/** Texto cru do input → { display mascarado, valor numérico }. */
export function aplicarMascara(texto: string): { display: string; valor: number | null } {
  const d = extrairDigitos(texto)
  return { display: d === '' ? '' : formatarCentavos(Number(d)), valor: digitosParaNumero(d) }
}
