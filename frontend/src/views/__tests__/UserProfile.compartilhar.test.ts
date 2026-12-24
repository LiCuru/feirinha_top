import { describe, it, expect, beforeEach, vi } from 'vitest'
import { defineComponent, h } from 'vue'
import { mount, flushPromises } from '@vue/test-utils'
import naive, { NMessageProvider } from 'naive-ui'
import UserProfile from '../UserProfile.vue'

// O botão de compartilhar da vitrine da pessoa manda SEMPRE o link público
// (/u/@), mesmo quando a vitrine está embutida na aba "Meu perfil"
// (/meu-perfil). Antes ia o endereço da página, e quem recebia abria o
// próprio perfil (ou o login) em vez do de quem compartilhou.

const { apiMock, compartilharMock, rota } = vi.hoisted(() => ({
    apiMock: { get: vi.fn(), post: vi.fn(), put: vi.fn(), delete: vi.fn() },
    compartilharMock: vi.fn(),
    rota: { name: 'meu-perfil', params: {} as Record<string, string>, query: {}, hash: '' },
}))
vi.mock('../../utils/api', () => ({ api: apiMock, getDeviceInfo: () => ({}) }))
vi.mock('../../utils/compartilhar', () => ({ compartilharLink: compartilharMock, precoBRL: () => null }))
vi.mock('../../utils/visitaVitrine', () => ({ registrarVisitaVitrine: vi.fn() }))
vi.mock('vue-router', () => ({ useRoute: () => rota, useRouter: () => ({ push: vi.fn(), replace: vi.fn() }) }))
vi.mock('../../stores/AuthStore', () => ({
    useAuthStore: () => ({ isAuthenticated: true, sessionToken: 't', user: { id: 'u1', username_slug: 'maria-vendedora', nome: 'Maria Vendedora', avatar_url: null } }),
}))

const ok = (body: unknown = {}) => ({ ok: true, status: 200, json: async () => body })

function montar(props: Record<string, unknown>) {
    const Host = defineComponent({ render: () => h(NMessageProvider, null, { default: () => h(UserProfile, props) }) })
    return mount(Host, { global: { plugins: [naive], stubs: { ProdutoCard: true, NavVisitante: true, VisitasVitrineLinha: true } } })
}

describe('UserProfile — link de compartilhar', () => {
    beforeEach(() => {
        Object.values(apiMock).forEach((m) => m.mockReset())
        compartilharMock.mockReset().mockResolvedValue('compartilhado')
        apiMock.get.mockImplementation(async (url: string) => {
            if (url.includes('/produtos')) return ok({ items: [], total: 0 })
            if (url.includes('by-slug') || url.includes('/u/') || url.includes('slug')) return ok({ perfil_publico: true, nome: 'Maria Vendedora', avatar_url: null })
            return ok({})
        })
        window.history.replaceState({}, '', '/meu-perfil')
        // O perfil público por @ é lido com fetch direto (rota sem login).
        vi.stubGlobal('fetch', vi.fn(async () => ok({ perfil_publico: true, nome: 'Maria Vendedora', avatar_url: null, bio: null })))
    })

    it('na aba "Meu perfil" (/meu-perfil) o link compartilhado é o público da pessoa, /u/@', async () => {
        const w = montar({ slug: 'maria-vendedora' })
        await flushPromises()
        await w.findComponent({ name: 'BotaoCompartilhar' }).find('button').trigger('click')
        await flushPromises()
        expect(compartilharMock).toHaveBeenCalledTimes(1)
        const { url } = compartilharMock.mock.calls[0]![0]
        expect(url).toBe(`${window.location.origin}/u/maria-vendedora`)
        expect(url).not.toContain('meu-perfil')
    })

    // 2026-12-20: filtros de preço e de etiqueta na vitrine do perfil.
    it('com anúncios, os filtros aparecem; trocar o filtro busca de novo com preco_min e etiqueta, e a lista vazia não some com os filtros', async () => {
        const item = { id: 'p1', titulo: 'Brinco', vendedor: { id: 'u2', username_slug: 'maria-vendedora', nome: 'Maria Vendedora', avatar_url: null }, tags: [] }
        apiMock.get.mockImplementation(async (url: string) => {
            if (url.includes('/produtos')) {
                return url.includes('preco_min')
                    ? ok({ items: [], total: 0, etiquetas: [{ chave: 'brinco', nome: 'Brinco', anuncios: 1 }], etiqueta_chave: 'brinco' })
                    : ok({ items: [item], total: 1, etiquetas: [{ chave: 'brinco', nome: 'Brinco', anuncios: 1 }] })
            }
            return ok({})
        })
        const w = montar({ slug: 'maria-vendedora' })
        await flushPromises()
        const filtros = w.findComponent({ name: 'FiltrosDoPerfil' })
        expect(filtros.exists()).toBe(true)
        expect(filtros.props('etiquetas')).toEqual([{ chave: 'brinco', nome: 'Brinco', anuncios: 1 }])

        filtros.vm.$emit('update:modelValue', { precoMin: 50, precoMax: null, etiqueta: 'brinco' })
        filtros.vm.$emit('mudou')
        await flushPromises()
        const chamadas = apiMock.get.mock.calls.map((c) => String(c[0])).filter((u) => u.includes('/produtos'))
        const chamada = chamadas[chamadas.length - 1]!
        expect(chamada).toContain('vendedor_slug=maria-vendedora')
        expect(chamada).toContain('preco_min=50')
        expect(chamada).toContain('etiqueta=brinco')
        // Nada passou no filtro: a mensagem é a do filtro, e os filtros continuam à vista.
        expect(w.text()).toContain('Nenhum anúncio com esses filtros')
        expect(w.findComponent({ name: 'FiltrosDoPerfil' }).exists()).toBe(true)
    })
})
