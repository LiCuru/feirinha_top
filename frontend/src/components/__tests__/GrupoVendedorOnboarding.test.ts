import { describe, it, expect, beforeEach, vi } from 'vitest'
import { defineComponent, h } from 'vue'
import { mount, flushPromises } from '@vue/test-utils'
import naive, { NMessageProvider } from 'naive-ui'
import GrupoVendedorOnboarding from '../GrupoVendedorOnboarding.vue'

// "Vender pelo grupo" (2026-12-13): o formulário do grupo sem a venda aprovada,
// no desenho do "Quero vender na feirinha" — uma coluna, um botão.

const { apiMock, confirmarMock } = vi.hoisted(() => ({ apiMock: { get: vi.fn(), post: vi.fn(), put: vi.fn(), postForm: vi.fn() }, confirmarMock: vi.fn() }))
vi.mock('../../utils/imageCompression', () => ({ prepararArquivoParaEnvio: async (f: File) => f }))
vi.mock('../../utils/confirmarArquivo', () => ({ confirmarArquivo: confirmarMock, confirmarArquivos: async (fs: File[], o: unknown) => ((await confirmarMock(fs[0], o)) ? fs : null) }))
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
        expect(q('[data-test="grupo-confirmar"]')!.textContent).toContain('Enviar pedido')
        expect(document.body.querySelectorAll('[data-test="grupo-onboarding-form"] button')).toHaveLength(0)
        await tocar('[data-test="grupo-confirmar"]')
        expect(apiMock.put).not.toHaveBeenCalled()
        expect(apiMock.post).toHaveBeenCalledWith('/auth/grupos/g1/vendedor-autorizacao', { observacao: null })
        expect(q('[data-test="grupo-confirmado"]')!.textContent).toContain('Pedido enviado')
        await tocar('[data-test="grupo-confirmado-ok"]')
        const emitidos = w.findComponent(GrupoVendedorOnboarding).emitted('update:show')!
        expect(emitidos[emitidos.length - 1]).toEqual([false])
    })

    it('aceita uma observação sem exigir que ela continue aberta', async () => {
        servidor(status())
        montar(); await flushPromises()
        await tocar('.observacao summary')
        await digitar('.observacao textarea', '  Artesanato  ')
        await tocar('.observacao summary')
        await tocar('[data-test="grupo-confirmar"]')
        expect(apiMock.post).toHaveBeenCalledWith('/auth/grupos/g1/vendedor-autorizacao', { observacao: 'Artesanato' })
    })

    it('faltando dados do grupo: confirmar vazio mostra o que falta e não grava nem pede', async () => {
        servidor(status({ requisitos_grupo: { ...TUDO, endereco_definido: false, entrega_configurada: false, pix_configurado: false, repasse_definido: false } }))
        montar(); await flushPromises()
        await tocar('[data-test="grupo-confirmar"]')
        for (const c of ['endereco', 'pix', 'entrega', 'comissao', 'repasse']) expect(q(`[data-test="grupo-erro-${c}"]`)).not.toBeNull()
        expect(q('[data-test="grupo-erro-geral"]')).not.toBeNull()
        expect(apiMock.put).not.toHaveBeenCalled()
        expect(apiMock.post).not.toHaveBeenCalled()
    })

    it('abre só a primeira seção e leva à próxima pendência sem perder o preenchimento', async () => {
        servidor(status({ requisitos_grupo: { ...TUDO, entrega_configurada: false, pix_configurado: false } }))
        montar(); await flushPromises()
        const entrega = q('[data-test="grupo-retirada"]')!.closest('details')!
        const pix = q('[data-test="grupo-pix"]')!.closest('details')!
        expect(entrega.open).toBe(true)
        expect(pix.open).toBe(false)
        expect(q('textarea')!.closest('details')!.open).toBe(false)
        await tocar('[data-test="grupo-retirada"]')
        expect(entrega.classList.contains('pronta')).toBe(true)
        const focarPix = vi.spyOn(pix.querySelector('summary')!, 'focus')
        await tocar('[data-test="grupo-confirmar"]')
        expect(pix.open).toBe(true)
        expect(focarPix).toHaveBeenCalled()
        expect(q('[data-test="grupo-erro-entrega"]')).toBeNull()
        expect(apiMock.put).not.toHaveBeenCalled()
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

    // D144 (2026-12-16): o WhatsApp do grupo é exigido para o pedido sair.
    it('sem WhatsApp do grupo: o pedido não sai; com o número, grava no grupo e depois pede', async () => {
        servidor(status({ requisitos_grupo: { ...TUDO, whatsapp_cadastrado: false } }))
        montar(); await flushPromises()
        await tocar('[data-test="grupo-confirmar"]')
        expect(q('[data-test="grupo-erro-whatsapp"]')!.textContent).toContain('com DDD')
        expect(apiMock.post).not.toHaveBeenCalled()
        await digitar('[data-test="grupo-whatsapp"]', '13999990000')
        expect((q('[data-test="grupo-whatsapp"] input') as HTMLInputElement).value).toBe('(13) 99999-0000')
        await tocar('[data-test="grupo-confirmar"]')
        expect(apiMock.post.mock.calls.map((c) => c[0])).toEqual(['/auth/grupos/g1/whatsapp', '/auth/grupos/g1/vendedor-autorizacao'])
        expect(apiMock.post).toHaveBeenCalledWith('/auth/grupos/g1/whatsapp', { whatsapp_number: '(13) 99999-0000', publico: true })
    })

    // D143 (2026-12-15): nome, CPF e documento de quem pede são preenchidos no próprio formulário.
    it('documento de identidade já enviado (em análise): o pedido do grupo sai assim mesmo', async () => {
        servidor(status({ requisitos_solicitante: { nome_preenchido: true, cpf_valido: true, identidade: 'pendente', identidade_exigida: true, identidade_motivo: null } }))
        montar(); await flushPromises()
        expect(q('[data-test="grupo-nome"]')).toBeNull()
        expect(q('[data-test="grupo-cpf"]')).toBeNull()
        await tocar('[data-test="grupo-confirmar"]')
        expect(apiMock.post).toHaveBeenCalledWith('/auth/grupos/g1/vendedor-autorizacao', { observacao: null })
        expect(q('[data-test="grupo-confirmado"]')!.textContent).toContain('junto com o seu documento de identidade')
    })

    it('quem pede sem nome, CPF nem documento: os três aparecem no formulário e nada é gravado enquanto faltarem', async () => {
        servidor(status({ requisitos_solicitante: { nome_preenchido: false, cpf_valido: false, identidade: 'nenhum', identidade_exigida: true, identidade_motivo: null } }))
        montar(); await flushPromises()
        expect(q('[data-test="grupo-nome"]')).not.toBeNull()
        expect(q('[data-test="grupo-cpf"]')).not.toBeNull()
        expect(q('[data-test="ei-enviar"]')).not.toBeNull()
        expect(document.body.textContent).not.toContain('Configurações do seu perfil')
        await tocar('[data-test="grupo-confirmar"]')
        expect(q('[data-test="grupo-erro-nome"]')!.textContent).toBe('Informe o seu nome')
        expect(q('[data-test="grupo-erro-cpf"]')!.textContent).toBe('Informe o seu CPF')
        expect(q('[data-test="grupo-erro-identidade"]')!.textContent).toContain('Envie o seu documento de identidade')
        expect(apiMock.put).not.toHaveBeenCalled()
        expect(apiMock.post).not.toHaveBeenCalledWith('/auth/grupos/g1/vendedor-autorizacao', expect.anything())

        await digitar('[data-test="grupo-cpf"]', '111.111.111-11')
        await tocar('[data-test="grupo-confirmar"]')
        expect(q('[data-test="grupo-erro-cpf"]')!.textContent).toContain('CPF inválido')
    })

    it('preenche nome e CPF, envia a foto do documento e confirma: grava os dois, e o pedido vai junto', async () => {
        servidor(status({ requisitos_solicitante: { nome_preenchido: false, cpf_valido: false, identidade: 'nenhum', identidade_exigida: true, identidade_motivo: null } }))
        confirmarMock.mockResolvedValue(true)
        apiMock.postForm.mockResolvedValue(ok({ status: 'pendente', enviado_em: '2026-12-15T12:00:00Z', motivo: null, exigida: true }))
        montar(); await flushPromises()
        await digitar('[data-test="grupo-nome"]', 'Maria das Dores')
        await digitar('[data-test="grupo-cpf"]', '390.533.447-05')

        // A foto do documento sobe na hora em que é confirmada, sem apagar o que já foi digitado.
        const arquivo = q('[data-test="grupo-enviar-identidade"] input[type="file"]') as HTMLInputElement
        Object.defineProperty(arquivo, 'files', { value: [new File(['x'], 'rg.jpg', { type: 'image/jpeg' })], configurable: true })
        arquivo.dispatchEvent(new Event('change')); await flushPromises()
        expect(apiMock.postForm).toHaveBeenCalledWith('/auth/identidade/documento', expect.any(FormData))
        expect(q('[data-test="grupo-identidade-enviada"]')!.textContent).toContain('Documento de identidade enviado')
        expect((q('[data-test="grupo-nome"] input') as HTMLInputElement).value).toBe('Maria das Dores')

        // O servidor passa a devolver a conta completa depois de gravar.
        servidor(status({ requisitos_solicitante: { nome_preenchido: true, cpf_valido: true, identidade: 'pendente', identidade_exigida: true, identidade_motivo: null }, ultima: { id: 'a1', status: 'pendente', rejection_reason: null } }))
        await tocar('[data-test="grupo-confirmar"]')
        expect(apiMock.put).toHaveBeenCalledWith('/auth/profile/nome', { nome: 'Maria das Dores' })
        expect(apiMock.put).toHaveBeenCalledWith('/auth/profile/recebimento', { cpf: '390.533.447-05' })
        expect(apiMock.post).toHaveBeenCalledWith('/auth/grupos/g1/vendedor-autorizacao', { observacao: null })
        expect(q('[data-test="grupo-confirmado"]')!.textContent).toContain('Pedido enviado')
    })

    it('CPF recusado pelo servidor (já usado em outra conta): mostra o motivo no campo e o pedido não sai', async () => {
        servidor(status({ requisitos_solicitante: { nome_preenchido: true, cpf_valido: false, identidade: 'pendente', identidade_exigida: true, identidade_motivo: null } }))
        apiMock.put.mockResolvedValue(recusa('Este CPF já está em outra conta'))
        montar(); await flushPromises()
        await digitar('[data-test="grupo-cpf"]', '390.533.447-05')
        await tocar('[data-test="grupo-confirmar"]')
        expect(q('[data-test="grupo-erro-cpf"]')!.textContent).toBe('Este CPF já está em outra conta')
        expect(apiMock.post).not.toHaveBeenCalledWith('/auth/grupos/g1/vendedor-autorizacao', expect.anything())
        expect(q('[data-test="grupo-confirmado"]')).toBeNull()
        expect(q('[data-test="grupo-erro-envio"]')!.textContent).toContain('ainda não foi enviado à moderação')
    })

    it('pedido na fila e documento recusado depois: dá para enviar outro documento ali mesmo', async () => {
        servidor(status({
            requisitos_solicitante: { nome_preenchido: true, cpf_valido: true, identidade: 'rejeitada', identidade_exigida: true, identidade_motivo: 'foto cortada' },
            ultima: { id: 'a1', status: 'pendente', rejection_reason: null },
        }))
        montar(); await flushPromises()
        expect(q('[data-test="grupo-identidade-recusada"]')!.textContent).toContain('foto cortada')
        expect(q('[data-test="grupo-identidade-recusada"] [data-test="ei-enviar"]')).not.toBeNull()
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

// D145 (2026-12-16): só o que falta aparece, e conectar o Melhor Envio não perde o que foi digitado.
describe('Vender pelo grupo — só o que falta e o Melhor Envio dentro do formulário', () => {
    beforeEach(() => sessionStorage.clear())

    it('mostra só o campo que falta, com a frase pedida', async () => {
        servidor(status({ requisitos_grupo: { ...TUDO, pix_configurado: false } }))
        montar(); await flushPromises()
        expect(q('[data-test="grupo-intro"]')!.textContent).toContain('Preencha só o que falta.')
        const titulos = [...document.body.querySelectorAll('[data-test="grupo-onboarding-form"] .campo-titulo')].map((t) => t.textContent)
        expect(titulos).toEqual(['Chave Pix do grupo'])
        expect(q('[data-test="grupo-pix"]')!.closest('details')!.open).toBe(true)
    })

    it('conectar guarda o que foi digitado, sai para o Melhor Envio e reabre preenchido', async () => {
        const falta = status({ requisitos_grupo: { ...TUDO, whatsapp_cadastrado: false, pix_configurado: false, entrega_configurada: false, repasse_definido: false } })
        servidor(falta, { disponivel: true, conectada: false })
        const sair = vi.spyOn(window.location, 'assign').mockImplementation(() => undefined)
        apiMock.post.mockResolvedValue(ok({ url: 'https://melhorenvio.test/oauth' }))
        const w = montar(); await flushPromises()
        await digitar('[data-test="grupo-whatsapp"]', '13999990000')
        await digitar('[data-test="grupo-pix"]', 'chave-do-grupo')
        await tocar('[data-test="grupo-retirada"]')
        const form = w.findComponent(GrupoVendedorOnboarding).vm as any
        form.$.setupState.repasseCicloForm = 'mensal'; await flushPromises()
        form.$.setupState.repasseDiaForm = 10
        form.$.setupState.comissaoForm = 15
        await tocar('[data-test="grupo-despacho"]')
        await tocar('[data-test="grupo-conectar-melhor-envio"]')
        expect(apiMock.post).toHaveBeenCalledWith('/auth/melhor-envio/conectar', { grupo_id: 'g1' })
        expect(sair).toHaveBeenCalledWith('https://melhorenvio.test/oauth')
        w.unmount(); document.body.innerHTML = ''

        servidor(falta, { disponivel: true, conectada: true })
        const w2 = montar(); await flushPromises()
        expect((q('[data-test="grupo-whatsapp"] input') as HTMLInputElement).value).toBe('(13) 99999-0000')
        expect((q('[data-test="grupo-pix"] input') as HTMLInputElement).value).toBe('chave-do-grupo')
        expect(q('[data-test="grupo-despacho"]')!.closest('details')!.open).toBe(true)
        const s2 = (w2.findComponent(GrupoVendedorOnboarding).vm as any).$.setupState
        expect([s2.retiradaForm, s2.despachoForm, s2.repasseCicloForm, s2.repasseDiaForm, s2.comissaoForm]).toEqual([true, true, 'mensal', 10, 15])
        expect(q('[data-test="grupo-despacho-aviso"]')!.textContent).toContain('já está conectada')
        // Leva CPF e Pix: lido uma vez, apagado.
        expect(sessionStorage.length).toBe(0)
        sair.mockRestore()
    })

    it('D172: comissão e repasse vão juntos, num pedido só; comissão com "Sem repasse" pede o dia', async () => {
        servidor(status({ requisitos_grupo: { ...TUDO, repasse_definido: false } }))
        apiMock.put.mockResolvedValue(ok({}))
        const w = montar(); await flushPromises()
        const s = (w.findComponent(GrupoVendedorOnboarding).vm as any).$.setupState
        s.comissaoForm = 15; s.repasseCicloForm = 'nenhum'; await flushPromises()
        await s.confirmarTudo(); await flushPromises()
        expect(q('[data-test="grupo-erro-repasse"]')!.textContent).toContain('Marque o dia do repasse')
        expect(apiMock.put.mock.calls.some((c: any[]) => String(c[0]).endsWith('/comissao'))).toBe(false)
        s.repasseCicloForm = 'semanal'; await flushPromises(); s.repasseDiaForm = 5; await flushPromises()
        await s.confirmarTudo(); await flushPromises()
        expect(apiMock.put).toHaveBeenCalledWith('/auth/grupos/g1/comissao', { percentual_grupo: 15, repasse_ciclo: 'semanal', repasse_dia: 5 })
        w.unmount()
    })

    it('se o Melhor Envio não abrir, a pessoa fica no formulário com tudo no lugar', async () => {
        servidor(status({ requisitos_grupo: { ...TUDO, pix_configurado: false, entrega_configurada: false } }), { disponivel: true, conectada: false })
        apiMock.post.mockResolvedValue(recusa('indisponível'))
        montar(); await flushPromises()
        await digitar('[data-test="grupo-pix"]', 'chave-do-grupo')
        await tocar('[data-test="grupo-despacho"]')
        await tocar('[data-test="grupo-conectar-melhor-envio"]')
        expect((q('[data-test="grupo-pix"] input') as HTMLInputElement).value).toBe('chave-do-grupo')
        expect(sessionStorage.length).toBe(0)
    })
})

describe('Vender pelo grupo — estados', () => {
    it('pedido na fila e nada faltando: só o aviso do grupo, que fecha com Entendi', async () => {
        servidor(status({ ultima: { status: 'pendente', rejection_reason: null } }))
        const w = montar(); await flushPromises()
        expect(q('.n-card-header__main')?.textContent).toContain('Pedido em análise')
        expect(q('[data-test="grupo-pendente"]')?.textContent).toContain('Venda pelo grupo Ateliê')
        expect(q('[data-test="grupo-confirmar"]')).toBeNull()
        await tocar('[data-test="grupo-pendente-ok"]')
        expect(w.findComponent(GrupoVendedorOnboarding).emitted('update:show')).toEqual([[false]])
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

    it('teste fechado sem convite: agradece e oferece o WhatsApp da Lígia, sem formulário', async () => {
        servidor(status({ teste_fechado: { ativo: true, convidado: false, inscricao_aberta: false } }))
        montar(); await flushPromises()
        expect(q('.n-card-header__main')?.textContent).toContain('Gratidão pelo interesse!')
        expect(q('[data-test="grupo-inscricao-fechada"]')?.textContent).toContain('a venda está restrita a pessoas e grupos')
        expect(q('[data-test="whatsapp-venda-teste"]')?.getAttribute('href')).toBe('https://wa.me/5513991590770')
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

    it('documento enviado com dados do grupo ainda faltando: o formulário continua aberto, com o que foi digitado', async () => {
        const falta = { ...TUDO, pix_configurado: false, whatsapp_cadastrado: false }
        servidor(status({ ultima: AGUARDANDO, requisitos_grupo: falta }))
        confirmarMock.mockResolvedValue(true)
        apiMock.postForm.mockResolvedValue(ok({ id: 'aut-1', status: 'pendente' }, 201))
        const w = montar(); await flushPromises()
        await digitar('[data-test="grupo-pix"]', 'chave-do-grupo')
        servidor(status({ ultima: { id: 'aut-1', status: 'pendente', rejection_reason: null }, requisitos_grupo: falta }))
        await escolher()
        expect(q('[data-test="grupo-confirmado-falta"]')).not.toBeNull()
        await tocar('[data-test="grupo-confirmado-ok"]')
        expect(w.findComponent(GrupoVendedorOnboarding).emitted('update:show')).toBeUndefined()
        expect((q('[data-test="grupo-pix"] input') as HTMLInputElement).value).toBe('chave-do-grupo')
        expect(q('[data-test="grupo-whatsapp"]')).not.toBeNull()
        expect(q('[data-test="grupo-confirmar"]')).not.toBeNull()
    })

    it('documento enviado e nada faltando: "Entendi" fecha', async () => {
        servidor(status({ ultima: AGUARDANDO }))
        confirmarMock.mockResolvedValue(true)
        apiMock.postForm.mockResolvedValue(ok({ id: 'aut-1', status: 'pendente' }, 201))
        const w = montar(); await flushPromises()
        servidor(status({ ultima: { id: 'aut-1', status: 'pendente', rejection_reason: null } }))
        await escolher()
        await tocar('[data-test="grupo-confirmado-ok"]')
        expect(w.findComponent(GrupoVendedorOnboarding).emitted('update:show')).toEqual([[false]])
    })

    it('D146: frente e verso vão no mesmo envio', async () => {
        servidor(status({ ultima: AGUARDANDO }))
        confirmarMock.mockResolvedValue(true)
        apiMock.postForm.mockResolvedValue(ok({ id: 'aut-1', status: 'pendente' }, 201))
        montar(); await flushPromises()
        const input = q('[data-test="grupo-doc-pedido-arquivo"]') as HTMLInputElement
        expect(input.multiple).toBe(true)
        expect(input.accept).toBe('image/*,application/pdf')
        Object.defineProperty(input, 'files', { value: ['frente.jpg', 'verso.jpg'].map((n) => new File(['x'], n, { type: 'image/jpeg' })), configurable: true })
        input.dispatchEvent(new Event('change')); await flushPromises()
        expect(apiMock.postForm).toHaveBeenCalledTimes(1)
        const form = apiMock.postForm.mock.calls[0]![1] as FormData
        expect(form.getAll('file').map((f) => (f as File).name)).toEqual(['frente.jpg', 'verso.jpg'])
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
