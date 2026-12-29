import { describe, it, expect, beforeEach, vi } from 'vitest'
import { defineComponent, h } from 'vue'
import { mount, flushPromises } from '@vue/test-utils'
import naive, { NMessageProvider } from 'naive-ui'
import VendedorOnboarding from '../VendedorOnboarding.vue'

// "Quero vender na feirinha" (2026-12-13): uma coluna só, o CEP preenche o
// endereço, a opção do Melhor Envio e UM botão que grava tudo de uma vez.

const { apiMock } = vi.hoisted(() => ({
    apiMock: { get: vi.fn(), post: vi.fn(), put: vi.fn(), postForm: vi.fn() },
}))
vi.mock('../../utils/api', () => ({ api: apiMock, getDeviceInfo: () => ({}) }))
vi.mock('../../utils/imageCompression', () => ({ prepararArquivoParaEnvio: async (f: File) => f }))
vi.mock('../../utils/confirmarArquivo', () => ({ confirmarArquivo: vi.fn() }))
vi.mock('../../utils/backButtonClose', () => ({ useBackButtonClose: () => undefined }))
vi.mock('../../utils/persistState', () => ({ persistRef: () => undefined, clearPersisted: () => undefined }))
vi.mock('vue-router', () => ({ useRouter: () => ({ push: vi.fn() }), useRoute: () => ({ query: {} }) }))

const ok = (body: unknown = {}, status = 200) => ({ ok: true, status, json: async () => body })
const recusa = (error: string, status = 422) => ({ ok: false, status, json: async () => ({ error }) })

type Req = Record<string, boolean>
const tier = (req: Req = {}, extra: { pix?: boolean; status?: string | null } = {}) => ({
    anunciar: {
        liberado: false,
        aprovacao_exigida: true,
        requisitos: {
            cpf_valido: false, termos_assinados: true, whatsapp_cadastrado: false, aprovado_como_vendedor: false,
            cadastro_fiscal_respondido: true, endereco_definido: false, entrega_configurada: false, ...req,
        },
        solicitacao: extra.status ? { id: 's-1', status: extra.status, submitted_at: '2026-12-13', rejection_reason: null } : null,
    },
    receber: { liberado: false, pix_configurado: extra.pix ?? false },
})

/** GET por endereço: o tier e a conta do Melhor Envio. */
function servidor(t: unknown, me: { disponivel: boolean; conectada: boolean } = { disponivel: false, conectada: false }) {
    apiMock.get.mockImplementation(async (url: string) => (url.startsWith('/auth/melhor-envio') ? ok(me) : ok(t)))
}
function montar() {
    const Host = defineComponent({ render: () => h(NMessageProvider, null, { default: () => h(VendedorOnboarding, { show: true }) }) })
    return mount(Host, { attachTo: document.body, global: { plugins: [naive], stubs: { CadastroFiscalForm: true } } })
}
const q = (sel: string) => document.body.querySelector(sel) as HTMLElement | null
const texto = () => document.body.textContent ?? ''
async function digitar(sel: string, valor: string) {
    const el = q(`${sel} input`) ?? q(sel)
    ;(el as HTMLInputElement).value = valor
    el!.dispatchEvent(new Event('input', { bubbles: true }))
    await flushPromises()
}
async function tocar(sel: string) { q(sel)!.click(); await flushPromises() }
beforeEach(() => {
    Object.values(apiMock).forEach((m) => m.mockReset())
    document.body.innerHTML = ''
    apiMock.post.mockImplementation(async (url: string) => (url.endsWith('/enderecos/preview')
        ? ok({ logradouro: 'Rua das Flores', bairro: 'Centro', localidade: 'Londrina', uf: 'PR' })
        : ok({})))
    apiMock.put.mockResolvedValue(ok({}))
})

describe('Quero vender — formulário único', () => {
    it('um botão grava tudo; não há "Salvar" em cada campo', async () => {
        servidor(tier())
        montar(); await flushPromises()
        expect(q('[data-test="onboarding-confirmar"]')!.textContent).toContain('Enviar pedido')
        expect(texto()).not.toContain('Salvar')
    })

    it('o CEP preenche rua, bairro e cidade', async () => {
        servidor(tier())
        montar(); await flushPromises()
        expect(q('[data-test="onboarding-rua"]')).toBeNull()
        await digitar('[data-test="onboarding-cep"]', '8601000')
        expect(apiMock.post).not.toHaveBeenCalled()
        await digitar('[data-test="onboarding-cep"]', '86010000')
        expect(apiMock.post).toHaveBeenCalledWith('/auth/profile/enderecos/preview', { cep: '86010000' })
        expect((q('[data-test="onboarding-cep"] input') as HTMLInputElement).value).toBe('86010-000')
        expect((q('[data-test="onboarding-rua"] input') as HTMLInputElement).value).toBe('Rua das Flores')
        expect((q('[data-test="onboarding-bairro"] input') as HTMLInputElement).value).toBe('Centro')
        expect((q('[data-test="onboarding-cidade"] input') as HTMLInputElement).value).toBe('Londrina / PR')
    })

    it('CEP que o servidor não acha: o erro fica embaixo do campo e nada é preenchido', async () => {
        servidor(tier())
        apiMock.post.mockImplementation(async () => recusa('CEP não encontrado', 404))
        montar(); await flushPromises()
        await digitar('[data-test="onboarding-cep"]', '00000000')
        expect(q('[data-test="erro-endereco"]')!.textContent).toBe('CEP não encontrado')
        expect(q('[data-test="onboarding-rua"]')).toBeNull()
    })

    it('confirmar com campos vazios: mostra o que falta e não grava nada', async () => {
        servidor(tier())
        montar(); await flushPromises()
        await tocar('[data-test="onboarding-confirmar"]')
        expect(q('[data-test="erro-cpf"]')!.textContent).toBe('Informe o CPF')
        expect(q('[data-test="erro-endereco"]')!.textContent).toContain('CEP')
        expect(q('[data-test="erro-whatsapp"]')).not.toBeNull()
        expect(q('[data-test="erro-pix"]')).not.toBeNull()
        expect(q('[data-test="erro-entrega"]')).not.toBeNull()
        expect(q('[data-test="erro-docs"]')).not.toBeNull()
        expect(q('[data-test="erro-geral"]')).not.toBeNull()
        expect(apiMock.put).not.toHaveBeenCalled()
        expect(apiMock.post).not.toHaveBeenCalled()
    })

    it('CPF com dígito errado é recusado aqui mesmo', async () => {
        servidor(tier())
        montar(); await flushPromises()
        await digitar('[data-test="onboarding-cpf"]', '111.111.111-11')
        await tocar('[data-test="onboarding-confirmar"]')
        expect(q('[data-test="erro-cpf"]')!.textContent).toContain('CPF inválido')
        expect(apiMock.put).not.toHaveBeenCalled()
    })

    it('o que já está cumprido não pede nada: só o que falta é gravado, e o botão vira "Confirmar"', async () => {
        // Já aprovada, falta só a forma de entrega.
        servidor(tier({ cpf_valido: true, endereco_definido: true, whatsapp_cadastrado: true, aprovado_como_vendedor: true }, { pix: true }))
        montar(); await flushPromises()
        expect(q('[data-test="onboarding-cpf"]')).toBeNull()
        expect(q('[data-test="onboarding-cep"]')).toBeNull()
        expect(q('[data-test="onboarding-confirmar"]')!.textContent!.trim()).toBe('Confirmar')
        await tocar('[data-test="onboarding-retirada"]')
        await tocar('[data-test="onboarding-confirmar"]')
        expect(apiMock.put).toHaveBeenCalledTimes(1)
        expect(apiMock.put).toHaveBeenCalledWith('/auth/profile/entrega', { retirada_local: true, entrega_local_valor: null })
        expect(apiMock.post).not.toHaveBeenCalled()
    })

    it('tudo cumprido e pedido na fila: a janela curta fecha com Entendi', async () => {
        servidor(tier({ cpf_valido: true, endereco_definido: true, whatsapp_cadastrado: true, entrega_configurada: true }, { pix: true, status: 'pendente' }))
        const w = montar(); await flushPromises()
        expect(q('[data-test="onboarding-confirmar"]')).toBeNull()
        expect(q('[data-test="onboarding-ja-pediu"]')).not.toBeNull()
        expect(texto()).toContain('Pedido em análise')
        expect(texto()).toContain('Na fila da moderação')
        await tocar('[data-test="onboarding-ja-pediu-ok"]')
        expect(w.findComponent(VendedorOnboarding).emitted('update:show')).toEqual([[false]])
    })

    it('pedido na fila com dados pendentes: dá para completar o formulário', async () => {
        servidor(tier({}, { status: 'pendente' }))
        montar(); await flushPromises()
        expect(texto()).toContain('Pedido em análise')
        expect(q('[data-test="onboarding-ja-pediu-ok"]')).toBeNull()
        expect(q('[data-test="onboarding-confirmar"]')?.textContent?.trim()).toBe('Confirmar')
    })

    it('recusa do servidor num campo: para ali, mostra embaixo do campo e não segue', async () => {
        servidor(tier({ endereco_definido: true, whatsapp_cadastrado: true, entrega_configurada: true, aprovado_como_vendedor: true }, { pix: true }))
        apiMock.put.mockResolvedValue(recusa('CPF já cadastrado em outra conta', 409))
        montar(); await flushPromises()
        await digitar('[data-test="onboarding-cpf"]', '529.982.247-25')
        await tocar('[data-test="onboarding-confirmar"]')
        expect(q('[data-test="erro-cpf"]')!.textContent).toBe('CPF já cadastrado em outra conta')
        expect(apiMock.put).toHaveBeenCalledTimes(1)
    })
})

describe('Quero vender — janela de confirmação', () => {
    const completo = { nome_preenchido: true, cpf_valido: true, endereco_definido: true, whatsapp_cadastrado: true }

    it('não aparece antes de confirmar nem quando falta campo', async () => {
        servidor(tier())
        const w = montar(); await flushPromises()
        expect(q('[data-test="onboarding-confirmado"]')).toBeNull()
        await tocar('[data-test="onboarding-confirmar"]')
        expect(q('[data-test="onboarding-confirmado"]')).toBeNull()
        w.unmount()
    })

    it('recusa do servidor: sem janela de confirmação', async () => {
        servidor(tier({ ...completo, aprovado_como_vendedor: true }, { pix: true }))
        apiMock.put.mockResolvedValue(recusa('Não foi possível'))
        montar(); await flushPromises()
        await tocar('[data-test="onboarding-retirada"]')
        await tocar('[data-test="onboarding-confirmar"]')
        expect(q('[data-test="onboarding-confirmado"]')).toBeNull()
    })

    it('só dados (já aprovada): "Dados salvos"; "Entendi" fecha a janela e o formulário', async () => {
        servidor(tier({ ...completo, aprovado_como_vendedor: true }, { pix: true }))
        const w = montar(); await flushPromises()
        await tocar('[data-test="onboarding-retirada"]')
        await tocar('[data-test="onboarding-confirmar"]')
        const janela = q('[data-test="onboarding-confirmado"]')!
        expect(janela.textContent).toContain('Dados salvos')
        expect(janela.textContent).not.toContain('moderação')
        await tocar('[data-test="onboarding-confirmado-ok"]')
        const emitidos = w.findComponent(VendedorOnboarding).emitted('update:show')!
        expect(emitidos[emitidos.length - 1]).toEqual([false])
    })

    it('despacho marcado sem conta conectada: a janela lembra de conectar o Melhor Envio', async () => {
        servidor(tier({ ...completo, aprovado_como_vendedor: true }, { pix: true }), { disponivel: true, conectada: false })
        montar(); await flushPromises()
        await tocar('[data-test="onboarding-retirada"]')
        await tocar('[data-test="onboarding-despacho"]')
        await tocar('[data-test="onboarding-confirmar"]')
        expect(q('[data-test="onboarding-confirmado-melhor-envio"]')).not.toBeNull()
    })
})

describe('Quero vender — nome obrigatório', () => {
    const resto = { cpf_valido: true, endereco_definido: true, whatsapp_cadastrado: true, entrega_configurada: true, aprovado_como_vendedor: true }

    it('sem nome: o campo aparece, confirmar vazio é recusado aqui e nada é gravado', async () => {
        servidor(tier({ ...resto, nome_preenchido: false }, { pix: true }))
        montar(); await flushPromises()
        expect(q('[data-test="onboarding-nome"]')).not.toBeNull()
        await tocar('[data-test="onboarding-confirmar"]')
        expect(q('[data-test="erro-nome"]')!.textContent).toBe('Informe o seu nome')
        expect(apiMock.put).not.toHaveBeenCalled()
    })

    it('com o nome digitado, confirmar grava pelo endpoint do perfil', async () => {
        servidor(tier({ ...resto, nome_preenchido: false }, { pix: true }))
        montar(); await flushPromises()
        await digitar('[data-test="onboarding-nome"]', '  Maria das Dores ')
        await tocar('[data-test="onboarding-confirmar"]')
        expect(apiMock.put).toHaveBeenCalledWith('/auth/profile/nome', { nome: 'Maria das Dores' })
    })

    it('nome já informado (ou servidor que não manda o campo): não pede', async () => {
        servidor(tier({ ...resto, nome_preenchido: true }, { pix: true }))
        montar(); await flushPromises()
        expect(q('[data-test="onboarding-nome"]')).toBeNull()
        document.body.innerHTML = ''
        servidor(tier(resto, { pix: true }))
        montar(); await flushPromises()
        expect(q('[data-test="onboarding-nome"]')).toBeNull()
    })
})

describe('Quero vender — despacho pelo Melhor Envio', () => {
    const quaseTudo = { cpf_valido: true, endereco_definido: true, whatsapp_cadastrado: true, aprovado_como_vendedor: true }

    it('sem a integração no servidor, a opção não aparece', async () => {
        servidor(tier(quaseTudo, { pix: true }), { disponivel: false, conectada: false })
        montar(); await flushPromises()
        expect(q('[data-test="onboarding-retirada"]')).not.toBeNull()
        expect(q('[data-test="onboarding-despacho"]')).toBeNull()
    })

    it('conta ainda não conectada: explica, não liga o despacho e não grava entrega vazia', async () => {
        servidor(tier(quaseTudo, { pix: true }), { disponivel: true, conectada: false })
        montar(); await flushPromises()
        await tocar('[data-test="onboarding-despacho"]')
        // D159: o formulário oferece conectar dali mesmo, em vez de mandar às Configurações.
        expect(q('[data-test="onboarding-despacho-aviso"]')!.textContent).not.toContain('Configurações')
        expect(q('[data-test="onboarding-conectar-melhor-envio"]')).not.toBeNull()
        await tocar('[data-test="onboarding-confirmar"]')
        expect(q('[data-test="erro-entrega"]')).toBeNull()
        expect(apiMock.put).not.toHaveBeenCalled()
    })

    // D159 (2026-12-20): o mesmo desenho do formulário do grupo (D145).
    it('conectar guarda o que foi digitado, sai para o Melhor Envio e reabre preenchido', async () => {
        const falta = tier({ ...quaseTudo, whatsapp_cadastrado: false }, { pix: true })
        servidor(falta, { disponivel: true, conectada: false })
        const sair = vi.spyOn(window.location, 'assign').mockImplementation(() => undefined)
        apiMock.post.mockResolvedValue(ok({ url: 'https://melhorenvio.test/oauth' }))
        const w = montar(); await flushPromises()
        await digitar('[data-test="onboarding-whatsapp"]', '13999990000')
        await tocar('[data-test="onboarding-retirada"]')
        await tocar('[data-test="onboarding-despacho"]')
        await tocar('[data-test="onboarding-conectar-melhor-envio"]')
        expect(apiMock.post).toHaveBeenCalledWith('/auth/melhor-envio/conectar', {})
        expect(sair).toHaveBeenCalledWith('https://melhorenvio.test/oauth')
        // A tela para onde voltar fica guardada junto do rascunho.
        expect(sessionStorage.getItem('pessoa:vender:volta')).toBe(window.location.pathname + window.location.search)
        w.unmount(); document.body.innerHTML = ''

        servidor(falta, { disponivel: true, conectada: true })
        const w2 = montar(); await flushPromises()
        expect((q('[data-test="onboarding-whatsapp"] input') as HTMLInputElement).value).toBe('13999990000')
        const s2 = (w2.findComponent(VendedorOnboarding).vm as any).$.setupState
        expect([s2.entregaRetiradaForm, s2.despachoForm]).toEqual([true, true])
        expect(q('[data-test="onboarding-despacho-aviso"]')!.textContent).toContain('já está conectada')
        // Leva CPF e Pix: lido uma vez, apagado.
        expect(sessionStorage.getItem('pessoa:vender:rascunho')).toBeNull()
        expect(sessionStorage.getItem('pessoa:vender:volta')).toBeNull()
        sair.mockRestore()
    })

    it('se o Melhor Envio não abrir, a pessoa fica no formulário e nada é guardado', async () => {
        servidor(tier(quaseTudo, { pix: true }), { disponivel: true, conectada: false })
        apiMock.post.mockResolvedValue(recusa('indisponível'))
        montar(); await flushPromises()
        await tocar('[data-test="onboarding-despacho"]')
        await tocar('[data-test="onboarding-conectar-melhor-envio"]')
        expect(q('[data-test="onboarding-conectar-melhor-envio"]')).not.toBeNull()
        expect(sessionStorage.getItem('pessoa:vender:rascunho')).toBeNull()
    })

    it('despacho ligado no perfil sem conta conectada: o formulário orienta a conectar ou escolher outra forma de entrega', async () => {
        servidor(tier({ ...quaseTudo, despacho_sem_conta: true }, { pix: true }), { disponivel: true, conectada: false })
        montar(); await flushPromises()
        expect(q('[data-test="onboarding-despacho-sem-conta"]')!.textContent).toContain('não está conectada')
        expect(texto()).not.toContain('Escolha pelo menos uma forma de entrega')
    })

    it('conta conectada: confirmar liga o despacho junto', async () => {
        servidor(tier(quaseTudo, { pix: true }), { disponivel: true, conectada: true })
        montar(); await flushPromises()
        await tocar('[data-test="onboarding-despacho"]')
        expect(q('[data-test="onboarding-despacho-aviso"]')!.textContent).toContain('já está conectada')
        await tocar('[data-test="onboarding-confirmar"]')
        expect(apiMock.put).toHaveBeenCalledWith('/auth/profile/entrega', { retirada_local: false, entrega_local_valor: null, envio_correios: true })
    })
})

describe('Quero vender — partes que abrem e fecham (2026-12-27)', () => {
    const secao = (sel: string) => q(sel)!.closest('details') as HTMLDetailsElement
    const pronto = { nome_preenchido: true, cpf_valido: true, endereco_definido: true, whatsapp_cadastrado: true, entrega_configurada: true }

    it('abre na primeira parte com pendência; as outras ficam recolhidas, mas montadas', async () => {
        servidor(tier())
        montar(); await flushPromises()
        expect(secao('[data-test="onboarding-cpf"]').open).toBe(true)
        expect(secao('[data-test="onboarding-cep"]').open).toBe(false)
        expect(secao('[data-test="onboarding-pix"]').open).toBe(false)
    })

    it('enviar com um erro só: abre a parte dele e diz que o pedido não foi enviado', async () => {
        servidor(tier({ ...pronto, entrega_configurada: false, aprovado_como_vendedor: false }, { pix: true }))
        const w = montar(); await flushPromises()
        const s = (w.findComponent(VendedorOnboarding).vm as any).$.setupState
        s.docs = [{ imagem_id: 'i-1', descricao: 'rg.jpg', preview: '' }]
        await flushPromises()
        expect(secao('[data-test="onboarding-retirada"]').open).toBe(false)
        await tocar('[data-test="onboarding-confirmar"]')
        expect(secao('[data-test="onboarding-retirada"]').open).toBe(true)
        expect(q('[data-test="erro-envio"]')!.textContent).toContain('ainda não foi enviado')
        await tocar('[data-test="onboarding-retirada"]')
        expect(q('[data-test="erro-entrega"]')).toBeNull()
    })

    it('anexa um PDF: vai para a rota privada, mostra o nome e segue no pedido', async () => {
        servidor(tier(pronto, { pix: true }))
        apiMock.postForm.mockResolvedValue(ok({ imagem: { id: 'i-pdf' } }, 201))
        montar(); await flushPromises()
        const input = q('[data-test="onboarding-doc-arquivo"]') as HTMLInputElement
        expect(input.accept).toContain('application/pdf')
        Object.defineProperty(input, 'files', { value: [new File(['%PDF-1.4'], 'cnh.pdf', { type: 'application/pdf' })] })
        input.dispatchEvent(new Event('change'))
        await flushPromises()
        expect(apiMock.postForm.mock.calls[0]![0]).toBe('/auth/vendedor/autorizacao/documento')
        expect(q('[data-test="doc-previa-sem"]')!.textContent).toContain('cnh.pdf')
        await tocar('[data-test="onboarding-confirmar"]')
        expect(apiMock.post).toHaveBeenCalledWith('/auth/vendedor/autorizacao', { documentos: [{ imagem_id: 'i-pdf', descricao: 'cnh.pdf' }], observacao: null })
    })
})
