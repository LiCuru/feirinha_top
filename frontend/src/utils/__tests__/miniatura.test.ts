import { describe, it, expect, beforeEach } from 'vitest'
import { miniaturaDe, aoFalharMiniatura, esquecerMiniaturasQueFalharam } from '../miniatura'

// D120 (2026-12-07): os cartões do feed pedem a versão pequena da foto.
const FOTO = 'https://cdn.exemplo.org/imagens/img_1_2_abc.jpg'
const MINI = 'https://cdn.exemplo.org/imagens/img_1_2_abc_p.jpg'

beforeEach(() => esquecerMiniaturasQueFalharam())

describe('miniaturaDe', () => {
  it('foto pública do acervo → mesmo nome com _p.jpg', () => {
    expect(miniaturaDe(FOTO)).toBe(MINI)
    expect(miniaturaDe('https://cdn.exemplo.org/federacao/f-uuid.jpg')).toBe('https://cdn.exemplo.org/federacao/f-uuid_p.jpg')
    expect(miniaturaDe('https://cdn.exemplo.org/imagens/antiga.PNG')).toBe('https://cdn.exemplo.org/imagens/antiga_p.jpg')
  })

  it('o que não tem miniatura fica como está', () => {
    for (const url of [
      'https://i.ytimg.com/vi/abc/hqdefault.jpg',          // capa de vídeo
      'data:image/svg+xml,%3Csvg%3E%3C/svg%3E',            // enfeite do seed
      'https://cdn.exemplo.org/seed-enfeite/tomate.jpg',   // outra pasta
      'https://cdn.exemplo.org/imagens/a.jpg?v=2',         // com parâmetros
      MINI,                                                // já é a miniatura
    ]) expect(miniaturaDe(url)).toBe(url)
    expect(miniaturaDe(null)).toBe('')
    expect(miniaturaDe(undefined)).toBe('')
  })
})

describe('aoFalharMiniatura', () => {
  it('troca pela foto inteira, uma vez só, e lembra para os outros cartões', () => {
    const img = document.createElement('img')
    img.setAttribute('src', MINI)
    aoFalharMiniatura({ target: img } as unknown as Event, FOTO)
    expect(img.getAttribute('src')).toBe(FOTO)
    expect(miniaturaDe(FOTO)).toBe(FOTO)

    // A foto inteira também falhou: não entra em laço.
    img.setAttribute('src', 'outra-coisa')
    aoFalharMiniatura({ target: img } as unknown as Event, FOTO)
    expect(img.getAttribute('src')).toBe('outra-coisa')
  })

  it('erro numa foto que já era a inteira não faz nada', () => {
    const img = document.createElement('img')
    img.setAttribute('src', FOTO)
    aoFalharMiniatura({ target: img } as unknown as Event, FOTO)
    expect(img.getAttribute('src')).toBe(FOTO)
    expect(miniaturaDe(FOTO)).toBe(MINI)
  })
})
