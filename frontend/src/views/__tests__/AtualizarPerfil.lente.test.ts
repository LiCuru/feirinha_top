import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { defineComponent } from 'vue'
import { mount, flushPromises } from '@vue/test-utils'
import { createRouter, createMemoryHistory } from 'vue-router'
import naive, { NMessageProvider, NDialogProvider } from 'naive-ui'
import { createPinia, setActivePinia } from 'pinia'
import AtualizarPerfil from '../AtualizarPerfil.vue'
import { setGrupoContexto } from '../../stores/GrupoContexto'

// Sob a lente do grupo, o cluster pessoal (/grupos, /meu-perfil, /perfil) não
// existe: a tela redireciona para o grupo da lente. O swipe do TopMenu chega
// pela rota 'grupos' (ponta direita da faixa sob a lente) — e caía na lista
// "Meus grupos" com o grupo já escolhido (bug de 2026-10-31).
const Stub = defineComponent({ template: '<div data-test="stub">{{ $route.name }}</div>' })
const router = createRouter({
    history: createMemoryHistory(),
    routes: [
        { path: '/plantas', name: 'plantas', component: Stub },
        { path: '/grupos', name: 'grupos', component: AtualizarPerfil },
        { path: '/meu-perfil', name: 'meu-perfil', component: AtualizarPerfil },
        { path: '/perfil', name: 'perfil', component: AtualizarPerfil },
        { path: '/grupos/:grupoId', name: 'atualizar-grupo', component: Stub },
        { path: '/grupos/:grupoId/perfil', name: 'grupo-perfil', component: Stub },
        // Destino de um link dentro da tela de Configurações (só precisa existir).
        { path: '/ajuda/nota-fiscal', name: 'ajuda-nota-fiscal', component: Stub },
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

let pinia = createPinia()
beforeEach(() => {
    vi.clearAllMocks()
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(ok({ text: 'Documento' })))
    pinia = createPinia(); setActivePinia(pinia)
    apiMock.get.mockImplementation(async (url: string) => {
        if (url === '/terms/consent-status') return ok({ termos: {}, politica: {} })
        if (url === '/auth/grupos') return ok([{ id: 'g1', nome: 'Feirinha Top', username_slug: 'feirinha-top', is_creator: true }])
        return ok({})
    })
    for (const id of ['topmenu-actions-slot', 'app-bottom-slot']) {
        document.getElementById(id)?.remove()
        const el = document.createElement('div'); el.id = id; document.body.appendChild(el)
    }
})

afterEach(() => vi.unstubAllGlobals())

describe('AtualizarPerfil sob a lente do grupo', () => {
    it("chegar em 'grupos' pelo swipe (vindo de outra aba) redireciona para as Configurações do grupo da lente", async () => {
        setGrupoContexto({ id: 'g1', nome: 'Feirinha Top' })
        await router.push({ name: 'plantas' })
        const w = mount(Host, { global: { plugins: [pinia, naive, router] }, attachTo: document.body })
        await flushPromises()
        await router.push({ name: 'grupos' })
        // Antes mesmo de o redirecionamento terminar, a lista não aparece.
        expect(w.text()).not.toContain('Meus grupos')
        expect(w.find('[data-test="redirecionando-para-o-grupo"]').exists()).toBe(true)
        await flushPromises()
        await new Promise((r) => setTimeout(r, 50))
        await flushPromises()
        expect(router.currentRoute.value.name).toBe('atualizar-grupo')
        expect(router.currentRoute.value.params.grupoId).toBe('g1')
        expect(w.text()).not.toContain('Meus grupos')
        w.unmount()
        setGrupoContexto(null)
    })

    it("abrir direto em 'meu-perfil' sob a lente cai na vitrine do grupo", async () => {
        setGrupoContexto({ id: 'g1', nome: 'Feirinha Top' })
        await router.push({ name: 'meu-perfil' })
        const w = mount(Host, { global: { plugins: [pinia, naive, router] }, attachTo: document.body })
        await flushPromises()
        await new Promise((r) => setTimeout(r, 50))
        await flushPromises()
        expect(router.currentRoute.value.name).toBe('grupo-perfil')
        w.unmount()
        setGrupoContexto(null)
    })
})

describe('Índice das configurações pessoais', () => {
    it.each([true, false])('corresponde aos títulos na ordem da tela, com seções opcionais = %s', async opcionais => {
        setGrupoContexto(null)
        apiMock.get.mockImplementation(async (url: string) => {
            if (url === '/auth/mensalidade') return ok({
                situacao: opcionais ? 'fase_teste' : 'isenta', periodos: [], comprovantes: [],
            })
            if (url === '/auth/perfil/conta-anterior') return ok(opcionais
                ? { compras: [], vendas: [], cadastro_fiscal_historico: [] } : null)
            if (['/auth/profile/enderecos', '/auth/profile/social-profiles', '/auth/profile/whatsapp'].includes(url)) return ok([])
            return { ok: false, json: async () => ({}) }
        })
        await router.push({ name: 'perfil' })
        const w = mount(Host, { global: { plugins: [pinia, naive, router] }, attachTo: document.body })
        try {
            await flushPromises()
            const botoes = w.findAll('nav.indice button')
            expect(w.find('.ph-acoes + .ph-header').exists()).toBe(true)
            expect(botoes.map(b => b.text())).toEqual([
                'Entregas', 'Pix e vendas', 'Cadastro fiscal', ...(opcionais ? ['Mensalidade'] : []),
                'Avisos', 'Senha', 'Duas etapas', 'Termos e privacidade',
                ...(opcionais ? ['Conta anterior'] : []), 'Meus dados', 'Exclusão da conta',
            ])
            expect(botoes.map(b => [b.attributes('aria-controls'), b.text()])).toEqual(
                w.findAll('h2.subtitulo').map(h => [h.attributes('id'), h.text()]),
            )
        } finally {
            w.unmount()
        }
    })
})

describe('Pix e vendas no perfil individual', () => {
    it.each([
        ['aprovada', 'Você já pode vender.', false],
        ['pendente', 'Pedido em análise', false],
        ['aguardando_documento', 'Falta enviar um documento', true],
        ['rejeitada', 'Pedido recusado', true],
        ['revogada', 'Autorização revogada', true],
        ['livre', 'Ative para pedir autorização.', false],
    ] as const)('mantém o estado %s junto ao interruptor e separa o recebimento', async (status, texto, retomar) => {
        setGrupoContexto(null)
        apiMock.get.mockImplementation(async (url: string) => {
            if (url === '/auth/vendedor/tier') return ok({ anunciar: {
                requisitos: { aprovado_como_vendedor: status === 'aprovada' },
                solicitacao: status === 'livre' ? null : {
                    status, documento_pedido: 'Comprovante de endereço', rejection_reason: 'Foto cortada',
                },
            } })
            if (['/auth/profile/enderecos', '/auth/profile/social-profiles', '/auth/profile/whatsapp'].includes(url)) return ok([])
            return { ok: false, json: async () => ({}) }
        })
        await router.push({ name: 'perfil' })
        const w = mount(Host, {
            global: { plugins: [pinia, naive, router], stubs: { VendedorOnboarding: true } },
            attachTo: document.body,
        })
        try {
            await flushPromises()
            const vendas = w.get('section[aria-labelledby="financeiro"]')
            expect(vendas.findAll('h3').map(t => t.text())).toEqual(['Vender na Feirinha', 'Receber por Pix'])
            expect(vendas.get('.vendedor-toggle').text()).toContain(texto)
            expect(vendas.get('[data-test="vendedor-switch"]').attributes('aria-checked')).toBe(String(status === 'aprovada'))
            expect(vendas.find('[data-test="receb-pix-key"]').exists()).toBe(true)
            const acao = vendas.find('[data-test="vendedor-retomar"]')
            expect(acao.exists()).toBe(retomar)
            if (retomar) {
                expect(vendas.text()).toContain(status === 'aguardando_documento' ? 'Comprovante de endereço' : 'Foto cortada')
                await acao.trigger('click')
                expect(w.getComponent({ name: 'VendedorOnboarding' }).props('show')).toBe(true)
            }
        } finally {
            w.unmount()
        }
    })
})

describe('Avisos nas configurações do perfil', () => {
    it('salva a privacidade da pessoa e a exibição dos grupos separadamente', async () => {
        setGrupoContexto(null)
        apiMock.get.mockImplementation(async (url: string) => {
            if (url === '/auth/profile/full') return ok({ username_slug: 'ana', perfil_publico: false })
            if (['/auth/profile/enderecos', '/auth/profile/social-profiles', '/auth/profile/whatsapp'].includes(url)) return ok([])
            return { ok: false, json: async () => ({}) }
        })
        apiMock.patch.mockResolvedValue(ok())
        await router.push({ name: 'perfil' })
        const w = mount(Host, { global: { plugins: [pinia, naive, router] }, attachTo: document.body })
        try {
            await flushPromises()
            const perfil = w.get('[data-test="perfil-publico"]')
            const grupos = w.get('[data-test="perfil-mostra-grupos"]')
            expect(perfil.attributes('aria-checked')).toBe('false')
            expect(perfil.text()).toContain('ocultos')
            await perfil.trigger('click')
            await flushPromises()
            expect(apiMock.patch).toHaveBeenCalledWith('/usuarios/me/perfil-publico', { publico: true })
            expect(perfil.attributes('aria-checked')).toBe('true')
            expect(grupos.attributes('aria-checked')).toBe('false')
            await grupos.trigger('click')
            await flushPromises()
            expect(apiMock.patch).toHaveBeenCalledWith('/usuarios/me/perfil-mostra-grupos', { mostra: true })
            expect(grupos.attributes('aria-checked')).toBe('true')
        } finally {
            w.unmount()
        }
    })

    it.each([true, false])('mostra a verificação por e-mail com aplicativo obrigatório = %s', async obrigatorio => {
        setGrupoContexto(null)
        apiMock.get.mockImplementation(async (url: string) => {
            if (url === '/auth/2fa/status') return ok({
                mobile_enabled: obrigatorio, mobile_required: obrigatorio,
                email_enabled: true, backupCodesRemaining: 1,
            })
            if (url === '/auth/profile/full') return ok({ retirada_local: true, cadastro_fiscal: { respondido: false } })
            if (url === '/auth/melhor-envio') return ok({ disponivel: true, conectada: false })
            if (['/auth/profile/enderecos', '/auth/profile/social-profiles', '/auth/profile/whatsapp'].includes(url)) return ok([])
            return { ok: false, json: async () => ({}) }
        })
        await router.push({ name: 'perfil' })
        const w = mount(Host, { global: { plugins: [pinia, naive, router] }, attachTo: document.body })
        try {
            await flushPromises()
            const seguranca = w.get('.twofa-card')
            expect(seguranca.find('[data-test="twofa-email-suspenso"]').exists()).toBe(obrigatorio)
            if (obrigatorio) {
                expect(seguranca.text()).toContain('Pausado')
                expect(seguranca.text()).toContain('1 código de backup disponível')
                expect(seguranca.text()).not.toContain('A cada login')
            } else {
                expect(seguranca.text()).toContain('A cada login')
            }
            const aviso = w.get('[data-test="despacho-sem-conta"]')
            expect(aviso.text()).toContain('cadastro fiscal')
            expect(aviso.text()).toContain('Melhor Envio')
            expect(w.findAll('[data-test="entrega-retirada"]')).toHaveLength(1)
            const exclusao = w.get('.aviso-configuracao.perigo')
            expect(exclusao.text()).toContain('30 dias')
            expect(exclusao.text()).toContain('Manter minha conta')
            expect(exclusao.get('details').text()).toContain('6 anos')
            expect(exclusao.get('details').text()).toContain('2 anos')
        } finally {
            w.unmount()
        }
    })
})
