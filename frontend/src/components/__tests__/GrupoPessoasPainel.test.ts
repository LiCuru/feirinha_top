import { describe, it, expect, beforeEach, vi } from 'vitest'
import { defineComponent } from 'vue'
import { mount, flushPromises } from '@vue/test-utils'
import naive, { NMessageProvider } from 'naive-ui'
import GrupoPessoasPainel from '../GrupoPessoasPainel.vue'

// Pessoas sem conta (D42): a gestora cadastra pelo nome. Desde 2026-09-06 o
// painel NÃO lista ninguém — quem já existe vive no quadro de membros de
// AtualizarGrupo (com Pix, vincular e excluir); aqui ficam só o formulário
// de entrada e o modal de vincular, aberto pelo quadro via abrirVincular.

const { apiMock } = vi.hoisted(() => ({
    apiMock: { get: vi.fn(), post: vi.fn(), put: vi.fn(), patch: vi.fn(), delete: vi.fn() },
}))
vi.mock('../../utils/api', () => ({ api: apiMock }))

const ok = (body: unknown = {}) => ({ ok: true, json: async () => body })
const CIDA = { id: 'p-cida', nome: 'Dona Cida' }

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
        apiMock.get.mockResolvedValue(ok([]))
        apiMock.post.mockResolvedValue(ok({ pessoa: {} }))
    })

    it('não lista pessoas nem busca nada ao montar — o quadro de membros é quem lista', async () => {
        const w = mountPainel()
        await flushPromises()
        expect(apiMock.get).not.toHaveBeenCalled()
        expect(w.find('[data-test="pessoa-sem-conta"]').exists()).toBe(false)
        expect(w.find('[data-test="pessoa-remover"]').exists()).toBe(false)
        expect(w.find('[data-test="pessoa-nome"]').exists()).toBe(true)
    })

    it('sem can_manage não há formulário', async () => {
        const w = mountPainel(false)
        await flushPromises()
        expect(w.find('[data-test="pessoa-nome"]').exists()).toBe(false)
        expect(w.find('[data-test="pessoa-adicionar"]').exists()).toBe(false)
    })

    it('adicionar POSTa nome (+ pix quando houver) e avisa o quadro', async () => {
        const w = mountPainel()
        await flushPromises()
        const painel = w.findComponent(GrupoPessoasPainel)
        const vm = painel.vm as any
        vm.novo.nome = '  Marlene '
        vm.novo.pix_key = ''
        await vm.adicionar()
        expect(apiMock.post).toHaveBeenCalledWith('/auth/grupos/g1/pessoas', { nome: 'Marlene' })
        expect(painel.emitted('changed')).toBeTruthy()
        vm.novo.nome = 'Zefa'
        vm.novo.pix_key = 'zefa@pix'
        await vm.adicionar()
        expect(apiMock.post).toHaveBeenLastCalledWith('/auth/grupos/g1/pessoas', { nome: 'Zefa', pix_key: 'zefa@pix' })
    })

    it('abrirVincular (exposto ao quadro) abre o modal; confirmar POSTa o usuario_id escolhido', async () => {
        const w = mountPainel()
        await flushPromises()
        const painel = w.findComponent(GrupoPessoasPainel)
        const vm = painel.vm as any
        vm.abrirVincular(CIDA)
        expect(vm.vincular.aberto).toBe(true)
        expect(vm.vincular.pessoa).toEqual(CIDA)
        // O autocomplete dispara @select e DEPOIS update:value com o rótulo
        // inteiro; o segundo não pode apagar o id escolhido.
        const label = 'Vilma (vilma@x.com)'
        vm.vincular.opcoes = [{ label, value: label, userId: 'u-cida' }]
        vm.onBuscaSelect(label)
        vm.onBuscaInput(label)
        expect(vm.vincular.usuarioId).toBe('u-cida')
        // Editar o texto de novo solta a escolha.
        vm.onBuscaInput('Vil')
        expect(vm.vincular.usuarioId).toBeNull()
        vm.vincular.usuarioId = 'u-cida'
        await vm.confirmarVincular()
        expect(apiMock.post).toHaveBeenCalledWith('/auth/grupos/g1/pessoas/p-cida/vincular', { usuario_id: 'u-cida' })
        expect(vm.vincular.aberto).toBe(false)
        expect(painel.emitted('changed')).toBeTruthy()
    })
})
