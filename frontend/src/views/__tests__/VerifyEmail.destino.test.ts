import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'

// Depois de confirmar o e-mail, quem criou a conta a partir do cadastro de
// entregador (ou de um link de corrida) segue para o login já com o destino
// (D125, 2026-12-11). O login o leva pelo aceite dos termos até a página.

const replace = vi.fn()
const rota = { query: {} as Record<string, string> }
vi.mock('vue-router', () => ({ useRoute: () => rota, useRouter: () => ({ replace }) }))
vi.mock('../../router', () => ({
  redirectSeguro: (v: unknown) => (typeof v === 'string' && v.startsWith('/') && !v.startsWith('//') ? v : null),
}))
const msg = { success: vi.fn(), error: vi.fn() }
vi.mock('naive-ui', async (orig) => ({ ...(await orig<typeof import('naive-ui')>()), useMessage: () => msg }))

import naive from 'naive-ui'
import VerifyEmail from '../VerifyEmail.vue'

// A tela usa os componentes registrados no app inteiro (n-input, n-button…).
const montar = () => mount(VerifyEmail, { global: { plugins: [naive] } })

const fetchMock = vi.fn()
const resp = (ok: boolean, status: number, body: unknown) => ({ ok, status, json: async () => body })
beforeEach(() => { replace.mockReset(); msg.success.mockReset(); fetchMock.mockReset(); vi.stubGlobal('fetch', fetchMock) })
afterEach(() => { vi.unstubAllGlobals() })

describe('VerifyEmail: depois de confirmar vai direto para o login, com o aviso', () => {
  it('veio do cadastro de entregador: login com a volta para /entregador', async () => {
    rota.query = { token: 't', redirect: '/entregador' }
    fetchMock.mockResolvedValueOnce(resp(true, 200, {}))
    montar()
    await flushPromises()
    expect(replace).toHaveBeenCalledWith({ name: 'login', query: { tab: 'entrar', redirect: '/entregador' } })
    expect(String(msg.success.mock.calls[0]?.[0])).toContain('cadastro de entregador')
  })

  it('cadastro comum: login sem destino, com o aviso de que deu certo', async () => {
    rota.query = { token: 't' }
    fetchMock.mockResolvedValueOnce(resp(true, 200, {}))
    montar()
    await flushPromises()
    expect(replace).toHaveBeenCalledWith({ name: 'login', query: { tab: 'entrar' } })
    expect(String(msg.success.mock.calls[0]?.[0])).toContain('E-mail confirmado')
  })

  it('link aberto em outro navegador: pede a senha, e só depois de confirmar com ela vai para o login', async () => {
    rota.query = { token: 't', redirect: '/entregador' }
    fetchMock.mockResolvedValueOnce(resp(false, 401, { code: 'SENHA_NECESSARIA' }))
    const w = montar()
    await flushPromises()
    expect(replace).not.toHaveBeenCalled()
    await w.find('[data-test="verify-senha"] input').setValue('Senha123!')
    // Senha errada: fica na tela, sem aviso de sucesso.
    fetchMock.mockResolvedValueOnce(resp(false, 401, { code: 'SENHA_INCORRETA', error: 'Senha incorreta' }))
    await w.find('form').trigger('submit')
    await flushPromises()
    expect(replace).not.toHaveBeenCalled()
    expect(msg.success).not.toHaveBeenCalled()
    // Senha certa: aviso e login.
    fetchMock.mockResolvedValueOnce(resp(true, 200, {}))
    await w.find('form').trigger('submit')
    await flushPromises()
    expect(JSON.parse((fetchMock.mock.calls[2] as [string, { body: string }])[1].body)).toEqual({ token: 't', senha: 'Senha123!' })
    expect(msg.success).toHaveBeenCalledTimes(1)
    expect(replace).toHaveBeenCalledWith({ name: 'login', query: { tab: 'entrar', redirect: '/entregador' } })
  })

  it('destino forjado para fora do site é ignorado', async () => {
    rota.query = { token: 't', redirect: '//site-de-fora.exemplo/x' }
    fetchMock.mockResolvedValueOnce(resp(true, 200, {}))
    montar()
    await flushPromises()
    expect(replace).toHaveBeenCalledWith({ name: 'login', query: { tab: 'entrar' } })
  })
})
