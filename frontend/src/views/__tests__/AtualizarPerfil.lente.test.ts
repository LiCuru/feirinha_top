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
