import { describe, it, expect, beforeEach, vi } from 'vitest'
import { defineComponent, h } from 'vue'
import { mount, flushPromises } from '@vue/test-utils'
import naive, { NMessageProvider } from 'naive-ui'
import GrupoVendedorOnboarding from '../GrupoVendedorOnboarding.vue'

// "Vender pelo grupo" (2026-12-13): o formulário do grupo sem a venda aprovada,
// no desenho do "Quero vender na feirinha" — uma coluna, um botão.

const { apiMock, confirmarMock } = vi.hoisted(() => ({ apiMock: { get: vi.fn(), post: vi.fn(), put: vi.fn(), postForm: vi.fn() }, confirmarMock: vi.fn() }))
vi.mock('../../utils/imageCompression', () => ({ prepararArquivoParaEnvio: async (f: File) => f }))
vi.mock('../../utils/confirmarArquivo', () => ({ confirmarArquivo: confirmarMock }))
vi.mock('../../utils/api', () => ({ api: apiMock, getDeviceInfo: () => ({}) }))
vi.mock('../../utils/backButtonClose', () => ({ useBackButtonClose: () => undefined }))
vi.mock('vue-router', () => ({ useRouter: () => ({ push: vi.fn() }) }))

const ok = (body: unknown = {}, status = 200) => ({ ok: true, status, json: async () => body })
const recusa = (error: string) => ({ ok: false, status: 422, json: async () => ({ error }) })

const TUDO = { endereco_definido: true, entrega_configurada: true, despacho_sem_conta: false, pix_configurado: true, cadastro_fiscal_respondido: true, repasse_definido: true }
const status = (extra: Record<string, unknown> = {}) => ({
    grupo_id: 'g1', pode_solicitar: true, autorizado: false,
    requisitos_solicitante: { cpf_valido: true, identidade: 'aprovada', identidade_exigida: true, identidade_motivo: null },
    requisitos_grupo: TUDO, teste_fechado: { ativo: false, convidado: false, inscricao_aberta: true }, ultima: null,
    ...extra,
})
function servidor(st: unknown, me = { disponivel: false, conectada: false }) {
    apiMock.get.mockImplementation(async (url: string) => (url.startsWith('/auth/melhor-envio') ? ok(me) : ok(st)))
}
function montar() {
    const Host = defineComponent({ render: () => h(NMessageProvider, null, { default: () => h(GrupoVendedorOnboarding, { show: true, grupoId: 'g1', grupoNome: 'Ateliê' }) }) })
    return mount(Host, { attachTo: document.body, global: { plugins: [naive], stubs: { CadastroFiscalForm: true } } })
}
const q = (sel: string) => document.body.querySelector(sel) as HTMLElement | null
async function tocar(sel: string) { q(sel)!.click(); await flushPromises() }
async function digitar(sel: string, valor: string) {
    const el = (q(`${sel} input`) ?? q(sel)) as HTMLInputElement
    el.value = valor; el.dispatchEvent(new Event('input', { bubbles: true })); await flushPromises()
}

beforeEach(() => {
    Object.values(apiMock).forEach((m) => m.mockReset())
    document.body.innerHTML = ''
    apiMock.post.mockImplementation(async (url: string) => (url.endsWith('/enderecos/preview') ? ok({ logradouro: 'Rua A', bairro: 'Centro', localidade: 'Guarujá', uf: 'SP' }) : ok({}, 201)))
    apiMock.put.mockResolvedValue(ok({}))
})

describe('Vender pelo grupo — formulário', () => {
    it('grupo com tudo preenchido: um botão só, que manda o pedido e abre a confirmação', async () => {
        servidor(status())
        const w = montar(); await flushPromises()
        expect(document.body.textContent).toContain('Vender pelo grupo Ateliê')
        expect(q('[data-test="grupo-confirmar"]')!.textContent).toContain('Confirmar e pedir a venda pelo grupo')
        expect(document.body.querySelectorAll('[data-test="grupo-onboarding-form"] button')).toHaveLength(0)
        await tocar('[data-test="grupo-confirmar"]')
        expect(apiMock.put).not.toHaveBeenCalled()
        expect(apiMock.post).toHaveBeenCalledWith('/auth/grupos/g1/vendedor-autorizacao', { observacao: null })
        expect(q('[data-test="grupo-confirmado"]')!.textContent).toContain('Pedido enviado')
        await tocar('[data-test="grupo-confirmado-ok"]')
        const emitidos = w.findComponent(GrupoVendedorOnboarding).emitted('update:show')!
        expect(emitidos[emitidos.length - 1]).toEqual([false])
    })

    it('faltando dados do grupo: confirmar vazio mostra o que falta e não grava nem pede', async () => {
        servidor(status({ requisitos_grupo: { ...TUDO, endereco_definido: false, entrega_configurada: false, pix_configurado: false, repasse_definido: false } }))
        montar(); await flushPromises()
        await tocar('[data-test="grupo-confirmar"]')
        for (const c of ['endereco', 'pix', 'entrega', 'repasse']) expect(q(`[data-test="grupo-erro-${c}"]`)).not.toBeNull()
        expect(q('[data-test="grupo-erro-geral"]')).not.toBeNull()
        expect(apiMock.put).not.toHaveBeenCalled()
        expect(apiMock.post).not.toHaveBeenCalled()
    })

    it('o CEP preenche o endereço do grupo e confirmar grava pelos endpoints do grupo, depois pede', async () => {
        servidor(status({ requisitos_grupo: { ...TUDO, endereco_definido: false, entrega_configurada: false } }))
        montar(); await flushPromises()
        await digitar('[data-test="grupo-cep"]', '11432080')
        expect(apiMock.post).toHaveBeenCalledWith('/auth/grupos/g1/enderecos/preview', { cep: '11432080' })
        expect((q('[data-test="grupo-cidade"] input') as HTMLInputElement).value).toBe('Guarujá / SP')
        await tocar('[data-test="grupo-retirada"]')
        await tocar('[data-test="grupo-confirmar"]')
        expect(apiMock.post).toHaveBeenCalledWith('/auth/grupos/g1/enderecos', { cep: '11432080', complemento: undefined, publico: false })
        expect(apiMock.put).toHaveBeenCalledWith('/auth/grupos/g1', { retirada_local: true, entrega_local_valor: null })
        expect(apiMock.post).toHaveBeenCalledWith('/auth/grupos/g1/vendedor-autorizacao', { observacao: null })
    })

    it('quem pede sem identidade aprovada: grava os dados, não manda o pedido e explica', async () => {
        servidor(status({ requisitos_solicitante: { cpf_valido: true, identidade: 'pendente', identidade_exigida: true, identidade_motivo: null } }))
        montar(); await flushPromises()
        expect(q('[data-test="grupo-falta-identidade"]')!.textContent).toContain('em análise')
        await tocar('[data-test="grupo-confirmar"]')
        expect(apiMock.post).not.toHaveBeenCalledWith('/auth/grupos/g1/vendedor-autorizacao', expect.anything())
        expect(q('[data-test="grupo-erro-envio"]')!.textContent).toContain('Quem pede')
        expect(q('[data-test="grupo-confirmado"]')).toBeNull()
    })

    it('recusa do servidor ao pedir: mostra a mensagem dele e não abre a confirmação', async () => {
        servidor(status())
        apiMock.post.mockResolvedValue(recusa('O grupo já tem uma solicitação aguardando revisão'))
        montar(); await flushPromises()
        await tocar('[data-test="grupo-confirmar"]')
        expect(q('[data-test="grupo-erro-envio"]')!.textContent).toBe('O grupo já tem uma solicitação aguardando revisão')
        expect(q('[data-test="grupo-confirmado"]')).toBeNull()
    })
})

describe('Vender pelo grupo — estados', () => {
    it('pedido na fila e nada faltando: só o aviso, sem botão', async () => {
        servidor(status({ ultima: { status: 'pendente', rejection_reason: null } }))
        montar(); await flushPromises()
        expect(q('[data-test="grupo-pendente"]')).not.toBeNull()
        expect(q('[data-test="grupo-confirmar"]')).toBeNull()
    })

    it('grupo autorizado mas sem forma de entrega: pede só o que falta e o botão é "Confirmar"', async () => {
        servidor(status({ autorizado: true, ultima: { status: 'aprovada', rejection_reason: null }, requisitos_grupo: { ...TUDO, entrega_configurada: false } }))
        montar(); await flushPromises()
        expect(q('[data-test="grupo-autorizado"]')!.textContent).toContain('Falta completar')
        expect(q('[data-test="grupo-confirmar"]')!.textContent!.trim()).toBe('Confirmar')
        await tocar('[data-test="grupo-entrega-local"]')
        await tocar('[data-test="grupo-confirmar"]')
        expect(apiMock.put).toHaveBeenCalledWith('/auth/grupos/g1', { retirada_local: false, entrega_local_valor: 0 })
        expect(apiMock.post).not.toHaveBeenCalled()
        expect(q('[data-test="grupo-confirmado"]')!.textContent).toContain('Dados salvos')
    })

    it('quem não administra o grupo: explica e não mostra o formulário', async () => {
        servidor(status({ pode_solicitar: false, requisitos_solicitante: null }))
        montar(); await flushPromises()
        expect(q('[data-test="grupo-sem-permissao"]')).not.toBeNull()
        expect(q('[data-test="grupo-onboarding-form"]')).toBeNull()
    })

    it('teste fechado sem convite: inscrições fechadas, sem formulário', async () => {
        servidor(status({ teste_fechado: { ativo: true, convidado: false, inscricao_aberta: false } }))
        montar(); await flushPromises()
        expect(q('[data-test="grupo-inscricao-fechada"]')).not.toBeNull()
        expect(q('[data-test="grupo-onboarding-form"]')).toBeNull()
    })

    it('despacho marcado com a conta do grupo conectada: liga junto', async () => {
        servidor(status({ autorizado: true, requisitos_grupo: { ...TUDO, entrega_configurada: false } }), { disponivel: true, conectada: true })
        montar(); await flushPromises()
        await tocar('[data-test="grupo-despacho"]')
        expect(q('[data-test="grupo-despacho-aviso"]')!.textContent).toContain('já está conectada')
        await tocar('[data-test="grupo-confirmar"]')
        expect(apiMock.put).toHaveBeenCalledWith('/auth/grupos/g1', { retirada_local: false, entrega_local_valor: null, envio_correios: true })
    })
})

// D136 (2026-12-13): a moderação pediu um documento ao grupo.
describe('Vender pelo grupo — documento pedido pela moderação', () => {
    const AGUARDANDO = { id: 'aut-1', status: 'aguardando_documento', rejection_reason: null, documento_pedido: 'Contrato social', documento_pedido_mensagem: 'Precisamos ver quem responde.\nPode ser foto.' }
    const escolher = async () => {
        const input = q('[data-test="grupo-doc-pedido-arquivo"]') as HTMLInputElement
        Object.defineProperty(input, 'files', { value: [new File(['x'], 'contrato.jpg', { type: 'image/jpeg' })], configurable: true })
        input.dispatchEvent(new Event('change'))
        await flushPromises()
    }

    it('mostra o que foi pedido e a mensagem; não há botão de pedir de novo', async () => {
        servidor(status({ ultima: AGUARDANDO }))
        montar(); await flushPromises()
        const caixa = q('[data-test="grupo-doc-pedido"]')!
        expect(caixa.textContent).toContain('Contrato social')
        expect(q('[data-test="grupo-doc-pedido-mensagem"]')!.textContent).toContain('Precisamos ver quem responde.')
        expect(q('[data-test="grupo-confirmar"]')).toBeNull()
    })

    it('escolher o arquivo e confirmar: envia para o pedido do grupo e recarrega', async () => {
        servidor(status({ ultima: AGUARDANDO }))
        confirmarMock.mockResolvedValue(true)
        apiMock.postForm.mockResolvedValue(ok({ id: 'aut-1', status: 'pendente' }, 201))
        montar(); await flushPromises()
        const cargasAntes = apiMock.get.mock.calls.length
        await escolher()
        expect(apiMock.postForm).toHaveBeenCalledTimes(1)
        expect(apiMock.postForm.mock.calls[0]![0]).toBe('/auth/grupo-vendedor/autorizacao/aut-1/documento-pedido')
        expect(apiMock.get.mock.calls.length).toBeGreaterThan(cargasAntes)
    })

    it('desistir na prévia não envia nada', async () => {
        servidor(status({ ultima: AGUARDANDO }))
        confirmarMock.mockResolvedValue(false)
        montar(); await flushPromises()
        await escolher()
        expect(apiMock.postForm).not.toHaveBeenCalled()
    })

    it('quem não administra o grupo vê o pedido, sem o botão de enviar', async () => {
        servidor(status({ pode_solicitar: false, requisitos_solicitante: null, ultima: AGUARDANDO }))
        montar(); await flushPromises()
        expect(q('[data-test="grupo-doc-pedido"]')!.textContent).toContain('Quem administra o grupo envia')
        expect(q('[data-test="grupo-doc-pedido-enviar"]')).toBeNull()
    })
})
