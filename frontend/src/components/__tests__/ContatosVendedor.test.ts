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
        // dia/mês/ano, digitado: as barras entram sozinhas.
        expect((data.element as HTMLInputElement).value).toMatch(/^\d{2}\/\d{2}\/\d{4}$/)
        await data.setValue('23112026')
        expect((data.element as HTMLInputElement).value).toBe('23/11/2026')
        await wrapper.find('[data-test="contato-nota"] textarea').setValue('  Vi a horta.  ')
        await wrapper.find('[data-test="contato-salvar"]').trigger('click')
        await flushPromises()
        expect(apiMock.post).toHaveBeenCalledWith('/auth/moderacao/vendedor-contatos', { usuario_id: 'u1', tipo: 'conversa', feito_em: '2026-11-23', nota: 'Vi a horta.' })
        expect(mudou).toHaveBeenCalledTimes(1)
        expect(wrapper.find('[data-test="contato-form"]').exists()).toBe(false)
        wrapper.unmount()
    })

    it('data: incompleta, inexistente ou no futuro não deixa salvar', async () => {
        const { wrapper } = montar({ alvoTipo: 'usuario', alvoId: 'u1', contatos: [] })
        await wrapper.find('[data-test="contato-abrir"]').trigger('click')
        const data = wrapper.find('[data-test="contato-data"]')
        const salvar = () => wrapper.find('[data-test="contato-salvar"]').attributes('disabled')
        await wrapper.find('[data-test="contato-nota"] textarea').setValue('Falamos.')
        await data.setValue('2311')
        expect((data.element as HTMLInputElement).value).toBe('23/11')
        expect(salvar()).toBeDefined()
        await data.setValue('31022026')
        expect(wrapper.find('[data-test="contato-data-erro"]').text()).toBe('Essa data não existe')
        expect(salvar()).toBeDefined()
        await data.setValue('01012999')
        expect(wrapper.find('[data-test="contato-data-erro"]').text()).toBe('A data não pode ser no futuro')
        expect(salvar()).toBeDefined()
        await data.setValue('20112026')
        expect(wrapper.find('[data-test="contato-data-erro"]').exists()).toBe(false)
        expect(salvar()).toBeUndefined()
        wrapper.unmount()
    })

    it('histórico sempre à vista: busca sozinho ao abrir e mostra a anotação e o que foi tirado', async () => {
        apiMock.get.mockResolvedValue(ok([
            { ...VISITA, nota: 'Vi a horta nos fundos.', removido_em: null, removido_por_nome: null },
            { ...CONVERSA, removido_em: '2026-11-21T15:30:00.000Z', removido_por_nome: 'Moderadora' },
        ]))
        const { wrapper } = montar({ alvoTipo: 'usuario', alvoId: 'u1', contatos: [VISITA] })
        // Sem botão para abrir: a lista já está na tela.
        expect(wrapper.find('[data-test="contato-historico-abrir"]').exists()).toBe(false)
        expect(wrapper.find('[data-test="contato-historico"]').exists()).toBe(true)
        await flushPromises()
        expect(apiMock.get).toHaveBeenCalledWith('/auth/moderacao/vendedor-contatos?usuario_id=u1')
        const itens = wrapper.findAll('[data-test="contato-item"]')
        expect(itens).toHaveLength(2)
        expect(itens[0]!.text()).toContain('Visita em 22/11/2026')
        expect(itens[0]!.find('[data-test="contato-nota-texto"]').text()).toBe('Vi a horta nos fundos.')
        expect(itens[0]!.find('[data-test="contato-remover"]').exists()).toBe(true)
        expect(itens[1]!.find('[data-test="contato-nota-texto"]').text()).toBe('Falamos por áudio.')
        expect(itens[1]!.find('[data-test="contato-historico-tirado"]').text()).toContain('tirado por Moderadora')
        // O que já foi tirado não tem "tirar" de novo.
        expect(itens[1]!.find('[data-test="contato-remover"]').exists()).toBe(false)
        wrapper.unmount()
    })

    it('se a busca do histórico falhar, mostra os registros que vieram com o card', async () => {
        apiMock.get.mockResolvedValue({ ok: false, json: async () => ({}) })
        const { wrapper } = montar({ alvoTipo: 'usuario', alvoId: 'u1', contatos: [CONVERSA] })
        await flushPromises()
        const itens = wrapper.findAll('[data-test="contato-item"]')
        expect(itens).toHaveLength(1)
        expect(itens[0]!.find('[data-test="contato-nota-texto"]').text()).toBe('Falamos por áudio.')
        wrapper.unmount()
    })

    it('sem nenhum registro: diz que não há conversa registrada', async () => {
        apiMock.get.mockResolvedValue(ok([]))
        const { wrapper } = montar({ alvoTipo: 'usuario', alvoId: 'u1', contatos: [] })
        await flushPromises()
        expect(wrapper.find('[data-test="contato-historico-vazio"]').exists()).toBe(true)
        wrapper.unmount()
    })

    it('grupo: o registro vai com grupo_id; erro do servidor não fecha o formulário', async () => {
        apiMock.post.mockResolvedValueOnce({ ok: false, json: async () => ({ error: 'A data não pode ser no futuro' }) })
        const { wrapper, mudou } = montar({ alvoTipo: 'grupo', alvoId: 'g1', contatos: [] })
        await wrapper.find('[data-test="contato-abrir"]').trigger('click')
        // 2026-12-13: sem anotação o Salvar fica desligado e nada é enviado.
        expect(wrapper.find('[data-test="contato-salvar"]').attributes('disabled')).toBeDefined()
        expect(wrapper.find('[data-test="contato-nota-falta"]').exists()).toBe(true)
        await wrapper.find('[data-test="contato-nota"] textarea').setValue('   ')
        expect(wrapper.find('[data-test="contato-salvar"]').attributes('disabled')).toBeDefined()
        await wrapper.find('[data-test="contato-nota"] textarea').setValue('Conversa com a coordenadora.')
        expect(wrapper.find('[data-test="contato-nota-falta"]').exists()).toBe(false)
        await wrapper.find('[data-test="contato-salvar"]').trigger('click')
        await flushPromises()
        expect(apiMock.post.mock.calls[0]![1]).toMatchObject({ grupo_id: 'g1', tipo: 'conversa', nota: 'Conversa com a coordenadora.' })
        expect(apiMock.post.mock.calls[0]![1]).not.toHaveProperty('usuario_id')
        expect(mudou).not.toHaveBeenCalled()
        expect(wrapper.find('[data-test="contato-form"]').exists()).toBe(true)
        expect(document.body.textContent).toContain('A data não pode ser no futuro')
        wrapper.unmount()
    })
})
