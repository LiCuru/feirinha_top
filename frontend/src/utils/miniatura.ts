/**
 * Miniatura das fotos públicas nos cartões (D120, 2026-12-07).
 *
 * O servidor guarda, ao lado de cada foto pública, uma versão pequena com o
 * mesmo nome e o sufixo `_p` (API/src/services/content/miniatura.ts — mesma
 * regra de nome e as mesmas pastas daqui):
 *
 *     …/imagens/img_123_abc.jpg  →  …/imagens/img_123_abc_p.jpg
 *
 * O cartão do feed pede a miniatura; a página do anúncio e a tela cheia
 * continuam com a foto inteira. Foto antiga pode ainda não ter miniatura:
 * quando o pedido falha, `aoFalharMiniatura` troca pela foto inteira e o
 * endereço fica lembrado, para os outros cartões não tentarem de novo.
 */
const COM_MINIATURA = /^(https?:\/\/[^?#]+\/(?:imagens|federacao)\/[^/?#]+)\.(?:jpe?g|png|webp|gif)$/i
const semMiniatura = new Set<string>()

/** O endereço que o cartão deve pedir: a miniatura, quando a foto tem direito a uma; senão a própria foto. */
export function miniaturaDe(url: string | null | undefined): string {
  if (!url) return ''
  const m = COM_MINIATURA.exec(url)
  if (!m || m[1]!.endsWith('_p')) return url
  const mini = `${m[1]}_p.jpg`
  return semMiniatura.has(mini) ? url : mini
}

/** `@error` do <img> do cartão: a miniatura não existe — usa a foto inteira (uma vez só). */
export function aoFalharMiniatura(ev: Event, fotoInteira: string | null | undefined): void {
  const el = ev.target as HTMLImageElement | null
  if (!el || !fotoInteira || el.dataset.fotoInteira === '1') return
  const pedido = el.getAttribute('src') ?? ''
  if (pedido === fotoInteira) return
  semMiniatura.add(pedido)
  el.dataset.fotoInteira = '1'
  el.src = fotoInteira
}

/** Só para os testes. */
export function esquecerMiniaturasQueFalharam(): void { semMiniatura.clear() }
