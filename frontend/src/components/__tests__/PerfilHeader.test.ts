import { describe, it, expect, beforeEach } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import naive from 'naive-ui'
import PerfilHeader from '../PerfilHeader.vue'

// Remover um contato do perfil (WhatsApp, rede social, endereço) sempre passa
// por um modal de confirmação: o X sozinho não emite nada; "Remover" emite;
// "Cancelar" descarta.

function montar() {
    return mount(PerfilHeader, {
        props: {
            nome: 'Maria', slug: 'maria', bio: '', editavel: true, comContatos: true,
            whatsapps: [{ id: 'w1', numero: '11999998888', publico: false }],
            redesSociais: [{ id: 's1', perfil: 'instagram.com/maria', publico: false }],
            enderecos: [{ id: 'e1', texto: 'Praça da Sé, Sé, São Paulo/SP', publico: false, principal: false }],
        },
        global: { plugins: [naive] },
        attachTo: document.body,
    })
}

const dialogo = () => document.body.querySelector('.n-dialog')
function botaoDoDialogo(texto: string): HTMLButtonElement {
    const b = Array.from(document.body.querySelectorAll<HTMLButtonElement>('.n-dialog button')).find((x) => x.textContent?.trim() === texto)
    if (!b) throw new Error(`botão "${texto}" não encontrado`)
    return b
}

describe('PerfilHeader — endereço e remoção de contatos', () => {
    beforeEach(() => { document.body.innerHTML = '' })

    it('mantém a escolha de exibir um contato ao publicar o perfil', async () => {
        const w = montar()
        await w.setProps({ perfilPublico: false, whatsapps: [{ id: 'w1', numero: '11999998888', publico: true }] })
        const chave = w.get('[data-test="ph-publico-whatsapp"]')
        expect(chave.attributes('aria-checked')).toBe('true')
        expect(chave.element.closest('a')).toBeNull()
        expect(w.get('.ph-publico').text()).toBe('Ao publicar')
        await w.setProps({ perfilPublico: true })
        expect(w.get('.ph-publico').text()).toBe('Público')
        w.unmount()
    })

    it('consulta os oito dígitos sem sair do campo e descarta a resposta de um CEP anterior', async () => {
        const w = montar()
        let terminar!: (texto: string) => void
        await w.setProps({ buscarCep: cep => cep === '01001000'
            ? new Promise<string>(resolve => { terminar = resolve })
            : Promise.resolve('Endereço atual') })
        await w.findAll('.ph-add-btn').find(b => b.text().includes('Endereço'))!.trigger('click')
        await flushPromises()
        const campo = document.querySelector<HTMLInputElement>('input[autocomplete="postal-code"]')!
        const digitar = async (valor: string) => {
            campo.value = valor
            campo.dispatchEvent(new Event('input', { bubbles: true }))
            await flushPromises()
        }
        await digitar('01001000')
        await digitar('01001001')
        terminar('Endereço antigo')
        await flushPromises()
        expect(document.body.textContent).toContain('Endereço atual')
        expect(document.body.textContent).not.toContain('Endereço antigo')
        await digitar('0100')
        expect(document.body.textContent).not.toContain('Endereço atual')
        w.unmount()
    })

    it('o X do WhatsApp abre o diálogo com o número e só emite em "Remover"', async () => {
        const w = montar()
        await flushPromises()
        const xs = w.findAll('button.ph-editar[title="Remover"]')
        expect(xs.length).toBe(3)
        await xs[0]!.trigger('click')
        await flushPromises()
        expect(w.emitted('remover-whatsapp')).toBeUndefined()
        expect(dialogo()?.textContent).toContain('Remover este WhatsApp?')
        expect(dialogo()?.textContent).toContain('(11) 99999-8888')
        botaoDoDialogo('Remover').click()
        await flushPromises()
        expect(w.emitted('remover-whatsapp')).toEqual([['w1']])
    })

    it('"Cancelar" fecha sem emitir; endereço e rede social usam o mesmo diálogo', async () => {
        const w = montar()
        await flushPromises()
        const xs = w.findAll('button.ph-editar[title="Remover"]')
        await xs[2]!.trigger('click')
        await flushPromises()
        expect(dialogo()?.textContent).toContain('Remover este endereço?')
        expect(dialogo()?.textContent).toContain('Praça da Sé')
        botaoDoDialogo('Cancelar').click()
        await flushPromises()
        expect(w.emitted('remover-endereco')).toBeUndefined()

        await xs[1]!.trigger('click')
        await flushPromises()
        expect(dialogo()?.textContent).toContain('Remover esta rede social?')
        botaoDoDialogo('Remover').click()
        await flushPromises()
        expect(w.emitted('remover-social')).toEqual([['s1']])
    })
})

// Rede social: só endereço (URL). Um @usuario solto não habilita "Adicionar";
// um endereço sem https:// sai normalizado.
describe('PerfilHeader — rede social só aceita URL', () => {
    beforeEach(() => { document.body.innerHTML = '' })

    const adicionar = () => document.body.querySelector<HTMLButtonElement>('[data-test="ph-social-adicionar"]')!
    async function digitar(texto: string) {
        const input = document.body.querySelector<HTMLInputElement>('[data-test="ph-social-input"] input')!
        input.value = texto
        input.dispatchEvent(new Event('input'))
        await flushPromises()
    }

    it('@usuario fica bloqueado com aviso; URL sem https:// é emitida normalizada', async () => {
        const w = montar()
        await flushPromises()
        const abrir = w.findAll('button.ph-add-btn').find((b) => b.text().includes('rede social'))!
        await abrir.trigger('click')
        await flushPromises()

        await digitar('@maria')
        expect(adicionar().disabled).toBe(true)
        expect(document.body.querySelector('[data-test="ph-social-hint"]')?.textContent).toContain('Só o @ não serve')

        await digitar('facebook.com/feiradamaria')
        expect(adicionar().disabled).toBe(false)
        adicionar().click()
        await flushPromises()
        expect(w.emitted('adicionar-social')).toEqual([[{ perfil: 'https://facebook.com/feiradamaria', publico: false }]])
    })
})

// 2026-12-20: o @ do perfil (e o do grupo, que usa o mesmo cabeçalho) é
// corrigido enquanto se digita, igual ao campo de criar grupo.
describe('PerfilHeader — o @ é corrigido enquanto se digita', () => {
    beforeEach(() => { document.body.innerHTML = '' })

    it('maiúsculas, acento, espaço e símbolos são corrigidos; o hífen do fim sai ao salvar', async () => {
        const w = montar()
        await w.find('button[title="Editar @"]').trigger('click')
        await flushPromises()
        const campo = document.body.querySelector<HTMLInputElement>('[data-test="ph-arroba"] input')!
        campo.value = '@Lígia Mello!_'
        campo.dispatchEvent(new Event('input'))
        await flushPromises()
        expect(campo.value).toBe('ligia-mello-')
        const salvar = Array.from(document.body.querySelectorAll<HTMLButtonElement>('.ph-editor-acoes button')).find((b) => b.textContent?.trim() === 'Salvar')!
        salvar.click()
        await flushPromises()
        expect(w.emitted('salvar')![0]).toEqual([{ campo: 'slug', valor: 'ligia-mello' }])
        w.unmount()
    })
})
