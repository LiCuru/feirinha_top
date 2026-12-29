// 2026-12-26, a pedido dela: o campo do código por e-mail abre o teclado
// numérico no celular. No aplicativo autenticador o campo também aceita o
// código de reserva (com letras) e fica com o teclado inteiro.
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import { nextTick } from 'vue'

vi.mock('../../utils/api', () => ({
  apiRequest: vi.fn(async () => ({ ok: true, json: async () => ({}) })),
}))

import ConfirmacaoDuasEtapasModal from '../ConfirmacaoDuasEtapasModal.vue'
import { confirmacaoPendente } from '../../utils/confirmacaoDuasEtapas'
import { apiRequest } from '../../utils/api'

const abrir = async (metodos: Array<'email' | 'app'>, pedeSenha = false) => {
  const w = mount(ConfirmacaoDuasEtapasModal, { attachTo: document.body })
  confirmacaoPendente.value = {
    o_que: pedeSenha ? 'alterar a venda pelo grupo' : 'cadastrar a senha',
    metodos, so_email: !metodos.includes('app'), pede_senha: pedeSenha, toda_vez: pedeSenha,
  }
  await nextTick(); await flushPromises()
  const campo = document.querySelector('[data-test="confirmacao-codigo"] input') as HTMLInputElement
  return { w, campo }
}

async function digitar(input: HTMLInputElement, texto: string) {
  input.value = texto
  input.dispatchEvent(new Event('input', { bubbles: true }))
  await nextTick()
}

async function clicar(seletor: string) {
  document.querySelector<HTMLElement>(seletor)!.click()
  await flushPromises()
}

describe('ConfirmacaoDuasEtapasModal: teclado do código', () => {
  beforeEach(() => { vi.clearAllMocks(); confirmacaoPendente.value = null; document.body.innerHTML = '' })

  it('código por e-mail: o campo de digitar pede o teclado numérico', async () => {
    const { w, campo } = await abrir(['email'])
    expect(campo).toBeTruthy()
    expect(campo.getAttribute('inputmode')).toBe('numeric')
    expect(campo.getAttribute('autocomplete')).toBe('one-time-code')
    w.unmount()
  })

  it('aplicativo autenticador: teclado inteiro, porque aceita código de reserva', async () => {
    const { w, campo } = await abrir(['app', 'email'])
    expect(campo).toBeTruthy()
    expect(campo.getAttribute('inputmode')).toBeNull()
    w.unmount()
  })

  it('aceita colar o código, exige senha e limpa o código anterior só depois do reenvio', async () => {
    const { w, campo } = await abrir(['email'], true)
    try {
      const confirmar = document.querySelector<HTMLButtonElement>('[data-test="confirmacao-confirmar"]')!
      const senha = document.querySelector<HTMLInputElement>('[data-test="confirmacao-senha"] input')!
      await digitar(campo, '123 456')
      expect(campo.value).toBe('123456')
      expect(confirmar.disabled).toBe(true)
      await digitar(senha, 'teste')
      expect(confirmar.disabled).toBe(false)
      await clicar('[data-test="confirmacao-reenviar"]')
      expect(campo.value).toBe('')
      expect(senha.value).toBe('teste')
      expect(confirmar.disabled).toBe(true)
      expect(apiRequest).toHaveBeenCalledTimes(2)
      await digitar(campo, '456789')
      await clicar('[data-test="confirmacao-confirmar"]')
      expect(apiRequest).toHaveBeenLastCalledWith('/auth/confirmacao', expect.objectContaining({
        semConfirmacao: true,
        body: JSON.stringify({ metodo: 'email', codigo: '456789', so_email: true, senhaAtual: 'teste' }),
      }))
      expect(confirmacaoPendente.value).toBeNull()
    } finally { w.unmount() }
  })

  it('troca o método sem reutilizar o código e mantém o código de reserva alfanumérico', async () => {
    const { w, campo } = await abrir(['app', 'email'])
    try {
      await clicar('.metodos button:last-child')
      expect(campo.getAttribute('inputmode')).toBe('numeric')
      await digitar(campo, '123456')
      await clicar('.metodos button:first-child')
      expect(campo.value).toBe('')
      expect(campo.getAttribute('inputmode')).toBeNull()
      await digitar(campo, 'AB35-CDEF')
      await clicar('[data-test="confirmacao-confirmar"]')
      expect(apiRequest).toHaveBeenLastCalledWith('/auth/confirmacao', expect.objectContaining({
        body: JSON.stringify({ metodo: 'app', codigo: 'AB35-CDEF', so_email: false }),
      }))
    } finally { w.unmount() }
  })
})
