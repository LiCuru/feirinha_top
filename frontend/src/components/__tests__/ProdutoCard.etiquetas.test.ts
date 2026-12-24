import { describe, it, expect, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import { defineComponent, h } from 'vue'
import { NMessageProvider, NTag } from 'naive-ui'
import { createPinia, setActivePinia } from 'pinia'

vi.mock('../../utils/api', () => ({ api: { get: vi.fn(async () => ({ ok: true, json: async () => ({}) })), post: vi.fn(), put: vi.fn(), delete: vi.fn() } }))
vi.mock('vue-router', () => ({ useRouter: () => ({ push: vi.fn() }), useRoute: () => ({ params: {}, query: {} }), RouterLink: { template: '<a><slot /></a>' } }))

import ProdutoCard from '../ProdutoCard.vue'

// 2026-12-22 (pedido dela): em "Meus/Nossos anúncios" a etiqueta se tira pelo
// ✕ no próprio card e "+ adicionar etiqueta" abre direto a janela de adicionar.
describe('ProdutoCard — etiquetas no card de Meus/Nossos anúncios', () => {
  const tags = (n: number) => Array.from({ length: n }, (_, i) => ({ id: `t${i}`, nome: `Etiqueta ${i}` }))
  function montar(props: Record<string, unknown>, quantas = 2) {
    setActivePinia(createPinia())
    const produto = { id: 'p1', titulo: 'Brinco', descricao: null, preco: 40, unidade: 'unidade', quantidade_disponivel: 1, imagens: [], avaliacao_media: null, avaliacao_count: 0, tags: tags(quantas) }
    const Casca = defineComponent({ render: () => h(NMessageProvider, null, { default: () => h(ProdutoCard as never, { produto, ...props }) }) })
    return mount(Casca, { global: { plugins: [createPinia()], components: { NTag } } }).findComponent(ProdutoCard)
  }

  it('com tags-tiraveis cada etiqueta tem o ✕, que emite tirar-tag com o anúncio e a etiqueta', async () => {
    const w = montar({ tagsEditaveis: true, tagsTiraveis: true })
    const fechar = w.findAll('[data-test="produto-tag"] .n-tag__close')
    expect(fechar).toHaveLength(2)
    await fechar[1]!.trigger('click')
    const emitido = w.emitted('tirar-tag')
    expect(emitido).toHaveLength(1)
    expect((emitido![0] as unknown[])[1]).toEqual({ id: 't1', nome: 'Etiqueta 1' })
    expect(w.emitted('ver-produto')).toBeUndefined()
  })

  it('"+ adicionar etiqueta" emite editar-tags; com 4 etiquetas ele some', async () => {
    const w = montar({ tagsEditaveis: true, tagsTiraveis: true })
    await w.find('[data-test="produto-tags-editar"]').trigger('click')
    expect(w.emitted('editar-tags')).toHaveLength(1)
    expect(montar({ tagsEditaveis: true, tagsTiraveis: true }, 4).find('[data-test="produto-tags-editar"]').exists()).toBe(false)
  })

  it('sem tags-tiraveis (feed) a etiqueta não tem ✕', () => {
    const w = montar({ tagsEditaveis: true })
    expect(w.findAll('[data-test="produto-tag"] .n-tag__close')).toHaveLength(0)
    expect(w.find('[data-test="produto-tags-editar"]').exists()).toBe(true)
  })
})
