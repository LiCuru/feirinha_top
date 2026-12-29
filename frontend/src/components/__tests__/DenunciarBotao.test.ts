import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import { defineComponent, h } from 'vue'
import naive, { NMessageProvider } from 'naive-ui'

const post = vi.hoisted(() => vi.fn())
vi.mock('../../utils/api', () => ({ api: { post } }))
vi.mock('../../utils/backButtonClose', () => ({ useBackButtonClose: () => {} }))
import DenunciarBotao from '../DenunciarBotao.vue'

// D180: o mesmo botão denuncia pessoa ou grupo, com ou sem o pedido.
async function denunciar(props: Record<string, unknown>) {
  const w = mount(defineComponent({ render: () => h(NMessageProvider, null, { default: () => h(DenunciarBotao, props as any) }) }), { attachTo: document.body, global: { plugins: [naive] } })
  await w.find('[data-test="denunciar-abrir"]').trigger('click')
  await flushPromises()
  const enviar = () => document.body.querySelector('[data-test="denunciar-enviar"]') as HTMLButtonElement
  expect(enviar().disabled).toBe(true)
  ;(document.body.querySelector('input[type="radio"][value="golpe"]') as HTMLInputElement).click()
  const t = document.body.querySelector('textarea') as HTMLTextAreaElement
  t.value = ' paguei e sumiu '
  t.dispatchEvent(new Event('input'))
  await flushPromises()
  enviar().click()
  await flushPromises()
  w.unmount()
}
beforeEach(() => { post.mockReset(); post.mockResolvedValue({ ok: true, json: async () => ({}) }) })
afterEach(() => { document.body.innerHTML = '' })

describe('DenunciarBotao', () => {
  it('grupo, a partir do pedido: vai para a rota do grupo com a compra', async () => {
    await denunciar({ tipo: 'grupo', alvoId: 'g1', nome: 'Horta', compraId: 'c1' })
    expect(post).toHaveBeenCalledWith('/auth/grupos/g1/denuncias', { motivo: 'golpe', detalhe: 'paguei e sumiu', compra_id: 'c1' })
  })
  it('pessoa, pelo perfil: vai para a rota da pessoa, sem compra', async () => {
    await denunciar({ tipo: 'usuario', alvoId: 'u1', nome: 'Ana' })
    expect(post).toHaveBeenCalledWith('/auth/usuarios/u1/denuncias', { motivo: 'golpe', detalhe: 'paguei e sumiu' })
  })
})
