import { describe, it, expect, beforeEach, vi } from 'vitest'
import { defineComponent, nextTick } from 'vue'
import { mount, flushPromises } from '@vue/test-utils'
import naive, { NMessageProvider, NConfigProvider, darkTheme } from 'naive-ui'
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

    it('razão social editada: botão Salvar aparece e grava; sair do campo também grava', async () => {
        const salvo = { ...VAZIO, respondido: true, perfil_fiscal: 'mei_dispensado_pf', cnpj: '11.222.333/0001-81', razao_social: 'Maria MEI', mei: true, perfil_fiscal_em: '2026-08-22T12:00:00Z' }
        apiMock.put.mockImplementation(async (_url: string, body: { razao_social: string }) => ok({ ...salvo, razao_social: body.razao_social }))
        const w = await mountForm(salvo)
        expect(w.find('[data-test="fiscal-salvar"]').attributes('disabled')).toBeDefined() // nada pendente
        const razao = w.find('[data-test="fiscal-razao"] input')
        await razao.setValue('Maria MEI Nova')
        await nextTick()
        await w.find('[data-test="fiscal-salvar"]').trigger('click')
        await esperar(50)
        await flushPromises()
        expect(apiMock.put).toHaveBeenCalledTimes(1)
        expect(apiMock.put.mock.calls[0]![1]).toMatchObject({ razao_social: 'Maria MEI Nova' })
        expect(w.find('[data-test="fiscal-salvar"]').attributes('disabled')).toBeDefined()
        await razao.setValue('Maria MEI Outra')
        await razao.trigger('blur')
        await esperar(50)
        await flushPromises()
        expect(apiMock.put).toHaveBeenCalledTimes(2)
        expect(apiMock.put.mock.calls[1]![1]).toMatchObject({ razao_social: 'Maria MEI Outra' })
    })

    it('CNPJ e IE abrem o teclado numérico (inputmode no <input> de verdade, não no wrapper)', async () => {
        const w = await mountForm()
        await escolher(w, 'cnpj')
        await nextTick()
        expect(w.find('[data-test="fiscal-cnpj"] input').attributes('inputmode')).toBe('numeric')
        await escolher(w, 'ie')
        await nextTick()
        expect(w.find('[data-test="fiscal-ie"] input').attributes('inputmode')).toBe('numeric')
    })

    it('CNPJ ganha a máscara enquanto digita e o cursor fica onde estava', async () => {
        const w = mount(Host, { props: { inicial: VAZIO }, attachTo: document.body, global: { plugins: [naive], stubs: { RouterLink: { template: '<a><slot /></a>' } } } })
        await flushPromises()
        await escolher(w, 'cnpj')
        await nextTick()
        const input = w.find('[data-test="fiscal-cnpj"] input')
        const el = input.element as HTMLInputElement
        el.focus()
        for (const [digitado, esperado] of [['112', '11.2'], ['11.2223', '11.222.3'], ['11.222.3330', '11.222.333/0'], ['11.222.333/00018', '11.222.333/0001-8'], ['11.222.333/0001-81', '11.222.333/0001-81']] as const) {
            await input.setValue(digitado)
            await nextTick()
            expect(el.value).toBe(esperado)
        }
        // letra e 15º dígito não entram
        await input.setValue('11.222.333/0001-81a9')
        await nextTick()
        expect(el.value).toBe('11.222.333/0001-81')
        // corrigir um dígito no meio: o cursor não pula para o fim
        el.value = '11.922.333/0001-81'.replace('11.9', '11.92')
        el.setSelectionRange(5, 5)
        await input.trigger('input')
        await nextTick()
        expect(el.value).toBe('11.922.233/3000-18')
        expect(el.selectionStart).toBe(5)
        w.unmount()
    })

    it('CNPJ completo: busca o nome na Receita, preenche a razão social e grava; não troca o que a pessoa digitou', async () => {
        apiMock.get.mockImplementation(async (url: string) => url.includes('/consulta-cnpj/11222333000181')
            ? ok({ razao_social: 'MARIA DA SILVA', mei: true, situacao: 'ATIVA', situacao_ativa: true })
            : url.includes('/consulta-cnpj/11444777000161')
                ? ok({ razao_social: 'COOPERATIVA DO VALE LTDA', mei: false, situacao: 'BAIXADA', situacao_ativa: false })
                : ok(VAZIO))
        apiMock.put.mockImplementation(async (_u: string, body: Record<string, unknown>) => ok({ ...VAZIO, respondido: true, perfil_fiscal: 'mei_dispensado_pf', ...body }))
        const w = await mountForm()
        await escolher(w, 'mei')
        await nextTick()
        const cnpj = w.find('[data-test="fiscal-cnpj"] input')
        const razao = () => (w.find('[data-test="fiscal-razao"] input').element as HTMLInputElement).value
        // incompleto: não consulta
        await cnpj.setValue('11.222.333/0001')
        await flushPromises()
        expect(apiMock.get.mock.calls.some((c) => String(c[0]).includes('consulta-cnpj'))).toBe(false)
        await cnpj.setValue('11.222.333/0001-81')
        await flushPromises()
        await esperar(20)
        await flushPromises()
        expect(razao()).toBe('MARIA DA SILVA')
        expect(w.find('[data-test="fiscal-razao-receita"]').exists()).toBe(true)
        expect(w.find('[data-test="fiscal-cnpj-aviso"]').exists()).toBe(false)
        expect(apiMock.put).toHaveBeenCalledWith('/auth/perfil/cadastro-fiscal', expect.objectContaining({ cnpj: '11222333000181', razao_social: 'MARIA DA SILVA', mei: true }))
        // outro CNPJ: o nome preenchido pelo sistema é trocado, e a Receita diz que não é MEI e está baixado
        await cnpj.setValue('11.444.777/0001-61')
        await flushPromises()
        await esperar(20)
        await flushPromises()
        expect(razao()).toBe('COOPERATIVA DO VALE LTDA')
        const avisos = w.findAll('[data-test="fiscal-cnpj-aviso"]').map((a) => a.text())
        expect(avisos).toHaveLength(2)
        expect(avisos[0]).toContain('não aparece como MEI')
        expect(avisos[1]).toContain('BAIXADA')
        // a pessoa corrige o nome: voltar ao primeiro CNPJ não apaga o que ela escreveu
        await w.find('[data-test="fiscal-razao"] input').setValue('Coop do Vale')
        await cnpj.setValue('11.222.333/0001-8')
        await cnpj.setValue('11.222.333/0001-81')
        await flushPromises()
        expect(razao()).toBe('Coop do Vale')
        expect(w.find('[data-test="fiscal-razao-receita"]').exists()).toBe(false)
        await esperar(750) // deixa o gravar-sozinho do CNPJ (700 ms) terminar dentro deste teste
    })

    it('consulta da Receita fora do ar ou CNPJ não encontrado: o campo fica para digitar', async () => {
        apiMock.get.mockImplementation(async (url: string) => url.includes('/consulta-cnpj/11222333000181') ? fail('indisponível', 503)
            : url.includes('/consulta-cnpj/') ? fail('não encontrado', 404) : ok(VAZIO))
        const w = await mountForm()
        await escolher(w, 'cnpj')
        await nextTick()
        const cnpj = w.find('[data-test="fiscal-cnpj"] input')
        await cnpj.setValue('11.222.333/0001-81')
        await flushPromises()
        expect((w.find('[data-test="fiscal-razao"] input').element as HTMLInputElement).value).toBe('')
        expect(w.find('[data-test="fiscal-cnpj-aviso"]').exists()).toBe(false)
        expect(w.find('[data-test="fiscal-cnpj-consultando"]').exists()).toBe(false)
        await cnpj.setValue('11.444.777/0001-61')
        await flushPromises()
        expect(w.find('[data-test="fiscal-cnpj-aviso"]').text()).toContain('Não encontramos este CNPJ')
        expect(apiMock.put).not.toHaveBeenCalled()
    })

    it('"Nenhum — só CPF": mostra o CPF dos Dados financeiros; sem CPF, manda preencher lá; no grupo o bloco não existe', async () => {
        apiMock.put.mockResolvedValue(ok({ ...VAZIO, respondido: true, perfil_fiscal_em: '2026-11-27T12:00:00Z' }))
        const montar = (attrs: string) => mount(defineComponent({
            components: { NMessageProvider, CadastroFiscalForm },
            data: () => ({ inicial: VAZIO }),
            template: `<n-message-provider><cadastro-fiscal-form endpoint="/auth/perfil/cadastro-fiscal" :inicial="inicial" ${attrs} /></n-message-provider>`,
        }), { global: { plugins: [naive], stubs: { RouterLink: { template: '<a><slot /></a>' } } } })

        const comCpf = montar('cpf="52998224725"')
        await flushPromises()
        expect(comCpf.find('[data-test="fiscal-cpf-info"]').exists()).toBe(false) // só depois de responder
        await escolher(comCpf, 'nenhum')
        await flushPromises()
        expect(comCpf.find('[data-test="fiscal-cpf-valor"]').text()).toBe('529.982.247-25')
        expect(comCpf.find('[data-test="fiscal-cpf-info"]').text()).toContain('Dados financeiros')
        await escolher(comCpf, 'mei')
        await nextTick()
        expect(comCpf.find('[data-test="fiscal-cpf-info"]').exists()).toBe(false)

        const semCpf = montar('cpf=""')
        await flushPromises()
        await escolher(semCpf, 'nenhum')
        await flushPromises()
        expect(semCpf.find('[data-test="fiscal-cpf-falta"]').text()).toContain('Preencha em Dados financeiros')

        const grupo = montar('')
        await flushPromises()
        await escolher(grupo, 'nenhum')
        await flushPromises()
        expect(grupo.find('[data-test="fiscal-cpf-info"]').exists()).toBe(false)
    })

    it('razão social não grava a cada pausa, só no Enter', async () => {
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

describe('ProdutoCard — produtora na vitrine do próprio grupo (2026-10-31)', () => {
    const PRODUTO = {
        id: 'p1', titulo: 'Alface', descricao: null, preco: 3, unidade: 'unidade', quantidade_disponivel: 2,
        vendedor: { id: 'u9', username_slug: 'maria', nome: 'Maria', avatar_url: null }, imagens: [],
        avaliacao_media: null, avaliacao_count: 0,
        grupo_vendedor: { id: 'g1', nome: 'Ateliê Teste', username_slug: 'atelieteste', logo_url: null },
        do_grupo: false,
        responsavel: { id: 'pe1', nome: 'Joana Artesã', sem_conta: false, usuario: { id: 'u2', username_slug: 'joanarte', nome: 'Joana Artesã', avatar_url: null } },
    }
    // Tema escuro como no App: o azul `info` do Naive é #70c0e8 (o mesmo do
    // botão Compartilhar e da variável --cor-link dos nomes de membro).
    const CardHost = defineComponent({
        components: { NMessageProvider, NConfigProvider, ProdutoCard },
        props: { p: { type: Object, required: true }, pagina: { type: String, default: null } },
        setup: () => ({ darkTheme }),
        template: '<n-config-provider :theme="darkTheme"><n-message-provider><produto-card :produto="p" :grupo-da-pagina="pagina" /></n-message-provider></n-config-provider>',
    })
    const azulInfo = (w: ReturnType<typeof mount>, sel: string) => {
        const st = w.find(sel).attributes('style') ?? ''
        return /color:\s*(#70c0e8|rgb\(112,\s*192,\s*232\))/i.test(st)
    }
    it('na vitrine do grupo a produtora clicável fica no azul do Compartilhar e o grupo fica branco', async () => {
        const w = mount(CardHost, { props: { p: PRODUTO, pagina: 'atelieteste' }, global: { plugins: [naive, createPinia()] } })
        await flushPromises()
        expect(azulInfo(w, '[data-test="produto-seller-nome"]')).toBe(true)
        expect(azulInfo(w, '.produto-grupo-nome')).toBe(false)
    })
    it('fora da vitrine do grupo é o grupo que fica azul; a produtora, branca', async () => {
        const w = mount(CardHost, { props: { p: PRODUTO }, global: { plugins: [naive, createPinia()] } })
        await flushPromises()
        expect(azulInfo(w, '[data-test="produto-seller-nome"]')).toBe(false)
        expect(azulInfo(w, '.produto-grupo-nome')).toBe(true)
    })
    // D80 (2026-11-01): produto de origem animal mostra o registro da inspeção
    // sanitária declarado; produto comum não mostra nada.
    it('origem animal: o card mostra o registro da inspeção sanitária; produto comum, não', async () => {
        const queijo = { ...PRODUTO, titulo: 'Queijo minas', origem_animal: true, registro_sanitario: 'SIM 123/2026 – Ibaiti/PR' }
        const w = mount(CardHost, { props: { p: queijo }, global: { plugins: [naive, createPinia()] } })
        await flushPromises()
        expect(w.find('[data-test="produto-inspecao"]').text()).toBe('Inspeção sanitária: SIM 123/2026 – Ibaiti/PR')
        const w2 = mount(CardHost, { props: { p: PRODUTO }, global: { plugins: [naive, createPinia()] } })
        await flushPromises()
        expect(w2.find('[data-test="produto-inspecao"]').exists()).toBe(false)
    })
    it('produtora sem perfil (sem slug) continua branca mesmo na vitrine do grupo', async () => {
        const semSlug = { ...PRODUTO, responsavel: { id: 'pe2', nome: 'Ana', sem_conta: true, usuario: null } }
        const w = mount(CardHost, { props: { p: semSlug, pagina: 'atelieteste' }, global: { plugins: [naive, createPinia()] } })
        await flushPromises()
        expect(w.find('[data-test="produto-seller-nome"]').text()).toBe('Ana')
        expect(azulInfo(w, '[data-test="produto-seller-nome"]')).toBe(false)
    })
})

describe('ProdutoCard — linha fiscal', () => {
    const PRODUTO = {
        id: 'p1', titulo: 'Alface', descricao: null, preco: 3, unidade: 'unidade', quantidade_disponivel: 2,
        vendedor: { id: 'u9', username_slug: 'maria', nome: 'Maria', avatar_url: null }, imagens: [],
        avaliacao_media: null, avaliacao_count: 0,
        vendedor_fiscal: { perfil_fiscal: 'nao_contribuinte', documento_exibicao: null, razao_social: null, municipio: 'Curitiba - PR' },
    }
    it('anúncio de grupo mostra a produtora responsável, não quem publicou; "do grupo" mostra o grupo (2026-10-26)', async () => {
        const base = { ...PRODUTO, grupo_vendedor: { id: 'g1', nome: 'Ateliê Teste', username_slug: 'atelieteste', logo_url: null } }
        const comProdutora = { ...base, do_grupo: false, responsavel: { id: 'pe1', nome: 'Joana Artesã', sem_conta: false, usuario: { id: 'u2', username_slug: 'joanarte', nome: 'Joana Artesã', avatar_url: null } } }
        const doGrupo = { ...base, do_grupo: true, responsavel: null }
        const CardHost = defineComponent({
            components: { NMessageProvider, ProdutoCard },
            props: { p: { type: Object, required: true } },
            template: '<n-message-provider><produto-card :produto="p" /></n-message-provider>',
        })
        const w1 = mount(CardHost, { props: { p: comProdutora }, global: { plugins: [naive, createPinia()] } })
        await flushPromises()
        expect(w1.find('[data-test="produto-seller-nome"]').text()).toBe('Joana Artesã')
        expect(w1.find('[data-test="produto-seller"]').classes()).toContain('is-link')
        // No Mercado a produtora fica branca (sem estilo inline); o azul é do grupo.
        expect(w1.find('[data-test="produto-seller-nome"]').attributes('style')).toBeUndefined()
        const w2 = mount(CardHost, { props: { p: doGrupo }, global: { plugins: [naive, createPinia()] } })
        await flushPromises()
        expect(w2.find('[data-test="produto-seller-nome"]').text()).toBe('Ateliê Teste')
        // Anúncio pessoal: quem publicou, como sempre.
        const w3 = mount(CardHost, { props: { p: PRODUTO }, global: { plugins: [naive, createPinia()] } })
        await flushPromises()
        expect(w3.find('[data-test="produto-seller-nome"]').text()).toBe('Maria')
    })

    it('só município (e CNPJ de empresa): sem CPF e sem rótulo de perfil fiscal (2026-10-31)', async () => {
        const CardHost = defineComponent({
            components: { NMessageProvider, ProdutoCard },
            template: '<n-message-provider><produto-card :produto="p" /></n-message-provider>',
            data: () => ({ p: PRODUTO }),
        })
        const w = mount(CardHost, { global: { plugins: [naive, createPinia()] } })
        await flushPromises()
        expect(w.find('.produto-seller-fiscal').text()).toBe('Curitiba - PR')
        expect(w.text()).not.toContain('CPF')
        expect(w.text()).not.toContain('nota fiscal')
    })
})
