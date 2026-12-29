// 2026-12-26, a pedido dela: as janelas que pedem o código da verificação em
// duas etapas e a senha fecham com o botão voltar do celular.
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import { nextTick } from 'vue'

vi.mock('../../utils/api', () => ({
  apiRequest: vi.fn(async () => ({ ok: true, json: async () => ({}) })),
}))

import ConfirmacaoDuasEtapasModal from '../ConfirmacaoDuasEtapasModal.vue'
import ConfirmarSenhaModal from '../ConfirmarSenhaModal.vue'
import { confirmacaoPendente, pedirConfirmacao } from '../../utils/confirmacaoDuasEtapas'

const voltar = async () => {
  window.dispatchEvent(new PopStateEvent('popstate', { state: {} }))
  await nextTick(); await flushPromises(); await nextTick()
}

describe('janelas de confirmação: botão voltar do celular', () => {
  beforeEach(() => { confirmacaoPendente.value = null; document.body.innerHTML = '' })

  it('a janela do código fecha no voltar e a ação que pediu o código não é feita', async () => {
    const w = mount(ConfirmacaoDuasEtapasModal, { attachTo: document.body })
    const resposta = pedirConfirmacao({ o_que: 'trocar a chave Pix', metodos: ['email'], so_email: true })
    await nextTick(); await flushPromises()
    expect(document.querySelector('[data-test="confirmacao-duas-etapas"]')).toBeTruthy()

    await voltar()
    expect(confirmacaoPendente.value).toBeNull()
    expect(await resposta).toBe(false)
    w.unmount()
  })

  it('a janela da senha fecha no voltar e avisa quem pediu que a pessoa desistiu', async () => {
    const w = mount(ConfirmarSenhaModal, { props: { texto: 'Trocar a chave Pix' }, attachTo: document.body })
    const enviar = vi.fn(async () => ({ ok: true }))
    const desistir = vi.fn()
    ;(w.vm as any).pedir(enviar, desistir)
    await nextTick(); await flushPromises()
    expect(document.body.textContent).toContain('Trocar a chave Pix')

    await voltar()
    expect(desistir).toHaveBeenCalledTimes(1)
    expect(enviar).not.toHaveBeenCalled()
    w.unmount()
  })
})
