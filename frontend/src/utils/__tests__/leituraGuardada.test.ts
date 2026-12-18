import { describe, it, expect, vi, beforeEach } from 'vitest'

const apiMock = vi.hoisted(() => ({ get: vi.fn() }))
vi.mock('../api', () => ({ api: apiMock }))

import { abrirComGuardado, anteciparLeituras, buscarEGuardar, esquecerLeituras, temGuardado, type Buscar } from '../leituraGuardada'

const resposta = (corpo: unknown, status = 200) => new Response(JSON.stringify(corpo), { status })

describe('leituraGuardada — abas de administração abrem com o que está guardado', () => {
  beforeEach(() => { esquecerLeituras(); apiMock.get.mockReset() })

  it('sem nada guardado, carrega do jeito de sempre (com o "carregando")', async () => {
    apiMock.get.mockResolvedValue(resposta(['a']))
    const chamadas: boolean[] = []
    await abrirComGuardado(['/x'], async (silencioso, buscar) => { chamadas.push(silencioso); await buscar('/x') })
    expect(chamadas).toEqual([false])
    expect(temGuardado(['/x'])).toBe(true)
  })

  it('com a pré-carga feita, preenche na hora e depois confere em silêncio', async () => {
    apiMock.get.mockResolvedValueOnce(resposta(['velho']))
    await anteciparLeituras(['/x'])
    apiMock.get.mockResolvedValueOnce(resposta(['novo']))
    const visto: Array<[boolean, string[]]> = []
    const carregar = async (silencioso: boolean, buscar: Buscar) => { visto.push([silencioso, await (await buscar('/x')).json()]) }
    await abrirComGuardado(['/x'], carregar)
    expect(visto).toEqual([[true, ['velho']], [true, ['novo']]])
    expect(apiMock.get).toHaveBeenCalledTimes(2)
  })

  it('resposta de erro não fica guardada, e a pré-carga não repete o que já tem', async () => {
    apiMock.get.mockResolvedValueOnce(resposta({ error: 'x' }, 403))
    await buscarEGuardar('/y')
    expect(temGuardado(['/y'])).toBe(false)
    apiMock.get.mockResolvedValue(resposta([1]))
    await anteciparLeituras(['/y'])
    await anteciparLeituras(['/y'])
    expect(apiMock.get).toHaveBeenCalledTimes(2)
  })

  it('sair da conta apaga tudo', async () => {
    apiMock.get.mockResolvedValue(resposta([1]))
    await anteciparLeituras(['/x'])
    esquecerLeituras()
    expect(temGuardado(['/x'])).toBe(false)
  })
})
