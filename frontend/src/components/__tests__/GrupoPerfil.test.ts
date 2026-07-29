import { describe, it, expect, beforeEach, vi } from 'vitest'
import { defineComponent } from 'vue'
import { mount, flushPromises } from '@vue/test-utils'
import naive, { NMessageProvider } from 'naive-ui'
import GrupoPerfil from '../GrupoPerfil.vue'
import PerfilHeader from '../PerfilHeader.vue'

// "Nosso perfil" renders the shared PerfilHeader with the contact block, so a
// manager gets the same + WhatsApp / + rede social / + Endereço buttons the
// grupo's settings screen offers.

const { apiMock } = vi.hoisted(() => ({
    apiMock: { get: vi.fn(), post: vi.fn(), put: vi.fn(), patch: vi.fn(), delete: vi.fn() },
}))
vi.mock('../../utils/api', () => ({ api: apiMock, getDeviceInfo: () => ({}) }))
vi.mock('vue-router', () => ({
    useRoute: () => ({ params: { grupoId: 'g1' } }),
    useRouter: () => ({ push: vi.fn() }),
}))
vi.mock('../../stores/AuthStore', () => ({ useAuthStore: () => ({ sessionToken: 't' }) }))

const ok = (body: unknown = {}) => ({ ok: true, json: async () => body })

const GRUPO = { id: 'g1', nome: 'Associação Teste', username_slug: 'assoc', bio: 'Somos um grupo', can_manage: true }
const WHATS = [{ id: 'w1', whatsapp_number: '11999999999', publico: true, added_at: '' }]
const SOCIAL = [{ id: 's1', social_profile: '@assoc', publico: true, added_at: '' }]
const ENDER = [{ id: 'e1', cep: '01001000', logradouro: 'Praça da Sé', localidade: 'São Paulo', uf: 'SP', publico: true, principal: true }]

function mockApi(grupo: Record<string, unknown> = GRUPO) {
    apiMock.get.mockImplementation(async (url: string) => {
        if (url === '/auth/grupos/g1') return ok(grupo)
        if (url.endsWith('/logo')) return ok({ logo_url: null })
        if (url.endsWith('/members')) return ok([])
        if (url.endsWith('/whatsapp')) return ok(WHATS)
        if (url.endsWith('/social-profiles')) return ok(SOCIAL)
        if (url.endsWith('/enderecos')) return ok(ENDER)
        return ok([])
    })
}

const Host = defineComponent({
    components: { NMessageProvider, GrupoPerfil },
    template: '<n-message-provider><grupo-perfil /></n-message-provider>',
})

async function mountPerfil() {
    const wrapper = mount(Host, { global: { plugins: [naive] } })
    await flushPromises()
    return wrapper
}

beforeEach(() => {
    vi.clearAllMocks()
    mockApi()
})

describe('GrupoPerfil — contact block', () => {
    it('loads the grupo contacts on mount', async () => {
        await mountPerfil()
        const urls = apiMock.get.mock.calls.map((c: unknown[]) => c[0])
        expect(urls).toContain('/auth/grupos/g1/whatsapp')
        expect(urls).toContain('/auth/grupos/g1/social-profiles')
        expect(urls).toContain('/auth/grupos/g1/enderecos')
    })

    it('offers the add buttons to a manager', async () => {
        const wrapper = await mountPerfil()
        const botoes = wrapper.findAll('.ph-add-btn').map((b) => b.text())
        expect(botoes).toHaveLength(3)
        expect(botoes.join(' ')).toContain('rede social')
        expect(botoes.join(' ')).toContain('Endereço')
    })

    it('renders the contacts it loaded', async () => {
        const wrapper = await mountPerfil()
        const txt = wrapper.text()
        expect(txt).toContain('@assoc')
        expect(txt).toContain('Praça da Sé')
    })

    it('hides the add buttons for a member who cannot manage', async () => {
        mockApi({ ...GRUPO, can_manage: false })
        const wrapper = await mountPerfil()
        expect(wrapper.findAll('.ph-add-btn')).toHaveLength(0)
        // The values themselves stay visible — only editing is gated.
        expect(wrapper.text()).toContain('@assoc')
    })
})

// ── The same header on a PERSON's own profile ────────────────────────────────
// AtualizarPerfil is far too heavy to mount here (2FA, senha, termos, avatar
// upload…), so this exercises PerfilHeader directly with the props that view
// passes: contacts on, but `contatosPublicaveis` false, because the profile
// API ignores `publico` and has no `enderecos/:id/principal` route.
describe('PerfilHeader — contact block on a person\'s profile', () => {
    const mountHeader = (extra: Record<string, unknown> = {}) => mount(
        defineComponent({
            components: { NMessageProvider, PerfilHeader },
            template: '<n-message-provider><perfil-header v-bind="$attrs" /></n-message-provider>',
            inheritAttrs: false,
        }),
        {
            attrs: {
                nome: 'Lígia', slug: 'ligia', bio: 'oi',
                editavel: true, comContatos: true, contatosPublicaveis: false,
                whatsapps: [{ id: 'w1', numero: '11999999999', publico: false }],
                redesSociais: [{ id: 's1', perfil: '@ligia', publico: false }],
                enderecos: [{ id: 'e1', texto: 'Praça da Sé · CEP 01001-000', publico: false, principal: false }],
                ...extra,
            },
            global: { plugins: [naive] },
        },
    )

    it('shows all three add buttons', () => {
        const w = mountHeader()
        const botoes = w.findAll('.ph-add-btn').map((b) => b.text())
        expect(botoes).toHaveLength(3)
        expect(botoes.join(' ')).toContain('rede social')
        expect(botoes.join(' ')).toContain('Endereço')
        w.unmount()
    })

    it('lists an address that is not `principal` (a person has no such flag)', () => {
        const w = mountHeader()
        expect(w.text()).toContain('Praça da Sé')
        w.unmount()
    })

    it('hides the público tags and the "display this one" star', () => {
        const w = mountHeader()
        expect(w.text()).not.toContain('privado')
        expect(w.text()).not.toContain('público')
        // The star would POST to a route that does not exist for a person.
        expect(w.findAll('.ph-estrela')).toHaveLength(0)
        w.unmount()
    })

    it('still shows them for a grupo, where both concepts are real', () => {
        const w = mountHeader({ contatosPublicaveis: true })
        expect(w.text()).toContain('privado')
        expect(w.findAll('.ph-estrela').length).toBeGreaterThan(0)
        w.unmount()
    })
})
