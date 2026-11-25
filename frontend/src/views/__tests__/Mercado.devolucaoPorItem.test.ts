import { describe, it, expect, beforeEach, vi } from 'vitest'
import { defineComponent } from 'vue'
import { mount, flushPromises } from '@vue/test-utils'
import { createRouter, createMemoryHistory } from 'vue-router'
import naive, { NMessageProvider, NDialogProvider } from 'naive-ui'
import { createPinia, setActivePinia } from 'pinia'
import Mercado from '../Mercado.vue'
import ArrependimentoAcao from '../../components/ArrependimentoAcao.vue'

// Devolução por item (2026-11-24): o modal "Quero devolver" lista os itens do
// pedido entregue; o que pode voltar vem com caixa de marcar (e quantidade,
// quando há mais de uma unidade); perecível vem desligado com o motivo. O
// pedido vai ao servidor com a lista do que foi marcado.
const router = createRouter({
    history: createMemoryHistory(),
    routes: [
        { path: '/mercado', name: 'mercado', component: Mercado },
        { path: '/:resto(.*)*', component: { template: '<div />' } },
    ],
})

const { apiMock } = vi.hoisted(() => ({
    apiMock: { get: vi.fn(), post: vi.fn(), put: vi.fn(), patch: vi.fn(), delete: vi.fn() },
}))
vi.mock('../../utils/api', () => ({ api: apiMock, getDeviceInfo: () => ({}) }))

const ok = (body: unknown = {}) => ({ ok: true, status: 200, json: async () => body })
const Host = defineComponent({
    components: { NMessageProvider, NDialogProvider },
    template: '<n-dialog-provider><n-message-provider><router-view /></n-message-provider></n-dialog-provider>',
})

const pedido = (status = 'entregue') => ({
    id: 'c1', status, criado_em: new Date().toISOString(), total: 128,
    comprador: { id: 'u1', nome: 'Maria Compradora' }, vendedor: { id: 'u2', nome: 'Ana Vendedora' },
    frete: { metodo: 'local', valor: 8 },
    itens: [
        { id: 'cafe', titulo: 'Café', quantidade: 3, preco_unitario: 30, nao_entregue: false, perecivel: false, devolvido: 0, devolucao_pendente: 0, pode_devolver: status === 'entregue' ? 3 : 0 },
        { id: 'alface', titulo: 'Alface', quantidade: 1, preco_unitario: 30, nao_entregue: false, perecivel: true, devolvido: 0, devolucao_pendente: 0, pode_devolver: 0 },
    ],
    pix: { status: 'paid', valor: 128, comprovantes: [], comprovante: null },
    arrependimento: { elegivel: true, ate: null, motivo_inelegivel: null, texto: 'Você pode desistir em até 7 dias após receber (CDC art. 49).' },
    devolucao: { elegivel: true, ate: null, solicitada: false, parcial: false, valor_pendente: null, devolvido_valor: null },
    workflow: {},
})

let pinia = createPinia()
let statusDoPedido = 'entregue'
beforeEach(() => {
    vi.clearAllMocks()
    document.body.innerHTML = ''
    statusDoPedido = 'entregue'
    pinia = createPinia(); setActivePinia(pinia)
    apiMock.get.mockImplementation(async (url: string) => {
        if (url.startsWith('/auth/compras/minhas')) return ok({ itens: [pedido(statusDoPedido)], mais_antigos: 0, produtos_comprados: [] })
        if (url.startsWith('/auth/compras/vendas')) return ok({ itens: [], mais_antigos: 0, primeira_em: null })
        if (url.startsWith('/produtos')) return ok({ items: [], total: 0, page: 1, pageSize: 24, ocultos_fora_da_area: 0 })
        return ok([])
    })
    apiMock.post.mockImplementation(async () => ok({}))
    for (const id of ['topmenu-actions-slot', 'app-bottom-slot']) {
        const el = document.createElement('div'); el.id = id; document.body.appendChild(el)
    }
})

async function abrirModal() {
    await router.push({ name: 'mercado', query: { compra: 'c1' } })
    const wrapper = mount(Host, { global: { plugins: [pinia, naive, router], stubs: { ComprovantesPix: true, PixUsado: true } }, attachTo: document.body })
    await flushPromises()
    await flushPromises()
    wrapper.findComponent(ArrependimentoAcao).vm.$emit('desistir')
    await flushPromises()
    return wrapper
}
const q = (sel: string) => document.querySelector(sel) as HTMLElement | null
const caixa = (id: string) => q(`[data-test="devolucao-item-${id}"]`)!

describe('Mercado — devolução por item', () => {
    it('lista os itens, desliga o perecível, calcula o valor e manda só o que foi marcado', async () => {
        const w = await abrirModal()
        try {
            expect(q('[data-test="devolucao-itens"]')).not.toBeNull()
            expect(caixa('alface').classList.contains('n-checkbox--disabled')).toBe(true)
            expect(q('[data-test="devolucao-itens"]')!.textContent).toContain('perecível, sem os 7 dias')
            // Nada marcado: o botão fica desligado.
            expect((q('[data-test="devolucao-confirmar"]') as HTMLButtonElement).disabled).toBe(true)

            caixa('cafe').click()
            await flushPromises()
            // Marcar leva todas as unidades; o seletor de quantidade aparece.
            expect(q('[data-test="devolucao-valor"]')!.textContent).toContain('90,00')
            expect(q('[data-test="devolucao-valor"]')!.textContent).toContain('frete de')
            const menos = q('[data-test="devolucao-qtd-cafe"] .n-input-number-suffix button, [data-test="devolucao-qtd-cafe"] button') as HTMLButtonElement
            expect(menos).not.toBeNull()
            const input = q('[data-test="devolucao-qtd-cafe"] input') as HTMLInputElement
            input.value = '1'
            input.dispatchEvent(new Event('input'))
            input.dispatchEvent(new Event('blur'))
            await flushPromises()
            expect(q('[data-test="devolucao-valor"]')!.textContent).toContain('30,00')

            q('[data-test="devolucao-confirmar"]')!.click()
            await flushPromises()
            expect(apiMock.post).toHaveBeenCalledWith('/auth/compras/c1/devolucao', { motivo: null, itens: [{ compra_produto_id: 'cafe', quantidade: 1 }] })
        } finally { w.unmount() }
    })

    it('antes da entrega não há lista: a desistência é do pedido inteiro', async () => {
        statusDoPedido = 'pago'
        const w = await abrirModal()
        try {
            expect(q('[data-test="devolucao-itens"]')).toBeNull()
            expect(q('[data-test="devolucao-pedido-inteiro"]')!.textContent).toContain('pedido inteiro')
            q('[data-test="devolucao-confirmar"]')!.click()
            await flushPromises()
            expect(apiMock.post).toHaveBeenCalledWith('/auth/compras/c1/devolucao', { motivo: null })
        } finally { w.unmount() }
    })
})
