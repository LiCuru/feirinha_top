import { expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import naive from 'naive-ui'
import GrupoAcessoPainel from '../GrupoAcessoPainel.vue'

const { get, post } = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn() }))
vi.mock('../../utils/api', () => ({ api: { get, post } }))
vi.mock('naive-ui', async orig => ({
  ...(await orig<typeof import('naive-ui')>()),
  useMessage: () => ({ error: vi.fn(), info: vi.fn() }),
}))

const ok = (body: unknown) => ({ ok: true, json: async () => body })

it('o pedido de acesso e a lista de gestores acompanham o grupo e a área', async () => {
  get.mockImplementation(async (url: string) => {
    if (url.endsWith('/members')) {
      if (url.includes('/g2/')) throw new Error('offline')
      return ok([{ id: 'u', nome: 'Ana', is_creator: true }])
    }
    return ok({ funcionalidades: ['financeiro'] })
  })
  post.mockResolvedValue(ok({}))
  const w = mount(GrupoAcessoPainel, {
    props: { grupoId: 'g1', funcionalidade: 'financeiro' },
    global: { plugins: [naive] },
  })
  await flushPromises()
  expect(w.text()).toContain('Pedido enviado')
  await w.setProps({ funcionalidade: 'producao' })
  await flushPromises()
  expect(w.text()).not.toContain('Pedido enviado')
  await w.get('button').trigger('click')
  await flushPromises()
  expect(post).toHaveBeenCalledWith('/auth/grupos/g1/pedir-acesso', { funcionalidade: 'producao' })
  expect(w.text()).toContain('Pedido enviado')
  await w.setProps({ grupoId: 'g2' })
  await flushPromises()
  expect(w.text()).not.toContain('Ana')
  expect(w.text()).not.toContain('Pedido enviado')
  expect(w.text()).toContain('Tentar de novo')
  w.unmount()
})
