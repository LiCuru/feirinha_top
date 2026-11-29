import { describe, it, expect, vi, beforeEach } from 'vitest'

const get = vi.fn()
vi.mock('../api', () => ({ api: { get: (...a: unknown[]) => get(...a) } }))

import { lerCarrinhoVisitante, salvarCarrinhoVisitante, consumirCarrinhoVisitante, type CarrinhoDeVerdade } from '../carrinhoVisitante'
import type { CartItem } from '../../stores/CartStore'

const KEY = 'feirinha.carrinho_visitante'
const variante = (id: string, disponivel = 5) => ({ id, unidade: 'un', quantidade_por_unidade: 1, rotulo: null, preco: 8, disponivel })
const item = (produtoId: string, tipoId: string, quantidade: number, titulo = produtoId): CartItem =>
  ({ produto: { id: produtoId, titulo, vendedor: null }, variante: variante(tipoId), quantidade })
const produto = (id: string, titulo: string, variantes: ReturnType<typeof variante>[]) => ({ id, titulo, vendedor: { id: 'v1' }, grupo_vendedor: null, variantes })
const resp = (status: number, body: unknown = {}) => ({ ok: status >= 200 && status < 300, status, json: async () => body })

function carrinho(jaTem: Record<string, number> = {}, resultado: { ok: boolean; error?: string } = { ok: true }) {
  const c = {
    hydrate: vi.fn(async () => {}),
    quantityOf: vi.fn((id: string) => jaTem[id] ?? 0),
    setQuantity: vi.fn(async () => resultado),
  }
  return c as typeof c & CarrinhoDeVerdade
}

describe('carrinho de quem ainda não entrou', () => {
  beforeEach(() => { localStorage.clear(); get.mockReset() })

  it('sem nada guardado, não faz nada', async () => {
    expect(await consumirCarrinhoVisitante(carrinho())).toMatchObject({ estado: 'nada' })
    expect(get).not.toHaveBeenCalled()
  })

  it('guarda várias linhas e esquece depois de 24 h', () => {
    salvarCarrinhoVisitante([item('p1', 't1', 2), item('p2', 't2', 1)])
    expect(lerCarrinhoVisitante().map((i) => i.variante.id)).toEqual(['t1', 't2'])
    const raw = JSON.parse(localStorage.getItem(KEY)!)
    localStorage.setItem(KEY, JSON.stringify({ ...raw, em: Date.now() - 25 * 60 * 60 * 1000 }))
    expect(lerCarrinhoVisitante()).toEqual([])
  })

  it('salvar uma lista vazia apaga o que estava guardado', () => {
    salvarCarrinhoVisitante([item('p1', 't1', 2)])
    salvarCarrinhoVisitante([])
    expect(localStorage.getItem(KEY)).toBeNull()
  })

  it('depois do login: passa todas as linhas, com a quantidade escolhida limitada ao estoque de agora', async () => {
    salvarCarrinhoVisitante([item('p1', 't1', 2, 'Alface'), item('p2', 't2', 4, 'Mel')])
    get.mockImplementation(async (url: string) => url.endsWith('/p1')
      ? resp(200, produto('p1', 'Alface', [variante('t1', 5)]))
      : resp(200, produto('p2', 'Mel', [variante('t2', 3)])))
    const c = carrinho()
    expect(await consumirCarrinhoVisitante(c)).toEqual({ estado: 'concluido', adicionados: ['Alface', 'Mel'], recusados: [] })
    const chamadas = c.setQuantity.mock.calls as unknown as [unknown, { id: string }, number][]
    expect(chamadas.map(([, v, q]) => [v.id, q])).toEqual([['t1', 2], ['t2', 3]])
    expect(lerCarrinhoVisitante()).toEqual([])
  })

  it('se a conta já tinha o item em quantidade igual ou maior, não mexe', async () => {
    salvarCarrinhoVisitante([item('p1', 't1', 2, 'Alface')])
    get.mockResolvedValue(resp(200, produto('p1', 'Alface', [variante('t1')])))
    const c = carrinho({ t1: 3 })
    expect(await consumirCarrinhoVisitante(c)).toMatchObject({ estado: 'concluido', adicionados: ['Alface'] })
    expect(c.setQuantity).not.toHaveBeenCalled()
  })

  it('Termos pendentes (403): tudo continua guardado para a próxima tela', async () => {
    salvarCarrinhoVisitante([item('p1', 't1', 2), item('p2', 't2', 1)])
    get.mockResolvedValue(resp(403))
    const c = carrinho()
    expect(await consumirCarrinhoVisitante(c)).toMatchObject({ estado: 'pendente' })
    expect(lerCarrinhoVisitante()).toHaveLength(2)
    expect(JSON.parse(localStorage.getItem(KEY)!).tentativas).toBe(1)
    expect(c.setQuantity).not.toHaveBeenCalled()
  })

  it('não insiste para sempre: depois de várias tentativas, esquece', async () => {
    salvarCarrinhoVisitante([item('p1', 't1', 2)])
    get.mockResolvedValue(resp(403))
    for (let i = 0; i < 8; i++) await consumirCarrinhoVisitante(carrinho())
    expect(lerCarrinhoVisitante()).toEqual([])
  })

  it('o que não pode entrar é recusado com o motivo, e o resto entra', async () => {
    salvarCarrinhoVisitante([item('p1', 't1', 1, 'Sumiu'), item('p2', 't2', 1, 'Esgotou'), item('p3', 't3', 1, 'Mel')])
    get.mockImplementation(async (url: string) => {
      if (url.endsWith('/p1')) return resp(404)
      if (url.endsWith('/p2')) return resp(200, produto('p2', 'Esgotou', [variante('t2', 0)]))
      return resp(200, produto('p3', 'Mel', [variante('t3')]))
    })
    const r = await consumirCarrinhoVisitante(carrinho())
    expect(r.adicionados).toEqual(['Mel'])
    expect(r.recusados).toEqual([
      { titulo: 'Sumiu', motivo: expect.stringContaining('não está mais disponível') },
      { titulo: 'Esgotou', motivo: expect.stringContaining('sem estoque') },
    ])
    expect(lerCarrinhoVisitante()).toEqual([])
  })

  it('recusa do carrinho de verdade (ex.: anúncio próprio) vira aviso', async () => {
    salvarCarrinhoVisitante([item('p1', 't1', 1, 'Alface')])
    get.mockResolvedValue(resp(200, produto('p1', 'Alface', [variante('t1')])))
    const r = await consumirCarrinhoVisitante(carrinho({}, { ok: false, error: 'Você não pode comprar seu próprio produto' }))
    expect(r.recusados).toEqual([{ titulo: 'Alface', motivo: 'Você não pode comprar seu próprio produto' }])
    expect(lerCarrinhoVisitante()).toEqual([])
  })
})
