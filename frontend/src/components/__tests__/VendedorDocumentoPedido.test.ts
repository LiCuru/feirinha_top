import { describe, it, expect, beforeEach, vi } from 'vitest'
import { defineComponent, h } from 'vue'
import { mount, flushPromises } from '@vue/test-utils'
import naive, { NMessageProvider } from 'naive-ui'
import PedirDocumentoVendedor from '../PedirDocumentoVendedor.vue'
import VendedorOnboarding from '../VendedorOnboarding.vue'

// D95 — faltou um documento na solicitação de vendedor: a moderação pede
// (qual documento + mensagem) e a pessoa responde com a foto no "Quero vender".

const { apiMock, confirmarMock } = vi.hoisted(() => ({
    apiMock: { get: vi.fn(), post: vi.fn(), put: vi.fn(), postForm: vi.fn() },
    confirmarMock: vi.fn(),
}))
vi.mock('../../utils/api', () => ({ api: apiMock, getDeviceInfo: () => ({}) }))
vi.mock('../../utils/imageCompression', () => ({ prepararArquivoParaEnvio: async (f: File) => f }))
vi.mock('../../utils/confirmarArquivo', () => ({ confirmarArquivo: confirmarMock, confirmarArquivos: async (fs: File[], o: unknown) => ((await confirmarMock(fs[0], o)) ? fs : null) }))
vi.mock('../../utils/backButtonClose', () => ({ useBackButtonClose: () => undefined }))
vi.mock('../../utils/persistState', () => ({ persistRef: () => undefined, clearPersisted: () => undefined }))
vi.mock('vue-router', () => ({ useRouter: () => ({ push: vi.fn() }), useRoute: () => ({ query: {} }) }))

const ok = (body: unknown = {}, status = 200) => ({ ok: true, status, json: async () => body })
function montar(comp: any, props: Record<string, unknown>) {
    const Host = defineComponent({ render: () => h(NMessageProvider, null, { default: () => h(comp, props) }) })
    return mount(Host, { attachTo: document.body, global: { plugins: [naive], stubs: { CadastroFiscalForm: true } } })
}
const noCorpo = (sel: string) => document.body.querySelector(sel) as HTMLElement | null

beforeEach(() => {
    Object.values(apiMock).forEach((m) => m.mockReset())
    confirmarMock.mockReset()
    document.body.innerHTML = ''
})

describe('PedirDocumentoVendedor — a moderação pede o documento que faltou', () => {
    it('só envia com o documento e a mensagem preenchidos; manda os dois e avisa a fila', async () => {
        apiMock.post.mockResolvedValue(ok({}))
        const w = montar(PedirDocumentoVendedor, { autorizacaoId: 'a-1' })
        expect(w.find('[data-test="pedir-doc-form"]').exists()).toBe(false)
        await w.find('[data-test="pedir-doc-abrir"]').trigger('click')
        expect(w.find('[data-test="pedir-doc-enviar"]').attributes('disabled')).toBeDefined()
        await w.find('[data-test="pedir-doc-documento"] input').setValue('  Foto do CPF ')
        expect(w.find('[data-test="pedir-doc-enviar"]').attributes('disabled')).toBeDefined()
        await w.find('[data-test="pedir-doc-mensagem"] textarea').setValue('O RG não mostra o CPF.')
        await w.find('[data-test="pedir-doc-enviar"]').trigger('click')
        await flushPromises()
        expect(apiMock.post).toHaveBeenCalledWith('/auth/vendedor/autorizacao/a-1/pedir-documento', { documento: 'Foto do CPF', mensagem: 'O RG não mostra o CPF.' })
        expect(w.findComponent(PedirDocumentoVendedor).emitted('pedido')).toHaveLength(1)
        // Enviado: o formulário fecha.
        expect(w.find('[data-test="pedir-doc-form"]').exists()).toBe(false)
    })

    it('com pedido já em aberto, o botão oferece pedir outro', () => {
        const w = montar(PedirDocumentoVendedor, { autorizacaoId: 'a-1', jaPedido: true })
        expect(w.find('[data-test="pedir-doc-abrir"]').text()).toBe('Pedir outro documento')
    })
})

const tier = (solicitacao: Record<string, unknown> | null) => ({
    anunciar: {
        liberado: false, aprovacao_exigida: true,
        requisitos: { cpf_valido: true, termos_assinados: true, whatsapp_cadastrado: true, aprovado_como_vendedor: false, cadastro_fiscal_respondido: true, endereco_definido: true, entrega_configurada: true },
        solicitacao,
    },
    receber: { liberado: true, pix_configurado: true },
})
const AGUARDANDO = {
    id: 's-1', status: 'aguardando_documento', submitted_at: '2026-11-18T12:00:00.000Z', rejection_reason: null,
    documento_pedido: 'Foto do CPF', documento_pedido_mensagem: 'O RG enviado não mostra o CPF.\nPode ser a CNH.', documento_pedido_em: '2026-11-18T13:00:00.000Z',
}

describe('VendedorOnboarding — a pessoa responde ao pedido', () => {
    it('mostra o documento pedido e a mensagem da moderação, no lugar do formulário de nova solicitação', async () => {
        apiMock.get.mockResolvedValue(ok(tier(AGUARDANDO)))
        montar(VendedorOnboarding, { show: true })
        await flushPromises()
        const caixa = noCorpo('[data-test="doc-pedido"]')!
        expect(noCorpo('.n-card-header__main')?.textContent).toContain('Documento solicitado')
        expect(caixa.textContent).toContain('Mensagem da moderação')
        expect(caixa.textContent).toContain('Foto do CPF')
        expect(noCorpo('[data-test="doc-pedido-mensagem"]')!.textContent).toBe('O RG enviado não mostra o CPF.\nPode ser a CNH.')
        // Não oferece abrir outra solicitação enquanto espera o documento.
        expect(document.body.textContent).not.toContain('Enviar para revisão')
        expect(noCorpo('[data-test="onboarding-form"]')).toBeNull()
        const input = noCorpo('[data-test="doc-pedido-arquivo"]') as HTMLInputElement
        expect(input.accept).toBe('image/*,application/pdf')
        expect(input.multiple).toBe(true)
    })

    it('quando faltam dados, o documento aparece antes do formulário e ambos continuam acessíveis', async () => {
        const dados = tier(AGUARDANDO)
        dados.receber.pix_configurado = false
        apiMock.get.mockResolvedValue(ok(dados))
        montar(VendedorOnboarding, { show: true })
        await flushPromises()
        const pedido = noCorpo('[data-test="doc-pedido"]')!
        const pix = noCorpo('[data-test="onboarding-pix"]')!
        expect(pedido.compareDocumentPosition(pix) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
        expect(noCorpo('[data-test="doc-pedido-enviar"]')).not.toBeNull()
        expect(noCorpo('[data-test="onboarding-confirmar"]')?.textContent?.trim()).toBe('Confirmar')
    })

    it('escolher a foto abre a prévia; cancelando nada sai, confirmando ela vai para a solicitação e o estado recarrega', async () => {
        apiMock.get.mockResolvedValue(ok(tier(AGUARDANDO)))
        apiMock.postForm.mockResolvedValue(ok({ id: 's-1', status: 'pendente' }, 201))
        montar(VendedorOnboarding, { show: true })
        await flushPromises()
        const input = noCorpo('[data-test="doc-pedido-arquivo"]') as HTMLInputElement
        const foto = new File(['x'], 'cpf.jpg', { type: 'image/jpeg' })
        Object.defineProperty(input, 'files', { value: [foto], configurable: true })

        confirmarMock.mockResolvedValueOnce(false)
        input.dispatchEvent(new Event('change'))
        await flushPromises()
        expect(confirmarMock).toHaveBeenCalledWith(foto, expect.objectContaining({ titulo: 'Enviar como "Foto do CPF"?' }))
        expect(apiMock.postForm).not.toHaveBeenCalled()

        confirmarMock.mockResolvedValueOnce(true)
        apiMock.get.mockResolvedValue(ok(tier({ ...AGUARDANDO, status: 'pendente', documento_pedido: null, documento_pedido_mensagem: null })))
        input.dispatchEvent(new Event('change'))
        await flushPromises()
        const [rota, form] = apiMock.postForm.mock.calls[0]!
        expect(rota).toBe('/auth/vendedor/autorizacao/s-1/documento-pedido')
        expect(((form as FormData).get('file') as File).name).toBe('cpf.jpg')
        // Recarregou: a caixa do pedido some; fica o aviso de pedido na fila
        // (no formulário, se ainda falta campo, ou na janela curta).
        expect(noCorpo('[data-test="doc-pedido"]')).toBeNull()
        expect(noCorpo('[data-test="onboarding-ja-pediu"]')?.textContent).toContain('Na fila da moderação')
    })

    it('solicitação comum na fila: nada de pedido de documento', async () => {
        apiMock.get.mockResolvedValue(ok(tier({ id: 's-2', status: 'pendente', submitted_at: '2026-11-18T12:00:00.000Z', rejection_reason: null })))
        montar(VendedorOnboarding, { show: true })
        await flushPromises()
        expect(noCorpo('[data-test="doc-pedido"]')).toBeNull()
    })
})
