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
const { ouvintes } = vi.hoisted(() => ({ ouvintes: new Set<(n: any) => void>() }))
vi.mock('../../utils/realtime', () => ({ on: (_e: string, h: (n: any) => void) => { ouvintes.add(h); return () => ouvintes.delete(h) } }))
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
    it('pede o teclado numérico decimal e salva a comissão digitada com vírgula', async () => {
        const w = mount(Host, { global: { plugins: [createPinia(), naive] }, attachTo: document.body })
        try {
            await flushPromises()
            const campo = w.get('[data-test="grupo-comissao"] input')
            expect(campo.attributes('inputmode')).toBe('decimal')
            await campo.setValue('12,5')
            ;(w.findComponent({ name: 'AtualizarGrupo' }).vm as any).repasseForm = { ciclo: 'mensal', dia: 10 }
            await flushPromises()
            await w.get('[data-test="grupo-comissao-salvar"]').trigger('click')
            await flushPromises()
            expect(apiMock.put).toHaveBeenCalledWith('/auth/grupos/g1/comissao', { percentual_grupo: 12.5, repasse_ciclo: 'mensal', repasse_dia: 10 })
        } finally {
            w.unmount()
        }
    })

    it('explica o acesso com login e mantém a privacidade anterior se a gravação falhar', async () => {
        const w = mount(Host, { global: { plugins: [createPinia(), naive] }, attachTo: document.body })
        try {
            await flushPromises()
            const perfil = w.get('[data-test="grupo-perfil-publico"]')
            expect(perfil.attributes('aria-checked')).toBe('true')
            await perfil.trigger('click')
            await flushPromises()
            expect(apiMock.put).toHaveBeenCalledWith('/auth/grupos/g1', { perfil_publico: false })
            expect(perfil.attributes('aria-checked')).toBe('false')
            expect(perfil.text()).toContain('login')
            apiMock.put.mockResolvedValueOnce({ ok: false, json: async () => ({}) })
            await perfil.trigger('click')
            await flushPromises()
            expect(perfil.attributes('aria-checked')).toBe('false')
            expect(perfil.attributes('disabled')).toBeUndefined()
        } finally {
            w.unmount()
        }
    })

    it('o índice do grupo acompanha as seções visíveis e mantém o destino do repasse', async () => {
        const w = mount(Host, { global: { plugins: [createPinia(), naive] }, attachTo: document.body })
        await flushPromises()
        expect(w.findAll('#dia-do-repasse')).toHaveLength(1)
        expect(w.get('#dia-do-repasse').text()).toBe('Comissão e repasse')
        expect(w.find('.ph-acoes + .ph-header').exists()).toBe(true)
        const botoes = w.findAll('nav.indice button')
        expect(botoes.map(b => b.text())).toEqual(['Membros', 'Entregas', 'Bloqueados', 'Cadastro fiscal', 'Pix e vendas', 'Comissão e repasse'])
        expect(botoes.map(b => [b.attributes('aria-controls'), b.text()])).toEqual(
            w.findAll('h2.subtitulo').map(h => [h.attributes('id'), h.text()]),
        )
        const financeiro = w.get('section[aria-labelledby="financeiro"]')
        expect(financeiro.get('h2#financeiro').text()).toBe('Pix e vendas')
        expect(financeiro.findAll('h3').map(h => h.text())).toEqual([
            'Vender pelo grupo', 'Receber por Pix',
        ])
        expect(financeiro.findAll('h3.grupo-campo-titulo')).toHaveLength(2)
        expect(w.get('#melhor-envio').element.tagName).toBe('H3')
        w.unmount()
    })

    it('oferece o cadastro sem conta depois do formulário de convite e permissões', async () => {
        const buscar = apiMock.get.getMockImplementation()!
        apiMock.get.mockImplementation((url: string) => url.endsWith('permissoes-catalogo')
            ? ok([{ id: 'prod', funcionalidade: 'produtos', acessos: [{ id: 'ap', acesso: 'aprovar' }] }])
            : buscar(url))
        const w = mount(Host, { global: { plugins: [createPinia(), naive] }, attachTo: document.body })
        await flushPromises()
        const convite = w.get('[data-test="busca-usuario"]').element.closest('form')!
        const painel = w.get('[data-test="pessoas-painel"]')
        expect(convite.compareDocumentPosition(painel.element) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
        expect(painel.get('[data-test="pessoa-adicionar"]').text()).toBe('Adicionar pessoa')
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

    // 2026-12-26: o aviso de gestora única acompanha o convite sem recarregar.
    it('convidar a segunda gestora muda o aviso na hora; aceito em outro aparelho, o aviso some', async () => {
        const buscar = apiMock.get.getMockImplementation()!
        let gestores = 1
        let grants: any[] = []
        apiMock.get.mockImplementation((url: string) => {
            if (url === '/auth/grupos/g1') return ok({ ...GRUPO, gestores })
            if (url === '/auth/grupos/g1/members') return ok([{ id: 'u3', nome: 'Anabela', email: 'a@example.test', grants, pending: gestores === 1 }])
            return buscar(url)
        })
        const w = mount(Host, { global: { plugins: [createPinia(), naive] }, attachTo: document.body })
        await flushPromises()
        expect(w.find('[data-test="aviso-gestora-unica"]').exists()).toBe(true)
        const vm: any = w.findComponent({ name: 'AtualizarGrupo' }).vm
        vm.catalogo = [{ id: 'pf', funcionalidade: 'perfil', acessos: [{ id: 'ge', acesso: 'gerenciar' }] }]
        vm.grantForm = { targetUserId: 'u3', funcionalidadeId: 'pf', acessoId: 'ge' }
        const grant = { id: 'gr1', pending: true, funcionalidade: { funcionalidade: 'perfil' }, acesso: { acesso: 'gerenciar' } }
        apiMock.post.mockImplementation(async () => { grants = [grant]; return ok({ grant: { pending: true } }) })
        await vm.handleGrantAccess()
        await flushPromises()
        expect(w.find('[data-test="aviso-gestora-unica"]').exists()).toBe(false)
        expect(w.get('[data-test="aviso-gestao-convidada"]').text()).toContain('Meus grupos')
        gestores = 2; grants = [{ ...grant, pending: false }]
        // Aviso de outro grupo não mexe nesta tela.
        for (const h of ouvintes) h({ tipo: 'grupo_convite_aceito', ref_tipo: 'grupo', ref_id: 'outro' })
        await flushPromises()
        expect(w.find('[data-test="aviso-gestao-convidada"]').exists()).toBe(true)
        for (const h of ouvintes) h({ tipo: 'grupo_convite_aceito', ref_tipo: 'grupo', ref_id: 'g1' })
        await flushPromises()
        expect(w.find('[data-test="aviso-gestao-convidada"]').exists()).toBe(false)
        expect(w.find('[data-test="aviso-gestora-unica"]').exists()).toBe(false)
        w.unmount()
        expect(ouvintes.size).toBe(0)
    })

    // D172 (2026-12-27): comissão e repasse no mesmo cartão, num botão só.
    it('comissão e repasse: nada grava antes do Salvar; faltando um, a janela diz qual; completos, gravam juntos', async () => {
        const w = mount(Host, { global: { plugins: [createPinia(), naive] }, attachTo: document.body })
        try {
            await flushPromises()
            apiMock.put.mockClear()
            apiMock.put.mockImplementation(async (_u: string, b: any) => ok({ ...b }))
            const cartao = w.get('[data-test="card-repasse"]')
            const salvar = () => cartao.get('[data-test="grupo-comissao-salvar"]')
            const vm: any = w.findComponent({ name: 'AtualizarGrupo' }).vm
            expect(salvar().attributes('disabled')).toBeDefined()
            // Só a comissão: espera, e nada grava; Salvar manda marcar o dia.
            await cartao.get('[data-test="grupo-comissao"] input').setValue('10')
            await new Promise((r) => setTimeout(r, 1000))
            await salvar().trigger('click'); await flushPromises()
            expect(document.body.textContent).toContain('Marque o dia do repasse')
            expect(apiMock.put).not.toHaveBeenCalled()
            // Com comissão, "Sem repasse" também não completa o par.
            vm.repasseForm.ciclo = 'nenhum'; await flushPromises()
            expect(vm.faltaNoPar).toBe('repasse')
            // Só o repasse: manda definir a comissão.
            vm.comissaoForm = null; vm.repasseForm = { ciclo: 'semanal', dia: 5 }; vm.avisoParAberto = false
            await flushPromises()
            await salvar().trigger('click'); await flushPromises()
            expect(vm.avisoParAberto).toBe(true)
            expect(document.body.textContent).toContain('Defina a comissão')
            expect(apiMock.put).not.toHaveBeenCalled()
            // Os dois: um pedido só.
            vm.avisoParAberto = false; vm.comissaoForm = 10; await flushPromises()
            await salvar().trigger('click'); await flushPromises()
            expect(apiMock.put.mock.calls).toEqual([['/auth/grupos/g1/comissao', { percentual_grupo: 10, repasse_ciclo: 'semanal', repasse_dia: 5 }]])
            expect(salvar().attributes('disabled')).toBeDefined()
        } finally { w.unmount() }
    })

    it('D173: desligar a venda do grupo explica antes e grava; recusado, o interruptor volta; ligar com autorização grava', async () => {
        const buscar = apiMock.get.getMockImplementation()!
        apiMock.get.mockImplementation(async (url: string) => url.endsWith('/vendedor-autorizacao/status') ? ok({ autorizado: true, pode_solicitar: true, requisitos_solicitante: null, ultima: null }) : buscar(url))
        const w = mount(Host, { global: { plugins: [createPinia(), naive] }, attachTo: document.body })
        try {
            await flushPromises()
            const chave = () => w.get('[data-test="grupo-vender"]')
            expect(w.get('.vendedor-toggle [data-test="grupo-venda-autorizada"]').text()).toContain('Autorizado a vender')
            apiMock.put.mockClear()
            await chave().trigger('click'); await flushPromises()
            expect(document.body.textContent).toContain('Os anúncios do grupo saem do ar')
            expect(apiMock.put).not.toHaveBeenCalled()
            expect(chave().attributes('aria-checked')).toBe('true')
            const pausar = () => document.querySelector<HTMLButtonElement>('[data-test="parar-venda-confirmar"]')!.click()
            let cancelar!: () => void
            apiMock.put.mockImplementationOnce(() => new Promise(resolve => {
                cancelar = () => resolve({ ok: false, json: async () => ({ error: 'confirme', code: 'CONFIRMACAO_EXIGIDA' }) })
            }))
            pausar(); await flushPromises()
            expect(chave().attributes('aria-checked')).toBe('true')
            cancelar(); await flushPromises()
            expect(chave().attributes('aria-checked')).toBe('true')
            await chave().trigger('click'); await flushPromises()
            pausar(); await flushPromises()
            expect(apiMock.put).toHaveBeenLastCalledWith('/auth/grupos/g1', { is_vendedor: false })
            expect(chave().attributes('aria-checked')).toBe('false')
            expect(w.get('.vendedor-toggle [data-test="grupo-venda-desligada"]').text()).toBe('Vendas pausadas')
            expect(w.find('[data-test="grupo-venda-autorizada"]').exists()).toBe(false)
            await chave().trigger('click'); await flushPromises()
            expect(apiMock.put).toHaveBeenLastCalledWith('/auth/grupos/g1', { is_vendedor: true })
        } finally { w.unmount() }
    })

    it.each([
        ['pendente', 'Pedido em análise'],
        ['aguardando_documento', 'Falta enviar um documento'],
        ['rejeitada', 'Pedido recusado.'],
        ['revogada', 'Autorização revogada.'],
    ])('mostra o estado da venda antes dos campos Pix quando a autorização está %s', async (status, mensagem) => {
        const buscar = apiMock.get.getMockImplementation()!
        apiMock.get.mockImplementation(async (url: string) => {
            if (url === '/auth/grupos/g1') return ok({ ...GRUPO, is_vendedor: false })
            if (url.endsWith('/vendedor-autorizacao/status')) {
                return ok({ autorizado: false, pode_solicitar: true, ultima: { status, rejection_reason: 'Confira o cadastro.' } })
            }
            return buscar(url)
        })
        const w = mount(Host, { global: { plugins: [createPinia(), naive] }, attachTo: document.body })
        try {
            await flushPromises()
            const secao = w.get('section[aria-labelledby="financeiro"]')
            expect(secao.text().split('Receber por Pix')[0]).toContain(mensagem)
            expect(secao.find('[data-test="venda-grupo-doc-abrir"]').exists()).toBe(status === 'aguardando_documento')
            expect(secao.find('[data-test="grupo-pix-key"]').exists()).toBe(true)
        } finally { w.unmount() }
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
