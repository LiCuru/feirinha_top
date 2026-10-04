import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import { createRouter, createMemoryHistory } from 'vue-router'
import naive from 'naive-ui'
import NavVisitante from '../NavVisitante.vue'
import { LIMIAR_PX, TRAVA_MS } from '../../utils/menuRecolhivel'

// Deslogado, a barra Entrar / Feirinha / Usuários se recolhe ao rolar o
// conteúdo (#app-scroll) para baixo e volta ao rolar para cima — o mesmo
// gesto do TopMenu logado (useMenuRecolhivel sobre decidirMenu).

vi.mock('../../stores/AuthStore', () => ({
    useAuthStore: () => ({ isAuthenticated: false, sessionToken: null }),
}))

const router = createRouter({
    history: createMemoryHistory(),
    routes: [
        { path: '/', component: { template: '<div />' } },
        { path: '/login', name: 'login', component: { template: '<div />' } },
    ],
})

// #app-scroll falso: jsdom não faz layout, então as medidas são explícitas.
let scrollEl: HTMLElement
let top = 0
function rolarPara(novoTop: number) {
    top = novoTop
    scrollEl.dispatchEvent(new Event('scroll'))
}

beforeEach(() => {
    vi.useFakeTimers()
    top = 0
    scrollEl = document.createElement('div')
    scrollEl.id = 'app-scroll'
    Object.defineProperty(scrollEl, 'scrollTop', { get: () => top, set: (v: number) => { top = v }, configurable: true })
    Object.defineProperty(scrollEl, 'scrollHeight', { get: () => 3000, configurable: true })
    Object.defineProperty(scrollEl, 'clientHeight', { get: () => 600, configurable: true })
    document.body.appendChild(scrollEl)
    // IntersectionObserver (faixa de identidade) não existe no jsdom.
    ;(globalThis as any).IntersectionObserver = class { observe() {} disconnect() {} unobserve() {} }
})
afterEach(() => {
    scrollEl.remove()
    vi.useRealTimers()
})

async function montar() {
    const wrapper = mount(NavVisitante, { props: { aba: 'produtos' }, global: { plugins: [naive, router] } })
    await flushPromises()
    // Altura da barra, para a regra "há conteúdo suficiente abaixo?".
    const inner = wrapper.find('.nav-visitante-abas-inner').element as HTMLElement
    Object.defineProperty(inner, 'offsetHeight', { get: () => 78, configurable: true })
    return wrapper
}

describe('NavVisitante — recolhe com o scroll (deslogado)', () => {
    it('rolar para baixo recolhe; rolar para cima mostra; perto do topo está sempre à vista', async () => {
        const wrapper = await montar()
        const nav = () => wrapper.find('.nav-visitante')
        expect(nav().classes()).toContain('is-visitante')
        expect(nav().classes()).not.toContain('recolhido')

        rolarPara(LIMIAR_PX + 30)
        await flushPromises()
        expect(nav().classes()).toContain('recolhido')
        expect(wrapper.find('.nav-visitante-recolhivel').attributes('aria-hidden')).toBe('true')

        // Dentro da trava o reajuste do navegador não conta como gesto.
        rolarPara(LIMIAR_PX + 10)
        await flushPromises()
        expect(nav().classes()).toContain('recolhido')

        vi.advanceTimersByTime(TRAVA_MS + 10)
        rolarPara(LIMIAR_PX + 10 - (LIMIAR_PX + 5))
        await flushPromises()
        expect(nav().classes()).not.toContain('recolhido')

        // De volta ao topo: nunca recolhido.
        vi.advanceTimersByTime(TRAVA_MS + 10)
        rolarPara(400); await flushPromises()
        expect(nav().classes()).toContain('recolhido')
        vi.advanceTimersByTime(TRAVA_MS + 10)
        rolarPara(0); await flushPromises()
        expect(nav().classes()).not.toContain('recolhido')
    })

    it('não recolhe quando o que falta rolar não cobre a altura da barra', async () => {
        const wrapper = await montar()
        // max = 3000 - 600 = 2400; a 2380 faltam 20px (< 78) → fica à vista.
        rolarPara(2380)
        await flushPromises()
        expect(wrapper.find('.nav-visitante').classes()).not.toContain('recolhido')
    })
})
