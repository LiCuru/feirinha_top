import { describe, it, expect, beforeEach, vi } from 'vitest'
import { defineComponent } from 'vue'
import { mount, flushPromises } from '@vue/test-utils'
import { createRouter, createMemoryHistory } from 'vue-router'
import naive, { NMessageProvider, NDialogProvider } from 'naive-ui'
import { createPinia, setActivePinia } from 'pinia'
import Mercado from '../Mercado.vue'

// "Compras feitas" e "Vendas feitas" pedem ao servidor só o período escolhido
// (2026-11-13). Antes vinha o histórico inteiro a cada abertura. Estes testes
// travam o que a tela pede e o que ela faz quando o período padrão (7 dias)
// não tem nada mas existe histórico mais antigo no servidor.
const router = createRouter({
    history: createMemoryHistory(),
    routes: [
        { path: '/mercado', name: 'mercado', component: Mercado },
        { path: '/produto/:id', name: 'produto', component: { template: '<div />' } },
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

const chamadas = (prefixo: string) => apiMock.get.mock.calls.map((c) => String(c[0])).filter((u) => u.startsWith(prefixo))
let respostaCompras: (url: string) => unknown
let respostaVendas: (url: string) => unknown

let pinia = createPinia()
beforeEach(() => {
    vi.clearAllMocks()
    pinia = createPinia(); setActivePinia(pinia)
    respostaCompras = () => ({ itens: [], mais_antigos: 0, produtos_comprados: [] })
    respostaVendas = () => ({ itens: [], mais_antigos: 0, primeira_em: null })
    apiMock.get.mockImplementation(async (url: string) => {
        if (url.startsWith('/auth/compras/minhas')) return ok(respostaCompras(url))
        if (url.startsWith('/auth/compras/vendas')) return ok(respostaVendas(url))
        if (url.startsWith('/produtos')) return ok({ items: [], total: 0, page: 1, pageSize: 24, ocultos_fora_da_area: 0 })
        return ok([])
    })
    for (const id of ['topmenu-actions-slot', 'app-bottom-slot']) {
        document.getElementById(id)?.remove()
        const el = document.createElement('div'); el.id = id; document.body.appendChild(el)
    }
})

async function abrir(query: Record<string, string> = {}) {
    await router.push({ name: 'mercado', query })
    const wrapper = mount(Host, { global: { plugins: [pinia, naive, router] }, attachTo: document.body })
    await flushPromises()
    await flushPromises()
    return wrapper
}

describe('Mercado — listas de pedidos por período', () => {
    it('quando a tela abre, então pede as compras a partir do início do período padrão (7 dias)', async () => {
        const w = await abrir()
        try {
            const pedidas = chamadas('/auth/compras/minhas')
            expect(pedidas.length).toBeGreaterThan(0)
            const desde = new URL(`http://x${pedidas[0]}`).searchParams.get('desde')
            expect(desde).toBeTruthy()
            // Início do dia, 6 dias atrás (hoje conta como o 7º).
            const esperado = new Date(); esperado.setHours(0, 0, 0, 0); esperado.setDate(esperado.getDate() - 6)
            expect(new Date(desde!).getTime()).toBe(esperado.getTime())
        } finally { w.unmount() }
    })

    it('quando o período padrão vem vazio mas há pedidos mais antigos no servidor, então a tela busca o histórico inteiro', async () => {
        respostaCompras = (url) => url.includes('desde=')
            ? { itens: [], mais_antigos: 4, produtos_comprados: [] }
            : []
        const w = await abrir()
        try {
            const pedidas = chamadas('/auth/compras/minhas')
            // Primeiro por período; depois, sem `desde` (tudo).
            expect(pedidas[0]).toContain('desde=')
            expect(pedidas).toContain('/auth/compras/minhas')
        } finally { w.unmount() }
    })

    it('quando o período padrão vem vazio e não há nada mais antigo, então não busca de novo', async () => {
        const w = await abrir()
        try {
            expect(chamadas('/auth/compras/minhas').every((u) => u.includes('desde='))).toBe(true)
        } finally { w.unmount() }
    })

    it('quando um aviso manda abrir um pedido, então o id dele vai no pedido ao servidor', async () => {
        const id = '11111111-2222-4333-8444-555555555555'
        const w = await abrir({ compra: id })
        try {
            expect(chamadas('/auth/compras/minhas').some((u) => u.includes(`incluir=${id}`))).toBe(true)
        } finally { w.unmount() }
    })

    it('quando um aviso manda abrir uma venda, então Vendas feitas pede por período com o id da venda', async () => {
        const id = '99999999-2222-4333-8444-555555555555'
        const w = await abrir({ venda: id })
        try {
            // Com `?`: só a lista de vendas, não `/vendas/pendencias-grupos`
            // (aviso de colheita por grupo, 2026-11-19), que divide o prefixo.
            const pedidas = chamadas('/auth/compras/vendas?')
            expect(pedidas.length).toBeGreaterThan(0)
            expect(pedidas[0]).toContain('desde=')
            expect(pedidas[0]).toContain(`incluir=${id}`)
        } finally { w.unmount() }
    })
})
