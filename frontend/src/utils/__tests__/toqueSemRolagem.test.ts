import { describe, it, expect, beforeEach, vi, afterEach } from 'vitest'
import { rolandoAgora, inicioDoToque, toqueValido, _resetRolagem } from '../toqueSemRolagem'

// 2026-10-31: encostar o dedo para parar a rolagem da vitrine abria o produto.
describe('toqueSemRolagem', () => {
  beforeEach(() => { vi.useFakeTimers(); _resetRolagem() })
  afterEach(() => { vi.useRealTimers() })

  const rolar = () => document.dispatchEvent(new Event('scroll'))

  it('toque com a tela parada vale', () => {
    const m = inicioDoToque()
    expect(toqueValido(m)).toBe(true)
  })

  it('dedo que encosta com a tela ainda rolando não vale', () => {
    rolandoAgora() // instala o listener
    rolar()
    const m = inicioDoToque()
    expect(toqueValido(m)).toBe(false)
  })

  it('rolagem enquanto o dedo está na tela invalida o toque', () => {
    const m = inicioDoToque()
    rolar()
    expect(toqueValido(m)).toBe(false)
  })

  it('150 ms depois da última rolagem, toque volta a valer; rolagem de contêiner também conta', () => {
    rolandoAgora()
    const div = document.createElement('div')
    document.body.appendChild(div)
    div.dispatchEvent(new Event('scroll')) // não borbulha: só a captura pega
    expect(rolandoAgora()).toBe(true)
    vi.advanceTimersByTime(160)
    expect(rolandoAgora()).toBe(false)
    expect(toqueValido(inicioDoToque())).toBe(true)
  })
})
