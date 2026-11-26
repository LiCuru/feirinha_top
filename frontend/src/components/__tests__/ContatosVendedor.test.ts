import { describe, it, expect, beforeEach, vi } from 'vitest'
import { defineComponent, h } from 'vue'
import { mount, flushPromises } from '@vue/test-utils'
import naive, { NMessageProvider } from 'naive-ui'
import ContatosVendedor from '../ContatosVendedor.vue'

// D102 (2026-11-25) — conhecer quem vende antes de aprovar: o bloco dos
// cartões de Vendedores e de Grupos onde a moderação registra a conversa, a
// chamada de vídeo ou a visita.

const { apiMock } = vi.hoisted(() => ({ apiMock: { get: vi.fn(), post: vi.fn(), delete: vi.fn() } }))
vi.mock('../../utils/api', () => ({ api: apiMock }))

const ok = (body: unknown = {}) => ({ ok: true, json: async () => body })

const CONVERSA = { id: 'c1', tipo: 'conversa', feito_em: '2026-11-20', nota: 'Falamos por áudio.', registrado_por_nome: 'Moderadora', created_at: '2026-11-20T12:00:00.000Z' }
const VISITA = { id: 'c2', tipo: 'visita', feito_em: '2026-11-22', nota: null, registrado_por_nome: 'Moderadora', created_at: '2026-11-22T12:00:00.000Z' }

function montar(props: Record<string, unknown>) {
    const mudou = vi.fn()
    const Host = defineComponent({
        render: () => h(NMessageProvider, null, { default: () => h(ContatosVendedor as any, { ...props, onMudou: mudou }) }),
    })
    const wrapper = mount(Host, { global: { plugins: [naive] }, attachTo: document.body })
    return { wrapper, mudou }
}

beforeEach(() => {
    vi.clearAllMocks()
    apiMock.post.mockResolvedValue(ok({ id: 'novo' }))
    apiMock.delete.mockResolvedValue(ok({ ok: true }))
})

describe('ContatosVendedor', () => {
    it('sem registro nenhum, avisa que falta conversa e visita', () => {
        const { wrapper } = montar({ alvoTipo: 'usuario', alvoId: 'u1', contatos: [] })
        expect(wrapper.find('[data-test="contatos-conversa"]').text()).toBe('sem conversa')
        expect(wrapper.find('[data-test="contatos-visita"]').text()).toBe('sem visita')
        expect(wrapper.findAll('[data-test="contato-item"]')).toHaveLength(0)
        wrapper.unmount()
    })

    it('lista os registros com a data no formato brasileiro e marca o que já foi feito', () => {
        const { wrapper } = montar({ alvoTipo: 'usuario', alvoId: 'u1', contatos: [VISITA, CONVERSA] })
        expect(wrapper.find('[data-test="contatos-conversa"]').text()).toBe('conversa feita')
        expect(wrapper.find('[data-test="contatos-visita"]').text()).toBe('visita feita')
        const itens = wrapper.findAll('[data-test="contato-item"]')
        expect(itens).toHaveLength(2)
        expect(itens[0]!.text()).toContain('Visita em 22/11/2026')
        expect(itens[1]!.text()).toContain('Conversa por WhatsApp em 20/11/2026')
        expect(itens[1]!.text()).toContain('Falamos por áudio.')
        wrapper.unmount()
    })

    it('chamada de vídeo conta como conversa feita', () => {
        const { wrapper } = montar({ alvoTipo: 'grupo', alvoId: 'g1', contatos: [{ ...CONVERSA, tipo: 'video' }] })
        expect(wrapper.find('[data-test="contatos-conversa"]').text()).toBe('conversa feita')
        expect(wrapper.find('[data-test="contatos-visita"]').text()).toBe('sem visita')
        wrapper.unmount()
    })

    it('registrar: abre o formulário com a data de hoje, tem botão Salvar e envia para a pessoa', async () => {
        const { wrapper, mudou } = montar({ alvoTipo: 'usuario', alvoId: 'u1', contatos: [] })
        expect(wrapper.find('[data-test="contato-form"]').exists()).toBe(false)
        await wrapper.find('[data-test="contato-abrir"]').trigger('click')
        const data = wrapper.find('[data-test="contato-data"]')
        expect((data.element as HTMLInputElement).value).toMatch(/^\d{4}-\d{2}-\d{2}$/)
        await data.setValue('2026-11-23')
        await wrapper.find('[data-test="contato-nota"] textarea').setValue('  Vi a horta.  ')
        await wrapper.find('[data-test="contato-salvar"]').trigger('click')
        await flushPromises()
        expect(apiMock.post).toHaveBeenCalledWith('/auth/moderacao/vendedor-contatos', { usuario_id: 'u1', tipo: 'conversa', feito_em: '2026-11-23', nota: 'Vi a horta.' })
        expect(mudou).toHaveBeenCalledTimes(1)
        expect(wrapper.find('[data-test="contato-form"]').exists()).toBe(false)
        wrapper.unmount()
    })

    it('grupo: o registro vai com grupo_id; erro do servidor não fecha o formulário', async () => {
        apiMock.post.mockResolvedValueOnce({ ok: false, json: async () => ({ error: 'A data não pode ser no futuro' }) })
        const { wrapper, mudou } = montar({ alvoTipo: 'grupo', alvoId: 'g1', contatos: [] })
        await wrapper.find('[data-test="contato-abrir"]').trigger('click')
        await wrapper.find('[data-test="contato-salvar"]').trigger('click')
        await flushPromises()
        expect(apiMock.post.mock.calls[0]![1]).toMatchObject({ grupo_id: 'g1', tipo: 'conversa', nota: null })
        expect(apiMock.post.mock.calls[0]![1]).not.toHaveProperty('usuario_id')
        expect(mudou).not.toHaveBeenCalled()
        expect(wrapper.find('[data-test="contato-form"]').exists()).toBe(true)
        expect(document.body.textContent).toContain('A data não pode ser no futuro')
        wrapper.unmount()
    })
})
