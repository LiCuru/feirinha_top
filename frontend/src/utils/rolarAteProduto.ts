import { nextTick } from 'vue'

/**
 * Rola a vitrine até o card de um anúncio (`[data-produto-id]`).
 *
 * Usado na volta do login: quem tocou "Entrar para comprar" numa vitrine
 * (pessoa ou grupo) volta para a MESMA vitrine, já logada, com o anúncio que
 * tocou na tela — e não para uma página solta do produto.
 *
 * A lista carrega assíncrona e as fotos reflowam o layout ao decodificar,
 * então espera o card existir em vez de assumir o primeiro paint; desiste em
 * silêncio se ele não aparecer (anúncio removido, por exemplo). Mesmo padrão
 * do Mercado e da vitrine da tela de entrada.
 */
export async function rolarAteProduto(produtoId: string): Promise<boolean> {
  for (let tentativa = 0; tentativa < 20; tentativa++) {
    await nextTick()
    const el = document.querySelector(`[data-produto-id="${CSS.escape(produtoId)}"]`)
    if (el) {
      // `auto`, não `smooth`: é restauração, não gesto.
      el.scrollIntoView({ block: 'center', behavior: 'auto' })
      return true
    }
    await new Promise((r) => setTimeout(r, 100))
  }
  return false
}
