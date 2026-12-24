import { describe, it, expect, beforeEach, vi } from 'vitest'
import { defineComponent, nextTick } from 'vue'
import { mount, flushPromises, type VueWrapper } from '@vue/test-utils'
import { createRouter, createMemoryHistory } from 'vue-router'
import naive, { NMessageProvider } from 'naive-ui'
import { createPinia } from 'pinia'
import GastosResumo from '../GastosResumo.vue'
import { setGrupoContexto } from '../../stores/GrupoContexto'

// 2026-10-23 — o card de Finanças mostra e edita a DESCRIÇÃO e as FOTOS da
// entidade da linha (anúncio / produto artesanal), e a face "Minhas finanças"
// da lente registra as horas DA PESSOA no anúncio do grupo, com R$/h derivado
// do quinhão: (meu quinhão nos anúncios da linha) ÷ minhas horas (D75: sem
// gastos de produção, o quinhão é o saldo da pessoa).

const router = createRouter({
    history: createMemoryHistory(),
    routes: [
        { path: '/', component: { template: '<div />' } },
        { path: '/gastos', name: 'gastos', component: { template: '<div />' } },
        { path: '/minhas-financas', name: 'minhas-financas', component: { template: '<div />' } },
        { path: '/u/:slug', name: 'user-profile', component: { template: '<div />' } },
        { path: '/atividades/:atividadeId', name: 'atividade-detail', component: { template: '<div />' } },
        { path: '/mercado', name: 'mercado', component: { template: '<div />' } },
    ],
})

const { apiMock } = vi.hoisted(() => ({
    apiMock: { get: vi.fn(), post: vi.fn(), put: vi.fn(), patch: vi.fn(), delete: vi.fn() },
}))
vi.mock('../../utils/api', () => ({ api: apiMock }))

const ok = (body: unknown = {}) => ({ ok: true, json: async () => body })
const PERMISSOES_GESTOR = { can_manage: true, is_creator: true, permissoes: [] }

const LINHA_ANUNCIO = {
    especie_nome_popular: 'Cesta do grupo',
    produto_artesanal_id: null, produto_row_id: 'pv-cesta', total: 0, count: 0, earned: 50,
    processos: [], vendas: [{ produto_id: 'pv-cesta', titulo: 'Cesta do grupo', unidades: 1, receita: 50, compras: [] }],
    atividades: [], responsaveis: [], imagens: ['https://x/cesta.jpg'],
    horas: 2, valor_hora: null,
    registros_horas: [{ id: 'h1', horas: 2, nota: 'embalar', data_trabalho: '2026-10-20', created_at: '2026-10-20T10:00:00.000Z', creator: null }],
    descricao: 'cesta com 6 itens da horta',
    fotos_editaveis: [{ id: 'img1', url: 'https://x/cesta.jpg' }],
}
const LINHA_PA = {
    especie_nome_popular: 'Geleia',
    produto_artesanal_id: 'pa1', produto_row_id: null, total: 0, count: 0, earned: 0,
    processos: [], vendas: [], atividades: [], responsaveis: [], imagens: [],
    horas: 0, valor_hora: null, registros_horas: [],
    descricao: null, fotos_editaveis: [],
}
const RESUMO = { total_geral: 0, total_earned: 50, from: null, to: null, por_especie: [LINHA_ANUNCIO, LINHA_PA], atividades: [], atividades_avulsas: [] }
const MINHA_PARTE = {
    produtos: [{ post_id: 'pv-cesta', titulo: 'Cesta do grupo', unidades: 1, vendido: 50, quinhao: 40, parte_grupo: 10, imagens: [], compras: [] }],
    totais: { vendido: 50, quinhao: 40, grupo: 10 },
    gastos_sobrepostos: false,
    entregas: [], totais_entregas: { recebido: 0, a_receber: 0 },
}

const Host = defineComponent({
    components: { NMessageProvider, GastosResumo },
    template: '<n-message-provider><gastos-resumo /></n-message-provider>',
})
async function mountResumo(): Promise<{ wrapper: VueWrapper; state: any }> {
    const wrapper = mount(Host, { global: { plugins: [createPinia(), naive, router] } })
    await flushPromises()
    const state = (wrapper.findComponent(GastosResumo).vm as any).$.setupState
    return { wrapper, state }
}
const linhaDe = (wrapper: VueWrapper, titulo: string) =>
    wrapper.findAll('.especie-row').find((r) => r.find('.especie-titulo').text() === titulo)!

beforeEach(async () => {
    vi.clearAllMocks()
    apiMock.get.mockImplementation(async (url: string) => {
        if (url.includes('/minhas-permissoes')) return ok(PERMISSOES_GESTOR)
        if (url.startsWith('/auth/gastos/resumo-minha-parte')) return ok(MINHA_PARTE)
        if (url.startsWith('/auth/gastos/resumo')) return ok(RESUMO)
        if (url.startsWith('/auth/gastos/alvos')) return ok([])
        return ok([])
    })
    apiMock.post.mockResolvedValue(ok({ id: 'h-novo' }))
    apiMock.put.mockResolvedValue(ok({}))
    apiMock.delete.mockResolvedValue(ok({}))
    for (const id of ['topmenu-actions-slot', 'app-bottom-slot']) {
        document.getElementById(id)?.remove()
        const el = document.createElement('div'); el.id = id; document.body.appendChild(el)
    }
    setGrupoContexto(null)
    await router.push({ name: 'gastos' })
})

describe('GastosResumo — descrição e fotos no card (2026-10-23)', () => {
    it('mostra a descrição; o lápis edita no lugar (anúncio → PUT /auth/produtos/:id; produto → PUT .../descricao)', async () => {
        const { wrapper, state } = await mountResumo()
        const linha = linhaDe(wrapper, 'Cesta do grupo')
        expect(linha.find('[data-test="linha-descricao"]').text()).toContain('cesta com 6 itens da horta')

        await linha.find('[data-test="descricao-editar"]').trigger('click')
        await nextTick()
        expect(linha.find('[data-test="descricao-input"]').exists()).toBe(true)
        state.editarDesc.texto = 'cesta nova'
        await linha.find('[data-test="descricao-salvar"]').trigger('click')
        await flushPromises()
        expect(apiMock.put).toHaveBeenCalledWith('/auth/produtos/pv-cesta', { descricao: 'cesta nova' })
        expect(linha.find('[data-test="linha-descricao"]').text()).toContain('cesta nova')

        // Produto artesanal sem descrição: "Sem descrição" + lápis → rota própria.
        const pa = linhaDe(wrapper, 'Geleia')
        expect(pa.find('[data-test="linha-descricao"]').text()).toContain('Sem descrição')
        await pa.find('[data-test="descricao-editar"]').trigger('click')
        await nextTick()
        state.editarDesc.texto = 'goiaba sem açúcar'
        await pa.find('[data-test="descricao-salvar"]').trigger('click')
        await flushPromises()
        expect(apiMock.put).toHaveBeenCalledWith('/auth/produtos-artesanais/pa1/descricao', { descricao: 'goiaba sem açúcar' })
    })

    it('a lixeira fica sobre a foto exibida; excluir pede confirmação, só então chama a rota da entidade e tira a foto do card', async () => {
        const { wrapper, state } = await mountResumo()
        const linha = linhaDe(wrapper, 'Cesta do grupo')
        // Lixeira no slide da foto da entidade; "+ foto" abaixo do carrossel.
        const slide = linha.find('.planta-carousel-slide')
        expect(slide.find('img').attributes('src')).toBe('https://x/cesta.jpg')
        const lixeira = slide.find('[data-test="foto-excluir"]')
        expect(lixeira.exists()).toBe(true)
        expect(linha.find('[data-test="foto-adicionar"] input[type="file"]').exists()).toBe(true)

        await lixeira.trigger('click')
        await nextTick()
        // Nada apagado ainda: abriu a confirmação.
        expect(apiMock.delete).not.toHaveBeenCalled()
        expect(state.showConfirmRemover).toBe(true)
        expect(state.removerAlvo.kind).toBe('foto')
        expect(state.removerTexto).toContain('excluída do anúncio')

        await state.confirmarRemover()
        await flushPromises()
        expect(apiMock.delete).toHaveBeenCalledWith('/auth/produtos/pv-cesta/imagens/img1')
        expect(state.showConfirmRemover).toBe(false)
        await nextTick()
        expect(linha.find('[data-test="foto-excluir"]').exists()).toBe(false)
        // Produto artesanal sem foto: só o "+ foto".
        expect(linhaDe(wrapper, 'Geleia').find('[data-test="linha-fotos"]').exists()).toBe(true)
    })
})

describe('GastosResumo — horas na face "Minhas finanças" da lente (2026-10-23)', () => {
    it('na face minhas: "+ hr trabalhada" na linha do anúncio, R$/h = meu quinhão ÷ minhas horas, POST com produto_venda_id', async () => {
        try {
            setGrupoContexto({ id: 'g1', nome: 'Associação Teste' })
            await router.push({ name: 'minhas-financas' })
            const { wrapper, state } = await mountResumo()
            const linha = linhaDe(wrapper, 'Cesta do grupo')
            // 2 h minhas; meu quinhão na linha = 40 → R$ 20,00/h.
            const horas = linha.find('[data-test="especie-horas"]')
            expect(horas.exists()).toBe(true)
            expect(horas.text()).toContain('2 h minhas trabalhadas')
            expect(horas.text()).toContain('20,00')

            await linha.find('.processos-toggle').trigger('click')
            await nextTick()
            const btn = linha.find('[data-test="btn-horas"]')
            expect(btn.exists()).toBe(true)
            await btn.trigger('click')
            await nextTick()
            expect(state.showHoras).toBe(true)
            expect(state.horasForm.produtoVendaId).toBe('pv-cesta')
            // D77: sem seletor de produção, nada de /auth/gastos/alvos.
            expect(apiMock.get.mock.calls.some((c) => String(c[0]).startsWith('/auth/gastos/alvos'))).toBe(false)
            state.horasForm.horas = 1.5
            await state.salvarHoras()
            await flushPromises()
            const body = apiMock.post.mock.calls.find((c) => c[0] === '/auth/gastos/horas')?.[1] as Record<string, unknown>
            expect(body).toBeDefined()
            expect(body.horas).toBe(1.5)
            expect(body.produto_venda_id).toBe('pv-cesta')
            expect('produto_artesanal_id' in body).toBe(false)
            // Dica fala do quinhão.
            expect(document.body.textContent).toContain('meu quinhão')
        } finally {
            setGrupoContexto(null)
        }
    }, 20000)

    it('na face do grupo (ledger) as horas continuam fora: sem botão, sem linha de horas', async () => {
        try {
            setGrupoContexto({ id: 'g1', nome: 'Associação Teste' })
            await router.push({ name: 'gastos' })
            const { wrapper } = await mountResumo()
            const linha = linhaDe(wrapper, 'Cesta do grupo')
            expect(linha.find('[data-test="especie-horas"]').exists()).toBe(false)
            await linha.find('.processos-toggle').trigger('click')
            await nextTick()
            expect(linha.find('[data-test="btn-horas"]').exists()).toBe(false)
        } finally {
            setGrupoContexto(null)
        }
    })
})

describe('GastosResumo — "+ hr trabalhada" embaixo do gráfico de horas (2026-10-24)', () => {
    it('centralizado embaixo do gráfico; o modal pergunta o card e grava as horas nele', async () => {
        const { wrapper, state } = await mountResumo()
        const btn = wrapper.find('[data-test="btn-horas-geral"]')
        expect(btn.exists()).toBe(true)
        await btn.trigger('click')
        await nextTick()
        expect(state.showHoras).toBe(true)
        expect(state.horasEscolherCard).toBe(true)
        // As opções são os cards de Finanças (anúncio e produto).
        expect(state.opcoesCardHoras.map((o: any) => o.value).sort()).toEqual(['pa:pa1', 'pv:pv-cesta'])
        // Sem card escolhido, não salva.
        state.horasForm.horas = 1
        expect(state.horasTemAlvo).toBe(false)
        await state.salvarHoras()
        expect(apiMock.post.mock.calls.some((c) => c[0] === '/auth/gastos/horas')).toBe(false)
        // Escolhe o produto e grava nele (D77: sem carregar produções).
        state.horasCardEscolhido = 'pa:pa1'
        state.onEscolherCardHoras('pa:pa1')
        await flushPromises()
        expect(apiMock.get.mock.calls.some((c) => String(c[0]).startsWith('/auth/gastos/alvos'))).toBe(false)
        await state.salvarHoras()
        await flushPromises()
        const body = apiMock.post.mock.calls.find((c) => c[0] === '/auth/gastos/horas')?.[1]
        expect(body).toMatchObject({ horas: 1, produto_artesanal_id: 'pa1' })
        expect(body).not.toHaveProperty('produto_venda_id')
    })

    // 2026-12-23: o botão acompanha o gráfico de horas. Antes dependia de o
    // resumo trazer um card "meu" — e sumia na face "Minhas finanças" de um
    // grupo em que todos os anúncios são "Do grupo".
    it('face "Minhas finanças" sem nenhum card meu: o botão aparece e oferece os anúncios do grupo', async () => {
        try {
            setGrupoContexto({ id: 'g1', nome: 'Associação Teste' })
            apiMock.get.mockImplementation(async (url: string) => {
                if (url.includes('/minhas-permissoes')) return ok(PERMISSOES_GESTOR)
                if (url.startsWith('/auth/gastos/horas/cards')) return ok([{ tipo: 'anuncio', id: 'pv-do-grupo', nome: 'Colar de sementes' }])
                if (url.startsWith('/auth/gastos/resumo-minha-parte')) return ok({ ...MINHA_PARTE, produtos: [], totais: { vendido: 0, quinhao: 0, grupo: 0 } })
                if (url.startsWith('/auth/gastos/resumo')) return ok({ ...RESUMO, total_earned: 0, por_especie: [] })
                return ok([])
            })
            const { wrapper, state } = await mountResumo()
            await router.push({ name: 'minhas-financas' })
            await flushPromises()
            expect(wrapper.find('[data-test="horas-barras"]').exists()).toBe(true)
            const btn = wrapper.find('[data-test="btn-horas-geral"]')
            expect(btn.exists()).toBe(true)
            await btn.trigger('click')
            await flushPromises()
            expect(state.opcoesCardHoras).toEqual([{ label: 'Colar de sementes · anúncio', value: 'pv:pv-do-grupo' }])
            state.onEscolherCardHoras('pv:pv-do-grupo')
            state.horasForm.horas = 1.5
            await state.salvarHoras()
            await flushPromises()
            const body = apiMock.post.mock.calls.find((c) => c[0] === '/auth/gastos/horas')?.[1]
            expect(body).toMatchObject({ horas: 1.5, produto_venda_id: 'pv-do-grupo' })
        } finally {
            setGrupoContexto(null)
        }
    })

    it('sem card nenhum para oferecer: o botão continua lá e o modal explica', async () => {
        apiMock.get.mockImplementation(async (url: string) => {
            if (url.startsWith('/auth/gastos/resumo')) return ok({ ...RESUMO, total_earned: 0, por_especie: [] })
            return ok([])
        })
        const { wrapper } = await mountResumo()
        const btn = wrapper.find('[data-test="btn-horas-geral"]')
        expect(btn.exists()).toBe(true)
        await btn.trigger('click')
        await flushPromises()
        expect(document.querySelector('[data-test="horas-sem-card"]')?.textContent).toContain('ainda não tem produto cadastrado')
    })
})
