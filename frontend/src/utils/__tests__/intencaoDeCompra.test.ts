import { describe, it, expect, vi, beforeEach } from 'vitest'

const get = vi.fn()
vi.mock('../api', () => ({ api: { get: (...a: unknown[]) => get(...a) } }))

import { guardarIntencaoDeCompra, lerIntencaoDeCompra, consumirIntencaoDeCompra, type CarrinhoParaIntencao } from '../intencaoDeCompra'

const PRODUTO = {
  id: 'p1', titulo: 'Alface Crespa', vendedor: { id: 'v1' }, grupo_vendedor: null,
  variantes: [
    { id: 't-esgotada', unidade: 'un', quantidade_por_unidade: 1, rotulo: null, preco: 5, disponivel: 0 },
    { id: 't-ok', unidade: 'un', quantidade_por_unidade: 1, rotulo: null, preco: 8, disponivel: 3 },
  ],
}
const resp = (status: number, body: unknown = {}) => ({ ok: status >= 200 && status < 300, status, json: async () => body })

function carrinho(jaTem: Record<string, number> = {}, resultado: { ok: boolean; error?: string } = { ok: true }) {
  const c = {
    hydrate: vi.fn(async () => {}),
    quantityOf: vi.fn((id: string) => jaTem[id] ?? 0),
    setQuantity: vi.fn(async () => resultado),
  }
  return c as typeof c & CarrinhoParaIntencao
}

describe('intenção de compra de quem ainda não entrou', () => {
  beforeEach(() => { localStorage.clear(); get.mockReset() })

  it('sem nada guardado, não faz nada', async () => {
    const c = carrinho()
    expect(await consumirIntencaoDeCompra(c)).toEqual({ estado: 'nada' })
    expect(get).not.toHaveBeenCalled()
  })

  it('guarda um anúncio só (o último tocado) e esquece depois de 24 h', () => {
    guardarIntencaoDeCompra('p0', 'Outro')
    guardarIntencaoDeCompra('p1', 'Alface Crespa')
    expect(lerIntencaoDeCompra()?.produtoId).toBe('p1')
    const raw = JSON.parse(localStorage.getItem('feirinha.intencao_de_compra')!)
    localStorage.setItem('feirinha.intencao_de_compra', JSON.stringify({ ...raw, em: Date.now() - 25 * 60 * 60 * 1000 }))
    expect(lerIntencaoDeCompra()).toBeNull()
  })

  it('depois do login: põe 1 unidade da primeira embalagem com estoque e esquece a intenção', async () => {
    guardarIntencaoDeCompra('p1', 'Alface Crespa')
    get.mockResolvedValue(resp(200, PRODUTO))
    const c = carrinho()
    expect(await consumirIntencaoDeCompra(c)).toEqual({ estado: 'adicionado', titulo: 'Alface Crespa', jaEstava: false })
    expect(get).toHaveBeenCalledWith('/auth/produtos/p1')
    expect(c.setQuantity).toHaveBeenCalledTimes(1)
    const [, variante, qtd] = c.setQuantity.mock.calls[0] as unknown as [unknown, { id: string }, number]
    expect(variante.id).toBe('t-ok')
    expect(qtd).toBe(1)
    expect(lerIntencaoDeCompra()).toBeNull()
  })

  it('se o item já está no carrinho, não soma outro', async () => {
    guardarIntencaoDeCompra('p1', 'Alface Crespa')
    get.mockResolvedValue(resp(200, PRODUTO))
    const c = carrinho({ 't-ok': 2 })
    expect(await consumirIntencaoDeCompra(c)).toMatchObject({ estado: 'adicionado', jaEstava: true })
    expect(c.setQuantity).not.toHaveBeenCalled()
  })

  it('Termos pendentes (403): continua guardada para a próxima tela', async () => {
    guardarIntencaoDeCompra('p1', 'Alface Crespa')
    get.mockResolvedValue(resp(403))
    const c = carrinho()
    expect(await consumirIntencaoDeCompra(c)).toEqual({ estado: 'pendente' })
    expect(lerIntencaoDeCompra()?.tentativas).toBe(1)
    expect(c.setQuantity).not.toHaveBeenCalled()
  })

  it('não insiste para sempre: depois de várias tentativas, esquece', async () => {
    guardarIntencaoDeCompra('p1', 'Alface Crespa')
    get.mockResolvedValue(resp(403))
    for (let i = 0; i < 8; i++) await consumirIntencaoDeCompra(carrinho())
    expect(lerIntencaoDeCompra()).toBeNull()
  })

  it('anúncio que saiu do ar, sem estoque ou recusado pelo carrinho: desiste e diz por quê', async () => {
    guardarIntencaoDeCompra('p1', 'Alface Crespa')
    get.mockResolvedValue(resp(404))
    expect(await consumirIntencaoDeCompra(carrinho())).toMatchObject({ estado: 'desistiu', motivo: expect.stringContaining('não está mais disponível') })
    expect(lerIntencaoDeCompra()).toBeNull()

    guardarIntencaoDeCompra('p1', 'Alface Crespa')
    get.mockResolvedValue(resp(200, { ...PRODUTO, variantes: [PRODUTO.variantes[0]] }))
    expect(await consumirIntencaoDeCompra(carrinho())).toMatchObject({ estado: 'desistiu', motivo: expect.stringContaining('sem estoque') })

    guardarIntencaoDeCompra('p1', 'Alface Crespa')
    get.mockResolvedValue(resp(200, PRODUTO))
    expect(await consumirIntencaoDeCompra(carrinho({}, { ok: false, error: 'Você não pode comprar seu próprio produto' })))
      .toEqual({ estado: 'desistiu', titulo: 'Alface Crespa', motivo: 'Você não pode comprar seu próprio produto' })
    expect(lerIntencaoDeCompra()).toBeNull()
  })
})
