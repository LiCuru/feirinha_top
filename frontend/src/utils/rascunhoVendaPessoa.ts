/**
 * Rascunho do "Quero vender" da pessoa (D159, 2026-12-20): o mesmo desenho do
 * rascunho do grupo (rascunhoVendaGrupo.ts). Conectar a conta do Melhor Envio
 * obriga a sair do site e voltar; antes de sair o formulário guarda aqui o que
 * foi digitado e de qual tela a pessoa saiu, e na volta reabre preenchido.
 *
 * Fica no sessionStorage (só esta aba, apagado ao sair da conta) porque leva
 * CPF e chave Pix. Vale uma hora e é apagado assim que é lido.
 */
const CHAVE = 'pessoa:vender:rascunho'
const CHAVE_VOLTA = 'pessoa:vender:volta'
const VALIDADE_MS = 60 * 60 * 1000

/** `voltarPara`: caminho da tela onde o formulário estava aberto (ex.: /perfil). */
export function guardarRascunhoPessoa(campos: Record<string, unknown>, voltarPara: string): boolean {
  try {
    sessionStorage.setItem(CHAVE, JSON.stringify({ em: Date.now(), campos }))
    sessionStorage.setItem(CHAVE_VOLTA, voltarPara)
    return true
  } catch { return false }
}

/** Lê e apaga. `null` quando não há rascunho ou ele venceu. */
export function retomarRascunhoPessoa(): Record<string, any> | null {
  try {
    const d = JSON.parse(sessionStorage.getItem(CHAVE) ?? 'null')
    if (!d) return null
    sessionStorage.removeItem(CHAVE)
    sessionStorage.removeItem(CHAVE_VOLTA)
    return Date.now() - d.em <= VALIDADE_MS ? d.campos : null
  } catch { return null }
}

/** A saída para o Melhor Envio partiu do "Quero vender"? Devolve a tela para onde voltar. */
export function pessoaEsperandoVolta(): string | null {
  try {
    const v = sessionStorage.getItem(CHAVE_VOLTA)
    // Só caminho do próprio site: nada de endereço de fora guardado aqui.
    return v && v.startsWith('/') && !v.startsWith('//') ? v : null
  } catch { return null }
}

/** Conexão começada em outro lugar (Configurações): a volta não é mais para o formulário. */
export function esquecerVoltaPessoa(): void {
  try { sessionStorage.removeItem(CHAVE_VOLTA) } catch { /* nada guardado */ }
}
