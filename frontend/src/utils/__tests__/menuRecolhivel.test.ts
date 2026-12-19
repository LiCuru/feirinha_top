import { describe, it, expect } from 'vitest'
import { decidirMenu, LIMIAR_PX, ZONA_TOPO_PX } from '../menuRecolhivel'

const base = { max: 2000, ultimoTop: 500, recolhido: false, alturaMenu: 60 }
const acao = (e: Parameters<typeof decidirMenu>[0]) => decidirMenu(e).acao

describe('decidirMenu', () => {
  it('recolhe ao rolar para baixo além do limiar', () => {
    expect(decidirMenu({ ...base, top: 500 + LIMIAR_PX })).toEqual({ acao: 'recolher', referencia: 500 + LIMIAR_PX })
  })

  it('ignora movimentos menores que o limiar e mantém a referência (acumulam)', () => {
    expect(decidirMenu({ ...base, top: 500 + LIMIAR_PX - 1 })).toEqual({ acao: null, referencia: 500 })
    expect(decidirMenu({ ...base, top: 500 - LIMIAR_PX + 1, recolhido: true })).toEqual({ acao: null, referencia: 500 })
  })

  it('mostra ao rolar para cima quando está recolhido', () => {
    expect(acao({ ...base, top: 480, recolhido: true })).toBe('mostrar')
  })

  it('sem trocar de estado, a referência segue o scroll', () => {
    // Subiu 300px com o menu já visível: nada muda, mas a referência vem junto —
    // senão descer os mesmos 300px depois leria como delta zero.
    expect(decidirMenu({ ...base, top: 200, recolhido: false })).toEqual({ acao: null, referencia: 200 })
    expect(decidirMenu({ ...base, top: 600, recolhido: true })).toEqual({ acao: null, referencia: 600 })
    expect(decidirMenu({ ...base, ultimoTop: 200, top: 500 })).toEqual({ acao: 'recolher', referencia: 500 })
  })

  it('perto do topo sempre mostra', () => {
    expect(acao({ ...base, top: ZONA_TOPO_PX, ultimoTop: 0, recolhido: true })).toBe('mostrar')
    expect(decidirMenu({ ...base, top: ZONA_TOPO_PX, ultimoTop: 300, recolhido: false })).toEqual({ acao: null, referencia: ZONA_TOPO_PX })
  })

  it('não recolhe quando o que falta rolar não preenche o espaço do menu', () => {
    // Faltam 40px de conteúdo; o menu libera 60px — recolher deixaria a área
    // sem scroll e o menu sem volta.
    expect(acao({ ...base, max: 560, top: 520 })).toBeNull()
    expect(acao({ ...base, max: 600, top: 520 })).toBe('recolher')
  })

  it('área sem scroll mostra o menu', () => {
    expect(acao({ ...base, max: 0, top: 0, recolhido: true })).toBe('mostrar')
  })

  it('recuo do scrollTop com o conteúdo mudando de altura não mostra o menu', () => {
    // Um cartão acima da tela encolheu 40px e o navegador recuou o scrollTop.
    expect(decidirMenu({ ...base, top: 460, recolhido: true, conteudoMudou: true })).toEqual({ acao: null, referencia: 460 })
    // O gesto seguinte, para baixo, parte da referência nova.
    expect(decidirMenu({ ...base, ultimoTop: 460, top: 465, recolhido: true })).toEqual({ acao: null, referencia: 460 })
    // Sem mudança de altura, subir continua mostrando.
    expect(acao({ ...base, top: 460, recolhido: true, conteudoMudou: false })).toBe('mostrar')
  })

  it('conteúdo mudando de altura não impede recolher nem o topo de mostrar', () => {
    expect(acao({ ...base, top: 540, conteudoMudou: true })).toBe('recolher')
    expect(acao({ ...base, top: 0, recolhido: true, conteudoMudou: true })).toBe('mostrar')
  })

  it('ignora overscroll elástico sem mexer na referência', () => {
    expect(decidirMenu({ ...base, top: -20, recolhido: true })).toEqual({ acao: null, referencia: 500 })
    expect(decidirMenu({ ...base, top: 2050 })).toEqual({ acao: null, referencia: 500 })
  })
})

import { deveMostrarSemGesto } from '../menuRecolhivel'

describe('deveMostrarSemGesto (rede de segurança, 2026-12-19)', () => {
  it('conteúdo encolheu e não há mais o que rolar: o menu volta sozinho', () => {
    expect(deveMostrarSemGesto(0, 0)).toBe(true)
    expect(deveMostrarSemGesto(0, -40)).toBe(true)
  })
  it('no topo: volta; no meio de uma página que rola: fica como está', () => {
    expect(deveMostrarSemGesto(5, 900)).toBe(true)
    expect(deveMostrarSemGesto(300, 900)).toBe(false)
  })
})
