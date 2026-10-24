import { describe, it, expect, beforeEach, vi } from 'vitest'
import { defineComponent, nextTick } from 'vue'
import { mount, flushPromises, type VueWrapper } from '@vue/test-utils'
import { createRouter, createMemoryHistory } from 'vue-router'
import naive, { NMessageProvider } from 'naive-ui'
import { createPinia } from 'pinia'
import GastosResumo from '../GastosResumo.vue'
import { setGrupoContexto } from '../../stores/GrupoContexto'

// 2026-10-23 — mover despesas: no card, "Selecionar despesas para mover" põe
// uma caixa em cada despesa (gasto de produção e lançamento de gasto; ganhos e
// vendas não), "Todas as despesas" marca tudo, e o modal manda as marcadas
// para outro card (e a "categoria" dentro dele) por POST /auth/gastos/mover.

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

const gastoManual = (id: string, extra: Record<string, unknown> = {}) => ({
    id, tipo: 'gasto', nome: 'Gasolina', categoria: null, processo_rotulo: null, processo_data: null,
    valor: 30, data_atividade: '2026-10-20', imagens: [], ...extra,
})
const LINHA_PA = {
    especie_id: null, especie_nome: null, especie_nome_popular: 'Sabão',
    produto_artesanal_id: 'pa1', produto_row_id: null, total: 42, count: 2, earned: 50,
    processos: [{ tipo: 'atividade', alvo_id: 'at1', atividade_tipo: 'producao', especie_id: null, especie_nome: null, data: null, rotulo: 'Produção (Lote 1)', total: 12,
        itens: [{ id: 'gp1', nome: 'Soda', valor: 12, descricao: null, data_gasto: '2026-10-19' }] }],
    vendas: [],
    atividades: [gastoManual('gm1'), { ...gastoManual('venda1'), tipo: 'ganho', nome: 'Feira', valor: 50, quantidade: 1, valor_unitario: 50 }],
    responsaveis: [], imagens: [], horas: 0, valor_hora: null, registros_horas: [], descricao: null, fotos_editaveis: [],
}
const LINHA_VELA = {
    especie_id: null, especie_nome: null, especie_nome_popular: 'Vela',
    produto_artesanal_id: 'pa2', produto_row_id: null, total: 0, count: 0, earned: 0,
    processos: [], vendas: [], atividades: [], responsaveis: [], imagens: [],
    horas: 0, valor_hora: null, registros_horas: [], descricao: null, fotos_editaveis: [],
}
const RESUMO = {
    total_geral: 47, total_earned: 50, from: null, to: null, por_especie: [LINHA_PA, LINHA_VELA],
    atividades: [gastoManual('t1', { nome: 'Ônibus', valor: 5, categoria: 'Transporte', atividade_avulsa_id: 'av1', processo_rotulo: 'Passagem' })],
    atividades_avulsas: [{ id: 'av1', nome: 'Transporte', imagens: [] }],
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
async function abrirDetalhes(linha: ReturnType<typeof linhaDe>) {
    await linha.find('.processos-toggle').trigger('click')
    await flushPromises()
}

beforeEach(async () => {
    vi.clearAllMocks()
    apiMock.get.mockImplementation(async (url: string) => {
        if (url.startsWith('/auth/gastos/resumo')) return ok(RESUMO)
        if (url.startsWith('/auth/gastos/alvos')) return ok([{ tipo: 'atividade', id: 'at-vela', rotulo: 'Produção (maio)', data: null }])
        return ok([])
    })
    apiMock.post.mockResolvedValue(ok({ movidos: 2 }))
    for (const id of ['topmenu-actions-slot', 'app-bottom-slot']) {
        document.getElementById(id)?.remove()
        const el = document.createElement('div'); el.id = id; document.body.appendChild(el)
    }
    setGrupoContexto(null)
    await router.push({ name: 'gastos' })
})

describe('GastosResumo — mover despesas para outro card (2026-10-23)', () => {
    it('marca todas as despesas do card (sem a venda) e move para uma atividade avulsa, mantendo o rótulo', async () => {
        const { wrapper, state } = await mountResumo()
        const sabao = linhaDe(wrapper, 'Sabão')
        await abrirDetalhes(sabao)
        expect(sabao.findAll('[data-test="mover-check"]').length).toBe(0)
        await sabao.find('[data-test="btn-selecionar-despesas"]').trigger('click')
        await nextTick()
        // Gasto de produção + lançamento de gasto; a venda manual não tem caixa.
        expect(sabao.findAll('[data-test="mover-check"]').length).toBe(2)
        expect(sabao.find('[data-test="sel-todas"]').text()).toContain('Todas as despesas (2)')

        await sabao.find('[data-test="sel-todas"]').trigger('click')
        await nextTick()
        expect([...state.moverIds].sort()).toEqual(['gm1', 'gp1'])
        await sabao.find('[data-test="btn-mover"]').trigger('click')
        await nextTick()
        expect(state.showMover).toBe(true)
        // Destinos: os outros cards (não o próprio).
        const destinos = state.moverDestinoOptions.map((o: any) => o.value)
        expect(destinos).toEqual(expect.arrayContaining(['pa:pa2', 'cat:Transporte']))
        expect(destinos).not.toContain('pa:pa1')

        state.moverForm.destino = 'cat:Transporte'
        await state.onMoverDestino('cat:Transporte')
        expect(state.moverForm.categoria).toBe('__manter__')
        expect(state.moverCategoriaOptions.map((o: any) => o.value)).toContain('Passagem')
        await state.confirmarMover()
        await flushPromises()
        const [url, body] = apiMock.post.mock.calls.at(-1)!
        expect(url).toBe('/auth/gastos/mover')
        expect(body).toEqual({ ids: expect.arrayContaining(['gm1', 'gp1']), destino: { categoria: 'Transporte' } })
        expect(state.showMover).toBe(false)
        expect(state.moverChave).toBeNull()
    })

    it('para outro produto, escolhendo a produção dele; também desmarca uma a uma', async () => {
        const { wrapper, state } = await mountResumo()
        const sabao = linhaDe(wrapper, 'Sabão')
        await abrirDetalhes(sabao)
        await sabao.find('[data-test="btn-selecionar-despesas"]').trigger('click')
        await nextTick()
        const caixas = sabao.findAll('[data-test="mover-check"] .n-checkbox')
        await caixas[0]!.trigger('click')
        await caixas[1]!.trigger('click')
        await caixas[1]!.trigger('click')
        await nextTick()
        expect(state.moverIds).toEqual(['gp1'])

        await sabao.find('[data-test="btn-mover"]').trigger('click')
        state.moverForm.destino = 'pa:pa2'
        await state.onMoverDestino('pa:pa2')
        expect(apiMock.get).toHaveBeenCalledWith('/auth/gastos/alvos?produto_artesanal_id=pa2')
        state.moverForm.categoria = 'at-vela'
        await state.confirmarMover()
        await flushPromises()
        expect(apiMock.post).toHaveBeenCalledWith('/auth/gastos/mover', { ids: ['gp1'], destino: { produto_artesanal_id: 'pa2' }, atividade_id: 'at-vela' })
    })

    it('na lente do grupo sem financeiro/gerenciar, não há seleção', async () => {
        apiMock.get.mockImplementation(async (url: string) => {
            if (url.includes('/minhas-permissoes')) return ok({ can_manage: false, is_creator: false, permissoes: [] })
            if (url.startsWith('/auth/gastos/resumo-minha-parte')) return ok({ produtos: [], totais: {}, entregas: [], totais_entregas: { recebido: 0, a_receber: 0 } })
            if (url.startsWith('/auth/gastos/resumo')) return ok(RESUMO)
            return ok([])
        })
        setGrupoContexto({ id: 'g1', nome: 'Grupo', logo_url: null } as any)
        const { wrapper } = await mountResumo()
        const sabao = linhaDe(wrapper, 'Sabão')
        await abrirDetalhes(sabao)
        expect(sabao.find('[data-test="btn-selecionar-despesas"]').exists()).toBe(false)
        setGrupoContexto(null)
    })
})
