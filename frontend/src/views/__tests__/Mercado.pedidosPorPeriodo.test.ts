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
let entregas: unknown[]

let pinia = createPinia()
beforeEach(() => {
    vi.clearAllMocks()
    pinia = createPinia(); setActivePinia(pinia)
    entregas = []
    respostaCompras = () => ({ itens: [], mais_antigos: 0, produtos_comprados: [] })
    respostaVendas = () => ({ itens: [], mais_antigos: 0, primeira_em: null })
    apiMock.get.mockImplementation(async (url: string) => {
        if (url.startsWith('/auth/compras/minhas')) return ok(respostaCompras(url))
        if (url.startsWith('/auth/compras/vendas')) return ok(respostaVendas(url))
        if (url.startsWith('/auth/compras/entregas/historico')) return ok({ entregas, mais_antigas: 0 })
        if (url === '/auth/compras/entregas') return ok(entregas)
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

describe('Mercado — vendas travadas por falta do repasse (D171)', () => {
    it('o servidor recusa a lista: a explicação entra no lugar da aba, e volta ao normal quando ele libera', async () => {
        const antes = apiMock.get.getMockImplementation()!
        let travada = true
        apiMock.get.mockImplementation(async (url: string) => (travada && url.startsWith('/auth/compras/vendas?'))
            ? { ok: false, status: 403, json: async () => ({ error: 'x', code: 'REPASSE_NAO_CADASTRADO' }) }
            : antes(url))
        const w = await abrir({ aba: 'vendas' })
        try {
            expect(w.find('[data-test="vendas-travadas"]').exists()).toBe(true)
            expect(document.body.textContent).toContain('o restante de cada venda é de')
            expect(w.find('.painel-pedidos').exists()).toBe(false)
            travada = false
        } finally { w.unmount() }
        const w2 = await abrir({ aba: 'vendas' })
        try {
            expect(w2.find('[data-test="vendas-travadas"]').exists()).toBe(false)
            expect(w2.find('.painel-pedidos').exists()).toBe(true)
        } finally { w2.unmount() }
    })
})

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

describe('Mercado — filtros de quem vende', () => {
    const pedido = (id: string, nome: string, titulo: string) => ({
        id, comprador: { id, nome }, criado_em: new Date().toISOString(),
        itens: [{ id, titulo, quantidade: 1 }], itens_count: 1,
    })

    it('combina busca sem acentos e etapa, atualiza os totais e permite voltar ao período inteiro', async () => {
        respostaVendas = () => ({ itens: [
            { ...pedido('1', 'João', 'Café'), status: 'pago', total: 25 },
            { ...pedido('2', 'Ana', 'Café'), status: 'entregue', total: 50 },
        ], mais_antigos: 0 })
        const w = await abrir()
        try {
            const vm = w.findComponent(Mercado).vm
            vm.modo = 'vender'
            await vm.irMinhasVendas()
            await flushPromises()
            const painel = w.get('.painel-pedidos')
            await painel.get('.ferramentas input').setValue('CAFE   joao')
            expect(painel.get('[data-test="vendas-toggle-pendentes"]').text()).toContain('25,00')
            expect(painel.get('[data-test="vendas-toggle-entregues"]').text()).toContain('0 entregues')
            await painel.get('.ferramentas input').setValue('')
            await painel.get('select').setValue('entregue')
            expect(painel.findAll('.batch-card')).toHaveLength(1)
            expect(painel.get('.batch-card').text()).toContain('Ana')
            await painel.get('.linha-resumo button').trigger('click')
            expect(painel.findAll('.batch-card')).toHaveLength(2)
            await painel.get('.linha-filtros button').trigger('click')
            expect(painel.find('[data-test="vendas-csv"]').exists()).toBe(true)
            expect(painel.find('[data-test="vendas-resumo-ano"]').exists()).toBe(true)
        } finally { w.unmount() }
    })

    it('busca endereço e limpa a combinação sem resultado com o método de entrega', async () => {
        entregas = [
            { ...pedido('1', 'Ana', 'Café'), frete_metodo: 'local', endereco: { resumo: 'Rua Acácia' } },
            { ...pedido('2', 'João', 'Mel'), frete_metodo: 'retirada' },
        ]
        const w = await abrir()
        try {
            const vm = w.findComponent(Mercado).vm
            vm.modo = 'vender'
            vm.irEntregas()
            await flushPromises()
            const painel = w.get('.painel-pedidos')
            await painel.get('input').setValue('acacia')
            expect(painel.findAll('.proc-header')).toHaveLength(1)
            expect(painel.get('.proc-header').text()).toContain('Ana')
            await painel.get('.metodos button:nth-child(2)').trigger('click')
            expect(painel.text()).toContain('Nenhuma entrega com esses filtros')
            await painel.get('.linha-resumo button').trigger('click')
            expect(painel.findAll('.proc-header')).toHaveLength(2)
        } finally { w.unmount() }
    })

    // 2026-12-28: o mesmo filtro de Vendas feitas nas duas telas de entregas.
    it('Entregas pendentes filtra por etapa, nota e período, abre em "Tudo" e mostra o último estado', async () => {
        const dias = (n: number) => new Date(Date.now() - n * 86_400_000).toISOString()
        entregas = [
            { ...pedido('1', 'Ana', 'Café'), status: 'separado', estado_em: dias(0), frete_metodo: 'local', nota_fiscal: { exigida: true, anexada: false } },
            { ...pedido('2', 'João', 'Mel'), status: 'pago', estado_em: dias(40), frete_metodo: 'retirada', nota_fiscal: { exigida: false, anexada: true } },
        ]
        const w = await abrir()
        try {
            const vm = w.findComponent(Mercado).vm
            vm.modo = 'vender'
            vm.irEntregas()
            await flushPromises()
            const painel = w.get('.painel-pedidos')
            const nomes = () => painel.findAll('.proc-rotulo').map(n => n.text())
            expect(nomes()).toEqual(['Ana', 'João'])
            expect(painel.get('[data-test="entrega-estado"]').text()).toContain('Separado em')
            const etapa = painel.get('select')
            expect(etapa.findAll('option').map(o => o.text())).toEqual([
                'Todas as etapas (2)', '2. Pagamento confirmado (1)', '3. Separado (1)', '4. Conferido (0)', 'Com nota fiscal (1)', 'Sem nota fiscal (1)',
            ])
            await etapa.setValue('separado')
            expect(nomes()).toEqual(['Ana'])
            await etapa.setValue('com_nota')
            expect(nomes()).toEqual(['João'])
            await painel.get('.linha-resumo button').trigger('click')
            await painel.get('.atalhos button').trigger('click')
            expect(nomes()).toEqual(['Ana'])
            await painel.get('.linha-resumo button').trigger('click')
            expect(nomes()).toEqual(['Ana', 'João'])
        } finally { w.unmount() }
    })

    it('Histórico filtra por nota e põe primeiro quem entregou por último', async () => {
        const feita = { frete_metodo: 'local', entregue_em: new Date().toISOString() }
        const luis = { id: '1', nome: 'Luís' }
        entregas = [
            { ...pedido('1', 'Ana', 'Café'), ...feita, entregador: { id: '2', nome: 'Marta' }, nota_exigida: true, nota_anexada: true },
            { ...pedido('2', 'João', 'Mel'), ...feita, entregador: luis, nota_exigida: true, nota_anexada: false },
            { ...pedido('3', 'Bia', 'Mel'), ...feita, entregador: luis, nota_exigida: false, nota_anexada: false },
        ]
        const w = await abrir()
        try {
            const vm = w.findComponent(Mercado).vm
            vm.modo = 'vender'
            vm.irHistoricoEntregas()
            await flushPromises()
            const painel = w.get('.painel-pedidos')
            const quem = () => painel.findAll('.entregador-topo .pedido-titulo').map(n => n.text())
            expect(quem()).toEqual(['Marta', 'Luís'])
            await painel.get('select').setValue('sem_nota')
            expect(quem()).toEqual(['Luís'])
            expect(painel.get('.linha-resumo').text()).toContain('1 entrega concluída')
            await painel.get('.linha-resumo button').trigger('click')
            expect(quem()).toEqual(['Marta', 'Luís'])
        } finally { w.unmount() }
    })

    it.each(['retirada', 'local'])('confere o pedido no histórico antes de desfazer uma entrega (%s)', async (metodo) => {
        const retirada = metodo === 'retirada'
        entregas = [{ ...pedido('p1', 'Ana', 'Café'), frete_metodo: metodo, entregue_em: new Date().toISOString() }]
        apiMock.post.mockResolvedValue(ok())
        const w = await abrir()
        try {
            const vm = w.findComponent(Mercado).vm
            vm.modo = 'vender'
            vm.irHistoricoEntregas()
            await flushPromises()
            await w.get('.entregador-topo').trigger('click')
            await w.get('.entregas-gavetas .proc-header').trigger('click')
            await flushPromises()
            await w.get('[data-test="entrega-desfazer-botao"]').trigger('click')
            await flushPromises()
            const modal = document.querySelector('[data-test="entrega-desfazer-modal"]')!
            expect(modal.getAttribute('aria-label')).toBe(retirada ? 'Desfazer retirada?' : 'Desfazer entrega?')
            expect(modal.textContent).toContain('Pedido de Ana')
            expect(modal.textContent).toContain('Confirmada em')
            expect(modal.textContent).toContain('Entregas pendentes')
            expect(modal.textContent).toContain('avisar quem comprou')
            const detalhes = modal.querySelector('details')!
            expect(detalhes.open).toBe(false)
            detalhes.querySelector('summary')!.click()
            expect(detalhes.open).toBe(true)
            expect(detalhes.textContent).toContain('prazo para desistir da compra')
            const acao = retirada ? 'Cancelar' : 'Desfazer'
            const botoes = modal.querySelectorAll<HTMLButtonElement>('.acoes-confirmacao button')
            Array.from(botoes).find(b => b.textContent?.trim() === acao)!.click()
            await flushPromises()
            expect(vm.desfazerEntregaOpen).toBe(false)
            if (retirada) expect(apiMock.post).not.toHaveBeenCalledWith('/auth/compras/p1/reverter', {})
            else expect(apiMock.post).toHaveBeenCalledWith('/auth/compras/p1/reverter', {})
        } finally { w.unmount() }
    })

    it('mantém o pagador visível com busca vazia e recalcula entregadores e postagem por rastreio', async () => {
        const postado = { entregue_em: new Date().toISOString(), frete_metodo: 'correios' }
        entregas = [
            { ...pedido('1', 'Ana', 'Café'), ...postado, frete_rastreio: 'AA123', frete_custo_pago_por: 'membro', frete_custo_real: 12, entregador: { id: '1', nome: 'Luís' } },
            { ...pedido('2', 'João', 'Mel'), ...postado, frete_rastreio: 'BB234', frete_custo_pago_por: 'grupo', frete_custo_real: 20, entregador: { id: '2', nome: 'Marta' } },
        ]
        const w = await abrir()
        try {
            const vm = w.findComponent(Mercado).vm
            vm.modo = 'vender'
            vm.irHistoricoEntregas()
            await flushPromises()
            const painel = w.get('.painel-pedidos')
            await painel.get('input').setValue('aa123')
            expect(painel.get('.valores-historico').text()).toContain('12,00')
            expect(painel.get('.entregador-topo').text()).toContain('Luís')
            await painel.get('.pagador select').setValue('membro')
            await painel.get('input').setValue('inexistente')
            expect(painel.find('.entregador-topo').exists()).toBe(false)
            expect(painel.find('.pagador select').exists()).toBe(true)
            await painel.get('.linha-resumo button').trigger('click')
            expect(painel.findAll('.entregador-topo')).toHaveLength(2)
            expect(painel.get('.valores-historico').text()).toContain('32,00')
        } finally { w.unmount() }
    })
})
