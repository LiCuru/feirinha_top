import { describe, it, expect, beforeEach, vi } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import naive from 'naive-ui'
import { createRouter, createMemoryHistory } from 'vue-router'
import Privacidade from '../../views/Privacidade.vue'

// Página pública: lê /terms/politica e /terms/termos sem login; sem versão
// publicada mostra o texto redigido (src/legal) com aviso, em vez de quebrar.

const router = createRouter({
    history: createMemoryHistory(),
    routes: [
        { path: '/login', name: 'login', component: { template: '<div/>' } },
        { path: '/privacidade', name: 'privacidade', component: Privacidade },
        { path: '/termos-de-uso', name: 'termos-de-uso', component: Privacidade },
    ],
})

function mockFetch(politica: unknown | null, termos: unknown | null) {
    vi.stubGlobal('fetch', vi.fn(async (url: string) => {
        const body = url.endsWith('/terms/politica') ? politica : url.endsWith('/terms/termos') ? termos : null
        return { ok: body !== null, status: body === null ? 404 : 200, json: async () => body }
    }))
}

describe('Privacidade (pública)', () => {
    beforeEach(async () => { await router.push('/privacidade'); await router.isReady() })

    it('mostra a política publicada e os termos, sem cabeçalho de autenticação', async () => {
        mockFetch({ id: 'p1', text: 'POLÍTICA X', created_at: '2026-09-01T12:00:00.000Z' }, { id: 't1', text: 'TERMOS Y', created_at: '2026-09-01T12:00:00.000Z' })
        const w = mount(Privacidade, { global: { plugins: [naive, router] } })
        await flushPromises()
        expect(w.find('[data-test="politica-texto"]').text()).toBe('POLÍTICA X')
        const chamadas = (fetch as unknown as { mock: { calls: unknown[][] } }).mock.calls.map((c) => String(c[0]))
        expect(chamadas.some((u) => u.endsWith('/terms/politica'))).toBe(true)
        expect(chamadas.some((u) => u.endsWith('/terms/termos'))).toBe(true)
        expect(w.text()).toContain('Política de Privacidade')
    })

    it('sem versão publicada mostra o texto redigido com aviso de "em revisão"', async () => {
        mockFetch(null, null)
        const w = mount(Privacidade, { global: { plugins: [naive, router] } })
        await flushPromises()
        expect(w.find('[data-test="politica-rascunho"]').exists()).toBe(true)
        expect(w.find('[data-test="politica-texto"]').exists()).toBe(false)
        expect(w.text()).toContain('Texto em revisão')
        expect(w.text()).toContain('POLÍTICA DE PRIVACIDADE — FEIRINHA TOP')
    })

    it('a versão publicada tem prioridade sobre o texto redigido', async () => {
        mockFetch({ id: 'p1', text: 'POLÍTICA X', created_at: '2026-09-01T12:00:00.000Z' }, null)
        const w = mount(Privacidade, { global: { plugins: [naive, router] } })
        await flushPromises()
        expect(w.find('[data-test="politica-rascunho"]').exists()).toBe(false)
        expect(w.find('[data-test="politica-texto"]').text()).toBe('POLÍTICA X')
    })
})
