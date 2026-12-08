import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import { createRouter, createMemoryHistory } from 'vue-router'
import naive from 'naive-ui'

vi.mock('../../stores/LocalizacaoCompradorStore', () => ({
  useLocalizacaoComprador: () => ({ temPin: true, rotulo: 'Londrina/PR', aplicarParams: (p: URLSearchParams) => p.set('cidade', 'Londrina') }),
}))
vi.mock('../../utils/voltarAoTopoDoFeed', () => ({ useVoltarAoTopoDoFeed: () => undefined }))

import PublicProdutos from '../PublicProdutos.vue'

// 2026-12-06: a vitrine deslogada mostrava só os 24 primeiros anúncios. Com os
// de outras feirinhas na mesma lista, o resto ficava sem ter como ser visto.

const pedidos: URLSearchParams[] = []
const anuncio = (n: number) => ({ id: `p${n}`, titulo: `Produto ${n}`, imagens: [], tags: [], atividades: [] })

function responder(total: number) {
  vi.stubGlobal('fetch', vi.fn(async (url: string) => {
    const q = new URL(url, 'http://x').searchParams
    pedidos.push(q)
    const page = Number(q.get('page') ?? 1)
    const tam = Number(q.get('page_size') ?? 24)
    const ids = Array.from({ length: total }, (_, i) => i + 1).slice((page - 1) * tam, page * tam)
    return { ok: true, json: async () => ({ items: ids.map(anuncio), total, ocultos_fora_da_area: 0, etiquetas: [] }) }
  }))
}
async function montar() {
  const router = createRouter({ history: createMemoryHistory(), routes: [{ path: '/', component: { render: () => null } }] })
  const w = mount(PublicProdutos, {
    global: { plugins: [router, naive], stubs: { ProdutoCard: { props: ['produto'], template: '<div class="card">{{ produto.titulo }}</div>' }, CartaoFederado: true, LocalizacaoComprador: true, FiltroEtiquetas: true } },
  })
  await flushPromises()
  return w
}

beforeEach(() => { pedidos.length = 0; sessionStorage.clear() })
afterEach(() => { vi.unstubAllGlobals() })

// 2026-12-07: o paginador "Anterior / Próxima" virou o botão "Ver mais": a
// lista cresce para baixo, sem voltar ao topo.
describe('Vitrine deslogada: "Ver mais"', () => {
  it('com mais de 24 anúncios aparece "Ver mais", que junta o lote seguinte ao fim da lista', async () => {
    responder(47)
    const w = await montar()
    expect(w.findAll('.card')).toHaveLength(24)
    expect(pedidos[0]!.get('page')).toBe('1')
    expect(pedidos[0]!.get('page_size')).toBe('24')
    const verMais = w.find('[data-test="vitrine-ver-mais"]')
    expect(verMais.text()).toContain('Ver mais')
    expect(verMais.text()).toContain('24 de 47 anúncios')

    await w.find('[data-test="vitrine-ver-mais-botao"]').trigger('click')
    await flushPromises()
    expect(pedidos).toHaveLength(2)
    expect(pedidos[1]!.get('page')).toBe('2')
    const cards = w.findAll('.card')
    expect(cards).toHaveLength(47)
    expect(cards[0]!.text()).toBe('Produto 1')
    expect(cards[46]!.text()).toBe('Produto 47')
    // Chegou ao fim: o botão some.
    expect(w.find('[data-test="vitrine-ver-mais"]').exists()).toBe(false)
  })

  it('até 24 anúncios não há botão', async () => {
    responder(24)
    const w = await montar()
    expect(w.findAll('.card')).toHaveLength(24)
    expect(w.find('[data-test="vitrine-ver-mais"]').exists()).toBe(false)
  })

  it('anúncio que se repete entre um lote e outro (a lista andou) não aparece duas vezes', async () => {
    vi.stubGlobal('fetch', vi.fn(async (url: string) => {
      const page = Number(new URL(url, 'http://x').searchParams.get('page') ?? 1)
      // Entrou um anúncio novo no topo depois do primeiro lote: o lote 2 começa repetindo o p24.
      const ids = page === 1 ? Array.from({ length: 24 }, (_, i) => i + 1) : [24, 25, 26]
      return { ok: true, json: async () => ({ items: ids.map(anuncio), total: 27, ocultos_fora_da_area: 0, etiquetas: [] }) }
    }))
    const w = await montar()
    await w.find('[data-test="vitrine-ver-mais-botao"]').trigger('click')
    await flushPromises()
    const titulos = w.findAll('.card').map((c) => c.text())
    expect(titulos).toHaveLength(26)
    expect(titulos.filter((t) => t === 'Produto 24')).toHaveLength(1)
  })

  it('falha ao buscar mais: a lista fica como estava e aparece o aviso', async () => {
    responder(47)
    const w = await montar()
    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: false, json: async () => ({}) })))
    await w.find('[data-test="vitrine-ver-mais-botao"]').trigger('click')
    await flushPromises()
    expect(w.findAll('.card')).toHaveLength(24)
    expect(w.find('[data-test="vitrine-ver-mais"]').text()).toContain('Não foi possível carregar mais')
  })

  it('voltando de um anúncio do segundo lote, a vitrine reabre com os dois lotes', async () => {
    sessionStorage.setItem('feirinha-publica:voltarParaProduto', JSON.stringify({ id: 'p30', lotes: 2 }))
    responder(47)
    const w = await montar()
    expect(pedidos.map((q) => q.get('page'))).toEqual(['1', '2'])
    expect(w.findAll('.card')).toHaveLength(47)
    expect(w.text()).toContain('Produto 30')
  })

  it('lembrança de mais lotes do que existem hoje: para no último que tem anúncio', async () => {
    sessionStorage.setItem('feirinha-publica:voltarParaProduto', JSON.stringify({ id: 'p5', lotes: 5 }))
    responder(30)
    const w = await montar()
    expect(pedidos.map((q) => q.get('page'))).toEqual(['1', '2'])
    expect(w.findAll('.card')).toHaveLength(30)
    expect(w.find('[data-test="vitrine-ver-mais"]').exists()).toBe(false)
  })
})
