import { describe, it, expect, beforeEach, vi } from 'vitest'
import { defineComponent } from 'vue'
import { mount, flushPromises } from '@vue/test-utils'
import { createPinia } from 'pinia'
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
// Um público e um privado: a vitrine (GrupoPerfil) só desenha o público.
const WHATS = [
    { id: 'w1', whatsapp_number: '11999999999', publico: true, added_at: '' },
    { id: 'w2', whatsapp_number: '11988880000', publico: false, added_at: '' },
]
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
    // Alvo do Teleport da barra inferior Produtos | Membros — recriado por
    // teste para o conteúdo de montagens anteriores não vazar entre asserções
    // (sem o alvo, o re-render do Teleport quebra a atualização do Vue).
    document.getElementById('app-bottom-slot')?.remove()
    const slot = document.createElement('div')
    slot.id = 'app-bottom-slot'
    document.body.appendChild(slot)
})

describe('GrupoPerfil — contact block', () => {
    it('loads the grupo contacts on mount', async () => {
        await mountPerfil()
        const urls = apiMock.get.mock.calls.map((c: unknown[]) => c[0])
        expect(urls).toContain('/auth/grupos/g1/whatsapp')
        expect(urls).toContain('/auth/grupos/g1/social-profiles')
        expect(urls).toContain('/auth/grupos/g1/enderecos')
    })

    // 2026-10-22: the header here is the one a buyer sees — read-only even
    // for a manager. Editing moved entirely to Configurações.
    it('offers no add buttons nor pencils, even to a manager', async () => {
        const wrapper = await mountPerfil()
        expect(wrapper.findAll('.ph-add-btn')).toHaveLength(0)
        expect(wrapper.findAll('.ph-pencil').length + wrapper.findAll('[data-test="ph-editar"]').length).toBe(0)
        expect(wrapper.text()).not.toContain('Público')
    })

    it('renders only the contacts marked público, like the public page', async () => {
        const wrapper = await mountPerfil()
        const txt = wrapper.text()
        expect(txt).toContain('@assoc')
        expect(txt).toContain('Praça da Sé')
        expect(txt).toContain('99999-9999')
        expect(txt).not.toContain('98888')
    })

    it('a member who cannot manage sees the same read-only header', async () => {
        mockApi({ ...GRUPO, can_manage: false })
        const wrapper = await mountPerfil()
        expect(wrapper.findAll('.ph-add-btn')).toHaveLength(0)
        expect(wrapper.text()).toContain('@assoc')
    })
})

// ── The profile IS the storefront ────────────────────────────────────────────
// "Perfil do grupo" shows what a buyer sees tapping the grupo on a product card
// (GrupoPublico): share line, the grupo's shelf, the members — with the header
// editable above it. Produtos | Membros is the view's own bottom bar (the same
// one GrupoPublico draws); `aba` only picks the starting half (deep link).
describe('GrupoPerfil — vitrine do grupo', () => {
    const PRODUTO = {
        id: 'p1', titulo: 'Farinha de Mandioca', descricao: null, imagens: [],
        variantes: [{ id: 'v1', unidade: 'kg', quantidade_por_unidade: 1, rotulo: null, preco: 12, disponivel: 5, ativo: true }],
        vendedor: { id: 'u1', nome: 'Maria', username_slug: 'maria', avatar_url: null },
        grupo_vendedor: { id: 'g1', nome: 'Associação Teste', username_slug: 'assoc' },
    }
    function mockComProdutos(grupo: Record<string, unknown> = GRUPO, itens: unknown[] = [PRODUTO]) {
        mockApi(grupo)
        const base = apiMock.get.getMockImplementation()!
        apiMock.get.mockImplementation(async (url: string) => {
            if (url.startsWith('/auth/produtos?')) return ok({ items: itens, total: itens.length })
            return base(url)
        })
    }
    const mountCom = async (aba: 'produtos' | 'membros' = 'produtos') => {
        const wrapper = mount(defineComponent({
            components: { NMessageProvider, GrupoPerfil },
            props: { aba: { type: String, default: 'produtos' } },
            template: '<n-message-provider><grupo-perfil :aba="aba" /></n-message-provider>',
        // ProdutoCard reads the cart store, hence the Pinia.
        }), { props: { aba }, global: { plugins: [naive, createPinia()] } })
        await flushPromises()
        return wrapper
    }

    it('loads the grupo shelf by id (the grupo may have no @ yet)', async () => {
        mockComProdutos()
        await mountCom()
        const urls = apiMock.get.mock.calls.map((c: unknown[]) => String(c[0]))
        expect(urls.some((u) => u.startsWith('/auth/produtos?grupo_id=g1'))).toBe(true)
    })

    it('shows the anúncios under "Anúncios do grupo" with the header read-only', async () => {
        mockComProdutos()
        const wrapper = await mountCom('produtos')
        const secao = wrapper.find('[data-test="secao-produtos"]')
        expect(secao.exists()).toBe(true)
        expect(secao.text()).toContain('Anúncios do grupo')
        expect(secao.text()).toContain('Farinha de Mandioca')
        expect(wrapper.find('[data-test="secao-membros"]').exists()).toBe(false)
        // No pencils: this is the buyer's view of the header.
        expect(wrapper.findAll('.ph-add-btn')).toHaveLength(0)
    })

    it('says the grupo has no anúncios yet when the shelf is empty', async () => {
        mockComProdutos(GRUPO, [])
        const wrapper = await mountCom('produtos')
        expect(wrapper.text()).toContain('Este grupo ainda não tem anúncios')
    })

    it('opens on the members half when the deep link asks for Membros', async () => {
        mockComProdutos()
        const wrapper = await mountCom('membros')
        expect(wrapper.find('[data-test="secao-membros"]').exists()).toBe(true)
        expect(wrapper.find('[data-test="secao-produtos"]').exists()).toBe(false)
        expect(wrapper.text()).toContain('Membros')
    })
    // 2026-10-23: a barra de baixo Produtos | Membros é da própria vitrine,
    // igual à página pública do grupo — não mais duas abas no topo.
    it('draws the Produtos | Membros bottom bar and switches halves on tap', async () => {
        mockComProdutos()
        const wrapper = await mountCom('produtos')
        const barra = document.querySelector('#app-bottom-slot .bottom-action-bar')
        expect(barra?.textContent).toContain('Produtos')
        expect(barra?.textContent).toContain('Membros')
        expect(barra?.querySelector('[data-test="barra-produtos"]')?.classList.contains('active')).toBe(true)
        ;(barra?.querySelector('[data-test="barra-membros"]') as HTMLButtonElement).click()
        await flushPromises()
        expect(wrapper.find('[data-test="secao-membros"]').exists()).toBe(true)
        expect(wrapper.find('[data-test="secao-produtos"]').exists()).toBe(false)
        expect(barra?.querySelector('[data-test="barra-membros"]')?.classList.contains('active')).toBe(true)
    })

    it('offers the share button when the grupo has an @, and explains when it has none', async () => {
        mockComProdutos()
        let wrapper = await mountCom()
        expect(wrapper.text()).toContain('Compartilhar')
        expect(wrapper.find('[data-test="sem-slug"]').exists()).toBe(false)

        mockComProdutos({ ...GRUPO, username_slug: null })
        wrapper = await mountCom()
        expect(wrapper.find('[data-test="sem-slug"]').exists()).toBe(true)
    })
})

// ── The same header on a PERSON's own profile ────────────────────────────────
// AtualizarPerfil is far too heavy to mount here (2FA, senha, termos, avatar
// upload…), so this exercises PerfilHeader directly with the props that view
// passes: contacts on WITH the público/privado flag (a person's contacts are
// now publishable, same as a grupo's), but `comEnderecoPrincipal` off, because
// there is no `/auth/profile/enderecos/:id/principal` route for a person.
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
                editavel: true, comContatos: true,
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

    it('cada contato tem uma chave público/privado, como no grupo', () => {
        const w = mountHeader()
        // Uma chave por contato — whatsapp, rede social, endereço — todas em "Privado".
        const chaves = w.findAll('.ph-publico .n-switch')
        expect(chaves).toHaveLength(3)
        expect(chaves.every((c) => c.attributes('aria-checked') === 'false')).toBe(true)
        expect(w.findAll('.ph-contato .n-tag')).toHaveLength(0) // a etiqueta saiu
        w.unmount()
    })

    it('a chave reflete um contato já público', () => {
        const w = mountHeader({ whatsapps: [{ id: 'w1', numero: '11999999999', publico: true }] })
        expect(w.find('[data-test="ph-publico-whatsapp"]').attributes('aria-checked')).toBe('true')
        w.unmount()
    })

    it('tornar privado sai na hora; tornar público só depois de confirmar', async () => {
        const onAlterar = vi.fn()
        const w = mountHeader({ whatsapps: [{ id: 'w1', numero: '11999999999', publico: true }], onAlterarPublico: onAlterar })
        await w.find('[data-test="ph-publico-whatsapp"]').trigger('click')
        expect(onAlterar).toHaveBeenCalledWith({ tipo: 'whatsapp', id: 'w1', publico: false })
        onAlterar.mockClear()
        await w.find('[data-test="ph-publico-social"]').trigger('click')
        expect(onAlterar).not.toHaveBeenCalled() // esperando a confirmação
        const confirmar = [...document.querySelectorAll('.n-dialog .n-button')].find((b) => b.textContent?.includes('Tornar público')) as HTMLElement
        expect(confirmar).toBeTruthy()
        confirmar.click()
        await flushPromises()
        expect(onAlterar).toHaveBeenCalledWith({ tipo: 'social', id: 's1', publico: true })
        w.unmount()
    })

    it('sem permissão de editar não há chave', () => {
        const w = mountHeader({ editavel: false })
        expect(w.findAll('.ph-publico')).toHaveLength(0)
        w.unmount()
    })

    it('hides the "display this one" star, which a person has no route for', () => {
        const w = mountHeader()
        expect(w.findAll('.ph-estrela')).toHaveLength(0)
        w.unmount()
    })

    it('shows the star for a grupo, where the concept is real', () => {
        const w = mountHeader({ comEnderecoPrincipal: true })
        expect(w.findAll('.ph-estrela').length).toBeGreaterThan(0)
        w.unmount()
    })

    it('drops the visibility tags entirely when the host has no such concept', () => {
        const w = mountHeader({ contatosPublicaveis: false })
        expect(w.text()).not.toContain('privado')
        expect(w.text()).not.toContain('público')
        w.unmount()
    })
})

// ── nome / @slug / descrição edit in a modal ─────────────────────────────────
// Same header, both hosts (a person and a grupo pass the identical `editavel`
// props), so covering the component covers both. The modal is teleported to
// body, hence the document-level assertions.
describe('PerfilHeader — nome/slug/bio edit modal', () => {
    const mountHeader = (extra: Record<string, unknown> = {}) => mount(
        defineComponent({
            components: { NMessageProvider, PerfilHeader },
            template: '<n-message-provider><perfil-header v-bind="$attrs" /></n-message-provider>',
            inheritAttrs: false,
        }),
        {
            attrs: { nome: 'Lígia', slug: 'ligia', bio: 'oi', editavel: true, ...extra },
            global: { plugins: [naive] },
        },
    )

    /** The teleported modal lives on body, not inside the wrapper. */
    const modalTexto = () => document.body.textContent ?? ''
    const clicarLapis = async (w: ReturnType<typeof mountHeader>, titulo: string) => {
        await w.find(`button[title="${titulo}"]`).trigger('click')
        await flushPromises()
    }
    /** The mobile/system back button. */
    const voltar = async () => {
        window.dispatchEvent(new PopStateEvent('popstate'))
        await flushPromises()
    }

    it.each([
        ['Editar nome', 'Editar nome'],
        ['Editar @', 'Editar @'],
        ['Editar descrição', 'Editar descrição'],
    ])('%s opens a modal instead of an inline input', async (titulo, tituloModal) => {
        const w = mountHeader()
        expect(modalTexto()).not.toContain(tituloModal)
        await clicarLapis(w, titulo)
        expect(modalTexto()).toContain(tituloModal)
        // The value stays rendered in the header behind the modal — editing no
        // longer swaps the text out for a field.
        expect(w.text()).toContain('Lígia')
        w.unmount()
    })

    it('closes on the mobile back button without saving', async () => {
        const w = mountHeader()
        await clicarLapis(w, 'Editar nome')
        expect(modalTexto()).toContain('Editar nome')

        await voltar()
        expect(modalTexto()).not.toContain('Editar nome')
        expect(w.findComponent(PerfilHeader).emitted('salvar')).toBeUndefined()
        // Reopening proves the state actually reset (not just hidden).
        await clicarLapis(w, 'Editar nome')
        expect(modalTexto()).toContain('Editar nome')
        w.unmount()
    })

    it('emits the edited field on Salvar', async () => {
        const w = mountHeader()
        await clicarLapis(w, 'Editar nome')

        const input = document.body.querySelector('input') as HTMLInputElement
        input.value = 'Lígia Curupana'
        input.dispatchEvent(new Event('input'))
        await flushPromises()

        const salvar = [...document.body.querySelectorAll('button')]
            .find((b) => b.textContent?.trim() === 'Salvar') as HTMLButtonElement
        salvar.click()
        await flushPromises()

        expect(w.findComponent(PerfilHeader).emitted('salvar')).toEqual([
            [{ campo: 'nome', valor: 'Lígia Curupana' }],
        ])
        w.unmount()
    })

    it('shows the slug hint inside the slug modal', async () => {
        const w = mountHeader({ slugHint: 'apenas letras minúsculas' })
        await clicarLapis(w, 'Editar @')
        expect(modalTexto()).toContain('apenas letras minúsculas')
        w.unmount()
    })

    it('offers no pencils at all on a read-only header', () => {
        const w = mountHeader({ editavel: false })
        expect(w.findAll('button[title^="Editar"]')).toHaveLength(0)
        w.unmount()
    })
})

// ── WhatsApp number field: keypad + '(DD) NNNNN-NNNN' mask ───────────────────
describe('PerfilHeader — WhatsApp number field', () => {
    const mountHeader = () => mount(
        defineComponent({
            components: { NMessageProvider, PerfilHeader },
            template: '<n-message-provider><perfil-header v-bind="$attrs" /></n-message-provider>',
            inheritAttrs: false,
        }),
        { attrs: { editavel: true, comContatos: true }, global: { plugins: [naive] } },
    )

    /** Opens the WhatsApp modal ("+ whatsapp" is the first add button). */
    async function abrirModalWhatsapp(w: ReturnType<typeof mountHeader>) {
        await w.findAll('.ph-add-btn')[0]!.trigger('click')
        await flushPromises()
        return document.body.querySelector('input[placeholder^="Ex: (11)"]') as HTMLInputElement
    }

    /** One keystroke: the browser appends to the input, then Vue re-masks it. */
    async function digitar(input: HTMLInputElement, texto: string) {
        for (const c of texto) {
            input.value = input.value + c
            input.dispatchEvent(new Event('input'))
            await flushPromises()
        }
    }

    it('marks the field as a telephone input so mobile opens the keypad', async () => {
        const w = mountHeader()
        const input = await abrirModalWhatsapp(w)
        expect(input).toBeTruthy()
        expect(input.getAttribute('type')).toBe('tel')
        expect(input.getAttribute('inputmode')).toBe('tel')
        w.unmount()
    })

    it('masks bare digits into (DD) NNNNN-NNNN as they are typed', async () => {
        const w = mountHeader()
        const input = await abrirModalWhatsapp(w)
        await digitar(input, '11912345678')
        expect(input.value).toBe('(11) 91234-5678')
        w.unmount()
    })

    it('puts the DDD in parentheses from the third digit on', async () => {
        const w = mountHeader()
        const input = await abrirModalWhatsapp(w)
        await digitar(input, '119')
        expect(input.value).toBe('(11) 9')
        w.unmount()
    })

    it('lays out a 10-digit landline as (DD) NNNN-NNNN', async () => {
        const w = mountHeader()
        const input = await abrirModalWhatsapp(w)
        await digitar(input, '1132654321')
        expect(input.value).toBe('(11) 3265-4321')
        w.unmount()
    })

    it('prefixes +CC once the entry passes 11 digits', async () => {
        const w = mountHeader()
        const input = await abrirModalWhatsapp(w)
        await digitar(input, '5511912345678')
        expect(input.value).toBe('+55 (11) 91234-5678')
        w.unmount()
    })

    it('emits the masked number (the API stores it as digits)', async () => {
        const w = mountHeader()
        const input = await abrirModalWhatsapp(w)
        await digitar(input, '11912345678')

        const adicionar = [...document.body.querySelectorAll('button')]
            .find((b) => b.textContent?.trim() === 'Adicionar') as HTMLButtonElement
        adicionar.click()
        await flushPromises()

        expect(w.findComponent(PerfilHeader).emitted('adicionar-whatsapp')).toEqual([
            [{ numero: '(11) 91234-5678', publico: false }],
        ])
        w.unmount()
    })

    it('masks the CEP as NNNNN-NNN and looks it up with bare digits', async () => {
        const buscarCep = vi.fn(async () => 'Praça da Sé · São Paulo/SP')
        const w = mount(
            defineComponent({
                components: { NMessageProvider, PerfilHeader },
                template: '<n-message-provider><perfil-header v-bind="$attrs" /></n-message-provider>',
                inheritAttrs: false,
            }),
            { attrs: { editavel: true, comContatos: true, buscarCep }, global: { plugins: [naive] } },
        )

        // "+ Endereço" is the third add button.
        await w.findAll('.ph-add-btn')[2]!.trigger('click')
        await flushPromises()

        const cep = document.body.querySelector('input[placeholder^="CEP"]') as HTMLInputElement
        expect(cep.getAttribute('inputmode')).toBe('numeric')

        for (const c of '01001000') {
            cep.value = cep.value + c
            cep.dispatchEvent(new Event('input'))
            await flushPromises()
            // The hyphen must not show up before there is a digit after it.
            expect(cep.value.endsWith('-')).toBe(false)
        }
        expect(cep.value).toBe('01001-000')

        // The mask is display-only: the lookup still receives 8 bare digits.
        cep.dispatchEvent(new Event('blur'))
        await flushPromises()
        expect(buscarCep).toHaveBeenCalledWith('01001000')
        w.unmount()
    })

    it('no longer offers a free-text working-hours field on the address', async () => {
        const w = mount(
            defineComponent({
                components: { NMessageProvider, PerfilHeader },
                template: '<n-message-provider><perfil-header v-bind="$attrs" /></n-message-provider>',
                inheritAttrs: false,
            }),
            { attrs: { editavel: true, comContatos: true }, global: { plugins: [naive] } },
        )
        await w.findAll('.ph-add-btn')[2]!.trigger('click')
        await flushPromises()

        const placeholders = [...document.body.querySelectorAll('input')].map((i) => i.getAttribute('placeholder') ?? '')
        expect(placeholders.some((p) => /hor[áa]rio/i.test(p))).toBe(false)
        // The fields that remain.
        expect(placeholders.some((p) => p.startsWith('CEP'))).toBe(true)
        expect(placeholders.some((p) => p.startsWith('Complemento'))).toBe(true)
        expect(placeholders.some((p) => p.startsWith('Apelido'))).toBe(true)
        w.unmount()
    })

    it('omits horario from the add-endereço payload', async () => {
        const buscarCep = vi.fn(async () => 'Praça da Sé · São Paulo/SP')
        const w = mount(
            defineComponent({
                components: { NMessageProvider, PerfilHeader },
                template: '<n-message-provider><perfil-header v-bind="$attrs" /></n-message-provider>',
                inheritAttrs: false,
            }),
            { attrs: { editavel: true, comContatos: true, buscarCep }, global: { plugins: [naive] } },
        )
        await w.findAll('.ph-add-btn')[2]!.trigger('click')
        await flushPromises()

        const cep = document.body.querySelector('input[placeholder^="CEP"]') as HTMLInputElement
        cep.value = '01001000'
        cep.dispatchEvent(new Event('input'))
        await flushPromises()
        cep.dispatchEvent(new Event('blur'))
        await flushPromises()

        const adicionar = [...document.body.querySelectorAll('button')]
            .find((b) => b.textContent?.trim() === 'Adicionar') as HTMLButtonElement
        adicionar.click()
        await flushPromises()

        const payload = w.findComponent(PerfilHeader).emitted('adicionar-endereco')?.[0]?.[0] as Record<string, unknown>
        expect(payload).toBeTruthy()
        expect(Object.keys(payload).sort()).toEqual(['cep', 'complemento', 'nome', 'publico'])
        w.unmount()
    })

    it('shows the CEP hyphen only from the sixth digit', async () => {
        const w = mount(
            defineComponent({
                components: { NMessageProvider, PerfilHeader },
                template: '<n-message-provider><perfil-header v-bind="$attrs" /></n-message-provider>',
                inheritAttrs: false,
            }),
            { attrs: { editavel: true, comContatos: true }, global: { plugins: [naive] } },
        )
        await w.findAll('.ph-add-btn')[2]!.trigger('click')
        await flushPromises()

        const cep = document.body.querySelector('input[placeholder^="CEP"]') as HTMLInputElement
        const digitar = async (t: string) => {
            cep.value = t
            cep.dispatchEvent(new Event('input'))
            await flushPromises()
        }
        await digitar('01001')
        expect(cep.value).toBe('01001')
        await digitar('010010')
        expect(cep.value).toBe('01001-0')
        // Extra digits past 8 are dropped rather than appended.
        await digitar('010010009999')
        expect(cep.value).toBe('01001-000')
        w.unmount()
    })

    it('removes one digit per backspace instead of sticking on a separator', async () => {
        const w = mountHeader()
        const input = await abrirModalWhatsapp(w)
        await digitar(input, '119')
        expect(input.value).toBe('(11) 9')

        // Backspacing the '9' leaves '(11) ' — whose trailing separator the mask
        // would otherwise re-add forever.
        input.value = '(11) '
        input.dispatchEvent(new Event('input'))
        await flushPromises()
        expect(input.value).toBe('(11')

        input.value = '(1'
        input.dispatchEvent(new Event('input'))
        await flushPromises()
        expect(input.value).toBe('(1')

        input.value = '('
        input.dispatchEvent(new Event('input'))
        await flushPromises()
        expect(input.value).toBe('')
        w.unmount()
    })
})
