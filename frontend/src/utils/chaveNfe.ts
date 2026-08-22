// Chave de acesso da NF-e/NFC-e (44 dígitos) — espelho de
// API/src/services/fiscal/documentos.ts (parseChaveNFe). DV módulo 11 para
// apontar erro de digitação antes do POST; o servidor confere de novo (e
// também UF, emitente e modelo).

export interface ChaveNfe {
  chave: string
  uf: string | null
  anoMes: string
  emitente: string
  modelo: string
  numero: string
  dvValido: boolean
}

const IBGE_UF: Record<string, string> = {
  '12': 'AC', '27': 'AL', '16': 'AP', '13': 'AM', '29': 'BA', '23': 'CE', '53': 'DF', '32': 'ES', '52': 'GO',
  '21': 'MA', '51': 'MT', '50': 'MS', '31': 'MG', '15': 'PA', '25': 'PB', '41': 'PR', '26': 'PE', '22': 'PI',
  '33': 'RJ', '24': 'RN', '43': 'RS', '11': 'RO', '14': 'RR', '42': 'SC', '35': 'SP', '28': 'SE', '17': 'TO',
}

export function somenteDigitosChave(raw: string | null | undefined): string {
  return (raw ?? '').replace(/\D/g, '').slice(0, 44)
}

export function parseChaveNfe(raw: string | null | undefined): ChaveNfe | null {
  const chave = somenteDigitosChave(raw)
  if (chave.length !== 44) return null
  let peso = 2, sum = 0
  for (let i = 42; i >= 0; i--) {
    sum += Number(chave[i]) * peso
    peso = peso === 9 ? 2 : peso + 1
  }
  const rest = sum % 11
  const dv = rest < 2 ? 0 : 11 - rest
  return {
    chave,
    uf: IBGE_UF[chave.slice(0, 2)] ?? null,
    anoMes: chave.slice(2, 6),
    emitente: chave.slice(6, 20),
    modelo: chave.slice(20, 22),
    numero: chave.slice(25, 34),
    dvValido: dv === Number(chave[43]),
  }
}

/** Grupos de 4 dígitos (como impresso no DANFE). */
export function formatarChaveNfe(raw: string | null | undefined): string {
  return somenteDigitosChave(raw).replace(/(\d{4})(?=\d)/g, '$1 ')
}

/** Mensagem de erro local ou null quando a chave está bem-formada. */
export function erroChaveNfe(raw: string): string | null {
  const d = somenteDigitosChave(raw)
  if (!d) return null
  if (d.length < 44) return `Faltam ${44 - d.length} dígito(s) — a chave tem 44`
  const p = parseChaveNfe(d)!
  if (!p.dvValido) return 'Dígito verificador não confere — confira os 44 dígitos'
  if (p.modelo !== '55' && p.modelo !== '65') return 'A chave precisa ser de NF-e (55) ou NFC-e (65)'
  return null
}
