import { describe, it, expect, beforeEach, vi } from 'vitest'
import { defineComponent } from 'vue'
import { mount, flushPromises } from '@vue/test-utils'
import naive, { NMessageProvider } from 'naive-ui'
import GrupoPessoasPainel from '../GrupoPessoasPainel.vue'

// Pessoas sem conta (D42): a gestora cadastra pelo nome, remove e vincula
// uma conta; a lista só mostra quem NÃO tem conta (quem tem está no quadro).

const { apiMock } = vi.hoisted(() => ({
    apiMock: { get: vi.fn(), post: vi.fn(), put: vi.fn(), patch: vi.fn(), delete: vi.fn() },
}))
vi.mock('../../utils/api', () => ({ api: apiMock }))

const ok = (body: unknown = {}) => ({ ok: true, json: async () => body })
const PESSOAS = [
    { id: 'p-cida', nome: 'Dona Cida', sem_conta: true, usuario_id: null, usuario: null, pix_key: 'cida@pix' },
    { id: 'p-maria', nome: 'Maria Gestora', sem_conta: false, usuario_id: 'u1', usuario: null, pix_key: null },
]

const Host = defineComponent({
    components: { NMessageProvider, GrupoPessoasPainel },
    props: { canManage: { type: Boolean, default: true } },
    template: '<n-message-provider><grupo-pessoas-painel grupo-id="g1" :can-manage="canManage" /></n-message-provider>',
})

function mountPainel(canManage = true) {
    return mount(Host, { props: { canManage }, global: { plugins: [naive] } })
}

describe('GrupoPessoasPainel', () => {
    beforeEach(() => {
        vi.clearAllMocks()
        apiMock.get.mockImplementation(async (url: string) => (url === '/auth/grupos/g1/pessoas' ? ok(PESSOAS) : ok([])))
        apiMock.post.mockResolvedValue(ok({ pessoa: {} }))
        apiMock.delete.mockResolvedValue(ok({ removed: true }))
    })

    it('lista só as pessoas sem conta, com a tag e a chave Pix', async () => {
        const w = mountPainel()
        await flushPromises()
        const linhas = w.findAll('[data-test="pessoa-sem-conta"]')
        expect(linhas.length).toBe(1)
        expect(linhas[0]!.text()).toContain('Dona Cida')
        expect(linhas[0]!.text()).toContain('Sem conta')
        expect(linhas[0]!.text()).toContain('cida@pix')
        expect(w.text()).not.toContain('Maria Gestora')
    })

    it('sem can_manage não há formulário nem ações', async () => {
        const w = mountPainel(false)
        await flushPromises()
        expect(w.find('[data-test="pessoa-nome"]').exists()).toBe(false)
        expect(w.find('[data-test="pessoa-remover"]').exists()).toBe(false)
        expect(w.find('[data-test="pessoa-vincular"]').exists()).toBe(false)
    })

    it('adicionar POSTa nome (+ pix quando houver) e recarrega', async () => {
        const w = mountPainel()
        await flushPromises()
        const painel = w.findComponent(GrupoPessoasPainel)
        const vm = painel.vm as any
        vm.novo.nome = '  Marlene '
        vm.novo.pix_key = ''
        await vm.adicionar()
        expect(apiMock.post).toHaveBeenCalledWith('/auth/grupos/g1/pessoas', { nome: 'Marlene' })
        expect(apiMock.get).toHaveBeenCalledTimes(2)
        expect(painel.emitted('changed')).toBeTruthy()
        vm.novo.nome = 'Zefa'
        vm.novo.pix_key = 'zefa@pix'
        await vm.adicionar()
        expect(apiMock.post).toHaveBeenLastCalledWith('/auth/grupos/g1/pessoas', { nome: 'Zefa', pix_key: 'zefa@pix' })
    })

    it('remover chama DELETE na pessoa; vincular POSTa o usuario_id escolhido', async () => {
        const w = mountPainel()
        await flushPromises()
        const painel = w.findComponent(GrupoPessoasPainel)
        const vm = painel.vm as any
        await vm.remover(PESSOAS[0])
        expect(apiMock.delete).toHaveBeenCalledWith('/auth/grupos/g1/pessoas/p-cida')
        vm.abrirVincular(PESSOAS[0])
        vm.vincular.usuarioId = 'u-cida'
        await vm.confirmarVincular()
        expect(apiMock.post).toHaveBeenCalledWith('/auth/grupos/g1/pessoas/p-cida/vincular', { usuario_id: 'u-cida' })
        expect(vm.vincular.aberto).toBe(false)
    })
})
