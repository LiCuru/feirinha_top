import { describe, it, expect, vi, afterEach } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import { defineComponent, h, nextTick } from 'vue'
import naive, { NMessageProvider } from 'naive-ui'

// Convite de instalação do PWA no navegador do celular: o Voltar fecha o
// convite em vez de sair da página.

describe('ConviteInstalarApp — Voltar fecha o convite', () => {
    afterEach(() => { vi.unstubAllGlobals(); document.body.innerHTML = '' })

    it('no Chromium mobile o convite abre no beforeinstallprompt, empurra marcador e fecha no popstate', async () => {
        vi.stubGlobal('navigator', { ...navigator, userAgent: 'Mozilla/5.0 (Linux; Android 14; Pixel) AppleWebKit/537.36 Chrome/120 Mobile Safari/537.36', standalone: false })
        window.matchMedia = ((q: string) => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, onchange: null, dispatchEvent: () => false })) as typeof window.matchMedia
        const { default: Convite } = await import('../ConviteInstalarApp.vue')
        const Host = defineComponent({ render: () => h(NMessageProvider, null, { default: () => h(Convite) }) })
        const w = mount(Host, { global: { plugins: [naive] }, attachTo: document.body })
        await flushPromises()
        const ev = Object.assign(new Event('beforeinstallprompt', { cancelable: true }), { prompt: async () => {}, userChoice: Promise.resolve({ outcome: 'dismissed' as const }) })
        window.dispatchEvent(ev)
        await nextTick(); await flushPromises()
        expect(document.body.textContent).toContain('Instalar a Feirinha?')
        expect(history.state?.popoverOpen).toBe(true)
        const modal = w.findComponent({ name: 'Modal' })
        expect(modal.props('show')).toBe(true)
        const pop = new PopStateEvent('popstate', { state: {} })
        window.dispatchEvent(pop)
        await nextTick(); await flushPromises(); await nextTick()
        // Em teste a Transition é stub e o naive não desmonta o conteúdo; o que
        // prova o fechamento é o `show` do modal cair para false.
        expect(modal.props('show')).toBe(false)
    })
})
