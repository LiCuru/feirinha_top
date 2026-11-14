import { describe, it, expect } from 'vitest'
import { usePeriodoFiltro } from '../usePeriodoFiltro'

const meiaNoite = (diasAtras = 0) => { const d = new Date(); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() - diasAtras); return d.getTime() }

describe('usePeriodoFiltro', () => {
  it('quando nasce, então mostra os últimos 7 dias (hoje conta) e ninguém tocou ainda', () => {
    const f = usePeriodoFiltro()
    expect(f.preset.value).toBe('7')
    expect(f.from.value).toBe(meiaNoite(6))
    expect(f.to.value).toBe(meiaNoite(0))
    expect(f.tocado()).toBe(false)
  })

  it('quando a pessoa toca em 30 dias, então a janela alarga e fica marcado que ela escolheu', () => {
    const f = usePeriodoFiltro()
    f.aplicar(30)
    expect(f.preset.value).toBe('30')
    expect(f.from.value).toBe(meiaNoite(29))
    expect(f.to.value).toBe(meiaNoite(0))
    expect(f.tocado()).toBe(true)
  })

  it('quando a pessoa toca em Tudo, então as duas datas ficam vazias', () => {
    const f = usePeriodoFiltro()
    f.aplicar('all')
    expect([f.preset.value, f.from.value, f.to.value]).toEqual(['all', null, null])
  })

  it('quando uma data vem do seletor com hora, então vira a meia-noite daquele dia e o atalho passa a "custom"', () => {
    const f = usePeriodoFiltro()
    const tarde = new Date(); tarde.setDate(tarde.getDate() - 3); tarde.setHours(17, 30, 0, 0)
    f.from.value = tarde.getTime()
    f.aoMudarData()
    expect(f.from.value).toBe(meiaNoite(3))
    expect(f.preset.value).toBe('custom')
    expect(f.tocado()).toBe(true)
  })

  it('quando as duas datas são limpas no seletor, então o atalho volta a Tudo', () => {
    const f = usePeriodoFiltro()
    f.from.value = null; f.to.value = null
    f.aoMudarData()
    expect(f.preset.value).toBe('all')
  })

  it('quando a tela troca o período sozinha (escrevendo direto), então não conta como toque da pessoa', () => {
    const f = usePeriodoFiltro()
    f.preset.value = 'all'; f.from.value = null; f.to.value = null
    expect(f.tocado()).toBe(false)
  })

  it('dois filtros não compartilham estado', () => {
    const a = usePeriodoFiltro(); const b = usePeriodoFiltro()
    a.aplicar('all')
    expect(b.preset.value).toBe('7')
    expect(b.tocado()).toBe(false)
  })
})
