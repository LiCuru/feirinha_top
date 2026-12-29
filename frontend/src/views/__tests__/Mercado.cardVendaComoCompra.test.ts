import { describe, it, expect, beforeEach, vi } from 'vitest'
import { defineComponent } from 'vue'
import { mount, flushPromises } from '@vue/test-utils'
import { createRouter, createMemoryHistory } from 'vue-router'
import naive, { NMessageProvider, NDialogProvider } from 'naive-ui'
import { createPinia, setActivePinia } from 'pinia'
import Mercado from '../Mercado.vue'
import { divisaoLinhas } from '../mercado/useMercadoCarrinho'
import ComprovantesPix from '../../components/ComprovantesPix.vue'

// O card de Vendas feitas tem o mesmo desenho do card de Minhas compras
// (2026-11-23): mesma classe de corpo (títulos de bloco grandes), a divisão
// do dinheiro em lista nome / detalhe / valor com linha de total, e os
// comprovantes em lista. O que é só de quem vende (etapas, baixa) continua.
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

const pedido = () => ({
    id: 'v1', status: 'pago', criado_em: new Date().toISOString(), total: 58,
    comprador: { id: 'u1', nome: 'Maria Compradora' }, vendedor: { id: 'u2', nome: 'Ana Vendedora' },
    endereco: { id: 'end1', resumo: 'Rua das Flores, 10, Centro' },
    frete: { metodo: 'local', valor: 8 },
    itens: [{ id: 'i1', titulo: 'Brinco azul', quantidade: 2, preco_unitario: 25 }],
    divisao: { grupo: null, produtor: { valor: 58 }, produtores: [{ id: 'u2', nome: 'Ana Vendedora', valor: 58 }], frete: { para: 'produtor', valor: 8 } },
    pix: { status: 'paid', comprovantes: [{ enviado_em: new Date().toISOString(), url: '/x', conferido: true }], comprovante: null },
    workflow: {},
})

let pinia = createPinia()
beforeEach(() => {
    vi.clearAllMocks()
    document.body.innerHTML = ''
    pinia = createPinia(); setActivePinia(pinia)
    apiMock.get.mockImplementation(async (url: string) => {
        if (url.startsWith('/auth/compras/vendas')) return ok({ itens: [pedido()], mais_antigos: 0, primeira_em: null })
        if (url.startsWith('/auth/compras/minhas')) return ok({ itens: [pedido()], mais_antigos: 0, produtos_comprados: [] })
        if (url.startsWith('/produtos')) return ok({ items: [], total: 0, page: 1, pageSize: 24, ocultos_fora_da_area: 0 })
        return ok([])
    })
    for (const id of ['topmenu-actions-slot', 'app-bottom-slot']) {
        const el = document.createElement('div'); el.id = id; document.body.appendChild(el)
    }
})

async function abrir(query: Record<string, string>) {
    await router.push({ name: 'mercado', query })
    const wrapper = mount(Host, { global: { plugins: [pinia, naive, router], stubs: { ComprovantesPix: true, PixUsado: true } }, attachTo: document.body })
    await flushPromises()
    await flushPromises()
    return wrapper
}
const linhas = (lista: Element) => [...lista.querySelectorAll('.batch-item')].map((li) => [...li.children].map((s) => s.textContent!.trim()))

describe('Mercado — card da venda no desenho do card da compra', () => {
    it('corpo com a mesma classe, divisão em lista com total, comprovantes em lista; as etapas de quem vende continuam', async () => {
        const w = await abrir({ venda: 'v1' })
        try {
            const corpo = document.querySelector('[data-test="venda-detalhe"]')!
            expect(corpo).not.toBeNull()
            expect(corpo.classList.contains('compra-detalhe')).toBe(true)

            expect(corpo.querySelector('[data-test="venda-divisao-titulo"]')!.textContent).toBe('Para onde vai o dinheiro')
            const divisao = corpo.querySelector('[data-test="venda-divisao"]')!
            expect(linhas(divisao)).toEqual([
                ['Produtor — Ana Vendedora', 'pelos produtos', expect.stringContaining('50,00')],
                ['Frete', 'vai para o produtor', expect.stringContaining('8,00')],
            ])
            expect(divisao.nextElementSibling!.classList.contains('batch-total-linha')).toBe(true)
            expect(divisao.nextElementSibling!.textContent).toContain('58,00')
            // A caixa antiga da divisão saiu.
            expect(corpo.querySelector('.divisao')).toBeNull()

            const comprovantes = w.findAllComponents(ComprovantesPix)
            expect(comprovantes.length).toBeGreaterThan(0)
            for (const c of comprovantes) expect(c.props('emLista')).toBe(true)

            // Só de quem vende: a fileira de etapas segue no card.
            expect(corpo.querySelector('.workflow-row')).not.toBeNull()
        } finally { w.unmount() }
    })

    it('D174: venda de grupo mostra a soma de quem produziu, sem nomes', () => {
        const c = (valor: number, grupo: number) => ({ divisao: { grupo: { nome: 'Associação', valor: grupo, pct: 10 }, produtor: { valor }, produtores: [], frete: null } }) as any
        expect(divisaoLinhas(c(90, 10)).map((l) => [l.nome, l.valor])).toEqual([['Grupo — Associação', 10], ['Quem produziu', 90]])
        expect(divisaoLinhas(c(0, 100)).map((l) => l.nome)).toEqual(['Grupo — Associação']) // tudo do grupo
    })

    it('o card da compra e o da venda mostram a divisão do mesmo jeito', async () => {
        const venda = await abrir({ venda: 'v1' })
        const daVenda = linhas(document.querySelector('[data-test="venda-divisao"]')!)
        venda.unmount()
        document.body.innerHTML = '<div id="topmenu-actions-slot"></div><div id="app-bottom-slot"></div>'
        const compra = await abrir({ compra: 'v1' })
        try {
            expect(linhas(document.querySelector('[data-test="compra-divisao"]')!)).toEqual(daVenda)
        } finally { compra.unmount() }
    })
})
