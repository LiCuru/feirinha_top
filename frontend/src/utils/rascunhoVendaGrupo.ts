/**
 * Rascunho do "Vender pelo grupo" (D145, 2026-12-16): conectar a conta do
 * Melhor Envio obriga a sair do site e voltar. Antes de sair, o formulário
 * guarda aqui o que a pessoa digitou; na volta ele reabre preenchido.
 *
 * Fica no sessionStorage (só esta aba, apagado ao sair da conta) porque leva
 * CPF e chave Pix. Vale uma hora e é apagado assim que é lido.
 */
const CHAVE = 'grupo:vender:rascunho'
const CHAVE_VOLTA = 'grupo:vender:volta'
const VALIDADE_MS = 60 * 60 * 1000

export function guardarRascunhoVenda(grupoId: string, campos: Record<string, unknown>): boolean {
  try {
    sessionStorage.setItem(CHAVE, JSON.stringify({ grupoId, em: Date.now(), campos }))
    sessionStorage.setItem(CHAVE_VOLTA, grupoId)
    return true
  } catch { return false }
}

/** Lê e apaga. `null` quando não há rascunho deste grupo ou ele venceu. */
export function retomarRascunhoVenda(grupoId: string): Record<string, any> | null {
  try {
    const d = JSON.parse(sessionStorage.getItem(CHAVE) ?? 'null')
    if (!d || d.grupoId !== grupoId) return null
    sessionStorage.removeItem(CHAVE)
    sessionStorage.removeItem(CHAVE_VOLTA)
    return Date.now() - d.em <= VALIDADE_MS ? d.campos : null
  } catch { return null }
}

/** A saída para o Melhor Envio partiu do formulário de qual grupo? */
export function grupoEsperandoVolta(): string | null {
  try { return sessionStorage.getItem(CHAVE_VOLTA) } catch { return null }
}

/** Conexão começada em outro lugar (Configurações): a volta não é mais para o formulário. */
export function esquecerVolta(): void {
  try { sessionStorage.removeItem(CHAVE_VOLTA) } catch { /* nada guardado */ }
}

/** Marca que a página do grupo lê ao abrir (AtualizarGrupo) para reabrir o formulário. */
export function pedirFormularioAberto(grupoId: string): void {
  try { sessionStorage.setItem('grupo:abrirVenda', grupoId) } catch { /* a pessoa abre à mão */ }
}
