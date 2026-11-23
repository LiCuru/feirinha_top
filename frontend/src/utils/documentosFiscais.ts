// Validadores OFFLINE de documentos fiscais — espelho de
// API/src/services/fiscal/documentos.ts, para o formulário apontar o erro
// antes do PUT (o servidor valida de novo). Só DV e formato; nunca consulta.

export type PerfilFiscal = 'nao_contribuinte' | 'mei_dispensado_pf' | 'produtor_ie' | 'obrigado_sempre'

export function somenteDigitos(s: string | null | undefined): string {
  return (s ?? '').replace(/\D/g, '')
}

export function isValidCpf(cpf: string | null | undefined): boolean {
  const d = somenteDigitos(cpf)
  if (d.length !== 11) return false
  if (/^(\d)\1{10}$/.test(d)) return false
  const dv = (len: number): number => {
    let sum = 0
    for (let i = 0; i < len; i++) sum += Number(d[i]) * (len + 1 - i)
    const rest = (sum * 10) % 11
    return rest === 10 ? 0 : rest
  }
  return dv(9) === Number(d[9]) && dv(10) === Number(d[10])
}

export function formatarCpf(cpf: string | null | undefined): string {
  const d = somenteDigitos(cpf)
  if (d.length !== 11) return cpf ?? ''
  return `${d.slice(0, 3)}.${d.slice(3, 6)}.${d.slice(6, 9)}-${d.slice(9)}`
}

/** Máscara progressiva enquanto digita: 000.000.000-00 */
export function mascararCpfInput(raw: string): string {
  const d = somenteDigitos(raw).slice(0, 11)
  let out = d
  if (d.length > 3) out = `${d.slice(0, 3)}.${d.slice(3)}`
  if (d.length > 6) out = `${d.slice(0, 3)}.${d.slice(3, 6)}.${d.slice(6)}`
  if (d.length > 9) out = `${d.slice(0, 3)}.${d.slice(3, 6)}.${d.slice(6, 9)}-${d.slice(9)}`
  return out
}

export function isValidCnpj(cnpj: string | null | undefined): boolean {
  const d = somenteDigitos(cnpj)
  if (d.length !== 14) return false
  if (/^(\d)\1{13}$/.test(d)) return false
  const dv = (len: number): number => {
    const pesos = len === 12 ? [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2] : [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2]
    let sum = 0
    for (let i = 0; i < len; i++) sum += Number(d[i]) * (pesos[i] ?? 0)
    const rest = sum % 11
    return rest < 2 ? 0 : 11 - rest
  }
  return dv(12) === Number(d[12]) && dv(13) === Number(d[13])
}

export function formatarCnpj(cnpj: string | null | undefined): string {
  const d = somenteDigitos(cnpj)
  if (d.length !== 14) return cnpj ?? ''
  return `${d.slice(0, 2)}.${d.slice(2, 5)}.${d.slice(5, 8)}/${d.slice(8, 12)}-${d.slice(12)}`
}

/** Máscara progressiva enquanto digita: 00.000.000/0000-00 */
export function mascararCnpjInput(raw: string): string {
  const d = somenteDigitos(raw).slice(0, 14)
  let out = d
  if (d.length > 2) out = `${d.slice(0, 2)}.${d.slice(2)}`
  if (d.length > 5) out = `${d.slice(0, 2)}.${d.slice(2, 5)}.${d.slice(5)}`
  if (d.length > 8) out = `${d.slice(0, 2)}.${d.slice(2, 5)}.${d.slice(5, 8)}/${d.slice(8)}`
  if (d.length > 12) out = `${d.slice(0, 2)}.${d.slice(2, 5)}.${d.slice(5, 8)}/${d.slice(8, 12)}-${d.slice(12)}`
  return out
}

export const UFS = ['AC', 'AL', 'AP', 'AM', 'BA', 'CE', 'DF', 'ES', 'GO', 'MA', 'MT', 'MS', 'MG', 'PA', 'PB', 'PR', 'PE', 'PI', 'RJ', 'RN', 'RS', 'RO', 'RR', 'SC', 'SP', 'SE', 'TO'] as const

/** IE: PR com DV (SEFAZ-PR, 10 dígitos); demais UFs só comprimento 8–14. TODO DV por UF. */
export function isValidIE(uf: string | null | undefined, ie: string | null | undefined): boolean {
  const u = (uf ?? '').toUpperCase()
  if (!(UFS as readonly string[]).includes(u)) return false
  const d = somenteDigitos(ie)
  if (u === 'PR') {
    if (d.length !== 10) return false
    if (/^(\d)\1{9}$/.test(d)) return false
    const calc = (base: string, pesos: number[]): number => {
      let sum = 0
      for (let i = 0; i < base.length; i++) sum += Number(base[i]) * (pesos[i] ?? 0)
      const rest = sum % 11
      return rest < 2 ? 0 : 11 - rest
    }
    const dv1 = calc(d.slice(0, 8), [3, 2, 7, 6, 5, 4, 3, 2])
    const dv2 = calc(d.slice(0, 8) + String(dv1), [4, 3, 2, 7, 6, 5, 4, 3, 2])
    return dv1 === Number(d[8]) && dv2 === Number(d[9])
  }
  return d.length >= 8 && d.length <= 14
}

/** Mesma derivação do servidor (FiscalService.derivarPerfil). */
export function derivarPerfil(d: { cnpj?: string | null; mei?: boolean | null; inscricaoEstadual?: string | null }): PerfilFiscal {
  const cnpj = somenteDigitos(d.cnpj)
  const ie = somenteDigitos(d.inscricaoEstadual)
  if (cnpj) return d.mei ? 'mei_dispensado_pf' : 'obrigado_sempre'
  if (ie) return 'produtor_ie'
  return 'nao_contribuinte'
}

export const PERFIL_FISCAL_LABEL: Record<PerfilFiscal, string> = {
  nao_contribuinte: 'Sem nota fiscal (só CPF)',
  mei_dispensado_pf: 'MEI — nota quando o comprador pedir ou for empresa',
  produtor_ie: 'Produtor rural com Inscrição Estadual — nota de produtor',
  obrigado_sempre: 'CNPJ — nota fiscal em toda venda',
}

/** Texto fixo D30, abaixo da pergunta "Qual destes você tem?". */
export const TEXTO_D30 =
  'Você é responsável pelos seus tributos e pela emissão da nota fiscal. A plataforma não emite nota de produto, não recolhe e não calcula imposto. Se você tem CNPJ ou Inscrição Estadual, vai precisar anexar a nota nos pedidos.'
