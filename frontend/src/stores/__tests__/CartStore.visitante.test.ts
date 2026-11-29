import { describe, it, expect, vi, beforeEach } from 'vitest'
import { setActivePinia, createPinia } from 'pinia'

const chamadas = vi.hoisted(() => vi.fn())
vi.mock('../../utils/api', () => ({ api: { get: chamadas, put: chamadas, delete: chamadas, post: chamadas } }))
vi.mock('../AuthStore', () => ({ useAuthStore: () => ({ isAuthenticated: false }) }))

import { useCartStore } from '../CartStore'

const P1 = { id: 'p1', titulo: 'Alface', vendedor: null }
const P2 = { id: 'p2', titulo: 'Mel', vendedor: null }
const v = (id: string, preco: number, disponivel = 5) => ({ id, unidade: 'un', quantidade_por_unidade: 1, rotulo: null, preco, disponivel })

describe('CartStore sem sessão — carrinho de visitante', () => {
  beforeEach(() => { localStorage.clear(); chamadas.mockReset(); setActivePinia(createPinia()) })

  it('aceita vários produtos, muda quantidade e remove, sem chamar o servidor', async () => {
    const cart = useCartStore()
    await cart.setQuantity(P1, v('t1', 4), 2)
    await cart.setQuantity(P2, v('t2', 10), 1)
    expect(cart.cartCount).toBe(3)
    expect(cart.cartTotal).toBe(18)
    await cart.setQuantity(P1, v('t1', 4), 99) // limitado ao estoque
    expect(cart.quantityOf('t1')).toBe(5)
    expect(cart.items.map((i) => i.variante.id)).toEqual(['t1', 't2']) // mantém a ordem
    await cart.removeByVariantId('t1')
    await cart.setQuantity(P2, v('t2', 10), 0)
    expect(cart.items).toEqual([])
    expect(chamadas).not.toHaveBeenCalled()
  })

  it('o carrinho sobrevive ao reload (fica no aparelho)', async () => {
    await useCartStore().setQuantity(P1, v('t1', 4), 2)
    setActivePinia(createPinia())
    expect(useCartStore().quantityOf('t1')).toBe(2)
  })
})
