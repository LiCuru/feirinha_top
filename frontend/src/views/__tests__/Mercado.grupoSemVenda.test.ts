import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { defineComponent } from 'vue'
import { mount, flushPromises } from '@vue/test-utils'
import { createRouter, createMemoryHistory } from 'vue-router'
import naive, { NMessageProvider, NDialogProvider } from 'naive-ui'
import { createPinia, setActivePinia } from 'pinia'
import Mercado from '../Mercado.vue'
import { setGrupoContexto } from '../../stores/GrupoContexto'

// 2026-12-13: grupo sem a venda aprovada não entra na área de vender. Como a
// pessoa sem aprovação vê o "Quero vender", o grupo vê o "Vender pelo grupo".
const router = createRouter({
    history: createMemoryHistory(),
    routes: [{ path: '/mercado', name: 'mercado', component: Mercado }, { path: '/:resto(.*)*', component: { template: '<div />' } }],
})
const { apiMock } = vi.hoisted(() => ({ apiMock: { get: vi.fn(), post: vi.fn(), put: vi.fn(), patch: vi.fn(), delete: vi.fn() } }))
vi.mock('../../utils/api', () => ({ api: apiMock, getDeviceInfo: () => ({}) }))

const ok = (body: unknown = {}) => ({ ok: true, status: 200, json: async () => body })
const Host = defineComponent({
    components: { NMessageProvider, NDialogProvider },
    template: '<n-dialog-provider><n-message-provider><router-view /></n-message-provider></n-dialog-provider>',
})
let statusDoGrupo: unknown = {}
let tier: unknown = []
let grupos: unknown[] = []
let inicio: unknown = { vender: false }
let pinia = createPinia()
beforeEach(() => {
    vi.clearAllMocks()
    pinia = createPinia(); setActivePinia(pinia)
    apiMock.get.mockImplementation(async (url: string) => {
        if (url.includes('/vendedor-autorizacao/status')) return ok(statusDoGrupo)
        if (url === '/auth/vendedor/tier') return ok(tier)
        if (url === '/auth/vendedor/inicio') return ok(inicio)
        if (url === '/auth/grupos') return ok(grupos)
        if (url.startsWith('/auth/compras/minhas')) return ok({ itens: [], mais_antigos: 0, produtos_comprados: [] })
        if (url.startsWith('/produtos') || url.startsWith('/auth/produtos')) return ok({ items: [], total: 0, page: 1, pageSize: 24, ocultos_fora_da_area: 0 })
        return ok([])
    })
    for (const id of ['topmenu-actions-slot', 'app-bottom-slot']) {
        document.getElementById(id)?.remove()
        const el = document.createElement('div'); el.id = id; document.body.appendChild(el)
    }
    setGrupoContexto({ id: 'g-1', nome: 'Área Gourmet', logo_url: null })
})
afterEach(() => { setGrupoContexto(null) })

async function montar() {
    await router.push({ name: 'mercado' })
    const wrapper = mount(Host, { global: { plugins: [pinia, naive, router] }, attachTo: document.body })
    await flushPromises()
    return { wrapper, vm: wrapper.findComponent(Mercado).vm as any }
}
const SEM_VENDA = { grupo_id: 'g-1', pode_solicitar: true, autorizado: false, requisitos_solicitante: null, ultima: null, teste_fechado: { ativo: true, convidado: false, inscricao_aberta: false } }

describe('Mercado — grupo sem a venda aprovada não entra em Vender', () => {
    it('grupo sem convite toca em "Vender", fica em Comprar e vê como falar com a Lígia', async () => {
        statusDoGrupo = SEM_VENDA
        const { wrapper, vm } = await montar()
        try {
            vm.setModo('vender')
            await flushPromises(); await flushPromises()
            expect(vm.modo).toBe('comprar')
            expect(vm.showGrupoVendedorOnboarding).toBe(true)
            expect(document.body.textContent).toContain('Gratidão pelo interesse!')
            expect(document.querySelector('[data-test="whatsapp-venda-teste"]')).not.toBeNull()
            expect(document.querySelector('[data-test="grupo-onboarding-form"]')).toBeNull()
        } finally { wrapper.unmount() }
    })

    it('chegar em Vender por outro caminho (link, abertura do app): é devolvido a Comprar, com o aviso', async () => {
        statusDoGrupo = SEM_VENDA
        const { wrapper, vm } = await montar()
        try {
            vm.modo = 'vender'
            await flushPromises(); await flushPromises()
            expect(vm.modo).toBe('comprar')
            expect(vm.showGrupoVendedorOnboarding).toBe(true)
        } finally { wrapper.unmount() }
    })

    it('grupo com a venda aprovada entra normalmente', async () => {
        statusDoGrupo = { ...SEM_VENDA, autorizado: true }
        const { wrapper, vm } = await montar()
        try {
            vm.setModo('vender')
            await flushPromises(); await flushPromises()
            expect(vm.modo).toBe('vender')
            expect(vm.showGrupoVendedorOnboarding).toBe(false)
        } finally { wrapper.unmount() }
    })

    // 2026-12-20: o aviso "venda do grupo aprovada" chega com ?anunciar=novo.
    it('aviso de grupo aprovado (?anunciar=novo): abre Vender com o "Anunciar produto" e limpa o endereço', async () => {
        statusDoGrupo = { ...SEM_VENDA, autorizado: true }
        await router.push({ name: 'mercado', query: { anunciar: 'novo', aviso: 'n-1' } })
        const wrapper = mount(Host, { global: { plugins: [pinia, naive, router] }, attachTo: document.body })
        await flushPromises(); await flushPromises(); await flushPromises()
        const vm = wrapper.findComponent(Mercado).vm as any
        try {
            expect(vm.modo).toBe('vender')
            expect(vm.showNovoModal).toBe(true)
            expect(vm.showGrupoVendedorOnboarding).toBe(false)
            expect(router.currentRoute.value.query.anunciar).toBeUndefined()
            expect(router.currentRoute.value.query.aviso).toBe('n-1')
        } finally { vm.showNovoModal = false; wrapper.unmount() }
    })

    // D178: quem vendeu ainda precisa entregar, aceitar devolução e reembolsar.
    it('grupo com a venda REVOGADA entra em Vender, pelo botão e por link', async () => {
        statusDoGrupo = { ...SEM_VENDA, ultima: { id: 'a-1', status: 'revogada' } }
        const { wrapper, vm } = await montar()
        try {
            vm.setModo('vender')
            await flushPromises(); await flushPromises()
            expect(vm.modo).toBe('vender')
            expect(vm.showGrupoVendedorOnboarding).toBe(false)
        } finally { wrapper.unmount() }
    })

    it('sem resposta clara do servidor não tranca ninguém do lado de fora', async () => {
        statusDoGrupo = []
        const { wrapper, vm } = await montar()
        try {
            vm.setModo('vender')
            await flushPromises(); await flushPromises()
            expect(vm.modo).toBe('vender')
        } finally { wrapper.unmount() }
    })
})

// 2026-12-27: criar um grupo abria Vender para quem não foi convidada.
describe('Mercado — pessoa sem convite não entra em Vender', () => {
    const TIER = (aprovado: boolean) => ({
        anunciar: {
            liberado: false, solicitacao: null, aprovacao_exigida: true,
            teste_fechado: { ativo: true, convidado: false, inscricao_aberta: false },
            requisitos: { aprovado_como_vendedor: aprovado, nome_preenchido: true, cpf_valido: true, whatsapp_cadastrado: true, endereco_definido: true, entrega_configurada: true, cadastro_fiscal_respondido: true },
        },
        receber: { pix_configurado: true }, categorias: {},
    })
    beforeEach(() => { sessionStorage.clear(); setGrupoContexto(null); tier = TIER(false); grupos = [{ id: 'g-1', is_vendedor: false }]; inicio = { vender: false } })
    afterEach(() => { tier = []; grupos = [] })

    it.each(['botão Vender', 'aba guardada ou link'])('autorização REVOGADA, sem venda em aberto: pelo %s entra em Vender (para reembolsar, se precisar)', async (caminho) => {
        const t = TIER(false)
        tier = { ...t, anunciar: { ...t.anunciar, solicitacao: { id: 'a-1', status: 'revogada' } } }
        const { wrapper, vm } = await montar()
        try {
            if (caminho === 'botão Vender') vm.setModo('vender')
            else vm.modo = 'vender'
            await flushPromises(); await flushPromises()
            expect(vm.modo).toBe('vender')
            expect(vm.showVendedorOnboarding).toBe(false)
        } finally { wrapper.unmount() }
    })

    it.each([
        ['botão Vender', false], ['aba guardada ou link', false],
        ['botão Vender', true], ['aba guardada ou link', true],
    ])('pelo %s, participando de um grupo (que já vende: %s): fica em Comprar e vê o aviso', async (caminho, vende) => {
        grupos = [{ id: 'g-1', is_vendedor: vende }]
        const { wrapper, vm } = await montar()
        try {
            if (caminho === 'botão Vender') vm.setModo('vender')
            else vm.modo = 'vender'
            await flushPromises(); await flushPromises()
            expect(vm.modo).toBe('comprar')
            expect(vm.showVendedorOnboarding).toBe(true)
            expect(document.body.textContent).toContain('Gratidão pelo interesse!')
        } finally { vm.showVendedorOnboarding = false; wrapper.unmount() }
    })

    it.each([
        ['ainda tem venda em aberto', () => { inicio = { vender: true } }],
        ['já é vendedora e só falta um dado, chegando por um aviso', () => { tier = TIER(true) }],
    ])('quem %s continua em Vender', async (_quem, preparar) => {
        preparar()
        const { wrapper, vm } = await montar()
        try {
            vm.modo = 'vender'
            await flushPromises(); await flushPromises()
            expect(vm.modo).toBe('vender')
            expect(vm.showVendedorOnboarding).toBe(false)
        } finally { vm.showVendedorOnboarding = false; wrapper.unmount() }
    })

    it('aviso "a moderação pediu um documento" (?vender=1): abre a janela do documento, sem entrar em Vender', async () => {
        const t = TIER(false) as any
        t.anunciar.solicitacao = { id: 's-1', status: 'aguardando_documento', documento_pedido: 'Comprovante de endereço', documento_pedido_mensagem: 'Falta este.' }
        tier = t
        await router.push({ name: 'mercado', query: { vender: '1' } })
        const wrapper = mount(Host, { global: { plugins: [pinia, naive, router] }, attachTo: document.body })
        await flushPromises(); await flushPromises(); await flushPromises()
        const vm = wrapper.findComponent(Mercado).vm as any
        try {
            expect(vm.modo).toBe('comprar')
            expect(vm.showVendedorOnboarding).toBe(true)
            expect(document.body.textContent).toContain('Comprovante de endereço')
        } finally { vm.showVendedorOnboarding = false; wrapper.unmount() }
    })

    it('aviso de aprovação (?aba=vendas): abre Vendas e guarda o id do aviso para o modal', async () => {
        tier = TIER(true)
        await router.push({ name: 'mercado', query: { aba: 'vendas', aviso: 'n-2' } })
        const wrapper = mount(Host, { global: { plugins: [pinia, naive, router] }, attachTo: document.body })
        await flushPromises(); await flushPromises(); await flushPromises()
        const vm = wrapper.findComponent(Mercado).vm as any
        try {
            expect(vm.modo).toBe('vender')
            expect(vm.venderView).toBe('vendas')
            expect(router.currentRoute.value.query.aviso).toBe('n-2')
        } finally { wrapper.unmount() }
    })
})
