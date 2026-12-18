import { describe, it, expect, beforeEach, vi } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import MelhorEnvioRetorno from '../MelhorEnvioRetorno.vue'

// D145: a volta do Melhor Envio reabre o "Vender pelo grupo" quando a saída partiu dele.
const { post, replace, rota } = vi.hoisted(() => ({ post: vi.fn(), replace: vi.fn(async () => undefined), rota: { path: '/melhor-envio/retorno', query: {} as Record<string, string> } }))
vi.mock('../../utils/api', () => ({ api: { post } }))
vi.mock('vue-router', () => ({ useRoute: () => rota, useRouter: () => ({ replace }) }))

describe('MelhorEnvioRetorno', () => {
    beforeEach(() => {
        sessionStorage.clear(); post.mockReset(); replace.mockClear()
        rota.query = { code: 'c', state: 's' }
        post.mockResolvedValue({ ok: true, json: async () => ({ conectada: true, grupo_id: 'g1' }) })
    })

    it('partiu do formulário: volta sozinho para o grupo, com o formulário marcado para abrir', async () => {
        sessionStorage.setItem('grupo:vender:volta', 'g1')
        mount(MelhorEnvioRetorno); await flushPromises()
        expect(replace).toHaveBeenLastCalledWith('/grupos/g1')
        expect(sessionStorage.getItem('grupo:abrirVenda')).toBe('g1')
    })

    it('recusou a autorização: mostra o motivo e o botão leva de volta ao formulário', async () => {
        sessionStorage.setItem('grupo:vender:volta', 'g1')
        rota.query = { error: 'access_denied' }
        const w = mount(MelhorEnvioRetorno); await flushPromises()
        expect(w.text()).toContain('recusada')
        await w.find('[data-test="melhor-envio-voltar"]').trigger('click')
        expect(replace).toHaveBeenLastCalledWith('/grupos/g1')
        expect(sessionStorage.getItem('grupo:abrirVenda')).toBe('g1')
    })

    it('partiu das Configurações: fica na tela de confirmação, como antes', async () => {
        const w = mount(MelhorEnvioRetorno); await flushPromises()
        expect(w.text()).toContain('conectada')
        expect(w.find('[data-test="melhor-envio-voltar"]').text()).toBe('Voltar às Configurações')
        expect(sessionStorage.getItem('grupo:abrirVenda')).toBeNull()
    })
})
