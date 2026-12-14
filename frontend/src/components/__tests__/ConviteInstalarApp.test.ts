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

    it('no Firefox do celular (sem beforeinstallprompt) o convite não aparece, nem depois de muitos toques', async () => {
        vi.stubGlobal('navigator', { ...navigator, userAgent: 'Mozilla/5.0 (Android 14; Mobile; rv:133.0) Gecko/133.0 Firefox/133.0', standalone: false })
        window.matchMedia = ((q: string) => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, onchange: null, dispatchEvent: () => false })) as any
        // O Firefox nunca dispara `beforeinstallprompt`: aqui nenhum evento é enviado.
        const { default: Convite } = await import('../ConviteInstalarApp.vue')
        const Host = defineComponent({ render: () => h(NMessageProvider, null, { default: () => h(Convite) }) })
        const w = mount(Host, { global: { plugins: [naive] }, attachTo: document.body })
        await flushPromises()
        const modal = w.findComponent({ name: 'Modal' })
        expect(modal.props('show')).toBe(false)
        // A cadência de dez toques também não o traz de volta.
        for (let i = 0; i < 25; i++) document.body.click()
        await nextTick(); await flushPromises()
        expect(modal.props('show')).toBe(false)
        expect(document.body.textContent).not.toContain('Instalar a Feirinha?')
    })

    // O Chrome Android manda `appinstalled` duas vezes (no aceite e quando o
    // WebAPK termina). O aviso sai uma vez só, no segundo — ou no prazo.
    async function montar() {
        vi.stubGlobal('navigator', { ...navigator, userAgent: 'Mozilla/5.0 (Linux; Android 14; Pixel) AppleWebKit/537.36 Chrome/120 Mobile Safari/537.36', standalone: false })
        window.matchMedia = ((q: string) => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, onchange: null, dispatchEvent: () => false })) as typeof window.matchMedia
        const { default: Convite } = await import('../ConviteInstalarApp.vue')
        const Host = defineComponent({ render: () => h(NMessageProvider, null, { default: () => h(Convite) }) })
        const w = mount(Host, { global: { plugins: [naive] }, attachTo: document.body })
        await flushPromises()
        return w
    }
    const avisos = () => (document.body.textContent ?? '').split('Feirinha Top instalado!').length - 1

    it('o primeiro appinstalled fica em silêncio e o segundo avisa, uma vez só', async () => {
        vi.useFakeTimers()
        try {
            const w = await montar()
            window.dispatchEvent(new Event('appinstalled'))
            await nextTick()
            expect(avisos()).toBe(0)
            window.dispatchEvent(new Event('appinstalled'))
            await nextTick()
            expect(avisos()).toBe(1)
            // Um terceiro evento não repete o aviso, e o prazo armado pelo
            // primeiro foi cancelado (a mensagem some sozinha após 6 s).
            window.dispatchEvent(new Event('appinstalled'))
            await nextTick()
            expect(avisos()).toBe(1)
            vi.advanceTimersByTime(31_000)
            await nextTick()
            expect(avisos()).toBe(0)
            w.unmount()
        } finally { vi.useRealTimers() }
    })

    it('se o segundo appinstalled não vier, o aviso sai ao fim do prazo', async () => {
        vi.useFakeTimers()
        try {
            const w = await montar()
            window.dispatchEvent(new Event('appinstalled'))
            vi.advanceTimersByTime(29_000)
            await nextTick()
            expect(avisos()).toBe(0)
            vi.advanceTimersByTime(2_000)
            await nextTick()
            expect(avisos()).toBe(1)
            w.unmount()
        } finally { vi.useRealTimers() }
    })
})
