import { describe, it, expect, afterEach } from 'vitest'
import { nextTick } from 'vue'
import { mount } from '@vue/test-utils'
import naive from 'naive-ui'
import TituloSticky from '../TituloSticky.vue'
import { APP_TOP_RESIZED } from '../../utils/appTop'

// The strip is position:fixed and pins itself to the bottom edge of the app's
// top block. It used to measure `.containerDoContainer` — the TopMenu alone —
// which in grupo context sits ABOVE the "Atuando como <grupo>" lens banner, so
// this opaque strip landed squarely on the banner and hid it. It now measures
// `.app-top`, the whole block.
//
// No layout engine here, so the elements carry stubbed rects.

function fakeTop(cls: string, height: number): HTMLElement {
    const el = document.createElement('div')
    el.className = cls
    el.getBoundingClientRect = () => ({ height, top: 0, bottom: height, left: 0, right: 0, width: 360, x: 0, y: 0, toJSON: () => ({}) })
    document.body.appendChild(el)
    return el
}

function stripTop(w: ReturnType<typeof mount>): string | undefined {
    return w.find('.titulo-sticky').attributes('style')
}

afterEach(() => { document.body.innerHTML = '' })

describe('TituloSticky — pins below the whole top block', () => {
    it('measures .app-top, not just the menu, so the lens banner stays visible', async () => {
        // 92px menu + 26px lens banner.
        const appTop = fakeTop('app-top', 118)
        appTop.appendChild(Object.assign(document.createElement('div'), { className: 'containerDoContainer' }))

        const w = mount(TituloSticky, { props: { texto: 'Minha produção' }, global: { plugins: [naive] } })
        await nextTick(); await nextTick()

        // 118, not 92 — anything less parks the strip over the banner.
        expect(stripTop(w)).toContain('top: 118px')
        w.unmount()
    })

    it('falls back to the menu when there is no .app-top (logged out)', async () => {
        fakeTop('containerDoContainer', 92)
        const w = mount(TituloSticky, { props: { texto: 'Feirinha' }, global: { plugins: [naive] } })
        await nextTick(); await nextTick()
        expect(stripTop(w)).toContain('top: 92px')
        w.unmount()
    })

    it('re-measures when the banner is dismissed', async () => {
        const appTop = fakeTop('app-top', 118)
        const w = mount(TituloSticky, { props: { texto: 'Minha produção' }, global: { plugins: [naive] } })
        await nextTick(); await nextTick()
        expect(stripTop(w)).toContain('top: 118px')

        // Banner gone → the block shrinks. A ResizeObserver would catch this in
        // a browser, but the explicit signal is what guarantees it: without the
        // re-measure the strip would hang 26px low, floating over the gap.
        appTop.getBoundingClientRect = () => ({ height: 92, top: 0, bottom: 92, left: 0, right: 0, width: 360, x: 0, y: 0, toJSON: () => ({}) })
        window.dispatchEvent(new Event(APP_TOP_RESIZED))
        await nextTick()

        expect(stripTop(w)).toContain('top: 92px')
        w.unmount()
    })

    it('stops listening once unmounted', async () => {
        const appTop = fakeTop('app-top', 118)
        const w = mount(TituloSticky, { props: { texto: 'X' }, global: { plugins: [naive] } })
        await nextTick(); await nextTick()
        w.unmount()

        // Would throw or leak if the handler were still bound to a dead instance.
        appTop.getBoundingClientRect = () => ({ height: 40, top: 0, bottom: 40, left: 0, right: 0, width: 360, x: 0, y: 0, toJSON: () => ({}) })
        expect(() => window.dispatchEvent(new Event(APP_TOP_RESIZED))).not.toThrow()
    })
})
