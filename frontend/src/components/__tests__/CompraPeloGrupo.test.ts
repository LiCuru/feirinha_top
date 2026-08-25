import { describe, it, expect, beforeEach, vi } from 'vitest'
import { defineComponent, nextTick } from 'vue'
import { mount, flushPromises } from '@vue/test-utils'
import naive, { NMessageProvider } from 'naive-ui'
import CompraPeloGrupoBloco from '../CompraPeloGrupoBloco.vue'
import GrupoAcessoPainel from '../GrupoAcessoPainel.vue'

// Compra em nome do grupo: a LENTE decide quem compra (sem seletor, sem
// confirmação). O bloco inline do carrinho só diz "pronto" com CNPJ +
// endereço do grupo + sem itens informais, e entrega o endereço do grupo ao
// checkout; o painel (porta trancada) funciona com grupo e nível por prop.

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

function mkBloco(grupo: (typeof GRUPOS)[number], itensInformais: { varianteId: string; titulo: string }[] = [], erro: string | null = null) {
    const Host = defineComponent({
        components: { NMessageProvider, CompraPeloGrupoBloco },
        template: '<n-message-provider><compra-pelo-grupo-bloco :grupo="grupo" :itens-informais="itens" :erro="erro" @update:pronto="(v) => prontos.push(v)" @update:endereco-id="(v) => enderecos.push(v)" @remover-informais="removidos++" /></n-message-provider>',
        data: () => ({ grupo, itens: itensInformais, erro, prontos: [] as boolean[], enderecos: [] as (string | null)[], removidos: 0 }),
    })
    return mount(Host, { attachTo: document.body, global: { plugins: [naive], stubs } })
}
function btn(texto: string) {
    return Array.from(document.body.querySelectorAll('button')).find((b) => b.textContent?.includes(texto)) as HTMLButtonElement | undefined
}

describe('CompraPeloGrupoBloco (checkout sob a lente)', () => {
    it('CNPJ + endereço principal pré-selecionado + sem informais → pronto, com o endereço do grupo', async () => {
        const w = mkBloco(GRUPOS[0]!)
        await flushPromises()
        expect(document.body.textContent).toContain('Comprando em nome do grupo Feira da Esquina')
        expect(document.body.textContent).toContain('nota fiscal (NF-e)')
        expect(document.body.textContent).toContain('11.222.333/0001-81')
        expect(apiMock.get).toHaveBeenCalledWith('/auth/grupos/g1/enderecos')
        expect(document.body.textContent).toContain('Rua B')
        expect((w.vm as any).prontos.at(-1)).toBe(true)
        expect((w.vm as any).enderecos.at(-1)).toBe('e2')
        // Nunca pergunta "como quem": não há "Comprar como pessoa".
        expect(btn('Comprar como pessoa')).toBeUndefined()
        expect(btn('Continuar como grupo')).toBeUndefined()
        w.unmount()
    })
    it('sem CNPJ → aviso, nunca pronto; link ao perfil só com perfil/gerenciar', async () => {
        const w = mkBloco(GRUPOS[1]!)
        await flushPromises()
        expect(document.body.textContent).toContain('ainda não tem CNPJ')
        expect((w.vm as any).prontos).not.toContain(true)
        expect(document.body.querySelector('[data-test="bloco-cnpj"] [data-test="link-perfil"]')).toBeNull()
        w.unmount()
        const w2 = mkBloco({ ...GRUPOS[1]!, perfil_gerenciar: true })
        await flushPromises()
        expect(document.body.querySelector('[data-test="bloco-cnpj"] [data-test="link-perfil"]')).not.toBeNull()
        w2.unmount()
    })
    it('itens de vendedor informal → lista + "Remover do carrinho"; não pronto', async () => {
        const w = mkBloco(GRUPOS[0]!, [{ varianteId: 'v1', titulo: 'Queijo da Dona Maria' }])
        await flushPromises()
        expect(document.body.textContent).toContain('Queijo da Dona Maria')
        expect(document.body.textContent).toContain('não emite nota fiscal')
        expect((w.vm as any).prontos).not.toContain(true)
        btn('Remover do carrinho')!.click()
        await nextTick()
        expect((w.vm as any).removidos).toBe(1)
        expect(btn('Comprar como pessoa')).toBeUndefined()
        w.unmount()
    })
    it('sem endereço do grupo → aviso e não pronto; erro do servidor aparece inline', async () => {
        apiMock.get.mockImplementation(async (url: string) => (url.endsWith('/enderecos') ? okJson([]) : okJson([])))
        const w = mkBloco(GRUPOS[0]!, [], 'Um grupo não pode comprar de si mesmo')
        await flushPromises()
        expect(document.body.textContent).toContain('não tem endereço cadastrado')
        expect((w.vm as any).prontos).not.toContain(true)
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
