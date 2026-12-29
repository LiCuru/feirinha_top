/**
 * O aviso de ativação da verificação em duas etapas (D166) é aberto
 * em main.ts. Quem for recarregar a página logo depois (criar grupo entra
 * direto na lente dele) espera aqui a pessoa fechar o aviso: a recarga levava
 * a janela junto antes de ela conseguir ler (2026-12-27).
 */
let aberto: Promise<void> | null = null

/** Marca o aviso como aberto. Chamar o retorno quando ele fechar. */
export function abrirAvisoDoisFatores(): () => void {
  let resolver = () => {}
  const este = new Promise<void>((r) => { resolver = r })
  aberto = este
  return () => {
    if (aberto === este) aberto = null
    resolver()
  }
}

/** Resolve na hora se não há aviso aberto; senão, quando a pessoa o fechar. */
export function esperarAvisoDoisFatores(): Promise<void> {
  return aberto ?? Promise.resolve()
}
