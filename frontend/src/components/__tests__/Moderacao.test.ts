import { describe, it, expect, beforeEach, vi } from 'vitest'
import { defineComponent } from 'vue'
import { mount, flushPromises, type VueWrapper } from '@vue/test-utils'
import { createRouter, createMemoryHistory } from 'vue-router'
import naive, { NMessageProvider } from 'naive-ui'
import Moderacao from '../../views/Moderacao.vue'

// Router mínimo: a tela usa useRouter() (abrir produto) e <router-link> para
// o perfil público (/u/:slug). Memory history — nada de URL real no jsdom.
const router = createRouter({
    history: createMemoryHistory(),
    routes: [
        { path: '/', component: { template: '<div />' } },
        { path: '/u/:slug', name: 'user-profile', component: { template: '<div />' } },
        { path: '/produto/:id', name: 'produto', component: { template: '<div />' } },
    ],
})

// ── api mock ─────────────────────────────────────────────────────────────────
const { apiMock } = vi.hoisted(() => ({
    apiMock: {
        get: vi.fn(),
        post: vi.fn(),
        put: vi.fn(),
        patch: vi.fn(),
        delete: vi.fn(),
    },
}))
vi.mock('../../utils/api', () => ({ api: apiMock }))

const ok = (body: unknown = {}) => ({ ok: true, json: async () => body })
const fail = (body: unknown = {}) => ({ ok: false, json: async () => body })

// ── fixtures ─────────────────────────────────────────────────────────────────
const MOD = { id: 'mod1', username_slug: 'moderadora', nome: 'Moderadora', avatar_url: null }
const DENUNCIADO = { id: 'u-den', username_slug: 'fulano', nome: 'Fulano Denunciado', avatar_url: null }
const DENUNCIANTE = { id: 'u-rep', username_slug: 'beltrana', nome: 'Beltrana', avatar_url: null }

const DENUNCIA_USUARIO = {
    id: 'den-u-1', produto_id: '', usuario_id: DENUNCIADO.id, conversa_id: 'c1',
    usuario: DENUNCIADO, usuario_suspenso: false, denunciante: DENUNCIANTE,
    motivo: 'assedio', detalhe: 'mensagens insistentes', created_at: '2026-08-20T10:00:00.000Z',
    status: 'pendente', reviewer: null, reviewed_at: null, action_taken: null, review_nota: null,
}
const SUSPENSO = {
    usuario: { id: 'u-sus', username_slug: 'sicrano', nome: 'Sicrano Suspenso', avatar_url: null },
    suspenso_em: '2026-08-01T12:00:00.000Z', suspenso_motivo: 'golpe confirmado', suspenso_por: MOD,
}
const VENDEDOR_PENDENTE = {
    id: 'vend-1', usuario: DENUNCIADO, status: 'pendente', observacao: null,
    submitted_at: '2026-09-01T10:00:00.000Z', reviewed_at: null, reviewer: null, rejection_reason: null, documentos: [],
}
const SEMENTE_REVOGADA = {
    id: 'sem-1', usuario: DENUNCIADO, categoria: 'quilombola', status: 'revogada',
    observacao: null, submitted_at: '2026-06-01T10:00:00.000Z', reviewed_at: '2026-07-01T10:00:00.000Z',
    reviewer: MOD, rejection_reason: 'documento vencido', documentos: [],
    historico: [
        { id: 'h1', acao: 'aprovada', motivo: null, por: MOD, em: '2026-06-02T10:00:00.000Z' },
        { id: 'h2', acao: 'revogada', motivo: 'documento vencido', por: MOD, em: '2026-07-01T10:00:00.000Z' },
    ],
}

const Host = defineComponent({
    components: { NMessageProvider, Moderacao },
    template: '<n-message-provider><moderacao /></n-message-provider>',
})

async function mountModeracao(): Promise<{ wrapper: VueWrapper; state: any }> {
    const wrapper = mount(Host, { global: { plugins: [naive, router] } })
    await flushPromises()
    const state = (wrapper.findComponent(Moderacao).vm as any).$.setupState
    return { wrapper, state }
}

/** Os modais do Naive são teleportados para o body, não para o wrapper. */
const bodyTexto = () => document.body.textContent ?? ''
const botaoNoBody = (rotulo: string) =>
    [...document.body.querySelectorAll('button')].find((b) => b.textContent?.trim() === rotulo) as HTMLButtonElement | undefined

beforeEach(() => {
    vi.clearAllMocks()
    apiMock.get.mockImplementation(async (url: string) => {
        if (url.startsWith('/auth/denuncias-usuarios')) return ok([DENUNCIA_USUARIO])
        if (url.startsWith('/auth/denuncias')) return ok([])
        if (url.startsWith('/auth/moderacao/usuarios/suspensos')) return ok([SUSPENSO])
        if (url.startsWith('/auth/vendedor/autorizacao')) return ok([VENDEDOR_PENDENTE])
        if (url.startsWith('/auth/moderacao/identidades')) return ok([])
        if (url.startsWith('/auth/grupo-vendedor/autorizacao')) return ok([])
        if (url.startsWith('/auth/sementes/autorizacao')) return ok([SEMENTE_REVOGADA])
        return fail({})
    })
    apiMock.post.mockResolvedValue(ok({}))
    // Alvos dos Teleports (título no TopMenu e barra inferior) — recriados por
    // teste para o conteúdo de montagens anteriores não vazar entre asserções.
    for (const id of ['topmenu-actions-slot', 'app-bottom-slot']) {
        document.getElementById(id)?.remove()
        const slot = document.createElement('div')
        slot.id = id
        document.body.appendChild(slot)
    }
    // Modais teleportados de testes anteriores.
    document.body.querySelectorAll('.n-modal-container').forEach((el) => el.remove())
})

describe('Moderacao — aba Usuários', () => {
    it('lista a denúncia contra usuário com o nome do denunciado', async () => {
        const { wrapper, state } = await mountModeracao()
        state.aba = 'usuarios'
        await flushPromises()

        const cards = wrapper.findAll('[data-test="den-usuario"]')
        expect(cards).toHaveLength(1)
        expect(cards[0]!.text()).toContain('Denúncia contra')
        expect(cards[0]!.text()).toContain('Fulano Denunciado')
        expect(cards[0]!.text()).toContain('Beltrana')
        wrapper.unmount()
    })

    it('"Procedente — Suspender" abre o modal de motivo e confirma via /review', async () => {
        const { wrapper, state } = await mountModeracao()
        state.aba = 'usuarios'
        await flushPromises()

        const card = wrapper.find('[data-test="den-usuario"]')
        const suspender = card.findAll('button').find((b) => b.text().includes('Procedente — Suspender'))
        expect(suspender).toBeDefined()
        expect(bodyTexto()).not.toContain('Explique o motivo')
        await suspender!.trigger('click')
        await flushPromises()

        // Modal de motivo aberto, com o título da decisão e o resumo do que
        // vai acontecer com quem (é ele que confirma a ação).
        expect(state.showReasonModal).toBe(true)
        expect(bodyTexto()).toContain('Procedente — Usuário suspenso')
        expect(bodyTexto()).toContain('A conta de Fulano Denunciado será suspensa')
        const textarea = document.body.querySelector('.n-modal-container textarea, .n-modal textarea') as HTMLTextAreaElement | null
        expect(textarea).not.toBeNull()

        // Sem texto o Confirmar fica travado.
        const confirmar = botaoNoBody('Confirmar')
        expect(confirmar).toBeDefined()
        expect(confirmar!.disabled).toBe(true)

        textarea!.value = 'Assédio comprovado nas mensagens'
        textarea!.dispatchEvent(new Event('input'))
        await flushPromises()
        expect(state.reasonText).toBe('Assédio comprovado nas mensagens')
        expect(botaoNoBody('Confirmar')!.disabled).toBe(false)

        botaoNoBody('Confirmar')!.click()
        await flushPromises()

        expect(apiMock.post).toHaveBeenCalledWith(
            '/auth/denuncias-usuarios/den-u-1/review',
            { status: 'procedente', action_taken: 'suspender_usuario', nota: 'Assédio comprovado nas mensagens' },
        )
        expect(state.showReasonModal).toBe(false)
        wrapper.unmount()
    })

    it('no histórico, a conta suspensa aparece com o botão de reverter', async () => {
        const { wrapper, state } = await mountModeracao()
        state.aba = 'usuarios'
        await flushPromises()
        // Em "Aprovar" as suspensões não aparecem.
        expect(wrapper.find('[data-test="suspenso"]').exists()).toBe(false)

        // Troca de modo pela barra inferior teleportada.
        const historicoBtn = [...document.querySelectorAll('#app-bottom-slot .bottom-action-btn')]
            .find((b) => b.textContent?.includes('Ver histórico')) as HTMLButtonElement
        historicoBtn.click()
        await flushPromises()
        expect(state.modo).toBe('historico')

        const suspenso = wrapper.find('[data-test="suspenso"]')
        expect(suspenso.exists()).toBe(true)
        expect(suspenso.text()).toContain('Sicrano Suspenso')
        expect(suspenso.text()).toContain('golpe confirmado')
        expect(suspenso.find('[data-test="usuario-reativar"]').exists()).toBe(true)
        wrapper.unmount()
    })
})

describe('Moderacao — aba Sementes crioulas', () => {
    it('autorização revogada no histórico mostra a trilha e o botão de reverter', async () => {
        const { wrapper, state } = await mountModeracao()
        state.aba = 'autorizacoes'
        state.modo = 'historico'
        await flushPromises()

        const historico = wrapper.find('[data-test="sem-historico"]')
        expect(historico.exists()).toBe(true)
        const itens = historico.findAll('.historico-item')
        expect(itens).toHaveLength(2)
        expect(itens[0]!.text()).toContain('aprovada')
        expect(itens[1]!.text()).toContain('revogada')
        expect(itens[1]!.text()).toContain('documento vencido')

        expect(wrapper.find('[data-test="sem-reativar"]').exists()).toBe(true)
        expect(wrapper.find('[data-test="sem-reativar"]').text()).toContain('Reverter revogação')
        wrapper.unmount()
    })
})

describe('Moderacao — aba Vendedores', () => {
    it('"Aprovar" pede confirmação e só chama /aprovar depois do "Aprovar" do modal', async () => {
        const { wrapper, state } = await mountModeracao()
        state.aba = 'vendedores'
        await flushPromises()

        const aprovar = wrapper.find('[data-test="vend-aprovar"]')
        expect(aprovar.exists()).toBe(true)
        await aprovar.trigger('click')
        await flushPromises()

        // Nada foi enviado ainda: o modal nomeia quem será aprovado.
        expect(apiMock.post).not.toHaveBeenCalled()
        expect(state.showConfirmModal).toBe(true)
        expect(bodyTexto()).toContain('Aprovar vendedor')
        expect(bodyTexto()).toContain('Aprovar Fulano Denunciado como vendedor?')

        // Cancelar fecha sem chamar a API.
        botaoNoBody('Cancelar')!.click()
        await flushPromises()
        expect(state.showConfirmModal).toBe(false)
        expect(apiMock.post).not.toHaveBeenCalled()

        // Confirmar dispara a aprovação.
        await aprovar.trigger('click')
        await flushPromises()
        const confirmar = [...document.body.querySelectorAll('.n-dialog button')]
            .find((b) => b.textContent?.trim() === 'Aprovar') as HTMLButtonElement
        expect(confirmar).toBeDefined()
        confirmar.click()
        await flushPromises()

        expect(apiMock.post).toHaveBeenCalledWith('/auth/vendedor/autorizacao/vend-1/aprovar')
        expect(state.showConfirmModal).toBe(false)
        wrapper.unmount()
    })

    it('"Rejeitar" abre o modal de motivo nomeando quem é rejeitado', async () => {
        const { wrapper, state } = await mountModeracao()
        state.aba = 'vendedores'
        await flushPromises()

        const rejeitar = wrapper.findAll('button').find((b) => b.text().trim() === 'Rejeitar')
        expect(rejeitar).toBeDefined()
        await rejeitar!.trigger('click')
        await flushPromises()

        expect(state.showReasonModal).toBe(true)
        expect(bodyTexto()).toContain('A solicitação de Fulano Denunciado para vender será rejeitada')
        expect(apiMock.post).not.toHaveBeenCalled()
        wrapper.unmount()
    })
})
