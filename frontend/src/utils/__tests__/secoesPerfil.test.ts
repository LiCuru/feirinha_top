import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { irParaSecaoAoChegar } from '../secoesPerfil'

// 2026-12-27: os blocos de cima carregam depois e empurram a seção.
describe('irParaSecaoAoChegar', () => {
  let topo = 0
  const rolar = vi.fn(() => { topo = 32 })
  function criar() {
    const h = document.createElement('h2')
    h.id = 'senha'
    h.scrollIntoView = rolar
    h.getBoundingClientRect = () => ({ top: topo }) as DOMRect
    document.body.append(h)
  }
  beforeEach(() => { vi.useFakeTimers(); rolar.mockClear(); topo = 900 })
  afterEach(() => { vi.runAllTimers(); vi.useRealTimers(); document.body.innerHTML = '' })

  it('espera a seção existir e volta a ela quando o que está acima cresce', () => {
    irParaSecaoAoChegar('senha')
    expect(rolar).not.toHaveBeenCalled()
    criar()
    vi.advanceTimersByTime(300)
    expect(rolar).toHaveBeenCalledTimes(1)
    topo = 500
    vi.advanceTimersByTime(100)
    expect(rolar).toHaveBeenCalledTimes(2)
  })

  it.each(['touchstart', 'wheel', 'keydown'])('para no primeiro gesto da pessoa (%s)', (gesto) => {
    criar()
    irParaSecaoAoChegar('senha')
    window.dispatchEvent(new Event(gesto))
    topo = 500
    vi.advanceTimersByTime(1000)
    expect(rolar).toHaveBeenCalledTimes(1)
  })

  it('desiste depois do tempo', () => {
    criar()
    irParaSecaoAoChegar('senha')
    vi.advanceTimersByTime(7000)
    topo = 500
    vi.advanceTimersByTime(1000)
    expect(rolar).toHaveBeenCalledTimes(1)
  })
})
