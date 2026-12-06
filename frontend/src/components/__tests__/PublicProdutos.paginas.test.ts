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

describe('Vitrine deslogada: páginas', () => {
  it('com mais de 24 anúncios aparece o paginador, e "Próxima" busca a página seguinte', async () => {
    responder(47)
    const w = await montar()
    expect(w.findAll('.card')).toHaveLength(24)
    expect(pedidos[0]!.get('page')).toBe('1')
    expect(pedidos[0]!.get('page_size')).toBe('24')
    const pager = w.find('[data-test="vitrine-pager"]')
    expect(pager.text()).toContain('1 / 2')
    const [anterior, proxima] = pager.findAll('button')
    expect(anterior!.attributes('disabled')).toBeDefined()

    await proxima!.trigger('click')
    await flushPromises()
    expect(pedidos[pedidos.length - 1]!.get('page')).toBe('2')
    expect(w.findAll('.card')).toHaveLength(23)
    expect(w.find('.card').text()).toBe('Produto 25')
    expect(w.find('[data-test="vitrine-pager"]').text()).toContain('2 / 2')
  })

  it('até 24 anúncios não há paginador', async () => {
    responder(24)
    const w = await montar()
    expect(w.findAll('.card')).toHaveLength(24)
    expect(w.find('[data-test="vitrine-pager"]').exists()).toBe(false)
  })

  it('voltando de um anúncio da página 2, a vitrine reabre na página 2', async () => {
    sessionStorage.setItem('feirinha-publica:voltarParaProduto', JSON.stringify({ id: 'p30', page: 2 }))
    responder(47)
    const w = await montar()
    expect(pedidos[0]!.get('page')).toBe('2')
    expect(w.text()).toContain('Produto 30')
  })
})
