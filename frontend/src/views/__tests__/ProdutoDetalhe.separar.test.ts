// 2026-12-26, a pedido dela: aberto pela lista "Para colher e separar", o
// produto mostra na frente uma etiqueta com quanto separar.
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { createRouter, createMemoryHistory } from 'vue-router'

const PRODUTO = {
  id: 'p1', titulo: 'Mel', descricao: null, variantes: [{ id: 'v1', unidade: 'pote', quantidade_por_unidade: 1, rotulo: null, preco: 18, disponivel: 5, ativo: true }],
  preco_min: 18, preco_max: 18, preco: 18, unidade: 'pote', quantidade_disponivel: 5, ativo: true, vendedor: null, imagens: [],
  avaliacao_media: null, avaliacao_count: 0, vendedor_avaliacao_media: null, vendedor_avaliacao_count: 0, atividade_ids: [], atividades: [],
}
vi.mock('../../utils/api', () => ({
  api: { get: vi.fn(async () => ({ ok: true, status: 200, json: async () => PRODUTO })) },
  apiRequest: vi.fn(async () => ({ ok: true, status: 200, json: async () => PRODUTO })),
}))

const msg = { success: vi.fn(), error: vi.fn(), warning: vi.fn(), info: vi.fn() }
vi.mock('naive-ui', async (orig) => ({ ...(await orig<typeof import('naive-ui')>()), useMessage: () => msg }))

// A loja de autenticação de mentira: só o que a tela lê.
const sessao = { logada: false }
vi.mock('../../stores/AuthStore', () => ({
  useAuthStore: () => ({ get isAuthenticated() { return sessao.logada }, user: { id: 1 } }),
}))

import ProdutoDetalhe from '../ProdutoDetalhe.vue'

const abrir = async (endereco: string, logada: boolean) => {
  setActivePinia(createPinia())
  sessao.logada = logada
  const router = createRouter({ history: createMemoryHistory(), routes: [
    { path: '/produto/:id', name: 'produto', component: ProdutoDetalhe },
    { path: '/mercado', name: 'mercado', component: { template: '<div />' } },
    { path: '/:resto(.*)*', component: { template: '<div />' } },
  ] })
  await router.push(endereco); await router.isReady()
  const w = mount(ProdutoDetalhe, { global: { plugins: [router], stubs: { ProdutoCard: { template: '<div data-test="card"><slot name="footer" /></div>' }, Teleport: true, AbasMenu: true, NavVisitante: true, VoltarParaOFeed: true } } })
  await flushPromises()
  return w
}

describe('ProdutoDetalhe: etiqueta "Para separar"', () => {
  beforeEach(() => { document.body.innerHTML = '' })

  it('vinda da lista, logada: a etiqueta aparece antes do card com a quantidade', async () => {
    const w = await abrir('/produto/p1?separar=' + encodeURIComponent('5 pote (Pequeno) · 1 pote (Grande)'), true)
    const tag = w.find('[data-test="produto-separar"]')
    expect(tag.exists()).toBe(true)
    expect(tag.text()).toContain('Para separar: 5 pote (Pequeno) · 1 pote (Grande)')
  })

  it('sem o parâmetro, deslogada ou com texto estranho no endereço: nada aparece', async () => {
    expect((await abrir('/produto/p1', true)).find('[data-test="produto-separar"]').exists()).toBe(false)
    expect((await abrir('/produto/p1?separar=3%20pote', false)).find('[data-test="produto-separar"]').exists()).toBe(false)
    expect((await abrir('/produto/p1?separar=' + encodeURIComponent('<b>pague aqui</b> http://x'), true)).find('[data-test="produto-separar"]').exists()).toBe(false)
  })
})
