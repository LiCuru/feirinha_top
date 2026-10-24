import { describe, it, expect, beforeEach, vi } from 'vitest'
import { defineComponent } from 'vue'
import { mount, flushPromises } from '@vue/test-utils'
import { createPinia } from 'pinia'
import naive, { NMessageProvider } from 'naive-ui'
import AtualizarGrupo from '../AtualizarGrupo.vue'
import { setGrupoContexto } from '../../stores/GrupoContexto'

// 2026-10-23: a tela de Configurações do grupo abre (regressão: um watch lia
// `grupo` antes da declaração e derrubava a tela inteira — Perfil e
// Configurações sob a lente não abriam) e, só no grupo da plataforma
// (`plataforma: true`), mostra a seção "Vender a Feirinha" com o contrato e
// o aceite.

const { apiMock } = vi.hoisted(() => ({
    apiMock: { get: vi.fn(), post: vi.fn(), put: vi.fn(), patch: vi.fn(), delete: vi.fn() },
}))
vi.mock('../../utils/api', () => ({ api: apiMock, getDeviceInfo: () => ({}) }))
vi.mock('vue-router', () => ({
    useRoute: () => ({ params: { grupoId: 'g1' }, name: 'atualizar-grupo', query: {} }),
    useRouter: () => ({ push: vi.fn(), replace: vi.fn(), resolve: () => ({ href: '/' }) }),
}))
vi.mock('../../stores/AuthStore', () => ({ useAuthStore: () => ({ sessionToken: 't', user: { id: 'u1' } }) }))

const ok = (body: unknown = {}) => ({ ok: true, json: async () => body })
const GRUPO_BASE = { id: 'g1', nome: 'Feirinha Top', username_slug: 'feirinha', can_manage: true, is_creator: true, gestores: 2, pode_ver_financeiro: true, is_vendedor: true, envio_correios: false, retirada_local: true, entrega_local_valor: null, perfil_publico: true, created_by: 'u1', pix_key: null, pix_key_type: null }
const AFILIACAO = { versao: '2026-10-23', janela_dias: 30, texto: 'Contrato de afiliação — vender a Feirinha pelo link', aceito: false, aceito_em: null, slug: 'ligia' }

function mockApi(grupo: Record<string, unknown>) {
    apiMock.get.mockImplementation(async (url: string) => {
        if (url === '/auth/grupos/g1') return ok(grupo)
        if (url === '/auth/grupos/g1/afiliacao') return ok(AFILIACAO)
        if (url === '/auth/grupos') return ok([{ ...grupo, assinatura: null }])
        if (url.includes('/minhas-permissoes')) return ok({ can_manage: true, is_creator: true, permissoes: [] })
        if (url.endsWith('/logo')) return ok({ logo_url: null })
        if (url.endsWith('/vendedor-autorizacao/status')) return ok({ status: 'aprovada' })
        // Conta bancária com API Pix (ContaBancariaPix): objeto, não lista.
        if (url.includes('conta-bancaria')) return ok({ disponivel: false, motivo: null, conta: null, bancos: [] })
        return ok([])
    })
    apiMock.post.mockResolvedValue(ok({ ...AFILIACAO, aceito: true, aceito_em: '2026-10-23T12:00:00.000Z' }))
    apiMock.put.mockResolvedValue(ok({}))
    apiMock.delete.mockResolvedValue(ok({}))
    apiMock.patch.mockResolvedValue(ok({}))
}

const Host = defineComponent({
    components: { NMessageProvider, AtualizarGrupo },
    template: '<n-message-provider><atualizar-grupo /></n-message-provider>',
})
async function mountTela() {
    const wrapper = mount(Host, { global: { plugins: [createPinia(), naive] }, attachTo: document.body })
    // Primeira montagem do arquivo: os filhos carregados sob demanda resolvem
    // num segundo ciclo; espera a tela ter conteúdo.
    await flushPromises()
    await new Promise((r) => setTimeout(r, 20))
    await flushPromises()
    return wrapper
}

beforeEach(() => {
    vi.clearAllMocks()
    // Ligar a lente dispara o store de permissões antes do mockApi do teste: resposta padrão vazia.
    apiMock.get.mockResolvedValue(ok({ can_manage: true, is_creator: true, permissoes: [] }))
    // A tela só carrega o grupo sob a lente dele (como no app: a aba Perfil/Configurações abre com a lente ligada).
    setGrupoContexto({ id: 'g1', nome: 'Feirinha Top', logo_url: null } as any)
    for (const id of ['topmenu-actions-slot', 'app-bottom-slot']) {
        document.getElementById(id)?.remove()
        const el = document.createElement('div'); el.id = id; document.body.appendChild(el)
    }
})

describe('AtualizarGrupo — abre, e "Vender a Feirinha" só no grupo da plataforma', () => {
    it('grupo comum: a tela abre sem a seção de afiliação', async () => {
        mockApi(GRUPO_BASE)
        const wrapper = await mountTela()
        expect(document.body.textContent).toContain('Configurações do perfil')
        expect(wrapper.find('[data-test="card-afiliacao"]').exists()).toBe(false)
        expect(apiMock.get.mock.calls.some((c) => c[0] === '/auth/grupos/g1/afiliacao')).toBe(false)
        wrapper.unmount()
    })

    it('grupo da plataforma: mostra o contrato, o aceite grava e o link aparece', async () => {
        mockApi({ ...GRUPO_BASE, plataforma: true })
        const wrapper = await mountTela()
        const card = wrapper.find('[data-test="card-afiliacao"]')
        expect(card.exists()).toBe(true)
        expect(card.text()).toContain('Contrato de afiliação')
        const aceitar = card.find('[data-test="afiliacao-aceitar"]')
        expect(aceitar.exists()).toBe(true)
        await aceitar.trigger('click')
        await flushPromises()
        expect(apiMock.post).toHaveBeenCalledWith('/auth/grupos/g1/afiliacao/aceite')
        expect(card.find('[data-test="afiliacao-aceito"]').exists()).toBe(true)
        expect((card.find('[data-test="afiliacao-link"] input').element as HTMLInputElement).value).toContain('/?v=@ligia')
        wrapper.unmount()
    })
})
