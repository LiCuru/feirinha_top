import { describe, it, expect, beforeEach, vi } from 'vitest'
import { setActivePinia, createPinia } from 'pinia'

// Atuando como grupo, com a compra em nome do grupo desligada (2026-11-28):
// nada entra no carrinho — só a pessoa física compra. Tirar continua valendo.
const put = vi.fn()
const del = vi.fn()
const get = vi.fn()
vi.mock('../../utils/api', () => ({ api: { get: (...a: unknown[]) => get(...a), put: (...a: unknown[]) => put(...a), delete: (...a: unknown[]) => del(...a) } }))

vi.mock('../AuthStore', () => ({ useAuthStore: () => ({ isAuthenticated: true }) }))

import { useCartStore, SO_PESSOA_FISICA_COMPRA } from '../CartStore'
import { grupoContexto } from '../GrupoContexto'
import { reiniciarRecursos } from '../../utils/recursos'

const produto = { id: 'p1', titulo: 'Alface', vendedor: null, grupo_vendedor: null } as any
const variante = { id: 'v1', unidade: 'unidade', quantidade_por_unidade: 1, rotulo: null, preco: 5, disponivel: 10 } as any
const resposta = (corpo: unknown) => ({ ok: true, json: async () => corpo })

describe('CartStore — só a pessoa física compra', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    put.mockReset(); del.mockReset(); get.mockReset()
    reiniciarRecursos()
    grupoContexto.value = null
    put.mockResolvedValue(resposta([{ produto, variante, quantidade: 1 }]))
    del.mockResolvedValue(resposta([]))
  })

  it('atuando como grupo com a compra pelo grupo desligada: não adiciona e abre o modal de aviso', async () => {
    get.mockResolvedValue(resposta({ compra_por_grupo: false }))
    grupoContexto.value = { id: 'g1', nome: 'Feirinha da Esquina', logo_url: null } as any
    const r = await useCartStore().setQuantity(produto, variante, 1)
    expect(r).toEqual({ ok: false, error: SO_PESSOA_FISICA_COMPRA, avisado: true })
    // O aviso é o modal do App.vue, não um toast.
    expect(useCartStore().avisoSoPessoaFisica).toBe(true)
    expect(put).not.toHaveBeenCalled()
  })

  it('atuando como grupo ainda dá para tirar do carrinho', async () => {
    get.mockResolvedValue(resposta({ compra_por_grupo: false }))
    grupoContexto.value = { id: 'g1', nome: 'Feirinha da Esquina', logo_url: null } as any
    const r = await useCartStore().setQuantity(produto, variante, 0)
    expect(r.ok).toBe(true)
    expect(del).toHaveBeenCalled()
  })

  it('como pessoa, adiciona normalmente', async () => {
    const r = await useCartStore().setQuantity(produto, variante, 1)
    expect(r.ok).toBe(true)
    expect(put).toHaveBeenCalled()
  })

  it('com a compra pelo grupo ligada no servidor, o grupo adiciona como antes', async () => {
    get.mockResolvedValue(resposta({ compra_por_grupo: true }))
    grupoContexto.value = { id: 'g1', nome: 'Feirinha da Esquina', logo_url: null } as any
    const r = await useCartStore().setQuantity(produto, variante, 1)
    expect(r.ok).toBe(true)
    expect(put).toHaveBeenCalled()
  })
})
