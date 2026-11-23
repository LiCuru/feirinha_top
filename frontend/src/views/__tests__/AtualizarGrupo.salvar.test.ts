import { describe, it, expect, beforeEach, vi } from 'vitest'
import { defineComponent, nextTick } from 'vue'
import { mount, flushPromises } from '@vue/test-utils'
import { createPinia } from 'pinia'
import naive, { NMessageProvider } from 'naive-ui'
import AtualizarGrupo from '../AtualizarGrupo.vue'
import { setGrupoContexto } from '../../stores/GrupoContexto'

// 2026-10-25: os campos digitados das Configurações do grupo voltaram a ter
// botão "Salvar" — a chave PIX só gravava no Enter, e quem não sabia perdia
// o que digitou. O botão fica apagado sem mudança e grava quando há.

const { apiMock } = vi.hoisted(() => ({
    apiMock: { get: vi.fn(), post: vi.fn(), put: vi.fn(), patch: vi.fn(), delete: vi.fn() },
}))
vi.mock('../../utils/api', () => ({ api: apiMock, getDeviceInfo: () => ({}) }))
vi.mock('vue-router', () => ({
    useRoute: () => ({ params: { grupoId: 'g1' }, name: 'atualizar-grupo', query: {} }),
    useRouter: () => ({ push: vi.fn(), replace: vi.fn(), resolve: () => ({ href: '/' }) }),
}))
vi.mock('../../stores/AuthStore', () => ({ useAuthStore: () => ({ sessionToken: 't', user: { id: 'u1' } }) }))

const ok = (body: unknown = {}) => ({ ok: true, json: async () => body })
const GRUPO = { id: 'g1', nome: 'Feirinha Top', username_slug: 'feirinha', can_manage: true, is_creator: true, gestores: 2, pode_ver_financeiro: true, is_vendedor: true, envio_correios: false, retirada_local: true, entrega_local_valor: null, perfil_publico: true, created_by: 'u1', pix_key: null, pix_key_type: null }

const Host = defineComponent({
    components: { NMessageProvider, AtualizarGrupo },
    template: '<n-message-provider><atualizar-grupo /></n-message-provider>',
})

beforeEach(() => {
    vi.clearAllMocks()
    // Ligar a lente dispara o store de permissões antes do mock completo: resposta padrão.
    apiMock.get.mockResolvedValue(ok({ can_manage: true, is_creator: true, permissoes: [] }))
    setGrupoContexto({ id: 'g1', nome: 'Feirinha Top', logo_url: null } as any)
    for (const id of ['topmenu-actions-slot', 'app-bottom-slot']) {
        document.getElementById(id)?.remove()
        const el = document.createElement('div'); el.id = id; document.body.appendChild(el)
    }
    apiMock.get.mockImplementation(async (url: string) => {
        if (url === '/auth/grupos/g1') return ok(GRUPO)
        if (url === '/auth/grupos') return ok([{ ...GRUPO, assinatura: null }])
        if (url.includes('/minhas-permissoes')) return ok({ can_manage: true, is_creator: true, permissoes: [] })
        if (url.endsWith('/logo')) return ok({ logo_url: null })
        if (url.endsWith('/vendedor-autorizacao/status')) return ok({ status: 'aprovada' })
        // MensalidadeCaixa: sem mensalidade neste teste (um `[]` aqui virava dto
        // sem `comprovantes` e estourava um erro solto no render).
        if (url.startsWith('/auth/mensalidade')) return { ok: false, json: async () => ({}) }
        return ok([])
    })
    apiMock.post.mockResolvedValue(ok({}))
    apiMock.patch.mockResolvedValue(ok({}))
    apiMock.delete.mockResolvedValue(ok({}))
    apiMock.put.mockImplementation(async (_url: string, body: Record<string, unknown>) => ok({ grupo: body }))
})

describe('AtualizarGrupo — botão Salvar nos campos digitados', () => {
    it('chave PIX: botão apagado sem mudança; com mudança, grava no clique', async () => {
        const wrapper = mount(Host, { global: { plugins: [createPinia(), naive] }, attachTo: document.body })
        await flushPromises()
        await new Promise((r) => setTimeout(r, 20))
        await flushPromises()
        const botao = () => wrapper.find('[data-test="grupo-pix-key-salvar"]')
        expect(botao().exists()).toBe(true)
        expect(botao().attributes('disabled')).toBeDefined()
        await wrapper.find('[data-test="grupo-pix-key"] input').setValue('feirinha@exemplo.com')
        await nextTick()
        expect(botao().attributes('disabled')).toBeUndefined()
        await botao().trigger('click')
        await flushPromises()
        expect(apiMock.put).toHaveBeenCalledWith('/auth/grupos/g1', expect.objectContaining({ pix_key: 'feirinha@exemplo.com' }))
        await nextTick()
        expect(botao().attributes('disabled')).toBeDefined()
        wrapper.unmount()
    })
})
