import { describe, it, expect, beforeEach, vi } from 'vitest'
import { defineComponent } from 'vue'
import { mount, flushPromises } from '@vue/test-utils'
import { createRouter, createMemoryHistory } from 'vue-router'
import naive, { NMessageProvider, NDialogProvider } from 'naive-ui'
import { createPinia, setActivePinia } from 'pinia'
import MinhasPlantas from '../MinhasPlantas.vue'
import GastosResumo from '../../components/GastosResumo.vue'
import { setGrupoContexto } from '../../stores/GrupoContexto'
import { zarcEClima } from '../../utils/recursos'

// Sub-abas de MinhasPlantas sob a lente de grupo: Finanças do grupo (/gastos)
// e Minhas finanças (/minhas-financas) são rotas; clicar na aba é um push.
const router = createRouter({
    history: createMemoryHistory(),
    routes: ['plantas', 'gastos', 'minhas-financas', 'repasses', 'zarc'].map((name) => ({
        path: `/${name}`, name, component: MinhasPlantas,
    })),
})

const { apiMock } = vi.hoisted(() => ({
    apiMock: { get: vi.fn(), post: vi.fn(), put: vi.fn(), patch: vi.fn(), delete: vi.fn() },
}))
vi.mock('../../utils/api', () => ({ api: apiMock, getDeviceInfo: () => ({}) }))

const ok = (body: unknown = {}) => ({ ok: true, json: async () => body })
const PERMISSOES_GESTOR = { can_manage: true, is_creator: true, permissoes: [] }
// D79: quem não é do grupo da plataforma — só consulta as finanças.
const PERMISSOES_CONSULTA = { can_manage: false, is_creator: false, consulta: true, permissoes: [{ funcionalidade: 'financeiro', acesso: 'consultar' }] }
// Mesma forma que GET /auth/gastos/resumo devolve (conferido na API em 2026-10-13).
const RESUMO = {
    total_geral: 0, total_earned: 0,
    frete: { recebido_correios: 0, recebido_local: 0, pago_correios: 0, pago_entregador: 0, extrato: [], pedidos: [] },
    from: null, to: null, por_especie: [], atividades: [], atividades_avulsas: [],
}
const MINHA_PARTE = {
    produtos: [], totais: { vendido: 0, quinhao: 0, grupo: 0, gastos: 0, saldo: 0 },
    entregas: [], totais_entregas: { recebido: 0, a_receber: 0 },
}

const Host = defineComponent({
    components: { NMessageProvider, NDialogProvider },
    template: '<n-dialog-provider><n-message-provider><router-view /></n-message-provider></n-dialog-provider>',
})

let pinia = createPinia()
beforeEach(() => {
    vi.clearAllMocks()
    pinia = createPinia(); setActivePinia(pinia)
    apiMock.get.mockImplementation(async (url: string) => {
        if (url.includes('/minhas-permissoes')) return ok(PERMISSOES_GESTOR)
        if (url.startsWith('/auth/gastos/resumo-minha-parte')) return ok(MINHA_PARTE)
        if (url.startsWith('/auth/gastos/resumo')) return ok(RESUMO)
        if (url.startsWith('/auth/gastos/')) return ok([])
        if (url === '/auth/grupos') return ok([{ id: 'g1', nome: 'Associação Teste' }])
        // A faixa destes testes é a de um servidor com o risco ZARC ligado.
        if (url === '/recursos') return ok({ zarc_e_clima: true })
        return ok([])
    })
    zarcEClima.value = true
    for (const id of ['topmenu-actions-slot', 'app-bottom-slot']) {
        document.getElementById(id)?.remove()
        const el = document.createElement('div'); el.id = id; document.body.appendChild(el)
    }
})

describe('MinhasPlantas — sub-abas de finanças sob a lente', () => {
    it('clicar em Minhas finanças troca a rota, a face e busca a parte do membro', async () => {
        try {
            setGrupoContexto({ id: 'g1', nome: 'Associação Teste' })
            await router.push({ name: 'gastos' })
            const wrapper = mount(Host, { global: { plugins: [pinia, naive, router] }, attachTo: document.body })
            await flushPromises()

            expect(wrapper.find('.titulo-sticky-texto').text()).toBe('Finanças do grupo')
            const abas = [...document.querySelectorAll('#topmenu-actions-slot .n-tabs-tab')]
            const titulos = abas.map((a) => a.querySelector('[title]')?.getAttribute('title'))
            // Ordem (2026-10-17): Finanças do grupo na ponta direita, Minhas
            // finanças à esquerda dela, Produção à esquerda — ZARC e Repasses antes.
            expect(titulos).toEqual(['Risco ZARC', 'Repasses do grupo', 'Produção do grupo', 'Minhas finanças', 'Finanças do grupo'])

            ;(abas[3] as HTMLElement).click()
            await flushPromises()

            expect(router.currentRoute.value.name).toBe('minhas-financas')
            expect(wrapper.findComponent(GastosResumo).exists()).toBe(true)
            expect(wrapper.find('.titulo-sticky-texto').text()).toBe('Minhas finanças')
            expect(apiMock.get).toHaveBeenCalledWith(expect.stringMatching(/^\/auth\/gastos\/resumo-minha-parte/))
            // 2026-10-14: a face própria também tem o ledger (dono=eu) e, com
            // ele, a barra "+ produção" — o membro cadastra o que é dele.
            expect(apiMock.get).toHaveBeenCalledWith(expect.stringMatching(/^\/auth\/gastos\/resumo\?.*dono=eu/))
            expect(document.querySelector('#app-bottom-slot .bottom-action-bar')?.textContent).toContain('+ adicionar produção')

            wrapper.unmount()
        } finally {
            setGrupoContexto(null)
        }
    }, 30000)

    it('lente pessoal: mesma ordem — Minhas finanças na ponta direita, Produção à esquerda', async () => {
        setGrupoContexto(null)
        await router.push({ name: 'plantas' })
        const wrapper = mount(Host, { global: { plugins: [pinia, naive, router] }, attachTo: document.body })
        await flushPromises()
        const titulos = [...document.querySelectorAll('#topmenu-actions-slot .n-tabs-tab')]
            .map((a) => a.querySelector('[title]')?.getAttribute('title'))
        expect(titulos).toEqual(['Risco ZARC', 'Minha produção', 'Minhas finanças'])
        wrapper.unmount()
    }, 30000)

    // D79 (2026-11-01): prestação de contas — na lente de CONSULTA só existe a
    // aba de Finanças; /plantas cai nela; sem "De quem é" nem visões.
    it('lente de consulta: só Finanças do grupo, sem "De quem é"; /plantas cai em /gastos', async () => {
        try {
            apiMock.get.mockImplementation(async (url: string) => {
                if (url.includes('/minhas-permissoes')) return ok(PERMISSOES_CONSULTA)
                if (url.startsWith('/auth/gastos/resumo')) return ok(RESUMO)
                if (url === '/auth/grupos') return ok([])
                return { ok: false, status: 403, json: async () => ({ error: 'Você não tem acesso a esses dados do grupo' }) }
            })
            setGrupoContexto({ id: 'plat', nome: 'Feirinha Top', consulta: true })
            await router.push({ name: 'plantas' })
            const wrapper = mount(Host, { global: { plugins: [pinia, naive, router] }, attachTo: document.body })
            await flushPromises()
            await flushPromises()

            expect(router.currentRoute.value.name).toBe('gastos')
            const titulos = [...document.querySelectorAll('#topmenu-actions-slot .n-tabs-tab')]
                .map((a) => a.querySelector('[title]')?.getAttribute('title'))
            expect(titulos).toEqual(['Finanças do grupo'])
            expect(wrapper.find('.titulo-sticky-texto').text()).toBe('Finanças do grupo')
            expect(wrapper.find('[data-test="filtro-dono"]').exists()).toBe(false)
            expect(wrapper.find('.visao-linha').exists()).toBe(false)
            // D89 (2026-11-09): horas não entram na prestação de contas — nada é pedido; pessoas e comissão, também não.
            expect(apiMock.get).not.toHaveBeenCalledWith(expect.stringMatching(/\/gastos\/horas/))
            expect(wrapper.find('[data-test="horas-barras"]').exists()).toBe(false)
            expect(apiMock.get).not.toHaveBeenCalledWith(expect.stringMatching(/\/pessoas$/))
            // Nem a produção (a aba não existe; a rota recusaria e mostraria um erro).
            expect(apiMock.get).not.toHaveBeenCalledWith('/auth/produtos-artesanais')
            expect(apiMock.get).not.toHaveBeenCalledWith('/auth/produtos/producao')
            expect(apiMock.get).not.toHaveBeenCalledWith(expect.stringMatching(/resumo-comissao/))
            wrapper.unmount()
        } finally {
            setGrupoContexto(null)
        }
    }, 30000)
})
