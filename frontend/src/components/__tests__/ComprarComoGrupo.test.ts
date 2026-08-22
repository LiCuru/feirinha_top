import { describe, it, expect, beforeEach, vi } from 'vitest'
import { defineComponent, nextTick } from 'vue'
import { mount, flushPromises } from '@vue/test-utils'
import naive, { NMessageProvider } from 'naive-ui'
import ComprarComoSeletor from '../ComprarComoSeletor.vue'
import ComprarComoGrupoModal from '../ComprarComoGrupoModal.vue'
import GrupoAcessoPainel from '../GrupoAcessoPainel.vue'

// Compra em nome do grupo (etapa 10): o seletor lista os grupos com a tag de
// nível em `compras`; o modal só libera "Continuar" com CNPJ + endereço do
// grupo + sem itens informais; o painel (porta trancada) funciona FORA da
// lente, com grupo e nível vindos por prop.

const { apiMock } = vi.hoisted(() => ({
    apiMock: { get: vi.fn(), post: vi.fn(), put: vi.fn(), patch: vi.fn(), delete: vi.fn() },
}))
vi.mock('../../utils/api', () => ({ api: apiMock, getDeviceInfo: () => ({}) }))
vi.mock('../../stores/AuthStore', () => ({ useAuthStore: () => ({ sessionToken: 't' }) }))

const GRUPOS = [
    { id: 'g1', nome: 'Feira da Esquina', username_slug: 'feira', cnpj: '11222333000181', compras_acesso: 'gerenciar' as const, perfil_gerenciar: true },
    { id: 'g2', nome: 'Sem CNPJ', username_slug: 'semcnpj', cnpj: null, compras_acesso: 'gerenciar' as const, perfil_gerenciar: false },
    { id: 'g3', nome: 'Só leitor', username_slug: 'leitor', cnpj: '11222333000181', compras_acesso: 'visualizar' as const, perfil_gerenciar: false },
    { id: 'g4', nome: 'Nada', username_slug: 'nada', cnpj: null, compras_acesso: null, perfil_gerenciar: false },
]
const ENDERECOS = [
    { id: 'e1', cep: '80000000', logradouro: 'Rua A', bairro: 'Centro', localidade: 'Curitiba', uf: 'PR', principal: false },
    { id: 'e2', cep: '80000001', logradouro: 'Rua B', bairro: 'Centro', localidade: 'Curitiba', uf: 'PR', principal: true },
]

const stubs = { RouterLink: { template: '<a data-test="link-perfil"><slot /></a>' } }

function okJson(data: unknown) { return { ok: true, status: 200, json: async () => data } }

beforeEach(() => {
    vi.clearAllMocks()
    apiMock.get.mockImplementation(async (url: string) => {
        if (url.endsWith('/enderecos')) return okJson(ENDERECOS)
        if (url.endsWith('/members')) return okJson([{ id: 'u9', nome: 'Gestora', username_slug: 'gestora', is_creator: true, grants: [] }])
        if (url.endsWith('/pedidos-acesso')) return okJson({ funcionalidades: [] })
        return okJson([])
    })
})

describe('ComprarComoSeletor', () => {
    it('lista "Eu" + um item por grupo, com a tag do nível em compras', async () => {
        const w = mount(ComprarComoSeletor, {
            props: { modelValue: null, nomePessoa: 'Lígia', grupos: GRUPOS },
            global: { plugins: [naive] },
        })
        expect(w.text()).toContain('Eu (Lígia)')
        expect(w.text()).toContain('Feira da Esquina')
        expect(w.text()).toContain('compras / gerenciar')
        expect(w.text()).toContain('compras / visualizar')
        expect(w.text()).toContain('Você não tem acesso')
        await w.find('[data-test="opcao-grupo-g1"] input').setValue()
        expect(w.emitted('update:modelValue')?.at(-1)).toEqual(['g1'])
        await w.setProps({ modelValue: 'g1' })
        await w.find('[data-test="opcao-eu"] input').setValue()
        expect(w.emitted('update:modelValue')?.at(-1)).toEqual([null])
    })
    it('sem grupos: explica que a compra é sempre pessoal', () => {
        const w = mount(ComprarComoSeletor, { props: { modelValue: null, nomePessoa: 'Lígia', grupos: [] }, global: { plugins: [naive] } })
        expect(w.text()).toContain('não participa de nenhum grupo')
    })
})

function mkModal(grupo: (typeof GRUPOS)[number], itensInformais: { varianteId: string; titulo: string }[] = [], erro: string | null = null) {
    const Host = defineComponent({
        components: { NMessageProvider, ComprarComoGrupoModal },
        template: '<n-message-provider><comprar-como-grupo-modal :show="true" :grupo="grupo" :itens-informais="itens" :erro="erro" @continuar="(p) => continuar.push(p)" /></n-message-provider>',
        data: () => ({ grupo, itens: itensInformais, erro, continuar: [] as unknown[] }),
    })
    return mount(Host, { attachTo: document.body, global: { plugins: [naive], stubs } })
}
function btn(texto: string) {
    return Array.from(document.body.querySelectorAll('button')).find((b) => b.textContent?.includes(texto)) as HTMLButtonElement | undefined
}

describe('ComprarComoGrupoModal', () => {
    it('CNPJ + endereço principal pré-selecionado + sem informais → "Continuar" habilitado e emite grupo/endereço', async () => {
        const w = mkModal(GRUPOS[0])
        await flushPromises()
        expect(document.body.textContent).toContain('11.222.333/0001-81')
        expect(apiMock.get).toHaveBeenCalledWith('/auth/grupos/g1/enderecos')
        expect(document.body.textContent).toContain('Rua B')
        const b = btn('Continuar como grupo')!
        expect(b.disabled).toBe(false)
        b.click()
        await nextTick()
        expect((w.vm as any).continuar).toEqual([{ grupoId: 'g1', enderecoId: 'e2' }])
        w.unmount()
    })
    it('sem CNPJ → aviso, "Continuar" desabilitado; link ao perfil só com perfil/gerenciar', async () => {
        const w = mkModal(GRUPOS[1])
        await flushPromises()
        expect(document.body.textContent).toContain('ainda não tem CNPJ')
        expect(btn('Continuar como grupo')!.disabled).toBe(true)
        expect(document.body.querySelector('[data-test="bloco-cnpj"] [data-test="link-perfil"]')).toBeNull()
        w.unmount()
        const w2 = mkModal({ ...GRUPOS[1], perfil_gerenciar: true })
        await flushPromises()
        expect(document.body.querySelector('[data-test="bloco-cnpj"] [data-test="link-perfil"]')).not.toBeNull()
        w2.unmount()
    })
    it('itens de vendedor informal → lista + botões; "Continuar" desabilitado', async () => {
        const w = mkModal(GRUPOS[0], [{ varianteId: 'v1', titulo: 'Queijo da Dona Maria' }])
        await flushPromises()
        expect(document.body.textContent).toContain('Queijo da Dona Maria')
        expect(document.body.textContent).toContain('não emite nota fiscal')
        expect(btn('Continuar como grupo')!.disabled).toBe(true)
        expect(btn('Remover e continuar')).toBeTruthy()
        expect(btn('Comprar como pessoa')).toBeTruthy()
        w.unmount()
    })
    it('sem endereço do grupo → aviso e "Continuar" desabilitado; erro do servidor aparece inline', async () => {
        apiMock.get.mockImplementation(async (url: string) => (url.endsWith('/enderecos') ? okJson([]) : okJson([])))
        const w = mkModal(GRUPOS[0], [], 'Um grupo não pode comprar de si mesmo')
        await flushPromises()
        expect(document.body.textContent).toContain('não tem endereço cadastrado')
        expect(btn('Continuar como grupo')!.disabled).toBe(true)
        expect(document.body.querySelector('[data-test="erro-servidor"]')?.textContent).toContain('comprar de si mesmo')
        w.unmount()
    })
})

describe('GrupoAcessoPainel fora da lente (checkout)', () => {
    it('com grupoId/nível por prop: mostra "Você não tem acesso", gestores e "Pedir acesso" no grupo certo', async () => {
        apiMock.post.mockResolvedValue(okJson({}))
        const Host = defineComponent({
            components: { NMessageProvider, GrupoAcessoPainel },
            template: '<n-message-provider><grupo-acesso-painel funcionalidade="compras" titulo="Comprar pelo grupo" grupo-id="g4" grupo-nome="Nada" :nivel="null" /></n-message-provider>',
        })
        const w = mount(Host, { global: { plugins: [naive], stubs } })
        await flushPromises()
        expect(apiMock.get).toHaveBeenCalledWith('/auth/grupos/g4/members')
        expect(w.text()).toContain('Comprar pelo grupo')
        expect(w.text()).toContain('Você não tem acesso a Compras do grupo')
        expect(w.text()).toContain('Gestora')
        const b = w.findAll('button').find((x) => x.text().includes('Pedir acesso'))!
        await b.trigger('click')
        await flushPromises()
        expect(apiMock.post).toHaveBeenCalledWith('/auth/grupos/g4/pedir-acesso', { funcionalidade: 'compras' })
        expect(w.text()).toContain('Pedido enviado')
    })
})
