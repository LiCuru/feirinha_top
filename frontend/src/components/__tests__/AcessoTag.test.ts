import { describe, it, expect, afterEach } from 'vitest'
import { defineComponent, nextTick } from 'vue'
import { mount } from '@vue/test-utils'
import naive from 'naive-ui'
import AcessoTag from '../AcessoTag.vue'
import TituloSticky from '../TituloSticky.vue'
import { APP_TOP_RESIZED } from '../../utils/appTop'

// The badge is position:fixed. It used to pin to the top of the scroll area —
// the SAME band the pinned title strip occupies — so it floated across the
// title. It now adds the strip's height, landing beneath it.
//
// No layout engine here, so the scroller and the strip carry stubbed metrics.

/** #app-scroll starting `top` px down the viewport. */
function fakeScroller(top: number): HTMLElement {
    const el = document.createElement('div')
    el.id = 'app-scroll'
    el.getBoundingClientRect = () => ({ height: 600, top, bottom: top + 600, left: 0, right: 360, width: 360, x: 0, y: top, toJSON: () => ({}) })
    document.body.appendChild(el)
    return el
}

/** jsdom reports offsetHeight 0 for everything; give the strip a real one. */
function stubAlturaFaixa(altura: number) {
    const faixa = document.querySelector('.titulo-sticky') as HTMLElement | null
    if (faixa) Object.defineProperty(faixa, 'offsetHeight', { value: altura, configurable: true })
    return faixa
}

function tagTop(): string {
    const tag = document.querySelector('.acesso-tag') as HTMLElement | null
    return tag?.getAttribute('style') ?? ''
}

const ComFaixa = defineComponent({
    components: { AcessoTag, TituloSticky },
    // Source order matches the real views: the badge is declared before the strip.
    template: '<div><AcessoTag nivel="gerenciar" /><TituloSticky texto="Minha produção" /></div>',
})

const SemFaixa = defineComponent({
    components: { AcessoTag },
    template: '<div><AcessoTag nivel="gerenciar" /></div>',
})

afterEach(() => { document.body.innerHTML = '' })

describe('AcessoTag — sits beneath the title strip, not over it', () => {
    it('clears the strip height so the badge starts where the title ends', async () => {
        fakeScroller(100)
        const w = mount(ComFaixa, { global: { plugins: [naive] }, attachTo: document.body })
        await nextTick()
        stubAlturaFaixa(30)
        // Re-measure now that the strip reports a height.
        window.dispatchEvent(new Event(APP_TOP_RESIZED))
        await nextTick()

        // 100 (scroller top) + 30 (strip) + 8 (gap). Anything less overlaps the title.
        expect(tagTop()).toContain('top: 138px')
        w.unmount()
    })

    it('does not leave a gap on a screen with no title strip', async () => {
        fakeScroller(100)
        const w = mount(SemFaixa, { global: { plugins: [naive] }, attachTo: document.body })
        await nextTick()
        window.dispatchEvent(new Event(APP_TOP_RESIZED))
        await nextTick()

        // No strip to clear → the original behaviour, 100 + 8.
        expect(tagTop()).toContain('top: 108px')
        w.unmount()
    })

    it('follows the strip when it grows (a long title wrapping)', async () => {
        fakeScroller(100)
        const w = mount(ComFaixa, { global: { plugins: [naive] }, attachTo: document.body })
        await nextTick()
        stubAlturaFaixa(30)
        window.dispatchEvent(new Event(APP_TOP_RESIZED))
        await nextTick()
        expect(tagTop()).toContain('top: 138px')

        // Strip grows to two lines.
        stubAlturaFaixa(56)
        window.dispatchEvent(new Event(APP_TOP_RESIZED))
        await nextTick()
        expect(tagTop()).toContain('top: 164px')
        w.unmount()
    })

    it('reserves an in-flow band so content does not start under the badge', async () => {
        fakeScroller(100)
        const w = mount(ComFaixa, { global: { plugins: [naive] }, attachTo: document.body })
        await nextTick()
        stubAlturaFaixa(30)
        // The badge itself renders 24px tall.
        const tag = document.querySelector('.acesso-tag') as HTMLElement
        Object.defineProperty(tag, 'offsetHeight', { value: 24, configurable: true })
        window.dispatchEvent(new Event(APP_TOP_RESIZED))
        await nextTick()

        const spacer = document.querySelector('.acesso-tag-spacer') as HTMLElement
        // 8 gap + 24 badge + 8 gap. Without this the first row sits underneath
        // a position:fixed badge.
        expect(spacer.getAttribute('style')).toContain('height: 40px')
        w.unmount()
    })

    it('reserves nothing when there is no badge to clear', () => {
        fakeScroller(100)
        const w = mount(defineComponent({
            components: { AcessoTag },
            template: '<div><AcessoTag :nivel="null" /></div>',
        }), { global: { plugins: [naive] }, attachTo: document.body })
        // No lens → no badge → no wasted band at the top of the view.
        expect(document.querySelector('.acesso-tag-spacer')).toBeNull()
        w.unmount()
    })

    it('does not loop when ResizeObserver fires on observe()', async () => {
        // jsdom has no ResizeObserver, so the component's `typeof` guard used to
        // skip this path entirely and the suite passed while the real browser
        // hung. This stub reproduces the spec behaviour that caused it: observe()
        // invokes the callback immediately, once per target. If measuring also
        // re-subscribes, that callback measures → subscribes → fires → forever.
        let observes = 0
        const callbacks: Array<() => void> = []
        class LoopingResizeObserver {
            private cb: () => void
            constructor(cb: () => void) { this.cb = cb; callbacks.push(cb) }
            observe() {
                observes++
                // Bail out loudly rather than hanging the test runner.
                if (observes > 50) throw new Error('ResizeObserver feedback loop')
                this.cb()
            }
            disconnect() { /* no-op */ }
            unobserve() { /* no-op */ }
        }
        const original = (globalThis as any).ResizeObserver
        ;(globalThis as any).ResizeObserver = LoopingResizeObserver

        try {
            fakeScroller(100)
            const w = mount(ComFaixa, { global: { plugins: [naive] }, attachTo: document.body })
            await nextTick()
            stubAlturaFaixa(30)
            window.dispatchEvent(new Event(APP_TOP_RESIZED))
            await nextTick()

            // One subscription per target (strip + badge), set up once on mount —
            // not one per measurement.
            expect(observes).toBeLessThanOrEqual(2)
            // And a fired callback must not add more.
            callbacks.forEach((cb) => cb())
            expect(observes).toBeLessThanOrEqual(2)
            w.unmount()
        } finally {
            ;(globalThis as any).ResizeObserver = original
        }
    })

    it('renders nothing at all outside a grupo lens', () => {
        fakeScroller(100)
        const w = mount(defineComponent({
            components: { AcessoTag },
            template: '<div><AcessoTag :nivel="null" /></div>',
        }), { global: { plugins: [naive] }, attachTo: document.body })
        expect(document.querySelector('.acesso-tag')).toBeNull()
        w.unmount()
    })
})
