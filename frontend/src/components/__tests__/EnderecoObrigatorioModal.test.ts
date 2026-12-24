import { describe, it, expect, beforeEach, vi } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import naive from 'naive-ui'

// Porta do carrinho: sem endereço (e/ou sem WhatsApp, desde 2026-10-11) o
// modal pede o que falta, mostra a prévia do CEP e só habilita o ÚNICO botão
// com tudo preenchido; ao salvar emite o que criou para o Mercado abrir o
// carrinho.

const apiMock = { post: vi.fn(), get: vi.fn(), put: vi.fn() }
vi.mock('../../utils/api', () => ({ api: apiMock, getDeviceInfo: () => ({}) }))

function resposta(ok: boolean, body: unknown, status = ok ? 200 : 400) {
    return Promise.resolve({ ok, status, json: () => Promise.resolve(body) })
}

async function montar(props: Record<string, unknown> = {}) {
    const { default: Modal } = await import('../EnderecoObrigatorioModal.vue')
    return mount(Modal, { props: { show: true, ...props }, global: { plugins: [naive] }, attachTo: document.body })
}

const corpo = () => document.body
const PREVIA = { logradouro: 'Praça da Sé', bairro: 'Sé', localidade: 'São Paulo', uf: 'SP' }
const ENDERECO_CRIADO = { endereco: { id: 'e1', cep: '01001000', logradouro: 'Praça da Sé', bairro: 'Sé', localidade: 'São Paulo', uf: 'SP' } }
const WHATSAPP_CRIADO = { message: 'ok', whatsapp: { id: 'w1', whatsapp_number: '43999990000', publico: false, added_at: '2026-10-11' } }

async function digitar(seletor: string, valor: string) {
    const input = corpo().querySelector<HTMLInputElement>(`${seletor} input`)!
    input.value = valor
    input.dispatchEvent(new Event('input'))
    await flushPromises()
    return input
}
const botao = () => corpo().querySelector<HTMLButtonElement>('[data-test="eo-adicionar"]')!

describe('EnderecoObrigatorioModal', () => {
    beforeEach(() => {
        apiMock.post.mockReset()
        apiMock.put.mockReset()
        document.body.innerHTML = ''
    })

    it('só endereço: texto, título e o botão no estilo do "Pagar com PIX", desativado sem prévia', async () => {
        await montar()
        await flushPromises()
        expect(corpo().textContent).toContain('Cadastro para compra')
        expect(corpo().textContent).toContain('Adicione seu endereço para poder receber delivery')
        expect(corpo().querySelector('[data-test="eo-whatsapp"]')).toBeNull()
        const btn = botao()
        expect(btn.textContent).toContain('Adicionar endereço')
        expect(btn.className).toContain('cta-pix')
        expect(btn.className).toContain('n-button--info-type')
        expect(btn.className).toContain('n-button--ghost')
        expect(btn.disabled).toBe(true)
        // Ancorado no topo da tela: com o teclado aberto (WebView do
        // Instagram não encolhe a página) os campos continuam visíveis.
        const card = corpo().querySelector<HTMLElement>('.eo-modal')!
        expect(card.style.alignSelf).toBe('flex-start')
    })

    it('CEP com 8 dígitos busca a prévia; salvar confirma por extenso, envia privado e emite o endereço criado', async () => {
        apiMock.post
            .mockImplementationOnce(() => resposta(true, PREVIA))
            .mockImplementationOnce(() => resposta(true, ENDERECO_CRIADO, 201))
        const w = await montar()
        await flushPromises()

        const cep = await digitar('[data-test="eo-cep"]', '01001000')
        expect(apiMock.post).toHaveBeenCalledWith('/auth/profile/enderecos/preview', { cep: '01001000' })
        expect(cep.value).toBe('01001-000')
        expect(corpo().querySelector('[data-test="eo-preview"]')?.textContent).toContain('Praça da Sé, Sé, São Paulo/SP')

        expect(botao().disabled).toBe(false)
        botao().click()
        await flushPromises()

        // O botão só abre a confirmação — nada gravado ainda.
        expect(apiMock.post).toHaveBeenCalledTimes(1)
        const dialogo = corpo().querySelector('.n-dialog')!
        expect(dialogo.textContent).toContain('Confirmar endereço?')
        expect(dialogo.textContent).toContain('Praça da Sé, Sé, São Paulo/SP')
        expect(dialogo.textContent).toContain('CEP 01001-000')
        const cadastrar = Array.from(dialogo.querySelectorAll<HTMLButtonElement>('button')).find((b) => b.textContent?.trim() === 'Cadastrar')!
        // Mesmo esquema do "Pagar com PIX": info ghost, fundo preto.
        expect(cadastrar.className).toContain('n-button--info-type')
        expect(cadastrar.className).toContain('n-button--ghost')
        expect(cadastrar.style.backgroundColor).toBe('rgb(24, 24, 28)')
        cadastrar.click()
        await flushPromises()

        expect(apiMock.post).toHaveBeenLastCalledWith('/auth/profile/enderecos', { cep: '01001000', complemento: undefined, publico: false })
        const emitido = w.emitted('adicionado')
        expect(emitido).toHaveLength(1)
        expect((emitido![0][0] as { id: string }).id).toBe('e1')
        expect(w.emitted('whatsapp-adicionado')).toBeUndefined()
    })

    it('"Cancelar" na confirmação não grava nada', async () => {
        apiMock.post.mockImplementationOnce(() => resposta(true, PREVIA))
        const w = await montar()
        await flushPromises()
        await digitar('[data-test="eo-cep"]', '01001000')
        botao().click()
        await flushPromises()
        const cancelar = Array.from(corpo().querySelectorAll<HTMLButtonElement>('.n-dialog button')).find((b) => b.textContent?.trim() === 'Cancelar')!
        cancelar.click()
        await flushPromises()
        expect(apiMock.post).toHaveBeenCalledTimes(1)
        expect(w.emitted('adicionado')).toBeUndefined()
    })

    it('CEP desconhecido mostra o erro inline e mantém o botão desativado', async () => {
        apiMock.post.mockImplementationOnce(() => resposta(false, { error: 'CEP não encontrado' }, 404))
        await montar()
        await flushPromises()
        await digitar('[data-test="eo-cep"]', '99999999')
        expect(corpo().querySelector('[data-test="eo-erro"]')?.textContent).toContain('CEP não encontrado')
        expect(botao().disabled).toBe(true)
    })

    // WhatsApp obrigatório (2026-10-11): a mesma porta pede o número quando a
    // pessoa ainda não tem um; com endereço já cadastrado, só essa parte aparece.
    it('só WhatsApp: pede o número, mascara, grava direto (sem confirmação), só dígitos e privado', async () => {
        apiMock.post.mockImplementationOnce(() => resposta(true, WHATSAPP_CRIADO, 201))
        const w = await montar({ precisaEndereco: false, precisaWhatsapp: true })
        await flushPromises()
        expect(corpo().textContent).toContain('Cadastro para compra')
        expect(corpo().textContent).toContain('Informe seu WhatsApp para o vendedor combinar a entrega com você')
        expect(corpo().querySelector('[data-test="eo-cep"]')).toBeNull()
        expect(botao().textContent).toContain('Adicionar WhatsApp')
        expect(botao().disabled).toBe(true)

        const input = await digitar('[data-test="eo-whatsapp"]', '43999990000')
        expect(input.value).toBe('(43) 99999-0000')
        expect(botao().disabled).toBe(false)
        botao().click()
        await flushPromises()

        expect(corpo().querySelector('.n-dialog')).toBeNull()
        expect(apiMock.post).toHaveBeenCalledWith('/auth/profile/whatsapp', { whatsapp_number: '43999990000', publico: false })
        const emitido = w.emitted('whatsapp-adicionado')
        expect(emitido).toHaveLength(1)
        expect((emitido![0][0] as { id: string }).id).toBe('w1')
    })

    it('WhatsApp e endereço: UM botão, que só liga com os dois preenchidos e grava os dois na ordem WhatsApp → endereço', async () => {
        apiMock.post
            .mockImplementationOnce(() => resposta(true, PREVIA))
            .mockImplementationOnce(() => resposta(true, WHATSAPP_CRIADO, 201))
            .mockImplementationOnce(() => resposta(true, ENDERECO_CRIADO, 201))
        const w = await montar({ precisaEndereco: true, precisaWhatsapp: true })
        await flushPromises()
        expect(corpo().textContent).toContain('WhatsApp e endereço')
        expect(corpo().querySelectorAll('[data-test="porta-do-carrinho"] button').length).toBe(1)
        expect(botao().textContent).toContain('Cadastrar WhatsApp e endereço')
        // Os campos vêm ANTES do botão e logo abaixo do texto: WhatsApp, CEP, complemento.
        const ordem = Array.from(corpo().querySelectorAll<HTMLInputElement>('[data-test="porta-do-carrinho"] input')).map((i) => i.placeholder)
        expect(ordem[0]).toContain('WhatsApp')
        expect(ordem[1]).toContain('CEP')
        expect(ordem[2]).toContain('Complemento')

        await digitar('[data-test="eo-whatsapp"]', '43999990000')
        expect(botao().disabled).toBe(true) // falta o CEP
        await digitar('[data-test="eo-cep"]', '01001000')
        expect(botao().disabled).toBe(false)
        botao().click()
        await flushPromises()

        const dialogo = corpo().querySelector('.n-dialog')!
        expect(dialogo.textContent).toContain('Confirmar cadastro?')
        expect(dialogo.textContent).toContain('WhatsApp (43) 99999-0000')
        expect(dialogo.textContent).toContain('Praça da Sé, Sé, São Paulo/SP')
        // Cada informação numa linha própria (2026-12-22), na ordem dos campos.
        const linhas = Array.from(dialogo.querySelectorAll('[data-test="eo-confirmar-linha"]')).map((l) => l.textContent?.trim())
        expect(linhas).toEqual(['WhatsApp (43) 99999-0000', 'Praça da Sé, Sé, São Paulo/SP', 'CEP 01001-000'])
        Array.from(dialogo.querySelectorAll<HTMLButtonElement>('button')).find((b) => b.textContent?.trim() === 'Cadastrar')!.click()
        await flushPromises()

        expect(apiMock.post.mock.calls[1]).toEqual(['/auth/profile/whatsapp', { whatsapp_number: '43999990000', publico: false }])
        expect(apiMock.post.mock.calls[2]).toEqual(['/auth/profile/enderecos', { cep: '01001000', complemento: undefined, publico: false }])
        expect(w.emitted('whatsapp-adicionado')).toHaveLength(1)
        expect(w.emitted('adicionado')).toHaveLength(1)
    })

    it('número curto mantém o botão desativado; erro do servidor no WhatsApp aparece inline e o endereço não é enviado', async () => {
        apiMock.post
            .mockImplementationOnce(() => resposta(true, PREVIA))
            .mockImplementationOnce(() => resposta(false, { error: 'Número de WhatsApp inválido' }, 400))
        const w = await montar({ precisaEndereco: true, precisaWhatsapp: true })
        await flushPromises()
        await digitar('[data-test="eo-whatsapp"]', '4399')
        await digitar('[data-test="eo-cep"]', '01001000')
        expect(botao().disabled).toBe(true)
        await digitar('[data-test="eo-whatsapp"]', '43999990000')
        expect(botao().disabled).toBe(false)
        botao().click()
        await flushPromises()
        Array.from(corpo().querySelectorAll<HTMLButtonElement>('.n-dialog button')).find((b) => b.textContent?.trim() === 'Cadastrar')!.click()
        await flushPromises()
        expect(corpo().querySelector('[data-test="eo-whatsapp-erro"]')?.textContent).toContain('Número de WhatsApp inválido')
        expect(apiMock.post).toHaveBeenCalledTimes(2)
        expect(w.emitted('adicionado')).toBeUndefined()
    })

    // CPF obrigatório (2026-11-22): a mesma porta pede o CPF de quem ainda
    // não informou; ele fica gravado no pedido para a nota de quem vende.
    it('só CPF: mascara, acusa dígito errado, só liga com CPF válido e grava só os dígitos', async () => {
        apiMock.put.mockImplementationOnce(() => resposta(true, { cpf: '52998224725' }))
        const w = await montar({ precisaEndereco: false, precisaCpf: true })
        await flushPromises()
        expect(corpo().textContent).toContain('Cadastro para compra')
        expect(corpo().textContent).not.toContain('quem vende usa para emitir a nota fiscal')
        expect(corpo().querySelector('[data-test="eo-cep"]')).toBeNull()
        expect(botao().textContent).toContain('Salvar CPF')
        expect(botao().disabled).toBe(true)

        await digitar('[data-test="eo-cpf"]', '52998224724')
        expect(corpo().querySelector('[data-test="eo-cpf-erro"]')?.textContent).toContain('CPF inválido')
        expect(botao().disabled).toBe(true)

        const input = await digitar('[data-test="eo-cpf"]', '52998224725')
        expect(input.value).toBe('529.982.247-25')
        expect(corpo().querySelector('[data-test="eo-cpf-erro"]')).toBeNull()
        expect(botao().disabled).toBe(false)
        botao().click()
        await flushPromises()

        expect(apiMock.put).toHaveBeenCalledWith('/auth/profile/recebimento', { cpf: '52998224725' })
        expect(w.emitted('cpf-adicionado')).toEqual([['52998224725']])
    })

    it('CPF recusado pelo servidor (já está em outra conta): mostra o motivo e não segue para o WhatsApp', async () => {
        apiMock.put.mockImplementationOnce(() => resposta(false, { error: 'CPF já cadastrado em outra conta' }))
        const w = await montar({ precisaEndereco: false, precisaWhatsapp: true, precisaCpf: true })
        await flushPromises()
        expect(corpo().textContent).toContain('CPF e WhatsApp')
        await digitar('[data-test="eo-cpf"]', '52998224725')
        expect(botao().disabled).toBe(true)
        await digitar('[data-test="eo-whatsapp"]', '43999990000')
        expect(botao().disabled).toBe(false)
        botao().click()
        await flushPromises()

        expect(corpo().querySelector('[data-test="eo-cpf-erro"]')?.textContent).toContain('CPF já cadastrado em outra conta')
        expect(apiMock.post).not.toHaveBeenCalled()
        expect(w.emitted('cpf-adicionado')).toBeUndefined()
        expect(w.emitted('whatsapp-adicionado')).toBeUndefined()
    })
    it('nome + CPF: o botão só liga com os dois; grava o nome primeiro, pela rota do perfil', async () => {
        apiMock.put.mockImplementation(() => resposta(true, {}))
        const w = await montar({ precisaEndereco: false, precisaCpf: true, precisaNome: true })
        await flushPromises()
        expect(corpo().textContent).toContain('Cadastro para compra')
        expect(corpo().querySelector('[data-test="eo-texto"]')).toBeNull()
        await digitar('[data-test="eo-cpf"]', '52998224725')
        expect(botao().disabled).toBe(true)
        await digitar('[data-test="eo-nome"]', ' M ')
        expect(botao().disabled).toBe(true)
        await digitar('[data-test="eo-nome"]', ' Maria da Feira ')
        expect(botao().disabled).toBe(false)
        botao().click()
        await flushPromises()

        expect(apiMock.put.mock.calls[0]).toEqual(['/auth/profile/nome', { nome: 'Maria da Feira' }])
        expect(apiMock.put.mock.calls[1]).toEqual(['/auth/profile/recebimento', { cpf: '52998224725' }])
        expect(w.emitted('nome-adicionado')).toEqual([['Maria da Feira']])
    })

    it('sem precisaNome o campo do nome não aparece', async () => {
        await montar({ precisaEndereco: false, precisaCpf: true })
        await flushPromises()
        expect(corpo().querySelector('[data-test="eo-nome"]')).toBeNull()
    })

    // Quem entra com Google já tem nome: na primeira compra o campo abre
    // preenchido, para conferir. Sem mudança, o nome não é regravado.
    it('nome que a conta já tem abre preenchido; conferido sem mudar, só o CPF é gravado', async () => {
        apiMock.put.mockImplementation(() => resposta(true, {}))
        const w = await montar({ precisaEndereco: false, precisaCpf: true, precisaNome: true, nomeAtual: 'Ligia Mello' })
        await flushPromises()
        expect(corpo().querySelector<HTMLInputElement>('[data-test="eo-nome"] input')!.value).toBe('Ligia Mello')
        await digitar('[data-test="eo-cpf"]', '52998224725')
        expect(botao().disabled).toBe(false)
        botao().click()
        await flushPromises()

        expect(apiMock.put.mock.calls).toEqual([['/auth/profile/recebimento', { cpf: '52998224725' }]])
        expect(w.emitted('nome-adicionado')).toEqual([['Ligia Mello']])
    })

    it('nome que a conta já tem, corrigido na porta, é gravado antes do CPF', async () => {
        apiMock.put.mockImplementation(() => resposta(true, {}))
        const w = await montar({ precisaEndereco: false, precisaCpf: true, precisaNome: true, nomeAtual: 'Ligia Mello' })
        await flushPromises()
        await digitar('[data-test="eo-nome"]', 'Ligia de Mello Souza')
        await digitar('[data-test="eo-cpf"]', '52998224725')
        botao().click()
        await flushPromises()

        expect(apiMock.put.mock.calls[0]).toEqual(['/auth/profile/nome', { nome: 'Ligia de Mello Souza' }])
        expect(apiMock.put.mock.calls[1]).toEqual(['/auth/profile/recebimento', { cpf: '52998224725' }])
        expect(w.emitted('nome-adicionado')).toEqual([['Ligia de Mello Souza']])
    })
})
