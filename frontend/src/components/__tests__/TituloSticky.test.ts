import { describe, it, expect, afterEach, vi } from 'vitest'
import { nextTick } from 'vue'
import { mount } from '@vue/test-utils'
import naive from 'naive-ui'
import TituloSticky from '../TituloSticky.vue'

// 2026-10-23: a faixa do título é filha da casca (App.vue), teleportada para
// `#app-titulo-slot` — fora da área que rola e desliza. Sem o slot (casca de
// visitante, testes de tela) fica no lugar. Nada de position:fixed, nada de
// medir o topo: foi isso que fazia a faixa pular no arrasto entre abas e
// impedia o invólucro de ser camada permanente.

afterEach(() => { document.body.innerHTML = '' })

describe('TituloSticky — faixa do título na casca', () => {
    it('sem o slot, renderiza no lugar com texto e ícone', async () => {
        const w = mount(TituloSticky, { props: { texto: 'Minha produção', icone: 'plantas' }, global: { plugins: [naive] }, attachTo: document.body })
        await nextTick()
        expect(w.find('.titulo-sticky-texto').text()).toBe('Minha produção')
        expect(w.find('.titulo-sticky-icone').exists()).toBe(true)
        // Nem fixed nem spacer: é um filho normal.
        expect(w.find('.titulo-sticky').attributes('style') ?? '').not.toContain('top:')
        expect(w.find('.titulo-sticky-spacer').exists()).toBe(false)
        w.unmount()
    })

    it('com o slot da casca, a faixa vai para lá (fora da área que desliza)', async () => {
        const slot = document.createElement('div'); slot.id = 'app-titulo-slot'; document.body.appendChild(slot)
        const scroller = document.createElement('div'); scroller.id = 'app-scroll'; document.body.appendChild(scroller)
        const w = mount(TituloSticky, { props: { texto: 'Feirinha' }, global: { plugins: [naive] }, attachTo: document.body })
        await nextTick()
        expect(slot.querySelector('.titulo-sticky-texto')?.textContent).toBe('Feirinha')
        w.unmount()
        await nextTick()
        // Desmontar a tela limpa o slot.
        expect(slot.querySelector('.titulo-sticky')).toBeNull()
    })

    it('tocar na faixa volta ao topo da área de rolagem', async () => {
        const scroller = document.createElement('div'); scroller.id = 'app-scroll'; document.body.appendChild(scroller)
        const scrollTo = vi.fn(); (scroller as any).scrollTo = scrollTo
        const w = mount(TituloSticky, { props: { texto: 'X' }, global: { plugins: [naive] }, attachTo: document.body })
        await w.find('.titulo-sticky').trigger('click')
        expect(scrollTo).toHaveBeenCalledWith({ top: 0, behavior: 'smooth' })
        w.unmount()
    })
})
