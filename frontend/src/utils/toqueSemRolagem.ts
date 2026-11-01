/**
 * "A tela está rolando?" — para um toque não virar clique por engano
 * (2026-10-31). Ao rolar a vitrine com impulso e encostar o dedo para parar,
 * o dedo desce e sobe no mesmo ponto da tela (a página é que se moveu): o
 * detector de toque por ponteiro do ProdutoCard contava isso como toque e
 * abria o produto. O navegador já descarta o `click` nesse caso; o
 * pointerdown/pointerup não.
 *
 * Um único listener de `scroll` em captura (pega a janela e qualquer
 * contêiner rolável) marca "rolando" e desmarca 150 ms depois do último
 * evento. setTimeout em vez de comparar horários: navegadores com proteção
 * de privacidade arredondam `performance.now()`.
 */
const QUIETO_MS = 150

let rolando = false
let geracao = 0
let timer: ReturnType<typeof setTimeout> | null = null
let instalado = false

function onScroll() {
  rolando = true
  geracao++
  if (timer) clearTimeout(timer)
  timer = setTimeout(() => { rolando = false; timer = null }, QUIETO_MS)
}

function instalar() {
  if (instalado || typeof document === 'undefined') return
  instalado = true
  document.addEventListener('scroll', onScroll, { capture: true, passive: true })
}

/** A página (ou um contêiner) rolou há menos de 150 ms. */
export function rolandoAgora(): boolean {
  instalar()
  return rolando
}

/**
 * Marca do início de um toque: `toqueValido(marca)` no fim diz se foi um
 * toque de verdade — a tela não estava rolando quando o dedo encostou e
 * não rolou enquanto ele estava lá.
 */
export function inicioDoToque(): { geracao: number; rolando: boolean } {
  instalar()
  return { geracao, rolando }
}
export function toqueValido(marca: { geracao: number; rolando: boolean }): boolean {
  return !marca.rolando && marca.geracao === geracao
}

/** Só para testes. */
export function _simularRolagem() { onScroll() }
export function _resetRolagem() {
  if (timer) clearTimeout(timer)
  timer = null
  rolando = false
}
