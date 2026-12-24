import { describe, it, expect, beforeEach, vi } from 'vitest'
import { defineComponent, h } from 'vue'
import { mount, flushPromises } from '@vue/test-utils'
import naive, { NMessageProvider } from 'naive-ui'
import VendedorOnboarding from '../VendedorOnboarding.vue'
import ConvitesTeste from '../ConvitesTeste.vue'

// Teste fechado (D100): com MODO_TESTE_FECHADO ligado no servidor, o "Quero
// vender" troca o formulário pelo aviso para quem não foi convidado, e a
// moderação mantém a lista de convidados na aba Convites.

const { apiMock } = vi.hoisted(() => ({
    apiMock: { get: vi.fn(), post: vi.fn(), put: vi.fn(), postForm: vi.fn(), delete: vi.fn() },
}))
vi.mock('../../utils/api', () => ({ api: apiMock, getDeviceInfo: () => ({}) }))
vi.mock('../../utils/imageCompression', () => ({ prepararArquivoParaEnvio: async (f: File) => f }))
vi.mock('../../utils/backButtonClose', () => ({ useBackButtonClose: () => undefined }))
vi.mock('../../utils/persistState', () => ({ persistRef: () => undefined, clearPersisted: () => undefined }))
vi.mock('vue-router', () => ({ useRouter: () => ({ push: vi.fn() }), useRoute: () => ({ query: {} }) }))

const ok = (body: unknown = {}, status = 200) => ({ ok: true, status, json: async () => body })
const erro = (body: unknown, status = 400) => ({ ok: false, status, json: async () => body })
function montar(comp: any, props: Record<string, unknown> = {}) {
    const Host = defineComponent({ render: () => h(NMessageProvider, null, { default: () => h(comp, props) }) })
    return mount(Host, { attachTo: document.body, global: { plugins: [naive], stubs: { CadastroFiscalForm: true } } })
}
const noCorpo = (sel: string) => document.body.querySelector(sel) as HTMLElement | null

const tier = (teste_fechado: Record<string, boolean> | undefined, extra: { aprovado?: boolean; solicitacao?: Record<string, unknown> | null } = {}) => ({
    anunciar: {
        liberado: false, aprovacao_exigida: true, teste_fechado,
        requisitos: { cpf_valido: false, termos_assinados: true, whatsapp_cadastrado: true, aprovado_como_vendedor: extra.aprovado ?? false, cadastro_fiscal_respondido: true, endereco_definido: true, entrega_configurada: true },
        solicitacao: extra.solicitacao ?? null,
    },
    receber: { liberado: true, pix_configurado: true },
    categorias: { sementes_crioulas: false },
})

beforeEach(() => {
    Object.values(apiMock).forEach((m) => m.mockReset())
    document.body.innerHTML = ''
})

describe('VendedorOnboarding — teste fechado', () => {
    it('quem não foi convidado lê o aviso e não vê o formulário', async () => {
        apiMock.get.mockResolvedValue(ok(tier({ ativo: true, convidado: false, inscricao_aberta: false })))
        montar(VendedorOnboarding, { show: true })
        await flushPromises()
        expect(noCorpo('.n-card-header__main')?.textContent).toContain('Gratidão pelo interesse!')
        const aviso = noCorpo('[data-test="inscricao-fechada"]')
        expect(aviso?.textContent).toContain('Estamos em fase de teste.')
        expect(aviso?.querySelector('svg[aria-label="Robozinho pixelado"]')?.getAttribute('shape-rendering')).toBe('crispEdges')
        expect(aviso?.textContent).toContain('pessoas e grupos convidados')
        expect(aviso?.textContent).toContain('ainda não há cobrança pelo uso da Feirinha Top. Mas haverá futuramente.')
        expect(aviso?.textContent).toContain('Meu nome é Lígia')
        const contato = aviso?.querySelector('a[data-test="whatsapp-venda-teste"]')
        expect(contato?.getAttribute('href')).toBe('https://wa.me/5513991590770')
        expect(contato?.textContent).toContain('(13) 99159-0770')
        expect(contato?.getAttribute('target')).toBe('_blank')
        expect(contato?.getAttribute('rel')).toContain('noopener')
        expect(noCorpo('[data-test="onboarding-form"]')).toBeNull()
    })

    it('convidada vê o formulário normal', async () => {
        apiMock.get.mockResolvedValue(ok(tier({ ativo: true, convidado: true, inscricao_aberta: true })))
        montar(VendedorOnboarding, { show: true })
        await flushPromises()
        expect(noCorpo('[data-test="inscricao-fechada"]')).toBeNull()
        expect(noCorpo('[data-test="whatsapp-venda-teste"]')).toBeNull()
        expect(noCorpo('.n-card-header__main')?.textContent).toContain('Quero vender na feirinha')
        expect(noCorpo('[data-test="onboarding-form"]')).not.toBeNull()
    })

    it('modo desligado (ou servidor antigo, sem o campo): formulário normal', async () => {
        apiMock.get.mockResolvedValue(ok(tier(undefined)))
        montar(VendedorOnboarding, { show: true })
        await flushPromises()
        expect(noCorpo('[data-test="inscricao-fechada"]')).toBeNull()
        expect(noCorpo('[data-test="onboarding-form"]')).not.toBeNull()
    })

    it('pedido já em análise não some por falta de convite', async () => {
        apiMock.get.mockResolvedValue(ok(tier({ ativo: true, convidado: false, inscricao_aberta: false }, {
            solicitacao: { id: 's-1', status: 'pendente', submitted_at: '2026-11-25T12:00:00.000Z', rejection_reason: null },
        })))
        montar(VendedorOnboarding, { show: true })
        await flushPromises()
        expect(noCorpo('[data-test="inscricao-fechada"]')).toBeNull()
    })
})

describe('ConvitesTeste — a moderação mantém a lista', () => {
    const LISTA = {
        ativo: true,
        convites: [
            { id: 'c-1', tipo: 'pessoa', email: 'ana@exemplo.com', tem_conta: false, pessoa_nome: null, grupo: null, convidado_por_nome: 'Mod', created_at: '2026-11-25T12:00:00.000Z' },
            { id: 'c-2', tipo: 'grupo', email: null, tem_conta: null, pessoa_nome: null, grupo: { id: 'g-1', nome: 'Feira da Praça', username_slug: 'feira-da-praca' }, convidado_por_nome: null, created_at: '2026-11-25T12:00:00.000Z' },
        ],
    }

    it('mostra o estado do modo e os convidados', async () => {
        apiMock.get.mockResolvedValue(ok(LISTA))
        const w = montar(ConvitesTeste)
        await flushPromises()
        expect(w.find('[data-test="convites-modo-ligado"]').exists()).toBe(true)
        const itens = w.findAll('[data-test="convite-item"]')
        expect(itens).toHaveLength(2)
        expect(itens[0].text()).toContain('ana@exemplo.com')
        expect(itens[0].text()).toContain('ainda não criou a conta')
        expect(itens[1].text()).toContain('/g/feira-da-praca')
    })

    it('avisa quando o modo está desligado no servidor', async () => {
        apiMock.get.mockResolvedValue(ok({ ativo: false, convites: [] }))
        const w = montar(ConvitesTeste)
        await flushPromises()
        expect(w.find('[data-test="convites-modo-desligado"]').exists()).toBe(true)
    })

    it('convida pessoa por e-mail e grupo pelo endereço; erro do servidor não limpa o campo', async () => {
        apiMock.get.mockResolvedValue(ok({ ativo: true, convites: [] }))
        apiMock.post.mockResolvedValue(ok({ id: 'c-9' }, 201))
        const w = montar(ConvitesTeste)
        await flushPromises()
        expect(w.find('[data-test="convite-pessoa-salvar"]').attributes('disabled')).toBeDefined()
        await w.find('[data-test="convite-email"] input').setValue(' ana@exemplo.com ')
        await w.find('[data-test="convite-pessoa-salvar"]').trigger('click')
        await flushPromises()
        expect(apiMock.post).toHaveBeenCalledWith('/auth/moderacao/teste-fechado/convites', { tipo: 'pessoa', email: 'ana@exemplo.com' })
        expect((w.find('[data-test="convite-email"] input').element as HTMLInputElement).value).toBe('')

        apiMock.post.mockResolvedValue(erro({ error: 'Grupo não encontrado' }, 404))
        await w.find('[data-test="convite-grupo"] input').setValue('nao-existe')
        await w.find('[data-test="convite-grupo-salvar"]').trigger('click')
        await flushPromises()
        expect(apiMock.post).toHaveBeenLastCalledWith('/auth/moderacao/teste-fechado/convites', { tipo: 'grupo', grupo: 'nao-existe' })
        expect((w.find('[data-test="convite-grupo"] input').element as HTMLInputElement).value).toBe('nao-existe')
    })
})
