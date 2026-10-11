import { describe, it, expect, beforeEach, vi } from 'vitest'
import { defineComponent, nextTick } from 'vue'
import { mount, flushPromises } from '@vue/test-utils'
import naive, { NMessageProvider } from 'naive-ui'
import { createPinia } from 'pinia'
import CadastroFiscalForm from '../CadastroFiscalForm.vue'
import ProdutoCard from '../ProdutoCard.vue'

// "Qual destes você tem?" — o form deriva o perfil ao vivo, valida DV antes
// do PUT e mostra o 422 do servidor inline. O card mostra o documento
// exibível (CNPJ inteiro / CPF mascarado), nunca CPF cru.

const { apiMock } = vi.hoisted(() => ({
    apiMock: { get: vi.fn(), post: vi.fn(), put: vi.fn(), patch: vi.fn(), delete: vi.fn() },
}))
vi.mock('../../utils/api', () => ({ api: apiMock, getDeviceInfo: () => ({}) }))
vi.mock('vue-router', () => ({
    useRoute: () => ({ params: {}, query: {} }),
    useRouter: () => ({ push: vi.fn(), resolve: () => ({ href: '#' }) }),
    RouterLink: defineComponent({ template: '<a><slot /></a>' }),
}))
vi.mock('../../stores/AuthStore', () => ({ useAuthStore: () => ({ sessionToken: 't', user: { id: 'u1' } }) }))

const ok = (body: unknown = {}) => ({ ok: true, json: async () => body })
const esperar = (ms: number) => new Promise((r) => setTimeout(r, ms))
const fail = (error: string, status = 422) => ({ ok: false, status, json: async () => ({ error }) })

const VAZIO = { perfil_fiscal: 'nao_contribuinte', perfil_fiscal_em: null, respondido: false, cnpj: null, razao_social: null, mei: null, inscricao_estadual: null, inscricao_estadual_uf: null }

const Host = defineComponent({
    components: { NMessageProvider, CadastroFiscalForm },
    props: { inicial: { type: Object, default: null } },
    template: '<n-message-provider><cadastro-fiscal-form ref="form" endpoint="/auth/perfil/cadastro-fiscal" :inicial="inicial" /></n-message-provider>',
})

async function mountForm(inicial: Record<string, unknown> = VAZIO) {
    const wrapper = mount(Host, { props: { inicial }, global: { plugins: [naive], stubs: { RouterLink: { template: '<a><slot /></a>' } } } })
    await flushPromises()
    return wrapper
}

async function escolher(wrapper: ReturnType<typeof mount>, value: string) {
    const radio = wrapper.findAll('input[type="radio"]').find((r) => (r.element as HTMLInputElement).value === value)
    expect(radio).toBeTruthy()
    ;(radio!.element as HTMLInputElement).checked = true
    await radio!.trigger('change')
    await nextTick()
}

beforeEach(() => { vi.clearAllMocks(); apiMock.get.mockResolvedValue(ok(VAZIO)) })

describe('CadastroFiscalForm', () => {
    it('sem resposta: nenhuma opção marcada, nada gravado, orientação para marcar; marcar "Nenhum" grava na hora', async () => {
        apiMock.put.mockResolvedValue(ok({ ...VAZIO, respondido: true, perfil_fiscal_em: '2026-10-10T12:00:00Z' }))
        const w = await mountForm()
        expect(w.findAll('input[type="radio"]').some((r) => (r.element as HTMLInputElement).checked)).toBe(false)
        expect(w.text()).toContain('Marque uma opção')
        expect(w.text()).not.toContain('No site você fica como')
        expect(w.findAll('button').some((b) => /cadastro fiscal/.test(b.text()))).toBe(false)
        expect(apiMock.put).not.toHaveBeenCalled()
        await escolher(w, 'nenhum')
        await nextTick()
        expect(w.text()).toContain('Sem nota fiscal (só CPF)')
        await esperar(50)
        expect(apiMock.put).toHaveBeenCalledTimes(1)
        expect(apiMock.put).toHaveBeenCalledWith('/auth/perfil/cadastro-fiscal', {
            cnpj: null, razao_social: null, mei: null, inscricao_estadual: null, inscricao_estadual_uf: null,
        })
        expect(w.text()).toContain('Respondido em')
    })

    it('deriva o perfil ao vivo conforme a opção e os documentos', async () => {
        const w = await mountForm()
        await escolher(w, 'nenhum')
        await nextTick()
        expect(w.text()).toContain('Sem nota fiscal (só CPF)')
        await escolher(w, 'mei')
        await nextTick()
        expect(w.text()).toContain('MEI — nota quando o comprador pedir')
        await escolher(w, 'cnpj')
        await nextTick()
        expect(w.text()).toContain('CNPJ — nota fiscal em toda venda')
        await escolher(w, 'ie')
        await nextTick()
        expect(w.text()).toContain('Produtor rural com Inscrição Estadual')
    })

    it('valida DV do CNPJ localmente e não chama o PUT com erro (nem opção incompleta)', async () => {
        const w = await mountForm()
        await escolher(w, 'cnpj')
        await nextTick()
        await esperar(50)
        expect(apiMock.put).not.toHaveBeenCalled() // CNPJ em branco: cadastro incompleto, nada grava
        const inputs = w.findAll('input.n-input__input-el')
        await inputs[0]!.setValue('11222333000182')
        await nextTick()
        expect(w.text()).toContain('CNPJ inválido')
        await esperar(800)
        expect(apiMock.put).not.toHaveBeenCalled()
    })

    it('com CNPJ válido + razão social grava sozinho depois de parar de digitar; erro do servidor inline', async () => {
        apiMock.put.mockResolvedValue(fail('CNPJ já cadastrado em outra conta'))
        const w = await mountForm()
        await escolher(w, 'mei')
        await nextTick()
        const inputs = w.findAll('input.n-input__input-el')
        await inputs[0]!.setValue('11.222.333/0001-81')
        await inputs[1]!.setValue('Maria MEI')
        await nextTick()
        expect(apiMock.put).not.toHaveBeenCalled() // ainda digitando
        await esperar(800)
        await flushPromises()
        expect(apiMock.put).toHaveBeenCalledTimes(1)
        expect(apiMock.put).toHaveBeenCalledWith('/auth/perfil/cadastro-fiscal', {
            cnpj: '11222333000181', razao_social: 'Maria MEI', mei: true, inscricao_estadual: null, inscricao_estadual_uf: null,
        })
        expect(w.text()).toContain('CNPJ já cadastrado em outra conta')
    })

    it('razão social só grava no Enter', async () => {
        const salvo = { ...VAZIO, respondido: true, perfil_fiscal: 'mei_dispensado_pf', cnpj: '11.222.333/0001-81', razao_social: 'Maria MEI', mei: true, perfil_fiscal_em: '2026-08-22T12:00:00Z' }
        apiMock.put.mockResolvedValue(ok({ ...salvo, razao_social: 'Maria MEI Nova' }))
        const w = await mountForm(salvo)
        const razao = w.find('[data-test="fiscal-razao"] input')
        await razao.setValue('Maria MEI Nova')
        await esperar(900)
        expect(apiMock.put).not.toHaveBeenCalled() // digitou e parou: nada grava
        await razao.trigger('keydown', { key: 'Enter' })
        await esperar(50)
        await flushPromises()
        expect(apiMock.put).toHaveBeenCalledTimes(1)
        expect(apiMock.put.mock.calls[0]![1]).toMatchObject({ cnpj: '11222333000181', razao_social: 'Maria MEI Nova', mei: true })
    })

    it('carrega um cadastro existente (CNPJ sem MEI → opção cnpj)', async () => {
        const w = await mountForm({ ...VAZIO, respondido: true, perfil_fiscal: 'obrigado_sempre', cnpj: '11.222.333/0001-81', razao_social: 'Coop X', mei: false, perfil_fiscal_em: '2026-08-22T12:00:00Z' })
        const radio = w.findAll('input[type="radio"]').find((r) => (r.element as HTMLInputElement).value === 'cnpj')!
        expect((radio.element as HTMLInputElement).checked).toBe(true)
        expect(w.text()).toContain('Respondido em')
        await esperar(800)
        expect(apiMock.put).not.toHaveBeenCalled() // carregar não regrava
    })
})

describe('ProdutoCard — linha fiscal', () => {
    const PRODUTO = {
        id: 'p1', titulo: 'Alface', descricao: null, preco: 3, unidade: 'unidade', quantidade_disponivel: 2,
        vendedor: { id: 'u9', username_slug: 'maria', nome: 'Maria', avatar_url: null }, imagens: [],
        avaliacao_media: null, avaliacao_count: 0,
        vendedor_fiscal: { perfil_fiscal: 'nao_contribuinte', documento_exibicao: 'CPF ***.982.247-**', razao_social: null, municipio: 'Curitiba - PR' },
    }
    it('mostra documento mascarado + município', async () => {
        const CardHost = defineComponent({
            components: { NMessageProvider, ProdutoCard },
            template: '<n-message-provider><produto-card :produto="p" /></n-message-provider>',
            data: () => ({ p: PRODUTO }),
        })
        const w = mount(CardHost, { global: { plugins: [naive, createPinia()] } })
        await flushPromises()
        expect(w.text()).toContain('CPF ***.982.247-** · Curitiba - PR')
        expect(w.text()).not.toContain('52998224725')
    })
})
