import { describe, it, expect, vi, beforeEach } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'

const get = vi.fn()
vi.mock('../../utils/api', () => ({ api: { get: (...a: unknown[]) => get(...a), post: vi.fn(), delete: vi.fn() } }))
vi.mock('naive-ui', async (orig) => ({ ...(await orig<typeof import('naive-ui')>()), useMessage: () => ({ error: vi.fn(), success: vi.fn() }) }))

import ConvitesTeste from '../ConvitesTeste.vue'

const base = { tem_conta: true, pessoa_nome: 'Fulana', grupo: null, convidado_por_nome: 'Moderadora', created_at: '2027-04-11T12:00:00.000Z' }

function responder(body: unknown) {
  get.mockResolvedValue({ ok: true, json: async () => body })
}

describe('ConvitesTeste — histórico de convites retirados', () => {
  beforeEach(() => get.mockReset())

  it('mostra os retirados numa lista à parte, com quem tirou e quando', async () => {
    responder({
      ativo: true,
      convites: [{ ...base, id: 'a', tipo: 'pessoa', email: 'vale@exemplo.test' }],
      retirados: [{ ...base, id: 'b', tipo: 'pessoa', email: 'saiu@exemplo.test', removido_em: '2027-04-20T12:00:00.000Z', removido_por_nome: 'Outra Moderadora' }],
    })
    const w = mount(ConvitesTeste)
    await flushPromises()
    expect(w.findAll('[data-test="convite-item"]')).toHaveLength(1)
    const r = w.findAll('[data-test="convite-retirado"]')
    expect(r).toHaveLength(1)
    expect(r[0]!.text()).toContain('saiu@exemplo.test')
    expect(r[0]!.text()).toContain('Retirado em 20/04/2027 por Outra Moderadora')
    expect(r[0]!.find('[data-test="convite-remover"]').exists()).toBe(false)
  })

  it('falha de rede não indica teste desligado e permite tentar novamente', async () => {
    get.mockRejectedValueOnce(new Error('offline'))
    responder({ ativo: true, convites: [], retirados: [] })
    const w = mount(ConvitesTeste)
    await flushPromises()
    expect(w.find('[data-test="convites-modo-desligado"]').exists()).toBe(false)
    await w.get('n-button').trigger('click')
    await flushPromises()
    expect(w.find('[data-test="convites-modo-ligado"]').exists()).toBe(true)
    w.unmount()
  })

  it('sem retirados, a lista de histórico não aparece', async () => {
    responder({ ativo: true, convites: [], retirados: [] })
    const w = mount(ConvitesTeste)
    await flushPromises()
    expect(w.text()).not.toContain('Convites retirados')
  })
})
