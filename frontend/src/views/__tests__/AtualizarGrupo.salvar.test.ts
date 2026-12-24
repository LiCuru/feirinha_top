import { describe, it, expect, beforeEach, vi } from 'vitest'
import { defineComponent, nextTick } from 'vue'
import { mount, flushPromises } from '@vue/test-utils'
import { createPinia } from 'pinia'
import naive, { NMessageProvider } from 'naive-ui'
import AtualizarGrupo from '../AtualizarGrupo.vue'
import { setGrupoContexto } from '../../stores/GrupoContexto'

// 2026-10-25: os campos digitados das Configurações do grupo voltaram a ter
// botão "Salvar" — a chave PIX só gravava no Enter, e quem não sabia perdia
// o que digitou. O botão fica apagado sem mudança e grava quando há.

const { apiMock } = vi.hoisted(() => ({
    apiMock: { get: vi.fn(), post: vi.fn(), put: vi.fn(), patch: vi.fn(), delete: vi.fn() },
}))
vi.mock('../../utils/api', () => ({ api: apiMock, getDeviceInfo: () => ({}) }))
vi.mock('vue-router', () => ({
    useRoute: () => ({ params: { grupoId: 'g1' }, name: 'atualizar-grupo', query: {} }),
    useRouter: () => ({ push: vi.fn(), replace: vi.fn(), resolve: () => ({ href: '/' }) }),
}))
vi.mock('../../stores/AuthStore', () => ({ useAuthStore: () => ({ sessionToken: 't', user: { id: 'u1' } }) }))

const ok = (body: unknown = {}) => ({ ok: true, json: async () => body })
const GRUPO = { id: 'g1', nome: 'Feirinha Top', username_slug: 'feirinha', can_manage: true, is_creator: true, gestores: 2, pode_ver_financeiro: true, is_vendedor: true, envio_correios: false, retirada_local: true, entrega_local_valor: null, perfil_publico: true, created_by: 'u1', pix_key: null, pix_key_type: null }

const Host = defineComponent({
    components: { NMessageProvider, AtualizarGrupo },
    template: '<n-message-provider><atualizar-grupo /></n-message-provider>',
})

beforeEach(() => {
    vi.clearAllMocks()
    // Ligar a lente dispara o store de permissões antes do mock completo: resposta padrão.
    apiMock.get.mockResolvedValue(ok({ can_manage: true, is_creator: true, permissoes: [] }))
    setGrupoContexto({ id: 'g1', nome: 'Feirinha Top', logo_url: null } as any)
    for (const id of ['topmenu-actions-slot', 'app-bottom-slot']) {
        document.getElementById(id)?.remove()
        const el = document.createElement('div'); el.id = id; document.body.appendChild(el)
    }
    apiMock.get.mockImplementation(async (url: string) => {
        if (url === '/auth/grupos/g1') return ok(GRUPO)
        if (url === '/auth/grupos') return ok([{ ...GRUPO, assinatura: null }])
        if (url.includes('/minhas-permissoes')) return ok({ can_manage: true, is_creator: true, permissoes: [] })
        if (url.endsWith('/logo')) return ok({ logo_url: null })
        if (url.endsWith('/vendedor-autorizacao/status')) return ok({ status: 'aprovada' })
        // MensalidadeCaixa: sem mensalidade neste teste (um `[]` aqui virava dto
        // sem `comprovantes` e estourava um erro solto no render).
        if (url.startsWith('/auth/mensalidade')) return { ok: false, json: async () => ({}) }
        return ok([])
    })
    apiMock.post.mockResolvedValue(ok({}))
    apiMock.patch.mockResolvedValue(ok({}))
    apiMock.delete.mockResolvedValue(ok({}))
    apiMock.put.mockImplementation(async (_url: string, body: Record<string, unknown>) => ok({ grupo: body }))
})

describe('AtualizarGrupo — botão Salvar nos campos digitados', () => {
    it('o índice do grupo acompanha as seções visíveis e mantém o destino do repasse', async () => {
        const w = mount(Host, { global: { plugins: [createPinia(), naive] }, attachTo: document.body })
        await flushPromises()
        expect(w.findAll('#dia-do-repasse')).toHaveLength(1)
        expect(w.get('#dia-do-repasse').text()).toBe('Repasse')
        const botoes = w.findAll('nav.indice button')
        expect(botoes.map(b => b.text())).toEqual(['Membros', 'Entregas', 'Bloqueados', 'Repasse', 'Cadastro fiscal', 'Pix e vendas'])
        expect(botoes.map(b => [b.attributes('aria-controls'), b.text()])).toEqual(
            w.findAll('h2.subtitulo').map(h => [h.attributes('id'), h.text()]),
        )
        w.unmount()
    })

    it('busca antiga não troca a pessoa escolhida para receber as permissões', async () => {
        const buscar = apiMock.get.getMockImplementation()!
        let terminar!: (r: ReturnType<typeof ok>) => void
        apiMock.get.mockImplementation((url: string) => {
            if (url.endsWith('permissoes-catalogo')) return ok([{ id: 'prod', funcionalidade: 'produtos', acessos: [{ id: 'ap', acesso: 'aprovar' }] }])
            if (url.endsWith('q=%40ana')) return new Promise(resolve => { terminar = resolve })
            if (url.endsWith('q=%40anabela')) return ok([{ id: 'u3', nome: 'Anabela', email: 'anabela@example.test' }])
            return buscar(url)
        })
        const w = mount(Host, { global: { plugins: [createPinia(), naive] }, attachTo: document.body })
        await flushPromises()
        const campo = w.get('[data-test="busca-usuario"] input')
        await campo.setValue('@ana')
        await vi.waitFor(() => expect(terminar).toBeDefined())
        await campo.setValue('@anabela')
        await vi.waitFor(() => expect(w.get('[data-test="usuario-selecionado"]').text()).toContain('Anabela'))
        terminar(ok([{ id: 'u2', nome: 'Ana', email: 'ana@example.test' }]))
        await flushPromises()
        expect(w.get('[data-test="usuario-selecionado"]').text()).toContain('Anabela')
        w.unmount()
    })

    // 2026-12-20: adicionada a pessoa, o campo de busca volta vazio.
    it('depois de enviar o convite, o campo da pessoa e a escolha voltam vazios, e o aviso diz quem foi', async () => {
        const buscar = apiMock.get.getMockImplementation()!
        apiMock.get.mockImplementation((url: string) => {
            if (url.endsWith('permissoes-catalogo')) return ok([{ id: 'prod', funcionalidade: 'produtos', acessos: [{ id: 'ap', acesso: 'aprovar' }] }])
            if (url.endsWith('q=%40anabela')) return ok([{ id: 'u3', nome: 'Anabela', email: 'anabela@example.test' }])
            return buscar(url)
        })
        apiMock.post.mockImplementation(async () => ok({ grant: { pending: true } }))
        const w = mount(Host, { global: { plugins: [createPinia(), naive] }, attachTo: document.body })
        await flushPromises()
        await w.get('[data-test="busca-usuario"] input').setValue('@anabela')
        await vi.waitFor(() => expect(w.get('[data-test="usuario-selecionado"]').text()).toContain('Anabela'))
        const vm: any = w.findComponent({ name: 'AtualizarGrupo' }).vm
        vm.grantForm.funcionalidadeId = 'prod'
        vm.grantForm.acessoId = 'ap'
        await flushPromises()
        await vm.handleGrantAccess()
        await flushPromises()
        expect(apiMock.post.mock.calls.some((c) => String(c[0]).endsWith('/grants') && (c[1] as any).targetUserId === 'u3')).toBe(true)
        expect((w.get('[data-test="busca-usuario"] input').element as HTMLInputElement).value).toBe('')
        expect(w.find('[data-test="usuario-selecionado"]').exists()).toBe(false)
        expect(vm.grantForm).toEqual({ targetUserId: null, funcionalidadeId: null, acessoId: null })
        expect(w.get('.retorno-permissao').text()).toContain('Anabela')
        w.unmount()
    })

    it('chave PIX: botão apagado sem mudança; com mudança, grava no clique', async () => {
        const wrapper = mount(Host, { global: { plugins: [createPinia(), naive] }, attachTo: document.body })
        await flushPromises()
        await new Promise((r) => setTimeout(r, 20))
        await flushPromises()
        const botao = () => wrapper.find('[data-test="grupo-pix-key-salvar"]')
        expect(botao().exists()).toBe(true)
        expect(botao().attributes('disabled')).toBeDefined()
        await wrapper.find('[data-test="grupo-pix-key"] input').setValue('feirinha@exemplo.com')
        await nextTick()
        expect(botao().attributes('disabled')).toBeUndefined()
        await botao().trigger('click')
        await flushPromises()
        expect(apiMock.put).toHaveBeenCalledWith('/auth/grupos/g1', expect.objectContaining({ pix_key: 'feirinha@exemplo.com' }))
        await nextTick()
        expect(botao().attributes('disabled')).toBeDefined()
        wrapper.unmount()
    })
    // Revisão de segurança 2026-12-21, A04-1: o servidor recusa a troca de uma
    // chave que já existe sem a senha; a tela abre a janela e repete com ela.
    it('chave PIX: servidor pede a senha → janela abre; senha errada fica aberta; certa grava', async () => {
        const wrapper = mount(Host, { global: { plugins: [createPinia(), naive] }, attachTo: document.body })
        await flushPromises()
        await new Promise((r) => setTimeout(r, 20))
        await flushPromises()
        const recusa = (code: string, error: string) => ({ ok: false, status: 400, json: async () => ({ error, code }) })
        apiMock.put.mockImplementation(async (_url: string, body: Record<string, unknown>) => {
            if (body.pix_key === undefined) return ok({ grupo: body })
            if (!body.senhaAtual) return recusa('SENHA_EXIGIDA', 'Para trocar a chave Pix do grupo, confirme a sua senha.')
            if (body.senhaAtual !== 'Certa123!') return recusa('SENHA_INCORRETA', 'Senha incorreta.')
            return ok({ grupo: { pix_key: body.pix_key } })
        })
        await wrapper.find('[data-test="grupo-pix-key"] input').setValue('nova@exemplo.com')
        await nextTick()
        await wrapper.find('[data-test="grupo-pix-key-salvar"]').trigger('click')
        await flushPromises()
        const campo = () => document.body.querySelector('[data-test="confirmar-senha-campo"] input') as HTMLInputElement
        const confirmar = () => document.body.querySelector('[data-test="confirmar-senha-ok"]') as HTMLButtonElement
        await vi.waitFor(() => expect(campo()).toBeTruthy())
        const digitar = async (v: string) => { campo().value = v; campo().dispatchEvent(new Event('input')); await nextTick() }

        await digitar('Errada')
        confirmar().click()
        await flushPromises()
        expect(document.body.querySelector('[data-test="confirmar-senha-erro"]')?.textContent).toContain('Senha incorreta')
        expect(campo()).toBeTruthy()

        await digitar('Certa123!')
        confirmar().click()
        await flushPromises()
        expect(apiMock.put).toHaveBeenCalledWith('/auth/grupos/g1', expect.objectContaining({ pix_key: 'nova@exemplo.com', senhaAtual: 'Certa123!' }))
        await vi.waitFor(() => expect(wrapper.find('[data-test="grupo-pix-key-salvar"]').attributes('disabled')).toBeDefined())
        wrapper.unmount()
    })
})
