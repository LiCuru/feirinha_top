import { describe, it, expect, beforeEach, vi } from 'vitest'
import { defineComponent } from 'vue'
import { mount, flushPromises } from '@vue/test-utils'
import naive, { NMessageProvider } from 'naive-ui'
import CpfCorrecao from '../CpfCorrecao.vue'
import CpfCorrecoesModeracao from '../CpfCorrecoesModeracao.vue'

// D106 (2026-11-27) — correção de CPF de quem vende passa pela moderação.
// Lado de quem pede (Configurações do perfil) e lado de quem decide (aba
// Vendedores da moderação).

const { apiMock } = vi.hoisted(() => ({
    apiMock: { get: vi.fn(), post: vi.fn(), put: vi.fn(), patch: vi.fn(), delete: vi.fn() },
}))
vi.mock('../../utils/api', () => ({ api: apiMock }))

const ok = (body: unknown = {}) => ({ ok: true, json: async () => body })
const fail = (error: string) => ({ ok: false, json: async () => ({ error }) })

const PEDIDO = { id: 'c1', cpf_anterior: '529.982.247-25', cpf_novo: '111.444.777-35', motivo: 'digitei errado', status: 'pendente', created_at: '2026-11-27T12:00:00.000Z', decidido_em: null, motivo_recusa: null }

function montarPedido() {
    const travado = vi.fn()
    const Host = defineComponent({
        components: { NMessageProvider, CpfCorrecao },
        setup: () => ({ travado }),
        template: '<n-message-provider><cpf-correcao @travado="travado" /></n-message-provider>',
    })
    return { w: mount(Host, { global: { plugins: [naive] } }), travado }
}

function montarFila(modo = 'pendente') {
    const Host = defineComponent({
        components: { NMessageProvider, CpfCorrecoesModeracao },
        data: () => ({ modo }),
        template: '<n-message-provider><cpf-correcoes-moderacao :modo="modo" /></n-message-provider>',
    })
    return mount(Host, { global: { plugins: [naive], stubs: { RouterLink: { template: '<a><slot /></a>' } } } })
}

beforeEach(() => { vi.clearAllMocks() })

describe('CpfCorrecao (quem pede)', () => {
    it('quem só compra: o bloco não aparece e o campo fica livre', async () => {
        apiMock.get.mockResolvedValue(ok({ travado: false, pendente: null, ultima: null }))
        const { w, travado } = montarPedido()
        await flushPromises()
        expect(w.find('[data-test="cpf-correcao"]').exists()).toBe(false)
        expect(travado).toHaveBeenCalledWith(false)
    })

    it('quem vende: explica a trava, valida o CPF e envia o pedido só com os dígitos', async () => {
        apiMock.get.mockResolvedValueOnce(ok({ travado: true, pendente: null, ultima: null }))
        apiMock.get.mockResolvedValue(ok({ travado: true, pendente: PEDIDO, ultima: null }))
        apiMock.post.mockResolvedValue(ok(PEDIDO))
        const { w, travado } = montarPedido()
        await flushPromises()
        expect(travado).toHaveBeenCalledWith(true)
        expect(w.find('[data-test="cpf-correcao-travado"]').exists()).toBe(false)
        await w.find('[data-test="cpf-correcao-abrir"]').trigger('click')
        expect(w.get('[data-test="cpf-correcao-travado"]').text()).toContain('A moderação vai conferir')
        const cpf = w.find('[data-test="cpf-correcao-cpf"] input')
        await cpf.setValue('11144477736')
        expect((cpf.element as HTMLInputElement).value).toBe('111.444.777-36') // máscara enquanto digita
        await w.find('[data-test="cpf-correcao-enviar"]').trigger('click')
        expect(w.find('[data-test="cpf-correcao-erro"]').text()).toContain('CPF inválido')
        expect(apiMock.post).not.toHaveBeenCalled()
        await cpf.setValue('11144477735')
        await w.find('[data-test="cpf-correcao-motivo"] textarea').setValue('  digitei errado  ')
        await w.find('[data-test="cpf-correcao-enviar"]').trigger('click')
        await flushPromises()
        expect(apiMock.post).toHaveBeenCalledWith('/auth/profile/cpf-correcao', { cpf: '11144477735', motivo: 'digitei errado' })
        expect(w.find('[data-test="cpf-correcao-pendente"]').text()).toContain('111.444.777-35')
    })

    it('pedido em aberto: dá para desistir; recusa anterior mostra o motivo; erro do servidor aparece', async () => {
        apiMock.get.mockResolvedValueOnce(ok({ travado: true, pendente: PEDIDO, ultima: null }))
        apiMock.get.mockResolvedValue(ok({ travado: true, pendente: null, ultima: { ...PEDIDO, status: 'recusada', motivo_recusa: 'documento mostra o CPF antigo' } }))
        apiMock.delete.mockResolvedValue(ok({ ok: true }))
        apiMock.post.mockResolvedValue(fail('CPF já cadastrado em outra conta'))
        const { w } = montarPedido()
        await flushPromises()
        expect(w.find('[data-test="cpf-correcao-abrir"]').exists()).toBe(false)
        await w.find('[data-test="cpf-correcao-desistir"]').trigger('click')
        await flushPromises()
        expect(apiMock.delete).toHaveBeenCalledWith('/auth/profile/cpf-correcao')
        expect(w.find('[data-test="cpf-correcao-recusada"]').text()).toContain('documento mostra o CPF antigo')
        await w.find('[data-test="cpf-correcao-abrir"]').trigger('click')
        await w.find('[data-test="cpf-correcao-cpf"] input').setValue('11144477735')
        await w.find('[data-test="cpf-correcao-enviar"]').trigger('click')
        await flushPromises()
        expect(w.find('[data-test="cpf-correcao-erro"]').text()).toBe('CPF já cadastrado em outra conta')
    })
})

describe('CpfCorrecoesModeracao (quem decide)', () => {
    const NA_FILA = { ...PEDIDO, cpf_atual: '529.982.247-25', decidido_por_nome: null, usuario: { id: 'u1', nome: 'Maria da Silva', username_slug: 'maria', email: 'maria@example.com' } }

    it('uma resposta atrasada das pendências não substitui o histórico', async () => {
        let terminar!: (r: ReturnType<typeof ok>) => void
        apiMock.get.mockReturnValueOnce(new Promise(resolve => { terminar = resolve }))
        apiMock.get.mockResolvedValue(ok([]))
        const w = montarFila()
        await w.setData({ modo: 'historico' })
        await flushPromises()
        terminar(ok([NA_FILA]))
        await flushPromises()
        expect(w.find('[data-test="cpf-correcao-aprovar"]').exists()).toBe(false)
        w.unmount()
    })

    it('resposta inválida permite tentar novamente', async () => {
        apiMock.get.mockResolvedValue(ok({}))
        const w = montarFila()
        await flushPromises()
        expect(w.find('[data-test="cpf-correcoes"]').exists()).toBe(false)
        expect(w.text()).toContain('Tentar de novo')
        expect(apiMock.get).toHaveBeenCalledWith('/auth/moderacao/cpf-correcoes?status=pendente')
    })

    it('mostra quem pediu, o CPF que estava e o pedido; recusar exige motivo e envia', async () => {
        apiMock.get.mockResolvedValueOnce(ok([NA_FILA]))
        apiMock.get.mockResolvedValue(ok([]))
        apiMock.post.mockResolvedValue(ok({ ok: true }))
        const w = montarFila()
        await flushPromises()
        const item = w.find('[data-test="cpf-correcao-item"]')
        expect(item.text()).toContain('Maria da Silva')
        expect(item.text()).toContain('529.982.247-25')
        expect(item.find('[data-test="cpf-correcao-novo"]').text()).toBe('111.444.777-35')
        expect(item.text()).toContain('digitei errado')
        await item.find('[data-test="cpf-correcao-recusar"]').trigger('click')
        const confirmar = w.find('[data-test="cpf-correcao-confirmar-recusa"]')
        expect(confirmar.attributes('disabled')).toBeDefined()
        await w.find('[data-test="cpf-correcao-motivo-recusa"] textarea').setValue(' documento mostra o CPF antigo ')
        await w.find('[data-test="cpf-correcao-confirmar-recusa"]').trigger('click')
        await flushPromises()
        expect(apiMock.post).toHaveBeenCalledWith('/auth/moderacao/cpf-correcoes/c1/recusar', { motivo: 'documento mostra o CPF antigo' })
        expect(w.find('[data-test="cpf-correcoes"]').exists()).toBe(false) // recarregou a fila
    })

    it('no histórico pede as decididas e não oferece botões', async () => {
        apiMock.get.mockResolvedValue(ok([{ ...NA_FILA, status: 'aprovada', decidido_em: '2026-11-28T12:00:00.000Z', decidido_por_nome: 'Moderadora' }]))
        const w = montarFila('historico')
        await flushPromises()
        expect(apiMock.get).toHaveBeenCalledWith('/auth/moderacao/cpf-correcoes?status=decididas')
        expect(w.find('[data-test="cpf-correcao-item"]').text()).toContain('por Moderadora')
        expect(w.find('[data-test="cpf-correcao-aprovar"]').exists()).toBe(false)
    })
})
