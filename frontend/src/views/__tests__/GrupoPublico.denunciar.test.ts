import { describe, it, expect, vi } from 'vitest'
import { defineComponent, h } from 'vue'
import { mount, flushPromises } from '@vue/test-utils'
import { createPinia } from 'pinia'
import naive, { NMessageProvider } from 'naive-ui'
import GrupoPublico from '../GrupoPublico.vue'

// O card da vitrine do grupo tem o mesmo "Denunciar este produto" do card da
// feirinha e da vitrine da pessoa (2026-12-28; antes vinha desligado).

const { apiMock } = vi.hoisted(() => ({
    apiMock: { get: vi.fn(), post: vi.fn(), put: vi.fn(), patch: vi.fn(), delete: vi.fn() },
}))
vi.mock('../../utils/api', () => ({ api: apiMock, getDeviceInfo: () => ({}) }))
vi.mock('../../utils/visitaVitrine', () => ({ registrarVisitaVitrine: vi.fn() }))
vi.mock('vue-router', () => ({
    useRoute: () => ({ params: { slug: 'horta' }, query: {} }),
    useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
}))
vi.mock('../../stores/AuthStore', () => ({
    useAuthStore: () => ({ isAuthenticated: true, sessionToken: 't', user: { id: 'u1' } }),
}))

const ok = (body: unknown = {}) => ({ ok: true, status: 200, json: async () => body })

describe('GrupoPublico — denunciar no card', () => {
    it('o card do anúncio do grupo mostra "Denunciar este produto"', async () => {
        const slot = document.createElement('div')
        slot.id = 'topmenu-actions-slot'
        document.body.appendChild(slot)
        const grupo = { id: 'g1', nome: 'Horta', username_slug: 'horta' }
        const item = { id: 'p1', titulo: 'Alface', vendedor: { id: 'u2', username_slug: 'ana', nome: 'Ana', avatar_url: null }, grupo_vendedor: grupo, tags: [], imagens: [], variantes: [] }
        apiMock.get.mockImplementation(async (url: string) => ok(url.includes('/auth/produtos?') ? { items: [item], etiquetas: [] } : {}))
        vi.stubGlobal('fetch', vi.fn(async () => ok({ ...grupo, bio: null, logo_url: null, is_vendedor: true, perfil_publico: true })))
        const Host = defineComponent({ render: () => h(NMessageProvider, null, { default: () => h(GrupoPublico) }) })
        const w = mount(Host, { global: { plugins: [naive, createPinia()], stubs: { VisitasVitrineLinha: true, TituloSticky: true } } })
        await flushPromises()
        expect(w.find('.produto-card [title="Denunciar este produto"]').exists()).toBe(true)
    })
})
